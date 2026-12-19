/**
 * Weather drops live in world space: a drop stays where it is while the player walks, and only a
 * drop that leaves the box round the camera's target comes back in at the far side.
 * Pure (no three.js), unit tested.
 */

/** v moved into [c - size/2, c + size/2), keeping its place in the repeating pattern. */
export function wrapNear(v, c, size) {
  const h = size / 2;
  const d = v - c + h;
  return c - h + (((d % size) + size) % size);
}
