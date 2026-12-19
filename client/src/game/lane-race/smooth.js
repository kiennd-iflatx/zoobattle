/**
 * Smoothing helpers of Đua Mây làn (pure, unit tested): a critically damped spring (no overshoot, a velocity that
 * ramps up instead of stepping) and playback of timed samples (rivals are drawn at a moment a little in the past,
 * between the two reports that bracket it, never eased toward the latest one).
 */

/**
 * One step of a critically damped spring: st = { x, v } moves toward `target` with natural frequency `omega` (1/s;
 * about 4/omega seconds to settle). Exact for any dt, so a slow frame cannot overshoot. Returns st.x.
 */
export function spring(st, target, omega, dt) {
  if (!(dt > 0)) return st.x;
  const d = st.x - target, e = Math.exp(-omega * dt), t = (st.v + omega * d) * dt;
  st.x = target + (d + t) * e;
  st.v = (st.v - omega * t) * e;
  return st.x;
}

/** The same spring for an angle (turns the short way round); st.x stays unwrapped, so keep it near the target. */
export function springAngle(st, target, omega, dt) {
  const d = Math.atan2(Math.sin(target - st.x), Math.cos(target - st.x));
  spring(st, st.x + d, omega, dt);
  return st.x;
}

/** The yaw spring with a turn-rate limit (rad/s): a sharp bend swings the view, never lurches it. */
export function springYaw(st, target, omega, maxRate, dt) {
  springAngle(st, target, omega, dt);
  if (st.v > maxRate) st.v = maxRate; else if (st.v < -maxRate) st.v = -maxRate;
  return st.x;
}

/**
 * The two samples ({ t, ... }, sorted by t) round time tp: { a, b, k } with k in 0..1 from a to b. Before the first
 * sample a = b = first; after the last, a = b = last and k = 0 with `over` = seconds past it (the caller carries on
 * at the sample's speed, at most `maxOver`).
 */
export function bracket(samples, tp, maxOver = 0.25) {
  const n = samples.length;
  if (!n) return null;
  if (tp <= samples[0].t) return { a: samples[0], b: samples[0], k: 0, over: 0 };
  const last = samples[n - 1];
  if (tp >= last.t) return { a: last, b: last, k: 0, over: Math.min(maxOver, tp - last.t) };
  let i = n - 2;
  while (i > 0 && samples[i].t > tp) i--;
  const a = samples[i], b = samples[i + 1];
  return { a, b, k: (tp - a.t) / Math.max(1e-6, b.t - a.t), over: 0 };
}
