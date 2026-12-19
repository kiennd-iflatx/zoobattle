import { headingTo, wrapAngle } from '@shared/util';

/** The heading (the game's animal convention, `headingTo`: model forward is +x) of a step from one place to the next; `keep` when it is too small to tell. */
export function facing(fromX, fromZ, toX, toZ, keep) {
  const dx = toX - fromX, dz = toZ - fromZ;
  return dx * dx + dz * dz > 4e-6 ? headingTo(dx, dz) : keep;
}

/** Turn `h` toward `to` by the short way, smoothly (k = 0..1 of the way this frame). */
export function turnToward(h, to, k) { return h + wrapAngle(to - h) * k; }
