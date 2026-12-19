/**
 * Back home: Nana runs in from the gate with the beast she won over her head, it hops off and stays; or bruised, three
 * hens after her. And the yard's beasts (the ones won before, MSG.DUEL 'yard'): the game's own animals, a few of them.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Registry } from '../../engine/registry.js';
import { Network } from '../../network.js';
import { getEngine, getWorld } from '../state.js';
import { app } from '../player.js';
import { AutoWalk } from '../auto-walk.js';
import { onFrame } from '../frame-hooks.js';
import { fxPuffs, fxSparks } from '../fx.js';
import { homesteadState, WATER_Y } from '../homestead/index.js';
import { habitatOf, waterRectOf, yardSuits, yardSpawn, landOf, roamOf, roamPlan } from '@shared/duel/yard';
import { spotAt } from '@shared/homestead';
import { randPoint, hitsObst, inParts } from '../nav.js';
import { Ambience } from '../ambience.js';
import { Sound } from '../../audio/sound.js';
import { makeBeast } from './beast.js';
import { NO_AURA, auraSource } from '../linh-aura.js';
import { bruise } from './bruise.js';

const B = gameData.duel.back, ROAM = roamOf(gameData);
const OVERHEAD = 1.95, RUN_MAX = 24, NEAR = 3.4, WAIT_MS = 2500, HENS = 3, SIZE = 1.5, SIZE_MOST = 2.2;
let ready = null;
// the carry home waiting for the server's placing at the gate (only that correction carries a heading; a late one of the move check is not it)
let gateWait = null, gateHeard = false;
/** The Linh Thú and the wild animals join the game's own (once). */
const models = () => ready || (ready = Promise.all([import('../species-spirit.js'), import('../species-wild.js')]));
/** The yard's land here, in the world: the whole raised ground of the home (its rects are the land edge), water, the house's box and every placed piece kept out (the homestead's own data; no coordinate of ours). */
function landHere(h) {
  const L = landOf(gameData), o = h.origin, at = ([x1, z1, x2, z2]) => [x1 + o.x, z1 + o.z, x2 + o.x, z2 + o.z];
  const box = at(L.box), rects = L.obst.map(at).map(rect => ({ id: 'yard', rect }));
  return { box, parts: L.parts.map(at), obst: [...rects, ...h.solids.filter(s => !s.water)] };
}
/** A place on the yard's land a body of radius `r` may stand: on the land, clear of water, the house and the pieces. */
const landFree = (sp, x, z, r) => inParts(sp, x, z, r) && !hitsObst(sp.obst, x, z, r + 0.2);

/* ── The yard ───────────────────────────────────────────── */
let herd = null; // { home, space, list: [animal] }
function herdOf(h) {
  if (herd && herd.home === h) return herd;
  const L = landHere(h), world = getWorld();
  const space = world.addSpace(L.box[0], L.box[1], L.box[2], L.box[3], h.data.slab.height, L.obst, L.parts);
  h.mine.spaces.push(space); // (the homestead takes back what was added to it on leaving)
  const y = herd = { home: h, space, list: [], t: 0 };
  auraSource(() => (herd && herd.home === homesteadState() && herd === y ? y.list : null)); // (their aura: linh-aura.js)
  const off = onFrame('yardRoam', dt => { if (herd !== y || y.home !== homesteadState()) { off(); return; } y.t -= dt; if (y.t <= 0) { y.t = ROAM.seconds[0] + Math.random() * (ROAM.seconds[1] - ROAM.seconds[0]); roam(y); } });
  return herd;
}
/** Each land beast turns for its next stretch: by night to the house, by day now and then to the player, else over the whole land (the wander of ai.js follows `follow`). */
function roam(y) {
  const me = app.player, house = spotAt(y.home.origin, 'spawn'), anchor = { g: { position: { x: house.x, z: house.z } } };
  for (const a of y.list) {
    if (a.sp !== y.space) continue; // (a water beast keeps its pond)
    const near = !!me && Math.hypot(me.g.position.x - a.g.position.x, me.g.position.z - a.g.position.z) < ROAM.nearMax;
    const plan = roamPlan(ROAM, Ambience.night, Math.random(), near);
    a.follow = plan === 'house' ? anchor : plan === 'player' ? me : null;
  }
}
/** The yard's water to live in, as the homestead's data lays it (a space on the water, made once): null when there is none wide enough. */
function waterSpace(h, y) {
  if (y.water !== undefined) return y.water;
  const r = waterRectOf(gameData, h.data.pieces), o = h.origin;
  y.water = r ? getWorld().addSpace(o.x + r[0], o.z + r[1], o.x + r[2], o.z + r[3], h.data.slab.height + WATER_Y, h.solids.filter(s => !s.water)) : null;
  if (y.water) h.mine.spaces.push(y.water);
  return y.water;
}
function add(h, id, at = null) {
  if (!Registry.animals.get(id)) return;
  const world = getWorld(), y = herdOf(h);
  if (y.list.some(a => a.type === id)) return;
  const habitat = habitatOf(gameData, id), wet = habitat === 'water' || habitat === 'shore';
  const s = wet ? waterSpace(h, y) : y.space;
  if (!s || !yardSuits(habitat, wet ? [s.x1, s.z1, s.x2, s.z2] : null)) return; // not made for this yard: it does not come out
  const [sx, sz] = wet ? yardSpawn([s.x1, s.z1, s.x2, s.z2], y.list.length) : [0, 0], p = wet ? { x: sx, z: sz } : at && landFree(s, at.x, at.z, 0.8) ? at : randPoint(s, 0.8), x = p.x, z = p.z; // (land: where it hopped off, else a free place anywhere on the land)
  // (isSpirit: the Linh Thú's own menus leave it alone; an ordinary species is petted and fed like the home's animals: animal-actions.js, feed-toss.js)
  const a = world.spawnAnimal(id, 1, s, x, z, { isSpirit: true, aura: NO_AURA, noShadow: true }); // (its aura: linh-aura.js; nothing more for the shadow map)
  if (wet && a.def.hover) a.def = { ...a.def, hover: (an, t) => B.water.hover + Math.sin(t * 1.3 + an.ph) * 0.04 }; // whatever swims here rides just under the surface (a fish, a sea turtle, an otter), not a metre up as in its tank
  const box = new THREE.Box3().setFromObject(a.g).getSize(new THREE.Vector3()), long = Math.max(box.x, box.y, box.z) || 1;
  const k = (a.def && a.def.sizeK && a.def.sizeK('pen')) || Math.min(SIZE_MOST, Math.max(1, SIZE * Math.pow(long / SIZE, 0.35))) / long; // (a Linh Thú: its rank's size, game-data spirits.size)
  a.g.scale.multiplyScalar(k); a.r *= k; a.r = Math.min(0.8, a.r);
  if (a.def && a.def.sizeK && !wet) a.r = Math.min(1, Math.max(a.r, 0.2 * long * k)); // (a long Linh Thú keeps a wider berth from the fence and its neighbours)
  y.list.push(a); h.mine.animals.push(a);
  if (y.list.length > B.yard) leave(y, y.list[0]);
}
function leave(y, a) {
  const world = getWorld(), out = (list, x) => { const i = list.indexOf(x); if (i >= 0) list.splice(i, 1); };
  out(y.list, a); out(a.sp.agents, a); out(world.animals, a); out(y.home.mine.animals, a);
  if (a.g.parent) a.g.parent.remove(a.g);
}
/** The home is drawn (a moment after the room is joined). */
async function homeDrawn() {
  for (let i = 0; i < 40; i++) { const h = homesteadState(); if (h && app.player && h.world === getWorld()) return h; await new Promise(r => setTimeout(r, 250)); }
  return null;
}
/** `sync`: the yard is exactly `ids` (the pen let one loose or brought one back), else only adds. */
export async function yard(ids, sync = false) {
  const [h] = await Promise.all([homeDrawn(), models()]);
  if (!h || h !== homesteadState()) return;
  if (sync && herd && herd.home === h) for (const a of herd.list.slice()) if (!ids.includes(a.type)) leave(herd, a);
  for (const id of ids) add(h, id);
}

/* ── Coming home ────────────────────────────────────────── */
/** At the gate: the server puts her there. */
function toGate() {
  return new Promise(done => {
    let over = false;
    const go = () => { if (!over) { over = true; if (gateWait === go) gateWait = null; setTimeout(done, 60); } };
    if (!gateHeard) { gateHeard = true; Network.on('onPosCorrect', d => { if (gateWait && d && typeof d.heading === 'number') gateWait(); }); } // (one listener for every carry)
    gateWait = go;
    setTimeout(go, WAIT_MS);
    Network.send(MSG.DUEL, { op: 'home' });
  });
}
export async function comeHome({ beast, hurt }) {
  await models();
  const h = homesteadState();
  if (!h || !app.player) return;
  if (hurt) bruise(app.player, B.hurtSeconds); // before she is seen
  await toGate();
  if (h !== homesteadState()) return;
  const to = spotAt(h.origin, 'spawn'); // (she stops at the home's own spawn place)
  AutoWalk.pick(to.x, to.z);
  AutoWalk.go({ quiet: true, resume: true });
  if (hurt) { hens(); showFace(); }
  else if (beast) carried(h, beast, to);
}

/** A beast out of the pictures of the duel, in the world: `step(dt, t)` each frame until it says true. */
function actor(id, size, step) {
  const world = getWorld(), b = makeBeast(id, { size });
  let t = 0;
  world.dynamicRoot.add(b.root);
  const off = onFrame('duelHome', dt => {
    dt = Math.min(0.05, dt); t += dt;
    const me = app.player;
    if (!me || getWorld() !== world || step(b, dt, t, me)) { off(); b.free(); return; }
    b.update(dt);
  });
  return b;
}
const ground = (x, z) => { const w = getWorld(); return w && w.lifts.length ? w.liftAt(x, z) : 0; };

/** Over her head, kicking; in the yard (or when she stops) it hops off and stays. */
function carried(h, id, to) {
  let hop = null;
  actor(id, 1.25, (b, dt, t, me) => {
    const p = me.g.position, m = b.m;
    if (!hop) {
      m.x = p.x; m.z = p.z; b.floor = p.y + (OVERHEAD + (me.headLift || 0) + (me.flairLift || 0)) * (me.g.scale.y || 1); m.y = Math.abs(Math.sin(t * 9)) * 0.06;
      m.h = me.g.rotation.y + Math.PI / 2; m.roll = Math.sin(t * 13) * 0.16; m.paw = Math.sin(t * 16) * 0.5; m.wing = Math.abs(Math.sin(t * 10)) * 0.7; m.run = 2;
      const there = Math.hypot(p.x - to.x, p.z - to.z) < NEAR;
      if (!there && t < RUN_MAX && (AutoWalk.walking || t < 1)) return false;
      const a = me.g.rotation.y, x = there ? p.x + Math.cos(a) * 1.7 : to.x, z = there ? p.z - Math.sin(a) * 1.7 : to.z;
      hop = { t: 0, x0: m.x, z0: m.z, y0: b.floor, x: p.x + Math.cos(a) * 1.7, z: p.z - Math.sin(a) * 1.7, at: { x, z } };
      Sound.play('boing');
      return false;
    }
    hop.t += dt;
    const k = Math.min(1, hop.t / 0.7);
    m.x = hop.x0 + (hop.x - hop.x0) * k; m.z = hop.z0 + (hop.z - hop.z0) * k;
    b.floor = hop.y0 + (ground(hop.x, hop.z) - hop.y0) * k; m.y = 4 * k * (1 - k) * 0.9; m.roll = 0; m.paw = 0; m.spin = k * Math.PI * 2;
    if (k < 1) return false;
    fxPuffs(hop.x, hop.z, { count: 10, base: ground(hop.x, hop.z), y: 0.2, spread: 0.8 });
    fxSparks(hop.x, ground(hop.x, hop.z) + 1, hop.z, { count: 16, color: 0xffd23f, speed: 2.4, up: 3 });
    Sound.play('beast_caught'); Sound.animal(id);
    const s = herdOf(h).space, r = 0.8; // it lives in the yard: from here, or from the spawn place when she stopped on water, a piece or the house
    add(h, id, landFree(s, hop.x, hop.z, r) ? { x: hop.x, z: hop.z } : to);
    return true;
  });
}

/** Once she has stopped she turns to whoever looks: the bruise is the joke. */
function showFace() {
  let t = 0;
  const me = app.player, off = onFrame('duelFace', dt => {
    t += dt;
    if (app.player !== me || t > RUN_MAX) { off(); return; }
    if (t < 1 || AutoWalk.walking) return;
    off();
    const eye = getEngine().camera.position, p = me.g.position;
    me.heading = me.g.rotation.y = Math.atan2(-(eye.z - p.z), eye.x - p.x);
  });
}

/** Three hens after her, pecking at her heels. */
function hens() {
  for (let i = 0; i < HENS; i++) {
    const me = app.player.g.position, at = { x: me.x + 3 + i * 0.7, z: me.z + (i - 1) * 0.8 };
    actor('chicken', 0.55, (b, dt, t, who) => {
      const p = who.g.position, m = b.m, dx = p.x - at.x + (i - 1) * 0.5, dz = p.z - at.z + (i % 2 ? 0.5 : -0.4), d = Math.hypot(dx, dz) || 1;
      if (d > 0.75) { const go = Math.min(d, (B.speed + Math.max(0, d - 2) * 2) * dt); at.x += dx / d * go; at.z += dz / d * go; m.run = 6; } else m.run = 0;
      m.x = at.x; m.z = at.z; b.floor = ground(at.x, at.z); m.h = Math.atan2(-dz, dx);
      m.y = Math.abs(Math.sin(t * 13 + i)) * 0.14; m.tilt = -Math.abs(Math.sin(t * 15 + i * 2)) * 0.6; m.wing = Math.abs(Math.sin(t * 20));
      if (Math.floor(t * 1.4) !== b.cluck) { b.cluck = Math.floor(t * 1.4); if (b.cluck % HENS === i) Sound.animal('chicken'); }
      const end = B.hensSeconds + i * 0.25;
      if (t > end - 0.3) m.s = Math.max(0.001, (end - t) / 0.3);
      if (t < end) return false;
      fxPuffs(at.x, at.z, { count: 5, base: b.floor, y: 0.2, spread: 0.4, color: 0xfff6e0 });
      return true;
    });
  }
}
