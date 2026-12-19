/**
 * Voxel look, set 3: a model redrawn to read at a glance in the card duel's camera (high, far), still the same handles
 * and pivots as the species' other models (head, legs, tail, trunk, ears, legH, s), so the zoo's own pose drives it.
 * Boxes only, all one toon material, a handful of merged parts (see engine/kit.js `B`).
 */
import { B, grp } from '../../engine/kit.js';
import { quadLegs, pairZ } from '../builders.js';
import { C } from '../config.js';

const P1 = 0.01; // how far a painted patch stands proud of its face

/** Elephant / calf (tusks only when s > 0.7): big pink-lined ears, ringed trunk, white up-curved tusks, dark round feet. */
function elephant(s) {
  const g = grp(0, 0, 0, 0, s, null), Gr = 0xb6b5c2, D = 0x9695a4, Dd = 0x777685, Tk = 0xfffaec, Pk = 0xf0a6b2, N = 0xe6e0d2;
  const L = 2.8, H = 1.5, DP = 1.56, LH = 1.05, LW = 0.6;
  const legs = quadLegs(g, L / 2 - LW / 2, DP / 2 - LW / 2, LW, LH, D);
  legs.forEach(l => {
    B(LW + P1 * 2, 0.26, LW + P1 * 2, Dd, 0, -LH, 0, l);                                   // dark round feet
    pairZ(0.15, z => B(0.02, 0.12, 0.14, N, LW / 2 + P1 * 3, -LH, z, l));                  // toenails
  });
  B(L, H, DP, Gr, 0, LH, 0, g);
  B(L - 0.3, 0.06, DP + P1 * 2, D, -0.1, LH - P1, 0, g);                                   // darker belly line
  B(L - 0.5, 0.22, DP + P1 * 2, D, 0, LH + H - 0.22, 0, g);                                // a darker back: the body has a top
  pairZ(DP / 2 + P1, z => [-0.7, 0.1, 0.9].forEach(x => B(0.07, 0.8, 0.02, D, x, LH + 0.3, z, g))); // skin folds
  const h = grp(L / 2, 1.95, 0, 0, 1.25, g);                                                  // the head held high
  B(1.0, 1.25, 1.32, Gr, 0.45, -0.5, 0, h);                                                // head: front x 0.95
  B(0.5, 0.3, 1.0, Gr, 0.3, 0.3, 0, h);                                                    // forehead dome
  B(0.4, 0.08, 1.32 + P1 * 2, D, 0.55, 0.67 + P1, 0, h);                                   // brow
  // ears: a flap pivots at the head's side (the pose swings rotation.y), a fixed flare outwards inside it
  const ears = [0.66, -0.66].map(z => {
    const sg = Math.sign(z), e = grp(0.55, 0.5, z, 0, 1, h), f = grp(0, 0, 0, sg * 0.85, 1, e);
    B(1.2, 1.9, 0.14, D, -0.6, -1.05, 0, f);
    B(0.96, 1.56, 0.02, Pk, -0.6, -1.0, sg * 0.08, f);                                     // the pink inside, facing out
    B(1.2, 0.16, 0.16, Dd, -0.6, 0.85, 0, f);                                              // rim
    return e;
  });
  pairZ(0.5, z => {
    B(0.02, 0.14, 0.11, C.EYE, 0.955, 0.1, z, h);
    B(0.02, 0.04, 0.04, 0xffffff, 0.962, 0.18, z + (z > 0 ? -0.03 : 0.03), h);
  });
  pairZ(0.665, z => {                                                                      // eyes on the head's sides: seen in 3/4
    B(0.2, 0.2, 0.02, 0xffffff, 0.62, 0.1, z, h);
    B(0.11, 0.13, 0.03, C.EYE, 0.66, 0.09, z, h);
  });
  const trunk = grp(0.95, -0.12, 0, 0, 1, h);
  B(0.5, 0.55, 0.52, Gr, 0, -0.5, 0, trunk);
  B(0.42, 0.5, 0.44, Gr, 0.06, -0.95, 0, trunk);
  B(0.36, 0.34, 0.38, Gr, 0.2, -1.22, 0, trunk);
  B(0.32, 0.5, 0.34, Gr, 0.45, -1.1, 0, trunk);                                            // the tip swings forward and up
  B(0.3, 0.2, 0.32, Gr, 0.62, -0.7, 0, trunk);
  [-0.3, -0.62, -0.95].forEach((y, i) => B(0.5 - i * 0.05 + P1 * 2, 0.05, 0.52 - i * 0.05 + P1 * 2, Dd, 0.03 * i, y, 0, trunk)); // rings
  if (s > 0.7) pairZ(0.34, z => {
    B(0.6, 0.16, 0.16, Tk, 1.2, -0.5, z, h);                                               // tusk forward…
    B(0.16, 0.34, 0.16, Tk, 1.46, -0.34, z, h);                                            // …and its tip up
  });
  const tail = grp(-L / 2, LH + H - 0.3, 0, 0, 1, g);
  B(0.08, 0.66, 0.08, Gr, -0.04, -0.66, 0, tail);
  B(0.14, 0.2, 0.14, Dd, -0.04, -0.82, 0, tail);                                           // tuft
  return { g, head: h, legs, tail, trunk, ears, legH: LH, s };
}

export default { elephant };
