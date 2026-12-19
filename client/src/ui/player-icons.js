/**
 * Player interaction UI, the same way animals work (ui/animal-icons.js):
 *  1. A ring under each nearby player marks them as someone to play with.
 *  2. Hovering a player (mouse) shows their name + "…" above their head.
 *  3. Clicking / tapping them, or Space on the nearest one, opens a card over their head,
 *     at the height of their chat bubble: icon + word buttons in two groups, "Chào nhau"
 *     (the six one-shot interactions) and "Đi cùng" (hand in hand, piggyback, train), then
 *     ✕ or Esc closes. One tap sends the invite; the waiting card that follows
 *     is in ui/interact-popup.js. The card is drawn by the pure view (ui/playtogether-view.js) through ui/playtogether.js;
 *     this file keeps the rings, the picking, the rules (what is dimmed and why) and the calls. (Whispers are private messages between friends: picked
 *     from the friend list in chat.)
 *  When nothing can start, the card says why under the name before anything is pressed
 *  (too far, busy) and the interactions are dimmed.
 * Names in the chat history open the list menu (ui/player-menu.js) instead: those players
 * may be anywhere in the room, so it offers friendship and whispers, not interactions.
 */
import * as THREE from 'three';
import { viewport, setHidden } from './dom.js';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../network.js';
import { getWorld, getEngine, worldSerial } from '../game/state.js';
import { app } from '../game/player.js';
import { Profile } from '../game/profile-state.js';
import { Social } from '../game/social.js';
import { localBusy } from '../game/duo.js';
import { dist } from '../game/util.js';
import { holdTarget } from '../game/target-hold.js';
import { Registry } from '../engine/registry.js';
import { onWorldLeave } from '../engine/world-leave.js';
import { UI } from './hud.js';
import { closeAnimalMenu, animalKeyTarget, RING_LIFT } from './animal-icons.js';
import { PlayTogether } from './playtogether.js';
import { Games } from '../game/games.js';
import { tapStart, isTap } from './canvas-tap.js';
import { t, shownName } from '../i18n.js';
import { registerCloser, closeOthers } from './overlays.js';

const IX = gameData.interact;
const RANGE = 6;              // rings show this far; inviting needs IX.range
const MAX_RINGS = 5;
const PICK_TOLERANCE = 40;    // px around a player's body that still counts as pointing at them

/* ── Rings (3D, under the players' feet) ─────────────────────── */
const ringGeo = new THREE.RingGeometry(0.82, 1, 40);
ringGeo.rotateX(-Math.PI / 2);
// Pale cream reads on grass and paving alike (sky blue vanished on the lawns)
const ringMat = new THREE.MeshBasicMaterial({ color: 0xfff6d6, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
const ringHotMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
const rings = new Map(); // player model → Mesh
let ringWorldId = 0; // the world's serial, never the world (holding it keeps a left world alive: it was held all the time spent at home)

function ringFor(world, pl) {
  let m = rings.get(pl);
  if (!m) {
    m = new THREE.Mesh(ringGeo, ringMat);
    m.renderOrder = 1;
    world.dynamicRoot.add(m);
    rings.set(pl, m);
  }
  return m;
}
function dropRing(pl) {
  const m = rings.get(pl);
  if (m) { m.parent && m.parent.remove(m); rings.delete(pl); }
}
// a world thrown away: its rings (a ring's parent is the world's dynamicRoot) are forgotten at once, never held until the next update
onWorldLeave(root => { for (const [pl, m] of rings) if (!m.parent || m.parent === root) { m.parent && m.parent.remove(m); rings.delete(pl); } });

/* ── DOM: hover hint + action menu (styled like the animal menu) ── */
const layer = document.createElement('div');
layer.id = 'playerIcons';
document.body.appendChild(layer);

const hint = document.createElement('div');
hint.className = 'ai-hint';
hint.hidden = true;
const hintName = document.createElement('span');
hint.append(hintName, Object.assign(document.createElement('b'), { textContent: '…' }));

layer.append(hint);

/* ── State ───────────────────────────────────────────────────── */
let hovered = null;   // player under the mouse
let selected = null;  // player whose menu is open
let nearby = [];      // [{ pl, d }] in range this frame
const held = { key: null, since: 0 }; // the player the Space prompt names (game/target-hold.js)
const pointer = { x: 0, y: 0, inside: false, mouse: false };
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const v3 = new THREE.Vector3();
const box = new THREE.Box3();
let wired = false;

/** What the local player is tied up in, said the way the card shows it. */
function busyText() {
  const link = app.link;
  if (!link) return t('social.piBusy');
  if (link.kind === 'piggyback') return link.role === 'lead' ? t('social.piCarrying') : t('social.piCarried');
  if (link.kind === 'train') return link.role === 'lead' ? t('social.piTrainLead') : t('social.piTrainIn');
  return t('social.piHolding');
}

/** Why an interaction with this player cannot start now, or null. */
function blockReason(pl, kind) {
  const busy = localBusy();
  if (busy && !(kind === 'train' && busy === 'train_lead')) return busyText();
  const p = app.player.g.position;
  if (dist(pl.g.position.x, pl.g.position.z, p.x, p.z) > IX.range) return t('social.piCloser');
  return null;
}

/** The card's data for this player (the view draws it): the name, why nothing can start, the 9 kinds in game-data order. */
const KIND_IDS = Object.keys(IX.kinds);
const cardData = { name: '', who: null, friend: false, why: null, kinds: [], anchor: { x: 0, y: 0 }, avoid: null };
let cardKey = '';
function refreshCard(pl, at) {
  let why = null;
  const kinds = KIND_IDS.map(kind => {
    const def = IX.kinds[kind], r = blockReason(pl, kind);
    if (r && kind !== 'train') why = r; // a train leader can still add people: train alone stays lit
    return { kind, name: def.name, icon: def.icon, group: def.long ? 'together' : 'greet', off: !!r };
  });
  const friend = Social.isFriendName(pl.name), name = shownName(pl.name);
  const key = name + '|' + friend + '|' + (why || '') + '|' + kinds.map(k => (k.off ? 1 : 0)).join('');
  if (key !== cardKey) { cardKey = key; Object.assign(cardData, { name, friend, why, kinds }); }
  cardData.who = pl.remoteId; // (the agent the card is for: a plug-in's section of the card asks by it, ui/playtogether.js section)
  cardData.anchor.x = Math.round(at.x); cardData.anchor.y = Math.round(at.y);
  return cardData;
}

/** A kind button of the card: dimmed ones still answer, with the reason (a toast), as before. */
PlayTogether.on({
  invite(kind) {
    if (!selected) return;
    const why = blockReason(selected, kind);
    if (why) return UI.toast(why);
    Network.send(MSG.INTERACT_INVITE, { to: selected.remoteId, kind });
    closePlayerIconMenu();
  },
  closeCard() { closePlayerIconMenu(); },
});

function remotePlayers(world) {
  return world.people.filter(p => p.isRemotePlayer && !p.isBot && p.g && p.g.visible !== false);
}

/** The nearby player under a screen point, or null. */
/** Another player out of menu range under a screen point (a tap on them gets a "lại gần" hint), or null. */
export function pickFarPlayer(clientX, clientY) {
  const world = getWorld(), me = app.player;
  if (!world || !me || app.screen !== 'game') return null;
  const { camera, renderer } = getEngine();
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const owner = new Map();
  for (const pl of world.people) {
    if (!pl.isRemotePlayer || pl.isBot || !pl.g || (pl.g.visible === false && !pl._crowdInst) || pl.concealed) continue;
    if (pl._crowdInst) pl.g.updateMatrixWorld(true); // drawn by the crowd batch (game/crowd-instanced.js): its tree's matrices are not kept up
    owner.set(pl.g, pl);
  }
  if (!owner.size) return null;
  for (const h of ray.intersectObjects([...owner.keys()], true)) {
    let o = h.object;
    while (o && !owner.has(o)) o = o.parent;
    if (o) return owner.get(o);
  }
  return null;
}

export function pickPlayerAt(clientX, clientY) {
  if (!nearby.length || app.screen !== 'game') return null;
  const { camera, renderer } = getEngine();
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const owner = new Map();
  for (const { pl } of nearby) {
    owner.set(pl.g, pl);
    const m = rings.get(pl);
    if (m) owner.set(m, pl);
  }
  for (const h of ray.intersectObjects([...owner.keys()], true)) {
    let o = h.object;
    while (o && !owner.has(o)) o = o.parent;
    if (o) return owner.get(o);
  }
  const tol = PICK_TOLERANCE * (document.documentElement.classList.contains('touch') ? 1.5 : 1);
  let best = null, bestD = tol;
  for (const { pl } of nearby) {
    box.setFromObject(pl.g).getCenter(v3).project(camera);
    if (v3.z > 1 || v3.z < -1) continue;
    const sx = r.left + (v3.x + 1) / 2 * r.width, sy = r.top + (1 - v3.y) / 2 * r.height;
    const d = Math.hypot(sx - clientX, sy - clientY);
    if (d < bestD) { bestD = d; best = pl; }
  }
  return best;
}

const menuCloser = registerCloser(() => closePlayerIconMenu());
function openMenu(pl) {
  selected = pl;
  if (pl) { closeAnimalMenu(); closeOthers(menuCloser); } // one menu or card over a head at a time (Sở Thú's tap card closes too)
}
/** The card over this player's head, for a feature that has its own tap on a player (Sở Thú's card). False: not near enough. */
export function openPlayerIconMenu(pl) {
  if (!pl || !nearby.some(n => n.pl === pl)) return false;
  openMenu(pl);
  return true;
}
let tapOpens = true;
/** Whether a tap on a nearby player opens their card at once (off where another card takes that tap). */
export function setTapOpens(on) { tapOpens = !!on; }
export function closePlayerIconMenu() {
  selected = null; cardData.avoid = null; lastAt = '';
  if (PlayTogether.cardOpen) PlayTogether.set({ card: null });
  if (document.body.classList.contains('pi-card-open')) document.body.classList.remove('pi-card-open');
}

/* ── Space key: open/close the menu of the nearest player ───────── */
/**
 * Player Space would open: the nearest one close enough to invite. Not while linked:
 * the partner is always right there and Space should keep reaching the animals.
 */
// An animal in reach has the button: a passer-by never takes it from the animal the player came for
const keyTarget = () => {
  if (app.link || !nearby.length || animalKeyTarget()) return null;
  const n = nearby.find(x => x.pl === held.key) || nearby[0];
  return n.d <= IX.range ? n.pl : null;
};
const keyDist = () => {
  if (app.link || !nearby.length || animalKeyTarget()) return Infinity;
  const n = nearby.find(x => x.pl === held.key) || nearby[0];
  return n.d <= IX.range ? n.d : Infinity;
};
const keyLabel = () => (selected ? t('social.close') : (keyTarget() ? shownName(keyTarget().name) : ''));

Registry.defineAction({
  id: 'player_menu',
  label: () => keyLabel(),
  // Above the animal menu (9) and above picking up collectibles (12): someone standing next to you is the
  // strongest hint there is, and a collectible can still be taken by clicking its sign
  prompt: () => Profile.online && (!!selected || !!keyTarget()), priority: 12.5, mounted: true,
  near: () => (selected ? 0 : keyDist()), // (a card already open is the nearest thing there is: Space closes it)
  available: () => Profile.online && (!!selected || !!keyTarget()),
  run() {
    if (selected) closePlayerIconMenu();
    else openMenu(keyTarget());
  },
});

const promptIsOurs = () => !!app.ctxAction && !!keyLabel() && app.ctxAction.label === keyLabel();

function wire() {
  if (wired) return;
  const canvas = getEngine().renderer.domElement;
  wired = true;
  canvas.addEventListener('pointermove', e => {
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.inside = true;
    pointer.mouse = e.pointerType === 'mouse';
  });
  canvas.addEventListener('pointerleave', () => { pointer.inside = false; });
  const downs = new Map(); // pointerId → where and when that finger went down (one per finger)
  canvas.addEventListener('pointerdown', e => { downs.set(e.pointerId, tapStart(e)); });
  canvas.addEventListener('pointercancel', e => { downs.delete(e.pointerId); });
  canvas.addEventListener('pointerup', e => {
    const down = downs.get(e.pointerId); downs.delete(e.pointerId);
    if (!down || app.screen !== 'game') return;
    if (!isTap(down, e)) return;
    if (Games.ownsPointer()) return; // a tap is that game's move (Games ownsPointer: the arena)
    const pl = Profile.online ? pickPlayerAt(e.clientX, e.clientY) : null;
    if (pl && !tapOpens) return; // (Sở Thú: its own card takes the tap and offers this one)
    if (pl) openMenu(pl === selected ? null : pl);
    else closePlayerIconMenu();
  });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') closePlayerIconMenu(); });
}

/** Screen point where this player's chat bubble sits (same height as ui/hud.js updateNameTags). */
function headScreen(pl, camera) {
  const ap = pl.g.position, lie = (pl.pw && (pl.pw.lie || pl.pw.sleep)) || 0;
  v3.set(ap.x, ap.y + (2.0 - 1.5 * lie) * pl.g.scale.x + 0.1, ap.z).project(camera);
  if (v3.z > 1 || v3.z < -1) return null;
  return { x: (v3.x + 1) / 2 * viewport.w, y: (1 - v3.y) / 2 * viewport.h };
}

function place(el, pos, k) {
  el.style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px) translate(-50%, -100%) scale(${k.toFixed(2)})`;
}

/** What the card must never cover, as screen rects: the home / hunt button with its label, the joystick, the hand button. */
function blockers() {
  const out = [];
  for (const b of document.querySelectorAll('[data-ui="hud-btn-home"], [data-ui="hud-btn-visithome"], [data-ui="ctl-hunt"]')) {
    if (!b.getClientRects().length) continue;
    const r = b.getBoundingClientRect(), lbl = b.querySelector('.pz-lbl'), l = lbl && lbl.getClientRects().length ? lbl.getBoundingClientRect() : r;
    out.push({ left: Math.min(r.left, l.left), right: Math.max(r.right, l.right), top: r.top, bottom: Math.max(r.bottom, l.bottom) });
  }
  for (const sel of ['[data-ui="ctl-joy"]', '[data-ui="ctl-cluster"]']) {
    const b = document.querySelector(sel);
    if (!b || !b.getClientRects().length) continue;
    const r = b.getBoundingClientRect(), lbl = b.querySelector('.ctl-say'), l = lbl && lbl.getClientRects().length ? lbl.getBoundingClientRect() : r;
    out.push({ left: Math.min(r.left, l.left), right: Math.max(r.right, l.right), top: Math.min(r.top, l.top), bottom: r.bottom });
  }
  return out;
}

/**
 * What the card must keep clear of, measured once when it opens (and when the screen changes size), as {x, y, w, h}:
 * the band under the top bar / event banner and the quest line, the Home / Hunt button with its label, the joystick and
 * the hand button. The view (ui/playtogether-view.js) finds the nearest free spot to the head that covers none of them.
 */
let avoidFor = '', lastAt = '';
function avoidRects() {
  const key = viewport.w + 'x' + viewport.h;
  if (cardData.avoid && avoidFor === key) return cardData.avoid;
  const GAP = 6, line = document.querySelector('[data-ui="hud-quest"]');
  const top = Math.max(8, parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z5-top')) || 0, line && line.getClientRects().length ? line.getBoundingClientRect().bottom + GAP : 0);
  const out = [{ x: 0, y: 0, w: viewport.w, h: top }];
  for (const r of blockers()) out.push({ x: r.left - GAP, y: r.top - GAP, w: r.right - r.left + 2 * GAP, h: r.bottom - r.top + 2 * GAP });
  avoidFor = key;
  return out;
}

function hideAll() {
  // (runs every frame while the game is paused, a duel: a write of what is already so still costs a style pass)
  if (!rings.size && hint.hidden && !PlayTogether.cardOpen && !selected && !hovered && !nearby.length && !document.body.classList.contains('pi-hover')) return;
  for (const pl of [...rings.keys()]) dropRing(pl);
  hint.hidden = true;
  closePlayerIconMenu();
  hovered = null;
  nearby = [];
  document.body.classList.remove('pi-hover');
}

/* ── Per-frame update (called from app.js frame loop) ────────── */
let wasLinked = false;
export function updatePlayerIcons(time = performance.now() / 1000) {
  const world = getWorld();
  const me = app.player;
  // A game's focus mode (hide and seek): no rings, hover or menu while a round is played
  if (!world || !me || app.screen !== 'game' || app.paused || !Profile.online || Games.focus()) { hideAll(); return; }
  const others = remotePlayers(world);
  if (!others.length && !rings.size && !selected) { nearby = []; setHidden(hint, true); return; }
  wire();
  if (ringWorldId !== worldSerial(world)) { rings.clear(); ringWorldId = worldSerial(world); closePlayerIconMenu(); }
  // A link just started (train, hand in hand, piggyback): the menu that started it has done its job
  const linked = !!app.link;
  if (linked && !wasLinked && selected) closePlayerIconMenu();
  wasLinked = linked;

  const camera = getEngine().camera;
  const p = me.g.position;
  nearby = [];
  for (const pl of others) {
    const d = dist(pl.g.position.x, pl.g.position.z, p.x, p.z);
    if (d < RANGE) nearby.push({ pl, d });
  }
  nearby.sort((a, b) => a.d - b.d);
  holdTarget(held, nearby.map(n => ({ key: n.pl, d: n.d })), performance.now());
  nearby = nearby.slice(0, MAX_RINGS);
  const inRange = new Set(nearby.map(n => n.pl));

  if (selected && !inRange.has(selected)) closePlayerIconMenu();
  hovered = pointer.mouse && pointer.inside ? pickPlayerAt(pointer.x, pointer.y) : null;
  if (document.body.classList.contains('pi-hover') !== !!hovered) document.body.classList.toggle('pi-hover', !!hovered);

  const pulse = 1 + Math.sin(time * 4) * 0.06;
  const eTarget = !selected && promptIsOurs() ? keyTarget() : null;
  for (const { pl, d } of nearby) {
    const m = ringFor(world, pl);
    const hot = pl === hovered || pl === selected || pl === eTarget;
    m.material = hot ? ringHotMat : ringMat;
    m.visible = !!(hot || d <= IX.range); // far players get a ring only when pointed at
    // A racer on a mount (a game's footprint, game/race/index.js): on the ground round the middle of the mount's
    // body, just outside the friendship ring there. The model's own y is up on the mount's back then,
    // and a remote model has no groundY
    const foot = Games.footprint(pl);
    const k = hot ? 1.12 : pulse;
    const size = k * (foot ? foot.r + 0.2 : 0.75);
    m.scale.set(size, 1, size);
    if (foot) m.position.set(foot.x, foot.y + RING_LIFT, foot.z);
    else m.position.set(pl.g.position.x, (pl.groundY !== undefined ? pl.groundY : pl.g.position.y) + RING_LIFT, pl.g.position.z);
  }
  for (const pl of [...rings.keys()]) if (!inRange.has(pl)) dropRing(pl);

  const k = Math.max(0.6, Math.min(1, camera.zoom / 1.6));

  const hintAt = hovered && hovered !== selected ? headScreen(hovered, camera) : null;
  setHidden(hint, !hintAt);
  if (hintAt) {
    const hn = shownName(hovered.name);
    if (hintName.textContent !== hn) hintName.textContent = hn;
    place(hint, hintAt, k);
  }

  const menuAt = selected ? headScreen(selected, camera) : null;
  if (document.body.classList.contains('pi-card-open') !== !!menuAt) document.body.classList.toggle('pi-card-open', !!menuAt);
  if (menuAt) {
    // the card keeps its size at any zoom: it is read, not looked at. The view is fed only when the data or the head moved
    const data = refreshCard(selected, menuAt);
    data.avoid = avoidRects();
    const at = cardKey + '|' + data.anchor.x + ',' + data.anchor.y;
    if (at !== lastAt || !PlayTogether.cardOpen) { lastAt = at; PlayTogether.set({ card: data }); }
  } else if (PlayTogether.cardOpen) { lastAt = ''; PlayTogether.set({ card: null }); }
}
