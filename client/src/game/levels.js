/**
 * Client LEVELS — Section 12 of monolith.
 * Default zoo builder + custom zoo builder from 2D map.
 */
import * as THREE from 'three';
import { C, GRID } from './config.js';
import { rand, shuffle, hash01, clamp } from './util.js';
import { kit, B, grp, bakeStatic, bakeStaticSteps, runKitSliced } from '../engine/kit.js';
import { drain } from '../engine/build-queue.js';
import { Registry } from '../engine/registry.js';
import { World, randomLook } from './world.js';

/* Late-bound multiplayer ref to check if MP is active during world build */
let _Multiplayer = null;
export function setMultiplayer(mp) { _Multiplayer = mp; }
import { slab, patch, fenceLoop, acacia, roundTree, bush, rock, grassTuft, trough, pond, cloud, signpost, addBench, addRoundBench, addKiosk, addGate, pathTile } from './builders.js';
import { attachZonesSteps, grassOnlyInGrassyZones } from './zones.js';
 // (loaded only when a feature is switched on)
import gameData from '@shared/game-data';
import { Settings } from './settings.js';
import { dressNpc } from './flair/npc-flair.js';

/** Kiểu rào dùng chung cho mọi chuồng của sở thú mặc định (id của defineFence). */
const DEFAULT_ZOO_FENCE = 'wood';
/** Các chuồng của sở thú mặc định. Vật có `r` là chướng ngại; có `drink` là nguồn nước. */
const DEFAULT_PENS = [
  { area: [-31.5, -9.5, -21.5, -0.5], space: [-30.8, -8.8, -22.2, -1.2], sand: [6.5, 5.5, -26.5, -5.0],
    decor: [
      { k: 'trough', x: -26.5, z: -3.2, ry: 0, r: 1.05, drink: 0.55 },
      { k: 'acacia', x: -29.5, z: -7.5, s: 0.7, r: 0.55 }, { k: 'roundTree', x: -23.5, z: -2.0, s: 0.75, r: 0.5 },
      { k: 'tuft', x: -30.5, z: -1.5 }, { k: 'tuft', x: -23.0, z: -8.0 }, { k: 'tuft', x: -28.0, z: -8.5 },
      { k: 'rock', x: -24.5, z: -6.5, s: 0.7, r: 0.7 }],
    animals: [['zebra', 0.95, -27.5, -5.5], ['zebra', 0.85, -24.0, -3.0, { rScale: 0.9 }]] },
  { area: [-21, -9.5, -10.5, -1], space: [-20.3, -8.8, -11.2, -1.7], sand: [6, 4.5, -15.2, -4.6],
    decor: [
      { k: 'acacia', x: -19.6, z: -7.6, s: 0.55, r: 0.6 }, { k: 'bush', x: -20, z: -2.3, s: 0.7, r: 0.6 },
      { k: 'tuft', x: -12, z: -2 }, { k: 'tuft', x: -18.5, z: -3 }],
    animals: [['lion', 1, -17.8, -5.6], ['lion', 1, -14.3, -2.9], ['bear', 1, -15.2, -7.4], ['cub', 0.6, -13.0, -3.5]] },
  { area: [-10, -7.5, 4.5, 5.5], space: [-9.3, -6.8, 3.8, 4.8], sand: [9, 7.5, -2.2, -1],
    decor: [
      { k: 'pond', x: -7.4, z: 2.6, water: 1.95, segs: 9, r: 2.3, drink: 2.0 },
      { k: 'acacia', x: -4.2, z: -5.6, s: 1.0, r: 0.6 }, { k: 'acacia', x: 2.4, z: -4.3, s: 0.85, r: 0.5 },
      { k: 'rock', x: -8.2, z: -1.8, s: 1.1, r: 1.1 }, { k: 'rock', x: 1.6, z: 4.4, s: 0.9, r: 0.9 }, { k: 'rock', x: -5.6, z: -3.6, s: 0.7, r: 0.7 },
      { k: 'tuft', x: -8.5, z: -5.5 }, { k: 'tuft', x: -5, z: 4.2 }, { k: 'tuft', x: 3.6, z: 0.5 }],
    animals: [['elephant', 1, -2.6, -0.8, { id: 'mom' }], ['baby', 0.5, 1.3, 2.0, { followId: 'mom' }]] },
  { area: [2, 6.2, 13.4, 14.2], space: [2.7, 6.9, 12.7, 13.5], sand: [7, 4.5, 7, 10.2],
    decor: [
      { k: 'trough', x: 7.1, z: 8.0, ry: 0, r: 1.05, drink: 0.55 }, { k: 'roundTree', x: 11.6, z: 8.0, s: 0.95, r: 0.6 },
      { k: 'tuft', x: 3.4, z: 13 }, { k: 'tuft', x: 12.4, z: 12.8 }],
    animals: [['giraffe', 1, 5.0, 10.2], ['giraffe', 0.95, 9.6, 11.2]] },
  { area: [13.4, -6.5, 22.5, 6.2], space: [14.1, -5.8, 21.8, 5.5], sand: [5.5, 7, 18, -0.5],
    decor: [
      { k: 'trough', x: 20.6, z: -3.6, ry: Math.PI / 2, r: 1.05, drink: 0.55 }, { k: 'roundTree', x: 14.8, z: -0.6, s: 0.8, r: 0.5 },
      { k: 'tuft', x: 21.5, z: 5 }, { k: 'tuft', x: 14.5, z: 5.2 }],
    animals: [['zebra', 1, 16.2, -3.6], ['zebra', 1, 19.6, 1.6], ['zebra', 1, 16.0, 3.4]] },
  { area: [22.5, -6.5, 32.5, 7.5], space: [23.2, -5.8, 31.8, 6.8], sand: [7, 8, 27.5, 0.5],
    decor: [
      { k: 'pond', x: 27.2, z: 1.8, water: 2.5, segs: 10, r: 2.7, drink: 2.3 },
      { k: 'roundTree', x: 24.0, z: 5.5, s: 0.9, r: 0.55 },
      { k: 'rock', x: 30.5, z: -3.5, s: 1.0, r: 1.0 }, { k: 'rock', x: 25.0, z: -4.8, s: 0.75, r: 0.7 }, { k: 'rock', x: 31.0, z: 5.0, s: 0.85, r: 0.8 },
      { k: 'tuft', x: 23.5, z: -5 }, { k: 'tuft', x: 31.5, z: 6.5 }, { k: 'tuft', x: 24.2, z: 6.8 }],
    animals: [['hippo', 1, 25.5, -2.0], ['hippo', 0.95, 29.0, 3.5], ['hippo', 0.7, 26.8, 4.2, { rScale: 0.85 }]] }
];
const DECOR_BUILDERS = {
  trough: d => trough(d.x, d.z, d.ry), pond: d => pond(d.x, d.z, d.water, d.segs),
  acacia: d => acacia(d.x, d.z, d.s), roundTree: d => roundTree(d.x, d.z, d.s),
  bush: d => bush(d.x, d.z, d.s), rock: d => rock(d.x, d.z, d.s), tuft: d => grassTuft(d.x, d.z)
};
function stoneStrip(tiler, axis, from, to, lanes, { along = 0, cross = 0, wobble = false } = {}) {
  for (let v = from; v <= to; v += 1.6) {
    lanes.forEach((lane, j) => {
      const a = v + (j ? along : 0);
      const c = lane + (j ? cross : 0) + (wobble ? Math.sin(tiler.k * 3.1 + j) * 0.06 : 0);
      const color = (tiler.k + j) % 3 === 0 ? C.STONE2 : C.STONE;
      if (axis === 'x') B(1.42, 0.26, 1.42, color, a, -0.45, c); else B(1.42, 0.26, 1.42, color, c, -0.45, a);
    });
    tiler.k++;
  }
}
/** Du khách của map mặc định: id nhân vật, khu, vị trí, vai trò; `leader` phải đứng trước. `look` riêng: NPC không phải nhân vật chọn được. */
const DEFAULT_VISITORS = [
  { id: 'w1',        sp: 'path',  x: -9,   z: 16.0,  role: 'path' },
  { id: 'mapgirl',   sp: 'path',  x: -10.2, z: 16.9, role: 'follower', leader: 'w1',
    look: { shirt: 0xd8483c, pants: 0x2f5ea8, hair: 0x5a3416, skin: 0xf5d0ae, longHair: true, map: true } },
  { id: 'bluecoat',  sp: 'path',  x: 6,    z: 16.8,  role: 'path' },
  { id: 'violet',    sp: 'path',  x: -20,  z: 16.2,  role: 'path' },
  { id: 'grandpa',   sp: 'path',  x: 1,    z: 15.9,  role: 'path' },
  { id: 'dad',       sp: 'path',  x: 11,   z: 16.6,  role: 'path' },
  { id: 'kid',       sp: 'path',  x: 11.8, z: 16.2,  role: 'follower', leader: 'dad' },
  { id: 'hotdogfan', sp: 'plaza', x: 15.1, z: -10.9, role: 'plaza' },
  { id: 'pink',      sp: 'plaza', x: 16.6, z: -10.8, role: 'plaza' },
  { id: 'redcap',    sp: 'plaza', x: 4,    z: -17,   role: 'plaza' },
  { id: 'sunny',     sp: 'plaza', x: -2,   z: -12,   role: 'plaza' },
  { id: 'hero',      sp: 'path',  x: -21,  z: 16.3,  role: 'path' }
];
const characterLook = id => (Registry.characters.get(id) || Registry.characters.values().next().value).look;

function buildDefaultZoo(characterId) {
  const w = new World('default');
  kit.setRoot(w.staticRoot);
  const named = {};

  DEFAULT_PENS.forEach(pen => {
    const [x1, z1, x2, z2] = pen.area;
    slab(x1, z1, x2, z2, 0);
    patch(pen.sand[0], pen.sand[1], C.SAND, pen.sand[2], pen.sand[3]);
    fenceLoop(x1 + 0.3, z1 + 0.3, x2 - 0.3, z2 - 0.3, 0, undefined, DEFAULT_ZOO_FENCE);
    const obst = [], water = [];
    pen.decor.forEach(d => {
      DECOR_BUILDERS[d.k](d);
      if (!d.r) return;
      const o = { x: d.x, z: d.z, r: d.r };
      obst.push(o);
      if (d.drink) water.push({ x: d.x, z: d.z, r: d.drink, obst: o });
    });
    const sp = w.addSpace(...pen.space, 0, obst);
    if (water.length) sp.water = water;
    pen.animals.forEach(([type, s, x, z, opts]) => {
      const o = Object.assign({}, opts), id = o.id;
      if (o.followId) o.follow = named[o.followId];
      delete o.id; delete o.followId;
      const a = w.spawnAnimal(type, s, sp, x, z, o);
      if (id) named[id] = a;
    });
  });

  /* quảng trường */
  slab(-6, -19.5, 21.5, -9.8, -0.25, C.PLAZA_GRASS, C.DIRT);
  const plazaObst = [...addGate(w, -1.5, -0.25, -16.2, 0), addRoundBench(w, 7.2, -0.25, -14.8), ...addKiosk(w, 16.3, -0.25, -14.2, 0)];
  [[-4.6, -11, 0.8, 0.6], [-4.8, -18.2, 0.9, 0.7], [20.4, -18.4, 0.8, 0.6]].forEach(([x, z, s, r]) => { bush(x, z, s, -0.25); plazaObst.push({ x, z, r }); });
  const plaza = w.addSpace(-5.3, -18.8, 20.8, -10.4, -0.25, plazaObst);

  /* đường chính */
  const tiler = { k: 0 };
  stoneStrip(tiler, 'x', -31, 28, [15.6, 17.2], { along: 0.8, wobble: true });
  [-28, -20, -18.2, -7, -4.8, 12, 22].forEach((x, i) => bush(x, 13.6 + (i % 2) * 0.3, 0.75 + (i % 2) * 0.15, -0.25));
  const pathObst = [];
  [[-1, 19.4, 0.8, 0.6], [1, 19.6, 0.7, 0.5], [26, 19.2, 0.7, 0.5], [-29, 19.0, 0.65, 0.5]].forEach(([x, z, s, r]) => { bush(x, z, s, -0.3); pathObst.push({ x, z, r }); });
  const BENCH_X = [-14.5, -4.2, 7.5, 20.5];
  BENCH_X.forEach(x => addBench(w, x, -0.3, 19.0, 0, { spread: 0.45, inset: -0.02, approach: -1.08, seatY: -0.31 }));
  signpost(-11.5, -0.2, 14.2, 0.35, 3.1, [{ text: 'ELEPHANTS →', w: 2.3, y: 2.5, tw: 320 }, { text: 'GIRAFFES →', w: 2.3, y: 1.9, tw: 320 }, { text: 'SNACK BAR →', w: 2.3, y: 1.3, tw: 320 }]);
  bush(-11.3, 13.4, 0.45, -0.25);
  signpost(18.5, -0.2, 14.0, -0.4, 2.8, [{ text: 'HIPPOS →', w: 2.1, y: 2.2, tw: 280, size: 36 }]);
  bush(18.3, 13.3, 0.4, -0.25);
  signpost(-22.5, -0.2, 14.0, 0.35, 2.6, [{ text: 'ZEBRAS →', w: 2.0, h: 0.48, y: 2.05, tw: 260, th: 68 }]);
  bush(-22.3, 13.2, 0.4, -0.25);
  const path = w.addSpace(-31.0, 15.2, 29.5, 19.3, -0.2, pathObst);

  /* lối đi bộ */
  tiler.k = 0;
  stoneStrip(tiler, 'z', -11.8, 14.6, [-24.1, -22.7], { along: 0.4 });
  stoneStrip(tiler, 'z', -11.0, 14.6, [-30.5, -28.9], { along: 0.25, cross: 0.3 });
  stoneStrip(tiler, 'x', -28.0, -21.5, [-11.0, -9.6], { along: 0.5 });
  stoneStrip(tiler, 'x', -21.2, -5.6, [-11.8, -10.4], { along: 0.6 });
  stoneStrip(tiler, 'z', 7.5, 14.8, [24.0, 25.4], { along: 0.2, cross: 0.3 });
  w.walk.push(
    { x1: -31.5, z1: 14.9, x2: 30.0, z2: 19.5, y: -0.2 }, { x1: -5.9, z1: -19.4, x2: 21.4, z2: -9.9, y: -0.25 },
    { x1: -24.9, z1: -12.6, x2: -5.0, z2: -9.7, y: -0.2 }, { x1: -24.9, z1: -12.6, x2: -21.9, z2: 16.2, y: -0.2 },
    { x1: 23.0, z1: 6.8, x2: 26.5, z2: 16.0, y: -0.2 }, { x1: -32.0, z1: -12.0, x2: -21.5, z2: 16.0, y: -0.2 });
  w.playerObst.push(...pathObst, ...plazaObst, ...BENCH_X.map(bx => ({ rect: [bx - 0.95, 18.72, bx + 0.95, 19.32] })));

  w.plazaAnimals.push(w.spawnAnimal('zebra', 0.75, plaza, 1.6, -11.6, { rScale: 0.8 }), w.spawnAnimal('cub', 0.6, plaza, 3.8, -11.0));
  w.watchAnimals = w.animals.filter(a => a.sp !== plaza);

  /* du khách — mỗi người là một nhân vật chọn được */
  const spaceOf = { path, plaza };
  DEFAULT_VISITORS.forEach(v => {
    const extra = v.leader ? { leader: named[v.leader] } : undefined;
    named[v.id] = w.spawnPerson(spaceOf[v.sp], v.x, v.z, v.look || characterLook(v.id), v.role, extra);
  });
  // nhân vật không có chỗ trong map (vd. 'guide') → xuất hiện ở đầu đường khi được chọn
  if (characterId && !named[characterId]) named[characterId] = w.spawnPerson(path, -19.6, 16.0, characterLook(characterId), 'path');

  [[-18, 15, -16, 1.4], [-6, 17, -22, 1.1], [-24, 13, -22, 0.9], [12, 18, -26, 1.2]].forEach(c => cloud(w, ...c));

  w.named = named;
  w.strollSpot = () => ({ x: rand(-24, 14.5), z: rand(15.7, 17.0) });
  w.isGrass = (x, z) => x > plaza.x1 && x < plaza.x2 && z > plaza.z1 && z < plaza.z2; // quảng trường lát cỏ
  w.homeFor = a => {
    const p = a.g.position;
    if (p.z > 15.0 && p.x > path.x1 - 0.3) return { sp: path, role: a.leader ? 'follower' : 'path', noLitter: true };
    if (p.z < -10.2 && p.x > plaza.x1 - 0.3) return { sp: plaza, role: 'plaza' };
    const toPath = { sp: path, role: a.leader ? 'follower' : 'path' }, toPlaza = { sp: plaza, role: 'plaza' };
    if (p.x > 21) return Object.assign(toPath, { transit: [{ x: 24.7, z: 16.0 }] });
    if (p.x < -21.9 && p.z > 2) return Object.assign(toPath, { transit: [{ x: -23.4, z: 16.0 }] });
    if (p.x < -21.9) return Object.assign(toPlaza, { transit: [{ x: -23.4, z: -11.1 }, { x: -4.9, z: -11.1 }] });
    return Object.assign(toPlaza, { transit: [{ x: -4.9, z: -11.1 }] });
  };
  const V = THREE.Vector3;
  w.home = { pos: new V(38, 34, 44), target: new V(-1, 0, 1), zoom: 1 };
  w.view = { pos: w.home.pos, target: w.home.target, zoom: 1.6 };
  w.finalize();
  return w;
}

/** Dựng 3D từ bản đồ 2D: mỗi vật gọi build() trong registry của nó. */
const FAR_GROUND = 900;   // metres of lawn, far wider than the camera can ever show
const OUTSIDE_BAND = [4, 46]; // trees stand this far outside the wall
/**
 * Sparse trees, bushes and rocks outside the wall, so the land beyond is not bare. Scenery only:
 * nobody can reach it, so it blocks nothing and the server never hears of it. Fixed per index.
 * Built in its own group, batched on its own and casting no shadows: the world's own batching
 * would merge these with the trees inside and keep their shadows.
 */
function* outsideGreenery(world, inner, y) {
  const count = Settings.qualityProfile().scenery;
  const og = grp(0, 0, 0, 0, 1, null);
  kit.setRoot(og);
  const [near, far] = OUTSIDE_BAND, w = inner.x2 - inner.x1, d = inner.z2 - inner.z1;
  for (let i = 0; i < count; i++) {
    if (i % 12 === 11) yield;
    const r = k => hash01(i, k, 977);
    // A point on the wall's outline, pushed outwards by the band
    const t = r(1) * 2 * (w + d), out = near + r(2) * (far - near);
    let x, z;
    if (t < w) { x = inner.x1 + t; z = inner.z1 - out; }
    else if (t < w + d) { x = inner.x2 + out; z = inner.z1 + (t - w); }
    else if (t < 2 * w + d) { x = inner.x2 - (t - w - d); z = inner.z2 + out; }
    else { x = inner.x1 - out; z = inner.z2 - (t - 2 * w - d); }
    const kind = r(3);
    if (kind < 0.62) roundTree(x, z, 0.8 + r(4) * 0.5, y);
    else if (kind < 0.86) bush(x, z, 0.8 + r(4) * 0.6, y);
    else rock(x, z, 0.7 + r(4) * 0.6, y);
  }
  kit.setRoot(world.staticRoot);
  og.traverse(o => { if (o.isMesh) o.castShadow = false; });
  yield* bakeStaticSteps(og);
  world.staticRoot.add(og);
}

/**
 * @param {object} [opts]
 * @param {(w: World, area: {x1, z1, x2, z2}, y: number) => void} [opts.ground] draws the ground instead of
 *   the endless lawn (the menu scene's floating island)
 * @param {number} [opts.npcs] how many wandering visitors (offline only); default from the map's size
 */
function buildCustomZoo(map, characterId, zoneMeta, opts = {}) { return drain(buildCustomZooSteps(map, characterId, zoneMeta, opts)); }

/**
 * buildCustomZoo spread over frames (engine/build-queue.js): the steps run ~7 ms at a time, the thread goes back to the
 * browser in between. The world is not mounted until it is done, so nothing half-built is ever drawn.
 * `opts.alive()` false: the build was overtaken, it stops and answers null. `opts.online`: a server world (no NPC visitors).
 */
function buildCustomZooAsync(map, characterId, zoneMeta, opts = {}) {
  return runKitSliced(buildCustomZooSteps(map, characterId, zoneMeta, opts), { alive: opts.alive });
}

function* buildCustomZooSteps(map, characterId, zoneMeta, opts = {}) {
  const w = new World('custom');
  kit.setRoot(w.staticRoot);
  const { CELL, ORIGIN_X, ORIGIN_Z } = GRID, GY = 0;
  const { w: gridW, h: gridH } = map.extent();
  const mapW = gridW * CELL, mapD = gridH * CELL;
  const cx = ORIGIN_X + mapW / 2, cz = ORIGIN_Z + mapD / 2;
  const cellWorld = (gx, gz) => ({ x: ORIGIN_X + (gx + 0.5) * CELL, z: ORIGIN_Z + (gz + 0.5) * CELL });

  // The lawn runs far past the grid and fades into the haze, so the map has no visible edge
  if (opts.ground) opts.ground(w, { x1: ORIGIN_X, z1: ORIGIN_Z, x2: ORIGIN_X + mapW, z2: ORIGIN_Z + mapD }, GY);
  else B(FAR_GROUND, 0.4, FAR_GROUND, C.GRASS, cx, GY - 0.4, cz).castShadow = false;
  // The online zoo is walled in: visitors and the player stay inside the wall.
  // The player-zoo "village" world carries its own bounds in meta.enclosure.
  const wall = zoneMeta ? (zoneMeta.enclosure || gameData.layout.enclosure) : null;
  const inner = wall
    ? { x1: ORIGIN_X + (wall[0] + 1) * CELL, z1: ORIGIN_Z + (wall[1] + 1) * CELL, x2: ORIGIN_X + (wall[0] + wall[2] - 1) * CELL, z2: ORIGIN_Z + (wall[1] + wall[3] - 1) * CELL }
    : { x1: ORIGIN_X, z1: ORIGIN_Z, x2: ORIGIN_X + mapW, z2: ORIGIN_Z + mapD };
  if (wall) yield* outsideGreenery(w, inner, GY);
  w.inner = inner; // the binoculars keep the view inside it
  w.walk.push({ x1: inner.x1 + 0.3, z1: inner.z1 + 0.3, x2: inner.x2 - 0.3, z2: inner.z2 - 0.3, y: GY });

  if (zoneMeta && !zoneMeta.isVillage) {
    yield* attachZonesSteps(w, zoneMeta, map.paths);
  }

  const pathCells = [];
  for (let gz = 0; gz < gridH; gz++) for (let gx = 0; gx < gridW; gx++) {
    const kind = map.paths[gz][gx];
    if (!kind) continue;
    const p = cellWorld(gx, gz);
    pathCells.push(p);
    pathTile(kind, p.x, p.z, GY, gx, gz);
    if (pathCells.length % 24 === 0) yield;
  }

  const visitorObst = [];
  const visitor = w.addSpace(inner.x1 + 0.5, inner.z1 + 0.5, inner.x2 - 0.5, inner.z2 - 0.5, GY, visitorObst);
  const ctx = {
    world: w, map, y: GY, cell: CELL, fence: map.fence,
    block: (...obs) => { w.playerObst.push(...obs); visitorObst.push(...obs); },
    penAt: (x, z) => w.spaceAt(x, z, visitor),
    addWater(x, z, r, drinkR) {
      const pen = ctx.penAt(x, z);
      if (!pen) return;
      const o = { x, z, r };
      pen.obst.push(o);
      (pen.water || (pen.water = [])).push({ x, z, r: drinkR, obst: o });
    }
  };
  function buildStamp(s) {
    const tool = Registry.tool(s.tool);
    if (!tool) return;
    const c = cellWorld(s.gx + s.w / 2 - 0.5, s.gz + s.h / 2 - 0.5), yaw = s.yaw || 0;
    if (tool.animal) {
      const sp = ctx.penAt(c.x, c.z) || w.addSpace(c.x - 2.5, c.z - 2.5, c.x + 2.5, c.z + 2.5, GY, []);
      const a = w.spawnAnimal(tool.animal, tool.scale, sp, c.x, c.z);
      a.heading = yaw; a.g.rotation.y = yaw;
    } else if (tool.prop) tool.prop.build(ctx, c.x, c.z, yaw, s);
  }
  // vật buildFirst (chuồng) trước để thú/nước gắn đúng chuồng
  const first = s => { const t = Registry.tool(s.tool); return !!(t && t.prop && t.prop.buildFirst); };
  for (const s of map.stamps.filter(first)) { buildStamp(s); yield; }
  for (const s of map.stamps.filter(s => !first(s))) { buildStamp(s); yield; }
  // Young animals (def.follows) wander near an adult of that species in the same pen; the
  // built-in zoo links them by id instead, so only animals without a leader are matched here
  for (const a of w.animals) {
    if (!a.def.follows || a.follow) continue;
    a.follow = w.animals.find(b => b.sp === a.sp && b.type === a.def.follows) || null;
  }

  // NPC visitors: only spawn in offline mode, skip in multiplayer
  const mpActive = opts.online != null ? opts.online : !!(_Multiplayer && _Multiplayer.enabled);
  if (!mpActive) {
    const npcCount = opts.npcs != null ? opts.npcs : clamp(Math.floor(pathCells.length / 8) + w.vendors.length * 2 + 2, 3, 12);
    const freeCells = shuffle(pathCells.slice());
    for (let i = 0; i < npcCount; i++) {
      const c = freeCells.pop() || { x: ORIGIN_X + 2 + Math.random() * (mapW - 4), z: ORIGIN_Z + 2 + Math.random() * (mapD - 4) };
      dressNpc(w.spawnPerson(visitor, c.x, c.z, randomLook(), 'plaza')); // some show off Phong cách looks
    }
  }
  const spawn = pathCells.length ? pathCells[Math.floor(pathCells.length / 2)] : { x: cx, z: cz };
  yield;
  w.named.hero = w.spawnPerson(visitor, spawn.x, spawn.z, characterLook(characterId), 'plaza');
  yield;

  w.fence = map.fence;
  w.watchAnimals = w.animals.slice();
  w.homeFor = () => ({ sp: visitor, role: 'plaza' });
  const grassGrid = map.paths.map(r => r.slice());
  w.isGrass = (x, z) => {
    const gx = Math.floor((x - ORIGIN_X) / CELL), gz = Math.floor((z - ORIGIN_Z) / CELL);
    if (gx < 0 || gz < 0 || gx >= gridW || gz >= gridH || ctx.penAt(x, z)) return false;
    const k = grassGrid[gz][gx];
    return !k;
  };
  if (zoneMeta) w.isGrass = grassOnlyInGrassyZones(w.isGrass);
  const V = THREE.Vector3;
  w.view = w.home = { pos: new V(cx + 26, 28, cz + 30), target: new V(cx, 1, cz), zoom: 1.15 };
  yield* w.finalizeSteps();
  return w;
}

export { DEFAULT_ZOO_FENCE, DEFAULT_PENS, DECOR_BUILDERS, stoneStrip, DEFAULT_VISITORS, characterLook, buildDefaultZoo, buildCustomZoo, buildCustomZooAsync };
