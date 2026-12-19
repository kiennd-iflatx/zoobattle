// v5 redraws (birds), listed after v4-redo so they win: species-voxel.js. Each model returns the handles the species' pose
// code expects (the same names and pivots as the model it replaces). Drawn after the in-game audit
// (scripts/qa/creature-ingame.mjs): the yard shows a bird from every side, so each side needs its own colour patches.
import { B, grp, limb } from '../../engine/kit.js';
import { pairZ } from '../builders.js';
import { C } from '../config.js';
import { T } from './vkit.js';

const P1 = 0.01;          // how far a painted patch stands proud of the face it sits on
const EYE = C.EYE, W = 0xf4f3ef, SHINE = 0xffffff;

/** Two wing groups at (x, y, ±z); draw(w, side) adds the boxes, side = +1 / -1 along z (flapWings reads userData.side). */
function wingPair(g, x, y, z, draw) {
  return [z, -z].map((zz, i) => {
    const w = grp(x, y, zz, 0, 1, g), side = i ? -1 : 1;
    w.userData.side = side;
    draw(w, side);
    return w;
  });
}

export default {
  penguin: s => {
    const g = grp(0, 0, 0, 0, s, null), O = 0xf29a2a, LH = 0.1;
    const Back = 0x5b7290, Cap = 0x3e4d63, Edge = 0x9db0c8, Yel = 0xf2c34a;
    const legs = [0.12, -0.12].map(z => {
      const l = limb(g, 0.04, z, 0.12, LH, O);
      B(0.3, 0.05, 0.19, O, 0.1, -LH, 0, l);                             // big flat feet sticking forward
      return l;
    });
    B(0.4, 0.72, 0.48, Back, 0, LH, 0, g);                               // slate back and sides
    B(0.26, 0.66, 0.5, W, 0.09, LH + 0.02, 0, g);                        // white belly, wraps round both flanks
    B(0.4, 0.12, 0.485, Cap, -0.002, 0.7, 0, g);                         // dark shoulder band across the back
    B(0.02, 0.66, 0.5, W, 0.2 + P1 * 2, LH + 0.02, 0, g);                // belly front
    const h = grp(0, 0.82, 0, 0, 1, g);
    B(0.4, 0.34, 0.48, Cap, 0, 0, 0, h);                                 // head: dark cap and back of the head
    B(0.24, 0.26, 0.5, W, 0.09, 0, 0, h);                                // white face, wraps round the cheeks
    B(0.42, 0.1, 0.49, Yel, -0.05, -0.02, 0, h);                         // yellow neck band, seen from the sides
    B(0.4, 0.1, 0.5, Cap, 0, 0.24, 0, h);                                // black crown over the white face
    pairZ(0.25 + P1, z => {
      B(0.07, 0.07, 0.02, EYE, 0.12, 0.13, z, h);                        // side eyes on the cheeks
      B(0.03, 0.03, 0.02, SHINE, 0.135, 0.155, z + Math.sign(z) * P1, h);
    });
    T(0.18, 0.1, 0.2, O, 0.28, 0.04, 0, h, { th: 0.6, td: 0.6, top: true });  // beak, thinner at the tip
    const wings = [-0.245, 0.245].map(z => {
      const w = grp(-0.03, 0.76, z, 0, 1, g);
      T(0.22, 0.5, 0.05, Back, 0, -0.5, 0, w, { ax: '-y', tw: 0.5 });    // flipper, narrow at the tip
      B(0.03, 0.46, 0.056, Edge, 0.1, -0.5, 0, w);                       // light front edge of the flipper
      return w;
    });
    return { g, head: h, legs, wings, legH: LH, s };
  },

  ostrich: s => {
    const g = grp(0, 0, 0, 0, s, null);
    const K = 0x3a332b, Pk = 0xe3a58f, Toe = 0x6b5a4c, Beak = 0xe8c070, LH = 0.9;
    const legs = [0.11, -0.11].map(z => {
      const l = limb(g, 0, z, 0.07, LH, Pk);
      B(0.22, 0.05, 0.13, Toe, 0.07, -LH, 0, l);                         // two-toed foot on the ground
      B(0.12, 0.3, 0.12, Pk, 0.01, -0.55, 0, l);                         // thick thigh
      return l;
    });
    B(0.62, 0.5, 0.52, K, 0, LH + 0.02, 0, g);                           // black body
    pairZ(0.28, z => B(0.4, 0.34, 0.06, W, -0.02, 1.0, z, g));           // white wing plumes on the flanks
    B(0.3, 0.36, 0.44, W, -0.42, 1.04, 0, g);                            // white tail plume
    B(0.2, 0.3, 0.36, 0x2b261f, -0.6, 1.0, 0, g);                        // dark plume tip
    B(0.3, 0.2, 0.3, Pk, 0.3, 1.2, 0, g);                                // base of the neck, bare pink skin
    const h = grp(0.24, 1.3, 0, 0, 1, g);
    B(0.11, 0.72, 0.11, Pk, 0.02, -0.1, 0, h).rotation.z = -0.08;        // long neck
    B(0.22, 0.2, 0.2, Pk, 0.1, 0.56, 0, h);                              // small head
    B(0.14, 0.09, 0.14, Beak, 0.25, 0.53, 0, h);                         // flat beak
    pairZ(0.105, z => {
      B(0.08, 0.08, 0.02, W, 0.12, 0.62, z, h);                          // big eye: white, black pupil, lashes
      B(0.04, 0.05, 0.02, EYE, 0.135, 0.625, z + Math.sign(z) * P1, h);
      B(0.1, 0.025, 0.02, EYE, 0.11, 0.685, z, h);
    });
    B(0.08, 0.08, 0.1, K, -0.02, 0.69, 0, h);                            // head tuft
    return { g, head: h, legs, legH: LH, s };
  },

  eagle: s => {
    const g = grp(0, 0, 0, 0, s, null);
    const Bo = 0x5a4432, Lt = 0x8b6a45, Dk = 0x372a1d, Wh = 0xf2efe6, Ye = 0xf2c335;
    B(0.5, 0.3, 0.26, Bo, 0, 0, 0, g);                                   // body
    B(0.22, 0.2, 0.28, Lt, 0.1, 0.02, 0, g);                             // light breast, seen from the sides
    B(0.3, 0.12, 0.3, Wh, -0.4, 0.02, 0, g);                             // white tail fan
    B(0.14, 0.06, 0.34, Dk, -0.56, 0.04, 0, g);                          // dark tail tip band
    pairZ(0.07, z => {
      B(0.04, 0.12, 0.04, Ye, 0.05, -0.12, z, g);                        // yellow talons tucked under the belly
      B(0.1, 0.03, 0.06, Ye, 0.08, -0.12, z, g);
    });
    const h = grp(0.26, 0.2, 0, 0, 1, g);
    B(0.22, 0.2, 0.2, Wh, 0.02, 0, 0, h);                                // white head
    T(0.14, 0.1, 0.1, Ye, 0.17, -0.04, 0, h, { th: 0.7, td: 0.7, top: true }).rotation.z = -0.25; // hooked yellow beak
    B(0.06, 0.04, 0.1, Dk, 0.14, -0.08, 0, h);                           // dark beak tip
    pairZ(0.101, z => {
      B(0.06, 0.05, 0.02, Dk, 0.07, 0.07, z, h);                         // stern brow over the eye
      B(0.04, 0.04, 0.02, Ye, 0.08, 0.03, z, h);
      B(0.02, 0.02, 0.02, EYE, 0.09, 0.03, z + Math.sign(z) * P1, h);
    });
    const wings = wingPair(g, 0, 0.1, 0.12, (w, sd) => {
      B(0.3, 0.05, 0.4, Bo, 0, 0, sd * 0.2, w);                          // inner wing
      B(0.3, 0.05, 0.2, Dk, 0, 0, sd * 0.5, w);                          // dark primaries at the tip
      B(0.12, 0.052, 0.4, Lt, -0.09, 0.002, sd * 0.2, w);                // light covert stripe
    });
    return { g, head: h, legs: [], wings, legH: 0, s };
  },

  swan: s => {
    const g = grp(0, 0, 0, 0, s, null);
    const Gy = 0xd5dde8, Bk = 0x2a2a2f, Or = 0xe8893c, LH = 0.4;
    const legs = [0.09, -0.09].map(z => {
      const l = limb(g, -0.05, z, 0.05, LH, Bk);
      B(0.2, 0.04, 0.14, Bk, 0.06, -LH, 0, l);                           // webbed foot
      return l;
    });
    B(0.72, 0.4, 0.42, W, 0, LH - 0.02, 0, g);                           // body
    pairZ(0.215, z => {
      B(0.5, 0.26, 0.03, Gy, -0.06, LH + 0.1, z, g);                     // folded wing, bluish-grey shade
      B(0.24, 0.06, 0.04, W, -0.2, LH + 0.12, z, g);                     // wing feather edge
    });
    B(0.22, 0.14, 0.3, W, -0.42, LH + 0.1, 0, g);                        // tail tip, lifted
    B(0.3, 0.05, 0.44, Gy, 0.0, LH + 0.19, 0, g);                        // grey back shade
    const h = grp(0.3, 0.72, 0, 0, 1, g);
    B(0.1, 0.34, 0.12, W, 0.0, -0.04, 0, h).rotation.z = -0.25;          // neck, lower part leaning forward
    B(0.11, 0.3, 0.12, W, 0.065, 0.26, 0, h);                            // neck, upright upper part
    B(0.22, 0.15, 0.15, W, 0.15, 0.52, 0, h);                            // head
    B(0.14, 0.08, 0.1, Or, 0.29, 0.5, 0, h);                             // orange bill
    B(0.05, 0.05, 0.08, Bk, 0.255, 0.585, 0, h);                         // black knob
    B(0.07, 0.07, 0.16, Bk, 0.23, 0.54, 0, h);                           // black face mask
    pairZ(0.076, z => B(0.04, 0.04, 0.02, SHINE, 0.17, 0.585, z, h));    // eye shine on the mask
    return { g, head: h, legs, legH: LH, s };
  },
};
