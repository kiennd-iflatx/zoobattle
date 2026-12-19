/**
 * Khuôn mặt — the face styles a person can have, as pixel art painted on the front of the head (game-data
 * `hair.faces` names and prices the same ids). A face is a 16×16 picture over the head's front (x 0.262,
 * y 1.26–1.78, z ±0.26: one pixel ≈ 3.3 cm) built from small stamps of letters: eyes, brows, mouth and
 * extras. No per-style code. The eyes stay where the old box eyes were (y 1.48–1.56, z ±0.12), so worn
 * glasses / masks (outfits.js, x ≥ 0.28) and Phong cách still line up.
 *
 * Boys and girls differ softly: girls get a lash flick, thin brows in their hair colour, a light blush and a
 * pinker mouth; boys a broader, darker brow. Eye colour is `look.eyes` (EYE_COLOURS).
 *
 * Letters: k ink · w white · i / I iris / pupil row · b brow · p / P blush / deeper blush · m mouth · t tongue · f freckle ·
 * g glasses frame · H hair shade (moustache) · c / C tear / deeper tear (also the clown's diamonds) · d drool ·
 * y / Y star yellow / its shade · r clown red · K dark lens. `.` = skin shows through (transparent).
 *
 * The wacky faces (mắt lác, mắt xoáy, khóc như suối…) are the same recipe with wider eye stamps (`{ r, dx, dy }`:
 * rows, and where they start from the usual eye corner) and `marks`: [x, y, rows] stamps drawn last, over the eyes.
 */
import { shade } from './hair-styles.js';
import { SB, gridCell, CLEAR } from './person-skin.js';

/** Eye colours [iris, shade]. */
export const EYE_COLOURS = {
  brown: [0x9a5a2e, 0x3a2014], dark: [0x5e4030, 0x1f140e], hazel: [0xb08a3a, 0x4e3814],
  blue: [0x4f9be8, 0x1f3f80], green: [0x4fae62, 0x1f4f2a], grey: [0x8a9aa8, 0x3a444e],
};
export const eyesOf = look => (look.eyes && EYE_COLOURS[look.eyes] ? look.eyes : 'brown');
export const isGirl = look => (look.girl !== undefined ? !!look.girl : !!look.longHair);

/*
 * Eye stamps, 3 wide, as seen (both eyes the same way round, so the light comes from the top left on each):
 * a dark lid line, the iris with a 1-px white highlight, a darker pupil row at the bottom.
 */
const EYES = {
  open: ['kkk', 'wii', 'iii', 'III'],
  sparkle: ['kkk', 'wwi', 'wii', 'III'],
  happy: ['.k.', 'k.k'],          // ^ ^
  sleepy: ['kkk', 'III'],         // half closed
  // wacky ones
  crossL: { r: ['kkk', 'wwi', 'wwI', 'www'] },  // both look at the nose
  crossR: { r: ['kkk', 'iww', 'Iww', 'www'] },
  spiral: { r: ['kkkkk', 'k...k', 'k.k.k', 'k.kkk', 'k....'], dx: -1, dy: -1 },
  big: { r: ['kkkkk', 'wwiii', 'wiiii', 'iiiii', 'IIIII'], dx: -1, dy: -1 },
  tiny: { r: ['.k.', '.k.'], dy: 1 },
  bulge: { r: ['.kkk.', 'kwwwk', 'kwkwk', 'kwwwk', '.kkk.'], dx: -1, dy: -1 },
  shut: { r: ['kkk'], dy: 1 },
  squeeze: { r: ['k..', '.kk', 'k..'], dy: 0 },   // > <
  squeezeR: { r: ['..k', 'kk.', '..k'], dy: 0 },
  up: { r: ['kkk', 'wIw', 'www', 'www'] },        // the pupil rolled up
  panic: { r: ['kkk', 'www', 'wkw', 'www'] },
  star: { r: ['..y..', '.yyy.', 'yyyyy', '.yYy.', '.y.y.'], dx: -1, dy: -1 },
  glare: { r: ['kkk', 'wii', 'III'], dy: 1 },     // narrowed (angry)
  heart: { r: ['PP.PP', 'PwPPP', '.PPP.', '..P..'], dx: -1 }, // heart eyes (love)
};
const LASH = new Set(['open', 'sparkle', 'sleepy']);
/* Mouth stamps, centred on columns 7–8, first row at 12: tiny */
const MOUTHS = {
  small: ['.mm.'],
  smile: ['m..m', '.mm.'],
  open: ['.mm.', '.tt.'],
  smirk: ['...m', '.mm.'],
  under: ['', '.mm.'],
  frown: ['.mm.', 'm..m'],
};

/**
 * id → face recipe: eyes (both, or [left, right]), brow kind, mouth (null = none), extras, marks.
 * brow: 'soft' (by sex) · 'bold' · 'lift' (the cool one) · 'uni' (one brow across) · 'worried' · 'cross' (angry) · 'high' · 'none'
 * — extras: blush, freckles, glasses, moustache.
 */
export const FACE_STYLES = {
  plain: { eyes: 'open', mouth: 'small' },
  sparkle: { eyes: 'sparkle', mouth: 'small' },
  happy: { eyes: 'happy', mouth: 'smile', blush: 1 },
  sleepy: { eyes: 'sleepy', mouth: 'small' },
  brows: { eyes: 'open', brow: 'bold', mouth: 'small' },
  blush: { eyes: 'open', mouth: 'small', blush: 2 },
  freckles: { eyes: 'open', mouth: 'small', freckles: true },
  smile: { eyes: 'open', mouth: 'smile' },
  tongue: { eyes: ['open', 'happy'], mouth: 'open' },
  moustache: { eyes: 'open', mouth: 'under', moustache: true },
  roundglass: { eyes: 'open', mouth: 'small', glasses: true },
  cool: { eyes: ['open', 'happy'], brow: 'lift', mouth: 'smirk' },
  // Wacky faces
  cross: { eyes: ['crossL', 'crossR'], mouth: 'smirk' },                                   // mắt lác
  dizzy: { eyes: 'spiral', brow: 'none', mouth: null, marks: [[6, 12, ['m.m.', '.m.m']]] }, // mắt xoáy chóng mặt
  oddeyes: { eyes: ['big', 'tiny'], brow: 'lift', mouth: 'smirk' },                        // một mắt to một mắt nhỏ
  bulgy: { eyes: 'bulge', brow: 'none', mouth: 'open' },                                   // mắt lồi
  crying: { eyes: ['squeeze', 'squeezeR'], brow: 'worried', mouth: null,                   // khóc như suối
    marks: [[3, 9, ['cc', 'cc', 'cC', 'cc', 'Cc', 'cc', 'cC']], [11, 9, ['cc', 'cc', 'Cc', 'cc', 'cC', 'cc', 'Cc']], [6, 11, ['mmmm', 'mttm', '.mm.']]] },
  drool: { eyes: 'shut', brow: 'soft', mouth: null, marks: [[6, 12, ['.mm', 'mtm', '.mm']], [8, 13, ['.d', 'dd', 'dd', '.d']]] }, // ngủ gật chảy dãi
  derp: { eyes: ['up', 'crossR'], brow: 'none', mouth: null, marks: [[3, 4, ['bbb']], [10, 3, ['bbb']], [5, 12, ['mmmmm', '...tt', '...tt']]] }, // mặt đơ lè lưỡi lệch
  unibrow: { eyes: 'open', brow: 'uni', mouth: 'small' },                                  // lông mày dính liền
  bigmoustache: { eyes: 'open', brow: 'bold', mouth: null,                                 // ria mép khổng lồ
    marks: [[0, 9, ['H..............H', 'HH.HHHHHHHHHH.HH', '.HHHHHH..HHHHHH.', '..HHHH....HHHH..']]] },
  gaptooth: { eyes: 'happy', brow: 'high', mouth: null, marks: [[5, 11, ['mmmmmm', 'mwkwwm', '.mmmm.']]] }, // cười sún răng
  panic: { eyes: 'panic', brow: 'worried', mouth: null, marks: [[6, 11, ['.mm.', 'mkkm', 'mkkm', '.mm.']], [13, 1, ['.c', 'cc', 'cC']]] }, // hoảng hốt
  stars: { eyes: 'star', brow: 'high', mouth: 'open' },                                    // mắt sao
  cat: { eyes: 'happy', brow: 'none', mouth: null, blush: 1,                               // mặt mèo :3
    marks: [[7, 11, ['pp']], [5, 12, ['m.mm.m', '.m..m.']], [0, 10, ['kk']], [0, 12, ['kk']], [14, 10, ['kk']], [14, 12, ['kk']]] },
  shades: { eyes: 'open', brow: 'bold', mouth: 'smirk',                                    // đeo kính đen vẽ
    marks: [[1, 5, ['kkkkkk..kkkkkk', 'kwKKKkkkkwKKKk', 'kKKKKk..kKKKKk', '.kkkk....kkkk.']]] },
  clown: { eyes: 'open', brow: 'high', mouth: null,                                        // mặt hề má đỏ
    marks: [[4, 4, ['c']], [4, 10, ['c']], [11, 4, ['c']], [11, 10, ['c']], [1, 9, ['rr', 'rr']], [13, 9, ['rr', 'rr']],
      [7, 9, ['rr', 'rr']], [3, 12, ['r........r', '.rrrrrrrr.', '..rrrrrr..']]] },
  // Moods (NANA-ASSETS §2: the expressions the game lacked)
  angry: { eyes: 'glare', brow: 'cross', mouth: 'frown' },                                // giận dỗi
  love: { eyes: 'heart', brow: 'high', mouth: 'open', blush: 1 },                          // mắt tim
};

/** The face a look has: its own choice, else the plain eyes. */
export const faceOf = look => (look.face && FACE_STYLES[look.face] ? look.face : 'plain');

/** The 16 rows of a face picture. */
export function faceRows(id, girl) {
  const f = FACE_STYLES[id] || FACE_STYLES.plain;
  const px = Array.from({ length: 16 }, () => Array(16).fill('.'));
  const put = (x, y, ch) => { if (ch !== '.' && x >= 0 && x < 16 && y >= 0 && y < 16) px[y][x] = ch; };
  // Each eye: columns 3–5 (left) / 10–12 (right), lid on row 6; `out` = the outer corner's side
  const [eL, eR] = Array.isArray(f.eyes) ? f.eyes : [f.eyes, f.eyes];
  const stamp = (x0, y0, rows) => rows.forEach((row, r) => [...row].forEach((ch, c) => put(x0 + c, y0 + r, ch)));
  [[eL, 3, -1], [eR, 10, 1]].forEach(([kind, x0, out]) => {
    const st = EYES[kind] || EYES.open, rows = Array.isArray(st) ? st : st.r;
    const top = (kind === 'happy' || kind === 'sleepy' ? 7 : 6) + (st.dy || 0);
    stamp(x0 + (st.dx || 0), top, rows);
    const outer = out < 0 ? x0 : x0 + 2;
    if (girl && LASH.has(kind)) put(outer + out, top, 'k'); // one lash flick at the outer corner
    // Brows, 3 px: boys straight and dark, girls lighter with the outer end dropped; 'bold' two rows, 'lift' raised
    const brow = f.brow === 'lift' && out > 0 ? 'lift' : f.brow === 'lift' ? 'soft' : f.brow || 'soft';
    for (let c = 0; c < 3; c++) {
      const x = x0 + c, inner = out < 0 ? c === 2 : c === 0;
      if (brow === 'bold' || brow === 'uni') { put(x, 3, 'b'); put(x, 4, 'b'); }
      else if (brow === 'lift') put(x, 3, 'b');
      else if (brow === 'high') put(x, 2, 'b');
      else if (brow === 'worried') put(x, inner ? 3 : 4, 'b'); // inner ends up: sad / scared
      else if (brow === 'cross') put(x, inner ? 5 : c === 1 ? 4 : 3, 'b'); // inner ends down: angry
      else if (brow !== 'none') put(x, girl && x === outer ? 5 : 4, 'b');
    }
  });
  if (f.brow === 'uni') for (let x = 6; x <= 9; x++) put(x, 4, 'b'); // the two brows meet over the nose
  if (f.mouth !== null) stamp(6, 12, MOUTHS[f.mouth] || MOUTHS.small);
  const blush = f.blush || (girl ? 1 : 0);
  if (blush) [2, 3, 12, 13].forEach(x => put(x, 10, blush > 1 ? 'P' : 'p')); // 2×1 under each eye ('blush': deeper)
  if (f.freckles) [[2, 10], [4, 10], [3, 11], [11, 10], [13, 10], [12, 11]].forEach(([x, y]) => put(x, y, 'f'));
  if (f.moustache) { for (let x = 5; x <= 10; x++) put(x, 11, 'H'); [4, 5, 10, 11].forEach(x => put(x, 12, 'H')); }
  if (f.glasses) {
    [[2, 6], [9, 13]].forEach(([a, b]) => {
      for (let x = a; x <= b; x++) { put(x, 5, 'g'); put(x, 10, 'g'); }
      for (let y = 5; y <= 10; y++) { put(a, y, 'g'); put(b, y, 'g'); }
    });
    put(7, 7, 'g'); put(8, 7, 'g');
  }
  for (const [x, y, rows] of f.marks || []) stamp(x, y, rows);
  return px.map(r => r.join(''));
}

const INK = { k: 0x2a201b, w: 0xffffff, m: 0x8a3030, t: 0xe8647c, f: 0xb06a3a, g: 0x7a4f2a,
  c: 0x6fb8e8, C: 0x3f7fc0, d: 0xcfeaf5, y: 0xffd23f, Y: 0xe0a020, r: 0xd8483c, K: 0x2b2f38 };
const GIRL_INK = { m: 0xc0485a };

/** The atlas cell of a face (by style, eye colour, brow colour and sex). */
export function faceCell(look) {
  const id = faceOf(look), girl = isGirl(look), eyes = EYE_COLOURS[eyesOf(look)];
  const brow = girl ? shade(look.hair, -1) : shade(shade(look.hair, -1), -1);
  const key = `face|${id}|${eyesOf(look)}|${look.hair}|${girl ? 1 : 0}`;
  const pal = { ...INK, ...(girl ? GIRL_INK : {}), i: eyes[0], I: eyes[1], b: brow, p: girl ? 0xf29a96 : 0xe58a80, P: 0xe8647c, H: shade(look.hair, -1) };
  return gridCell(key, faceRows(id, girl), ch => (ch === '.' ? null : pal[ch]));
}

/** Draw the face of `look` into `parent`, `dy` below where it sits on a standing person: one thin plate. */
export function faceBoxes(parent, look, dy) {
  const clear = CLEAR();
  SB(0.006, 0.52, 0.52, 0xffffff, 0.261, 1.26 - dy, 0, parent, { px: faceCell(look), all: clear });
}
