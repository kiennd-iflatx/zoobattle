/**
 * Kiểu tóc — the hairstyles a person can have, as plain box sets (game-data `hair.styles` names and prices
 * the same ids; the colours are `HAIR_COLOURS` in shared/config). One style = a few chunky boxes relative
 * to the head, drawn by `hairBoxes()` in the person's hair colour; no per-style code.
 *
 * A box is `[w, h, d, x, y, z, tone?]` at standing height (the head cube is x ±0.26, y 1.26–1.78, z ±0.26,
 * the face looks to +x). `tone` 1 / -1 = a lighter / darker shade of the hair (ties, braid links, parting);
 * any other number is a colour of its own (the pineapple's leaves, the bird in the nest, the flames' tips).
 * `mz(box…)` adds the mirror box on the other side (z → -z). A style without `crown` leaves the top bare
 * (mohawk). With a hat on (a `look.cap`, a worn hat: `look.hatOn`) the hair SQUASHES under it: every box that
 * starts at or above the hat band (`HAT_Y`) is left out, every other one is cut off at the band (an afro becomes a
 * puff round the head under the brim), so the hat always sits on the head and never has hair poking through it.
 *
 * Special colours (`STREAKS`, by colour id): the pictures are painted in their own colours (rainbow stripes,
 * dark roots with bright tips) and the boxes are white, instead of a grey picture tinted by the hair colour.
 *
 * Pixel skin (person-skin.js): the crown is an outer shell round the head (same top as the old crown box) whose
 * faces carry pixel hair — the fringe over the forehead, the sides, the back — from `shell`: `f` the fringe
 * length per front column (pixels from the top, 0-g), `s` the same along a side (front → back), `b` the back,
 * `top` 'stubble' / 'strip', `part` the parting column. Every other box gets a strand texture. Both are grey
 * pictures tinted by the box colour, so one cell serves every hair colour.
 */
import { B } from '../engine/kit.js';
import { SB, gridCell, cell } from './person-skin.js';
import { HAIR_COLOURS } from './config.js';
import { METAL_ALPHA } from './flair/luxe-metal.js';

const HAT_Y = 1.76;      // where a hat's band starts (world.js personHead cap, outfits.js hats)
/** The pixel shell drawn instead of the old crown box [0.56, 0.17, 0.56, -0.02, 1.7]: round the head, its top where the crown's was (1.87). */
const SHELL = [0.57, 0.57, 0.57, -0.01, 1.3, 0];
const SHELL_LOW = [0.57, 0.5, 0.57, -0.01, 1.3, 0]; // styles without a crown: just over the head
const mz = (...boxes) => boxes.flatMap(b => [b, [b[0], b[1], b[2], b[3], b[4], -b[5], b[6]]]);

const BACK_SHORT = [0.17, 0.36, 0.56, -0.2, 1.36, 0];
// Colours of their own (the 7th number of a box when it is not ±1)
const LEAF = 0x5fa836, LEAF_D = 0x478f2b, LEAF_K = 0x3f7420, BIRD = 0x6fa8c9, BIRD_D = 0x4f86a8, BEAK = 0xf0b23b, EYE = 0x1d1d1d, EGG = 0xf4f1ea;
const FIRE_R = 0xd8483c, FIRE_O = 0xe8862e, FIRE_Y = 0xffd23f;
const RAINBOW = [0xd8483c, 0xe8862e, 0xffd23f, 0x58b05a, 0x4f8fd8, 0x8e6bd1];
const SIDES = (x, y, h) => mz([0.3, h, 0.08, x, y, 0.31]);

/** id → { crown?: false, boxes: Box[], long?: true, shell } (`long`: the little 2D avatar and name pools read it). */
export const HAIR_STYLES = {
  short: { shell: { f: '5455565565565545', s: 'a988888888999aab', b: 12 }, boxes: [BACK_SHORT] },
  long: { long: true, shell: { f: 'gg777777777777gg', s: 'gggggggggggggggg', b: 16 },
    boxes: [[0.14, 0.75, 0.56, -0.27, 0.95, 0], [0.17, 0.4, 0.56, -0.2, 1.3, 0], ...mz([0.16, 0.5, 0.08, 0.04, 1.24, 0.31]),
      ...mz([0.08, 0.34, 0.12, 0.2, 0.96, 0.21])] }, // locks over the shoulders, in front
  ponytail: { shell: { f: '5556666556666555', s: 'a988888888899aaa', b: 12 }, boxes: [BACK_SHORT, [0.12, 0.12, 0.12, -0.31, 1.64, 0, -1], [0.18, 0.2, 0.18, -0.37, 1.78, 0], [0.17, 0.5, 0.17, -0.42, 1.28, 0], [0.12, 0.1, 0.12, -0.44, 1.2, 0, 1],
    ...mz([0.1, 0.36, 0.06, 0.18, 1.34, 0.3])] }, // a high tie whose tuft shows over the head (gone under a hat), the tail down the back, locks framing the face
  bob: { long: true, shell: { f: 'c88888888888888c', s: 'cccccccccccccccc', b: 12 }, boxes: [[0.2, 0.5, 0.64, -0.22, 1.2, 0], ...mz([0.46, 0.52, 0.08, -0.02, 1.2, 0.31]), [0.08, 0.2, 0.6, 0.28, 1.58, 0]] },
  parted: { shell: { f: '7776655444433333', s: 'a988888888999aab', b: 12, part: 12 }, boxes: [BACK_SHORT, ...SIDES(-0.08, 1.46, 0.28), [0.07, 0.16, 0.3, 0.28, 1.62, 0.14], [0.07, 0.1, 0.22, 0.28, 1.68, -0.15],
    [0.5, 0.025, 0.04, -0.02, 1.87, 0, -1], [0.5, 0.06, 0.26, -0.04, 1.87, 0.15]] },
  buzz: { crown: false, shell: { f: '3333333333333333', s: '6666666666666666', b: 9, top: 'stubble' }, boxes: [[0.54, 0.05, 0.54, -0.02, 1.77, 0], [0.14, 0.03, 0.14, -0.1, 1.82, 0.1], [0.14, 0.03, 0.14, 0.08, 1.82, -0.12], [0.12, 0.03, 0.12, -0.16, 1.82, -0.1, -1],
    [0.04, 0.06, 0.54, 0.265, 1.72, 0, -1], [0.05, 0.22, 0.54, -0.285, 1.56, 0], ...mz([0.5, 0.2, 0.03, -0.02, 1.58, 0.27])] },
  bun: { shell: { f: '3444444444444443', s: '8777777777777888', b: 13 }, boxes: [BACK_SHORT, [0.26, 0.05, 0.26, -0.04, 1.87, 0, -1], [0.22, 0.22, 0.22, -0.04, 1.92, 0]] },
  pigtails: { shell: { f: '5677766666677765', s: 'a988888888888888', b: 12, part: 8 }, boxes: [[0.17, 0.3, 0.56, -0.2, 1.42, 0], ...mz([0.14, 0.06, 0.12, -0.12, 1.6, 0.35, -1], [0.16, 0.32, 0.14, -0.12, 1.28, 0.35], [0.12, 0.1, 0.1, -0.12, 1.18, 0.35, 1])] },
  spiky: { shell: { f: '4646464646464646', s: '9888888888888899', b: 11 }, boxes: [BACK_SHORT, [0.12, 0.3, 0.12, -0.04, 1.87, 0], [0.12, 0.22, 0.12, 0.12, 1.87, 0.17], [0.12, 0.22, 0.12, 0.12, 1.87, -0.17],
    [0.12, 0.2, 0.12, -0.18, 1.87, 0.17], [0.12, 0.2, 0.12, -0.18, 1.87, -0.17]] },
  curly: { crown: false, shell: { f: '6575757575757576', s: 'cbcbcbcbcbcbcbcb', b: 14 }, boxes: [[0.64, 0.2, 0.64, -0.04, 1.68, 0], [0.22, 0.5, 0.66, -0.25, 1.28, 0], ...SIDES(-0.1, 1.46, 0.3),
    [0.28, 0.16, 0.28, -0.12, 1.88, 0], [0.2, 0.14, 0.2, 0.06, 1.86, 0.18], [0.2, 0.14, 0.2, 0.06, 1.86, -0.18], [0.16, 0.12, 0.16, -0.2, 1.88, 0.22, 1], [0.16, 0.12, 0.16, -0.2, 1.88, -0.22, 1]] },
  braid: { shell: { f: '7766554334556677', s: 'cccccccccccccccc', b: 14, part: 8 }, boxes: [[0.17, 0.4, 0.56, -0.2, 1.32, 0], [0.14, 0.17, 0.15, -0.33, 1.16, 0, 1], [0.14, 0.17, 0.15, -0.33, 1.01, 0, -1],
    [0.14, 0.12, 0.13, -0.33, 0.93, 0, 1], [0.16, 0.05, 0.14, -0.33, 0.9, 0, -1]] },
  mohawk: { crown: false, shell: { f: '2222225555222222', s: '4444444444444444', b: 9, top: 'strip' }, boxes: [[0.54, 0.14, 0.14, -0.02, 1.76, 0], [0.42, 0.16, 0.12, -0.06, 1.88, 0, 1], [0.12, 0.2, 0.12, 0.2, 1.88, 0], [0.06, 0.3, 0.12, -0.28, 1.5, 0]] },

  /* ── Wacky ones (big: they stand well over the head, the name tag and head looks rise with them) ── */
  afro: { shell: { f: '4444444444444444', s: 'cccccccccccccccc', b: 16 }, boxes: [ // afro khổng lồ
    [0.86, 0.42, 0.9, -0.06, 1.72, 0], [0.6, 0.5, 0.9, -0.2, 1.24, 0], ...mz([0.34, 0.36, 0.12, 0.02, 1.36, 0.39]),
    [0.62, 0.1, 0.66, -0.06, 2.14, 0, 1], ...mz([0.3, 0.3, 0.1, -0.1, 1.76, 0.47, -1])] },
  pineapple: { shell: { f: '5455565565565545', s: 'a988888888999aab', b: 12 }, boxes: [BACK_SHORT, // quả dứa
    [0.3, 0.1, 0.3, -0.04, 1.86, 0, LEAF_K], [0.08, 0.4, 0.08, -0.04, 1.94, 0, LEAF], ...mz([0.07, 0.3, 0.07, -0.04, 1.93, 0.1, LEAF_D], [0.06, 0.2, 0.06, 0.04, 1.93, 0.16, LEAF]),
    [0.07, 0.3, 0.07, 0.07, 1.93, 0, LEAF_D], [0.07, 0.32, 0.07, -0.15, 1.93, 0, LEAF_D], [0.06, 0.22, 0.06, -0.12, 1.93, 0.15, LEAF], [0.06, 0.22, 0.06, -0.12, 1.93, -0.15, LEAF_K]] },
  nest: { shell: { f: '5656565656565656', s: 'a988888888999aab', b: 12 }, boxes: [BACK_SHORT, // tổ chim có chim con
    ...mz([0.52, 0.1, 0.1, -0.02, 1.84, 0.22, -1]), [0.1, 0.1, 0.42, 0.21, 1.84, 0, -1], [0.1, 0.1, 0.42, -0.25, 1.84, 0, -1],
    [0.36, 0.05, 0.36, -0.02, 1.85, 0, -1], [0.04, 0.04, 0.3, 0.16, 1.94, 0.12, 1], [0.3, 0.04, 0.04, -0.12, 1.93, -0.24, 1], [0.04, 0.05, 0.26, -0.3, 1.92, -0.05, 1],
    [0.15, 0.12, 0.13, -0.03, 1.9, 0, BIRD], [0.1, 0.1, 0.1, 0.06, 2.0, 0, BIRD], [0.06, 0.03, 0.04, 0.13, 2.03, 0, BEAK], [0.02, 0.025, 0.104, 0.09, 2.05, 0, EYE],
    [0.07, 0.04, 0.09, -0.13, 1.97, 0, BIRD_D], [0.07, 0.08, 0.06, -0.14, 1.89, 0.13, EGG]] },
  broccoli: { crown: false, shell: { f: '2222222222222222', s: '4444444444444444', b: 8, top: 'stubble' }, boxes: [ // bông cải xanh
    [0.5, 0.12, 0.52, -0.02, 1.77, 0], [0.24, 0.2, 0.24, 0.1, 1.85, 0.13], [0.24, 0.2, 0.24, 0.1, 1.85, -0.13, 1], [0.24, 0.22, 0.24, -0.13, 1.86, 0.13, 1],
    [0.24, 0.22, 0.24, -0.13, 1.86, -0.13], [0.26, 0.22, 0.26, -0.01, 1.93, 0, 1], [0.08, 0.1, 0.46, 0.25, 1.73, 0]] },
  flame: { shell: { f: '5656565656565656', s: '9888888888888899', b: 11 }, boxes: [BACK_SHORT, [0.4, 0.12, 0.44, -0.05, 1.86, 0], // tóc lửa
    [0.14, 0.34, 0.14, -0.08, 1.95, 0, FIRE_O], [0.1, 0.24, 0.1, 0.05, 1.95, 0.12, FIRE_O], [0.1, 0.26, 0.1, -0.19, 1.95, -0.12, FIRE_O],
    [0.1, 0.2, 0.1, 0.06, 1.95, -0.13, FIRE_R], [0.1, 0.22, 0.1, -0.2, 1.95, 0.13, FIRE_R], [0.08, 0.1, 0.08, -0.08, 2.29, 0, FIRE_Y],
    [0.06, 0.08, 0.06, 0.05, 2.19, 0.12, FIRE_Y], [0.06, 0.08, 0.06, -0.19, 2.21, -0.12, FIRE_Y]] },
  bald3: { crown: false, shell: { f: '0000000000000000', s: '0000000000000000', b: 0, top: 'bald' }, boxes: [ // hói ba sợi
    [0.06, 0.2, 0.5, -0.29, 1.36, 0], ...mz([0.24, 0.16, 0.06, -0.13, 1.4, 0.28]),
    [0.02, 0.22, 0.02, 0.02, 1.78, 0], [0.02, 0.26, 0.02, -0.06, 1.78, 0.05], [0.02, 0.18, 0.02, -0.12, 1.78, -0.06],
    [0.06, 0.02, 0.02, 0.04, 1.99, 0], [0.02, 0.02, 0.06, -0.06, 2.03, 0.07]] },
  bedhead: { shell: { f: '6385a4729c5b3748', s: 'a9c8b98a9c8babca', b: 13 }, boxes: [BACK_SHORT, // mới ngủ dậy
    [0.3, 0.1, 0.12, -0.04, 1.84, 0.2], [0.12, 0.08, 0.3, -0.1, 1.78, 0.36], [0.1, 0.24, 0.1, 0.0, 1.86, -0.1], [0.28, 0.08, 0.1, -0.34, 1.72, 0.05],
    [0.1, 0.18, 0.1, 0.14, 1.86, 0.12, 1], [0.08, 0.12, 0.2, -0.2, 1.86, -0.18, -1], [0.06, 0.14, 0.12, -0.04, 1.6, -0.33], [0.16, 0.06, 0.06, -0.06, 2.04, -0.1, 1]] },
  bowl: { shell: { f: '5555555555555555', s: '9999999999999999', b: 9 }, boxes: [ // úp tô
    [0.62, 0.06, 0.62, -0.01, 1.83, 0], [0.63, 0.05, 0.63, -0.01, 1.62, 0, -1], [0.5, 0.05, 0.5, -0.01, 1.89, 0, 1]] },
  mullet: { shell: { f: '4444444444444444', s: '7777777777777999', b: 16 }, boxes: [ // mullet
    [0.17, 0.4, 0.56, -0.2, 1.3, 0], [0.16, 0.42, 0.5, -0.23, 0.94, 0], [0.18, 0.07, 0.54, -0.27, 0.9, 0, 1], ...mz([0.12, 0.3, 0.06, -0.2, 1.0, 0.24])] },
  tallbuzz: { crown: false, shell: { f: '3333333333333333', s: '5555555555555555', b: 8, top: 'stubble' }, boxes: [ // đầu đinh cao chót vót
    [0.54, 0.56, 0.54, -0.02, 1.78, 0], [0.55, 0.03, 0.55, -0.02, 2.02, 0, -1], [0.5, 0.03, 0.5, -0.02, 2.34, 0, 1]] },
  horns: { shell: { f: '5455565565565545', s: 'a988888888999aab', b: 12 }, boxes: [BACK_SHORT, // sừng tóc hai bên
    ...mz([0.15, 0.16, 0.15, -0.04, 1.84, 0.17], [0.11, 0.14, 0.11, -0.04, 1.98, 0.22, 1], [0.08, 0.12, 0.08, -0.04, 2.1, 0.27], [0.05, 0.09, 0.05, -0.04, 2.2, 0.31, -1])] },
  duster: { shell: { f: '5455565565565545', s: 'a988888888999aab', b: 12 }, boxes: [BACK_SHORT, [0.2, 0.08, 0.22, -0.06, 1.86, 0, -1], // tóc chổi lông gà
    [0.08, 0.44, 0.07, -0.06, 1.92, 0], ...mz([0.07, 0.36, 0.06, -0.06, 1.92, 0.1, 1], [0.07, 0.26, 0.06, -0.06, 1.9, 0.2, -1], [0.07, 0.16, 0.06, -0.06, 1.88, 0.29]),
    [0.13, 0.1, 0.1, -0.06, 2.3, 0, 1], ...mz([0.11, 0.09, 0.09, -0.06, 2.22, 0.1], [0.1, 0.08, 0.08, -0.06, 2.12, 0.21, 1])] },
  softserve: { shell: { f: '6575757575757576', s: 'a988888888999aab', b: 12 }, boxes: [BACK_SHORT, // tóc xoắn ốc kem
    [0.52, 0.12, 0.52, -0.02, 1.84, 0], [0.42, 0.12, 0.42, 0, 1.96, 0.02, 1], [0.32, 0.11, 0.32, 0.02, 2.08, -0.02], [0.2, 0.1, 0.2, 0, 2.19, 0.02, 1],
    [0.08, 0.1, 0.08, 0.03, 2.29, 0, -1]] },
  rainbowhawk: { crown: false, shell: { f: '2222225555222222', s: '4444444444444444', b: 9, top: 'strip' }, boxes: [[0.54, 0.06, 0.14, -0.02, 1.76, 0], // mohican cầu vồng
    [0.1, 0.22, 0.12, 0.2, 1.8, 0, RAINBOW[0]], [0.1, 0.3, 0.12, 0.1, 1.8, 0, RAINBOW[1]], [0.1, 0.34, 0.12, 0, 1.8, 0, RAINBOW[2]],
    [0.1, 0.32, 0.12, -0.1, 1.8, 0, RAINBOW[3]], [0.1, 0.27, 0.12, -0.2, 1.78, 0, RAINBOW[4]], [0.08, 0.3, 0.12, -0.29, 1.56, 0, RAINBOW[5]]] },
  seaweed: { long: true, shell: { f: 'gg888888888888gg', s: 'gggggggggggggggg', b: 16 }, boxes: [ // tóc rong biển dài
    [0.12, 0.9, 0.56, -0.27, 0.72, 0], [0.17, 0.4, 0.56, -0.2, 1.3, 0], ...mz([0.08, 0.72, 0.08, -0.15, 0.78, 0.31], [0.1, 0.16, 0.08, -0.18, 0.66, 0.34, 1],
      [0.08, 0.6, 0.08, 0.06, 0.92, 0.32, -1], [0.1, 0.14, 0.1, 0.09, 0.8, 0.34], [0.08, 0.44, 0.1, 0.2, 0.9, 0.22, 1])] },
};

/**
 * Special hair colours (ids in HAIR_COLOURS): stripes along the strands (`by: 'col'`), bands from root to tip ('row'),
 * or metal ('metal': the Xa Xỉ colours, `colours` = [hi, mid, lo, deep]): a ring of light across the top, the body,
 * darker tips and grooves, painted with METAL_ALPHA so the skin's shader runs a shine over them (flair/luxe-metal.js).
 * Metal tones are darker than they look: daylight lights a face ~1.6×.
 */
export const STREAKS = {
  rainbow: { by: 'col', colours: RAINBOW },
  duo: { by: 'row', colours: [0x231d18, 0x231d18, 0x231d18, 0xd9c04a] }, // dark roots, bright yellow tips
  gold: { by: 'metal', colours: [0xf0d070, 0xc8a038, 0xa07a20, 0x6a4a10] },
  platinum: { by: 'metal', colours: [0xd2dce4, 0x9eacb8, 0x6e7c8a, 0x46505c] },
  emerald: { by: 'metal', colours: [0x48d494, 0x14905a, 0x0a6a40, 0x053e26] },
};
const STREAK_BY_HEX = new Map(Object.entries(STREAKS).filter(([id]) => HAIR_COLOURS[id] !== undefined).map(([id, st]) => [HAIR_COLOURS[id], { id, ...st }]));
const streakOf = look => STREAK_BY_HEX.get(look.hair) || null;
const isOwnColour = tone => tone !== undefined && tone !== 1 && tone !== -1;

/** A hair colour one shade lighter (tone 1) or darker (tone -1). */
export function shade(hex, tone) {
  const f = tone > 0 ? 1.22 : 0.74;
  const c = s => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * f)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

/** The style a look has: its own choice, else long or short by its `longHair`. */
export const styleOf = look => (look.hairStyle && HAIR_STYLES[look.hairStyle] ? look.hairStyle : look.longHair ? 'long' : 'short');
const hatted = look => !!(look.cap || look.hatOn);

/** The boxes of a look's hair that stay with this hat state (the first one is the pixel shell): under a hat the hair is squashed. */
function boxesOf(look) {
  const st = HAIR_STYLES[styleOf(look)];
  const all = [st.crown === false ? SHELL_LOW : SHELL, ...st.boxes];
  if (!hatted(look)) return all;
  return all.filter(b => b[4] < HAT_Y).map(b => (b === SHELL || b === SHELL_LOW || b[4] + b[1] <= HAT_Y ? b : [b[0], HAT_Y - b[4], ...b.slice(2)]))
    .filter(b => b[1] >= 0.02);
}

/** Top of the hair, metres (what sits on the head, e.g. the monkey, rests on it). */
export function hairTop(look) {
  return boxesOf(look).reduce((m, b) => Math.max(m, b[4] + b[1]), 0);
}

/** The cache key part of a look's hair: style, colour, accessory and whether a hat hides the top. */
export const hairKey = look => `${styleOf(look)}|${look.hair}|${hatted(look) ? 1 : 0}|${look.hairAcc || ''}|${look.hairAcc ? look.accent2 || look.accent || 0 : 0}`;

/* ── Pixel pictures (grey, tinted by the hair colour) ─────────────── */
const GREY = { h: 0xe0e0e0, H: 0xa4a4a4, D: 0x7c7c7c, l: 0xffffff };
const len = ch => parseInt(ch, 17) || 0;

/**
 * One face of the shell: a column of hair `lens[c]` pixels long from the top. Flat colour, read like a hand-made
 * skin: a short light streak top-left, a darker tip row, a few clean strand lines (every 4th column, lower half).
 */
function hairFace(lens, part) {
  return Array.from({ length: 16 }, (_, r) => lens.map((L, c) => {
    if (r >= L) return '.';
    if (c === part && r < 4) return 'D';
    if (r === L - 1 && L > 2) return 'H';
    if (c % 4 === 3 && r > 3) return 'H';
    if (r === 1 && c >= 2 && c <= 4) return 'l';
    return 'h';
  }).join(''));
}
function topFace(kind, part) {
  return Array.from({ length: 16 }, (_, r) => Array.from({ length: 16 }, (_, c) => {
    if (kind === 'bald') return '.';
    if (kind === 'strip') return c >= 6 && c <= 9 ? 'h' : 'D';
    if (kind === 'stubble') return 'H';
    if (c === part) return 'D';
    return r >= 2 && r <= 3 && c >= 3 && c <= 6 ? 'l' : 'h';
  }).join(''));
}
const grey = ch => (ch === '.' ? null : GREY[ch]);

/** A grey picture painted in a special colour's own colours (STREAKS), shaded as the grey says. */
function streakCell(key, rows, st, top = false) {
  if (st.by === 'metal') return metalCell(key, rows, st.colours, top);
  const f = { h: 1, l: 1.18, H: 0.8, D: 0.64 }, n = st.colours.length;
  return cell(key, rows[0].length, rows.length, set => rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    const i = st.by === 'col' ? Math.floor(x * n / row.length) : Math.min(n - 1, Math.floor(y * n / rows.length));
    set(x, y, tint(st.colours[i], f[ch] || 1));
  })));
}
/** A grey picture in metal: a bright ring a fifth of the way down (its middle row brighter still), deep grooves and tips. */
function metalCell(key, rows, [hi, mid, lo, deep], top = false) {
  const H = rows.length, r0 = Math.max(1, Math.round(H * 0.14)), r1 = Math.max(r0, Math.round(H * 0.3)), mr = Math.round((r0 + r1) / 2);
  // the top of the head gets the most sun: painted a step darker, no ring
  if (top) return cell(key, rows[0].length, H, set => rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== '.') set(x, y, ch === 'D' ? deep : ch === 'l' ? mid : lo, METAL_ALPHA);
  })));
  return cell(key, rows[0].length, H, set => rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    const ring = y >= r0 && y <= r1;
    let c = ch === 'D' ? deep : ch === 'H' ? (ring ? mid : lo) : ch === 'l' || ring ? hi : y > H * 0.62 ? lo : mid;
    if (ring && y === mr && ch !== 'D' && ch !== 'H' && (x + y) % 5 !== 0) c = tint(hi, 1.12);
    set(x, y, c, METAL_ALPHA);
  })));
}
const tint = (hex, k) => {
  const c = s => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * k)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
};

/** The atlas cells of a style's shell (front, sides, back, top), one set per style (and special colour). */
function shellCells(id, st) {
  const sh = HAIR_STYLES[id].shell;
  const f = [...sh.f].map(len), s = [...sh.s].map(len), b = Array(16).fill(sh.b);
  const part = sh.part === undefined ? -1 : sh.part;
  // The side as seen from +z has the front on its right; from -z on its left
  const sideR = [...s].reverse();
  const cl = st ? (k, rows) => streakCell(`hair|${id}|${k}|${st.id}`, rows, st) : (k, rows) => gridCell(`hair|${id}|${k}`, rows, grey);
  return {
    px: cl('f', hairFace(f, part)), nx: cl('b', hairFace(b, -1)),
    pz: cl('r', hairFace(sideR, -1)), nz: cl('l', hairFace(s, -1)),
    py: st ? streakCell(`hair|${id}|t|${st.id}`, topFace(sh.top, part), st, true) : cl('t', topFace(sh.top, part)), ny: cl('n', Array(2).fill('..')),
  };
}
// Other hair boxes: flat, light top-left, one shade along the right and the bottom
const STRANDS = Array.from({ length: 8 }, (_, r) => Array.from({ length: 6 }, (_, c) => (c === 5 || r === 7 ? 'H' : r === 0 && c < 3 ? 'l' : 'h')).join(''));
const strandCell = st => (st ? streakCell(`hair|strand|${st.id}`, STRANDS, st) : gridCell('hair|strand', STRANDS, grey));

/* ── Hair accessories (look.hairAcc, colour look.accent2 || look.accent) ── */
const ACC = {
  band: c => [[0.03, 0.06, 0.58, 0.28, 1.62, 0, c], [0.03, 0.06, 0.58, -0.3, 1.62, 0, c], ...mz([0.58, 0.06, 0.03, -0.01, 1.62, 0.3, c])],
  bow: c => [[0.06, 0.12, 0.05, -0.08, 1.6, 0.3, c], [0.06, 0.08, 0.06, 0.0, 1.62, 0.3, 0xffffff], [0.06, 0.12, 0.05, 0.08, 1.6, 0.3, c]],
  flower: c => [[0.05, 0.05, 0.05, 0.1, 1.63, 0.3, 0xffd23f], [0.05, 0.05, 0.04, 0.1, 1.68, 0.3, c], [0.05, 0.05, 0.04, 0.1, 1.58, 0.3, c],
    [0.05, 0.05, 0.04, 0.05, 1.63, 0.3, c], [0.05, 0.05, 0.04, 0.15, 1.63, 0.3, c]],
  headphones: c => [[0.1, 0.05, 0.62, -0.02, 1.86, 0, 0x2b2b33], ...mz([0.06, 0.4, 0.04, -0.02, 1.48, 0.31, 0x2b2b33], [0.18, 0.2, 0.07, -0.02, 1.36, 0.32, c])],
  scrunchie: c => [[0.16, 0.08, 0.16, -0.32, 1.66, 0, c]],
  clip: c => [[0.04, 0.09, 0.04, 0.12, 1.6, 0.3, c], [0.04, 0.04, 0.1, 0.12, 1.625, 0.3, c]], // a little star clip at the side
};

/** Draw the hair of `look` into `parent`, `dy` below where it sits on a standing person. */
export function hairBoxes(parent, look, dy) {
  const id = styleOf(look), st = streakOf(look);
  for (const b of boxesOf(look)) {
    const [w, h, d, x, y, z, tone] = b;
    if (isOwnColour(tone)) { B(w, h, d, tone, x, y - dy, z, parent); continue; } // leaves, a bird, flames: plain
    // A special colour paints its own pictures on white boxes (a tone still shades them a little)
    const col = st ? (tone ? shade(0xdedede, tone) : 0xffffff) : tone ? shade(look.hair, tone) : look.hair;
    if (b === SHELL || b === SHELL_LOW) SB(w, h, d, col, x, y - dy, z, parent, shellCells(id, st));
    else SB(w, h, d, col, x, y - dy, z, parent, { all: strandCell(st) });
  }
  const acc = look.hairAcc && ACC[look.hairAcc];
  if (acc) for (const [w, h, d, x, y, z, c] of acc(look.accent2 || look.accent || 0xe86e8f)) {
    if (hatted(look) && y + h > HAT_Y) continue;
    B(w, h, d, c, x, y - dy, z, parent);
  }
}

/** `hair` ({ style, colour } ids, as the server sends them) as the look keys it sets. */
export function hairLook(hair, colours) {
  const out = {};
  if (hair && hair.style && HAIR_STYLES[hair.style]) { out.hairStyle = hair.style; out.longHair = !!HAIR_STYLES[hair.style].long; }
  if (hair && hair.colour && colours[hair.colour] !== undefined) out.hair = colours[hair.colour];
  if (hair && hair.face) out.face = hair.face; // Khuôn mặt (face-styles.js)
  if (hair && hair.shape) out.shape = hair.shape; // Dáng người (body-shapes.js)
  return out;
}
