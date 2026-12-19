/**
 * Ba Nana (Nana's dad), a character for the loader (character-model.js): the gardener with the straw hat, from the
 * approved drawing ref/ba-nana-1.png, on Nana's body (same frame, joints, head and limb sizes; see nana.js for the
 * format). He is an NPC, never a player choice (not in game-data `characters`). His straw hat is a part of its own:
 * `detachHat(model)` takes it off (the prank game steals it), `restoreHat` puts it back.
 */
import { FZ } from './face-kit.js';

const PALETTE = {
  skin: 0xe6ad85, cheek: 0xe68c77, eyeBrown: 0x2b1810, eyeWhite: 0xffffff,
  hair: 0x6b4527, hairDark: 0x4f321b, stache: 0x4a2c14, brow: 0x3a2210,
  shirt: 0xe8d8b4, shirtLight: 0xf0e4c6, shirtCuff: 0xcfb88c,
  apron: 0x5a8040, apronDark: 0x436a2c, apronLight: 0x6d9650, brass: 0xc8a040,
  trousers: 0xa8783f, cuff: 0xc29b5c, bootBrown: 0x7d4e2d, bootDark: 0x59361e,
  glove: 0xf5eccc, gloveCuff: 0x8f7a48, steel: 0xaab0b6, wood: 0x8a5a33, seeds: 0xe8cf9a,
  straw: 0xd9b66a, strawDark: 0xc29a50, strawLight: 0xe8cc88, band: 0x5a8040, bandDark: 0x436a2c,
  mouth: 0x4a2a1c,
};

// his eyes sit a little lower than Nana's, under thick brows, with a dark moustache that stands out from the face
const EX = 0.32, EY = 0.6, Z = FZ + 0.004;
const eyes = (h, y = EY) => [[0.2, h, 0.03, 'eyeBrown', -EX, y, FZ], [0.2, h, 0.03, 'eyeBrown', EX, y, FZ]];
const glints = (dx = 0, y = EY) => [[0.07, 0.08, 0.036, 'eyeWhite', -0.28 + dx, y + 0.06, FZ], [0.07, 0.08, 0.036, 'eyeWhite', 0.28 + dx, y + 0.06, FZ],
  [0.045, 0.045, 0.036, 'eyeWhite', -0.36 + dx, y - 0.07, FZ], [0.045, 0.045, 0.036, 'eyeWhite', 0.36 + dx, y - 0.07, FZ]];
// a brow: rz > 0 lifts the inner ends (worried), rz < 0 lowers them (cross)
const brows = (y, rz = 0, w = 0.4, h = 0.14) => [[w, h, 0.05, 'brow', -EX, y, Z + 0.01, [0, 0, rz]], [w, h, 0.05, 'brow', EX, y, Z + 0.01, [0, 0, -rz]]];
const SZ = FZ + 0.06; // the moustache is a block 0.12 deep: it stands out of the face and reads from the game camera
// The moustache and the brows carry the expression at game size, so both move boldly: `dy` lifts or drops it, `w` widens
// it, `tilt` turns the two halves (curled up: > 0, drooping: < 0)
const stache = (dy = 0, w = 1, tilt = 0) => [
  [0.5 * w, 0.1, 0.12, 'stache', 0, 0.43 + dy, SZ], [0.4 * w, 0.09, 0.12, 'stache', 0, 0.345 + dy, SZ],
  [0.22, 0.1, 0.12, 'stache', -0.32 * w, 0.4 + dy + tilt * 0.1, SZ, [0, 0, tilt]], [0.22, 0.1, 0.12, 'stache', 0.32 * w, 0.4 + dy + tilt * 0.1, SZ, [0, 0, -tilt]],
];
const cheeks = [[0.16, 0.08, 0.025, 'cheek', -0.47, 0.46, FZ], [0.16, 0.08, 0.025, 'cheek', 0.47, 0.46, FZ]];
const grin = [[0.22, 0.03, 0.03, 'mouth', 0, 0.3, Z], [0.04, 0.04, 0.03, 'mouth', -0.13, 0.32, Z], [0.04, 0.04, 0.03, 'mouth', 0.13, 0.32, Z]];
const lid = y => [[0.2, 0.04, 0.034, 'eyeBrown', -EX, y, Z], [0.2, 0.04, 0.034, 'eyeBrown', EX, y, Z]];

const FACES = {
  neutral: [...eyes(0.26), ...glints(), ...brows(0.8), ...stache(), ...cheeks, ...grin],
  blink: [...lid(EY), ...brows(0.78), ...stache(), ...cheeks, ...grin],
};

// The faces are drawn on a Nana-sized plate; the head keeps its full height and the hat is pushed back (below), so
// brows, eyes, moustache and mouth all show from the game camera, which looks down on him at ~34 degrees.
const LOWER = 0;
for (const k of Object.keys(FACES)) FACES[k] = FACES[k].map(b => [...b.slice(0, 5), b[5] + LOWER, ...b.slice(6)]);

// the straw weave: small darker squares in a chequer on the crown's four sides, its top and the brim
const weave = () => {
  const out = [], S = 0.13;
  const sq = (x, y, z, w, h, d) => out.push([w, h, d, 'strawDark', x, y, z]);
  const n = 6, step = 0.2, x0 = -(n - 1) * step / 2;
  for (let r = 0; r < 2; r++) for (let c = 0; c < n; c++) if ((r + c) % 2 === 0) {
    const u = x0 + c * step, y = 0.43 + r * 0.14;
    sq(u, y, 0.685, S, S, 0.03); sq(u, y, -0.685, S, S, 0.03); sq(0.685, y, u, 0.03, S, S); sq(-0.685, y, u, 0.03, S, S);
  }
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if ((i + j) % 2 === 0 && Math.hypot(i, j) > 1 && Math.hypot(i, j) < 3.5) sq(i * 0.2, 0.85, j * 0.2, S, 0.03, S); // top of the crown
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if ((i + j) % 2 === 0 && Math.max(Math.abs(i), Math.abs(j)) === 4) sq(i * 0.24, 0.2, j * 0.24 - 0.12, 0.16, 0.03, 0.16); // brim
  return out;
};

export default {
  id: 'ba_nana',
  scale: 0.46, ground: 0.42, skin: PALETTE.skin, palette: PALETTE, girl: false,
  look: { shirt: PALETTE.apron, pants: PALETTE.trousers, cap: PALETTE.straw, hair: PALETTE.hair },
  recolour: {},        // an NPC: no clothes of the shop go on him
  trim: { skin: 1.15, apron: 0.74, apronDark: 0.74, apronLight: 0.74, band: 0.74, bandDark: 0.74, bootBrown: 0.85, bootDark: 0.85, shirt: 0.93, shirtLight: 0.93, glove: 1.0, seeds: 0.93, trousers: 0.68, cuff: 0.72, straw: 0.72, strawDark: 0.72, strawLight: 0.72 },
  torso: [0, 0.78, 0.28, 0.48],
  armOut: 1.2, armYaw: 0.3, reach: 0.25,    // see nana.js
  body: { at: [0, 1.88, 0], boxes: [
    [0.46, 0.16, 0.46, 'skin', 0, 0.82, 0],                                  // neck
    [0.96, 0.78, 0.56, 'shirt', 0, 0.38, 0],                                 // shirt
    [0.26, 0.15, 0.09, 'shirtLight', -0.15, 0.76, 0.28], [0.26, 0.15, 0.09, 'shirtLight', 0.15, 0.76, 0.28], // collar flaps
    [0.5, 0.5, 0.06, 'apron', 0, 0.37, 0.31], [0.5, 0.05, 0.07, 'apronDark', 0, 0.12, 0.31],         // the bib: narrower than the skirt
    [0.28, 0.18, 0.08, 'apronLight', 0, 0.3, 0.355], [0.28, 0.03, 0.09, 'apronDark', 0, 0.4, 0.355],       // chest pocket
    [0.1, 0.5, 0.06, 'apron', -0.2, 0.55, 0.31], [0.1, 0.5, 0.06, 'apron', 0.2, 0.55, 0.31],           // straps
    [0.12, 0.64, 0.06, 'apron', -0.3, 0.45, -0.3], [0.12, 0.64, 0.06, 'apron', 0.3, 0.45, -0.3],         // straps behind
    [0.66, 0.48, 0.04, 'shirtLight', 0, 0.3, -0.3],                                                       // the shirt shows between them
    [0.05, 0.05, 0.08, 'brass', -0.2, 0.3, 0.33], [0.05, 0.05, 0.08, 'brass', 0.2, 0.3, 0.33],
    [1.0, 0.12, 0.6, 'apronDark', 0, -0.03, 0],                                                           // the apron's waist
  ] },
  head: { at: [0, 2.75, 0], boxes: [
    [1.24, 1.24, 1.24, 'skin', 0, 0.62, 0],                                  // the full head, as tall as Nana's
    [1.28, 0.06, 1.28, 'hair', 0, 1.25, 0],                                  // the crown of the head: shows in front of the hat
    [0.14, 0.3, 0.28, 'skin', -0.69, 0.56, 0.0], [0.14, 0.3, 0.28, 'skin', 0.69, 0.56, 0.0],   // ears, at eye height, standing out of the head
    [1.0, 0.1, 0.14, 'hair', 0, 1.2, 0.58],                                  // a short fringe at the hairline
    [0.1, 0.5, 0.1, 'hair', -0.57, 0.94, 0.64], [0.1, 0.5, 0.1, 'hair', 0.57, 0.94, 0.64],     // dark hair framing the face from the hairline to the ears
    [1.28, 0.9, 0.16, 'hair', 0, 0.72, -0.67],                               // back, to the nape
    [0.06, 0.75, 0.76, 'hairDark', -0.63, 0.82, -0.24], [0.06, 0.75, 0.76, 'hairDark', 0.63, 0.82, -0.24],   // behind and over the ears
  ],
  hat: { at: [0, 0.98, -0.3], boxes: [                                       // pushed back on the head: the front of the brim short and tipped up, the back long
    [2.04, 0.07, 1.9, 'strawDark', 0, 0.035, -0.12], [1.96, 0.07, 1.82, 'straw', 0, 0.105, -0.12], [1.84, 0.06, 1.7, 'strawLight', 0, 0.17, -0.12],
    [1.62, 0.05, 0.14, 'straw', 0, 0.2, 0.9], [1.7, 0.04, 0.12, 'strawLight', 0, 0.255, 1.0],            // the front lip, up
    [1.44, 0.03, 1.44, 'bandDark', 0, 0.215, 0], [1.42, 0.14, 1.42, 'band', 0, 0.3, 0],
    [1.36, 0.28, 1.36, 'straw', 0, 0.51, 0], [1.14, 0.13, 1.14, 'strawLight', 0, 0.715, 0], [0.88, 0.07, 0.88, 'strawLight', 0, 0.815, 0],
    ...weave(),
  ] } },
  arm: { at: [-0.62, 2.34, 0], tilt: -0.4, reach: 0.85,
    boxes: [[0.34, 0.55, 0.34, 'skin', -0.06, -0.205, 0],
      [0.44, 0.1, 0.44, 'gloveCuff', -0.06, -0.5, 0], [0.46, 0.38, 0.46, 'glove', -0.06, -0.7, 0]],       // a big gardening mitt
    upright: [[0.28, 0.26, 0.46, 'shirt', 0.04, 0.14, 0], [0.30, 0.09, 0.48, 'shirtCuff', 0.03, 0.02, 0]] },
  leg: { at: [-0.25, 1.82, 0], boxes: [
    [0.46, 0.84, 0.54, 'trousers', 0, -0.42, 0], [0.5, 0.16, 0.58, 'cuff', 0, -0.87, 0],
    [0.43, 0.46, 0.44, 'bootBrown', 0, -1.16, 0], [0.43, 0.24, 0.18, 'bootBrown', 0, -1.27, 0.26],
    [0.45, 0.07, 0.62, 'bootDark', 0, -1.365, 0.07], [0.22, 0.14, 0.04, 'bootDark', 0, -1.06, 0.225],
    // the apron's skirt hangs on the legs (half on each), so it swings with them and never goes through a thigh;
    // it reaches the knees, with a pocket each side
    [0.56, 0.62, 0.06, 'apron', 0.04, -0.31, 0.31], [0.62, 0.05, 0.07, 'apronDark', 0.07, -0.64, 0.33], // the skirt flares from the narrower bib
    [0.28, 0.24, 0.08, 'apronLight', 0.0, -0.42, 0.355], [0.28, 0.03, 0.09, 'apronDark', 0.0, -0.31, 0.358],
  ],
  first: [[0.1, 0.22, 0.05, 'steel', -0.07, -0.25, 0.37], [0.05, 0.16, 0.05, 'wood', -0.07, -0.36, 0.37]],    // a trowel in this pocket, blade up
  second: [[0.16, 0.22, 0.04, 'seeds', 0.0, -0.27, 0.37], [0.08, 0.08, 0.045, 'apron', 0.0, -0.25, 0.375]],   // a seed packet in that one
  },
  faces: FACES,
};
