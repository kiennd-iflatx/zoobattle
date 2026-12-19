/**
 * Đua Mây lane race: the rules of the small race sounds, as pure functions (no audio, no state) so a test can pin them.
 * index.js owns the state and plays the names these return.
 */

/** At most one place-change blip in this many ms (a pack that swaps places must not chatter). */
export const PLACE_CUE_GAP_MS = 1500;
/** The final stretch: the last share of the course. */
export const FINAL_STRETCH_FRAC = 0.1;

/**
 * The blip for a change of my place (1 = first), or null: `lane_pass` when I moved up, `lane_passed` when I moved
 * down; null when the place is unchanged, unknown, or the last blip was less than PLACE_CUE_GAP_MS ago.
 */
export function placeCue(prevPlace, place, nowMs, lastCueMs) {
  if (!prevPlace || !place || place === prevPlace) return null;
  if (nowMs - lastCueMs < PLACE_CUE_GAP_MS) return null;
  return place < prevPlace ? 'lane_pass' : 'lane_passed';
}

/** True from the last FINAL_STRETCH_FRAC of the course (finish = the finish line's s) up to the line. */
export function inFinalStretch(s, finish) {
  return finish > 0 && s >= finish * (1 - FINAL_STRETCH_FRAC) && s < finish;
}

/** The wind bed's level 0..1 from my speed against the top base speed. */
export const windLevel = (v, vTop) => (vTop > 0 ? Math.max(0, Math.min(1, v / (vTop * 1.3))) : 0);
