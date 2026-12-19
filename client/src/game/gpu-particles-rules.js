/**
 * Pure half of game/gpu-particles.js (tested): the record of one particle, the slot allocator of a pool and
 * the motion of each kind, the same formulas the vertex shader runs (GLSL in gpu-particles.js, TSL twin in
 * engine/gpu/looks.js `gpuParticle`): a change here is a change in both.
 *
 * A particle is written ONCE when its effect starts (origin, start time, velocity, life, colour, kind values);
 * where it is at any moment is a formula of the pool clock, so nothing is stepped per frame on the CPU.
 *
 * Record = 5 vec4 (REC): A = [x, y, z, t0], B = [vx, vy, vz, dur], C = [r, g, b, a], D, E per kind:
 *   ring   D = [from, to, 0, 0]                 a flat ring growing from→to (ease out), alpha a·(1 − u)
 *   puff   D = [s0, s1, spin, rx0], E = [ry0]   flies out slowing to a stop over its life, swells s0→s1, alpha a·(1 − u)^1.4
 *   spark  D = [size, spin, rx0, ry0], E = [glow, floor]  falls with gravity (≥ floor), spins, shrinks over its last 30 %
 *   chip   D = [size, spin, rx0, ry0], E = [grav, sway, ph, rz0]  a box with gravity that bounces off the floor
 *          (spirit-summon.js parts: CHIP_FLOOR, restitution CHIP_BOUNCE, ×0.6 sideways per bounce) or, without
 *          gravity, sways side to side (confetti); turns about x (spin) and y (0.7 spin), shrinks over its last
 *          30 %; the colour is unlit (MeshBasic)
 *   swirl  B = [0, rise, 0, dur], D = [size, r0, r1, turn], E = [phase, tumble]   a toon box going round the point A
 *          (angle phase + turn·age, radius r0 → r1 eased out), rising `rise` m/s; pops in over its first 15 %, shrinks
 *          over its last 30 % (a charge swirling in, an aura, embers round a body, a heal spiral)
 *   streak D = [width, length], E = [grav, floor, ease]   an unlit box stretched `length` along its flight: with ease 0
 *          it flies like a spark (gravity grav, ≥ floor, pointing along its velocity), with ease 1 it slows to a stop
 *          over its life (reaching A + B·dur/2) and shortens as it slows (speed lines, rays drawn in, a bolt, rain);
 *          pops in and shrinks like the swirl
 * u = age / dur. Outside [0, dur) a particle is drawn at zero size (nothing rasterised).
 */

export const KINDS = { ring: 0, puff: 1, spark: 2, chip: 3, swirl: 4, streak: 5 };
/** Floats per record: 5 vec4. */
export const REC = 20;
/** Gravity of the sparks (m/s², fx.js). */
export const SPARK_G = 9;
/** Bounces a chip makes before it lies still (the shader's loop). */
export const CHIP_BOUNCES = 3;
/** The chips' floor (m) and restitution (spirit-summon.js Particles). */
export const CHIP_FLOOR = 0.02, CHIP_BOUNCE = 0.35;

/** Write one record into `arr` at slot `i` (A..E as above; missing values are 0). */
export function packRecord(arr, i, { x = 0, y = 0, z = 0, t0 = 0, vx = 0, vy = 0, vz = 0, dur = 1, r = 1, g = 1, b = 1, a = 1, d = [], e = [] }) {
  const o = i * REC;
  arr[o] = x; arr[o + 1] = y; arr[o + 2] = z; arr[o + 3] = t0;
  arr[o + 4] = vx; arr[o + 5] = vy; arr[o + 6] = vz; arr[o + 7] = dur;
  arr[o + 8] = r; arr[o + 9] = g; arr[o + 10] = b; arr[o + 11] = a;
  for (let k = 0; k < 4; k++) { arr[o + 12 + k] = d[k] || 0; arr[o + 16 + k] = e[k] || 0; }
  return o;
}

/**
 * Slots of a pool: a new particle takes the lowest slot whose particle is over (`end` ≤ now), so the live ones stay
 * packed low and the draw covers only up to the highest live slot (`top`). Full: the slot that ends first is taken
 * (an old particle cut short, never a new one refused).
 */
export class Slots {
  constructor(cap) { this.cap = cap; this.end = new Float64Array(cap); this.top = 0; this.hint = 0; this.last = -Infinity; }
  take(now, end) {
    const E = this.end;
    let i = this.hint;
    while (i < this.cap && E[i] > now) i++;
    if (i >= this.cap) {
      i = 0;
      for (let k = 1; k < this.cap; k++) if (E[k] < E[i]) i = k;
    } else this.hint = i + 1;
    E[i] = end;
    if (i + 1 > this.top) this.top = i + 1;
    if (end > this.last) this.last = end;
    return i;
  }
  /** Once a frame: the draw count (highest live slot + 1); 0 when nothing lives. */
  settle(now) {
    const E = this.end;
    let t = this.top;
    while (t > 0 && E[t - 1] <= now) t--;
    this.top = t;
    this.hint = 0;
    return t;
  }
  busy(now) { return this.last > now; }
  clear() { this.end.fill(0); this.top = 0; this.hint = 0; this.last = -Infinity; }
}

/** The ease of the rings (fx.js): 1 − (1 − u)². */
export const easeOut = u => 1 - (1 - u) * (1 - u);
/** Size share of a swirl / streak piece at u: grows in over the first 15 %, shrinks over the last 30 %. */
export const popShrink = u => Math.max(0.01, Math.min(1, u / 0.15) * (u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1));
const a0 = rec => rec[11];

/**
 * A streak at `age`: where it is, the way it points (unit {dx, dy, dz}) and how long it is drawn (its length × the
 * share left of its speed with ease 1, never under 0.3).
 */
export function streakAt(rec, age) {
  const [x, y, z, , vx, vy, vz, dur, , , , , , d1, , , g, floor, ease] = rec;
  const u = age / dur;
  let px, py, pz, dx = vx, dy = vy, dz = vz, len = d1;
  if (ease > 0.5) {
    const h = age - age * age / (2 * dur);
    px = x + vx * h; py = y + vy * h; pz = z + vz * h;
    len = d1 * Math.max(0.3, 1 - u);
  } else {
    px = x + vx * age; pz = z + vz * age;
    py = Math.max(floor, y + vy * age - 0.5 * g * age * age);
    dy = vy - g * age;
  }
  const n = Math.hypot(dx, dy, dz) || 1;
  return { x: px, y: py, z: pz, dx: dx / n, dy: dy / n, dz: dz / n, len };
}

/**
 * A chip's height `age` s after its start, falling with `grav` (m/s², down) and bouncing off CHIP_FLOOR
 * (CHIP_BOUNCES times, then it lies there), and `h`: the seconds its sideways speed has carried it (each bounce
 * keeps 0.6 of that speed).
 */
export function chipFall(y0, vy0, grav, age) {
  if (grav <= 0) return { y: y0 + vy0 * age, h: age };
  let t = age, y = y0, vy = vy0, side = 1, h = 0;
  for (let k = 0; k <= CHIP_BOUNCES; k++) {
    const hit = (vy + Math.sqrt(vy * vy + 2 * grav * Math.max(0, y - CHIP_FLOOR))) / grav; // time to the floor
    if (t < hit) return { y: Math.max(CHIP_FLOOR, y + vy * t - 0.5 * grav * t * t), h: h + t * side };
    h += hit * side; t -= hit;
    vy = Math.abs(vy - grav * hit) * CHIP_BOUNCE; y = CHIP_FLOOR; side *= 0.6;
  }
  return { y: CHIP_FLOOR, h };
}

/**
 * A particle's state at `age` (the shader's math, for tests and the labs): position, Euler angles (XYZ), size and
 * alpha; null when it is not drawn.
 */
export function particleAt(kind, rec, age) {
  const [x, y, z, , vx, vy, vz, dur, , , , a, d0, d1, d2, d3, e0, e1, e2, e3] = rec;
  if (age < 0 || age >= dur) return null;
  const u = age / dur;
  if (kind === KINDS.ring) return { x, y, z, rx: 0, ry: 0, rz: 0, s: d0 + (d1 - d0) * easeOut(u), alpha: a * (1 - u) };
  if (kind === KINDS.puff) {
    const slow = 1 - u, h = age - age * age / (2 * dur);
    return { x: x + vx * h, y: y + vy * age, z: z + vz * h, rx: d3, ry: e0 + d2 * age, rz: 0, s: d0 + (d1 - d0) * (1 - slow * slow), alpha: a * Math.pow(slow, 1.4) };
  }
  const shrink = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
  if (kind === KINDS.swirl) {
    const a = e0 + d3 * age, r = d1 + (d2 - d1) * easeOut(u);
    return { x: x + Math.cos(a) * r, y: y + vy * age, z: z + Math.sin(a) * r, rx: e1 * age, ry: -a, rz: 0, s: d0 * popShrink(u), alpha: a0(rec) };
  }
  if (kind === KINDS.streak) {
    const st = streakAt(rec, age);
    return { ...st, rx: 0, ry: 0, rz: 0, s: d0 * popShrink(u), alpha: a0(rec) };
  }
  if (kind === KINDS.spark) {
    return {
      x: x + vx * age, y: Math.max(e1, y + vy * age - 0.5 * SPARK_G * age * age), z: z + vz * age,
      rx: d2 + d1 * age, ry: d3 + d1 * age, rz: 0, s: d0 * Math.max(0.01, shrink), alpha: a,
    };
  }
  // chip; the sway: ∫ sin((dur − t)·6 + ph)·sway dt (spirit-summon.js steps it with the life left)
  const f = chipFall(y, vy, e0, age), sw = e1 ? e1 * (Math.cos((dur - age) * 6 + e2) - Math.cos(dur * 6 + e2)) / 6 : 0;
  return { x: x + vx * f.h + sw, y: f.y, z: z + vz * f.h, rx: d2 + d1 * age, ry: d3 + d1 * 0.7 * age, rz: e3, s: d0 * Math.max(0.001, shrink), alpha: a };
}
