/**
 * Phòng đo cỡ Linh Thú (dev page, not linked): every Linh Thú ridden by a standard person, walking beside one, or in its
 * pen, drawn side by side at one ortho zoom, and measured (visible bulk = the box round the solid parts, aura left out).
 *   ?mode=ride|pet|pen  ?tier=rare|epic|legendary  ?zoom=1  ?manual=1 (no auto show)
 * window.__size.measure() → one row per species with its box in each place; window.__size.show(ids).
 */
import './engine/look.js';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import './styles/tokens.css';
import { createEngine } from './engine/engine.js';
import { kit, B } from './engine/kit.js';
import { setEngine, setWorld } from './game/state.js';
import { World, personModel, randomLook, setPersonAI } from './game/world.js';
import { PersonAI } from './game/ai.js';
import { C } from './game/config.js';
import './game/content.js';
import './game/species.js';
import './game/species-voxel.js';
import './game/species-extra.js';
import './game/species-redbook.js';
import { spiritRideScale } from './game/species-spirit.js';
import { setMount, placeRider, settleRider, animalModel, poseAnimal, rideFitK } from './game/mounts.js';
import { petScale } from './game/outfits.js';
import { LOOK } from './game/ambience.js';
import { Registry } from './engine/registry.js';

setPersonAI(PersonAI);
const Q = new URLSearchParams(location.search);
const SP = gameData.spirits;
const MODE = Q.get('mode') || 'ride';
const TIER = Q.get('tier') || 'rare';
const ids = Object.keys(SP.species);
const byTier = r => ids.filter(id => SP.species[id].rarity === r).sort((a, b) => SP.species[a].len - SP.species[b].len);
const PART = Q.get('part') ? +Q.get('part') : -1; // 0 / 1: eight of the tier: 0, 1, 2

const engine = createEngine(document.getElementById('stage'));
setEngine(engine);
engine.controls.enabled = false;
const world = new World('size-lab');
kit.setRoot(world.staticRoot);
for (let x = -60; x <= 60; x += 2) for (let z = -50; z <= 50; z += 2) B(2.02, 0.28, 2.02, ((x + z) / 2) % 3 === 0 ? 0x4f862c : C.GRASS, x, -0.28, z);
world.finalize();
world.mount(engine.scene);
setWorld(world);
{ const L = LOOK.day; engine.scene.background.setHex(L.sky); engine.sun.intensity = L.sunI; engine.hemi.intensity = L.hemiI; engine.sunOffset.set(-18, 40, -6); engine.followSun(0, 0); }

const FACE = 0.714; // the beast's side is turned to the camera (26, 30)
const AX = new THREE.Vector3(Math.cos(FACE), 0, -Math.sin(FACE)); // along the beast's heading = screen right-ish
const AZ = new THREE.Vector3(Math.sin(FACE), 0, Math.cos(FACE));  // towards the camera
const skip = o => !o.isMesh || (o.material && o.material.transparent) || o.isInstancedMesh;
/** The box round the solid parts of a model (its aura and glow shells out): metres. */
function box(a) {
  a.g.updateMatrixWorld(true);
  const b = new THREE.Box3(), part = new THREE.Box3();
  a.g.traverse(o => { if (skip(o)) return; for (let p = o; p && p !== a.g; p = p.parent) if (p === a.aura) return; b.union(part.setFromObject(o)); });
  const s = b.getSize(new THREE.Vector3());
  return { x: +s.x.toFixed(3), y: +s.y.toFixed(3), z: +s.z.toFixed(3) };
}
const rnd = (v, n = 2) => +v.toFixed(n);
const bulkOf = b => rnd(Math.sqrt(Math.max(b.x, b.z) * b.y));
const SIZE = 1.5, SIZE_MOST = 2.2;
function penK(a) { if (a.def && a.def.sizeK && a.def.sizeK('pen')) return a.def.sizeK('pen'); const b = box(a), long = Math.max(b.x, b.y, b.z) || 1; return Math.min(SIZE_MOST, Math.max(1, SIZE * Math.pow(long / SIZE, 0.35))) / long; }

function measureOne(id) {
  const D = SP.species[id], out = { id, name: D.name, rarity: D.rarity, way: D.way, len: D.len, petLen: D.petLen, rideLen: D.rideLen || null };
  const full = animalModel(id, 1), bf = box(full); out.full = bf;
  const k = spiritRideScale(id), r = animalModel(id, k), br = box(r); out.ride = br; out.rideK = rnd(k, 3);
  const ps = petScale(id), p = animalModel(id, ps), bp = box(p); out.pet = bp; out.petK = rnd(ps, 3);
  const pk = penK(full); out.pen = { x: rnd(bf.x * pk), y: rnd(bf.y * pk), z: rnd(bf.z * pk) }; out.penK = rnd(pk, 3);
  const F = gameData.cloudRace.lane.fit, rank = (F.byRarity || {})[D.rarity] || 1, lk = rideFitK(id, 1, F.len * rank, F.height * rank), bl = box(animalModel(id, k * lk)); out.lane = bl; out.laneK = rnd(lk, 3);
  out.bulk = { lane: bulkOf(bl), full: bulkOf(bf), ride: bulkOf(br), pet: bulkOf(bp), pen: bulkOf(out.pen) };
  return out;
}
function measure() { return ids.map(measureOne); }
/** The zoo mounts of Đua Thú at their ridden size (the floor a Linh Thú ride is judged against): box and bulk. */
function zoo() {
  return Object.keys(gameData.race.mounts).filter(id => Registry.animals.get(id)).map(id => { const b = box(animalModel(id, 1)); return { id, free: !!gameData.race.mounts[id].free, ...b, bulk: bulkOf(b) }; });
}

function person(h) {
  const m = Object.assign(personModel({ ...randomLook(), shape: 'normal', cap: null, backpack: false }), {
    sp: { y: 0 }, r: 0.36, heading: h, vel: 0, stride: 0, amp: 0, state: 'stand', act: null, posture: null, place: null,
    overlay: null, tempItem: null, carry: null, seat: null, groundY: 0, ph: 0.4, name: 'Khách',
  });
  world.dynamicRoot.add(m.g);
  return m;
}
const cells = [];
function put(list) {
  for (const c of cells) for (const g of c.gs) if (g.parent) g.parent.remove(g);
  cells.length = 0;
  const COLS = +(Q.get('cols') || 4), DX = +(Q.get('dx') || (MODE === 'ride' ? 11 : 6.5)), DZ = +(Q.get('dz') || (MODE === 'ride' ? 13 : 7));
  list.forEach((id, i) => {
    const col = i % COLS, row = Math.floor(i / COLS);
    const at = new THREE.Vector3().addScaledVector(AX, (col - (COLS - 1) / 2) * DX).addScaledVector(AZ, (row - (Math.ceil(list.length / COLS) - 1) / 2) * DZ);
    const c = { id, gs: [] };
    if (MODE === 'ride') {
      const m = person(FACE); m.g.position.copy(at); m.g.rotation.y = FACE; m.rideStyle = 'upright';
      setMount(m, id); c.m = m; c.gs.push(m.g);
    } else if (MODE === 'pet') {
      const m = person(FACE); m.g.position.copy(at); m.g.rotation.y = FACE; c.m = m; c.gs.push(m.g);
      const a = animalModel(id, petScale(id)); a.g.position.copy(at).addScaledVector(AZ, 0.9).addScaledVector(AX, -1.6); a.heading = FACE; a.g.rotation.y = FACE;
      world.dynamicRoot.add(a.g); c.a = a; c.gs.push(a.g);
    } else {
      const a = animalModel(id, 1); const k = penK(a); a.g.scale.multiplyScalar(k);
      a.g.position.copy(at); a.heading = FACE; a.g.rotation.y = FACE; world.dynamicRoot.add(a.g); c.a = a; c.gs.push(a.g);
    }
    cells.push(c);
  });
}
let t = 0;
function tick(dt) {
  t += dt;
  for (const c of cells) {
    if (c.m && MODE === 'ride') { c.m.rideStyle = 'upright'; placeRider(c.m, dt * 4, t); settleRider(c.m); }
    if (c.m) PersonAI.pose(c.m, dt, t);
    if (c.a) { c.a.vel = 0; c.a.state = 'called'; poseAnimal(c.a, c.a.g.position.x, c.a.g.position.z, FACE, 0, dt, t); }
  }
}
function setCam() {
  engine.setCameraType('ortho');
  const target = new THREE.Vector3(0, 1.5, 0);
  engine.setView({ pos: target.clone().add(new THREE.Vector3(26, 28, 30)), target });
  engine.setZoom(engine.baseZoom * (+Q.get('zoom') || (MODE === 'ride' ? 0.75 : 1.4)));
  engine.followSun(0, 0);
}
const tags = [];
function label() {
  for (const e of tags) e.remove();
  tags.length = 0;
  engine.camera.updateMatrixWorld(true);
  for (const c of cells) {
    const p = (c.m || c.a).g.position.clone().addScaledVector(AZ, 2.2).project(engine.camera);
    const e = document.createElement('div');
    e.textContent = SP.species[c.id].name;
    Object.assign(e.style, { position: 'fixed', left: ((p.x + 1) / 2 * innerWidth) + 'px', top: ((1 - p.y) / 2 * innerHeight) + 'px', transform: 'translate(-50%, 0)',
      font: '800 13px Nunito, sans-serif', color: '#fff', background: SP.rarities[SP.species[c.id].rarity].eggDark, padding: '1px 7px', borderRadius: '8px', pointerEvents: 'none' });
    document.body.append(e); tags.push(e);
  }
}
function show(list) { put(list); setCam(); for (let i = 0; i < 40; i++) tick(1 / 30); engine.render(); label(); }
function frame() { requestAnimationFrame(frame); tick(1 / 60); engine.render(); }
window.__size = { measure, zoo, show, byTier, ids, ready: true, calls: () => engine.drawStats().calls };
if (!Q.get('manual')) { const all = Q.get('only') ? Q.get('only').split(',') : byTier(TIER); show(PART < 0 ? all : all.slice(PART * 8, PART * 8 + 8)); frame(); }
