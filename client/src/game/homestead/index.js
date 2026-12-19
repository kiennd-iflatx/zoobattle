/**
 * The homestead (game-data `homestead`): the ready-made yard every home starts with — cabin and its inside, vegetable
 * garden, chicken yard, well, stream with bridge and stones, rabbit hutch, trees, flowers, paths. Fixed and identical for
 * everyone; the server's move-guard reads the same solids (shared/homestead.ts). This module draws it (still parts
 * merged into a few meshes, the cabin's roof and near walls kept apart for the dollhouse view), makes it solid,
 * lights its lamps, seats its bench / rocking chair / swing, brings its farm animals, grows its crops and gives the cabin
 * door its Space prompt. `attachHomestead(world, meta, ctx)` from player-zoo initVillage; `detachHomestead()` on leaving.
 */
import * as THREE from 'three';
import { homestead, homesteadSolids, homesteadOrigin, buildingBox } from '@shared/homestead';
import { Registry } from '../../engine/registry.js';
import { canMerge, mergeCopies, kit } from '../../engine/kit.js';
import { drain } from '../../engine/build-queue.js';
import { staticShadowCaster } from '../../engine/shadow-cache.js';
import { onFrame } from '../frame-hooks.js';
import { t as tt } from '../../i18n.js';
import { flags, group, WARM, rng, hash2 } from './paint.js';
import { buildSlab, buildGrass, buildPaths, tuft, bloom, onSlab } from './ground.js';
import { buildCabin } from './cabin.js';
import { buildInterior } from './interior.js';
import * as P from './pieces.js';
import * as A from './areas.js';
import { Settings } from '../settings.js';
import { startBuildingViews } from './building-view.js';
import { buildParts } from './parts.js';
import { buildCrops } from './crops.js';
import { makeHeightFn } from './ground-height.js';
import { attachActions } from './actions.js';
import { linkYoung } from './young.js';
import { buildSwing, startSwings } from './swing.js';
import { buildSeesaw, buildCarousel, startToys } from './toys.js';
import { runWorldLeave } from '../../engine/world-leave.js';
import { setSwarmSpots } from '../sky-life.js';

export const WATER_Y = -0.38; // the pond's surface from the slab's top: a duck's space sits there (animals take their height from their space, not from the lift)
const rad = d => (d || 0) * Math.PI / 180;
const BUILDERS = { fence: P.fence, veg_bed: P.vegBed, shed: P.shed, crates: P.crates, coop: P.coop, hay: P.hay, bench: P.bench, birdhouse: P.birdhouse, tree: P.tree, bush: P.bush, sunflowers: P.sunflowers, flowers: P.flowers, bouquet: P.bouquet, logs: P.logs, rocker: P.rocker, pebbles: P.pebbles, lamp: P.lamp, well: P.well, bridge: P.bridge, stones: P.stones, hutch: P.hutch,
  doghouse: P.doghouse, cat_bed: P.catBed, trough: P.trough, water_bowl: P.waterBowl, mailbox: P.mailbox, woodpile: P.woodpile, flower_box: P.flowerBox,
  terrace: A.terrace, stairs: A.stairs, treehouse: A.treehouse, telescope: A.telescope, windmill: A.windmill, field: A.field, beehive: A.beehive, scarecrow: A.scarecrow, planks: A.planks, plot: A.plot, sign: A.sign, gate: A.gate, jetty: A.jetty, lilies: A.lilies, reeds: A.reeds, laundry: A.laundry, };

let live = null;

const REGION_M = 40; // m: the still yard is merged per 40 m square (a few draw calls each) and culled by the camera region by region

/**
 * Merge the still meshes under `root` per region (one mesh per material and shadow flags in each, plus one shadow-only
 * mesh): the whole island is ~30 draw calls whatever its size, and a region off screen costs nothing. Like kit
 * bakeStatic but with a cell of our own (bakeStatic cuts every 32 m, which made ~110 meshes for the island).
 */
function* bakeRegions(root, size, [minX, minZ]) {
  root.updateMatrixWorld(true);
  const groups = new Map(), v = new THREE.Vector3(), off = new THREE.Vector3().setFromMatrixPosition(root.matrixWorld);
  root.traverse(o => {
    if (!o.isMesh || !canMerge(o) || !o.visible) return;
    v.setFromMatrixPosition(o.matrixWorld);
    const key = `${Math.floor((v.x - off.x - minX) / size)}|${Math.floor((v.z - off.z - minZ) / size)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  for (const list of groups.values()) {
    const merged = mergeCopies(list, root, () => false);
    for (const o of list) if (o.parent) o.parent.remove(o);
    for (const m of merged) { root.add(m.userData.shadowOnly ? staticShadowCaster(m) : m); m.matrixAutoUpdate = false; }
    yield;
  }
  root.updateMatrixWorld(true);
}

/** One place for the door interaction the cabin (and any building with an entry) uses. */
Registry.defineInteraction({
  id: 'building_door', act: null, npc: false, range: 1.5, yields: false,
  label: p => (p.dir === 'in' ? tt('home.enter') : tt('home.leave')),
  canUse: (a, p) => !!(live && live.views && live.views.inside(p.building) === (p.dir === 'out')),
  duration: 0.05,
  onDone: (a, p) => {
    const e = live.data.buildings[p.building].entry, o = live.origin, at = ([x, z]) => ({ x: o.x + x, z: o.z + z });
    a.busy = { route: p.dir === 'in' ? [at(e.door), at(e.in)] : [at(e.door), at(e.out)], then: () => { a.busy = null; } };
  },
});

const SWARM_PIECES = new Set(['bush', 'flowers', 'sunflowers', 'reeds', 'bouquet', 'lilies']);
export function attachHomestead(world, meta, ctx = {}) { return drain(attachHomesteadSteps(world, meta, ctx)); }

/** attachHomestead as a generator (engine/build-queue.js): the yard is built over several slices, before the world is shown. */
export function* attachHomesteadSteps(world, meta, ctx = {}) {
  detachHomestead();
  const t0 = performance.now();
  const density = Math.min(1, (Settings.qualityProfile().scenery || 70) / 90); // low 0.5, medium 0.78, high 1: how much small detail is drawn
  const sails = [], fruits = []; // the windmill's sails; the fruit spots of the trees (crops.js grows them)
  const data = homestead(), origin = homesteadOrigin(meta.spawn), SLAB = data.slab.height;
  const H = new THREE.Group(); H.name = 'homestead'; H.position.set(origin.x, SLAB, origin.z);
  const S = new THREE.Group(); H.add(S);                 // baked: everything that never moves
  const prevRoot = kit.getRoot(); kit.setRoot(null);
  const waterRects = data.pieces.filter(p => p.kind === 'water').flatMap(p => p.rects);
  const solids = homesteadSolids(origin);
  const rects = solids.filter(s => s.rect);
  // each building's floor and its porch side (the door side, 2.6 m out) are no place for ground cover
  const foots = Object.values(data.buildings).map(b => { const [x1, z1, x2, z2] = buildingBox(b); return [x1 - 0.3, z1 - 0.3, x2 + 2.9, z2 + 0.3]; });
  const free = (x, z, strict) => {
    const wx = x + origin.x, wz = z + origin.z, m = strict ? 0.2 : 0.4;
    if (foots.some(([x1, z1, x2, z2]) => x > x1 && x < x2 && z > z1 && z < z2)) return false;
    return !rects.some(s => !s.water && wx > s.rect[0] - m && wx < s.rect[2] + m && wz > s.rect[1] - m && wz < s.rect[3] + m)
      && !waterRects.some(([x1, z1, x2, z2]) => x > x1 - 0.4 && x < x2 + 0.4 && z > z1 - 0.4 && z < z2 + 0.4);
  };
  const lamps = [], mine = { points: [], seats: [], lamps: [], spaces: [], animals: [] }; // what this attach adds to the world, taken back on detach
  const roots0 = world.staticRoot.children.length;

  // ground
  flags.cast = false;
  buildSlab(S, data, waterRects); yield;
  buildGrass(S, data, (x, z) => free(x, z, false) && !waterRects.some(([x1, z1, x2, z2]) => x > x1 - 1 && x < x2 + 1 && z > z1 - 1 && z < z2 + 1));
  yield; buildPaths(S, data, free); yield;
  const rr = rng(88), [ax1, az1, ax2, az2] = data.area;
  for (let i = 0, n = Math.round(420 * density); i < n; i++) {
    const x = ax1 + 1.5 + rr() * (ax2 - ax1 - 3), z = az1 + 1.5 + rr() * (az2 - az1 - 3);
    if (free(x, z) && onSlab(data, x, z, 0.6) && hash2(x, z, 5) > 0.35) tuft(S, x, z, rr);
    if (i % 80 === 79) yield;
  }
  for (let i = 0, n = Math.round(150 * density); i < n; i++) {
    const x = ax1 + 1.5 + rr() * (ax2 - ax1 - 3), z = az1 + 1.5 + rr() * (az2 - az1 - 3);
    if (free(x, z, true) && onSlab(data, x, z, 0.8)) bloom(S, x, z, rr);
    if (i % 80 === 79) yield;
  }
  // dress the bare stretches along fences, walls, banks and paths: tall grass, wildflowers, stones, barrels, buckets, crates
  {
    const segDist = (x, z, [x1, z1, x2, z2]) => { const dx = x2 - x1, dz = z2 - z1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz)); };
    const rectDist = (x, z, [x1, z1, x2, z2]) => Math.hypot(Math.max(x1 - x, 0, x - x2), Math.max(z1 - z, 0, z - z2));
    const fenceSegs = data.pieces.filter(p => p.kind === 'fence').flatMap(p => p.segs);
    const walls = Object.values(data.buildings).map(b => buildingBox(b));
    const onPath = (x, z, m) => data.paths.some(q => rectDist(x, z, q) < m);
    const kinds = [[P.clump, 40], [P.bouquet, 28], [P.pebbles, 12], [P.barrel, 5], [P.bucket, 4], [P.can, 3], [P.crateSmall, 4]];
    const total = kinds.reduce((n, k) => n + k[1], 0);
    let placed = 0;
    for (let i = 0; i < 2600 && placed < Math.round(330 * density); i++) {
      if (i % 120 === 119) yield;
      const x = ax1 + 1 + rr() * (ax2 - ax1 - 2), z = az1 + 1 + rr() * (az2 - az1 - 2);
      const df = Math.min(...fenceSegs.map(sg => segDist(x, z, sg))), dw = Math.min(...walls.map(w => rectDist(x, z, w))), db = Math.min(...waterRects.map(w => rectDist(x, z, w)));
      const dp = Math.min(...data.paths.map(q => rectDist(x, z, q)));
      const near = (df > 0.5 && df < 1.2) || (dw > 0.4 && dw < 1.3) || (db > 0.5 && db < 1.5) || (dp > 0.1 && dp < 1.1 && !onPath(x, z, 0.05));
      if (!near || onPath(x, z, 0.05) || !free(x, z, true) || !onSlab(data, x, z, 0.9)) continue;
      let k = rr() * total, f = P.clump;
      for (const [fn, w] of kinds) { if ((k -= w) < 0) { f = fn; break; } }
      if ((f === P.barrel || f === P.crateSmall || f === P.bucket || f === P.can) && !((df < 1.2) || (dw < 1.3))) f = P.clump; // clutter stands by a fence or a wall
      flags.cast = f === P.barrel || f === P.crateSmall;
      f(S, { x, z }, rr);
      placed++;
    }
  }
  flags.cast = true;

  // cabin + inside
  const cabinData = data.buildings.cabin;
  yield;
  const cabin = buildCabin(cabinData);
  S.add(cabin.still);
  yield;
  const inner = group(S); const interior = buildInterior(inner, cabinData);
  H.add(cabin.roof, cabin.near, cabin.door);
  yield;
  const gl = WARM();
  for (const g of [...interior.glows]) {
    const m = new THREE.Mesh(kit.G.box(...g.size), g.lantern ? gl : kit.customMat('glow|fire', () => { const x = kit.mat(0xff9a3a).clone(); x.emissive.setHex(0xff7a1a); x.emissiveIntensity = 1.3; return x; }));
    m.position.set(g.x, g.y + g.size[1] / 2, g.z); S.add(m);
  }
  // pieces
  for (const p of data.pieces) {
    yield;
    const f = BUILDERS[p.kind];
    if (!f) continue;
    const g = p.rot || p.scale || p.y ? group(S, 0, 0, 0, 0) : S;
    let pp = p;
    if (p.rot || p.scale || p.y) { g.position.set(p.x || 0, p.y || 0, p.z || 0); g.rotation.y = rad(p.rot); if (p.scale) g.scale.setScalar(p.scale); pp = { ...p, x: 0, z: 0 }; }
    const f0 = fruits.length;
    const out = f(g, pp, rng(Math.floor((p.x || 0) * 31 + (p.z || 0) * 17) + 5), { H, density, fruits });
    if (out && out.sails) sails.push(out.sails);
    if (p.rot || p.scale) for (let i = f0; i < fruits.length; i++) { // a turned or scaled piece reported its fruit in its own space
      const u = fruits[i], k = p.scale || 1, c = Math.cos(rad(p.rot)), sn = Math.sin(rad(p.rot));
      Object.assign(u, { x: p.x + k * (u.x * c + u.z * sn), z: p.z + k * (-u.x * sn + u.z * c), y: u.y * k });
    }
    if (p.kind === 'lamp') { lamps.push({ x: p.x, z: p.z }); const lg = out.glow; const m = new THREE.Mesh(kit.G.box(...lg.size), gl); m.position.set(lg.x, lg.y + lg.size[1] / 2, lg.z); S.add(m); }
  }
  // cabin porch lantern + hanging lights count as lamps for the night pools
  lamps.push({ x: cabin.lantern.x, z: cabin.lantern.z });
  yield;
  S.updateMatrixWorld(true);
  yield* bakeRegions(S, REGION_M, data.area);
  world.staticRoot.add(H);
  kit.setRoot(prevRoot);

  // solid for walking: the same list the server's move-guard uses
  for (const s of solids) world.playerObst.push(s);
  const visitorSpaces = world.spaces.filter(sp => sp.obst);
  for (const sp of visitorSpaces) for (const s of solids) sp.obst.push(s);

  // height: the slab, the porch deck, the cabin floor, the bridge's arch
  const heightAt = makeHeightFn(data);
  const lift = (x, z) => heightAt(x - origin.x, z - origin.z);
  world.lifts.push(lift);

  // where the night's fireflies swarm: bushes, flower beds, reeds, lilies and the stream's two banks (sky-life.js)
  const bugSpots = [];
  for (const p of data.pieces) {
    if (SWARM_PIECES.has(p.kind)) { if (p.list) for (const [x, z] of p.list) bugSpots.push({ x: origin.x + x, z: origin.z + z }); else bugSpots.push({ x: origin.x + p.x, z: origin.z + p.z }); }
    else if (p.kind === 'water') for (const [x1, z1, x2, z2] of p.rects) for (const x of [x1 - 0.6, x2 + 0.6]) bugSpots.push({ x: origin.x + x, z: origin.z + (z1 + z2) / 2 });
  }
  setSwarmSpots('yard', bugSpots);

  // lamps (night pools)
  if (!Array.isArray(world.lamps)) world.lamps = [];
  for (const l of lamps) { const e = { x: origin.x + l.x, z: origin.z + l.z, y: SLAB + 2, ground: SLAB, kind: 'street' }; world.lamps.push(e); mine.lamps.push(e); }

  // seats: bench (two places), rocking chair
  const seatAt = (x, z, ax, az, y = SLAB, label = null) => ({ x, z, ax, az, h: Math.atan2(-(az - z), ax - x), y, ob: null, occ: null, pair: null, ...(label ? { label } : {}) });
  for (const bp of data.pieces.filter(p => p.kind === 'bench')) {
    const br = rad(bp.rot), bc = Math.cos(br), bs = Math.sin(br);
    const seats = [-0.5, 0.5].map(a => {
      const x = origin.x + bp.x + bs * a, z = origin.z + bp.z + bc * a;
      return seatAt(x, z, x + bc * 1.25, z - bs * 1.25);
    });
    seats[0].pair = seats[1]; seats[1].pair = seats[0];
    world.pathSeats.push(...seats); mine.seats.push(...seats);
  }
  const rk = data.spots.rocker;
  mine.seats.push(seatAt(origin.x + rk.x, origin.z + rk.z, origin.x + rk.x + 1.3, origin.z + rk.z + 0.2, SLAB + 0.15, tt('home.sitRocker'))); world.pathSeats.push(mine.seats[mine.seats.length - 1]);
  const sw = data.pieces.find(p => p.kind === 'swing');
  kit.setRoot(world.staticRoot);
  const swingSeat = buildSwing(world, SLAB, origin.x + sw.x, origin.z + sw.z, rad(sw.rot));
  const ss = data.pieces.find(p => p.kind === 'seesaw'), cs = data.pieces.find(p => p.kind === 'carousel');
  const rigs = [ss && buildSeesaw(SLAB, origin.x + ss.x, origin.z + ss.z, rad(ss.rot)), cs && buildCarousel(SLAB, origin.x + cs.x, origin.z + cs.z, rad(cs.rot))].filter(Boolean);
  kit.setRoot(prevRoot);
  mine.seats.push(swingSeat);
  for (const r of rigs) { world.pathSeats.push(...r.seats); mine.seats.push(...r.seats); }

  // animals (game-data homestead.animals): hens, rabbits, sheep, a cow, pigs, ducks, capybaras
  const animalObst = solids.filter(s => !s.water);
  for (const a of data.animals || []) {
    yield;
    const [x1, z1, x2, z2] = a.area;
    const sp = world.addSpace(origin.x + x1, origin.z + z1, origin.x + x2, origin.z + z2, a.water ? SLAB + WATER_Y : SLAB, animalObst); mine.spaces.push(sp);
    for (let i = 0; i < a.n; i++) {
      const x = origin.x + x1 + 1 + ((i * 7.3) % Math.max(1, x2 - x1 - 2)), z = origin.z + z1 + 1 + ((i * 3.7) % Math.max(1, z2 - z1 - 2));
      const an = world.spawnAnimal(a.species, a.scale || 1, sp, x, z);
      if (an) { mine.animals.push(an); if (world.watchAnimals) world.watchAnimals.push(an); }
    }
  }
  linkYoung(mine.animals);

  // door points
  const door = (dir, spot) => { const q = { kind: 'building_door', building: 'cabin', dir, x: origin.x + spot[0], z: origin.z + spot[1], face: 0, occ: null }; world.points.push(q); mine.points.push(q); };
  door('in', cabinData.entry.out); door('out', cabinData.entry.in);

  // the loose parts and what can be done with them (declared in game-data: parts.js, actions.js)
  yield;
  const parts = buildParts(data, H, rng(3));
  if (sails[0]) { sails[0].userData.base = { pos: sails[0].position.clone(), rot: sails[0].rotation.clone() }; parts.windmill_sails = sails[0]; } // turns idle, whirls when the mill is worked (actions.js)
  yield;
  const crops = buildCrops({ data, H, density, fruits });
  yield;
  const acts = attachActions({ world, origin, data, parts, crops, app: ctx.app, UI: ctx.UI, mine });
  // the dollhouse
  const views = startBuildingViews({ origin, world, app: ctx.app || {}, buildings: data.buildings, parts: { cabin: { roof: cabin.roof, nearWalls: cabin.near } }, y: SLAB });
  // door leaf swings open while someone is at it or inside
  let leaf = 0;
  const stopDoor = onFrame('homesteadDoor', (dt) => {
    const me = ctx.app && ctx.app.player;
    if (!me || !me.g) return;
    const e = cabinData.entry, dx = me.g.position.x - (origin.x + e.door[0]), dz = me.g.position.z - (origin.z + e.door[1]);
    const want = (Math.hypot(dx, dz) < 3.2 || views.inside('cabin')) ? 1 : 0;
    leaf += (want - leaf) * Math.min(1, dt * 5);
    cabin.door.rotation.y = leaf * 1.45;
  });
  // steam over the pot on the stove
  const stove = cabinData.furniture.find(f => f.id === 'stove'), steam = [];
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(kit.G.box(0.22, 0.22, 0.22), new THREE.MeshBasicMaterial({ color: 0xf6f3ea, transparent: true, opacity: 0.6, depthWrite: false }));
    m.userData.phase = i / 2; m.castShadow = false; m.frustumCulled = false; H.add(m); steam.push(m);
  }
  const stopSteam = onFrame('homesteadSteam', (dt, now) => {
    for (const m of steam) {
      const k = ((now / 2600) + m.userData.phase) % 1;
      m.position.set(stove.x + Math.sin(k * 7 + m.userData.phase * 5) * 0.12, 1.5 + k * 1.1, stove.z + Math.cos(k * 5) * 0.1);
      const sc = 0.6 + k * 1.1; m.scale.set(sc, sc, sc); m.rotation.y = k * 3; m.material.opacity = 0.6 * Math.sin(Math.min(1, k * 1.1) * Math.PI);
    }
  });
  const stopSwing = startSwings([swingSeat]);
  const stopToys = startToys(rigs, [swingSeat, ...rigs.flatMap(r => r.seats)], () => live, () => ctx.app && ctx.app.player);
  const stopSmoke = onFrame('homesteadSmoke', (dt, now) => {
    cabin.smoke.update(now);
  });
  live = { world, data, origin, mine, solids, visitorSpaces, lift, swingNodes: world.staticRoot.children.slice(roots0).filter(c => c !== H), H, views, stopDoor, stopSmoke, stopSteam, stopSwing, stopToys, acts, crops, parts, cabin, buildMs: performance.now() - t0 };
  H.userData.buildMs = +live.buildMs.toFixed(1); // (read by the QA scripts)
  return live;
}

export function detachHomestead() {
  if (!live) return;
  setSwarmSpots('yard', null);
  const { world, mine, solids } = live;
  live.views.stop(); live.stopDoor(); live.stopSmoke(); live.cabin.smoke.dispose(); live.stopSteam(); live.stopSwing(); live.stopToys(); live.acts.stop(); live.crops.stop();
  // free what this world made: the merged geometries and the smoke / steam materials (kit's boxes, materials and the water are shared)
  live.H.traverse(o => {
    if (!o.isMesh) return;
    if (o.geometry && o.geometry.type === 'BufferGeometry') o.geometry.dispose();
    if (o.material && o.material.isMeshBasicMaterial) o.material.dispose();
  });
  runWorldLeave([live.H]); // (still casters under H leave the shadow registry now: once H is off the world's roots World.dispose cannot find them)
  if (live.H.parent) live.H.parent.remove(live.H);
  // and take back what it put into the world: solids, points, seats, lamps, lift, pens and animals, the swing
  const drop = (list, items) => { for (const it of items) { const i = list.indexOf(it); if (i >= 0) list.splice(i, 1); } };
  drop(world.playerObst, solids);
  for (const sp of live.visitorSpaces) if (sp.obst) drop(sp.obst, solids);
  drop(world.points, mine.points); drop(world.pathSeats, mine.seats); drop(world.lamps, mine.lamps); drop(world.lifts, [live.lift]);
  drop(world.spaces, mine.spaces); drop(world.animals, mine.animals); if (world.watchAnimals) drop(world.watchAnimals, mine.animals);
  for (const a of mine.animals) if (a.g && a.g.parent) a.g.parent.remove(a.g);
  for (const n of live.swingNodes) if (n.parent) n.parent.remove(n);
  live = null;
}
export const homesteadState = () => live;

