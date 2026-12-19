/**
 * Where the "Dưới chân" looks stand (pure). On foot: on the ground under the person, size 1. On a
 * mount the person's position is the seat, a body-length above the ground, so the looks go to the
 * ground round the middle of the mount (mounts.js mountFootprint: { x, y, z, r }) and grow to its
 * footprint. Never at the body's own height: that bobs with every stride, and the looks' ground
 * parts (prints, glow discs, the halo's glyph) would bob through the tops of floor tiles and paving.
 */
import { PAVING_TOP } from '../ground-under.js';

export const FOOT_R = 0.8; // radius a look is drawn for (the friendship ring's, mounts.js AURA_R)
/** The lowest a look draws over its root (Hào quang's ground glyph); every other ground part lies higher. */
export const LOOK_FLOOR = 0.05;
/** In the world the root stands this far over the ground, so the lowest part clears the paving stones and floor tiles. */
export const FEET_LIFT = PAVING_TOP + 0.01 - LOOK_FLOOR;

/**
 * @param {{x:number,y:number,z:number}} pos the person's position
 * @param {{x:number,y:number,z:number,r:number}|null} footprint the mount's, or null
 * @param {number} [groundY] the ground under the person (ground-under.js); the bag preview has none
 * @param {number} [lift] how far over that ground (FEET_LIFT in the world, 0 in the bag preview)
 */
export function feetPlacement(pos, footprint, groundY = pos.y, lift = 0) {
  if (!footprint) return { x: pos.x, y: groundY + lift, z: pos.z, s: 1 };
  return { x: footprint.x, y: footprint.y + lift, z: footprint.z, s: Math.max(1, footprint.r / FOOT_R) };
}
