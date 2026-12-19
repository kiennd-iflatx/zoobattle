/**
 * Pure timing of the merge show (merge-show.js): a copy of a Linh Thú the player already has runs to it, the two leap into each other, the copy
 * becomes an orb that enters the old one, then either the pips of the way to the next star light one more (`progress`) or fill and burst into a
 * new star (`up`). No THREE, no DOM: jest tests it (merge-rules.test.js).
 */
import { clamp01, smoothstep, bounceY } from './spirit-fx-rules.js';

export const MERGE = { speed: 3.2, runMin: 0.4, runMax: 1.0, meet: 0.5, orb: 0.4, pipGap: 0.13, pipsHold: 1.9, fade: 0.3, grow: 0.6, jumps: 0.7, upHold: 1.5 };

/**
 * When each part starts, seconds from the copy's first step. `dist` metres between the copy and the old one; `lit` / `pips`: how many pips are lit before the fill of a star-up, of how many; `up`: the copy completes a star (the pips fill, then burst); `calm`: reduced motion (shorter, no jumps).
 */
export function mergeTimeline({ dist = 2, lit = 1, pips = 4, up = false, calm = false } = {}) {
  const run = calm ? 0.3 : Math.min(MERGE.runMax, Math.max(MERGE.runMin, dist / MERGE.speed));
  const meetAt = run, orbAt = meetAt + (calm ? 0.3 : MERGE.meet), resultAt = orbAt + (calm ? 0.25 : MERGE.orb);
  const fill = up ? Math.max(1, pips - lit) * MERGE.pipGap : 0; // (the pips left to light, one after the other)
  const burstAt = resultAt + fill + (up ? 0.1 : 0);
  const end = up ? burstAt + MERGE.grow + (calm ? 0.2 : MERGE.jumps) + MERGE.upHold : resultAt + 0.3 + MERGE.pipsHold + MERGE.fade;
  return { run, meetAt, orbAt, resultAt, burstAt, end };
}

/**
 * The two leaping into each other, `u` 0..1 through the meeting. `come` 0..1 how far the copy is on its way into the old one (it ends on it),
 * `lift` the copy's height, `lift2` the old one's (it hops to meet it), `k` the copy's size (it shrinks as it goes in), `sq` the old one's squash as they touch.
 */
export function meetPose(u, calm = false) {
  const x = clamp01(u), H = calm ? 0.12 : 0.55;
  return { come: smoothstep(x), lift: bounceY(x, H), lift2: bounceY(Math.min(1, x * 1.15), H * 0.75), k: 1 - 0.55 * smoothstep(Math.max(0, (x - 0.45) / 0.55)), sq: x > 0.8 ? Math.sin((x - 0.8) / 0.2 * Math.PI) * 0.1 : 0 };
}

/** The orb's flight from where the copy dissolved to the old one's chest: `u` 0..1 → its place along the way (0..1) and the arc on top (metres). */
export function orbPose(u, calm = false) {
  const x = clamp01(u);
  return { go: smoothstep(x), arc: (calm ? 0.1 : 0.45) * Math.sin(Math.PI * x), size: 0.7 + 0.5 * Math.sin(Math.PI * Math.min(1, x * 1.3)) };
}

/** The old one taking the orb in: a quick squash and stretch (multipliers of its width and height), 0.3 s. */
export function absorbPose(t, calm = false) {
  const k = clamp01(t / 0.3);
  if (calm) return { gx: 1, gy: 1 + 0.04 * Math.sin(Math.PI * k) };
  const w = Math.sin(k * Math.PI * 2) * (1 - k) * 0.22;
  return { gx: 1 + w, gy: 1 - w };
}

/** The star-up beat: grows one beat with a squash (down, up past its size, settle), then two happy jumps. `t` s since the burst. */
export function growPose(t, calm = false) {
  const G = MERGE.grow;
  if (t < G) {
    const k = t / G, big = calm ? 1.08 : 1.3;
    const s = k < 0.22 ? 1 : 1 + (big - 1) * Math.sin(Math.PI * Math.min(1, (k - 0.22) / 0.78)); // (up past its size, then settling)
    const sq = k < 0.22 ? smoothstep(k / 0.22) : 1 - smoothstep((k - 0.22) / 0.2); // (down first: the spring)
    return { gx: (1 + (s - 1) * 0.5) * (1 + 0.14 * sq), gy: s * (1 - 0.18 * sq), lift: 0, done: false };
  }
  const j = t - G, J = calm ? 0.2 : MERGE.jumps;
  if (j >= J) return { gx: 1, gy: 1, lift: 0, done: true };
  const w = j / J, two = (w * 2) % 1, h = calm ? 0 : 0.4 * (w < 0.5 ? 1 : 0.75), land = Math.max(0, 1 - two * 5) * 0.12;
  return { gx: 1 + land, gy: 1 - land, lift: calm ? 0 : bounceY(two, h), done: false };
}

/** How many pips are lit `t` s after the result began, `from` lit at the start: one more every `pipGap`, never past `pips`. */
export function litAt(t, from, pips) {
  return Math.min(pips, from + Math.floor(Math.max(0, t) / MERGE.pipGap));
}
