/**
 * Voxel look (sample/animals.png), set 1: the big savanna / forest / arctic mammals (only the picked ones are exported).
 * Sharp kit boxes only; patterns are thin colour patches painted proud of a face by P1.
 * Each entry returns the same handles as the species' original model (head, legs, tail,
 * trunk, ears, arms…) with the same pivots, plus legH and s.
 */
import { B, grp } from '../../engine/kit.js';
import { quadLegs, pairZ } from '../builders.js';
import { C } from '../config.js';

const P1 = 0.01;            // how far a painted patch stands proud of its face
const EYE = C.EYE;
const WHITE = 0xf4f3ef, BLACK = 0x26272b;

/** Eyes painted on a front face at x (the face plane), pair at ±z. */
const eyesFront = (h, x, y, z, w = 0.08, ht = 0.1, shine = true) => pairZ(z, zz => {
  B(0.02, ht, w, EYE, x + 0.005, y, zz, h);
  if (shine) B(0.02, 0.035, 0.035, 0xffffff, x + 0.012, y + ht - 0.045, zz + (zz > 0 ? -1 : 1) * (w / 2 - 0.02), h);
});
/** Hoof / sock patch round the foot of each leg. */
const socks = (legs, LW, LH, h, c) => legs.forEach(l => B(LW + P1, h, LW + P1, c, 0, -LH, 0, l));
/** A tail group at (x, y) with an inner joint tipped by rz (negative = held up behind). */
function tailGroup(g, x, y, rz) {
  const tail = grp(x, y, 0, 0, 1, g), tg = grp(0, 0, 0, 0, 1, tail);
  tg.rotation.z = rz;
  return [tail, tg];
}

/* ── Lion / cub (mane only when s > 0.8) ─────────────────────────── */
function lion(s) {
  const g = grp(0, 0, 0, 0, s, null), Co = 0xeaa53a, F = 0xf5bb3e, M = 0xc46c1c, Cr = 0xf8e2aa, K = 0x4a2a16;
  const L = 1.6, H = 0.72, D = 0.8, LH = 0.55, LW = 0.28, maned = s > 0.8;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, Co);
  socks(legs, LW, LH, 0.08, 0xf7cd68);                               // light paws
  B(L, H, D, Co, 0, LH, 0, g);
  B(1.1, 0.1, D + P1 * 2, 0xf4c463, -0.05, LH - P1, 0, g);          // pale belly
  const h = grp(0.8, 1.0, 0, 0, 1, g);
  if (maned) {
    B(0.56, 1.04, 1.1, M, 0.08, -0.5, 0, h);                        // mane block round the face
    B(0.34, 0.62, 0.74, F, 0.46, -0.36, 0, h);                      // face: front x 0.63
  } else B(0.6, 0.62, 0.74, F, 0.33, -0.36, 0, h);                  // cub: the whole head is face
  B(0.14, 0.26, 0.42, Cr, 0.7, -0.4, 0, h);                         // muzzle
  B(0.03, 0.1, 0.18, K, 0.785, -0.24, 0, h);                        // nose
  B(0.03, 0.03, 0.14, K, 0.785, -0.34, 0, h);                       // mouth
  eyesFront(h, 0.63, -0.04, 0.18);
  pairZ(0.28, z => {
    B(0.12, 0.14, 0.14, F, maned ? 0.42 : 0.2, 0.26, z, h);         // ears
    B(0.02, 0.08, 0.08, M, maned ? 0.485 : 0.265, 0.28, z, h);
  });
  const [tail, tg] = tailGroup(g, -L / 2, LH + H - 0.1, -1.1);
  B(0.62, 0.09, 0.09, Co, -0.31, -0.045, 0, tg);
  B(0.16, 0.18, 0.18, M, -0.66, -0.09, 0, tg);                      // tuft
  return { g, head: h, legs, tail, legH: LH, s };
}

/* ── Brown bear ──────────────────────────────────────────────────── */
function bear(s = 1) {
  const g = grp(0, 0, 0, 0, s, null), Co = 0x8a5230, Mu = 0xc08a5c, Dk = 0x5e3620, K = 0x2a1d16;
  const L = 1.6, H = 0.86, D = 0.95, LH = 0.54, LW = 0.34;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, Co);
  socks(legs, LW, LH, 0.07, Dk);                                     // dark paws
  B(L, H, D, Co, 0, LH, 0, g);
  B(0.08, 0.1, 0.14, Co, -L / 2 - 0.04, LH + H - 0.24, 0, g);        // stub tail
  const h = grp(0.8, 1.06, 0, 0, 1, g);
  B(0.6, 0.62, 0.78, Co, 0.18, -0.42, 0, h);                        // head: front x 0.48
  B(0.16, 0.26, 0.38, Mu, 0.56, -0.44, 0, h);                       // muzzle
  B(0.03, 0.1, 0.18, K, 0.655, -0.28, 0, h);                        // nose
  eyesFront(h, 0.48, -0.1, 0.2);
  pairZ(0.28, z => { B(0.14, 0.16, 0.12, Co, 0.06, 0.2, z, h); B(0.02, 0.08, 0.06, Dk, 0.135, 0.23, z, h); });
  return { g, head: h, legs, legH: LH, s };
}















export default {
  lion,
};
