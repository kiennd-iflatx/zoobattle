/**
 * Voxel look (sample/animals.png) for the small and medium mammals and the farm animals:
 * sharp boxes, legs flush with the body corners, patterns painted on as thin proud patches (P1).
 * Each entry returns the same handles as the original model in species.js (head, legs, tail, plus
 * upper for the meerkat and spikes for the hedgehog), so the defs' pose code keeps working.
 */
import { B, grp, limb } from '../../engine/kit.js';
import { quadLegs, pairZ } from '../builders.js';
import { C } from '../config.js';

const P1 = 0.01;           // how far a painted patch stands proud of the face it sits on
const EYE = C.EYE;

/** Eyes on a face plane at x (the plane of the head's front face), optional white glint. */
function eyes(h, x, y, z, size = 0.05, shine = true) {
  pairZ(z, zz => {
    B(0.02, size, size, EYE, x + P1, y, zz, h);
    if (shine) B(0.02, size * 0.4, size * 0.4, 0xffffff, x + P1 * 2, y + size * 0.5, zz + (zz > 0 ? -1 : 1) * size * 0.2, h);
  });
}
/** Socks / hooves round the foot of every leg. */
const socks = (legs, LW, LH, h, c) => legs.forEach(l => B(LW + P1, h, LW + P1, c, 0, -LH, 0, l));
function topSpots(g, list, top, c) {
  list.forEach(([x, z, w = 0.07, d = w]) => B(w, 0.02, d, c, x, top - P1, z, g));
}
/** Tail: a pivot at the body's back (the bone the AI wags) with an inner group held at an angle. */
function tailGroup(g, x, y, rz) {
  const tail = grp(x, y, 0, 0, 1, g), tg = grp(0, 0, 0, 0, 1, tail);
  tg.rotation.z = rz;
  return { tail, tg };
}



function koala(s) {
  const g = grp(0, 0, 0, 0, s, null), Gr = 0x9aa0a6, Gd = 0x7d838a, W = 0xf0efea, K = 0x2b2b33;
  const L = 0.7, H = 0.6, D = 0.56, LH = 0.22, LW = 0.18;
  const legs = quadLegs(g, L / 2 - LW / 2, D / 2 - LW / 2, LW, LH, Gr);
  socks(legs, LW, LH, 0.06, Gd);
  B(L, H, D, Gr, 0, LH, 0, g);
  B(0.02, 0.32, 0.3, W, L / 2 + P1, LH + 0.08, 0, g);               // white chest
  B(0.16, 0.14, 0.02, W, -0.22, LH + 0.08, D / 2 + P1, g);          // white rump spots
  B(0.16, 0.14, 0.02, W, -0.22, LH + 0.08, -D / 2 - P1, g);
  const h = grp(0.36, 0.86, 0, 0, 1, g);
  B(0.46, 0.46, 0.54, Gr, 0.1, -0.2, 0, h);                         // head: front face x 0.33
  B(0.08, 0.18, 0.14, K, 0.37, -0.16, 0, h);                        // big dark nose
  B(0.02, 0.06, 0.24, W, 0.33 + P1, -0.2, 0, h);                    // white chin
  eyes(h, 0.33, 0.04, 0.15, 0.05);
  pairZ(0.33, z => {
    B(0.12, 0.24, 0.24, Gr, 0.0, 0.08, z, h);                       // big round ears sticking out
    B(0.02, 0.16, 0.16, W, 0.06 + P1, 0.12, z, h);                  // fluffy white insides
  });
  return { g, head: h, legs, tail: null, legH: LH, s };
}








/**
 * Meerkat. `upper` (the def's pose turns upper.rotation.z towards -0.9 while it stands) is a
 * hip joint carrying the front half: chest, front legs and head. It is turned half round (ry = π)
 * and the front half sits in an inner group turned back, so in the animal's own frame a z turn of
 * -0.9 REARS the chest up about the hips instead of tipping it forward.
 */
function meerkat(s) {
  const g = grp(0, 0, 0, 0, s, null), T = 0xcfa46a, Cr = 0xecd6a6, Dk = 0x4a3426, St = 0xa8804c;
  const LH = 0.2, LW = 0.07, D = 0.2, hipX = -0.1, hipY = LH + 0.1;
  const hind = [0.065, -0.065].map(z => limb(g, -0.185, z, LW, LH, T));
  B(0.2, 0.22, D, T, -0.12, LH, 0, g);                              // hind quarters
  [-0.07, -0.16].forEach(x => B(0.03, 0.07, D + P1 * 2, St, x, LH + 0.15 + P1, 0, g)); // bands over the back
  const upper = grp(hipX, hipY, 0, Math.PI, 1, g);
  const fr = grp(0, 0, 0, Math.PI, 1, upper);                       // front half, in the animal's own frame
  const base = grp(0, -hipY, 0, 0, 1, fr);                          // ground level under the chest
  const front = [0.065, -0.065].map(z => limb(base, 0.255, z, LW, LH, T));
  [...front, ...hind].forEach(l => B(LW + P1, 0.04, LW + P1, Dk, 0, -LH, 0, l)); // dark paws
  B(0.3, 0.2, D - 0.02, T, 0.14, -0.1, 0, fr);                      // chest: x -0.01..0.29 from the hips
  B(0.24, 0.02, 0.12, Cr, 0.15, -0.1 - P1, 0, fr);                  // pale belly (faces forward when it stands)
  B(0.02, 0.14, 0.12, Cr, 0.29 + P1, -0.09, 0, fr);                 // pale throat
  B(0.03, 0.07, D - 0.02 + P1 * 2, St, 0.05, 0.03 + P1, 0, fr);     // band
  const neck = grp(0.26, 0.08, 0, 0, 1, fr);
  neck.rotation.z = -0.3;                                           // nose a little down on all fours, so it looks out (not straight up) when it stands
  const h = grp(0, 0, 0, 0, 1, neck);
  B(0.16, 0.17, 0.17, T, 0.04, -0.04, 0, h);                        // head: front face x 0.12
  B(0.08, 0.07, 0.09, Cr, 0.16, -0.04, 0, h);                       // pointed snout
  B(0.03, 0.035, 0.05, Dk, 0.205, -0.0, 0, h);                      // nose
  pairZ(0.045, z => {
    B(0.02, 0.05, 0.045, Dk, 0.12 + P1, 0.04, z, h);                // dark eye patches
    B(0.02, 0.02, 0.02, 0xffffff, 0.12 + P1 * 2, 0.06, z, h);       // glint
  });
  pairZ(0.09, z => B(0.04, 0.04, 0.02, Dk, 0.02, 0.07, z, h));      // small dark ears
  const { tail, tg } = tailGroup(g, -0.22, LH + 0.16, 0.7);         // thin tail resting low behind
  B(0.34, 0.05, 0.05, T, -0.17, -0.025, 0, tg);
  B(0.08, 0.05 + P1 * 2, 0.05 + P1 * 2, Dk, -0.31, -0.025 - P1, 0, tg);
  return { g, head: h, legs: [front[0], front[1], hind[0], hind[1]], tail, legH: LH, s, upper };
}


/** Hedgehog. The def's pose scales `spikes` (1 → 1.3) while curled: the spiny block grows from its base. */
function hedgehog(s) {
  const g = grp(0, 0, 0, 0, s, null), Br = 0x5e3c24, Bl = 0x9a7450, Bd = 0x3e2a1c, Tn = 0xd8b482, K = 0x26272b;
  const LH = 0.1, LW = 0.07;
  const legs = quadLegs(g, 0.14, 0.12, LW, LH, Bd);
  B(0.36, 0.06, 0.3, Tn, 0.02, LH - 0.02, 0, g);                    // pale belly under the spines
  const spikes = grp(0, LH, 0, 0, 1, g);
  B(0.5, 0.32, 0.46, Br, -0.04, 0, 0, spikes);                      // spiny block
  B(0.4, 0.06, 0.36, Br, -0.06, 0.32, 0, spikes);                   // stepped top
  topSpots(spikes, [[0.06, 0.08, 0.08, 0.04], [-0.1, -0.1, 0.08, 0.04], [-0.2, 0.12, 0.06, 0.04], [0.04, -0.12, 0.06, 0.04]], 0.38, Bl);
  topSpots(spikes, [[-0.04, 0.02, 0.06, 0.04], [-0.18, -0.02, 0.06, 0.04]], 0.38, Bd);
  [[0.12, 0.22], [-0.04, 0.14], [-0.2, 0.24], [0.06, 0.06]].forEach(([x, y], i) =>
    pairZ(0.23 + P1, z => B(0.07, 0.03, 0.02, i % 2 ? Bd : Bl, x + (z > 0 ? 0 : -0.04), y, z, spikes))); // spine flecks
  B(0.02, 0.05, 0.08, Bl, -0.29 - P1, 0.2, 0.08, spikes);
  B(0.02, 0.05, 0.08, Bd, -0.29 - P1, 0.12, -0.06, spikes);
  const h = grp(0.2, 0.12, 0, 0, 1, g);
  B(0.16, 0.18, 0.26, Tn, 0.04, -0.04, 0, h);                       // face: front x 0.12
  B(0.08, 0.08, 0.1, Tn, 0.16, -0.04, 0, h);                        // pointed snout
  B(0.03, 0.04, 0.06, K, 0.215, -0.0, 0, h);                        // nose
  eyes(h, 0.12, 0.06, 0.07, 0.035);
  pairZ(0.13, z => B(0.04, 0.05, 0.04, Tn, 0.02, 0.12, z, h));      // little ears
  return { g, head: h, legs, legH: LH, s, spikes };
}




export default {
  koala,
};
