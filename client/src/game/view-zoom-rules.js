/** Pure rules of the view zoom (game/view-zoom.js): how an input becomes a factor on the usual zoom. */
export const KEY_STEP = 1.2; // one + / − press

export function clampFactor(f, min, max) {
  if (!Number.isFinite(f)) return Math.min(max, Math.max(min, 1));
  return Math.min(max, Math.max(min, f));
}

/**
 * The factor one wheel event multiplies the zoom by (>1 = nearer). A mouse notch is 100 px (or 3 lines) and gives
 * about 12%; a trackpad scroll sends many small deltas, so the same formula gives it a fine, even feel; a trackpad
 * pinch (ctrlKey) sends small deltas and is stronger per unit. One event never moves more than 35%.
 */
export function wheelStep(deltaY, deltaMode = 0, pinch = false) {
  const px = deltaMode === 1 ? deltaY * 33 : deltaMode === 2 ? deltaY * 400 : deltaY;
  const k = Math.exp(-px * (pinch ? 0.01 : 0.0012));
  return Math.min(1.35, Math.max(1 / 1.35, k));
}

/** Two fingers: the span now over the span at the start (a pinch out = nearer). */
export function pinchFactor(span, start) {
  return start > 8 ? Math.min(4, Math.max(0.25, span / start)) : 1;
}

const AHEAD = 2.6;      // m the view leans ahead of a walker at full pace
/** { x, z } offset (m) of the view ahead of someone heading `heading` (game heading: atan2(-dz, dx)), or null when standing. */
export function aheadOffset(heading, speed, walking, walkSpeed = 5) {
  if (!walking || !(speed > 0.3) || typeof heading !== 'number') return null;
  const k = AHEAD * Math.min(1, speed / walkSpeed);
  return { x: Math.cos(heading) * k, z: -Math.sin(heading) * k };
}
