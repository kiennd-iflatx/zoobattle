/**
 * The walker's body height (ai.js PersonAI.pose): a soft bob in step with the legs and an eased step height. Pure, nothing is made per frame.
 * Numbers live in game-data `gait` (read by the caller and passed in).
 */

/** The bob's wave at a stride phase: 0 when a foot is down, 1 mid-step, smooth everywhere (no cusp). = sin², two bumps per stride like the legs. */
export function bobWave(phase) { return (1 - Math.cos(2 * phase)) / 2; }

/** The bob phase's step for a stride step: never backwards, never more than `maxStep` (a slow frame must not jump the bob). */
export function bobStep(strideStep, maxStep) { return strideStep > maxStep ? maxStep : strideStep > 0 ? strideStep : 0; }

/** The bob's reach now (m) at a full walk: eases toward the level of the view (`cfg.chase` | `cfg.walk`), never snaps. `cur` undefined = start at the target. */
export function bobReach(cur, chase, dtReal, cfg) {
  const target = chase ? cfg.chase : cfg.walk;
  if (cur === undefined) return target;
  return cur + (target - cur) * (1 - Math.exp(-cfg.viewEase * dtReal));
}

/**
 * The height of the step under a walker, eased: up fast, down a little slower, never past the target; it lags the target by
 * at most `maxSink` below and `maxFloat` above (feet never sink far into a step). `snap` (a jump, a new place) or no
 * previous value = the target at once.
 */
export function easeLift(cur, target, dtReal, cfg, snap) {
  if (snap || cur === undefined) return target;
  const d = target - cur;
  if (d > -0.0005 && d < 0.0005) return target;
  let v = target - d * Math.exp(-(d > 0 ? cfg.liftUp : cfg.liftDown) * dtReal);
  if (v < target - cfg.maxSink) v = target - cfg.maxSink;
  else if (v > target + cfg.maxFloat) v = target + cfg.maxFloat;
  return v;
}
