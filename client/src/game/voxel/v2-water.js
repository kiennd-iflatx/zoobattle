/**
 * Voxel look (sample/animals.png + animals2.png), set 2 (tapered blocks): the water animals (only the picked ones are exported).
 * Each entry returns the same handles as the species' original model (species.js), with the same pivots and
 * axes, so the defs' pose code keeps working:
 *  - fish/whales: `head` at the front of the body (look y, tilt z), `fin` at the back (fish: wagged about y by
 *    swimTail; whales: beaten up and down about z by swimFlukes).
 *    Their bodies are three parts: the head's tapered front, a plain middle, the fin's tapered rear, so the
 *    hinges sit where the body narrows. Two-tone bodies are two stacked tapered layers (top keeps its bottom
 *    edge straight, belly keeps its top edge straight) so the colour line stays level along the taper.
 *  - sea turtle `flippers`, manta `wings` (rotation.x, wings carry userData.side), seal `flippers` (rotation.z)
 *  - jellyfish `bell` (scaled) + `tentacles` (rotation.z) in its own transparent glowing `skin` (+ `core`)
 *  - octopus `arms` (rotation.z about a pivot turned round y) in its own recolourable `skin` + `colorTmp`
 *  - crab `claws` (rotation.y) + `legsL` (rotation.z), pufferfish `body` (scaled about its centre), starfish `arms`
 * Own-material parts are merged per bone into one mesh each (ownBoxes), so they stay one draw per moving part.
 */
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { kit, B, grp } from '../../engine/kit.js';
import { pairZ } from '../builders.js';
import { C } from '../config.js';
import { T } from './vkit.js';

const P1 = 0.01;                         // how far a painted patch stands proud of the face it sits on
const EYE = C.EYE, W = 0xf4f3ef, K = 0x26272b;
const HP = Math.PI / 2;

/** A material this animal alone owns (colour changes / glow), like species.js ownMat. */
const ownMat = (color, emissive = 0) => {
  const m = kit.mat(color).clone();
  if (emissive) { m.emissive.setHex(emissive); m.emissiveIntensity = 0; }
  return m;
};

/** Several boxes in one own-material mesh (one draw): each [w, h, d, cx, cy, cz, rz?] (centre, turn about z). */
const ownGeos = new Map();
function ownBoxes(parent, material, boxes) {
  const key = JSON.stringify(boxes);
  let geo = ownGeos.get(key);
  if (!geo) {
    const list = boxes.map(([w, h, d, x, y, z, rz = 0]) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (rz) g.rotateZ(rz);
      g.translate(x, y, z);
      return g;
    });
    geo = BufferGeometryUtils.mergeGeometries(list);
    list.forEach(g => g.dispose());
    ownGeos.set(key, geo);
  }
  return kit.mesh(geo, material, 0, 0, 0, parent);
}

/** Eye on a side face at z = ±zf: dark block, one white pixel on top. */
const sideEye = (h, x, y, zf, size = 0.07) => pairZ(zf, z => {
  B(size * 0.9, size, 0.03, EYE, x, y, z, h);
  B(size * 0.35, size * 0.35, 0.03, W, x + size * 0.2, y + size * 0.6, z + Math.sign(z) * 0.005, h);
});

/** A flat fin pointing out to side sd and swept back by `back` (rad), narrowing to its tip (T turned about y). */
const sideFin = (p, len, h, d, color, x, y, z, sd, back, o = {}) =>
  T(len, h, d, color, x, y, z, p, { ax: 'x', td: o.td ?? 0.45, th: o.th ?? 1, dz: o.dz || 0, ry: -sd * (HP + back), rx: o.rx || 0 });

/* ── Whales and fish ───────────────────────────────────────── */

function shark(s) {
  // reference: long grey body narrowing to a pointed snout and to a thin tail stock, white underside up to a level
  // line, gill slits, tall swept dorsal fin, long pectorals, crescent tail with a tall upper lobe, red-gummed mouth
  const g = grp(0, 0, 0, 0, s, null), Gc = 0x5d6670, Gd = 0x4c545e, Bl = 0xe4e4de;
  const D = 0.6, yB = -0.33, yM = -0.12, HT = 0.46, HB = 0.21;       // belly y -0.33..-0.12, grey y -0.12..0.34
  B(1.0, HT, D, Gc, 0.1, yM, 0, g);                                   // middle: x -0.4..0.6
  B(1.0, HB, D, Bl, 0.1, yB, 0, g);
  [0.34, 0.41, 0.48].forEach(x => B(0.025, 0.2, D + P1 * 2, Gd, x, -0.06, 0, g)); // gill slits
  T(0.4, 0.46, 0.08, Gd, 0.06, 0.34, 0, g, { ax: 'y', tw: 0.3, td: 0.8, dx: -0.15 }); // tall swept dorsal fin
  pairZ(1, sd => sideFin(g, 0.5, 0.05, 0.3, Gd, 0.28, -0.3, sd * 0.45, sd, 0.55, { td: 0.4, rx: sd * 0.35 })); // pectorals
  const head = grp(0.6, 0, 0, 0, 1, g);
  T(0.86, HT, D, Gc, 0.43, yM, 0, head, { th: 0.42, td: 0.46, bot: true });       // snout: top slopes to a blunt point
  T(0.7, HB, D, Bl, 0.35, yB, 0, head, { th: 0.5, td: 0.52, top: true });         // white lower jaw, a bit shorter
  B(0.3, 0.05, 0.4, 0x8e2a24, 0.52, -0.15, 0, head);                  // mouth line (red gums)
  [[0.69, 0.06], [0.69, -0.06], [0.62, 0.15], [0.62, -0.15], [0.5, 0.19], [0.5, -0.19]].forEach(([x, z]) =>
    B(0.035, 0.045, 0.035, W, x, -0.17, z, head));                    // teeth
  [[0.7, 0.0], [0.56, 0.18], [0.56, -0.18]].forEach(([x, z]) => B(0.04, 0.035, 0.035, 0xc0392b, x, -0.2, z, head)); // red gums
  sideEye(head, 0.3, 0.06, 0.24, 0.07);
  const fin = grp(-0.4, 0, 0, 0, 1, g);
  T(1.0, HT, D, Gc, -0.5, yM, 0, fin, { ax: '-x', th: 0.45, td: 0.36, bot: true }); // rear: narrows to the stock
  T(1.0, HB, D, Bl, -0.5, yB, 0, fin, { ax: '-x', th: 0.35, td: 0.36, top: true });
  T(0.16, 0.14, 0.05, Gd, -0.62, 0.15, 0, fin, { ax: 'y', tw: 0.35, dx: -0.05 }); // small second dorsal
  T(0.14, 0.1, 0.05, Gd, -0.6, -0.27, 0, fin, { ax: '-y', tw: 0.35, dx: -0.05 }); // anal fin
  B(0.14, 0.26, 0.2, Gc, -1.05, -0.18, 0, fin);                       // tail stock
  T(0.26, 0.74, 0.08, Gd, -1.24, -0.12, 0, fin, { ax: 'y', tw: 0.4, dx: -0.08, rz: 0.55 }); // tall broad upper lobe…
  T(0.22, 0.36, 0.08, Gd, -1.16, -0.46, 0, fin, { ax: '-y', tw: 0.4, dx: -0.05, rz: -0.6 }); // …short lower lobe
  return { g, head, legs: [], fin, legH: 0, s };
}


function beluga(s) {
  // reference (the sheet's whale, in white): a thick blocky front the height of the body, here with the beluga's
  // round melon bulging over a short beak, the body narrowing to a thin stock, small flippers, wide flukes
  const g = grp(0, 0, 0, 0, s, null), Wb = 0xeef0ec, Ws = 0xc9d3d9, Wd = 0xb7c2c9;
  const H = 0.76, D = 0.7, y0 = -0.38;
  B(0.75, H, D, Wb, 0.025, y0, 0, g);                                 // middle: x -0.35..0.4
  B(0.75, 0.1, D + P1 * 2, Ws, 0.025, y0 - P1, 0, g);                 // soft grey underside
  B(0.4, 0.05, 0.16, Ws, -0.15, -y0, 0, g);                           // low back ridge
  pairZ(1, sd => sideFin(g, 0.36, 0.05, 0.24, Ws, 0.2, -0.32, sd * 0.47, sd, 0.6, { rx: sd * 0.4 })); // flippers
  const head = grp(0.4, 0, 0, 0, 1, g);
  B(0.32, 0.72, 0.68, Wb, 0.16, y0, 0, head);                         // head block: front x 0.32
  B(0.32, 0.1, 0.68 + P1 * 2, Ws, 0.16, y0 - P1, 0, head);
  T(0.3, 0.5, 0.62, Wb, 0.47, -0.12, 0, head, { th: 0.6, td: 0.66, dy: 0.02 }); // round melon bulging forward
  B(0.17, 0.16, 0.38, Ws, 0.4, -0.34, 0, head);                       // short beak under it
  B(0.17 + P1, 0.02, 0.38 + P1 * 2, 0x8f9aa2, 0.4, -0.22, 0, head);   // smile
  sideEye(head, 0.2, -0.12, 0.345, 0.07);
  const fin = grp(-0.35, 0, 0, 0, 1, g);
  T(1.1, H, D, Wb, -0.55, y0, 0, fin, { ax: '-x', th: 0.36, td: 0.34, dy: 0.04 }); // body narrowing to the stock
  B(0.12, 0.22, 0.2, Wb, -1.15, -0.08, 0, fin);                       // tail stock
  pairZ(1, sd => sideFin(fin, 0.44, 0.06, 0.28, Wd, -1.26, -0.03, sd * 0.2, sd, 0.5, { td: 0.45 })); // flukes
  return { g, head, legs: [], fin, legH: 0, s };
}


function pufferfish(s) {
  // reference: a cube, golden on top and sides with dark brown spots, a cream lower half, eyes near the front
  // corners, a small mouth, little yellow fins at the sides, on the back and the tail
  const g = grp(0, 0, 0, 0, s, null), Y = 0xb98a2c, Cr = 0xead6a0, Sp = 0x5a3e16, Fy = 0xc99a30;
  const body = grp(0, 0, 0, 0, 1, g);                                 // scaled about its centre to puff up
  B(0.6, 0.54, 0.58, Y, 0, -0.27, 0, body);                           // block: x ±0.3, y ±0.27
  B(0.6 + P1 * 2, 0.22, 0.58 + P1 * 2, Cr, 0, -0.27 - P1, 0, body);   // cream lower half round the sides
  B(0.46, 0.04, 0.44, Y, -0.01, 0.27, 0, body);                       // stepped top
  [[-0.14, 0.14], [0.06, 0.18], [-0.2, -0.04], [0.0, 0.0], [0.14, -0.14], [-0.08, -0.2], [0.18, 0.06]].forEach(([x, z]) =>
    B(0.05, 0.02, 0.05, Sp, x, 0.31 - P1, z, body));                  // spots on top
  pairZ(0.29 + P1, z => [[-0.16, 0.12], [0.02, 0.15], [-0.04, 0.0], [-0.2, -0.02]].forEach(([x, y]) =>
    B(0.05, 0.05, 0.02, Sp, x, y, z, body)));                         // spots on the sides
  [[0.07, 0.12], [0.07, -0.12]].forEach(([y, z]) => B(0.02, 0.05, 0.05, Sp, 0.3 + P1, y + 0.06, z * 1.6, body));
  pairZ(0.3, z => B(0.1, 0.12, 0.03, Fy, 0.06, -0.08, z, body));     // pectoral fins at the sides
  B(0.12, 0.09, 0.04, Fy, -0.18, 0.31, 0, body);                      // small dorsal fin
  const head = grp(0.3, 0.0, 0, 0, 1, body);                          // the face sits on the body: it puffs too
  pairZ(0.18, z => {
    B(0.02, 0.1, 0.1, 0xf4ecd0, P1, 0.0, z, head);                    // pale eye ring
    B(0.02, 0.07, 0.07, K, P1 * 2, 0.01, z, head);
    B(0.02, 0.025, 0.025, W, P1 * 3, 0.05, z - Math.sign(z) * 0.015, head);
  });
  B(0.04, 0.05, 0.09, 0xc8783a, 0.02, -0.12, 0, head);                // pursed lips
  const fin = grp(-0.3, 0, 0, 0, 1, body);
  B(0.06, 0.12, 0.1, Y, -0.03, -0.06, 0, fin);                        // tail stock
  T(0.1, 0.28, 0.04, Fy, -0.1, -0.14, 0, fin, { ax: 'x', th: 0.55 }); // tail fin, wider at the end
  return { g, head, legs: [], fin, legH: 0, s, body };
}

function seahorse(s) {
  // reference (seen from the side): upright golden body, a thin neck under a big head, the belly bulging forward
  // in rings, a thick tube snout straight forward, an orange crest on the head running down the back, an orange
  // back fin, a tail curling forward at the bottom
  const g = grp(0, 0, 0, 0, s, null), Y = 0xd99a1c, Yd = 0xb47014, Or = 0xcc521a;
  B(0.14, 0.16, 0.14, Y, -0.03, 0.22, 0, g);                          // neck: y 0.22..0.38
  B(0.2, 0.3, 0.16, Y, 0.01, -0.08, 0, g);                            // belly bulging forward: front x 0.11
  [-0.04, 0.03, 0.1, 0.17].forEach(y => B(0.02, 0.018, 0.16 + P1 * 2, Yd, 0.11 + P1, y, 0, g)); // belly rings
  B(0.14, 0.14, 0.14, Y, -0.03, -0.22, 0, g);                         // lower body
  B(0.05, 0.18, 0.04, Or, -0.13, -0.04, 0, g);                        // back fin
  [[-0.1, 0.04], [-0.1, 0.14], [-0.08, 0.26]].forEach(([x, y]) => B(0.04, 0.04, 0.05, Or, x, y, 0, g)); // spines
  // curled tail: down and back, then forward and up
  [[0.12, 0.1, 0.12, -0.05, -0.32], [0.11, 0.09, 0.11, -0.06, -0.41], [0.1, 0.08, 0.1, -0.04, -0.49],
   [0.09, 0.07, 0.09, 0.03, -0.53], [0.08, 0.07, 0.08, 0.1, -0.5], [0.07, 0.07, 0.07, 0.12, -0.43], [0.06, 0.05, 0.06, 0.08, -0.38]]
    .forEach(([w, h, d, x, y]) => B(w, h, d, Y, x, y, 0, g));
  const head = grp(0.0, 0.38, 0, 0, 1, g);
  B(0.24, 0.2, 0.17, Y, 0.0, -0.04, 0, head);                         // big head: front x 0.12
  T(0.2, 0.09, 0.09, Y, 0.21, -0.01, 0, head, { th: 0.85, td: 0.85 }); // thick tube snout, straight forward
  B(0.03, 0.08, 0.08, Yd, 0.315, -0.005, 0, head);                    // snout tip
  sideEye(head, 0.03, 0.06, 0.085, 0.05);
  B(0.14, 0.06, 0.1, Or, -0.03, 0.16, 0, head);                       // crest, stepped back and down
  B(0.08, 0.07, 0.08, Or, -0.07, 0.22, 0, head);
  B(0.06, 0.1, 0.07, Or, -0.13, 0.06, 0, head);
  B(0.05, 0.08, 0.06, Or, -0.15, -0.04, 0, head);
  return { g, head, legs: [], legH: 0, s };
}

/* ── Turtle, ray, jelly, octopus, star ──────────────────────── */


function mantaRay(s) {
  // reference: a broad navy diamond with pale blue spots, wings narrowing to points level with the middle, a raised
  // centre, cephalic lobes in front with the eyes at their sides, a white underside, a long thin tail
  const g = grp(0, 0, 0, 0, s, null), N = 0x24406e, Nd = 0x1b3157, Sp = 0x8fb6dc, Wb = 0xeef1f2;
  T(0.9, 0.16, 0.6, N, 0, -0.02, 0, g, { ax: '-x', th: 0.7, td: 0.45, bot: true }); // body: x -0.45..0.45
  B(0.84, 0.02, 0.54, Wb, 0, -0.04, 0, g);                            // white underside
  B(0.52, 0.06, 0.28, N, 0.0, 0.14, 0, g);                            // raised centre
  [[0.12, 0.08], [-0.1, -0.06], [0.02, -0.18], [-0.24, 0.12], [0.24, -0.06]].forEach(([x, z]) =>
    B(0.04, 0.02, 0.04, Sp, x, 0.13, z, g));                          // spots on the back
  const head = grp(0.45, 0.06, 0, 0, 1, g);
  pairZ(0.2, z => B(0.22, 0.06, 0.08, Nd, 0.1, -0.04, z, head));      // cephalic lobes reaching forward
  B(0.02, 0.05, 0.3, 0xc9d0d6, 0.005, -0.07, 0, head);                // wide mouth
  pairZ(0.255, z => { B(0.05, 0.05, 0.03, EYE, 0.0, 0.0, z, head); B(0.02, 0.02, 0.03, W, 0.012, 0.03, z, head); });
  const wings = [0.27, -0.27].map((zz, i) => {
    const w = grp(0, 0.05, zz, 0, 1, g), sd = i ? -1 : 1;
    // the wing is a T turned about y: its length runs out along z, its depth along x, the tip shifted back
    sideFin(w, 0.9, 0.07, 0.92, N, 0, -0.035, sd * 0.45, sd, 0, { td: 0.06, dz: sd * 0.3 });
    sideFin(w, 0.88, 0.015, 0.9, Wb, 0, -0.05, sd * 0.44, sd, 0, { td: 0.06, dz: sd * 0.3 });
    [[0.45, 0.08], [-0.6, 0.1], [0.1, 0.2], [-0.4, 0.3], [0.4, 0.36], [-0.1, 0.46], [0.3, 0.56], [-0.3, 0.64], [0.0, 0.76]]
      .forEach(([u, zz2]) => {                                        // pale spots, u = across the wing's depth there
        const f = zz2 / 0.9;
        B(0.04, 0.02, 0.04, Sp, -0.3 * f + u * 0.46 * (1 - 0.94 * f), 0.025, sd * zz2, w);
      });
    w.userData.side = sd;
    return w;
  });
  T(0.9, 0.05, 0.05, Nd, -0.88, 0.02, 0, g, { ax: '-x', th: 0.5, td: 0.5 }); // whip tail
  return { g, head, legs: [], wings, legH: 0, s };
}

function jellyfish(s) {
  // reference: a lilac box bell with a smaller step on top and a slightly wider skirt, a lighter core, long
  // tentacles hanging straight with little knots along them
  const g = grp(0, 0, 0, 0, s, null), skin = ownMat(0xa48ae0, 0xc4aef4);
  Object.assign(skin, { transparent: true, opacity: 0.8 });
  const bell = grp(0, 0, 0, 0, 1, g);                                 // scaled to pulse
  ownBoxes(bell, skin, [
    [0.58, 0.08, 0.58, 0, 0.04, 0],                                   // skirt
    [0.5, 0.34, 0.5, 0, 0.23, 0],                                     // bell
    [0.36, 0.1, 0.36, 0, 0.45, 0]                                     // stepped top
  ]);
  const core = ownMat(0xe8d2f6);                                      // denser core seen through the bell
  Object.assign(core, { transparent: true, opacity: 0.9 });
  ownBoxes(bell, core, [[0.3, 0.24, 0.3, 0, 0.18, 0]]);
  const head = grp(0, 0, 0, 0, 1, g);
  const tentacles = [[0.17, 0.17], [-0.17, 0.17], [0.17, -0.17], [-0.17, -0.17], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]
    .map(([x, z], i) => {
      const tn = grp(x, 0, z, 0, 1, g), len = 0.74 + (i % 3) * 0.08, k = i % 2 ? 1 : -1;
      ownBoxes(tn, skin, [                                            // one strand + two knots, one draw each
        [0.045, len, 0.045, 0, -len / 2, 0],
        [0.075, 0.05, 0.035, 0.02 * k, -len * 0.3, 0],
        [0.035, 0.05, 0.075, 0, -len * 0.62, 0.02 * k]
      ]);
      return tn;
    });
  return { g, head, legs: [], legH: 0, s, skin, core, bell, tentacles };
}

function octopus(s) {
  // reference: a big tall mantle block with a step on top, white eyes with dark pupils low on the front, a small
  // mouth, eight thick arms spreading out from under it, their tips turned straight up, pale suckers underneath
  const g = grp(0, 0, 0, 0, s, null), skin = ownMat(0xc9452c), Cr = 0xf1c9a8;
  ownBoxes(g, skin, [
    [0.54, 0.6, 0.54, 0, 0.45, 0],                                    // mantle: y 0.15..0.75, front x 0.27
    [0.42, 0.1, 0.42, -0.02, 0.8, 0],                                 // stepped top
    [0.46, 0.06, 0.46, 0, 0.12, 0]                                    // underside where the arms meet
  ]);
  const head = grp(0.27, 0.32, 0, 0, 1, g);
  pairZ(0.12, z => {
    B(0.02, 0.13, 0.12, W, P1, 0, z, head);                           // white eyes on the front face
    B(0.02, 0.08, 0.06, EYE, P1 * 2, 0.0, z - Math.sign(z) * 0.025, head);
  });
  B(0.02, 0.03, 0.07, 0x6a2018, P1, -0.08, 0, head);                  // little mouth
  const arms = [];
  // arm frame: the pose turns it up by ~0.5, so segment angles are drawn 0.5 lower than they show
  const segs = [[0.3, 0.12, 0.13, -0.75], [0.16, 0.11, 0.12, -0.5], [0.16, 0.1, 0.11, 0.85]];
  const arm0 = [], under = [];
  let px = 0, py = 0;
  segs.forEach(([l, h, d, a]) => {
    const cx = px + Math.cos(a) * l / 2, cy = py + Math.sin(a) * l / 2;
    arm0.push([l + 0.05, h, d, cx, cy, 0, a]);
    under.push([l, cx + Math.sin(a) * (h / 2 + P1 / 2), cy - Math.cos(a) * (h / 2 + P1 / 2), a, d * 0.8]);
    px += Math.cos(a) * l; py += Math.sin(a) * l;
  });
  for (let i = 0; i < 8; i++) {
    const pivot = grp(0, 0.14, 0, i / 8 * Math.PI * 2 + Math.PI / 8, 1, g);
    const arm = grp(0.2, 0, 0, 0, 1, pivot);                          // pose sets arm.rotation.z ≈ 0.5
    ownBoxes(arm, skin, arm0);                                        // one mesh per arm (own material: one draw)
    under.forEach(([l, cx, cy, a, d]) => {                            // pale suckers underneath
      const m = B(l, 0.012, d, Cr, cx, cy - 0.006, 0, arm);
      m.rotation.z = a;
    });
    arms.push(arm);
  }
  return { g, head, legs: [], legH: 0, s, skin, arms, colorTmp: skin.color.clone() };
}

function starfish(s) {
  // reference: a thick red-orange star, broad arms narrowing to blunt tips, a ring of dark dots round the middle
  const g = grp(0, 0, 0, 0, s, null), O = 0xd2482a, Dt = 0x6e2414;
  B(0.3, 0.12, 0.3, O, 0, 0, 0, g);                                   // centre
  B(0.2, 0.02, 0.2, O, 0, 0.12, 0, g);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 5;
    B(0.045, 0.012, 0.045, Dt, Math.cos(a) * 0.065, 0.135, -Math.sin(a) * 0.065, g); // ring of dark dots
  }
  B(0.045, 0.012, 0.045, Dt, 0, 0.135, 0, g);
  const arms = [];
  for (let i = 0; i < 5; i++) {
    const pivot = grp(0, 0.06, 0, (i / 5) * Math.PI * 2, 1, g);
    const arm = grp(0.12, 0, 0, 0, 1, pivot);
    T(0.36, 0.12, 0.24, O, 0.15, -0.06, 0, arm, { th: 0.55, td: 0.35, bot: true }); // tapering arm
    arms.push(arm);
  }
  return { g, head: grp(0.1, 0.05, 0, 0, 1, g), legs: [], legH: 0, s, arms };
}

/* ── Shore animals (also on land) ───────────────────────────── */

function seal(s) {
  // reference: raised on its front flippers: a tall chest block with a big head sitting right on top of it (front
  // flush), the back stepping down a long way to spread tail flippers; front flippers flat on the ground, out and back
  const g = grp(0, 0, 0, 0, s, null), G1 = 0x60676f, G2 = 0x767e87, Nk = 0x23262a;
  B(0.42, 0.44, 0.5, G1, 0.22, 0, 0, g);                              // chest: x 0.01..0.43, top 0.44
  B(0.36, 0.36, 0.46, G1, -0.17, 0, 0, g);                            // back stepping down…
  B(0.32, 0.27, 0.4, G1, -0.51, 0, 0, g);
  B(0.28, 0.18, 0.32, G1, -0.81, 0, 0, g);
  B(0.18, 0.1, 0.24, G1, -1.04, 0, 0, g);                             // …to the hips
  pairZ(1, sd => sideFin(g, 0.4, 0.05, 0.22, G1, -1.25, 0.02, sd * 0.13, sd, 1.0, { td: 0.6 })); // tail flippers in a V
  const flippers = [0.25, -0.25].map(z => {
    const sd = z > 0 ? 1 : -1, f = grp(0.24, 0.04, z, 0, 1, g);
    sideFin(f, 0.44, 0.05, 0.24, G1, -0.08, -0.04, sd * 0.18, sd, 0.5, { td: 0.6 }); // out and back
    return f;
  });
  const head = grp(0.28, 0.44, 0, 0, 1, g);
  B(0.34, 0.34, 0.38, G1, 0.0, 0.0, 0, head);                         // head on the chest: front face x 0.17
  B(0.1, 0.12, 0.2, G2, 0.22, 0.03, 0, head);                         // muzzle
  B(0.03, 0.05, 0.08, Nk, 0.275, 0.1, 0, head);                       // nose
  pairZ(0.055, z => B(0.02, 0.02, 0.02, 0x3e434a, 0.275, 0.06, z, head)); // whisker dots
  pairZ(0.1, z => {
    B(0.02, 0.06, 0.06, EYE, 0.175, 0.2, z, head);
    B(0.02, 0.025, 0.025, W, 0.182, 0.23, z - Math.sign(z) * 0.015, head);
  });
  return { g, head, legs: [], legH: 0, s, flippers };
}



function crab(s) {
  // reference: a wide red shell (wider than long) with a step on top, two black eyes on its top front edge, big
  // claws held forward from the front corners with open pincers, three thin bent legs a side
  const g = grp(0, 0, 0, 0, s, null), R = 0xcc3420, Rd = 0xa82818;
  B(0.4, 0.2, 0.58, R, 0, 0.12, 0, g);                                // wide shell: y 0.12..0.32
  B(0.3, 0.06, 0.46, R, -0.02, 0.32, 0, g);                           // stepped top
  B(0.34, 0.04, 0.5, Rd, 0, 0.08, 0, g);                              // underside
  B(0.02, 0.03, 0.14, 0x7a1e14, 0.2 + P1, 0.18, 0, g);                // mouth
  const head = grp(0.16, 0.32, 0, 0, 1, g);
  pairZ(0.1, z => {
    B(0.05, 0.04, 0.05, R, 0, 0, z, head);                            // short stalks
    B(0.08, 0.08, 0.08, K, 0, 0.04, z, head);                         // black eyes
    B(0.02, 0.025, 0.025, W, 0.04, 0.09, z - Math.sign(z) * 0.02, head);
  });
  const claws = [0.26, -0.26].map(z => {
    const sd = z > 0 ? 1 : -1, cl = grp(0.16, 0.18, z, 0, 1, g), c = grp(0, 0, 0, -sd * 0.22, 1, cl); // out and forward
    B(0.18, 0.08, 0.08, R, 0.08, -0.04, 0, c);                        // arm
    B(0.16, 0.16, 0.14, R, 0.24, -0.08, 0, c);                        // palm
    B(0.14, 0.05, 0.11, R, 0.38, 0.03, 0, c);                         // open pincer: upper finger…
    B(0.1, 0.05, 0.1, Rd, 0.36, -0.08, 0, c);                         // …and lower finger
    return cl;
  });
  const legsL = [];
  [0.29, -0.29].forEach(zs => {
    const sd = zs > 0 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const lg = grp(-0.12 + i * 0.1, 0.2, zs, 0, 1, g);
      const up = B(0.05, 0.05, 0.18, Rd, 0, 0, sd * 0.08, lg); up.rotation.x = -sd * 0.4; // out and up…
      B(0.05, 0.26, 0.05, Rd, 0, -0.2, sd * 0.17, lg);                // …and down to the ground
      legsL.push(lg);
    }
  });
  return { g, head, legs: [], legH: 0, s, claws, legsL };
}

export default {
  shark,
  beluga,
  manta_ray: mantaRay,
  seahorse,
  pufferfish,
  starfish,
};
