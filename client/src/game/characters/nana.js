/**
 * Nana: the park keeper girl, as DATA for character-model.js (the loader builds any character from such a file).
 * Everything is in the drawing's own units, the approved model (a standalone Three.js page, ~80 boxes): x to the
 * character's right on the page, y up, z to the front, measured from the page's root. The loader turns it so the
 * character faces +x like every person of the game, scales it by `scale` and stands the soles on y = 0.
 *
 * Box: [w, h, d, paletteKey, x, y, z, [rx, ry, rz]?]. Group: { pos, rot, boxes } (its boxes in its own frame).
 * Parts: `body` (the origin the legs and arms swing from is the part's `at`), `head` (turns on the neck; its `hat`
 * is a part of its own so it can come off or hide under another hat), `arm` / `leg` (the first one is on the
 * character's -x side; the second is the mirror image, made by the loader), `faces` (neutral and its blink).
 */
import { eye, cheeks, smile, glints, lash, line } from './face-kit.js';

const PALETTE = {
  skin: 0xe9b38a, cheek: 0xe68c77, eyeBrown: 0x2b1810, eyeWhite: 0xffffff,
  hair: 0x6e4124, hairDark: 0x543019, hairHighlight: 0x87522e,
  hatGreen: 0x558b3b, hatGreenDark: 0x3d6b29, hatGreenLight: 0x75a84e, emblemTan: 0xeedbb2, emblemPaw: 0x7a4b2a,
  shirtCream: 0xe8d5ae, shirtCuff: 0xcfb88c,
  vestGreen: 0x558b3b, vestTrim: 0x3d6b29, vestDark: 0x2f541f,
  beltBrown: 0x5c3d24, beltBuckle: 0xb88956,
  shortsTan: 0xc7a976, shortsCuff: 0x9e8153, sockCream: 0xdfc9a6, bootBrown: 0x7d4e2d, bootDark: 0x59361e,
  whistleGrey: 0x9ba3ab, whistleDark: 0x6e767d, cordTan: 0x4a321f,
  // faces only
  pack: 0x2f7d4a,
  mouth: 0x4a2a1c, mouthIn: 0x9c2f44, tongue: 0xe8667a, heart: 0xe8587a, heartLight: 0xffb3c2, tear: 0x9fd2ee, blush: 0xe8707a,
};

const FACES = {
  // The approved face: big brown eyes with two glints and a lash, rosy cheeks, a small smile
  neutral: [eye(-1), ...glints(-1), ...lash(-1), eye(1), ...glints(1), ...lash(1), ...cheeks(), ...smile],
  // A blink (and what she shows lying down): the eyes shut to a line, the rest as it was
  blink: [...line(-1, 0.6), ...line(1, 0.6), ...cheeks(), ...smile],
};

export default {
  id: 'nana',
  scale: 0.46,        // the model is ~4 tall; a person of the game is ~1.9
  ground: 0.42,       // the model's soles are this high (the page's root origin): the loader stands them on y = 0
  skin: PALETTE.skin,
  girl: true,
  look: { shirt: PALETTE.vestGreen, pants: PALETTE.shortsTan, cap: PALETTE.hatGreen, hair: PALETTE.hair }, // her own colours: a look with these repaints nothing
  // against the game's light each colour needs a little more or less (measured on a screenshot of the drawing's page and
  // of the game, same view, key light from the front): the toon light presses pale colours and lifts greens
  trim: { skin: 1.15, hatGreen: 0.82, hatGreenDark: 0.82, hatGreenLight: 0.82, vestGreen: 0.82, vestTrim: 0.82, vestDark: 0.82,
    bootBrown: 0.85, bootDark: 0.85, beltBrown: 0.85, shirtCream: 0.93, sockCream: 0.93, emblemTan: 0.93, shortsTan: 0.96, shortsCuff: 0.96 },
  torso: [0, 0.78, 0.28, 0.48],   // bottom, top (from the body's `at`), half depth, half width: where clothes and backpacks hang
  armOut: 0.75,                   // a raised arm leans this far out, away from the big head
  armYaw: 0.2,                    // an arm held out in front turns this far away from the body
  reach: 0.3,                     // a raised or outstretched arm grows by this share while it gestures
  palette: PALETTE,
  // wearing: what a colour item (game-data `wear`) or a hair colour repaints. The palette keys of one family keep
  // their ratio to the first one (the main colour): the vest and its trim stay one green.
  recolour: {
    shirt: ['vestGreen', 'vestTrim', 'vestDark'],
    pants: ['shortsTan', 'shortsCuff'],
    cap: ['hatGreen', 'hatGreenDark', 'hatGreenLight'],
    hair: ['hair', 'hairDark', 'hairHighlight'],
  },
  body: { at: [0, 1.88, 0], boxes: [
    [0.46, 0.16, 0.46, 'skin', 0, 0.82, 0],                        // neck
    [0.96, 0.78, 0.56, 'shirtCream', 0, 0.38, 0],                 // shirt
    [1.01, 0.79, 0.14, 'vestGreen', 0, 0.385, -0.24],             // vest back
    [0.33, 0.79, 0.10, 'vestGreen', -0.33, 0.385, 0.255], [0.33, 0.79, 0.10, 'vestGreen', 0.33, 0.385, 0.255],
    [0.045, 0.79, 0.11, 'vestTrim', -0.17, 0.385, 0.258], [0.045, 0.79, 0.11, 'vestTrim', 0.17, 0.385, 0.258],
    [0.22, 0.18, 0.05, 'vestTrim', -0.34, 0.16, 0.305], [0.22, 0.18, 0.05, 'vestTrim', 0.34, 0.16, 0.305],
    [0.24, 0.04, 0.06, 'vestDark', -0.34, 0.25, 0.308], [0.24, 0.04, 0.06, 'vestDark', 0.34, 0.25, 0.308],
    [0.045, 0.34, 0.045, 'cordTan', -0.13, 0.62, 0.295], [0.045, 0.34, 0.045, 'cordTan', 0.13, 0.62, 0.295],
    [0.30, 0.045, 0.045, 'cordTan', 0, 0.46, 0.305],
    [0.045, 0.34, 0.56, 'cordTan', -0.49, 0.64, 0], [0.045, 0.34, 0.56, 'cordTan', 0.49, 0.64, 0],
    [0.98, 0.045, 0.045, 'cordTan', 0, 0.47, -0.285],
    { pos: [0, 0.52, 0.33], boxes: [                               // the whistle
      [0.14, 0.17, 0.10, 'whistleGrey', 0, -0.08, 0.02], [0.11, 0.08, 0.09, 'whistleDark', 0, -0.19, 0.03], [0.05, 0.05, 0.11, 'whistleDark', 0, -0.07, 0.02]] },
    [1.00, 0.11, 0.60, 'beltBrown', 0, -0.03, 0], [0.14, 0.13, 0.04, 'beltBuckle', 0, -0.03, 0.305],
  ] },
  // a backpack (a worn bag, game-data `wear.backpack`): on her back, in the colour of the bag
  backpack: [[0.70, 0.62, 0.30, 'pack', 0, 0.36, -0.47], [0.46, 0.22, 0.12, 'pack', 0, 0.18, -0.68]],
  head: { at: [0, 2.75, 0], boxes: [
    [1.24, 1.24, 1.24, 'skin', 0, 0.62, 0],
    [1.28, 0.06, 1.28, 'hair', 0, 1.25, 0],                          // the crown, under the cap: shows when the cap is off or a hat takes its place
    // front hair: a stepped fringe, up to the crown (no bare strip under a worn hat)
    [1.28, 0.28, 0.07, 'hair', 0, 1.08, 0.645], [0.24, 0.18, 0.07, 'hair', -0.48, 0.89, 0.645], [0.22, 0.12, 0.07, 'hair', -0.24, 0.92, 0.645],
    [0.16, 0.22, 0.07, 'hair', -0.02, 0.87, 0.645], [0.22, 0.13, 0.07, 'hair', 0.21, 0.915, 0.645], [0.24, 0.18, 0.07, 'hair', 0.48, 0.89, 0.645],
    [0.13, 0.66, 0.22, 'hair', -0.65, 0.56, 0.53], [0.13, 0.66, 0.22, 'hair', 0.65, 0.56, 0.53],   // locks along the face
    [1.28, 1.12, 0.16, 'hair', 0, 0.64, -0.67],                                                       // back
    [0.06, 0.96, 1.05, 'hairDark', -0.63, 0.72, -0.06], [0.06, 0.96, 1.05, 'hairDark', 0.63, 0.72, -0.06],
    // two square buns, turned a little
    { pos: [-0.78, 0.92, -0.05], rot: [0, 0, 0.22], boxes: [[0.38, 0.38, 0.38, 'hair', 0, 0, 0], [0.26, 0.26, 0.26, 'hairDark', -0.14, 0, 0], [0.24, 0.10, 0.24, 'hairHighlight', 0.02, 0.21, 0.02]] },
    { pos: [0.78, 0.92, -0.05], rot: [0, 0, -0.22], boxes: [[0.38, 0.38, 0.38, 'hair', 0, 0, 0], [0.26, 0.26, 0.26, 'hairDark', 0.14, 0, 0], [0.24, 0.10, 0.24, 'hairHighlight', -0.02, 0.21, 0.02]] },
  ],
  hat: { at: [0, 1.18, 0.02], boxes: [                                // the ranger cap
    [1.34, 0.38, 1.34, 'hatGreen', 0, 0.19, 0], [1.02, 0.11, 1.02, 'hatGreenLight', 0, 0.42, 0], [0.34, 0.07, 0.34, 'hatGreenLight', 0, 0.50, 0],
    [1.44, 0.09, 0.42, 'hatGreen', 0, 0.04, 0.78], [1.46, 0.045, 0.06, 'hatGreenDark', 0, 0.015, 0.99],
    [0.46, 0.12, 0.07, 'hatGreenDark', 0, 0.08, -0.69], [0.22, 0.08, 0.08, 'hatGreenLight', 0, 0.08, -0.70],
    [0.36, 0.34, 0.045, 'emblemTan', 0, 0.21, 0.685],                  // the paw badge
    [0.15, 0.12, 0.055, 'emblemPaw', 0, 0.16, 0.685], [0.055, 0.065, 0.055, 'emblemPaw', -0.095, 0.255, 0.685],
    [0.055, 0.075, 0.055, 'emblemPaw', 0, 0.275, 0.685], [0.055, 0.065, 0.055, 'emblemPaw', 0.095, 0.255, 0.685],
  ] } },
  arm: { at: [-0.62, 2.34, 0], tilt: 0.24, reach: 0.79,
    boxes: [[0.34, 0.86, 0.34, 'skin', -0.06, -0.36, 0]],
    // the sleeve and its cuff keep the shirt's own angle at rest but turn with the arm (the page glues them to the shirt)
    upright: [[0.28, 0.26, 0.46, 'shirtCream', 0.04, 0.14, 0], [0.30, 0.09, 0.48, 'shirtCuff', 0.03, 0.02, 0]] },
  leg: { at: [-0.25, 1.82, 0], boxes: [
    [0.46, 0.44, 0.54, 'shortsTan', 0, -0.22, 0], [0.49, 0.09, 0.57, 'shortsCuff', 0, -0.42, 0],
    [0.36, 0.46, 0.36, 'skin', 0, -0.66, 0], [0.40, 0.14, 0.40, 'sockCream', 0, -0.88, 0],
    [0.43, 0.46, 0.44, 'bootBrown', 0, -1.16, 0], [0.43, 0.24, 0.18, 'bootBrown', 0, -1.27, 0.26],
    [0.45, 0.07, 0.62, 'bootDark', 0, -1.365, 0.07], [0.22, 0.14, 0.04, 'bootDark', 0, -1.06, 0.225],
  ] },
  faces: FACES,
};
