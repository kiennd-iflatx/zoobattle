/** Pure rules of sky-life.js (fireflies' halo size). */

/**
 * The halo's world size: its own world size, held between a floor and a cap in screen pixels, so it reads as a tiny glowing dot far
 * away (zoomed out) and a soft lantern close up, never a blob that swallows the scene.
 * @param {number} base the halo's size in metres
 * @param {number} metresPerPx how many metres one screen pixel covers where the halo is
 * @param {number} minPx @param {number} maxPx
 */
export function haloSize(base, metresPerPx, minPx, maxPx) {
  const px = base / metresPerPx;
  return Math.min(maxPx, Math.max(minPx, px)) * metresPerPx;
}

/** Metres one pixel covers at `dist` metres from the camera (perspective or orthographic, `viewH` px tall). */
export function metresPerPixel(camera, dist, viewH) {
  const z = camera.zoom || 1;
  if (camera.isOrthographicCamera) return (camera.top - camera.bottom) / z / viewH;
  return (2 * dist * Math.tan((camera.fov || 50) * Math.PI / 360)) / z / viewH;
}

/** The leaf colour set of the calendar month (0..11): spring Mar-May, summer Jun-Aug, autumn Sep-Nov, else winter. */
export function leafSeason(month) {
  return month >= 2 && month <= 4 ? 'spring' : month >= 5 && month <= 7 ? 'summer' : month >= 8 && month <= 10 ? 'autumn' : 'winter';
}

/**
 * A blocky leaf, flat in the XZ plane, 1 m long: pointed tip (+z), a notched base and a short stem (-z). Triangle fan from the middle,
 * so [x, z, shade] points: the shade darkens the middle line (a hint of a rib) and the stem. 8 triangles, one geometry for all leaves.
 */
export const LEAF_OUTLINE = [[0, 0.5, 0.7], [0.26, 0.2, 1], [0.3, -0.05, 1], [0.16, -0.28, 1], [0, -0.2, 0.7], [-0.16, -0.28, 1], [-0.3, -0.05, 1], [-0.26, 0.2, 1]];
export const LEAF_STEM = [[-0.03, -0.2], [0.03, -0.2], [0.03, -0.5], [-0.03, -0.5]];
