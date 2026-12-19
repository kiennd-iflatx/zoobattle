/**
 * The tap on a yard trophy: the finger's ray against the trophy's own box (tall or short, a tap on any part of it counts; the ground
 * point of a tap lies far behind a tall one). Pure, no three.js: a ray {x,y,z} origin + direction, a box { min: [x,y,z], max: [x,y,z] }.
 */
const HALF = 0.46; // a cup's half width and depth (handles included)

/** The box of a trophy standing at world (x, z), `top` metres tall, its foot at `y0`. */
export function boxOfTrophy(p, top, y0 = 0) {
  return { min: [p.x - HALF, y0, p.z - HALF], max: [p.x + HALF, y0 + top, p.z + HALF] };
}

/** The distance along the ray to the box (slab test), or null when it misses (or lies behind). */
export function rayBoxDist(o, d, box) {
  const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z];
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(dd[i]) < 1e-9) { if (oo[i] < box.min[i] || oo[i] > box.max[i]) return null; continue; }
    let a = (box.min[i] - oo[i]) / dd[i], b = (box.max[i] - oo[i]) / dd[i];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return t0;
}

/** The id of the nearest box the ray strikes: [{ id, box }] → id | null. */
export function pickBoxes(o, d, boxes) {
  let best = null, at = Infinity;
  for (const b of boxes) { const t = rayBoxDist(o, d, b.box); if (t != null && t < at) { at = t; best = b.id; } }
  return best;
}
