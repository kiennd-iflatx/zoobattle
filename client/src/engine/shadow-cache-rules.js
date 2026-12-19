/**
 * Pure rules of the static shadow cache (engine/shadow-cache.js): when the cached depth of the still
 * world can be reused, and how far the shadow box may lag behind the player. No three.js here.
 */

/** Layer of the shadow-only meshes of the still world (kit.js bakeStatic, world-chunks): only the static pass sees it. */
export const STATIC_LAYER = 30;

/** Metres the shadow box may stay behind its ideal place before the still shadows are drawn again. */
export const BOX_MARGIN_M = 3;

/**
 * Whole shadow-map texels added on each side of the box so it still covers today's box while it lags by
 * `margin` metres: the box grows by this many texels and the map by twice as many, so a texel keeps its size.
 * @param {number} size the quality's map size (texels across the usual box)
 * @param {number} half the usual box half-width in metres
 * @param {number} margin metres the box may lag
 */
export function marginTexels(size, half, margin) {
  if (!(size > 0) || !(half > 0) || !(margin > 0)) return 0;
  return Math.ceil(margin / (2 * half / size));
}

/**
 * Keep the shadow box where it was (`prev`) rather than moving it to `ideal`? Only while the sun points the same way
 * (a turning sun moves every shadow anyway) and the ideal centre is within `margin` metres of it along each of the
 * light's axes, so the (grown) box still holds the usual box round the player.
 * @param {{x:number,y:number,z:number}|null} prev centre used last frame
 * @param {{x:number,y:number,z:number}} ideal centre followSun would use (snapped to texels)
 * @param {Array<{x:number,y:number,z:number}>} axes the light's right, up and forward axes (unit vectors)
 * @param {boolean} sameSun the sun's direction is the one `prev` was chosen with
 * @param {number} margin metres
 */
export function keepShadowBox(prev, ideal, axes, sameSun, margin) {
  if (!prev || !sameSun || !(margin > 0)) return false;
  const dx = ideal.x - prev.x, dy = ideal.y - prev.y, dz = ideal.z - prev.z;
  for (const a of axes) if (Math.abs(dx * a.x + dy * a.y + dz * a.z) > margin) return false;
  return true;
}

/**
 * What the static depth was drawn with: the map (its object and size), the shadow camera's box, where the light and
 * its target stand, and the signature of the still casters on show.
 * @typedef {{ map: object|null, w: number, h: number, box: number[], light: number[], target: number[], sig: string }} StaticShadowState
 */

const near = (a, b, eps) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > eps) return false;
  return true;
};

/**
 * Why the cached static depth can no longer be used (a short word for logs), or null when it still matches.
 * Any move of the light or its target counts: the box stepped, the sun turned, a game moved the box (Đua Mây).
 * @param {StaticShadowState|null} prev
 * @param {StaticShadowState} now
 * @param {number} [eps] metres (and box units) under which two numbers are the same
 */
export function staticShadowStale(prev, now, eps = 1e-5) {
  if (!prev) return 'first';
  if (!now.map || prev.map !== now.map) return 'map';
  if (prev.w !== now.w || prev.h !== now.h) return 'size';
  if (!near(prev.box, now.box, eps)) return 'box';
  if (!near(prev.light, now.light, eps) || !near(prev.target, now.target, eps)) return 'moved';
  if (prev.sig !== now.sig) return 'scene';
  return null;
}

/**
 * Signature of the still casters on show: ids, places (mm) and turns in registry order, so a mesh added, removed,
 * hidden, shown, moved or turned with its parent changes it.
 * @param {Iterable<{id:number, matrixWorld?: {elements:number[]}}>} shown
 */
export function casterSignature(shown) {
  let h = 0, n = 0;
  const mix = v => { h = (Math.imul(h, 31) + v) | 0; };
  for (const m of shown) {
    mix(m.id); n++;
    const e = m.matrixWorld && m.matrixWorld.elements;
    // where it stands (mm) and which way it turns (the turning part of the matrix, 1/1000)
    if (e) for (const i of [12, 13, 14, 0, 2, 4, 6, 8, 10]) mix(Math.round(e[i] * 1000));
  }
  return `${n}:${h}`;
}
