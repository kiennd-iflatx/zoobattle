/**
 * Animal interaction UI:
 *  1. A ring under each nearby animal marks it as interactable.
 *  2. Hovering an animal (mouse) shows its name + "…" above its head.
 *  3. Clicking (or tapping) it opens an action menu: feed, pet, info. "Cho ăn" with no food in the
 *     bag opens the out-of-food card in the menu's place (ui/food-card.js: buy on the spot or walk to the shop).
 *  Your own companion has the same menu (feed, pet, its panel), opened by tapping it or with F;
 *  it is never Space's target, so the pet beside you does not take Space from anything else.
 *  A tap on a collectible's badge picks it up instead (walking over first when out of range).
 * An animal spawned by a chaos event shows that event's action instead (catch, lead home,
 * photograph), and Space does it directly; event animals that can only be watched get no menu.
 * On touch screens there is no hover, so a tap opens the menu directly.
 */
import * as THREE from 'three';
import { viewport, setHidden } from './dom.js';
import gameData from '@shared/game-data';
import { getWorld, getEngine } from '../game/state.js';
import { app, Player } from '../game/player.js';
import { Profile, Selection } from '../game/profile-state.js';
import { dist } from '../game/util.js';
import { t } from '../i18n.js';
import { setTargetAnimal, clearTargetAnimal, myCompanion, } from '../game/animal-actions.js';
import { Registry } from '../engine/registry.js';
import { UI } from './hud.js';
import { tapCollectible } from '../game/collectibles.js';
import { Games } from '../game/games.js';
import { tapStart, isTap } from './canvas-tap.js';
import { tapBoothHost } from '../game/booth.js';
import { setIcon } from './icons.js';
import { pickPlayerAt, pickFarPlayer, closePlayerIconMenu } from './player-icons.js';
import { closeFoodCard } from './food-card.js';
import * as Hooks from '../game/feature-hooks.js';
import { onWorldLeave } from '../engine/world-leave.js';

const RANGE = 7; // the server's own limit (game-data ranges.interact): reachable over a pen's fence
const MAX_RINGS = 6;
const PICK_TOLERANCE = 40; // px around an animal's body that still counts as pointing at it

/* ── Linh Thú (game-data spirits): a team's members behind their owner and the ones roaming their owner's world
 * get the same menu, without food: Vuốt ve and Thông tin (its page of the Bách khoa). Like the companion, my own
 * team never takes Space (it always walks beside me): a tap opens its menu. */
const SPIRITS = gameData.spirits;
const isSpiritAn = an => !!(an && an.isSpirit && SPIRITS.species[an.type]);
/** An animal this menu knows: a zoo species or a Linh Thú. */
const knownAn = an => isSpiritAn(an) || !!gameData.species[an.type];
/** My own team members within the menu's range. */
function myTeamInReach() {
  const me = app.player;
  if (!me || !me._spirits) return [];
  const p = me.g.position;
  return me._spirits.filter(a => a.g && a.g.visible && dist(a.g.position.x, a.g.position.z, p.x, p.z) < RANGE);
}

/* ── Rings (3D, under the animals' feet) ─────────────────────── */
// Paving on the online map rises up to 0.16 above the ground, so a ring lower than that hides under the stones
export const RING_LIFT = 0.18;
const ringGeo = new THREE.RingGeometry(0.82, 1, 40);
ringGeo.rotateX(-Math.PI / 2);
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
const ringHotMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
const rings = new Map(); // animal → Mesh

function ringFor(world, an) {
  let m = rings.get(an);
  if (!m) {
    m = new THREE.Mesh(ringGeo, ringMat);
    m.renderOrder = 1;
    world.dynamicRoot.add(m);
    rings.set(an, m);
  }
  return m;
}

function dropRing(an) {
  const m = rings.get(an);
  if (m) { m.parent && m.parent.remove(m); rings.delete(an); }
}
// a world thrown away: its rings (a ring's parent is the world's dynamicRoot) are forgotten at once, never held until the next update
onWorldLeave(root => { for (const [an, m] of rings) if (!m.parent || m.parent === root) { m.parent && m.parent.remove(m); rings.delete(an); } });

/* ── DOM: hover hint + action menu ───────────────────────────── */
const layer = document.createElement('div');
layer.id = 'animalIcons';
document.body.appendChild(layer);

const hint = document.createElement('div');
hint.className = 'ai-hint';
hint.hidden = true;
const hintName = document.createElement('span');
hint.append(hintName, Object.assign(document.createElement('b'), { textContent: '…' }));
layer.append(hint);

const menu = document.createElement('div');
menu.className = 'ai-menu';
menu.hidden = true;
const menuName = document.createElement('div');
menuName.className = 'ai-menu-name';
const foodRow = document.createElement('div');
foodRow.className = 'ai-food-row';
foodRow.hidden = true;
const btnRow = document.createElement('div');
btnRow.className = 'ai-menu-row';
menu.append(menuName, foodRow, btnRow);
layer.append(menu);

function makeBtn(icon, label, cls, onClick, parent = btnRow) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ai-btn ' + cls;
  setIcon(b, icon);
  b.title = label;
  b.setAttribute('aria-label', label);
  b.addEventListener('pointerdown', e => e.stopPropagation());
  b.addEventListener('click', e => { e.stopPropagation(); onClick(); });
  parent.append(b);
  return b;
}

/**
 * Feed an animal with a specific bag slot by picking it for this one action. `reach`: how far the animal
 * may be when more than the menu's range (food bought on the spot, see outOfFood).
 * @returns {boolean} whether the feed started (not when the player is busy, seated, led…)
 */
function feedAnimal(an, slot, reach = 0) {
  const prev = Selection.slot, me = app.player, was = me && me.busy;
  Selection.slot = slot;
  triggerAction(an, 'feed', reach);
  Selection.slot = prev;
  foodRow.hidden = true;
  return !!(me && me.busy && me.busy !== was);
}
/** Feed the animal whose menu is open. */
function feedWith(slot) { if (selected) feedAnimal(selected, slot); }

// Feed button + a "▾" tab beside it (one split button) that opens the food picker
const feedWrap = document.createElement('div');
feedWrap.className = 'ai-feed-wrap';
btnRow.append(feedWrap);

/* ── State ───────────────────────────────────────────────────── */
let hovered = null;   // screen point over the selected animal's head, where its menu stands
let selected = null;
let menuHeld = null; // the animal whose menu Chỉ đường opened
let nearby = [];      // [{ an, d }] in range this frame
const held = { key: null, since: 0 }; // the animal the Space prompt names (game/target-hold.js)
const pointer = { x: 0, y: 0, inside: false, mouse: false };
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const v3 = new THREE.Vector3();
const box = new THREE.Box3();
let wired = false;

function triggerAction(animal, actionId, reach = 0) {
  if (!app.player || app.paused) return;
  const def = Registry.actions.get(actionId);
  if (!def) return;
  if (animal.isPet) { Player.startAction(app.player, def); return; } // feed_companion / pet_companion find the pet themselves
  setTargetAnimal(animal, reach);
  Player.startAction(app.player, def);
  clearTargetAnimal();
}

/** The local player's companion when it is close enough to have a menu. */
function petInReach() {
  const me = app.player, pet = myCompanion(me);
  return pet && dist(pet.g.position.x, pet.g.position.z, me.g.position.x, me.g.position.z) < RANGE ? pet : null;
}
/** Menu title of an animal: the companion's own name, if it has one. */
/** The name without the ✨ of a Linh Thú: a prompt names the job and the animal ("Vuốt Bạch Hạc"). */
const plainName = an => (isSpiritAn(an) ? SPIRITS.species[an.type].name : (an.isPet && an.tagName) || gameData.species[an.type].name);
const nameOf = an => (isSpiritAn(an) ? '✨ ' + SPIRITS.species[an.type].name : (an.isPet && an.tagName) || gameData.species[an.type].name);

/** The nearby animal (or your companion) under a screen point, or null. */
function pickAnimal(clientX, clientY) {
  const pet = petInReach();
  const list = [...nearby, ...(pet ? [{ an: pet }] : []), ...myTeamInReach().map(an => ({ an }))];
  if (!list.length) return null;
  const { camera, renderer } = getEngine();
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  // The animal's model and its ring both count as a hit
  const owner = new Map();
  for (const { an } of list) {
    owner.set(an.g, an);
    const m = rings.get(an);
    if (m) owner.set(m, an);
  }
  for (const h of ray.intersectObjects([...owner.keys()], true)) {
    let o = h.object;
    while (o && !owner.has(o)) o = o.parent;
    if (o) return owner.get(o);
  }
  // Miss: thin or bobbing animals (fish, birds) are hard to hit exactly, so accept
  // the animal whose body center is closest on screen, within a small radius
  const tol = PICK_TOLERANCE * (document.documentElement.classList.contains('touch') ? 1.5 : 1); // fingers are less precise
  let best = null, bestD = tol;
  for (const { an } of list) {
    box.setFromObject(an.g).getCenter(v3).project(camera);
    if (v3.z > 1 || v3.z < -1) continue;
    const sx = r.left + (v3.x + 1) / 2 * r.width, sy = r.top + (1 - v3.y) / 2 * r.height;
    const d = Math.hypot(sx - clientX, sy - clientY);
    if (d < bestD) { bestD = d; best = an; }
  }
  return best;
}

/** An animal out of menu range under a screen point (a tap on it gets a "lại gần" hint), or null. */
function pickFarAnimal(clientX, clientY) {
  const world = getWorld(), me = app.player;
  if (!world || !me) return null;
  const { camera, renderer } = getEngine();
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const owner = new Map(), p = me.g.position;
  for (const an of world.animals) {
    if (!knownAn(an) || !an.g.visible || an.owner === me) continue;
    if (dist(an.g.position.x, an.g.position.z, p.x, p.z) < 40) owner.set(an.g, an);
  }
  if (!owner.size) return null;
  for (const h of ray.intersectObjects([...owner.keys()], true)) {
    let o = h.object;
    while (o && !owner.has(o)) o = o.parent;
    if (o) return owner.get(o);
  }
  return null;
}

function openMenu(an) { selected = an; foodRow.hidden = true; closeFoodCard(); if (an) closePlayerIconMenu(); } // one menu over a head at a time
function closeMenu() { selected = null; menuHeld = null; setHidden(menu, true); setHidden(foodRow, true); closeFoodCard(); }
export { closeMenu as closeAnimalMenu };


/* ── Space key: open/close the menu of the nearest animal ────────── */
/** Animal Space would open: the nearest one in range (from the last frame). */
const keyTarget = () => (nearby.length ? (nearby.find(n => n.an === held.key) || nearby[0]).an : null);
/** The animal the Space prompt names now (ui/player-icons.js gives way to it). */
export const animalKeyTarget = () => keyTarget();
const keyLabel = () => {
  if (selected) return t('hud.aiClose');
  const an = keyTarget();
  if (!an) return '';
  return t("game.pawName", { name: plainName(an) });
};



/* ── F key / action panel: open or close your companion's menu ──── */


/** True when the Space prompt currently on screen is ours (not a bench, shop, etc.). */
const promptIsOurs = () => !!app.ctxAction && !!keyLabel() && app.ctxAction.label === keyLabel();

/** Bind pointer listeners once the engine exists. */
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
    if (!isTap(down, e)) return;   // a drag rotates the camera; leave the menu alone
    // A booth game may take the tap first (hide and seek: a seeker picks the object to check)
    if (Games.tap(e.clientX, e.clientY)) { closeMenu(); return; }
    const got = tapCollectible(e.clientX, e.clientY); // badges draw over the scenery, so they win over animals
    if (got) { if (got === 'far') UI.toast(t('hud.aiGetCloser')); else if (got === 'unreachable') UI.toast(t('hud.aiUnreachable')); closeMenu(); return; }
    // The game booth host opens the games card (game/booth.js)
    if (tapBoothHost(e.clientX, e.clientY)) { closeMenu(); return; }
    // A player standing in front of an animal wins the tap (ui/player-icons.js opens their menu)
    if (Profile.online && pickPlayerAt(e.clientX, e.clientY)) { closeMenu(); return; }
    const an = Profile.online ? pickAnimal(e.clientX, e.clientY) : null;
    if (an) openMenu(an === selected ? null : an);
    else {
      closeMenu();
      const farPl = Profile.online && pickFarPlayer(e.clientX, e.clientY);
      const far = !farPl && Profile.online && pickFarAnimal(e.clientX, e.clientY);
      if (farPl) UI.toast(t('hud.aiPlayerFar', { name: farPl.name || t('hud.aiTheyDefault') }));
      else if (far) UI.toast(isSpiritAn(far) ? t('hud.aiFarSpirit', { name: SPIRITS.species[far.type].name }) : t('hud.aiFarAnimal', { name: gameData.species[far.type].name.toLowerCase() }));
    }
  });
  window.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
}

/**
 * Screen position of a point just above the top of an animal's model, or null if off screen. The point stands
 * on the animal's ground spot at a height measured when it is first asked (kept on the animal, then eased up
 * only): a flier bobbing up and down, a head swinging, wings beating never make the menu jump under a finger.
 */
function headScreen(an, camera) {
  const ap = an.g.position, top = box.setFromObject(an.g).max.y;
  const ground = an.sp && Number.isFinite(an.sp.y) ? an.sp.y : 0;
  // A giraffe's head is far above its feet: measure the model, so the menu never covers it
  const h = (isFinite(top) ? top : ap.y + an.s * 2.2) - ground;
  const t = performance.now();
  if (!an._menuH || t - an._menuHAt > 4000) an._menuH = h; // a fresh look after a while (it may have landed)
  else if (h > an._menuH) an._menuH += Math.min(h - an._menuH, 0.02); // grows slowly, never jumps down
  an._menuHAt = t;
  v3.set(ap.x, ground + an._menuH + 0.35, ap.z).project(camera);
  if (v3.z > 1 || v3.z < -1) return null;
  return { x: (v3.x + 1) / 2 * viewport.w, y: (1 - v3.y) / 2 * viewport.h };
}

function place(el, pos, k) {
  el.style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px) translate(-50%, -100%) scale(${k.toFixed(2)})`;
}

const EDGE = 6; // px kept free at the screen's sides
/**
 * place(), kept inside the screen: an animal near the edge of a phone's narrow screen still gets
 * every button of its menu (the menu slides along the edge instead of hanging off it).
 */
function placeClamped(el, pos, k) {
  const w = el.offsetWidth * k, h = el.offsetHeight * k;
  const x = w + 2 * EDGE >= viewport.w ? viewport.w / 2 : Math.min(Math.max(pos.x, EDGE + w / 2), viewport.w - EDGE - w / 2);
  const y = Math.min(Math.max(pos.y, EDGE + h), viewport.h - EDGE);
  place(el, { x, y }, k);
}

function hideAll() {
  // (runs every frame while the game is paused, a duel: a write of what is already so still costs a style pass)
  if (!rings.size && hint.hidden && menu.hidden && !selected && !hovered && !nearby.length && held.key == null && !document.body.classList.contains('ai-menu-open') && !document.body.classList.contains('ai-hover')) return;
  document.body.classList.remove('ai-menu-open');
  for (const an of [...rings.keys()]) dropRing(an);
  setHidden(hint, true);
  closeMenu();
  hovered = null;
  nearby = [];
  held.key = null;
  document.body.classList.remove('ai-hover');
}
