/**
 * The two sides of a fight, the pure part (no DOM, no THREE): which side I stand on and the colour each side wears.
 * The colours are brawl-fx look.js LOOK.team: in my own fight (I am a side, or help one) my side is leaf green and the other red;
 * in a fight I only watch side 0 is blue and side 1 orange (never green or red: a watcher never takes it for their own fight).
 * Tested in client/src/__tests__/ca-khia-team.test.js.
 */
import { LOOK } from '../brawl-fx/look.js';

/** The side I stand on in fight `f` (a side's owner, or one who helps it): 0 | 1, or -1 (I only watch). */
export function mySide(f, me) {
  if (me == null || !f) return -1;
  for (let s = 0; s < 2; s++) if (f.sides[s].a === me || ((f.helpers && f.helpers[s]) || []).includes(me)) return s;
  return -1;
}

/** [side 0's colour, side 1's colour] as numbers (0xRRGGBB). */
export function sideColors(f, me, T = LOOK.team) {
  const m = mySide(f, me);
  if (m < 0) return [T.a, T.b];
  return m === 0 ? [T.mine, T.foe] : [T.foe, T.mine];
}

/** A colour number as a CSS string. */
export const cssOf = c => '#' + (c & 0xffffff).toString(16).padStart(6, '0');
