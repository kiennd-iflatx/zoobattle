/**
 * More furniture and things for a home, each a builder `(g, at)` that draws a few small boxes into `g` (paint.js, the
 * way interior.js draws the cabin): `at` = [x, y, z] (or { x, y, z }), y the floor or the top it stands on (a table's,
 * a wall shelf's height for `wall_shelf`). Each faces +x (the room's side when it stands at a west wall; a group turns it).
 * Not placed anywhere yet: the game puts them into the cabin's layout (game-data `homestead.buildings.cabin.furniture`)
 * and the holdable ones (diary, broom, watering can, hammer, bucket) become `homestead.parts`. Still and opaque: baked.
 *
 * Sizes follow the cabin's own: table top 0.85, stools 0.49, counter 0.94, a person 1.8 tall.
 */
import { bx, cb, group, rng, vary, tint, mix, PAL } from './paint.js';

const xyz = at => (Array.isArray(at) ? [at[0] || 0, at[1] || 0, at[2] || 0] : [at.x || 0, at.y || 0, at.z || 0]);
const seed = (x, z, k) => rng(Math.floor(x * 31 + z * 17) + k);
const TERRACOTTA = 0xb85c38; // the cabin's plant pots
const KNOB = 0x5a3a21;

/** A writing desk: four legs, a plank top, two drawers under it on the front (+x). 1.25 wide (z), 0.62 deep, 0.8 high. */
export function desk(g, at) {
  const [x, y, z] = xyz(at), r = seed(x, z, 11), w = 1.25, d = 0.62;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(g, PAL.woodD, x + dx * (d / 2 - 0.07), y, z + dz * (w / 2 - 0.07), 0.1, 0.72, 0.1);
  bx(g, PAL.woodD, x - d / 2 + 0.08, y + 0.14, z, 0.06, 0.06, w - 0.2); // the back stretcher
  bx(g, PAL.wood[1], x, y + 0.5, z, d - 0.08, 0.22, w - 0.12);         // the drawers' case
  for (let i = 0; i < 3; i++) bx(g, vary(PAL.plank[i % 4], r, 0.04), x - d / 2 + (i + 0.5) * d / 3, y + 0.72, z, d / 3 - 0.015, 0.06, w);
  for (const s of [-1, 1]) {
    bx(g, tint(PAL.wood[2], 1.05), x + d / 2 - 0.035, y + 0.53, z + s * 0.29, 0.03, 0.16, 0.52);
    bx(g, KNOB, x + d / 2 - 0.01, y + 0.59, z + s * 0.29, 0.03, 0.04, 0.08);
  }
}

/** A chalkboard on an easel: two front legs and a back leg, the board leaning back a little, a tray with chalk, a few chalk lines. */
export function chalkboard(g, at) {
  const [x, y, z] = xyz(at), a = 0.13, sn = Math.sin(a), cs = Math.cos(a);
  const up = (h, out = 0) => [x - sn * h + cs * out, y + cs * h + sn * out]; // a point h up the leaning frame, `out` in front of it
  for (const s of [-1, 1]) { const [px, py] = up(0.78, -0.02); cb(g, PAL.wood[2], px, py, z + s * 0.5, 0.07, 1.58, 0.07, 0, 0, a); }
  { const [px, py] = up(0.3, -0.02); cb(g, PAL.wood[1], px, py, z, 0.05, 0.05, 1.0, 0, 0, a); }
  { const top = up(1.5), fx = x - 0.72, mx = (top[0] + fx) / 2, my = (top[1] + y) / 2; cb(g, PAL.wood[2], mx, my, z, 0.06, Math.hypot(top[0] - fx, top[1] - y), 0.06, 0, 0, -Math.atan2(top[0] - fx, top[1] - y)); }
  { const [px, py] = up(1.05, 0.02); cb(g, PAL.woodD, px, py, z, 0.05, 0.82, 0.96, 0, 0, a); }
  { const [px, py] = up(1.06, 0.05); cb(g, 0x35514a, px, py, z, 0.03, 0.68, 0.84, 0, 0, a); }
  { const [px, py] = up(0.62, 0.08); cb(g, PAL.wood[1], px, py, z, 0.12, 0.04, 0.92, 0, 0, a); }
  { const [px, py] = up(0.65, 0.09); cb(g, PAL.cream, px, py, z + 0.2, 0.03, 0.03, 0.12, 0, 0, a); cb(g, 0xe8b0a0, px, py, z + 0.34, 0.03, 0.03, 0.08, 0, 0, a); }
  // chalk: three lines of writing and a little sun
  for (const [h, dz, len] of [[1.24, -0.12, 0.5], [1.12, -0.16, 0.42], [1.0, -0.1, 0.54]]) { const [px, py] = up(h, 0.07); cb(g, 0xe6e2d2, px, py, z + dz, 0.01, 0.025, len, 0, 0, a); }
  { const [px, py] = up(1.22, 0.07); cb(g, 0xf2d27a, px, py, z + 0.27, 0.01, 0.09, 0.09, 0, 0, a); }
}

/** A short wall shelf on two brackets with jars and mugs: `at` is the wall's face at the shelf's height; it reaches +x. */
export function wallShelf(g, at) {
  const [x, y, z] = xyz(at);
  bx(g, PAL.woodD, x + 0.15, y, z, 0.3, 0.06, 1.2);
  for (const s of [-1, 1]) {
    bx(g, PAL.woodD, x + 0.03, y - 0.28, z + s * 0.45, 0.06, 0.28, 0.06);
    cb(g, PAL.woodD, x + 0.11, y - 0.12, z + s * 0.45, 0.05, 0.26, 0.05, 0, 0, -0.75);
  }
  for (const [dz, fill] of [[-0.42, 0xc89a3a], [-0.18, 0x8a3a22]]) {
    bx(g, 0xd9efe6, x + 0.15, y + 0.06, z + dz, 0.18, 0.26, 0.18); bx(g, fill, x + 0.15, y + 0.08, z + dz, 0.15, 0.13, 0.15); bx(g, 0x6b4a2a, x + 0.15, y + 0.32, z + dz, 0.2, 0.05, 0.2);
  }
  for (const [dz, c] of [[0.14, 0xe6d9b8], [0.4, 0xa7c6d8]]) { bx(g, c, x + 0.15, y + 0.06, z + dz, 0.16, 0.17, 0.16); bx(g, c, x + 0.15, y + 0.1, z + dz + 0.1, 0.04, 0.09, 0.04); }
}

/** A clay pot with soil. */
function pot(g, x, y, z, s) {
  bx(g, tint(TERRACOTTA, 0.9), x, y, z, 0.3 * s, 0.07 * s, 0.3 * s);
  bx(g, TERRACOTTA, x, y + 0.05 * s, z, 0.36 * s, 0.28 * s, 0.36 * s);
  bx(g, tint(TERRACOTTA, 1.1), x, y + 0.31 * s, z, 0.42 * s, 0.08 * s, 0.42 * s);
  bx(g, PAL.soil[0], x, y + 0.36 * s, z, 0.34 * s, 0.035 * s, 0.34 * s);
  return y + 0.39 * s;
}

/** A fern in a clay pot: eight fronds arching out (a rising leaf and a drooping tip each) and two young ones in the middle. */
export function pottedFern(g, at) {
  const [x, y, z] = xyz(at), r = seed(x, z, 23), top = pot(g, x, y, z, 1);
  const greens = [0x4c9a3c, 0x5aab43, 0x437f30];
  for (let i = 0; i < 8; i++) {
    const f = group(g, x, top - 0.02, z, i / 8 * Math.PI * 2 + (r() - 0.5) * 0.3), c = vary(greens[i % 3], r, 0.05);
    const t1 = 0.6 + (r() - 0.5) * 0.2, L1 = 0.38, t2 = 1.3, L2 = 0.32;
    cb(f, c, Math.sin(t1) * L1 / 2, Math.cos(t1) * L1 / 2, 0, 0.03, L1, 0.15, 0, 0, -t1);
    const ex = Math.sin(t1) * L1, ey = Math.cos(t1) * L1;
    cb(f, tint(c, 1.08), ex + Math.sin(t2) * L2 / 2, ey + Math.cos(t2) * L2 / 2, 0, 0.03, L2, 0.11, 0, 0, -t2);
  }
  for (const s of [-1, 1]) cb(g, 0x66b84a, x + s * 0.04, top + 0.16, z, 0.03, 0.34, 0.1, 0, 0, s * 0.2);
}

/** A cactus in a small clay pot: a column with two arms, light ribs, a few spines and a pink flower. Fits on a desk or a sill. */
export function pottedCactus(g, at) {
  const [x, y, z] = xyz(at), top = pot(g, x, y, z, 0.72), c = 0x4c9a3c; // the cabin's plants' green
  bx(g, c, x, top - 0.02, z, 0.15, 0.46, 0.15); bx(g, tint(c, 1.08), x, top + 0.44, z, 0.11, 0.05, 0.11);
  bx(g, tint(c, 1.14), x + 0.076, top + 0.02, z, 0.01, 0.4, 0.04); bx(g, tint(c, 1.14), x, top + 0.02, z + 0.076, 0.04, 0.4, 0.01);
  bx(g, c, x, top + 0.18, z + 0.11, 0.09, 0.08, 0.1); bx(g, tint(c, 1.04), x, top + 0.18, z + 0.17, 0.09, 0.22, 0.08);
  bx(g, c, x, top + 0.26, z - 0.1, 0.08, 0.07, 0.08); bx(g, tint(c, 0.96), x, top + 0.26, z - 0.15, 0.08, 0.16, 0.07);
  for (const [dy, dz] of [[0.12, 0.08], [0.3, -0.08], [0.36, 0.08]]) bx(g, PAL.cream, x + 0.08, top + dy, z + dz * 0.5, 0.02, 0.02, 0.02);
  bx(g, 0xe86e8f, x, top + 0.48, z, 0.08, 0.05, 0.08);
}

/** A diary lying closed: leather covers, the pages' edge, a strap over its front and a ribbon. */
export function diary(g, at) {
  const [x, y, z] = xyz(at), c = PAL.brick[1], w = 0.22, d = 0.3;
  bx(g, c, x, y, z, w, 0.022, d);
  bx(g, PAL.cream, x + 0.01, y + 0.022, z, w - 0.025, 0.04, d - 0.02);
  bx(g, tint(c, 1.06), x, y + 0.062, z, w, 0.022, d);
  bx(g, tint(c, 0.82), x - w / 2 + 0.012, y, z, 0.028, 0.084, d);
  bx(g, 0xd9a15c, x + 0.05, y + 0.084, z, 0.13, 0.01, 0.045); bx(g, 0xd9a15c, x + w / 2 + 0.004, y + 0.012, z, 0.01, 0.08, 0.045);
  bx(g, 0xc8553d, x + 0.03, y, z + d / 2 + 0.03, 0.025, 0.006, 0.07);
}

/** A broom standing on its straw head: a flared head of straw in three steps, two bands of twine, a long handle. 1.4 tall. */
export function broom(g, at) {
  const [x, y, z] = xyz(at), r = seed(x, z, 31), straw = vary(0xe4c45a, r, 0.03);
  bx(g, straw, x, y, z, 0.09, 0.14, 0.38); bx(g, tint(straw, 0.94), x, y + 0.14, z, 0.08, 0.12, 0.28); bx(g, tint(straw, 1.05), x, y + 0.26, z, 0.07, 0.1, 0.17);
  bx(g, PAL.woodD, x, y + 0.2, z, 0.1, 0.035, 0.3); bx(g, PAL.woodD, x, y + 0.33, z, 0.09, 0.04, 0.13);
  bx(g, 0xc89a5a, x, y + 0.36, z, 0.05, 1.0, 0.05); bx(g, PAL.woodD, x, y + 1.36, z, 0.06, 0.04, 0.06);
}

/** A green watering can: a body with a filler, a long spout and a rose toward +x, a handle over the top. */
export function wateringCan(g, at) {
  const [x, y, z] = xyz(at), c = mix(0x8fa0a8, PAL.leaf[1], 0.55);
  bx(g, tint(c, 0.86), x, y, z, 0.38, 0.04, 0.28); bx(g, c, x, y + 0.03, z, 0.36, 0.27, 0.26);
  bx(g, tint(c, 1.1), x - 0.04, y + 0.3, z, 0.2, 0.04, 0.15);
  cb(g, tint(c, 0.92), x + 0.31, y + 0.2, z, 0.34, 0.05, 0.05, 0, 0, 0.75); cb(g, tint(c, 1.05), x + 0.45, y + 0.33, z, 0.05, 0.11, 0.11, 0, 0, 0.75);
  bx(g, tint(c, 0.92), x - 0.03, y + 0.42, z, 0.27, 0.04, 0.04); bx(g, tint(c, 0.92), x - 0.15, y + 0.3, z, 0.04, 0.13, 0.04); bx(g, tint(c, 0.92), x + 0.09, y + 0.3, z, 0.04, 0.12, 0.04);
}

/** A claw hammer lying on its side, handle along x, iron head at +x. */
export function hammer(g, at) {
  const [x, y, z] = xyz(at);
  bx(g, PAL.wood[2], x, y + 0.01, z, 0.34, 0.04, 0.045); bx(g, PAL.woodD, x - 0.13, y + 0.008, z, 0.09, 0.045, 0.05);
  bx(g, PAL.iron, x + 0.19, y, z + 0.01, 0.07, 0.06, 0.13); bx(g, PAL.ironL, x + 0.19, y, z + 0.09, 0.075, 0.065, 0.04);
  bx(g, PAL.iron, x + 0.19, y + 0.005, z - 0.08, 0.06, 0.05, 0.08, 0.35);
}

/** A wooden bucket of staves (two crossed boxes over a square one), two iron hoops, ears and an iron handle. */
export function woodBucket(g, at) {
  const [x, y, z] = xyz(at), c = 0x8d6a3c;
  bx(g, c, x, y, z, 0.34, 0.36, 0.34); bx(g, tint(c, 1.1), x, y, z, 0.38, 0.35, 0.24); bx(g, tint(c, 1.1), x, y, z, 0.24, 0.35, 0.38);
  for (const h of [0.05, 0.26]) bx(g, PAL.iron, x, y + h, z, 0.4, 0.045, 0.4);
  bx(g, PAL.core, x, y + 0.352, z, 0.3, 0.01, 0.3);
  for (const s of [-1, 1]) { bx(g, tint(c, 1.15), x, y + 0.3, z + s * 0.19, 0.07, 0.15, 0.04); cb(g, PAL.iron, x, y + 0.5, z + s * 0.165, 0.03, 0.2, 0.03, -s * 0.3, 0, 0); }
  bx(g, PAL.iron, x, y + 0.585, z, 0.03, 0.03, 0.26);
}

/** The kit by its ids (game-data names: `desk`, `potted_fern`…). */
export const FURNITURE = {
  desk, chalkboard, wall_shelf: wallShelf, potted_fern: pottedFern, potted_cactus: pottedCactus,
  diary, broom, watering_can: wateringCan, hammer, wood_bucket: woodBucket,
};
