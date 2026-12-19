/**
 * Where a person's Linh Thú squad walks and stands (pure, unit tested; ai.js updateSpirit, game/plaza/zoo.js).
 *
 * Walking: the strongest (member 0) just behind and beside the owner as the right hand, the others in a V behind
 * (stronger and bigger nearer the owner, the smallest at the tips), every one facing the way the owner goes. On a narrow
 * path the V tightens into two close columns (`tight`). Standing: a half circle round the owner's back, each facing
 * outward. Heading h faces (cos h, -sin h) (nav.js steer); "side" is square to it: (sin h, cos h) (spirit-ride-rules vSpot).
 */
import { clamp, wrapAngle, headingTo } from './util.js';

export const SQUAD_MAX = 5;
/** [back, side] in units of `u` for member i of a walking V (member 0 the right hand, then alternating left / right arms). */
const V = [[1.15, 0.85], [1.6, -0.95], [2.5, 1.85], [3.1, -1.9], [4.0, 2.8]];
/** [angle off the owner's back (rad), radius in u] for member i of the standing half circle (the lead on the right, then alternating outward). */
const ARC = [[0.95, 1.5], [-0.95, 1.5], [0.4, 1.85], [-0.4, 1.85], [0, 2.2]];
const TIGHT = { back: 0.82, side: 0.42 };

/** The unit one step of the formation is made of (m): bigger beasts keep more room (radii r, one per member). */
/** `cap` (spirits.size.formMaxR): no beast counts bigger than this radius, so a big rank-sized beast never pushes the formation out of the ride's reach. */
export const unitOf = (radii, cap = Infinity) => clamp(1.15 + 2 * (radii.length ? Math.min(cap, Math.max(...radii)) : 0.4) * 0.55, 1.3, 2.6);

/** The walking spot of member i behind an owner at (ox, oz) going h: { x, z, h }. `tight` = a narrow path (the V closes to two columns). */
export function walkSpot(i, ox, oz, h, u, tight = false) {
  const [b, s] = V[Math.min(i, V.length - 1)], back = b * u * (tight ? TIGHT.back : 1), side = s * u * (tight ? TIGHT.side : 1);
  const fx = Math.cos(h), fz = -Math.sin(h), sx = Math.sin(h), sz = Math.cos(h);
  return { x: ox - fx * back + sx * side, z: oz - fz * back + sz * side, h };
}

/** The standing spot of member i: on a half circle round the owner's back, facing outward. */
export function standSpot(i, ox, oz, h, u) {
  const [off, r] = ARC[Math.min(i, ARC.length - 1)], a = h + Math.PI - off, d = r * u; // (off > 0 = the owner's right: `side` positive)
  const x = ox + Math.cos(a) * d, z = oz - Math.sin(a) * d;
  return { x, z, h: headingTo(x - ox, z - oz) };
}

/** The formation's heading follows the way the owner goes, smoothed (the group turns together): rad/s `rate` over dt. */
export function turnHeading(cur, want, dt, rate = 3.2) {
  const d = wrapAngle(want - cur), k = 1 - Math.exp(-rate * dt);
  return wrapAngle(cur + d * k);
}

/** A flying or swimming-in-air member hovers higher the further back it is (m over its own hover). */
export const liftOf = (i, flies) => (flies ? 0.12 + 0.1 * i : 0);
