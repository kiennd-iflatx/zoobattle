/**
 * Sở Thú, the part downloaded when one walks out of the gate (./plugin.js loads it): while one stands in a room of Sở Thú
 * (enter → leave). The world itself is the server's map, built by multiplayer.js as any room; the home's HUD stays as it is.
 *   Về nhà    the hunt's place at the top right (its button steps aside: body.in-plaza)
 *   a tap     on a person or a bot: a small card at the bottom edge, Thách đấu (the duel's hunt by name: MSG.DUEL 'hunt' with
 *             `who`, server/src/plaza/index.js answers who that is) · Chơi cùng (people only: the two-player actions card of
 *             game/home-social) · Kết bạn (people only, not friends yet)
 *   Linh Thú  the strongest of each one walks beside them, its name and stars over it (MSG.PLAZA 'pets', server/src/plaza/room.js)
 *   a Linh Thú  another's (a tap on it) or a pen's animal (a tap in the pen): the beast's card: which of them I have (MSG.PLAZA 'album'), where it is hunted
 *   finds     the collectibles of the map (game/collectibles.js): the action button picks them up; the bag shows them (./plugin.js)
 * Feeding and petting are the home's own (feed-toss.js, pet-strokes.js work on any pen). Anything that throws in here takes
 * the player home: the home and the duel never break because of Sở Thú.
 */
import './plaza.css';
import '../zone-props.js'; // the zoo zones' map objects (lamps, river, bridge, walls, igloo...)
import '../aquarium.js'; // the glass tanks and the entrance tube of the Thủy Cung (props of the zoo's map)
import '../show-stage.js'; // the stage of Sở Thú (its map's show_stage) is drawn: the Thú Hoang comes to it
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Multiplayer } from '../../multiplayer.js';
import { SocialPair } from '../../home-doors.js';
import { Registry } from '../../engine/registry.js';
import { getWorld, getEngine } from '../state.js';
import { app } from '../player.js';
import { onFrame } from '../frame-hooks.js';
import { onGroundTap, onPersonTap, onScreenTap } from '../ground-tap.js';
import { drawn, bodyDist, petsPickable, tapRays } from '../tap-pick.js';
import { petScale, removePet } from '../outfits.js';
import { attachCollectibles, showCollectSpawns, updateCollectibles, removeCollectible } from '../collectibles.js';
import { loadGame } from '../duel/parts.js';
import { pictureUrl } from '../duel/art.js';
import { regionsOf } from '@shared/duel/map';
import { stallOn, stallOff } from './stall.js';
import { coverUp } from './portal.js';
import { el } from '../../ui/dom.js';
import { HudBar } from '../../ui/hud-registry.js';
import { pixelIcon, iconEl } from '../../ui/icons.js';
import { drawAvatar } from '../../ui/avatar.js';
import { createTouchCard } from './touch-card.js';
import { dressLook } from '../wear.js';
import { registerCloser, closeOthers } from '../../ui/overlays.js';
import { UI } from '../../ui/hud.js';
import { revealPetTag } from '../../ui/tag-anchor.js';
import { Sound } from '../../audio/sound.js';
import { t, shownName } from '../../i18n.js';

const CARD_FAR = 12;   // m: the card goes when the one it shows is further
const CARD_MS = 4500;  // and by itself after this long (a glance, not a panel)
const CARD_MOVE = 0.6; // m: the card goes when I start walking (I moved this far from where it opened)
const HOME_WAIT = 6000; // ms: the server did not take us home by then → the plain way home (a join, as a load)
const SYNC_MS = 400;   // how often the Linh Thú beside each one are put right

let active = null;      // { meta, world } while in Sở Thú
let spawns = null;      // collectibles that came before the world stood
const pets = new Map(); // agentId → { a, id?, s?, b? } (the server's rows)
let asked = null;       // { id, kind: 'pet' | 'pen', agent?, at? }: the beast whose album answer is awaited
let penAt = null;       // { x, z }: where the open pen card was asked (it goes when I walk off)
let cardMe = null;      // { x, z }: where I stood when the card opened
let card = null, cardFor = null, cardTimer = 0, homeTimer = 0, stopFrame = null, nextSync = 0, models = null;

/* ── Safety: whatever throws here takes us home ─────────── */
function fail(err) {
  console.error('[plaza]', err);
  if (!active) return;
  UI.toast(t('plaza.broken'));
  goHome();
}
const safe = fn => (...args) => { try { return fn(...args); } catch (e) { fail(e); return undefined; } };

export function goHome() {
  if (!active || homeTimer) return;
  closeCard();
  const closed = coverUp(t('plaza.goingHome'), 12000, t('plaza.placeHome'));
  homeTimer = setTimeout(() => { homeTimer = 0; if (active) Multiplayer.joinRoom(app.playerName, app.character || 'hero'); }, HOME_WAIT + 1000);
  closed.then(() => { if (homeTimer) Network.send(MSG.PLAZA, { op: 'home' }); }); // (the swirl closes first: the home is built behind it)
}

/* ── Who stands where ───────────────────────────────────── */
function modelOf(agentId) {
  if (agentId === Multiplayer.localAgentId) return app.player;
  const r = Multiplayer.remoteAgents.get(agentId);
  return (r && r.model) || null;
}
const nameOf = id => (gameData.spirits.species[id] && gameData.spirits.species[id].name) || (gameData.species[id] && gameData.species[id].name) || (gameData.creatures[id] && gameData.creatures[id].name) || id;
const tagOf = row => `${nameOf(row.id)} ${'★'.repeat(Math.max(1, Math.min(5, row.s || 1)))}`;

/* ── The Linh Thú beside each one (up to plaza.pets.squad: the squad walks as one, game/squad-rules.js) ───────────── */
/** The row's beasts: the lead and the others, those this build can draw. */
const PAD = import.meta.env.DEV ? Number((/[?&]squadpad=(\d)/.exec(location.search) || [])[1]) || 0 : 0; // (measuring: every squad filled to this many with other Linh Thú)
function membersOf(row) {
  const list = [{ id: row.id, s: row.s }, ...(row.sq || [])].filter(m => m && m.id && Registry.animals.get(m.id));
  if (PAD && list.length) { const all = Object.keys(gameData.spirits.species); for (let i = 0; list.length < PAD; i++) { const id = all[((row.a | 0) * 7 + i * 5) % all.length]; if (!list.some(m => m.id === id) && Registry.animals.get(id)) list.push({ id, s: 1 + (i % 3) }); } }
  return list;
}
function dropPet(model) {
  const w = getWorld(), squad = model && model._plazaSquad;
  if (!squad) return;
  for (const pet of squad) {
    if (w) { removePet(w, pet); if (w.tagged) { const i = w.tagged.indexOf(pet); if (i >= 0) w.tagged.splice(i, 1); } }
  }
  model._plazaSquad = null; model._plazaPet = null; model._plazaKey = ''; model._spirits = [];
}
function givePet(model, row) {
  const w = getWorld(), list = membersOf(row);
  if (!w || !model || !model.g || !list.length) return;
  const key = list.map(m => m.id).join(',');
  if (model._plazaSquad && model._plazaKey === key) { model._plazaSquad.forEach((pet, i) => { pet.tagName = tagOf(list[i]); }); return; } // (only the stars may have changed)
  dropPet(model);
  const p = model.g.position, home = w.homeFor(model), squad = [];
  list.forEach((m, i) => {
    const scale = petScale(m.id);
    const pet = w.spawnAnimal(m.id, scale, home.sp, p.x - 0.6 * (i + 1), p.z + 0.6 * (i % 2 ? -1 : 1), { isPet: true, isSpirit: true, owner: model, noShadow: i > 0 || SHADOW_OFF, petSlot: i + 1 }); // (nothing more for the shadow map in a crowd)
    pet.g.scale.setScalar(scale); pet.s = scale; pet.r *= scale;
    pet.squad = { i, n: list.length, lift: 0 };
    pet.tagName = tagOf(m);
    squad.push(pet);
  });
  (w.tagged || (w.tagged = [])).push(squad[0]); // (one tag a squad: the lead's)
  squad[0].squadSize = squad.length;
  model._plazaSquad = squad; model._plazaPet = squad[0]; model._plazaKey = key; model._spirits = squad;
}
const SHADOW_OFF = true; // (a companion casts no shadow: a crowd of them costs more than it shows)
const NO_PETS = import.meta.env.DEV && /[?&]plazapets=0\b/.test(location.search); // (measuring: the crowd without its Linh Thú)
/** A walker who left takes his squad with him: the leave message deletes his row before this file can find his model (the
 *  room removes it first), so a squad was left standing, walking, colliding and drawn for ever (it grew by ~25 beasts a
 *  minute with 200 walkers and every per-frame cost with it). Any squad whose owner is out of the scene goes. */
function sweepOrphans(w) {
  if (!w) return;
  for (let i = w.animals.length - 1; i >= 0; i--) {
    const a = w.animals[i], o = a.owner;
    if (!a.isPet || !o || o === app.player || !a.squad || (o.g && o.g.parent)) continue;
    removePet(w, a);
    if (w.tagged) { const k = w.tagged.indexOf(a); if (k >= 0) w.tagged.splice(k, 1); }
  }
}
/** The Linh Thú drawn: mine and those of the nearest game-data plaza.pets.shown others (a crowd's all of them cost more
 *  than the crowd itself: phase 0, docs/nana/so-thu.md); a far one's comes back when it is among the nearest again. */
function syncPets() {
  if (NO_PETS) return;
  sweepOrphans(getWorld());
  const me = app.player && app.player.g.position, most = (gameData.plaza.pets && gameData.plaza.pets.shown) || 10;
  const rows = [...pets.values()].map(row => ({ row, m: modelOf(row.a) })).filter(x => x.m && x.m.g);
  if (me) rows.sort((u, v) => (u.m === app.player ? -1 : v.m === app.player ? 1 : Math.hypot(u.m.g.position.x - me.x, u.m.g.position.z - me.z) - Math.hypot(v.m.g.position.x - me.x, v.m.g.position.z - me.z)));
  rows.forEach(({ row, m }, i) => { if (row.id && i <= most) givePet(m, row); else dropPet(m); });
}

/* ── Someone sitting on a bench ─────────────────────────── */
/** A person whose snapshot says 'sit' by a bench's seat is on that seat: held for them (nobody else sits on them here) and
 *  their hip at its height whatever their body shape (ai.js pose: `place.y`, as world-toys.js does for a toy's seat). */
function seatSitters(world) {
  const seats = world.pathSeats.length || world.roundSeats.length ? [...world.pathSeats, ...world.roundSeats] : null;
  if (!seats) return;
  for (const s of seats) {
    const m = s.occ;
    if (m && m._plazaSeat === s && (m.state !== 'sit' || !m.g || !m.g.parent)) { s.occ = null; m._plazaSeat = null; if (m.place === m._plazaPlace) m.place = null; }
  }
  for (const [, rem] of Multiplayer.remoteAgents) {
    const m = rem.model;
    if (!m || !m.g || m.state !== 'sit' || m._plazaSeat) continue;
    const p = m.g.position;
    let best = null, bd = 0.8;
    for (const s of seats) { if (s.occ) continue; const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; best = s; } }
    if (!best) continue;
    best.occ = m; m._plazaSeat = best;
    m._plazaPlace = { y: best.y + (m.anchors ? m.anchors.sitDy * m.g.scale.y : 0) };
    m.place = m._plazaPlace;
  }
}

/* ── The card ───────────────────────────────────────────── */
const cardCloser = registerCloser(() => closeCard(), () => !!card);
/* The tap card on a person is the view ui/touchcard-view.js (target 20) in a box above the bottom controls (./touch-card.js);
   the beast and squad cards below are still built here. `card` is the node of whichever card is up (the box, or the beast's own). */
let touch = null; // built at the first card, kept hidden after
function closeCard() {
  clearTimeout(cardTimer);
  if (card) { if (touch && card === touch.host) touch.hide(); else card.remove(); }
  card = null; cardFor = null; penAt = null; cardMe = null;
  document.removeEventListener('pointerdown', awayTap, true);
}
/** Any press outside the card puts it away (the press itself goes on: a walk, or another card). */
function awayTap(e) { if (card && !(e.target && card.contains(e.target))) closeCard(); }
/** A card is up: it goes by itself soon, when I walk off, or on any other tap. */
function cardUp() {
  const me = app.player;
  cardMe = me ? { x: me.g.position.x, z: me.g.position.z } : null;
  cardTimer = setTimeout(closeCard, CARD_MS);
  setTimeout(() => { if (card) document.addEventListener('pointerdown', awayTap, true); }, 0); // (not by the press that opened it)
}
function showCard(d) {
  const m = modelOf(d.agent);
  if (!active || !m) return;
  closeOthers(cardCloser);
  closeCard();
  cardFor = d.agent;
  const face = document.createElement('canvas');
  // their own look (a walker's data holds its character or its look; the viewer's own is the last resort)
  const rem = Multiplayer.remoteAgents.get(d.agent), rd = (rem && rem.data) || {};
  const ch = Registry.characters.get(rd.characterId || m.characterId || m.character);
  // (with the outfit and hair they wear: the same data their model dresses from)
  try { drawAvatar(face, dressLook((ch && ch.look) || rd.look || [...Registry.characters.values()][0].look, rd.outfit, rd.hair), 2); } catch (e) { console.error(e); }
  if (!touch) touch = createTouchCard({
    challenge: safe(who => challenge(who)),
    openPair: safe(model => SocialPair.open(model)),
    addFriend: safe(agent => Network.send(MSG.PLAZA, { op: 'friend', agent })),
    tooFar: () => UI.toast(t('social.piCloser')),
    close: closeCard,
  });
  card = touch.host;
  touch.show(d, { agent: d.agent, model: m, name: shownName(m.name || ''), face, petName: d.pet ? nameOf(d.pet.id) : '', who: d.bot ? (pets.get(d.agent) || {}).b : `p:${d.agent}` });
  Sound.play('pop');
  cardUp();
}
/** Where a beast is hunted, in words: its regions on the hunting map, else only the free hunts. */
const whereOf = id => { const r = regionsOf(gameData, id); return r.length ? r.map(x => t(`duelmap.region_${x}`)).join(', ') : t('plaza.huntFree'); };
const ask = (id, kind, extra) => { asked = { id, kind, ...extra }; Network.send(MSG.PLAZA, { op: 'album', id }); };
/** The album's answer: a beast's card (a pen's animal I do not have yet shows grey and dim). */
function showBeast(d) {
  const a = asked;
  if (!active || !a || a.id !== d.id) return;
  asked = null;
  closeOthers(cardCloser);
  closeCard();
  cardFor = a.kind === 'pet' ? a.agent : null;
  penAt = a.kind === 'pen' ? a.at : null;
  card = el('div', 'pz-card pz-beast');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', nameOf(a.id));
  const pic = el('img', `pz-pic${d.stars ? '' : ' dark'}`);
  pic.alt = ''; pic.src = pictureUrl(a.id); pic.onerror = () => pic.remove();
  const words = el('span', 'pz-words');
  words.append(el('b', 'pz-nm', nameOf(a.id)));
  // one slim line: what I have of it, else "not yours yet · hunt in …" (a pet of theirs: whose set it is, and where it is hunted)
  const bits = [];
  if (a.kind === 'pet') bits.push(t('plaza.petTheirs'));
  bits.push(d.stars ? t('plaza.haveIt', { stars: '★'.repeat(Math.max(1, Math.min(5, d.stars))) }) : t('plaza.haveNot'));
  if (a.kind === 'pet' || !d.stars) bits.push(t('plaza.huntedIn', { where: whereOf(a.id) }));
  words.append(el('small', 'pz-pet', bits.join(' · ')));
  const who = el('span', 'pz-who');
  who.append(pic, words);
  card.append(who);
  document.body.append(card);
  Sound.play('pop');
  cardUp();
}
/** A person's squad as one small card: each Linh Thú with its stars and rarity (the rows came with the room's 'pets'). */
function showSquad(agent) {
  const m = modelOf(agent), row = pets.get(agent);
  if (!active || !m || !row) return;
  const list = membersOf(row);
  if (!list.length) return;
  closeOthers(cardCloser);
  closeCard();
  cardFor = agent;
  card = el('div', 'pz-card pz-beast pz-squad');
  card.setAttribute('role', 'dialog');
  card.append(el('b', 'pz-nm', t('plaza.squadOf', { name: shownName(m.name || '') })));
  const rows = el('span', 'pz-squad-rows');
  for (const b of list) {
    const r = el('span', `pz-squad-row rk-${gameData.spirits.species[b.id].rarity}`), pic = el('img', 'pz-squad-pic');
    pic.alt = ''; pic.src = pictureUrl(b.id); pic.onerror = () => pic.remove();
    r.append(pic, el('b', 'pz-squad-name', nameOf(b.id)), iconEl('span', 'pz-squad-stars', '★'.repeat(Math.max(1, Math.min(5, b.s || 1)))), el('small', 'pz-squad-rank', t(`duel.rank_${gameData.spirits.species[b.id].rarity}`)));
    rows.append(r);
  }
  card.append(rows);
  document.body.append(card);
  Sound.play('pop');
  cardUp();
}
async function challenge(who) {
  closeCard();
  try { (await loadGame()).openDuel({ home: 0, who }); } catch (e) { console.error(e); UI.toast(t('duel.noLoad')); }
}

/** A tap on the ground that no body took: it is a walk (and puts a card away). People's own bodies are taken in app.js (a mesh ray, only what is drawn). */
function tapped() {
  if (active && card) closeCard();
  return false;
}

/** People drawn right now (a model, a picture or the batch): above plaza.pets-room (tap-pick.js) others' companions are not pickable at all. */
function peopleDrawn() {
  let n = 0;
  for (const [, rem] of Multiplayer.remoteAgents) { const m = rem.model; if (m && m.g && !m._farOff && (drawn(m.g) || m._crowdFar || m._crowdInst)) n++; }
  return n;
}

/**
 * A tap by the finger's place on the screen (before the ground point): a pen's animal or another's Linh Thú whose DRAWN body the finger's ray strikes,
 * nearer than `limit` (a person already struck, app.js). Anything else is a walk. Companions: not at all in a crowded room, else a precise tap only.
 */
function tappedScreen(px, py, limit = Infinity) {
  if (!active) return false;
  const eng = getEngine();
  if (!eng || !eng.camera || !app.player) return false;
  const rays = tapRays(eng.camera, px, py, window.innerWidth, window.innerHeight), items = [];
  if (petsPickable(peopleDrawn())) {
    for (const [id, rem] of Multiplayer.remoteAgents) {
      const m = rem.model;
      if (!m || !m.g || !drawn(m.g)) continue;
      for (const pet of m._plazaSquad || []) {
        if (!pet.g || !pet.type || !drawn(pet.g)) continue;
        items.push({ id: { kind: 'pet', pet: pet.type, agent: id, squad: m._plazaSquad.length > 1 }, dist: bodyDist(rays, pet.g) });
      }
    }
  }
  const exhibits = (active.meta && active.meta.exhibits) || [];
  for (const an of active.world.animals || []) {
    if (an.isPet || !an.g || !drawn(an.g) || !exhibits.some(e => e.species.includes(an.type))) continue;
    items.push({ id: { kind: 'pen', pet: an.type, at: { x: an.g.position.x, z: an.g.position.z } }, dist: bodyDist(rays, an.g) });
  }
  let win = null;
  for (const it of items) if (it.dist != null && it.dist < limit && (!win || it.dist < win.dist)) win = it;
  if (!win) return false;
  const w = win.id;
  if (w.kind === 'pet') {
    const m = modelOf(w.agent); if (m) revealPetTag(m._plazaPet);
    if (w.squad) showSquad(w.agent); else ask(w.pet, 'pet', { agent: w.agent });
  } else ask(w.pet, 'pen', { at: w.at });
  return true;
}

/* ── In and out ─────────────────────────────────────────── */
function frame(dt, now) {
  if (!active) return;
  if (getWorld() !== active.world) { leave(); return; }
  seatSitters(active.world);
  updateCollectibles(now / 1000);
  if (now >= nextSync) { nextSync = now + SYNC_MS; syncPets(); }
  if (card && cardMe && app.player && Math.hypot(app.player.g.position.x - cardMe.x, app.player.g.position.z - cardMe.z) > CARD_MOVE) closeCard();
  if (card && cardFor !== null) {
    const m = modelOf(cardFor), me = app.player;
    if (!m || !me || Math.hypot(m.g.position.x - me.g.position.x, m.g.position.z - me.g.position.z) > CARD_FAR) closeCard();
  } else if (card && penAt && app.player && Math.hypot(penAt.x - app.player.g.position.x, penAt.z - app.player.g.position.z) > CARD_FAR) closeCard();
}

/** The world of Sở Thú stands (multiplayer.js built it from `data`). */
export const enter = safe(data => {
  const world = getWorld();
  // the line came back and the server joined the same room again: the world stands as it was, its meta is a new copy (not a failed build)
  if (active && world && active.world === world && world.zoneCtl) { active.meta = data.meta; return; }
  // the build failed (multiplayer.js said so): nothing to stand in, home again
  if (!world || !world.zoneCtl || world.zoneCtl.meta !== data.meta) { active = { meta: data.meta, world }; fail(new Error('the world of the zoo was not built')); return; }
  clearTimeout(homeTimer); homeTimer = 0;
  active = { meta: data.meta, world };
  document.body.classList.add('in-plaza');
  SocialPair.tapOpens(false); // (a tap on a person is this card's; it offers the actions card)
  stallOn();
  Network.send(MSG.PLAZA, { op: 'pets' }); // (every entry, a reconnect too: the server sends a row only when it changes, and a leave() above emptied mine)
  attachCollectibles(world, data.meta);
  if (spawns) { showCollectSpawns(spawns); spawns = null; }
  HudBar.setPlace('home', { icon: 'home', label: t('plaza.home'), onClick: safe(() => { Sound.play('click'); goHome(); }) }); // (Về nhà: the HUD row's, left of the four buttons)
  if (!models) models = Promise.all([import('../species-spirit.js'), import('../species-wild.js')]).catch(e => { models = null; throw e; });
  models.then(() => { nextSync = 0; }, fail); // (the Linh Thú models: then they can walk)
  if (!stopFrame) stopFrame = onFrame('plaza', safe(frame));
});

/** Out of Sở Thú (any other room joined). */
export function leave() {
  if (!active) return;
  clearTimeout(homeTimer); homeTimer = 0;
  closeCard();
  try { for (const row of pets.values()) dropPet(modelOf(row.a)); } catch (e) { console.error(e); }
  if (app.player) app.player._plazaPet = null;
  pets.clear();
  if (stopFrame) { stopFrame(); stopFrame = null; }
  HudBar.setPlace('home', null);
  document.body.classList.remove('in-plaza');
  SocialPair.tapOpens(true);
  stallOff();
  spawns = null;
  active = null;
}

/* ── Messages (registered once, when this part comes down) ─── */
Network.on('onPlaza', safe(d => {
  if (!d) return;
  if (d.op === 'pets') {
    if (d.whole) pets.clear();
    for (const row of d.list || []) { if (row.id || row.b) pets.set(row.a, row); else { const m = modelOf(row.a); if (m) dropPet(m); pets.delete(row.a); } }
    nextSync = 0;
  } else if (d.op === 'card') showCard(d);
  else if (d.op === 'album') showBeast(d);
  else if (d.op === 'home') { if (active) coverUp(t('plaza.goingHome'), 12000, t('plaza.placeHome')); }
}));
Network.on('onCollectSpawn', safe(d => { if (active) showCollectSpawns(d); else spawns = d; }));
Network.on('onGameResult', safe(r => { if (active && r && r.op === 'collect' && (r.ok ? r.id : r.gone)) removeCollectible(r.ok ? r.id : r.gone); }));
Network.on('onPlayerLeave', safe(d => { const id = d && (d.agentId || d.id); if (id === cardFor) closeCard(); if (pets.has(id)) pets.delete(id); }));
onGroundTap(() => { try { return tapped(); } catch (e) { fail(e); return false; } });
onScreenTap((px, py, limit) => { try { return tappedScreen(px, py, limit); } catch (e) { fail(e); return false; } });
onPersonTap(model => {
  if (!active) return false;
  for (const [id, rem] of Multiplayer.remoteAgents) if (rem.model === model) { Network.send(MSG.PLAZA, { op: 'who', agent: id }); return true; }
  return false;
});
