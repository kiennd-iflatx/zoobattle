/**
 * Phòng soi phụ kiện (dev only, not in the build): the page behind `npm run qa:looks` (scripts/qa/looks.mjs).
 * One person (Nana, or a normal person with long hair) wears ONE accessory (a Phong cách look or a clothes item) and is put through
 * the poses (stand, walk, run, sit, ride, carry a beast over the head, the duel's own setup), the four headings, day and night and
 * the three graphics levels. `__looks.run(spec)` returns the numeric checks (detached / floating parts, slivers, NaN, size, draw
 * budget, trail stops, back item hidden by hair) and a contact sheet (PNG data url). Time is the script's virtual clock.
 */
import '../engine/look.js';
import * as THREE from 'three';
import { createEngine } from '../engine/engine.js';
import { kit, B } from '../engine/kit.js';
import { setEngine, setWorld } from '../game/state.js';
import { World, personModel, randomLook, setPersonAI } from '../game/world.js';
import { PersonAI } from '../game/ai.js';
import { C } from '../game/config.js';
import '../game/content.js';
import '../game/species.js';
import '../game/species-voxel.js';
import '../game/species-extra.js';
import '../game/world-life-npc.js';
import '../game/zone-props.js';
import '../game/duo.js';
import { setMount, placeRider, settleRider } from '../game/mounts.js';
import { LOOK } from '../game/ambience.js';
import { Settings } from '../game/settings.js';
import { applyOutfit, applyHair, PIECES } from '../game/outfits.js';
import gameData from '@shared/game-data';
import { CHARACTERS } from '../game/characters/character-model.js';
import { CharacterFlair } from '../game/flair/flair.js';
import { Stage } from '../game/flair/flair-kit.js';
import { detachedParts, isStick } from '../game/flair/parts-check.js';
import { groundUnder } from '../game/ground-under.js';
import '../game/flair/flair-effects.js';
import '../game/flair/back-looks.js';
import '../game/flair/feet-looks.js';
import '../game/flair/head-looks.js';
import '../game/flair/more-head.js';
import '../game/flair/more-back.js';
import '../game/flair/more-aura.js';
import '../game/flair/more-feet.js';
import '../game/flair/aura-looks.js';
import '../game/flair/invite-looks.js';
import '../game/flair/luxe-looks.js';

setPersonAI(PersonAI);
const engine = createEngine(document.getElementById('stage'));
if (!engine) throw new Error('WebGL does not run');
setEngine(engine);
engine.controls.enabled = false;
const world = new World('looks-lab');
kit.setRoot(world.staticRoot);
for (let x = -24; x <= 24; x += 2) for (let z = -24; z <= 24; z += 2) B(2.02, 0.28, 2.02, (x + z) % 6 === 0 ? 0x4f862c : C.GRASS, x, -0.28, z);
world.finalize();
world.mount(engine.scene);
setWorld(world);

const DT = 1 / 60;
// what ONE accessory may add to a frame (draw calls, triangles) per graphics level: Thấp is the 2015 iPad's budget
const BUDGET = { high: { calls: 24, tris: 4000 }, medium: { calls: 24, tris: 4000 }, low: { calls: 12, tris: 2500 } };
const WALK = 3, RUN = 5.5;                       // m/s of the walker
const POSES = {
  stand: {}, walk: { vel: 0.9, speed: WALK }, run: { vel: 2.4, speed: RUN }, sit: { posture: 'sit' },
  ride: { ride: 'horse' }, beast: { carry: 'icecream', beast: true },
};
const YAWS = [Math.PI / 2, 0, -Math.PI / 2, Math.PI]; // the person faces +x at 0: these turn her to the camera, right, away, left
const HAIR_BACK_X = -0.34, HAIR_Y = [0.95, 1.9];      // the long hairstyle's back box (hair-styles.js: x -0.34..-0.20, y 0.95..1.70, crown to 1.87)
let night = false, S = null;                         // S = the current run: { person, cf, stage, t, yaw, ... }

function applySky() {
  const L = night ? LOOK.night : LOOK.day;
  engine.scene.background.setHex(L.sky);
  if (engine.scene.fog) engine.scene.fog.color.setHex(L.sky);
  engine.sun.color.setHex(L.sun); engine.sun.intensity = L.sunI;
  engine.hemi.color.setHex(L.hemiSky); engine.hemi.groundColor.setHex(L.hemiGround); engine.hemi.intensity = L.hemiI;
  engine.sunOffset.set(...(night ? [14, 34, 16] : [28, 30, 12]));
}

const proxy = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.8), new THREE.MeshBasicMaterial({ color: 0xe0903a })); // the beast over the head
proxy.visible = false; world.dynamicRoot.add(proxy);

/* ── build a wearer ───────────────────────────────────────────── */
function buildPerson(body) {
  let person;
  if (body === 'long') {
    const look = { ...randomLook(), longHair: true, hairStyle: 'long', hair: 0x5a3a22, scale: 1 };
    person = personModel(look);
  } else {
    const def = CHARACTERS.nana;
    person = personModel({ character: 'nana', ...def.look, skin: def.skin });
  }
  return Object.assign(person, { sp: { y: 0 }, r: 0.36, heading: 0, vel: 0, stride: 0, amp: 0, state: 'stand', act: null, posture: null, place: null,
    overlay: null, tempItem: null, carry: null, seat: null, groundY: 0, ph: 0.4, name: 'Lab', _rigid: true, toolItem: null });
}
let seedState = 1;
/** The same random numbers at every build, so a particle falls where it fell last time (the baseline compare). */
function reseed() {
  seedState = 0x2f6e2b1;
  Math.random = () => { seedState = (seedState + 0x6D2B79F5) | 0; let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function dispose() {
  if (!S) return;
  if (S.cf) S.cf.dispose();
  if (S.stage) S.stage.dispose();
  if (S.person._mount && S.person._mount.g.parent) S.person._mount.g.parent.remove(S.person._mount.g);
  S.person.g.removeFromParent(); if (S.root) S.root.removeFromParent();
  S = null;
}
/** ctx 'world': the game's world (feet on groundUnder, scale 1.35); 'duel': the duel's person (own stage in its root, scale 1.2, feet on its own ground). */
function build({ body, kind, id, slot, ctx, quality }) {
  dispose(); reseed();
  Settings.set('quality', quality);
  const person = buildPerson(body);
  const s = { person, kind, id, slot, ctx, body, t: 0, yaw: YAWS[1], pose: 'stand', cf: null, stage: null, root: null, trail: [] };
  if (ctx === 'duel') { s.root = new THREE.Group(); s.root.scale.setScalar(0.82); world.dynamicRoot.add(s.root); s.root.add(person.g); }
  else world.dynamicRoot.add(person.g);
  S = s;
  if (kind === 'outfit') applyOutfit(person, { [slot]: id });
  if (kind === 'flair') {
    if (ctx === 'duel') { s.stage = new Stage(s.root, 1.2); s.cf = new CharacterFlair(person, s.root, { scale: 1.2, stage: s.stage }); }
    else { s.stage = new Stage(world.dynamicRoot, 1.35); s.cf = new CharacterFlair(person, world.dynamicRoot, { scale: 1.35, stage: s.stage, ground: m => groundUnder(world, m) }); }
    s.cf.wear({ [slot]: id });
  }
  return s;
}
const fwd = yaw => [Math.cos(yaw), -Math.sin(yaw)];
function setPose(pose, yaw) {
  const p = S.person, A = POSES[pose];
  S.pose = pose; S.yaw = yaw;
  Object.assign(p, { vel: A.vel || 0, act: null, carry: A.carry || null, posture: A.posture || null, pointing: 0 });
  p.overlay = null;
  if (A.ride) { if (!p._mount) setMount(p, A.ride); }
  else if (p._mount) { if (p._mount.g.parent) p._mount.g.parent.remove(p._mount.g); setMount(p, null); p.rideLift = 0; }
  if (!A.ride) p.rideLift = 0;
  p.heading = yaw; p.g.rotation.y = yaw; p.g.position.set(0, 0, 0);
  proxy.visible = !!A.beast;
}
function tick(n = 1) {
  const A = POSES[S.pose], p = S.person;
  for (let i = 0; i < n; i++) {
    S.t += DT;
    if (A.speed) { const [fx, fz] = fwd(S.yaw); p.g.position.x += fx * A.speed * DT; p.g.position.z += fz * A.speed * DT; }
    if (p._mount) { p.vel = 0; placeRider(p, DT, S.t); settleRider(p); }
    p.heading = S.yaw; p.g.rotation.y = S.yaw;
    PersonAI.pose(p, DT, S.t);
    if (A.beast) for (let k = 0; k < 2; k++) p.arms[k].rotation.z = k ? -2.5 : 2.5;
    if (S.root) S.root.position.set(0, 0, 0);
    if (S.stage) S.stage.update(DT, engine.camera);
    if (S.cf) S.cf.update(DT, S.t, engine.camera, true);
  }
  if (A.beast) { const q = p.g.position; proxy.position.set(q.x, q.y + 1.95 + (p.headLift || 0), q.z); proxy.rotation.y = S.yaw; }
}
function camera(size) {
  const p = S.person.g.position, y = S.ctx === 'duel' ? 0.8 : 1;
  engine.setCameraType('ortho');
  engine.setView({ pos: new THREE.Vector3(p.x + 26, 28 + p.y, p.z + 30), target: new THREE.Vector3(p.x, y, p.z) });
  engine.setZoom(engine.baseZoom * (size || 2.4));
  engine.setTilt(0);
  engine.controls.update();
  engine.followSun(p.x, p.z);
}

/* ── the numeric checks ───────────────────────────────────────── */
const _b = new THREE.Box3(), _v = new THREE.Vector3(), _inv = new THREE.Matrix4();
/** The world box of a mesh (instanced: over its live instances) in the wearer's frame (x forward, y up), or null. */
function localBox(o, out) {
  o.updateWorldMatrix(true, false);
  if (!o.geometry) return null;
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  const gb = o.geometry.boundingBox;
  if (!gb || gb.isEmpty()) return null;
  const p = S.person.g.position, c = Math.cos(-S.yaw), sn = Math.sin(-S.yaw);
  out.makeEmpty();
  const add = m => {
    for (let i = 0; i < 8; i++) {
      _v.set(i & 1 ? gb.max.x : gb.min.x, i & 2 ? gb.max.y : gb.min.y, i & 4 ? gb.max.z : gb.min.z).applyMatrix4(m);
      const x = _v.x - p.x, z = _v.z - p.z;
      out.expandByPoint(_v.set(x * c + z * sn, _v.y, -x * sn + z * c)); // (rotate by -yaw: x forward)
    }
  };
  if (o.isInstancedMesh) {
    const m = new THREE.Matrix4(), w = new THREE.Matrix4();
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); add(w.multiplyMatrices(o.matrixWorld, m)); }
    return out.isEmpty() ? null : out;
  }
  add(o.matrixWorld);
  return out;
}
const finite = a => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true; };
const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
// the body's box (x forward): head to toe, arms; things hung on the body stay within a margin of it
const BODY = new THREE.Box3(new THREE.Vector3(-0.42, -0.05, -0.55), new THREE.Vector3(0.42, 1.95, 0.55));
const LIMIT = { x: 3.2, z: 3.2, yMin: -0.5, yMax: 5.8 };
const SLIVER = { thin: 0.01, mid: 0.06, long: 0.3 };

function inspect() {
  const out = { fails: [], warns: [], meshes: 0, tris: 0 };
  const fail = (code, what) => { if (!out.fails.some(f => f.code === code)) out.fails.push({ code, what }); };
  const warn = (code, what) => { if (!out.warns.some(f => f.code === code)) out.warns.push({ code, what }); };
  const slot = S.slot, box = new THREE.Box3(), union = new THREE.Box3(), meshes = [];
  const walk = root => root.traverse(o => { if (o.isMesh || o.isPoints || o.isLine) meshes.push(o); });
  if (S.kind === 'flair') {
    for (const w of S.cf.worn.values()) for (const g of w.fx._groups) walk(g);
    for (const w of S.cf.dying) for (const g of w.fx._groups) walk(g);
    for (const p of S.stage.pools.values()) meshes.push(p.mesh);
  } else if (S.person._outfit) S.person._outfit.forEach(r => walk(r));
  // 0. clothes: the boxes of the piece before they are merged into one mesh: none floats (joined to the body through touching parts), none is a stick
  if (S.kind === 'outfit' && PIECES[S.id]) {
    const g = new THREE.Group(), boxes = [];
    PIECES[S.id](g); g.updateMatrixWorld(true);
    g.traverse(o => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); boxes.push(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    const lost = detachedParts(boxes, BODY.clone().expandByScalar(slot === 'back' ? 0.3 : 0.1));
    if (lost.length) fail('detached-piece', `${lost.length} box(es) of the piece float free of the body`);
    if (boxes.some(b => isStick(b))) fail('sliver', 'a box of the piece is a stick');
  }
  // 1. detached: a mesh of the scene that belongs to no root the wearer owns (a part added to the scene and forgotten)
  const owned = new Set([world.staticRoot, S.person.g, proxy, S.person._mount && S.person._mount.g, S.cf && S.cf.root, S.cf && S.cf.feetRoot, S.root, ...[...(S.stage ? S.stage.pools.values() : [])].map(p => p.mesh)]);
  const strays = [];
  engine.scene.traverse(o => {
    if (!(o.isMesh || o.isPoints)) return;
    for (let q = o; q; q = q.parent) if (owned.has(q)) return;
    if (o.name === 'flair-batch') return; // the batches of flair-batch.js (instanced copies of the looks' own parts)
    strays.push(o.name || o.type);
  });
  if (strays.length) fail('detached', `${strays.length} mesh(es) in the scene outside the wearer: ${strays.slice(0, 3).join(',')}`);
  for (const o of meshes) {
    if (!o.geometry) continue;
    const pos = o.geometry.attributes && o.geometry.attributes.position;
    if (pos && !finite(pos.array)) fail('nan', 'NaN in geometry ' + (o.name || o.type));
    o.updateWorldMatrix(true, false);
    if (!finite(o.matrixWorld.elements)) fail('nan', 'NaN in a matrix ' + (o.name || o.type));
    if (o.isInstancedMesh && o.count && !finite(o.instanceMatrix.array.subarray(0, o.count * 16))) fail('nan', 'NaN in an instance of ' + (o.name || 'pool'));
    if (!shown(o) || (o.isInstancedMesh && !o.count)) continue;
    out.meshes++;
    const b = localBox(o, box);
    if (!b) continue;
    if (!o.isInstancedMesh) union.union(b); // (a trail lies where she walked: it is not part of her size)
    const d = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].sort((a, c) => a - c);
    if (!o.isInstancedMesh && d[0] < SLIVER.thin && d[1] < SLIVER.mid && d[2] > SLIVER.long) fail('sliver', `a stick: ${d.map(v => v.toFixed(3)).join('x')} m (${o.name || o.type})`);
    if (o.isInstancedMesh) { // each live particle: a sliver or a stray
      const m = new THREE.Matrix4(), w = new THREE.Matrix4(), gb = o.geometry.boundingBox, v = new THREE.Vector3();
      for (let i = 0; i < Math.min(o.count, 200); i++) {
        o.getMatrixAt(i, m); w.multiplyMatrices(o.matrixWorld, m);
        v.set((gb.max.x - gb.min.x) * Math.hypot(w.elements[0], w.elements[1], w.elements[2]), (gb.max.y - gb.min.y) * Math.hypot(w.elements[4], w.elements[5], w.elements[6]), (gb.max.z - gb.min.z) * Math.hypot(w.elements[8], w.elements[9], w.elements[10]));
        const e = [v.x, v.y, v.z].sort((a, c) => a - c);
        if (e[0] < SLIVER.thin * 0.5 && e[1] < SLIVER.mid * 0.5 && e[2] > SLIVER.long) { fail('sliver', `a particle stick ${e.map(q => q.toFixed(3)).join('x')} m`); break; }
      }
    }
    if (o.isInstancedMesh) continue;
    // 2. floating: a part hung on the body (clothes, head, back) must touch the body's box (+ a margin)
    const margin = S.kind === 'outfit' ? 0.3 : slot === 'head' ? 1.2 : slot === 'wing' ? 0.9 : null;
    if (margin !== null) {
      const body = BODY.clone().expandByScalar(margin + (slot === 'head' ? 0.4 : 0));
      if (S.pose === 'ride') body.max.x += 0.6; // (the rider leans forward)
      if (S.person.headLift) body.max.y += S.person.headLift;
      body.translate(new THREE.Vector3(0, S.person.g.position.y, 0)); // (riding lifts her)
      if (!body.intersectsBox(b)) fail('floating', `${o.name || o.type} floats ${[b.min.x, b.min.y, b.min.z].map(v => v.toFixed(2))}..${[b.max.x, b.max.y, b.max.z].map(v => v.toFixed(2))}`);
    }
  }
  if (!union.isEmpty()) {
    if (Math.abs(union.min.x) > LIMIT.x || Math.abs(union.max.x) > LIMIT.x || Math.abs(union.min.z) > LIMIT.z || Math.abs(union.max.z) > LIMIT.z || union.min.y < LIMIT.yMin || union.max.y > LIMIT.yMax) fail('bounds', `outside the box: ${union.min.toArray().map(v => v.toFixed(2))}..${union.max.toArray().map(v => v.toFixed(2))}`);
    out.box = [...union.min.toArray(), ...union.max.toArray()].map(v => +v.toFixed(2));
  }
  // 3. a back item hidden by a long hairstyle
  if (S.body === 'long' && (slot === 'wing' || slot === 'back') && !union.isEmpty() && S.pose !== 'ride') {
    if (union.min.x >= HAIR_BACK_X - 0.03 && union.min.y >= HAIR_Y[0]) fail('hair-hides', 'the item lies behind no further than the long hair and hangs no lower: the hair covers it');
  }
  // 4. a beast carried over the head (duel/home.js lifts it by OVERHEAD + headLift only): a head look standing there sits inside it
  if (S.pose === 'beast' && slot === 'head' && !union.isEmpty()) {
    const lift = 1.95 + (S.person.headLift || 0), beast = new THREE.Box3(new THREE.Vector3(-0.3, lift - 0.15, -0.3), new THREE.Vector3(0.3, lift + 0.25, 0.3));
    if (union.intersectsBox(beast)) warn('beast-overlap', 'stands inside the beast carried over her head');
  }
  return out;
}
function liveParticles() { let n = 0; if (S.stage) for (const p of S.stage.pools.values()) n += p.live.length; return n; }
function stats() { const d = engine.drawStats(); return { calls: d.calls, tris: d.triangles ?? d.tris }; }
function render() { camera(S.ctx === 'duel' ? 3.6 : 4.2); engine.render(); }
function shot(sheet, c, r, T) {
  render();
  engine.afterRender(cv => { sheet.drawImage(cv, 0, 0, cv.width, cv.height, c * T, r * T, T, T); });
  engine.render();
}

/* ── the run ──────────────────────────────────────────────────── */
const BARE = new Map(); // `${body}|${quality}|${ctx}|${pose}` → draw stats with nothing worn
function bare(spec, pose) {
  const k = `${spec.body}|${spec.quality}|${spec.ctx}|${pose}`;
  if (BARE.has(k)) return BARE.get(k);
  build({ ...spec, kind: 'none', id: null, slot: null });
  setPose(pose, YAWS[1]); tick(40); render(); render(); const st = stats();
  BARE.set(k, st); return st;
}
/**
 * spec: { kind: 'flair'|'outfit', id, slot, quality, body, ctx, poses[], yaws[] (indexes), sheet: bool, night }
 * Returns { checks: { fails, warns, calls, tris, ... }, sheet }
 */
async function run(spec) {
  const T = spec.tile || 160, cols = ['stand', 'walk', 'run', 'sit', 'ride', 'beast', 'night', 'duel', 'low'];
  const canvas = document.createElement('canvas'); canvas.width = cols.length * T; canvas.height = 4 * T;
  const sh = canvas.getContext('2d'); sh.fillStyle = '#c9d4e0'; sh.fillRect(0, 0, canvas.width, canvas.height);
  const result = { id: spec.id, kind: spec.kind, slot: spec.slot, fails: [], warns: [], worst: {} };
  const note = (where, o) => {
    for (const f of o.fails) if (!result.fails.some(x => x.code === f.code)) result.fails.push({ ...f, where });
    for (const f of o.warns) if (!result.warns.some(x => x.code === f.code)) result.warns.push({ ...f, where });
    if (o.box) result.box = result.box ? result.box.map((v, i) => (i < 3 ? Math.min(v, o.box[i]) : Math.max(v, o.box[i]))) : o.box;
  };
  const poses = spec.poses || Object.keys(POSES);
  // numeric: every quality x every pose (the person and the flair rebuilt each time), a front view
  for (const quality of spec.qualities || ['high', 'medium', 'low']) {
    for (const body of spec.bodies || ['nana', 'long']) for (const ctx of spec.kind === 'flair' ? ['world', 'duel'] : ['world']) {
      if (ctx === 'duel' && body !== 'nana') continue;
      for (const pose of ctx === 'duel' ? ['stand'] : poses) {
        build({ body, kind: spec.kind, id: spec.id, slot: spec.slot, ctx, quality });
        setPose(pose, YAWS[1]);
        tick(pose === 'stand' ? 90 : 120);
        const o = inspect(); render(); render(); const st = stats(); // (twice: the second frame is a steady one, the shadow map no longer new)
        note(`${quality}/${body}/${ctx}/${pose}`, o);
        const b0 = bare({ body, quality, ctx }, pose); // (the bare stats rebuild the scene: measured after)
        const dc = st.calls - b0.calls, dt = st.tris - b0.tris, key = `${quality}`;
        const W = result.worst[key] || (result.worst[key] = { calls: 0, tris: 0 });
        const cap = BUDGET[quality];
        if (dc > cap.calls || dt > cap.tris) result.fails.push({ code: 'budget', what: `+${dc} draw calls / +${dt} triangles over the ${quality} budget (${cap.calls} / ${cap.tris})`, where: `${quality}/${body}/${ctx}/${pose}` });
        W.calls = Math.max(W.calls, dc); W.tris = Math.max(W.tris, dt);
      }
    }
  }
  // a feet look: the trail stops soon after standing (walk, then stand 4 s), per quality
  if (spec.kind === 'flair' && spec.slot === 'feet') {
    for (const quality of ['high', 'low']) {
      build({ body: 'nana', kind: 'flair', id: spec.id, slot: 'feet', ctx: 'world', quality });
      setPose('walk', YAWS[1]); tick(120); const walking = liveParticles();
      setPose('stand', YAWS[1]); tick(60 * 5); const still = liveParticles();
      result.trail = { walking, still };
      if (still > 6) result.fails.push({ code: 'trail-stuck', what: `${still} particles alive 5 s after stopping (${quality})`, where: 'trail' });
    }
  }
  // the sheet (medium, day), 4 headings x the poses; night / duel / low columns for the front heading
  if (spec.sheet !== false) {
    night = false; applySky();
    const frame = (c, r, o) => {
      build({ body: o.body || 'nana', kind: spec.kind, id: spec.id, slot: spec.slot, ctx: o.ctx || 'world', quality: o.quality || 'medium' });
      if (o.night !== night) { night = !!o.night; applySky(); }
      setPose(o.pose, YAWS[r]);
      tick(o.pose === 'stand' || o.pose === 'sit' ? 60 : 110);
      shot(sh, c, r, T);
    };
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        frame(c, r, { pose: cols[c], body: spec.slot === 'back' || spec.slot === 'wing' ? (r % 2 ? 'nana' : 'long') : 'nana' });
      }
      frame(6, r, { pose: 'stand', night: true });
      frame(7, r, { pose: 'stand', ctx: 'duel' });
      frame(8, r, { pose: 'stand', quality: 'low' });
    }
    night = false; applySky();
  }
  dispose();
  result.sheet = spec.sheet === false ? null : canvas.toDataURL('image/png');
  return result;
}
window.__looks = {
  ready: true, run, Settings,
  /** Every wearable of game-data: Phong cách looks of the 3D slots + the clothes items that have a slot. */
  catalog() {
    const out = [];
    for (const [id, it] of Object.entries(gameData.flair.items)) if (it.slot !== 'plate') out.push({ kind: 'flair', id, slot: it.slot, name: it.name });
    for (const [id, it] of Object.entries(gameData.items)) if (it.slot && it.slot !== 'tool') out.push({ kind: 'outfit', id, slot: it.slot, name: it.name, pieces: !!PIECES[id] });
    return out;
  },
};
applySky();
