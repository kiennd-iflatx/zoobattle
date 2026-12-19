/**
 * Chuồng Linh Thú in the world: the cozy wooden pen (./pen-cozy.js, its look changing with the level) stands on the home's
 * empty plot, its gate in the plot's opening (the plot's rope is the only fence); the eggs of the nest lie on the straw nest, the Linh Thú let loose roam the yard
 * round it as the yard's do (game/duel/home.js: spawnAnimal in a space, sized the same; their aura: game/linh-aura.js). Built
 * from the server's 'look' (everyone in the home sees it); the nest is solid on this side only (a rect). Its owner opens it from anywhere within 2.4 m of its fence (the hand button: the whole pen is one area) or by a
 * tap on it; when the next level is within the owner's purse the sign at the gate shows a gold plaque (./pen-sign.js).
 *   showPen(look) / dropPen() / penSpot() (the gate's front) / onPen(x, z) (a tap on it) / jiggle() / altarAt()
 */
import { staticShadowCaster } from '../../engine/shadow-cache.js';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { Registry } from '../../engine/registry.js';
import { getWorld, getEngine } from '../state.js';
import { app } from '../player.js';
import { onFrame } from '../frame-hooks.js';
import { fxSparks, fxPuffs } from '../fx.js';
import { homesteadState } from '../homestead/index.js';
import { Profile } from '../profile-state.js';
import { spiritEgg, EGG_TIERS } from '../spirit-egg.js';
import { NO_AURA, auraSource } from '../linh-aura.js';
import { Settings } from '../settings.js';
import { AnimalAI } from '../ai.js';
import { PenRise } from './pen-rise.js';
import { eggGlints } from './egg-glints.js';
import { levelsUp, showsRise } from './pen-rise-rules.js';
import { eggOrder } from './egg-order.js';
import { kit } from '../../engine/kit.js';
import { PenCue } from './pen-cue.js';
import { boxRect, pickByRect } from './screen-pick.js';
import { penExtras } from './pen-extras.js';
import { penSign } from './pen-sign.js';
import { penFence, disposeFence } from './pen-fence.js';
import { buildCozyPen, lookOf, NEST, NEST_SPOTS, nestLayout, LOOSE_SPOTS, SOLIDS, HW, HD, GATE_AT } from './pen-cozy.js';
const calm = () => Settings.get('reduceMotion');

/* The full chest brims over: round coins piled over the rim and spilled in front (one instanced mesh, shared geometry and material, built when first needed) and a wobble now and then. No text. */
const HEAP = [[-0.05, 0.5, 0.08, 0], [0.06, 0.5, -0.1, 0.5], [0, 0.57, 0, 1.1], [-0.08, 0.48, -0.2, 1.9], [0.04, 0.48, 0.22, 2.6], [-0.42, 0.04, 0.12, 0.3], [-0.55, 0.04, -0.1, 1.4], [-0.48, 0.04, -0.26, 0.9], [-0.62, 0.04, 0.2, 2.2]]; // [x, y, z, turn]: in the chest's own frame: on the heap over the rim, then spilled on the ground in front
let heapMesh = null;
function heap() {
  if (!heapMesh) {
    heapMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 10), [kit.customMat('penHeapRim', () => kit.toonMat({ color: 0xc7950f, emissive: 0x8a5a00, emissiveIntensity: 0.3 })), kit.customMat('penHeap', () => kit.toonMat({ color: 0xffd23f, emissive: 0xffb800, emissiveIntensity: 0.35 })), kit.customMat('penHeap', () => kit.toonMat({ color: 0xffd23f, emissive: 0xffb800, emissiveIntensity: 0.35 }))], HEAP.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    HEAP.forEach(([x, y, z, a], i) => { e.set((i % 3 - 1) * 0.18, a, (i % 2 ? 1 : -1) * 0.14); m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), one); heapMesh.setMatrixAt(i, m); });
    heapMesh.castShadow = false; heapMesh.frustumCulled = false; heapMesh.name = 'penHeap';
  }
  return heapMesh;
}
/** The jar brims (the owner's own, full) or not: the heap shown or taken off, the jar rocking while it is full. */
function brim(on, now) {
  const jar = live.pen.jar, h = heap();
  if (on && h.parent !== jar) jar.add(h);
  else if (!on && h.parent) h.removeFromParent();
  jar.rotation.z = on && !calm() ? Math.sin(now / 1000 * 9) * 0.06 * Math.max(0, Math.sin(now / 1000 * 1.4)) : 0;
}

const L = gameData.linhPen;
const SCALE = L.shrine.scale || 1; // the pen is drawn in its own metres and stands this much bigger on the plot
const SIZE = 1.5, SIZE_MOST = 2.2, TAP_M = 1.4;
let ready = null;
/** The Linh Thú models join the game's own (once: the duel's yard asks for the same chunk). */
const models = () => ready || (ready = import('../species-spirit.js'));

let live = null; // { h, world, root, pen, level, cos, sin, cx, cz, solids, space, herd: Map id → animal, eggs: Map id → { egg, at }, stop, point, sign, up }
let roomNow = 0;

const rad = d => (d || 0) * Math.PI / 180;
/** Pen-local metres (front = +z) → the world. */
function toWorld(x, z) { const { cos, sin, cx, cz } = live; x *= SCALE; z *= SCALE; return { x: cx + x * cos + z * sin, z: cz - x * sin + z * cos }; }
/** The world → pen-local metres. */
function toLocal(x, z) { const { cos, sin, cx, cz } = live, dx = x - cx, dz = z - cz; return { x: (dx * cos - dz * sin) / SCALE, z: (dx * sin + dz * cos) / SCALE }; }
/** The world's axis-aligned box of the pen-local rect [x1, z1, x2, z2]. */
function boxOf([x1, z1, x2, z2]) {
  const c = [[x1, z1], [x2, z1], [x2, z2], [x1, z2]].map(([x, z]) => toWorld(x, z));
  return [Math.min(...c.map(p => p.x)), Math.min(...c.map(p => p.z)), Math.max(...c.map(p => p.x)), Math.max(...c.map(p => p.z))];
}

/** The room changed (Network onJoined): a look still waiting for its home belongs to a place left. */
export function leftRoom() { roomNow++; }
/** The home is drawn (a moment after the room is joined; a weak device takes long: wait up to two minutes, not ten seconds, as long as it is the same room). */
async function homeDrawn(room) {
  for (let i = 0; i < 480; i++) {
    const h = homesteadState();
    if (h && app.player && h.world === getWorld()) return h;
    if (room !== roomNow) return null;
    await new Promise(r => setTimeout(r, 250));
  }
  return null;
}

/** What the sign at the gate shows its owner: 'up' (the next level is within the purse), 'max' (the top level), or nothing. */
function cueOf() {
  if (!live || !live.mine) return null;
  if (live.level >= gameData.linhPen.upgrades.length) return 'max';
  return live.up > 0 && !!Profile.state && Profile.state.coins >= live.up ? 'up' : null;
}
function build(h, level) {
  const world = h.world, y = h.data.slab.height, a = rad(L.shrine.face);
  const cx = h.origin.x + L.shrine.x, cz = h.origin.z + L.shrine.z;
  const root = new THREE.Group();
  root.position.set(cx, y, cz); root.rotation.y = a; root.scale.setScalar(SCALE);
  world.dynamicRoot.add(root);
  live = { h, world, root, pen: null, level: -1, cos: Math.cos(a), sin: Math.sin(a), cx, cz, y, herd: new Map(), eggs: new Map(), mine: false, up: 0 };
  dress(level);
  live.glints = eggGlints(root);
  live.extras = penExtras({ world, herd: live.herd, pen: () => live.pen, toWorld }); // (the gate's coin jar, the laid coins: ./pen-extras.js)
  // the nest is solid (the fence and its opening are the homestead's own solids: homestead piece plot_rope)
  live.solids = SOLIDS.map(r => ({ rect: boxOf(r) }));
  world.playerObst.push(...live.solids);
  // the yard the Linh Thú roam: the plot, inside its rope, round the pen and the plot's own things
  const plot = h.data.pieces.find(p => p.id === 'plot'), [x1, z1, x2, z2] = plot.rect, m = 0.7;
  live.space = world.addSpace(h.origin.x + x1 + m, h.origin.z + z1 + m, h.origin.x + x2 - m, h.origin.z + z2 - m, y, [...h.solids.filter(s => !s.water), ...live.solids]);
  h.mine.spaces.push(live.space); // (the homestead takes it back on leaving)
  // the hand button: the whole pen is one area (within 2.4 m of its fence); `x, z` = the gate's front, where a walk there (the home quests) ends
  const gate = toWorld(GATE_AT.x + 1.3, GATE_AT.z); // (just inside the plot's opening)
  live.point = { kind: 'linh_pen', x: gate.x, z: gate.z, face: null, occ: null, rect: boxOf([-HW, -HD, HW, HD]) };
  live.sign = penSign(h, y); world.dynamicRoot.add(live.sign.group);
  let check = 0;
  live.stop = onFrame('linhPen', (dt, now) => {
    if (!live || getWorld() !== world || homesteadState() !== h) { dropPen(); return; }
    live.pen.tick(now / 1000, dt);
    live.extras.tick(now, dt, live.mine);
    if (PenRise.busy()) PenRise.update(dt);
    const calmNow = calm(), still = calmNow || Settings.get('quality') === 'low';
    for (const { egg, at } of live.eggs.values()) { egg.update(now / 1000, !still); egg.g.rotation.z = at && at <= Date.now() && !calm() ? Math.sin(now / 1000 * 9) * 0.07 * Math.max(0, Math.sin(now / 1000 * 1.4)) : 0; } // (ready: it trembles now and then, its rarity's shine showing)
    live.glints.tick(now / 1000, [...live.eggs.values()].map(x => x.egg), !still); // (twinkles: one instanced mesh; off on Thấp and reduced motion)
    if (now > check) { check = now + 700; live.cue = cueOf(); live.sign.set(live.cue); if (live.mine) { const c = PenCue.get(); live.brims = !!(c && c.jar.full && c.jar.coins > 0); } else live.brims = false; }
    live.sign.tick(now, live.cue === 'up' && !still);
    if (live.brims || heapMesh && heapMesh.parent) brim(live.brims, now);
  });
  auraSource(() => (live && live.world === world ? [...live.herd.values()] : null)); // (their aura: linh-aura.js)
}

/** The pen of this level stands. A step up in a pen already standing plays the level-up (./pen-rise.js: the old pen sinks in blocks
 *  and dust, the new one rises storey by storey, the Linh Thú let loose run to it); the eggs lie on the root, so they stay put meanwhile. */
function dress(level) {
  if (live.level === level) return;
  if (heapMesh && heapMesh.parent) heapMesh.removeFromParent(); // (the new jar gets it again at the next look)
  const was = live.level, old = live.pen;
  for (const { egg } of live.eggs.values()) { if (egg.g.parent) egg.g.parent.remove(egg.g); live.root.add(egg.g); }
  live.pen = buildCozyPen(level);
  const show = showsRise(was, level, lv => lookOf(lv).form) && !!old; // a new family: the pen rises in the world, its new fence with it
  let fences = null;
  if (live.fenceForm !== live.pen.form) { // the fence changes its material with the family (a step inside a family keeps it)
    const was = live.fence;
    live.fence = penFence(live.h, live.y, live.pen.form); live.fenceForm = live.pen.form;
    if (show && was) fences = { old: was, now: live.fence }; else if (was) disposeFence(was);
    for (const o of live.fence.children) if (o.isMesh && o.castShadow && !o.isInstancedMesh) staticShadowCaster(o, true);
    live.world.dynamicRoot.add(live.fence);
  }
  for (const o of live.pen.group.children) if (o.isMesh && o.castShadow && !o.isInstancedMesh && !o.customDepthMaterial) staticShadowCaster(o, true); // (the pen never moves: its shadow is drawn only when the still shadows change)
  live.level = level;
  live.root.add(live.pen.group);
  if (live.extras) live.extras.rejar();
  if (show) rise(old, level, fences);
  else { if (levelsUp(was, level)) plainUp(); if (old) old.dispose(); }
}
/** A plain step inside a family: no cinematic, a short glitter on the nest and a puff (the panel flashes its level line). */
function plainUp() {
  const p = toWorld(NEST.x, NEST.z);
  fxSparks(p.x, live.y + 0.9, p.z, { count: calm() ? 6 : 16, color: 0xffd23f, speed: 2.4, up: 2.2 });
  if (!calm()) fxPuffs(p.x, p.z, { count: 6, y: 0.3, base: live.y, spread: 1.0, color: 0xf0d58a, dur: 0.7, rise: 0.6 });
}
/** The whole plot (the fenced yard) is what the camera frames and the dust rings round; the new fence rises with the new nest. */
function rise(old, level, fences) {
  const [x1, z1, x2, z2] = live.h.data.pieces.find(p => p.id === 'plot').rect, ox = live.h.origin.x, oz = live.h.origin.z;
  const box = new THREE.Box3().setFromObject(live.pen.group), { herd } = live;
  const gather = (x, z, r, sec) => { for (const a of herd.values()) AnimalAI.callAnimal(a, sec); };
  PenRise.play({ pen: { x: ox + (x1 + x2) / 2, z: oz + (z1 + z2) / 2, hw: (x2 - x1) / 2, hd: (z2 - z1) / 2 }, old: old.group, house: live.pen.group, level, name: null, mine: live.mine,
    fences: fences && { old: fences.old, now: fences.now, dropOld: () => disposeFence(fences.old) },
    height: Math.max(2, box.max.y), hooks: { gather } });
}

/** Straw under the lined eggs (one level per handful, 0..straw.perEgg): level 1 a ring of lying strands, 2 a second wider ring, 3 upright tufts
 *  leaning on the egg. Two instanced meshes (light and dark straw) for the whole nest: two draw calls however many eggs. */
const STRAW_CAP = NEST_SPOTS.length * 18;
const STRAW_BOX = new THREE.BoxGeometry(1, 1, 1);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _sc = new THREE.Vector3();
function strawMeshes() {
  if (live.straw) return live.straw;
  const mk = c => { const m = new THREE.InstancedMesh(STRAW_BOX, kit.mat(c), STRAW_CAP); m.count = 0; m.frustumCulled = false; live.root.add(m); return m; };
  return (live.straw = [mk(0xf8dc82), mk(0xe0a940)]);
}
/** [light, dark] lists of [dx, dy, dz, w, h, d, yaw, lean] (egg-centred, nest metres) for a level of straw. */
function strawTufts(level, spot = 0) {
  const out = [[], []], r = (k) => { const x = Math.sin((spot + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const ring = (n, rad, w, h, d, from, lean, dark, k0) => { for (let i = 0; i < n; i++) { const a = from + i / n * Math.PI * 2 + (r(k0 + i) - 0.5) * 0.4; out[(i + dark) % 2].push([Math.cos(a) * rad, h / 2, Math.sin(a) * rad, w, h, d, -a + Math.PI / 2, lean + (r(k0 + i + 9) - 0.5) * 0.2]); } };
  if (level >= 1) ring(6, 0.27, 0.3, 0.07, 0.1, 0.3, 0, 0, 0);
  if (level >= 2) ring(6, 0.37, 0.32, 0.09, 0.11, 0.9, 0, 1, 20);
  if (level >= 3) ring(6, 0.25, 0.08, 0.26, 0.08, 0.6, 0.4, 0, 40);
  return out;
}
function dressStraw(list, lay) {
  const [lt, dk] = strawMeshes(), cap = STRAW_CAP;
  let nl = 0, nd = 0;
  list.forEach((e, i) => {
    if (!(e.straw > 0)) return;
    const [sx, sz] = lay.spots[i], parts = strawTufts(Math.min(e.straw, L.straw.perEgg), i), kk = lay.k;
    parts.forEach((rows, w) => rows.forEach(([dx, dy, dz, sw, sh, sd, yaw, lean]) => {
      const mesh = w ? dk : lt, n = w ? nd : nl;
      if (n >= cap) return;
      _e.set(lean, yaw, 0); _q.setFromEuler(_e); _p.set(NEST.x + sx + dx * kk, NEST.y + 0.01 + dy * kk, NEST.z + sz + dz * kk); _sc.set(sw * kk, sh * kk, sd * kk);
      mesh.setMatrixAt(n, _m.compose(_p, _q, _sc));
      if (w) nd++; else nl++;
    }));
  });
  lt.count = nl; dk.count = nd; lt.instanceMatrix.needsUpdate = dk.instanceMatrix.needsUpdate = true;
}

const held = new Set(); // Linh Thú ids whose egg is hatching now: their model stays hidden until the show lets it out
let eggList = []; // (the last list laid)
/** An egg just given (the reply of a purchase or a lay): on the nest at once, before the look comes. */
export function penAddEgg(e) { if (live && e && !eggList.some(x => x.id === e.id)) layEggs([...eggList, e]); }
/** The eggs on the nest: one a spot (in the order they were laid: an egg keeps its spot), a ready one cracked. */
function layEggs(list) {
  const now = Date.now(); eggList = list;
  for (const [id, e] of live.eggs) { if (!list.some(x => x.id === id)) { live.root.remove(e.egg.g); live.eggs.delete(id); } }
  const spots = eggOrder(list).slice(0, NEST_SPOTS.length);
  const lay = nestLayout(spots.length);
  spots.forEach((e, i) => {
    let got = live.eggs.get(e.id);
    // (the egg's shell in its rarity's own colour, so it reads at dusk; the newcomer's cream one for a rarity without a tier)
    if (!got) { got = { egg: spiritEgg(EGG_TIERS[e.rarity] ? e.rarity : 'dawn', (gameData.spirits.rarities[e.rarity] || {}).egg) }; got.egg.g.traverse(o => { o.castShadow = false; }); live.root.add(got.egg.g); live.eggs.set(e.id, got); }
    const [sx, sz] = lay.spots[i];
    got.egg.g.position.set(NEST.x + sx, NEST.y, NEST.z + sz);
    got.egg.g.scale.setScalar(lay.scale); // (every tier the same size in the nest: none towers over the others)
    got.egg.cracks(e.hatchAt <= now ? 0.6 : 0);
    got.at = e.hatchAt;
    const span = ((gameData.spirits.rarities[e.rarity] || {}).hatchHours || 1) * 3.6e6, near = e.hatchAt - now; // (the last tenth of its time: it breathes and wobbles)
    got.egg.hatching(near <= 0 ? 1 : near < span * 0.1 ? 1 - near / (span * 0.1) * 0.6 : 0);
    if (got.straw !== undefined && (e.straw | 0) > got.straw) { const p = toWorld(NEST.x + sx, NEST.z + sz); fxPuffs(p.x, p.z, { count: 6, y: 0.2, base: live.y + (NEST.y + 0.1) * SCALE, spread: 0.5, color: 0xf0d58a, dur: 0.6, rise: 0.5 }); } // (a handful just laid: a small puff)
    got.straw = e.straw | 0;
  });
  dressStraw(spots, lay);
}

/** The Linh Thú let loose: the ones gone leave, the new ones come (sized as the yard's; the yard's twin steps aside). */
function herd(list) {
  const { world, h, space } = live, ids = list.map(b => b.id);
  for (const [id, a] of live.herd) if (!ids.includes(id)) { out(a); live.herd.delete(id); }
  ids.forEach((id, n) => {
    if (live.herd.has(id) || !Registry.animals.get(id)) return;
    for (const twin of h.mine.animals.filter(x => x.isSpirit && x.type === id && !x._pen)) out(twin); // (the duel's yard showed it)
    const inside = LOOSE_SPOTS[n % LOOSE_SPOTS.length], at = toWorld(inside[0], inside[1]); // (they start on the open floor of the pen: in view; the gate lets them out)
    const x = at.x + 0.18 * Math.floor(n / LOOSE_SPOTS.length), z = at.z;
    const a = world.spawnAnimal(id, 1, space, x, z, { isSpirit: true, aura: NO_AURA, _pen: true, noShadow: true });
    if (held.has(id)) a.g.visible = false; // (hatching now: it is inside the egg until the pop)
    fit(a);
    h.mine.animals.push(a); live.herd.set(id, a);
  });
}
/** A Linh Thú sized as the pen's (the yard's own size rule: a small one grows a little, a big one stays under SIZE_MOST). */
function fit(a) {
  const box = new THREE.Box3().setFromObject(a.g).getSize(new THREE.Vector3()), long = Math.max(box.x, box.y, box.z) || 1;
  const k = (a.def && a.def.sizeK && a.def.sizeK('pen')) || Math.min(SIZE_MOST, Math.max(1, SIZE * Math.pow(long / SIZE, 0.35))) / long; // (a Linh Thú: its rank's size, game-data spirits.size)
  a.g.scale.multiplyScalar(k); a.r = Math.min(0.8, a.r * k);
  if (a.def && a.def.sizeK) a.r = Math.min(1, Math.max(a.r, 0.2 * long * k)); // (a long Linh Thú keeps a wider berth from the fence and its neighbours)
}
function out(a) {
  const { world, h, space } = live, drop = (list, x) => { const i = list ? list.indexOf(x) : -1; if (i >= 0) list.splice(i, 1); };
  drop(space.agents, a); drop(a.sp && a.sp.agents, a); drop(world.animals, a); drop(h.mine.animals, a);
  if (a.g.parent) a.g.parent.remove(a.g);
}

/** What the server says the pen holds: built once the home stands, then kept up to date. */
export async function showPen(look) {
  const room = roomNow, [h] = await Promise.all([homeDrawn(room), models()]);
  if (!h || room !== roomNow || h !== homesteadState()) return;
  if (!live || live.h !== h) { dropPen(); build(h, look.level | 0); }
  dress(look.level | 0);
  live.mine = !!look.mine;
  live.up = look.mine ? look.up | 0 : 0;
  const pts = live.world.points, i = pts.indexOf(live.point);
  if (live.mine && i < 0) { pts.push(live.point); h.mine.points.push(live.point); }
  layEggs(look.eggs || []);
  herd(look.beasts || []);
}

export function dropPen() {
  held.clear();
  if (!live) return;
  eggList = [];
  const { world, root, pen, solids } = live, drop = (list, x) => { const i = list ? list.indexOf(x) : -1; if (i >= 0) list.splice(i, 1); };
  live.stop && live.stop();
  if (heapMesh && heapMesh.parent) heapMesh.removeFromParent(); // (shared: the pen's disposal must not take it)
  for (const a of live.herd.values()) out(a);
  for (const s of solids) drop(world.playerObst, s);
  drop(world.points, live.point); drop(world.spaces, live.space);
  PenRise.reset();
  if (live.straw) for (const m of live.straw) m.dispose();
  live.sign.dispose(); live.glints.dispose(); live.extras.dispose(); pen.dispose(); if (live.fence) disposeFence(live.fence); if (root.parent) root.parent.remove(root);
  live = null;
}

/** The owner's next level is within the purse (the Action button says so beside the gate). */
export const penCanUp = () => !!live && live.mine && cueOf() === 'up';
export const penMine = () => !!(live && live.mine && getWorld() === live.world);
/** The gate's front: where its owner is walked to (the home quests) to open it. */
export const penSpot = () => (live ? { x: live.point.x, z: live.point.z } : null);
/**
 * An egg of the nest is hatching (the server said so): it leaves the nest's care here, still standing where it lay, for the hatch show
 * (game/spirit-fx/hatch-show.js) to wobble and pop. @returns { egg, at: { x, y, z } (its foot, world), size (its world scale), out: { x, z } (where the Linh Thú lands:
 * in front of the nest) } or null (no pen drawn, or no such egg)
 */
export function takeEgg(id, beast) {
  const got = live && live.eggs.get(id);
  if (!got) return null;
  live.eggs.delete(id);
  if (beast) held.add(beast);
  const g = got.egg.g, p = g.getWorldPosition(new THREE.Vector3()), sc = g.getWorldScale(new THREE.Vector3());
  return { egg: got.egg, at: { x: p.x, y: p.y, z: p.z }, size: sc.x, out: nestOut() };
}
/** The hatch of `id`'s egg is over: its model may show. */
export function releaseBeast(id) { held.delete(id); const a = live && live.herd.get(id); if (a) a.g.visible = true; }
/** The Linh Thú of this species let loose in the pen, or null (not yet drawn, or not in the pen). */
export const penBeast = id => (live && live.herd.get(id)) || null;
/** The Linh Thú of this species that is on the plot now, in the pen or still walking the yard (a copy joins it: spirit-fx/merge-show.js), or null. */
export const beastOf = id => (live && (live.herd.get(id) || live.h.mine.animals.find(a => a.isSpirit && a.type === id))) || null;
/**
 * A second model of a species the pen already shows (a copy just hatched): standing where the egg lay, hidden, in the pen's space so it animates
 * as the others do, but in no list the pen keeps. `dropCopy` takes it away again (the merge show ends with it). Null before the pen stands.
 */
export function spawnCopy(id, x, z) {
  if (!live || !Registry.animals.get(id)) return null;
  const { world, space } = live, a = world.spawnAnimal(id, 1, space, x, z, { isSpirit: true, aura: NO_AURA, _pen: true, noShadow: true });
  fit(a);
  a.g.visible = false; a._copy = true;
  return a;
}
export function dropCopy(a) { if (a && live) out(a); else if (a && a.g.parent) a.g.parent.remove(a.g); }
/** In front of the nest (a hatch plays there). */
export function altarAt() { return live ? toWorld(NEST.x, NEST.z + NEST.r + 0.5) : null; }
/** In front of the nest, where a Linh Thú out of its egg lands (world), or null before the pen stands. */
export function nestOut() { return live ? toWorld(NEST.x, NEST.z + NEST.r + 0.55) : null; }
/** The middle of the straw nest, where an egg lies (the newcomer's first one falls there), or null before the pen stands. */
export function nestAt() { if (!live) return null; const p = toWorld(NEST.x, NEST.z); return { x: p.x, y: live.y + NEST.y * SCALE, z: p.z }; }
/**
 * The Linh Thú of mine nearest to a tap (the pen's or loose in the yard), or null: its species id. The pick reaches `PICK` m past its body (a thumb, and the
 * ground point of a tall body lies behind it); the nearest wins.
 */
const PICK = 1.1;
export function beastAt(x, z) {
  if (!live) return null;
  let best = null, bd = Infinity;
  for (const a of live.h.mine.animals) {
    if (!a.isSpirit || a._copy || !a.g || !a.g.visible) continue;
    const d = Math.hypot(a.g.position.x - x, a.g.position.z - z) - Math.max(0.3, a.r || 0);
    if (d < PICK && d < bd) { bd = d; best = a; }
  }
  return best ? best.type : null;
}
/**
 * The Linh Thú of mine under a tap at the screen point (px, py) (CSS px), or null: each one's whole body box (its flying height too) projected to the
 * screen, a 12 px pad; a beast whose meshes the finger's ray strikes wins (nearest), else the box centred nearest the finger. Not the ground point of the tap (that lies behind a tall body). Worked out on a tap only.
 */
const _box = new THREE.Box3(), _v = new THREE.Vector3(), _c = new THREE.Vector3(), _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
/** A struck mesh is drawn: it and everything above it up to `root` is visible (a ray ignores `visible`). */
const shows = (o, root) => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === root) return true; } return true; };
export function beastAtScreen(px, py) {
  const eng = getEngine();
  if (!live || !eng || !eng.camera) return null;
  const cam = eng.camera, W = window.innerWidth, H = window.innerHeight, items = [];
  cam.updateMatrixWorld();
  _ndc.set(px / W * 2 - 1, -(py / H) * 2 + 1); _ray.setFromCamera(_ndc, cam);
  const project = (x, y, z) => { _v.set(x, y, z).project(cam); return { x: (_v.x + 1) / 2 * W, y: (1 - _v.y) / 2 * H, ok: _v.z < 1 }; };
  for (const a of live.h.mine.animals) {
    if (!a.isSpirit || a._copy || !a.g || !a.g.visible) continue;
    _box.setFromObject(a.g, true); // (precise: a skinned body counts at its pose, not at its bind box)
    if (_box.isEmpty()) continue;
    const hit = _ray.intersectObject(a.g, true).find(h => shows(h.object, a.g)); // (the body itself under the finger beats a neighbour's box that only reaches there)
    items.push({ id: a.type, rect: boxRect(_box.min, _box.max, project), dist: _box.getCenter(_c).distanceTo(cam.position), hit: hit ? hit.distance : null });
  }
  return pickByRect(items, px, py, 12);
}
/** A tap on the pen: its fence and a margin round it , or the jar. */
export function onPen(x, z) {
  if (!live) return false;
  const p = toLocal(x, z), jar = live.pen.jar.getWorldPosition(new THREE.Vector3());
  return (p.x > GATE_AT.x - TAP_M && p.x < HW + TAP_M && p.z > -HD - TAP_M && p.z < HD + TAP_M) || Math.hypot(x - jar.x, z - jar.z) < 1.2;
}
/** The Rương Xu bursts open (a collect): size 0 small .. 2 big (./pen-extras.js burst). */
export function jiggle(size = 0) { if (live && live.extras) live.extras.burst(size); }
/** Where the coin chest stands on the screen (CSS px), or null: no pen, no camera, or out of view. */
export function penJarScreen() {
  const eng = getEngine();
  if (!live || !eng || !eng.camera) return null;
  const p = live.pen.jar.getWorldPosition(new THREE.Vector3()); p.y += 0.45;
  p.project(eng.camera);
  if (p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return null;
  return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight };
}
/** The coin chest's place in the world (QA shots), or null. */
export const penJarAt = () => { if (!live) return null; const p = live.pen.jar.getWorldPosition(new THREE.Vector3()); return { x: p.x, y: p.y, z: p.z }; };
/** How many eggs lie on the nest now (QA and tests). */
export const penEggCount = () => (live ? live.eggs.size : 0);
