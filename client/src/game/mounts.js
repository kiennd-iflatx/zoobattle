/**
 * Mounts on the client — shared by every riding game (the race, the arena…). Numbers: game-data
 * `race.mounts` (server: server/src/mounts.js).
 *   - the 'ride' posture: on the back, bent forward, legs down both flanks, both hands on the neck;
 *   - setMount(model, species): the species model under a person (a zoo animal kept 'called');
 *   - placeRider(model, sdt, t): pose the mount, seat the rider and put the mount under them
 *     (the game adds its own hops after it, then calls settleRider);
 *   - mountBody / mountFootprint: the body circle riders bump with, the ring circle on the ground.
 * Which model rides what is the game's business (race.js updateMounts); this module only draws it.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { Registry } from '../engine/registry.js';
import { kit, mergeParts } from '../engine/kit.js';
import { AnimalAI } from './ai.js';
import { splitHead } from './world.js';
import { shapeAnchors } from './body-shapes.js';
import { getWorld } from './state.js';
import { mountDef } from '@shared/race-mount';
import { lanternModel, fallenMounts } from './player-light.js';
import { measureSeat, legSplay, seatShift } from './spirit-seat.js';

const R = gameData.race;
/** Every mount with its species name, in game-data order. */
export const MOUNTS = Object.entries(R.mounts).map(([id, m]) => ({ id, ...m, name: gameData.species[id] ? gameData.species[id].name : id }));
export const WALKER_R = 0.36; // a player's radius on foot (world.spawnPlayer)
// personModel: the torso's lowest point (the seat) and the hip pivot of the legs, above the feet; the arm:
// shoulder pivot → fingertips; the front top of the head. All from the rider's body shape (body-shapes.js
// anchors), so a short-legged or tall rider still sits on the back
const RIDER_BODY = new WeakMap();
const riderBody = m => {
  const A = (m && m.anchors) || shapeAnchors('normal');
  let P = RIDER_BODY.get(A);
  if (!P) RIDER_BODY.set(A, P = riderBodyOf(A));
  return P;
};
const riderBodyOf = A => {
  return { SEAT_Y: A.seatY, HIP_Y: A.hipY, HIP_Z: A.legZ, LEG_HALF_W: A.legHalfW, LEG_LEN: A.legLen,
    SHOULDER_Y: A.shoulderY, SHOULDER_Z: A.armZ, HAND_REACH: A.reach, HAND_HALF: A.armHalf, HEAD_FRONT: A.headFront };
};
const RIDE_LEAN = 0.45; // a rider bends forward over the neck; a little more at full stride
// Mounts whose neck and head stay low (no higher than LOW_HEAD above the back: lion, bears, panda,
// hippo): the rider bends further, as far as it takes the hands to the neck, at most LEAN_MAX,
// and never so far that their head comes over the mount's head
const LOW_HEAD = 0.3, LEAN_MAX = 1.1;
const SEAT_BACK = 0.28;  // on a short mount the seat is this share of the body's length behind the middle of the back
// ...the full shift up to SHORT_BODY metres of body, none from LONG_BODY (hippo, polar bear: room enough)
const SHORT_BODY = 1.5, LONG_BODY = 2.2;
// rideStyle 'upright' (a Linh Thú: sat up proud, not a racer's crouch): the body only this far
// forward, the legs swung UPRIGHT_FWD forward of straight down and spread at least UPRIGHT_SPLAY,
// so the rider reads as sitting astride even on a slim back (a bird) where hanging legs looked stood
const UPRIGHT_LEAN = 0.1, UPRIGHT_FWD = 0.8, UPRIGHT_SPLAY = 0.32;
// On a Linh Thú (measured seat, spirit-seat.js): legs just ahead of straight down, spread to rest on its flanks; a
// flier, swimmer, dragon or serpent tips the rider forward into the wind a little more at speed
const SPIRIT_FWD = 0.28, WIND_LEAN = 0.12;
const HEAD_UP = 0.61; // ~35°: how far a bent rider's head may tip up from the line of the body

/* ── Riding pose: on the back, bent forward, legs down both flanks, both hands on the neck ── */
Registry.definePosture('ride', {
  blend: 10, arms: [1.2, 1.2],
  // On the back, plus the mount's own rise and fall (updateMounts) so the rider moves with it
  yOffset: (a, k) => ((a.rideLift || 0) + (a.rideBob || 0)) * k,
  apply(a, k) {
    // Legs still (no walk swing): a little forward, spread just wide enough to clear the flanks;
    // on a back too broad for that (elephant) they stretch out in front instead
    // The lean turns the whole model, so the legs and arms take it back to keep their own angles
    // (a leg spread out flat is hardly turned by the lean, so it takes back only that much: the
    // lean turns its forward/down part, cos(splay) of it)
    const splay = a.rideSplay || 0.5, lean = a.rideLean || 0;
    const fwd = a.rideSplay > 1.2 ? (a.rideFwd || 0) + Math.atan(Math.cos(splay) * Math.tan(lean)) : (a.rideFwd || 0.3) + lean;
    a.legs[0].rotation.z = a.legs[0].rotation.z * (1 - k) + fwd * k;
    a.legs[1].rotation.z = a.legs[1].rotation.z * (1 - k) + fwd * k;
    a.legs[0].rotation.x = -splay * k; // leg 0 is on +z; a negative x turn swings its foot to +z
    a.legs[1].rotation.x = splay * k;
    a.g.rotation.z = -lean * k; // bent forward over the neck
    // ...but looking ahead: the head tips back up against the lean, at most HEAD_UP from the body
    if (a.headG) a.headG.rotation.z = Math.min(lean, HEAD_UP) * k;
    // Both arms reach for the mount's neck (rideArm, updateMounts), hands drawn in towards the middle
    if (a.rideArm && !a.map) {
      for (const arm of a.arms) arm.rotation.z = arm.rotation.z * (1 - k) + a.rideArm * k;
      const inward = a.rideArmIn || 0;
      a.arms[0].rotation.x = inward * k; // arm 0 is on +z: a positive x turn brings the hand in
      a.arms[1].rotation.x = -inward * k;
    }
  },
});


/* ── Mounts ───────────────────────────────────────────────────── */
const rideSizes = new Map(); // 'species|k' → { back, half, midX, len, neckX, neckY, boxes }
const SINK = 0.06; // how far the seat sinks into the back

/**
 * The mount at its zoo size: the top of its back and its half width there (the body only, not
 * head, neck, tail, trunk or legs), where its head joins on, and the side-on boxes of the neck
 * and head that the hands may rest on ([x1, y1, x2, y2, half width]).
 */
/** The size a species has in its pen (the map editor places young ones smaller: cub, baby). */
const penScale = def => (def.editor && def.editor.scale) || 1;
/** A Linh Thú ridden is drawn at its rank's ride size (def.sizeK, game-data spirits.size: the rarer the bigger); a zoo mount at its pen size. */
const rideScale = species => {
  const def = Registry.animals.get(species);
  return def && def.sizeK ? def.sizeK('ride') || 1 : 1;
};
const RUN_SWING = 0.75; // leg swing of a running mount, each way (rad): AnimalAI 'run'

const SEAT_REACH = 0.7; // ... and this far along it each way at most: a six metre dragon is not measured over its whole middle (m)
const SEAT_STRIP = 0.2; // a Linh Thú's back is measured over its spine only, this far to each side (m)
const SEAT_SPAN = 0.25; // half the length of the body's middle measured for the back, as a share of the body

/**
 * The highest point of these meshes inside x = mid ± span (world units of the model). With `strip` (a half
 * width) only the part of each triangle over the spine counts, |z| <= strip: a wing or a fin that rises at the
 * side is not the back (a Linh Thú's wings stand over a low serpent body and put the rider in the air).
 */
function seatTop(meshes, mid, span, strip = Infinity) {
  const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let top = 0;
  for (const o of meshes) {
    const pos = o.geometry.attributes.position, idx = o.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) P[k].fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld);
      const [a, b, c] = P;
      if (Math.max(a.x, b.x, c.x) < mid - span || Math.min(a.x, b.x, c.x) > mid + span) continue;
      if (strip === Infinity) { top = Math.max(top, a.y, b.y, c.y); continue; }
      // vertices over the spine, and where each edge crosses the strip's edge
      for (let k = 0; k < 3; k++) {
        const u = P[k], v = P[(k + 1) % 3];
        if (Math.abs(u.z) <= strip) top = Math.max(top, u.y);
        for (const edge of [strip, -strip]) {
          if ((u.z - edge) * (v.z - edge) < 0) top = Math.max(top, u.y + (v.y - u.y) * (edge - u.z) / (v.z - u.z));
        }
      }
    }
  }
  return top;
}

/**
 * The body meshes without what stands on it: a horn, an antler or a crest is a small mesh of its own whose foot
 * is high up the body (a dragon's horns sat 0.6 m over its back and put the rider in the air). A mesh counts as
 * such when its foot is over half the height of the highest and its floor area is under half the biggest's.
 */
function withoutCrest(meshes) {
  if (meshes.length < 3) return meshes;
  const box = new THREE.Box3();
  const rows = meshes.map(o => { box.setFromObject(o); return { o, lo: box.min.y, hi: box.max.y, area: (box.max.x - box.min.x) * (box.max.z - box.min.z) }; });
  const top = Math.max(...rows.map(r => r.hi)), area = Math.max(...rows.map(r => r.area));
  const kept = rows.filter(r => !(r.lo > top * 0.5 && r.area < area / 2)).map(r => r.o);
  return kept.length ? kept : meshes;
}

const isIn = (o, root) => { for (let p = o; p; p = p.parent) if (p === root) return true; return false; };

function rideSize(species, k = 1) {
  const key = k === 1 ? species : `${species}|${k}`;
  let r = rideSizes.get(key);
  if (r) return r;
  const def = Registry.animals.get(species);
  const m = def.model(penScale(def) * rideScale(species) * k);
  m.g.updateMatrixWorld(true);
  // wings and an aura stand above the back (Linh Thú): never where the rider sits
  const skip = new Set([m.head, m.tail, m.trunk, m.aura, ...(m.legs || []), ...(m.wings || []), ...(m.sideParts || []), ...(m.swings || [])].filter(Boolean));
  const all = new THREE.Box3().setFromObject(m.g), part = new THREE.Box3();
  let back = 0, half = 0, x1 = Infinity, x2 = -Infinity, bx1 = Infinity, bx2 = -Infinity;
  const body = [];
  m.g.traverse(o => {
    if (!o.isMesh) return;
    for (let p = o; p && p !== m.g; p = p.parent) if (skip.has(p)) return;
    part.setFromObject(o);
    body.push(o);
    if (part.max.y > back) back = part.max.y;
    bx1 = Math.min(bx1, part.min.x); bx2 = Math.max(bx2, part.max.x);
  });
  // The back is the top of the body's middle, where the rider sits: a merged model (a Linh Thú is
  // one mesh) carries its raised tail or crest in the same mesh, so its box top is not the back
  const spirit = !!gameData.spirits.species[species];
  const mid = spirit
    ? seatTop(withoutCrest(body), (bx1 + bx2) / 2, Math.min((bx2 - bx1) * SEAT_SPAN, SEAT_REACH), SEAT_STRIP)
    : seatTop(body, (bx1 + bx2) / 2, (bx2 - bx1) * SEAT_SPAN);
  if (mid > 0) back = mid;
  // Widest the body gets in the top third of the back: that is what the legs go round
  m.g.traverse(o => {
    if (!o.isMesh) return;
    for (let p = o; p && p !== m.g; p = p.parent) if (skip.has(p)) return;
    part.setFromObject(o);
    if (part.max.y > back * 0.66) half = Math.max(half, part.max.z, -part.min.z);
    if (part.max.y > back * 0.66) { x1 = Math.min(x1, part.min.x); x2 = Math.max(x2, part.max.x); }
  });
  if (!(x2 > x1)) { x1 = all.min.x; x2 = all.max.x; }
  const neck = m.head ? m.head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(all.max.x * 0.8, back, 0);
  // The neck and head (the head group: neck, mane, head), without thin bits (horns, ears)
  const boxes = [];
  if (m.head) m.head.traverse(o => {
    if (!o.isMesh) return;
    part.setFromObject(o);
    if (part.max.x - part.min.x < 0.1 || part.max.z - part.min.z < 0.1) return;
    boxes.push([part.min.x, part.min.y, part.max.x, part.max.y, Math.max(part.max.z, -part.min.z)]);
  });
  const top = back || all.max.y;
  // Low head: the neck point is where the head group meets the top of the back, its rear side
  let low = null;
  if (boxes.length && Math.max(...boxes.map(b => b[3])) < top + LOW_HEAD) {
    const rear = boxes.reduce((a, b) => (b[0] < a[0] ? b : a));
    low = { x: rear[0], y: Math.min(top, rear[3]) - 0.08, half: rear[4], front: Math.max(...boxes.map(b => b[2])) };
  }
  r = { back: top, half: half || 0.25, midX: (x1 + x2) / 2, len: x2 - x1, neckX: neck.x, neckY: Math.max(neck.y, top * 0.9), boxes, low };
  // A Linh Thú: the seat is measured on its mesh right where it goes (its model's rideX), followed every frame
  // (a walker in the middle of its back, others where their model says), on the still body with its head (never the
  // wings, side fins, legs, or a tail or fin that swings out from under the seat); the legs hang round it, legs and all
  if (spirit) {
    const bare = [m.aura, ...(m.wings || []), ...(m.sideParts || [])].filter(Boolean), all = [];
    m.g.traverse(o => { if (o.isMesh && !bare.some(b => isIn(o, b))) all.push(o); });
    const still = all.filter(o => ![...(m.legs || []), ...(m.swings || [])].some(b => isIn(o, b)));
    const seat = measureSeat(m.g, still, m.rideX !== undefined ? m.rideX * m.g.scale.x : r.midX, all);
    if (seat) { r.seat = seat; r.back = seat.y; }
  }
  rideSizes.set(key, r);
  return r;
}
/** A mount model's own extra scale (setMount's `k`), 1 when none. */
/**
 * The size factor (at most `base`) that keeps a mount of `species` inside a box `len` long / wide and `height` tall
 * (its ridden size at k = 1, aura left out; proportions kept): the race fits every Linh Thú to one lane-sized frame.
 */
const fitKs = new Map();
export function rideFitK(species, base, len, height) {
  const key = `${species}|${base}|${len}|${height}`;
  let k = fitKs.get(key);
  if (k) return k;
  k = base;
  const def = Registry.animals.get(species);
  if (def) {
    const m = def.model(penScale(def) * rideScale(species));
    m.g.updateMatrixWorld(true);
    const box = new THREE.Box3(), part = new THREE.Box3();
    m.g.traverse(o => { if (!o.isMesh) return; for (let p = o; p && p !== m.g; p = p.parent) if (p === m.aura) return; box.union(part.setFromObject(o)); });
    const x = Math.max(box.max.x - box.min.x, box.max.z - box.min.z), y = box.max.y - box.min.y;
    if (x > 0 && y > 0) k = Math.min(base, len / x, height / y);
  }
  k = Math.max(0.3, Math.round(k * 100) / 100);
  fitKs.set(key, k);
  return k;
}

const kOf = a => a.rideK || 1;

/**
 * The mount under a person model; null takes it away. It is a zoo animal of that species (same
 * model and fields as World.spawnAnimal) kept in the 'called' state, so AnimalAI.pose runs and
 * looks exactly as it does in its pen when a visitor waves at it. `k` = its size × its ridden size
 * (a game that shrinks big Linh Thú to its ground: the arena's card `scale`); seat and legs are
 * measured at that size.
 */
export function setMount(model, species, k = 1) {
  if (!model || !model.g) return;
  const cur = model._mount;
  if ((cur ? cur.type : null) === species && (!cur || kOf(cur) === k)) return;
  if (cur && cur.g.parent) cur.g.parent.remove(cur.g);
  unseat(model);
  const w = getWorld();
  if (!species || !w || !Registry.animals.get(species)) return;
  splitHead(model); // the head looks ahead while the body bends (one more draw call, riders only)
  const a = animalModel(species, rideScale(species) * k);
  if (k !== 1) a.rideK = k;
  const seat = rideSize(species, k).seat;
  if (seat) {
    a.rideSeat = { x: seat.x / a.g.scale.x }; // species-spirit.js holds the stretch under the seat still
    a.lookT = Infinity; a.lookY = 0; // ...and it looks ahead, never about (a fish's head group is half its body)
  }
  w.dynamicRoot.add(a.g);
  model._mount = a;
}

/**
 * A running zoo animal of `species` (its pen size × scale), not yet in the scene: a mount, or an
 * arena wolf pup. Pose it every frame with poseAnimal.
 */
export function animalModel(species, scale = 1) {
  const def = Registry.animals.get(species);
  if (!def) return null;
  const a = Object.assign(def.model(penScale(def) * scale), {
    type: species, def, baseScale: penScale(def) * scale, sp: { y: 0 }, speed: def.speed, heading: 0, turn: def.turn || 1.8, vel: 0,
    stride: Math.random() * 6, amp: 0, lie: 0, sleep: 0, state: 'called', timer: 0, lookT: 0, lookY: 0, ph: Math.random() * 6,
  });
  mergeRigid(a, `${species}|${penScale(def) * scale}`);
  lanternModel(a.g); // lit at night as its rider is
  // Running gait: the legs swing RUN_SWING each way, and a leg in a stance pushes the body 2·L·sin(swing)
  // along, so a whole cycle (each leg one stance) covers 4·L·sin(swing). Stepping at that rate
  // the feet do not slide, whatever the speed: long legs (giraffe) lope, short ones (bear) patter
  a.gaitAmp = RUN_SWING;
  if (a.legH > 0) a.gait = 4 * a.legH * (a.s || 1) * Math.sin(RUN_SWING);
  return a;
}

/**
 * Fold the boxes of each rigid part of a mount (body, head, each leg, tail…) into one mesh per part:
 * a zoo animal is a dozen or more boxes, each one draw call and one shadow call, and a match puts
 * up to a whole lobby of them on screen at once (measured: 8 mounts ≈ 115 + 115 shadow calls, the
 * main cost of the arena on old iPads and phones). Only boxes in the shared colour materials go in;
 * a mesh the model keeps a handle on (its fields: something it moves or recolours itself, such as a
 * glowing part in its own material) stays as it is. The geometry is shared by every mount of a kind.
 */
function mergeRigid(a, key) {
  const keep = new Set();
  const hold = v => { if (v && v.isMesh) keep.add(v); };
  for (const v of Object.values(a)) {
    if (!v || typeof v !== 'object' || v.isObject3D) { hold(v); continue; }
    if (Array.isArray(v)) v.forEach(hold);
    else if (Object.getPrototypeOf(v) === Object.prototype) Object.values(v).forEach(hold);
  }
  const shared = m => !Array.isArray(m.material) && !!m.material.color && kit.mat(m.material.color.getHex()) === m.material;
  const only = m => !keep.has(m) && shared(m);
  const parents = [];
  a.g.traverse(o => { if (!o.isMesh) parents.push(o); });
  // The cache key says what goes in (shape, colour, place of every box): a model that came out
  // different (a random part) never gets the geometry of another
  parents.forEach((p, i) => {
    let sig = '';
    for (const m of p.children) {
      if (!m.isMesh || m.isInstancedMesh || !only(m) || m.material.transparent || m.material.map) continue;
      const { position: q, rotation: r, scale: s } = m;
      sig += `${m.geometry.id}.${m.material.id}.${[q.x, q.y, q.z, r.x, r.y, r.z, s.x, s.y, s.z].map(v => v.toFixed(3)).join(',')};`;
    }
    if (sig) mergeParts(p, `mount|${key}|${i}|${hash(sig)}`, only);
  });
}
const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length; };

/** One frame of an animal with no rider at (x, z), facing h, moving at vel (game time sdt). */
export function poseAnimal(a, x, z, h, vel, sdt, t) {
  const wl = getWorld();
  a.sp.y = wl && wl.lifts.length ? wl.liftAt(x, z) : 0;
  a.heading = h; a.vel = vel; a.state = 'called';
  AnimalAI.pose(a, sdt, t);
  a.g.position.x = x; a.g.position.z = z;
}

/** The rider gets off: the ring goes home, the riding pose is undone (the mount itself is the caller's). */
function unseat(model) {
  if (model._mount) auraHome(model);
  model._mount = null;
  model.rideLift = 0; model.rideBob = 0; model.rideLean = 0; model.rideSplay = 0; model.rideFwd = 0; model.rideArm = 0; model.rideArmIn = 0; model.rideSeatX = 0; model.rideStyle = null;
  if (model.headG) model.headG.rotation.z = 0;
}

/**
 * Take the mount from under its rider but leave it in the world (the arena's fallen mount topples
 * there); the caller removes it later. Returns the mount, or null.
 */
export function dropMount(model) {
  const a = model && model._mount;
  if (!a) return null;
  a.lampY = model.g.position.y; // the night light over the rider stays with it until it is gone
  fallenMounts.add(a);
  unseat(model);
  return a;
}

/**
 * Arms: the hands rest on the back of the neck (or of the head, on a model without a neck), the
 * side that faces the rider, so they never reach past the head: of the points up that back edge
 * the one the fingertips just reach, hands drawn in to the sides of it. An arm turned φ about z
 * hangs along (sin φ, -cos φ); the lean takes it to φ - lean in the world. No head: point at
 * where it would join on.
 */
function reachNeck(m, size, sx, sy, k, lean) {
  const { SHOULDER_Z, HAND_REACH, HAND_HALF } = riderBody(m);
  const reach = HAND_REACH * k;
  let best = null, bestErr = Infinity;
  for (const b of size.boxes) {
    if (b[0] <= sx + 0.05) continue; // behind the shoulder: not something to reach forward for
    // Drawing the hands in to this box shortens the reach seen side on
    const inZ = Math.max(0, SHOULDER_Z * k - (b[4] + HAND_HALF * k));
    const r = Math.sqrt(Math.max(0.01, reach * reach - inZ * inZ));
    for (let y = b[1]; y <= b[3] + 1e-6; y += 0.02) {
      const err = Math.abs(Math.hypot(b[0] - sx, y - sy) - r);
      if (err < bestErr - 1e-6) { bestErr = err; best = { x: b[0], y, inZ }; }
    }
  }
  const tx = best ? best.x : size.neckX, ty = best ? best.y : size.neckY;
  m.rideArmIn = best ? Math.asin(Math.min(1, best.inZ / reach)) : 0.35;
  m.rideArm = Math.max(0.3, Math.min(1.9, Math.atan2(tx - sx, sy - ty) + lean));
}

/**
 * How far this rider bends: RIDE_LEAN, or on a low-headed mount just far enough for the shoulder to
 * come within a hand's reach of the neck (the seat stays put: the body turns round it), held back
 * if the rider's head would come over the mount's head. → { lean, reached }
 */
function leanFor(size, k, seatX, seatY, P) {
  const { SHOULDER_Y, SEAT_Y, HAND_REACH, HEAD_FRONT } = P;
  const low = size.low;
  if (!low) return { lean: RIDE_LEAN, reached: false };
  const up = (SHOULDER_Y - SEAT_Y) * k, reach = HAND_REACH * k * 0.95;
  const headX = l => seatX + HEAD_FRONT[0] * k * Math.cos(l) + (HEAD_FRONT[1] - SEAT_Y) * k * Math.sin(l);
  let lean = RIDE_LEAN;
  for (let l = RIDE_LEAN; l <= LEAN_MAX + 1e-6; l += 0.02) {
    if (headX(l) > low.front - 0.2) break;
    lean = l;
    if (Math.hypot(seatX + up * Math.sin(l) - low.x, seatY + up * Math.cos(l) - low.y) <= reach) return { lean, reached: true };
  }
  return { lean, reached: false };
}

/**
 * Seat, lean, legs and arms for this rider on this mount (riders come in sizes). The model turns
 * round its feet, so to bend round the seat instead its feet (rideLift, rideSeatX: the model's
 * origin in the mount's frame) go back and up by what the lean moves the seat.
 */
function seatRider(m, a) {
  const P = riderBody(m), { SEAT_Y, HIP_Y, HIP_Z, LEG_HALF_W, LEG_LEN, SHOULDER_Y, SHOULDER_Z, HAND_REACH, HAND_HALF } = P;
  const size = rideSize(a.type, kOf(a)), k = m.g.scale.y || 1;
  // Where the seat goes: short mounts (zebra, antelope) take it back from the middle of the back,
  // or a rider bent forward would hang over the neck
  const small = Math.min(1, Math.max(0, (LONG_BODY - size.len) / (LONG_BODY - SHORT_BODY)));
  const seat = size.seat;
  const seatX = seat ? seat.x : size.midX - small * SEAT_BACK * size.len, seatY = size.back - SINK * k;
  const upright = m.rideStyle === 'upright';
  const bend = upright ? { lean: UPRIGHT_LEAN, reached: false } : leanFor(size, k, seatX, seatY, P);
  const stride = Math.min(1, (a.amp || 0) / 0.45);
  // a little more at full stride; on a flier, swimmer, dragon or serpent into the wind with its speed
  const wind = seat && a.def.hover ? WIND_LEAN * Math.min(1, (a.vel || 0) / Math.max(0.1, a.speed || 1)) : 0;
  const lean = bend.lean + (upright ? 0.03 : 0.06) * stride + wind;
  m.rideLean = lean;
  m.rideSeatX = seatX - SEAT_Y * k * Math.sin(lean);
  m.rideLift = seatY - SEAT_Y * k * Math.cos(lean);
  // Legs from the hip, now (HIP_Y - SEAT_Y)·cos(lean) above the seat; a leg must reach past the flank
  const hipUp = (HIP_Y - SEAT_Y) * k * Math.cos(lean) - SINK * k;
  const drop = hipUp + 2 * SINK * k + 0.12;
  const out = size.half + LEG_HALF_W * k - HIP_Z * k;
  const splay = Math.atan2(out, drop), broad = splay > 0.8;
  // Too broad to reach the flanks (hippo): legs spread wide, nearly flat out to both sides, the
  // feet past the edge of the back (at least high enough that the whole leg stays above it)
  const flat = Math.acos(Math.min(1, Math.max(0, hipUp - LEG_HALF_W * k) / (LEG_LEN * k)));
  if (seat && upright) {
    // Linh Thú: thighs and calves rest on the flanks measured under the seat (spirit-seat.js), so they lie over the
    // body from any camera instead of standing out from it
    m.rideFwd = SPIRIT_FWD;
    m.rideSplay = legSplay(seat.rows, seatY + (HIP_Y - SEAT_Y) * k * Math.cos(lean), HIP_Z * k, LEG_LEN * k * Math.cos(SPIRIT_FWD), LEG_HALF_W * k);
  } else {
    m.rideSplay = broad ? Math.max(flat, 1.5) : Math.max(upright ? UPRIGHT_SPLAY : 0.2, splay);
    m.rideFwd = broad ? 0.1 : upright ? UPRIGHT_FWD : 0.3;
  }
  // Arms from the shoulder: straight to the neck when the lean brought it in reach, else the
  // nearest point up the back of the neck or head
  const up = (SHOULDER_Y - SEAT_Y) * k;
  const sx = seatX + up * Math.sin(lean), sy = seatY + up * Math.cos(lean);
  if (bend.reached) {
    const inZ = Math.max(0, SHOULDER_Z * k - (size.low.half + HAND_HALF * k));
    m.rideArmIn = Math.asin(Math.min(1, inZ / (HAND_REACH * k)));
    m.rideArm = Math.max(0.3, Math.min(1.9, Math.atan2(size.low.x - sx, sy - size.low.y) + lean));
  } else reachNeck(m, size, sx, sy, k, lean);
}

/*
 * The golden friendship ring (outfits.js applyAura) is a child of the person model, so on a mount
 * it would ride up with the seat and tilt with the lean. While riding it sits on the ground under
 * the mount instead, round the middle of its body and wide enough to show past its flanks.
 */
const AURA_LIFT = 0.18;  // above the paving stones, as in applyAura
const AURA_R = 0.8;      // outer radius of the ring applyAura makes
function auraUnder(m, a) {
  const aura = m._aura;
  if (!aura) return;
  if (aura.parent !== a.g) a.g.add(aura);
  const size = rideSize(a.type, kOf(a)), k = a.g.scale.y || 1;
  aura.scale.setScalar(footprintR(size) / AURA_R / k);
  // a.g bobs with the stride: take that back so the ring stays on the ground
  aura.position.set(size.midX / k, (a.sp.y + AURA_LIFT - a.g.position.y) / k, 0);
}
function auraHome(model) {
  const aura = model._aura;
  if (!aura || aura.parent === model.g) return;
  model.g.add(aura);
  aura.scale.setScalar(1);
  aura.position.set(0, AURA_LIFT / (model.g.scale.y || 1), 0);
}

/**
 * What a rider bumps other riders with (bumpRacers): a circle of the mount's bodyR
 * round the middle of the mount's body, which is not where the rider sits (short mounts seat them
 * back from the middle). null when the model is not on a mount.
 */
export function mountBody(model) {
  const a = model && model._mount;
  if (!a) return null;
  const size = rideSize(a.type, kOf(a)), def = mountDef(gameData, a.type);
  // models face +x, so turned by heading the mount's forward is (cos h, -sin h)
  const h = a.heading || 0, p = a.g.position;
  return { x: p.x + Math.cos(h) * size.midX, z: p.z - Math.sin(h) * size.midX, r: def && def.bodyR ? def.bodyR : size.half };
}

/**
 * Where rings under a rider go (the friendship ring here, the nearby-player ring in ui/player-icons.js):
 * on the ground round the middle of the mount's body, a circle of radius r wide enough to show past
 * its flanks. Both rings use this, so they stay one inside the other. null when the model is not on a mount.
 */
export function mountFootprint(model) {
  const a = model && model._mount;
  if (!a) return null;
  const size = rideSize(a.type, kOf(a)), h = a.heading || 0, p = a.g.position;
  return { x: p.x + Math.cos(h) * size.midX, y: a.sp.y, z: p.z - Math.sin(h) * size.midX, r: footprintR(size) };
}
const footprintR = size => Math.max(0.8, size.half + 0.35, size.len * 0.3);

/**
 * Which game rides which player: each riding game claims its riders (fn(agentId) → bool), so another
 * one never takes their mount away (the race and the arena can run at the same time).
 */
const claims = new Map();
export function claimRiders(game, fn) { claims.set(game, fn); }
export function riddenElsewhere(agentId, game) {
  for (const [g, fn] of claims) if (g !== game && fn(agentId)) return true;
  return false;
}

/** Nhỏ gọn (race.traits noPush): this mount is not pushed aside by other riders. */
export const noPush = mountId => ((mountDef(gameData, mountId) || {}).traits || []).some(t => R.traits[t] && R.traits[t].noPush);

/**
 * One frame of a rider on their mount: the mount poses as a called animal (game time sdt), the rider
 * is seated, the mount placed so its seat is under them. A game may lift the mount after this
 * (a hop) and then calls settleRider. Returns the mount, or null when the model rides nothing.
 */
export function placeRider(m, sdt, t) {
  const a = m && m._mount;
  if (!a) return null;
  m.posture = 'ride'; // a remote rider looks seated even before their own input says so
  const wl = getWorld();
  a.sp.y = (m.groundY !== undefined ? m.groundY : (m.sp ? m.sp.y : 0)) + (wl && wl.lifts.length ? wl.liftAt(m.g.position.x, m.g.position.z) : 0);
  a.heading = m.heading !== undefined ? m.heading : m.g.rotation.y;
  a.vel = m.vel || 0;
  a.state = 'called';
  AnimalAI.pose(a, sdt, t);
  seatRider(m, a);
  // The rider is where the player is; the mount sits so that its seat is under them
  // (models face +x, so turned by heading the mount's forward is (cos h, -sin h))
  const p = m.g.position;
  a.g.position.x = p.x - Math.cos(a.heading) * m.rideSeatX;
  a.g.position.z = p.z + Math.sin(a.heading) * m.rideSeatX;
  return a;
}
/** After placeRider (and any hop): the back rises and falls with the mount, the ring stays on the ground. */
export function settleRider(m) {
  const a = m._mount;
  if (!a) return;
  const seat = rideSize(a.type, kOf(a)).seat;
  // ...and with the part under the seat (a Linh Thú's body bobs and waves inside its group)
  m.rideBob = a.g.position.y - a.sp.y + (seat ? seatShift(a, seat) : 0);
  auraUnder(m, a);
}
/** Dev: the measured sizes (__zoo.race.sizes). */
export const rideSizesNow = () => Object.fromEntries([...rideSizes]);
