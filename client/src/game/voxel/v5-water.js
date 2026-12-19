/**
 * v5 water animals, redrawn after the in-game audit (scripts/qa/creature-ingame.mjs): the owner sees the yard from above at
 * any heading, so every side carries its own colour patches (belly line, eye ring, fin edges, tusks, spots), not only the front.
 * Same handles and pivots as the models they replace (head, fin, flippers, arms), so the species' pose code is unchanged.
 */
import { B, grp } from '../../engine/kit.js';
import { pairZ } from '../builders.js';
import { C } from '../config.js';
import { T } from './vkit.js';
import { fishBody } from '../species.js';

const P1 = 0.01, HP = Math.PI / 2;
const EYE = C.EYE, W = 0xf4f3ef, K = 0x26272b;

/** A flat fin pointing out to side sd, swept back by `back` rad, narrowing to its tip. */
const sideFin = (p, len, h, d, color, x, y, z, sd, back, o = {}) =>
  T(len, h, d, color, x, y, z, p, { ax: 'x', td: o.td ?? 0.45, th: o.th ?? 1, ry: -sd * (HP + back), rx: o.rx || 0 });

/** Eye on a side face at z = ±zf: dark block with one white pixel. */
const sideEye = (h, x, y, zf, size = 0.07) => pairZ(zf, z => {
  B(size * 0.9, size, 0.03, EYE, x, y, z, h);
  B(size * 0.35, size * 0.35, 0.03, W, x + size * 0.2, y + size * 0.6, z + Math.sign(z) * 0.005, h);
});

function dolphin(s) {
  // blue-grey back, white belly up to a level line, pale beak, dark fins and flukes, an eye on a pale cheek patch
  const g = grp(0, 0, 0, 0, s, null), Ct = 0x5a8fc6, Cd = 0x3d5f8c, Wb = 0xf2f6f8, Cb = 0xc8dcea;
  B(0.9, 0.27, 0.46, Ct, -0.1, 0, 0, g);                              // back: y 0..0.27
  B(0.9, 0.25, 0.46, Wb, -0.1, -0.25, 0, g);                          // belly: y -0.25..0
  T(0.34, 0.3, 0.06, Cd, -0.12, 0.27, 0, g, { ax: 'y', tw: 0.3, dx: -0.1 }); // dorsal fin
  pairZ(1, sd => sideFin(g, 0.36, 0.05, 0.2, Cd, 0.22, -0.2, sd * 0.25, sd, 0.6, { td: 0.5 })); // flippers
  const head = grp(0.35, 0, 0, 0, 1, g);
  T(0.4, 0.27, 0.46, Ct, 0.2, 0, 0, head, { th: 0.8, td: 0.8, bot: true }); // melon
  T(0.4, 0.25, 0.46, Wb, 0.2, -0.25, 0, head, { th: 0.7, td: 0.7, top: true });
  B(0.26, 0.09, 0.16, Cb, 0.5, -0.07, 0, head);                       // pale beak
  B(0.26, 0.03, 0.17, 0xd27a82, 0.5, -0.1, 0, head);                  // pink mouth line
  B(0.04, 0.04, 0.05, K, 0.64, -0.01, 0, head);                       // nose
  pairZ(0.23, z => { B(0.16, 0.12, 0.02, Cb, 0.12, 0.0, z, head); });  // pale cheek patch
  sideEye(head, 0.14, 0.05, 0.24, 0.06);
  const fin = grp(-0.55, 0, 0, 0, 1, g);
  T(0.5, 0.27, 0.46, Ct, -0.25, 0, 0, fin, { ax: '-x', th: 0.55, td: 0.5, bot: true }); // rear narrows
  T(0.5, 0.25, 0.46, Wb, -0.25, -0.25, 0, fin, { ax: '-x', th: 0.45, td: 0.5, top: true });
  B(0.16, 0.14, 0.14, Ct, -0.58, -0.1, 0, fin);                       // tail stock
  pairZ(0.2, z => B(0.26, 0.05, 0.28, Cd, -0.72, -0.08, z, fin).rotation.y = -Math.sign(z) * 0.35); // flukes
  return { g, head, legs: [], fin, legH: 0, s };
}

function clownfish(s) {
  // orange body with three white bands outlined in black, dark-edged fins, a big white-ringed eye
  const g = grp(0, 0, 0, 0, s, null), O = 0xf08a2e, Wh = 0xf6f4ee, Bk = 0x2b2b33;
  B(0.3, 0.2, 0.1, O, 0, -0.1, 0, g);
  [[0.07, 0.05], [-0.05, 0.05], [-0.14, 0.035]].forEach(([x, w]) => {
    B(w + 0.022, 0.204, 0.104, Bk, x, -0.102, 0, g);                  // black outline
    B(w, 0.208, 0.108, Wh, x, -0.104, 0, g);                          // white band
  });
  T(0.2, 0.05, 0.03, Bk, -0.02, 0.1, 0, g, { ax: 'y', tw: 0.5, dx: -0.03 }); // dorsal fin, dark
  pairZ(0.07, z => B(0.08, 0.07, 0.02, O, 0.02, -0.19, z, g));        // pectoral fins
  const head = grp(0.15, 0, 0, 0, 1, g);
  B(0.07, 0.12, 0.09, O, 0.03, -0.12, 0, head);                       // snout
  pairZ(0.052, z => { B(0.04, 0.06, 0.02, Wh, 0.0, -0.01, z, head); B(0.025, 0.04, 0.025, Bk, 0.005, -0.01, z, head); });
  const fin = grp(-0.15, 0, 0, 0, 1, g);
  B(0.08, 0.1, 0.04, O, -0.04, -0.15, 0, fin);                        // tail stock
  B(0.07, 0.19, 0.05, Bk, -0.1, -0.195, 0, fin);                      // black-edged tail
  B(0.05, 0.15, 0.052, O, -0.085, -0.175, 0, fin);
  return { g, head, legs: [], fin, legH: 0, s };
}

function walrus(s) {
  // brown back, pale belly, a pink-cream whisker pad with dark dots, long white tusks, dark flippers lying on the ground
  const g = grp(0, 0, 0, 0, s, null), Bk = 0x5a3822, Bl = 0x98623a, Pl = 0xdcb88c, Fl = 0x4a301e, Tu = 0xf1ead8;
  B(1.2, 0.34, 0.66, Bl, -0.05, 0.28, 0, g);                          // back
  B(1.2 + P1, 0.28, 0.66 + P1 * 2, Pl, -0.05, 0.0 + 0.04, 0, g);      // pale belly
  B(0.8, 0.05, 0.5, Bk, -0.1, 0.62, 0, g);                            // darker saddle on top
  B(0.5, 0.3, 0.44, Bl, -0.78, 0.06, 0, g);                           // rear taper
  pairZ(0.2, z => B(0.34, 0.06, 0.26, Fl, -1.08, 0.0, z, g).rotation.y = -Math.sign(z) * 0.3); // tail flippers, on the ground
  pairZ(0.36, z => B(0.34, 0.07, 0.2, Fl, 0.22, 0.0, z, g).rotation.y = Math.sign(z) * 0.5);   // front flippers, out and flat
  [-0.3, 0.05, 0.4].forEach(x => pairZ(0.335, z => B(0.14, 0.02, 0.01, Bk, x, 0.5, z, g)));      // skin folds
  const h = grp(0.58, 0.4, 0, 0, 1, g);
  B(0.44, 0.46, 0.5, Bk, 0.14, -0.06, 0, h);                          // darker head
  B(0.3, 0.2, 0.52, Pl, 0.38, -0.16, 0, h);                           // whisker pad: wide
  [-0.14, 0, 0.14].forEach(z => [0.0, 0.07].forEach(dx => B(0.02, 0.025, 0.025, Bk, 0.535, -0.12 + dx, z, h))); // whisker dots
  B(0.04, 0.07, 0.1, K, 0.535, -0.04, 0, h);                          // nose
  pairZ(0.13, z => B(0.07, 0.38, 0.07, Tu, 0.46, -0.42, z, h));        // long tusks
  pairZ(0.26, z => { B(0.1, 0.1, 0.03, W, 0.3, 0.1, z, h); B(0.06, 0.07, 0.035, EYE, 0.32, 0.1, z, h); });
  return { g, head: h, legs: [], legH: 0, s };
}

function seal(s) {
  // grey-blue back with dark spots, pale belly, pale muzzle, big dark eyes, dark flippers on the ground
  const g = grp(0, 0, 0, 0, s, null), G1 = 0x6f8ca8, G2 = 0xeef0ee, Gd = 0x3e4f63, Fl = 0x465a70;
  const seg = [[0.42, 0.44, 0.5, 0.22], [0.36, 0.36, 0.46, -0.17], [0.32, 0.27, 0.4, -0.51], [0.28, 0.18, 0.32, -0.81], [0.18, 0.1, 0.24, -1.04]];
  seg.forEach(([w, h, d, x]) => {
    B(w, h, d, G1, x, 0, 0, g);
    B(w + P1, h * 0.3, d + P1 * 2, G2, x, 0, 0, g);                   // pale belly all along
  });
  [[0.12, 0.44, 0.1], [-0.15, 0.36, -0.15], [-0.45, 0.27, 0.12], [-0.4, 0.27, -0.14], [-0.8, 0.18, 0.0]].forEach(([x, y, z]) =>
    B(0.1, 0.02, 0.09, Gd, x, y, z, g));                              // dark spots on the back (y: the top of the segment under it)
  pairZ(1, sd => sideFin(g, 0.4, 0.05, 0.22, Fl, -1.25, 0.02, sd * 0.13, sd, 1.0, { td: 0.6 })); // tail flippers
  const flippers = [0.25, -0.25].map(z => {
    const sd = z > 0 ? 1 : -1, f = grp(0.24, 0.04, z, 0, 1, g);
    sideFin(f, 0.44, 0.05, 0.24, Fl, -0.08, -0.04, sd * 0.18, sd, 0.5, { td: 0.6 });
    return f;
  });
  const head = grp(0.28, 0.44, 0, 0, 1, g);
  B(0.34, 0.34, 0.38, G1, 0.0, 0.0, 0, head);
  B(0.2, 0.1, 0.38 + P1 * 2, G2, 0.08, 0.0, 0, head);                // pale chin
  B(0.12, 0.16, 0.26, G2, 0.22, 0.0, 0, head);                        // pale muzzle
  B(0.04, 0.06, 0.1, K, 0.285, 0.1, 0, head);                         // nose
  pairZ(0.07, z => [0, 0.05].forEach(dx => B(0.02, 0.02, 0.02, Gd, 0.285, 0.05 + dx * 0.4, z, head))); // whisker dots
  pairZ(0.2, z => {                                                   // big eyes on the sides of the head
    B(0.1, 0.1, 0.03, EYE, 0.07, 0.19, z, head);
    B(0.035, 0.035, 0.035, W, 0.09, 0.25, z, head);
  });
  return { g, head, legs: [], legH: 0, s, flippers };
}

function starfish(s) {
  // red-orange star seen from above: a light ridge down every arm, dark dots along it, a pale centre
  const g = grp(0, 0, 0, 0, s, null), O = 0xd2482a, L = 0xf2a45a, Dt = 0x5e1f12, Cr = 0xf6d9a8;
  B(0.3, 0.12, 0.3, O, 0, 0, 0, g);
  B(0.2, 0.03, 0.2, L, 0, 0.12, 0, g);
  B(0.07, 0.025, 0.07, Cr, 0, 0.15, 0, g);
  const arms = [];
  for (let i = 0; i < 5; i++) {
    const pivot = grp(0, 0.06, 0, (i / 5) * Math.PI * 2, 1, g);
    const arm = grp(0.12, 0, 0, 0, 1, pivot);
    T(0.36, 0.12, 0.24, O, 0.15, -0.06, 0, arm, { th: 0.55, td: 0.35, bot: true });
    B(0.3, 0.012, 0.07, L, 0.17, 0.056, 0, arm);                      // light ridge
    [0.08, 0.2, 0.3].forEach(x => B(0.04, 0.014, 0.04, Dt, x, 0.062, 0, arm)); // dark dots
    arms.push(arm);
  }
  return { g, head: grp(0.1, 0.05, 0, 0, 1, g), legs: [], legH: 0, s, arms };
}

function otter(s) {
  // dark brown back and legs, cream face, throat and belly, a darker tail, paws on the ground
  const g = grp(0, 0, 0, 0, s, null), Br = 0x7a4f2c, Dk = 0x4e301a, Bl = 0xe6c99a;
  B(0.84, 0.3, 0.3, Br, -0.02, -0.16, 0, g);                          // long body
  B(0.84 + P1, 0.12, 0.3 + P1 * 2, Bl, -0.02, -0.16, 0, g);           // cream belly along the whole body
  B(0.5, 0.04, 0.16, Dk, -0.1, 0.14, 0, g);                           // darker stripe down the back
  const head = grp(0.4, -0.06, 0, 0, 1, g);
  B(0.26, 0.24, 0.28, Br, 0.11, -0.08, 0, head);
  B(0.26 + P1, 0.12, 0.28 + P1 * 2, Bl, 0.11, -0.08, 0, head);        // cream cheeks and throat all round
  B(0.02, 0.12, 0.26, Bl, 0.24 + P1, -0.08, 0, head);
  B(0.1, 0.11, 0.18, Bl, 0.29, -0.08, 0, head);                       // muzzle
  B(0.03, 0.05, 0.1, K, 0.345, -0.01, 0, head);                       // nose
  pairZ(0.145, z => { B(0.07, 0.07, 0.02, W, 0.12, 0.05, z, head); B(0.04, 0.05, 0.025, EYE, 0.14, 0.05, z, head); }); // eyes on the sides
  pairZ(0.12, z => B(0.06, 0.06, 0.05, Dk, 0.02, 0.16, z, head));     // dark ears
  pairZ(0.1, z => [0.26, -0.3].forEach(x => B(0.1, 0.08, 0.08, Dk, x, -0.22, z, g))); // dark paws
  const fin = grp(-0.44, -0.08, 0, 0, 1, g);
  B(0.18, 0.14, 0.16, Br, -0.09, -0.08, 0, fin);
  B(0.16, 0.1, 0.12, Dk, -0.26, -0.07, 0, fin);
  B(0.12, 0.07, 0.08, Dk, -0.4, -0.06, 0, fin);
  return { g, head, legs: [], fin, legH: 0, s };
}

function narwhal(s) {
  // blue-grey with a cream belly and dark blue mottling, a long cream spiral tusk
  return fishBody(s, {
    color: 0x7c98b8, belly: 0xf0ece0, body: [1.5, 0.56, 0.52], snout: [0.3, 0.38, 0.44], tailLen: 0.42, tailColor: 0x546e8c, flukes: true,
    build(g, head) {
      [[0.4, 0.12], [0.1, -0.14], [-0.2, 0.1], [-0.45, -0.08], [0.25, -0.02], [-0.6, 0.12]]
        .forEach(([x, z]) => B(0.14, 0.02, 0.12, 0x3f5470, x, 0.28, z, g));
      pairZ(0.3, z => B(0.28, 0.04, 0.22, 0x546e8c, 0.4, -0.22, z, g));
      pairZ(0.265, z => { B(0.12, 0.12, 0.02, 0xdfe6ec, 0.22, 0.0, z, head); B(0.04, 0.05, 0.02, K, 0.24, 0.02, z, head); }); // pale cheek and eye
      const tusk = grp(0.3, -0.04, 0.06, 0, 1, head);
      tusk.rotation.z = 0.06;
      B(1.05, 0.05, 0.05, 0xefe6cf, 0.525, -0.025, 0, tusk);
      for (let i = 0; i < 5; i++) B(0.03, 0.065, 0.065, 0xd6c9a8, 0.12 + i * 0.2, -0.0325, 0, tusk);
    }
  });
}

export default { dolphin, clownfish, walrus, seal, starfish, otter, narwhal };
