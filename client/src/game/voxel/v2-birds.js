import { B, grp, limb } from '../../engine/kit.js';
import { pairZ } from '../builders.js';
import { C } from '../config.js';
import { T } from './vkit.js';

const P1 = 0.01;          // how far a painted patch stands proud of the face it sits on
const EYE = C.EYE;
const K = 0x26272b, W = 0xf4f3ef, SHINE = 0xffffff;



/** Two wing groups at (x, y, ±z) for flapWings; draw(w, side) adds the boxes, side = +1 / -1 along z. */
function wingPair(g, x, y, z, draw) {
  return [z, -z].map((zz, i) => {
    const w = grp(x, y, zz, 0, 1, g), side = i ? -1 : 1;
    w.userData.side = side;
    draw(w, side);
    return w;
  });
}

/** Side eyes on a head: a dark box on the side face at |z| = half (optionally on a coloured patch). */
function sideEyes(h, x, y, half, size, ring, ringSize) {
  pairZ(half + P1, z => {
    const o = Math.sign(z) * P1;
    if (ring) B(ringSize, ringSize, 0.02, ring, x, y - (ringSize - size) / 2, z, h);
    B(size, size, 0.02, EYE, x, y, z + (ring ? o : 0), h);
  });
}
/** Eyes on a front face at x, pair at ±z, with a one-pixel shine. */
function frontEyes(h, x, y, z, w, ht) {
  pairZ(z, zz => {
    B(0.02, ht, w, EYE, x + P1, y, zz, h);
    B(0.02, ht * 0.35, w * 0.35, SHINE, x + P1 * 2, y + ht * 0.6, zz - Math.sign(zz) * w * 0.25, h);
  });
}

export default {
  penguin: s => {
    const g = grp(0, 0, 0, 0, s, null), O = 0xf29a2a, LH = 0.1;
    const legs = [0.12, -0.12].map(z => {
      const l = limb(g, 0.04, z, 0.12, LH, O);
      B(0.24, 0.05, 0.15, O, 0.07, -LH, 0, l);                         // flat feet sticking forward
      return l;
    });
    B(0.4, 0.72, 0.48, K, 0, LH, 0, g);                                // body: front x 0.2, z ±0.24, top 0.82
    B(0.02, 0.72, 0.48, W, 0.2 + P1, LH, 0, g);                        // white front
    const h = grp(0, 0.82, 0, 0, 1, g);
    B(0.4, 0.34, 0.48, K, 0, 0, 0, h);                                 // head, flush with the body: top 1.16
    B(0.02, 0.27, 0.48, W, 0.2 + P1, 0, 0, h);                         // white face up to the black cap
    frontEyes(h, 0.2 + P1, 0.15, 0.14, 0.055, 0.075);
    T(0.16, 0.1, 0.2, O, 0.28, 0.04, 0, h, { th: 0.6, td: 0.6, top: true });  // beak, thinner at the tip
    // wings[0] on -z so the pose's (i ? -1 : 1) swing opens both flippers outward
    const wings = [-0.245, 0.245].map(z => {
      const w = grp(-0.03, 0.76, z, 0, 1, g);
      T(0.22, 0.5, 0.05, K, 0, -0.5, 0, w, { ax: '-y', tw: 0.5 });     // flipper, narrow at the tip
      return w;
    });
    return { g, head: h, legs, wings, legH: LH, s };
  },
  toucan: s => {
    const g = grp(0, 0, 0, 0, s, null), Ye = 0xf6d24a, O = 0xf0882a, R = 0xd8483c, Bu = 0x4fb0e6;
    T(0.44, 0.3, 0.26, K, 0, 0, 0, g, { ax: '-x', th: 0.7, td: 0.75, top: true }); // body, thinner at the rump
    B(0.02, 0.2, 0.22, Ye, 0.22 + P1, 0.08, 0, g);                     // yellow bib
    B(0.08, 0.04, 0.14, R, -0.2, 0.04, 0, g);                          // red under the tail
    T(0.3, 0.07, 0.16, K, -0.36, 0.16, 0, g, { ax: '-x', th: 0.7, td: 0.7, top: true }); // tail
    pairZ(0.06, z => B(0.08, 0.04, 0.05, 0x4a6ab0, 0.05, -0.04, z, g)); // tucked blue feet
    const h = grp(0.18, 0.24, 0, 0, 1, g);
    B(0.26, 0.24, 0.26, K, 0.01, -0.02, 0, h);                         // head: front x 0.14, z ±0.13
    B(0.02, 0.1, 0.22, Ye, 0.14 + P1, -0.02, 0, h);                    // yellow throat
    pairZ(0.13 + P1, z => B(0.1, 0.09, 0.02, Ye, 0.08, -0.02, z, h));  // yellow cheeks
    sideEyes(h, 0.06, 0.12, 0.13, 0.04, Bu, 0.08);                     // eyes in blue skin
    T(0.24, 0.17, 0.15, O, 0.26, 0.0, 0, h, { th: 0.8, td: 0.85, top: true }); // big beak, base
    T(0.14, 0.136, 0.128, O, 0.45, 0.034, 0, h, { th: 0.5, td: 0.6, top: true }); // …tapering to the tip
    B(0.2, 0.025, 0.08, Ye, 0.24, 0.16, 0, h);                         // yellow ridge on top
    B(0.06, 0.07, 0.08, R, 0.49, 0.1, 0, h);                           // red tip
    const wings = wingPair(g, -0.02, 0.24, 0.13, (w, sd) => {
      B(0.28, 0.05, 0.26, K, 0, 0, sd * 0.13, w);
      B(0.18, 0.05, 0.12, 0x34363c, -0.05, 0, sd * 0.32, w);           // stepped wing tip
    });
    return { g, head: h, legs: [], wings, legH: 0, s };
  },
  owl: s => {
    const g = grp(0, 0, 0, 0, s, null), Co = 0x6c4428, Dk = 0x50321c, Cr = 0xb88c5a, Y = 0xf2c335, O = 0xef8a2a, Sp = 0x7a5232;
    B(0.44, 0.52, 0.44, Co, 0, 0.08, 0, g);                            // body: front x 0.22, z ±0.22, top 0.6
    B(0.02, 0.44, 0.36, Cr, 0.22 + P1, 0.12, 0, g);                    // pale belly
    [[0.48, -0.08], [0.48, 0.08], [0.38, 0], [0.28, -0.09], [0.28, 0.09], [0.18, 0]].forEach(([y, z]) =>
      B(0.02, 0.05, 0.05, Sp, 0.22 + P1 * 2, y, z, g));                // belly spots
    pairZ(0.09, z => B(0.14, 0.08, 0.1, O, 0.12, 0, z, g));            // orange feet
    const h = grp(0, 0.6, 0, 0, 1, g);
    B(0.44, 0.36, 0.44, Co, 0, 0, 0, h);                               // head flush on the body: top 0.96
    B(0.02, 0.1, 0.36, Cr, 0.22 + P1, 0, 0, h);                        // pale chin
    B(0.02, 0.2, 0.44, W, 0.22 + P1, 0.1, 0, h);                       // white band across the face
    pairZ(0.1, z => {
      B(0.02, 0.15, 0.15, Y, 0.22 + P1 * 2, 0.125, z, h);              // big yellow eyes
      B(0.02, 0.07, 0.07, EYE, 0.22 + P1 * 3, 0.165, z, h);
    });
    T(0.07, 0.11, 0.08, O, 0.255, 0.03, 0, h, { ax: '-y', tw: 0.4, td: 0.5 }); // beak, pointed down
    pairZ(0.17, z => B(0.1, 0.08, 0.1, Dk, -0.12, 0.36, z, h));        // ear tufts
    const wings = wingPair(g, -0.02, 0.56, 0.22, (w, sd) => {
      B(0.34, 0.06, 0.46, Dk, 0, 0, sd * 0.23, w);
      [0.2, 0.36].forEach(zz => B(0.34 + P1 * 2, 0.06 + P1 * 2, 0.04, 0x553620, 0, -P1, sd * zz, w)); // dark bars
    });
    return { g, head: h, legs: [], wings, legH: 0, s };
  },
};
