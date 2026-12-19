/**
 * Positional loudness (pure): how loud a sound made in the world is for the one who listens.
 * Full volume inside `NEAR_M`, then a smooth fade to silence at `FAR_M` (about 30 m).
 */
export const NEAR_M = 3;
export const FAR_M = 30;

/** 0..1 gain for a source `dist` metres away (NaN/negative counts as on top of the listener). */
export function falloffGain(dist, near = NEAR_M, far = FAR_M) {
  const d = Number.isFinite(dist) && dist > 0 ? dist : 0;
  if (d <= near) return 1;
  if (d >= far) return 0;
  const k = (d - near) / (far - near);
  const f = 1 - k;
  return f * f;
}

/** Gain for a source at (sx, sz) and a listener at (lx, lz); a missing listener hears everything at full. */
export function gainAt(sx, sz, listener) {
  if (!listener) return 1;
  return falloffGain(Math.hypot(sx - listener.x, sz - listener.z));
}
