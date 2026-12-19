/**
 * Comedy poses layered on the zoo's own rigs (people: world.js personModel; animals: species models),
 * like the arena's MOVES: the gag never owns a model, it bends it for this frame only.
 *
 * Every value a gag writes goes through a one-frame LAYER: the first write of a frame remembers the
 * value as it was (`before`); at the end of the frame the written value is noted (`after`). Next frame,
 * a value nobody else touched (still `after`) is put back to `before`, while one the game wrote again
 * (the AI pose, remote smoothing, the local player's own movement) is kept as the new base. So a gag
 * adds a spin, a knock-back or a squash without ever drifting the real position, and when it stops
 * the model is exactly as the game leaves it. Call beginLayer() before the gags pose, endLayer() after.
 *
 * Person pose P (radians / metres, all optional): arms [l, r] forward swing (> 0 up in front),
 * out [l, r] arms raised to the side, legs [l, r] forward swing, legOut [l, r], lean (> 0 forward, about
 * the feet), roll (side tilt), spin (turn on the spot), lift (m up), dx / dz (world m), sq (squash > 0
 * flatter, < 0 taller), head { nod (> 0 up), tilt, yaw } (needs model.headG, see needHead).
 * Animal pose P: tip (> 0 rears up on the hind feet, < 0 rump up; with upright: true it stands on them
 * like a person, hips at their height), roll, spin, lift, dx, dz, sq,
 * legs [fl, fr, hl, hr] (> 0 forward), head (> 0 up), yaw, headX (m), trunk (> 0 curls up), tail (side
 * swing), tailUp, wings [l, r] (> 0 out / up).
 */
import { splitHead } from '../world.js';

const entries = new Map(); // key → { o (vector/euler), a (axis), before, after }
let open = false;

const keyOf = (o, a) => {
  let id = o.__comedyId;
  if (!id) Object.defineProperty(o, '__comedyId', { value: id = ++keyOf.n, enumerable: false });
  return id + a;
};
keyOf.n = 0;

/** Start of the gags' frame: put back every value the gags wrote last frame that nobody else changed. */
export function beginLayer() {
  for (const e of entries.values()) if (e.o[e.a] === e.after) e.o[e.a] = e.before;
  entries.clear();
  open = true;
}
/** End of the gags' frame: note what was written. */
export function endLayer() {
  for (const e of entries.values()) e.after = e.o[e.a];
  open = false;
}
/** Is anything layered (then the frame must run once more to put it back)? */
export const layered = () => entries.size > 0;

function touch(o, a) {
  const k = keyOf(o, a);
  let e = entries.get(k);
  if (!e) entries.set(k, e = { o, a, before: o[a], after: NaN });
  return e;
}
/** Write `v` into o[a] for this frame. */
export function put(o, a, v) { if (!o || !open) return; touch(o, a); o[a] = v; }
/** Add `dv` to o[a] for this frame. */
export function bump(o, a, dv) { if (!o || !open || !dv) return; touch(o, a); o[a] += dv; }
/** Blend o[a] towards `v` by weight w for this frame. */
export function blend(o, a, v, w = 1) { if (!o || !open || v === undefined) return; touch(o, a); o[a] += (v - o[a]) * w; }

/** Give a person a head that turns on its own, once (world.js splitHead). */
export function needHead(m) {
  if (!m || m.headG || !m.look || !m.body) return m && m.headG;
  try { return splitHead(m); } catch (_) { return null; }
}

const sideOut = (i, v) => (i === 0 ? -v : v); // arm / leg 0 is on +z: raising it outward turns it negative about x

/** Bend a person by pose P at weight w (0..1). */
export function posePerson(m, P, w = 1) {
  if (!m || !m.g || !P || w <= 0) return;
  const g = m.g;
  if (m.arms) for (let i = 0; i < 2; i++) {
    const arm = m.arms[i];
    if (!arm) continue;
    if (P.arms) blend(arm.rotation, 'z', P.arms[i], w);
    if (P.out) blend(arm.rotation, 'x', sideOut(i, P.out[i]), w);
  }
  if (m.legs) for (let i = 0; i < 2; i++) {
    const leg = m.legs[i];
    if (!leg) continue;
    if (P.legs) blend(leg.rotation, 'z', P.legs[i], w);
    if (P.legOut) blend(leg.rotation, 'x', sideOut(i, P.legOut[i]), w);
  }
  if (P.lean) bump(g.rotation, 'z', -P.lean * w);
  if (P.roll) bump(g.rotation, 'x', P.roll * w);
  if (P.spin) bump(g.rotation, 'y', P.spin * w);
  if (P.lift) bump(g.position, 'y', P.lift * w);
  if (P.dx) bump(g.position, 'x', P.dx * w);
  if (P.dz) bump(g.position, 'z', P.dz * w);
  if (P.sq) squashObj(g, P.sq * w);
  if (P.head && m.headG) {
    const h = m.headG.rotation;
    if (P.head.nod !== undefined) blend(h, 'z', P.head.nod, w);
    if (P.head.tilt !== undefined) blend(h, 'x', P.head.tilt, w);
    if (P.head.yaw !== undefined) blend(h, 'y', P.head.yaw, w);
  }
}

/** Squash (> 0 flatter and wider, < 0 taller and thinner), volume kept roughly. */
export function squashObj(o, sq) {
  if (!sq) return;
  const s = o.scale, y = s.y * (1 - sq), xz = 1 + sq * 0.5;
  put(s, 'y', y); put(s, 'x', s.x * xz); put(s, 'z', s.z * xz);
}

/** Bend an animal by pose P at weight w. */
export function poseBeast(a, P, w = 1) {
  if (!a || !a.g || !P || w <= 0) return;
  const g = a.g, L = a.legs || [], sc = g.scale.x || 1;
  if (P.legs) for (let i = 0; i < L.length && i < 4; i++) if (P.legs[i]) bump(L[i].rotation, 'z', P.legs[i] * w);
  if (P.tip) {
    const th = P.tip * w;
    put(g.rotation, 'z', th);
    // tip about the hind feet (rear) or the front ones: lift the body so those feet stay on the ground
    const leg = L.length >= 4 ? (th >= 0 ? L[2] : L[0]) : null;
    const feet = leg ? leg.position.x * sc : (th >= 0 ? -0.3 : 0.3) * sc;
    bump(g.position, 'y', -feet * Math.sin(th));
    if (P.upright && leg) {
      // standing on the hind legs like a person: the hips keep their height, the hind legs stay straight down
      const hy = leg.position.y * sc;
      bump(g.position, 'y', hy * (1 - Math.cos(th)));
      for (const i of [2, 3]) if (L[i]) bump(L[i].rotation, 'z', th);
    }
  }
  if (P.roll) put(g.rotation, 'x', P.roll * w);
  if (P.spin) bump(g.rotation, 'y', P.spin * w);
  if (P.lift) bump(g.position, 'y', P.lift * w);
  if (P.dx) bump(g.position, 'x', P.dx * w);
  if (P.dz) bump(g.position, 'z', P.dz * w);
  if (P.sq) squashObj(g, P.sq * w);
  if (a.head) {
    if (P.head) bump(a.head.rotation, 'z', P.head * w);
    if (P.yaw) bump(a.head.rotation, 'y', P.yaw * w);
    if (P.headX) bump(a.head.position, 'x', P.headX * w / sc);
  }
  if (a.trunk && P.trunk) bump(a.trunk.rotation, 'z', P.trunk * w);
  if (a.tail) {
    if (P.tail) bump(a.tail.rotation, 'y', P.tail * w);
    if (P.tailUp) bump(a.tail.rotation, 'z', P.tailUp * w);
  }
  const wings = a.flippers || a.wings;
  // wing / flipper i hangs on side +z (i = 0) or -z: raising it outward turns it negative about x on +z
  if (wings && P.wings) wings.forEach((wg, i) => { if (P.wings[i]) bump(wg.rotation, 'x', (i ? 1 : -1) * P.wings[i] * w); });
}

/** The head's height (m over the feet, at the model's scale) and the face's distance in front. */
export function headOf(m) {
  const A = m.anchors || { headDy: 0 }, s = (m.g && m.g.scale.y) || 1;
  return { y: (1.52 + (A.headDy || 0)) * s, front: 0.27 * s, top: (1.82 + (A.headDy || 0) + (m.hairLift || 0)) * s };
}
