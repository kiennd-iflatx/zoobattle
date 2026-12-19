/**
 * Thú Hoang's body, the plain maths (./beast-body.js uses it; no three.js, so a test reaches it):
 *   headingOf(f)   root.rotation.y that makes a model whose nose is +x face the server's direction f (atan2(dz, dx) of the x–z plane)
 *   underMiddle    how far under its middle the lowest point of a leaning box is
 *   groundClamp    the pivot height that keeps the leaning body off the ground
 */
export const MIN_Y = 0.05; // the lowest its body may reach (m)

/** The zoo's animal faces +x; turning about y by r takes +x to (cos r, -sin r), so facing (cos f, sin f) needs r = -f. */
export const headingOf = f => -f;

/** The lowest point of a box of half sizes (hl along its nose x, hh up, hw sideways) leaning by `pitch` (about z) and `roll` (about x), under its middle. */
export function underMiddle(hl, hh, hw, pitch, roll) {
  return hh * Math.cos(pitch) * Math.cos(roll) + hl * Math.abs(Math.sin(pitch)) + hw * Math.abs(Math.sin(roll));
}
/** The pivot's height (m): where it wants to be (`want`), but never so low that the leaning body goes under MIN_Y. rig: { len0, h0, wid0, gs }. */
export function groundClamp(rig, want, pitch, roll, scale = 1) {
  const g = rig.gs * scale;
  return Math.max(want, MIN_Y + underMiddle(rig.len0 * g / 2, rig.h0 * g / 2, rig.wid0 * g / 2, pitch, roll));
}
