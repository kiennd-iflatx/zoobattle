/**
 * World life — small wildlife and tiny effects in a player's world (client only, scenery).
 *
 *  - Birds hop and peck under the trees, fly up into the crown and back down, and flutter off when
 *    someone walks up. Gone at night.
 *  - Butterflies flutter round flowers by day (not in the rain).
 *  - (Fireflies are sky-life.js: swarms at real spots, fed by setSwarmSpots.)
 *  - A camera flash (a white box that pops and fades) and an item flying in an arc (an ice cream
 *    snatched by a monkey).
 *
 * Cheap by design: each kind is one or two InstancedMesh (one draw call each, no shadows), made
 * once and reused across worlds, and only the creatures near the camera are simulated. Nothing is
 * allocated per frame. Counts come from world-life-plan.js lifeBudget (graphics level).
 */
import * as THREE from 'three';
import { B, grp, mergeParts, kit } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';

const MAX = { birds: 12, butterflies: 20 }; // instance capacity (high quality caps sit under these)
const NEAR = 26;          // m from the camera target: anchors used
const DROP = 34;          // a creature whose anchor is this far from the camera moves to a nearer one
const SCARE = 2.3;        // m: a bird on the ground flies off when a walker comes this close

const _m = new THREE.Matrix4(), _l = new THREE.Matrix4(), _o = new THREE.Object3D(), _c = new THREE.Color();

/* ── Meshes (made on first use, kept for the whole session) ──── */
let meshes = null;
function makeMeshes() {
  // Bird body: a few boxes merged into one vertex-coloured geometry (kit mergeParts), instanced
  const tmp = grp(0, 0, 0, 0, 1, null);
  B(0.26, 0.17, 0.17, 0x8c5a2e, 0, 0, 0, tmp);              // body
  B(0.19, 0.08, 0.176, 0xe8d2a6, 0.03, 0.0, 0, tmp);         // pale belly
  B(0.13, 0.13, 0.13, 0x8c5a2e, 0.13, 0.12, 0, tmp);         // head
  B(0.07, 0.04, 0.05, 0xe0932f, 0.22, 0.16, 0, tmp);         // beak
  B(0.02, 0.03, 0.135, 0x1d1d1d, 0.19, 0.18, 0, tmp);        // eyes (one bar through the head)
  B(0.13, 0.035, 0.1, 0x6b3f22, -0.17, 0.12, 0, tmp).rotation.z = -0.35; // tail, cocked up
  const merged = mergeParts(tmp, 'life-bird');
  const birdBody = new THREE.InstancedMesh(merged.geometry, merged.material, MAX.birds);
  const wingGeo = new THREE.BoxGeometry(0.15, 0.025, 0.13).translate(0, 0, 0.065); // pivot on the inner edge
  const birdWing = new THREE.InstancedMesh(wingGeo, kit.mat(0x6b3f22), MAX.birds * 2);
  // Butterfly: two flat wings, coloured per instance
  const flyGeo = new THREE.BoxGeometry(0.15, 0.012, 0.13).translate(0, 0, 0.068);
  const flyMat = kit.toonMat({ color: 0xffffff });
  const flyWing = new THREE.InstancedMesh(flyGeo, flyMat, MAX.butterflies * 2);
  // Colours first, while `count` is still the full capacity: setColorAt sizes the colour buffer by it
  for (let i = 0; i < MAX.butterflies * 2; i++) flyWing.setColorAt(i, _c.setHex(0xffd23f));
  flyWing.instanceColor.setUsage(THREE.DynamicDrawUsage);
  for (const im of [birdBody, birdWing, flyWing]) {
    im.castShadow = false; im.receiveShadow = false;
    im.frustumCulled = false; // instances spread round the camera
    im.count = 0;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  return { birdBody, birdWing, flyWing, list: [birdBody, birdWing, flyWing] };
}

/* ── State ────────────────────────────────────────────────────── */
let root = null;
let budget = { birds: 0, butterflies: 0 };
let anchors = { trees: [], flowers: [], glow: [] };
let canLand = () => true;   // (x, z) → a bird may land there (a free cell)
const birds = [], flies = [];
let pickT = 0;
const near = { trees: [], flowers: [], glow: [] }; // anchors near the camera, refreshed every ~1.5 s

const BUTTERFLY_COLORS = [0xffd23f, 0xf28dbb, 0xe0932f, 0xfff8e7, 0x8fd0e8, 0xd8483c];

/**
 * Start in a world: the instanced meshes join `worldRoot`.
 * @param {THREE.Object3D} worldRoot world.dynamicRoot
 * @param {{birds:number, butterflies:number}} b counts for this graphics level
 * @param {(x:number, z:number) => boolean} landOk
 */
export function startWildlife(worldRoot, b, landOk) {
  stopWildlife();
  if (!meshes) meshes = makeMeshes();
  root = worldRoot;
  setWildBudget(b);
  canLand = landOk || (() => true);
  for (const im of meshes.list) { im.count = 0; root.add(im); }
  pickT = 0;
}

/** Counts for the graphics level (may change while in the world). */
export function setWildBudget(b) {
  budget = {
    birds: Math.min(MAX.birds, Math.max(0, b.birds | 0)),
    butterflies: Math.min(MAX.butterflies, Math.max(0, b.butterflies | 0)),
  };
  while (birds.length < budget.birds) birds.push({ a: null, x: 0, y: 0, z: 0, h: 0, st: 'ground', timer: 0, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, ft: 0, fd: 1, hop: 0, peck: 0, flap: 0, ph: Math.random() * 6 });
  birds.length = budget.birds;
  while (flies.length < budget.butterflies) flies.push({ a: null, ph: Math.random() * 6, r: 0.5 + Math.random() * 0.9, w1: 0.5 + Math.random() * 0.5, w2: 1.1 + Math.random() * 0.8, px: 0, pz: 0, h: 0, col: BUTTERFLY_COLORS[flies.length % BUTTERFLY_COLORS.length] });
  flies.length = budget.butterflies;
  if (meshes) {
    flies.forEach((f, i) => { meshes.flyWing.setColorAt(i * 2, _c.setHex(f.col)); meshes.flyWing.setColorAt(i * 2 + 1, _c); });
    if (meshes.flyWing.instanceColor) meshes.flyWing.instanceColor.needsUpdate = true;
  }
  for (const c of [...birds, ...flies]) c.a = null;
}

/** Where creatures live: trees (with a crown height `h`), flowers, glowing spots (grass, lamps, ponds). */
export function setWildAnchors(a) {
  anchors = { trees: a.trees || [], flowers: a.flowers || [], glow: a.glow || [] };
  for (const c of [...birds, ...flies]) c.a = null;
  pickT = 0;
}

export function stopWildlife() {
  if (meshes) for (const im of meshes.list) { im.count = 0; if (im.parent) im.parent.remove(im); }
  for (const f of flashes) { f.mesh.visible = false; if (f.mesh.parent) f.mesh.parent.remove(f.mesh); f.t = -1; }
  for (const it of flying) if (it.g.parent) it.g.parent.remove(it.g);
  flying.length = 0;
  root = null;
  for (const c of [...birds, ...flies]) c.a = null;
}

// Fireflies and butterflies gather closer round the camera than birds, so the few there are read as a swarm
const NEAR_OF = { trees: NEAR, flowers: NEAR * 0.75, glow: NEAR * 0.6 };
function refreshNear(cx, cz) {
  for (const k of ['trees', 'flowers', 'glow']) {
    const out = near[k], r = NEAR_OF[k]; out.length = 0;
    for (const a of anchors[k]) if (Math.abs(a.x - cx) < r && Math.abs(a.z - cz) < r) out.push(a);
  }
}
const pickOf = list => (list.length ? list[Math.floor(Math.random() * list.length)] : null);
const far = (a, cx, cz, r = DROP) => !a || Math.abs(a.x - cx) > r || Math.abs(a.z - cz) > r;

/* ── Birds ────────────────────────────────────────────────────── */
function birdFly(b, tx, ty, tz) {
  b.st = 'fly'; b.fx = b.x; b.fy = b.y; b.fz = b.z; b.tx = tx; b.ty = ty; b.tz = tz;
  const d = Math.hypot(tx - b.x, tz - b.z, ty - b.y);
  b.fd = Math.max(0.35, d / 3.4); b.ft = 0;
  b.h = Math.atan2(-(tz - b.z), tx - b.x);
}
function groundSpot(b, out) {
  for (let k = 0; k < 6; k++) {
    const ang = Math.random() * Math.PI * 2, d = 0.9 + Math.random() * 2.4;
    const x = b.a.x + Math.cos(ang) * d, z = b.a.z + Math.sin(ang) * d;
    if (canLand(x, z)) { out.x = x; out.z = z; return true; }
  }
  return false;
}
const _spot = { x: 0, z: 0 };
function stepBird(b, dt, walkers) {
  b.timer -= dt;
  if (b.st === 'fly') {
    b.ft += dt;
    const k = Math.min(1, b.ft / b.fd), arc = Math.sin(k * Math.PI) * Math.min(1.2, b.fd * 0.8);
    b.x = b.fx + (b.tx - b.fx) * k; b.z = b.fz + (b.tz - b.fz) * k;
    b.y = b.fy + (b.ty - b.fy) * k + arc;
    b.flap = Math.sin(b.ft * 34) * 0.9 + 0.2;
    if (k >= 1) { b.st = b.ty > 0.3 ? 'perch' : 'ground'; b.timer = b.st === 'perch' ? 3 + Math.random() * 6 : 0.4 + Math.random(); b.y = b.ty; }
    return;
  }
  b.flap *= 0.8;
  if (b.st === 'ground') {
    // Someone walks up: fly into the tree
    for (const p of walkers) {
      if (p && Math.abs(p.x - b.x) < SCARE && Math.abs(p.z - b.z) < SCARE && Math.hypot(p.x - b.x, p.z - b.z) < SCARE) {
        birdFly(b, b.a.x + (Math.random() - 0.5) * 0.6, b.a.h, b.a.z + (Math.random() - 0.5) * 0.6);
        return;
      }
    }
    if (b.hop > 0) { // a little hop in progress
      b.hop -= dt;
      const k = 1 - Math.max(0, b.hop) / 0.22;
      b.x = b.fx + (b.tx - b.fx) * k; b.z = b.fz + (b.tz - b.fz) * k;
      b.y = Math.sin(k * Math.PI) * 0.12;
      return;
    }
    b.y = 0; b.peck = Math.max(0, b.peck - dt);
    if (b.timer > 0) return;
    const r = Math.random();
    if (r < 0.12) { birdFly(b, b.a.x + (Math.random() - 0.5) * 0.6, b.a.h, b.a.z + (Math.random() - 0.5) * 0.6); return; }
    if (r < 0.45) { b.peck = 0.5; b.timer = 0.6 + Math.random() * 0.8; return; }
    // hop a short way, turning to face it
    const ang = b.h + (Math.random() - 0.5) * 2.2, d = 0.18 + Math.random() * 0.25;
    const x = b.x + Math.cos(ang) * d, z = b.z - Math.sin(ang) * d;
    if (Math.hypot(x - b.a.x, z - b.a.z) < 3.6 && canLand(x, z)) { b.fx = b.x; b.fz = b.z; b.tx = x; b.tz = z; b.hop = 0.22; b.h = ang; }
    else b.h += Math.PI * (0.5 + Math.random());
    b.timer = 0.25 + Math.random() * 0.7;
    return;
  }
  // perched in the crown: look round, then come down
  if (b.timer <= 0) {
    if (Math.random() < 0.35) { b.h += (Math.random() - 0.5) * 2; b.timer = 1 + Math.random() * 2; return; }
    if (groundSpot(b, _spot)) birdFly(b, _spot.x, 0, _spot.z); else b.timer = 2;
  }
}
function placeBird(b) {
  if (groundSpot(b, _spot) && Math.random() < 0.7) { b.x = _spot.x; b.z = _spot.z; b.y = 0; b.st = 'ground'; }
  else { b.x = b.a.x; b.z = b.a.z; b.y = b.a.h; b.st = 'perch'; }
  b.timer = Math.random() * 2; b.hop = 0; b.h = Math.random() * 6.28; b.peck = 0;
}

/* ── Per frame ────────────────────────────────────────────────── */
/**
 * @param {number} dt real seconds
 * @param {number} t seconds (animation clock)
 * @param {{x:number,z:number}} center camera target
 * @param {{x:number,z:number}[]} walkers people near (they scare birds)
 * @param {{night:number, rain:boolean}} mood
 * @param {THREE.Quaternion} facing the camera's
 */
export function updateWildlife(dt, t, center, walkers, mood, facing) {
  if (!root || !meshes) return;
  const cx = center.x, cz = center.z;
  if ((pickT -= dt) <= 0) { pickT = 1.5; refreshNear(cx, cz); }
  const night = mood.night || 0;

  // Birds: by day only
  let nb = 0;
  const { birdBody, birdWing, flyWing } = meshes;
  if (night < 0.6 && near.trees.length) {
    for (const b of birds) {
      if (far(b.a, cx, cz)) { b.a = pickOf(near.trees); if (!b.a) continue; placeBird(b); }
      stepBird(b, dt, walkers);
      _o.position.set(b.x, b.y, b.z);
      _o.rotation.set(0, b.h, b.st === 'ground' && b.peck > 0 ? -0.5 * Math.sin((b.peck / 0.5) * Math.PI) : 0);
      _o.scale.setScalar(1);
      _o.updateMatrix();
      birdBody.setMatrixAt(nb, _o.matrix);
      const fl = b.st === 'fly' ? b.flap : 0.1 + Math.max(0, b.flap);
      _l.makeRotationX(-fl).setPosition(0.0, 0.14, 0.07); _m.multiplyMatrices(_o.matrix, _l); birdWing.setMatrixAt(nb * 2, _m);
      _l.makeRotationX(Math.PI + fl).setPosition(0.0, 0.14, -0.07); _m.multiplyMatrices(_o.matrix, _l); birdWing.setMatrixAt(nb * 2 + 1, _m);
      nb++;
    }
  }
  birdBody.count = nb; birdWing.count = nb * 2;
  if (nb) { birdBody.instanceMatrix.needsUpdate = true; birdWing.instanceMatrix.needsUpdate = true; }

  // Butterflies: by day, not in the rain
  let nf = 0;
  if (night < 0.45 && !mood.rain && near.flowers.length) {
    for (let i = 0; i < flies.length; i++) {
      const f = flies[i];
      if (far(f.a, cx, cz, NEAR_OF.flowers + 8)) { f.a = pickOf(near.flowers); if (!f.a) continue; }
      const s = t + f.ph * 10;
      const x = f.a.x + Math.cos(s * f.w1 + f.ph) * f.r + Math.sin(s * 1.7) * 0.25;
      const z = f.a.z + Math.sin(s * f.w1 * 0.8 + f.ph) * f.r + Math.cos(s * 1.3) * 0.25;
      const y = 0.55 + Math.sin(s * f.w2 + f.ph) * 0.3 + Math.sin(s * 5.3) * 0.06;
      const dx = x - f.px, dz = z - f.pz;
      if (dx * dx + dz * dz > 1e-6) f.h = Math.atan2(-dz, dx);
      f.px = x; f.pz = z;
      _o.position.set(x, y, z); _o.rotation.set(0, f.h, 0.25); _o.scale.setScalar(1); _o.updateMatrix();
      const flap = 0.15 + Math.abs(Math.sin(s * 15 + f.ph)) * 1.15;
      _l.makeRotationX(-flap); _m.multiplyMatrices(_o.matrix, _l); flyWing.setMatrixAt(nf * 2, _m);
      _l.makeRotationX(Math.PI + flap); _m.multiplyMatrices(_o.matrix, _l); flyWing.setMatrixAt(nf * 2 + 1, _m);
      if (i !== nf) { // keep each one's colour with it when some are skipped
        flyWing.setColorAt(nf * 2, _c.setHex(f.col)); flyWing.setColorAt(nf * 2 + 1, _c);
        flyWing.instanceColor.needsUpdate = true;
      }
      nf++;
    }
  }
  flyWing.count = nf * 2;
  if (nf) flyWing.instanceMatrix.needsUpdate = true;

  updateFx(dt);
}

/* ── Tiny effects ─────────────────────────────────────────────── */
const FLASH_GEO = new THREE.BoxGeometry(0.22, 0.22, 0.22);
const flashes = Array.from({ length: 3 }, () => {
  const mesh = new THREE.Mesh(FLASH_GEO, new THREE.MeshBasicMaterial({ color: 0xfff8e7, transparent: true, opacity: 0, depthWrite: false }));
  mesh.visible = false;
  return { mesh, t: -1 };
});
const FLASH_SEC = 0.22;

/** A camera flash at (x, y, z): a pale box that pops and fades in a fifth of a second. */
export function cameraFlash(x, y, z) {
  if (!root) return;
  const f = flashes.find(q => q.t < 0) || flashes[0];
  f.t = 0;
  f.mesh.position.set(x, y, z);
  f.mesh.visible = true;
  if (f.mesh.parent !== root) root.add(f.mesh);
}

const flying = []; // { g, t, dur, fx, fy, fz, tx, ty, tz, arc }
/**
 * A held item (Registry item id) flying from one spot to another in an arc, then gone.
 */
export function flyItem(itemId, from, to, dur = 0.55, arc = 1.2) {
  if (!root) return;
  const def = Registry.items.get(itemId);
  if (!def) return;
  const g = grp(from.x, from.y, from.z, 0, 1.3, null);
  def.model(g);
  root.add(g);
  flying.push({ g, t: 0, dur, fx: from.x, fy: from.y, fz: from.z, tx: to.x, ty: to.y, tz: to.z, arc });
}

function updateFx(dt) {
  for (const f of flashes) {
    if (f.t < 0) continue;
    f.t += dt;
    const k = f.t / FLASH_SEC;
    if (k >= 1) { f.t = -1; f.mesh.visible = false; continue; }
    f.mesh.scale.setScalar(0.6 + 2.2 * k);
    f.mesh.material.opacity = 0.9 * (1 - k);
  }
  for (let i = flying.length - 1; i >= 0; i--) {
    const it = flying[i];
    it.t += dt;
    const k = Math.min(1, it.t / it.dur);
    it.g.position.set(it.fx + (it.tx - it.fx) * k, it.fy + (it.ty - it.fy) * k + Math.sin(k * Math.PI) * it.arc, it.fz + (it.tz - it.fz) * k);
    it.g.rotation.z += dt * 9;
    if (k > 0.75) it.g.scale.setScalar(1.3 * (1 - (k - 0.75) / 0.25) + 0.01);
    if (k >= 1) { if (it.g.parent) it.g.parent.remove(it.g); flying.splice(i, 1); }
  }
}

/** Test/debug: how many of each creature are drawn right now. */
export function wildCounts() {
  return meshes ? { birds: meshes.birdBody.count, butterflies: meshes.flyWing.count / 2 } : { birds: 0, butterflies: 0 };
}
