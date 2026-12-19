/**
 * Client UTIL — Section 2 of monolith.
 * Re-exports shared util + client-only helpers.
 */
export {
  TAU, rand, randInt, pick, clamp, dist, wrapAngle, headingTo, damp,
  hash01, pickBy, jitter, roll, resolve, hex,
  weighted, shuffle, toWorld, rotatedRect, nearest
} from '@shared/util';

/** DOM element by id. */
export const $ = id => document.getElementById(id);
