/**
 * Feelings — the stickers that show over a head for a moment (ui/feeling-bubbles.js): a named feeling, one picture
 * each, all in ONE atlas (one image, shared by every bubble on screen). The pictures here are the game's own pixel
 * style (a round yellow face on a cream bubble with a wooden edge, 12×12 pixels a face); `PAINT` draws one onto a
 * cell through `px(x, y, w, h, colour)`, so the atlas needs no image file and the rules here are pure.
 * A sheet of drawn stickers (a character's own face on a bubble) can replace the painted cells: same ids, same grid.
 */
export const FEELINGS = [
  'happy', 'laugh', 'startled', 'scared', 'cross', 'sad',
  'cry', 'worried', 'puzzled', 'sleepy', 'hungry', 'loving',
  'smug', 'sheepish', 'suspicious', 'breathless', 'mischievous', 'holdbreath',
];
/**
 * The atlas: one image, 6 cells a row. The drawn sheets of the characters come first (each 12 stickers, in the order of
 * the sheet they were cut from by scripts/cut-stickers.py), then the game's own painted faces for everyone else (people
 * of other characters, animals): `generic`, all FEELINGS in order. A character's set may lack a feeling: that one falls back to generic.
 */
export const SHEETS = {
  nana: ['laugh', 'mischievous', 'startled', 'scared', 'holdbreath', 'smug', 'happy', 'sad', 'cross', 'sleepy', 'hungry', 'loving'],
  ba_nana: ['startled', 'cross', 'happy', 'worried', 'puzzled', 'sleepy', 'breathless', 'sheepish', 'suspicious', 'cry', 'smug', 'loving'],
};
export const ATLAS = { cols: 6, cell: 128 };
const SET_ORDER = [...Object.keys(SHEETS), 'generic'];
const FIRST = Object.fromEntries(SET_ORDER.map((id, k) => [id, SET_ORDER.slice(0, k).reduce((n, o) => n + (SHEETS[o] || FEELINGS).length, 0)]));
export const CELLS = SET_ORDER.reduce((n, o) => n + (SHEETS[o] || FEELINGS).length, 0);
export const ROWS = Math.ceil(CELLS / ATLAS.cols);
/** The picture of `feeling` for the sticker set `setId` (a character id or 'generic'): { set, col, row } or null for a name that is no feeling. */
export function slotOf(setId, feeling) {
  let set = SHEETS[setId] ? setId : 'generic', k = (SHEETS[set] || FEELINGS).indexOf(feeling);
  if (k < 0) { set = 'generic'; k = FEELINGS.indexOf(feeling); }
  if (k < 0) return null;
  const i = FIRST[set] + k;
  return { set, col: i % ATLAS.cols, row: Math.floor(i / ATLAS.cols) };
}
/** Where the generic painted face `feeling` goes in the atlas (cell index). */
export const genericCell = feeling => FIRST.generic + FEELINGS.indexOf(feeling);
/** The sticker set of a person or animal: its character's, else generic. */
export const setOfLook = look => (look && look.character && SHEETS[look.character] ? look.character : 'generic');

const K = '#33261a', W = '#ffffff', R = '#d8483c', P = '#e86e8f', B = '#4fb0e6', Y = '#ffd23f', O = '#e39a1c', RED = '#f2744a', PALE = '#cfe9f5';
/** Face colour by feeling (the rest is yellow). */
const SKIN = { cross: RED, scared: PALE, holdbreath: PALE, sleepy: '#ffe58a' };

// Each painter draws features on the 12×12 face; (0,0) is the top left of the face.
const eyesDots = p => { p(3, 4, 2, 2, K); p(7, 4, 2, 2, K); };
const PAINT = {
  happy: p => { p(2, 5, 1, 1, K); p(3, 4, 2, 1, K); p(4, 5, 1, 1, K); p(7, 5, 1, 1, K); p(8, 4, 2, 1, K); p(9, 5, 1, 1, K); p(3, 7, 6, 1, K); p(4, 8, 4, 2, R); p(4, 8, 4, 1, W); },
  laugh: p => { p(2, 3, 2, 1, K); p(3, 4, 2, 1, K); p(2, 5, 2, 1, K); p(8, 3, 2, 1, K); p(7, 4, 2, 1, K); p(8, 5, 2, 1, K); p(2, 7, 8, 1, K); p(3, 8, 6, 2, R); p(3, 8, 6, 1, W); p(0, 5, 1, 2, B); p(11, 5, 1, 2, B); },
  startled: p => { p(2, 3, 3, 4, W); p(7, 3, 3, 4, W); p(3, 4, 1, 2, K); p(8, 4, 1, 2, K); p(2, 1, 3, 1, K); p(7, 1, 3, 1, K); p(5, 8, 2, 3, K); p(5, 9, 2, 1, R); },
  scared: p => { p(2, 3, 3, 4, W); p(7, 3, 3, 4, W); p(3, 5, 1, 1, K); p(8, 5, 1, 1, K); p(2, 2, 3, 1, K); p(7, 2, 3, 1, K); p(3, 8, 1, 1, K); p(4, 9, 1, 1, K); p(5, 8, 1, 1, K); p(6, 9, 1, 1, K); p(7, 8, 1, 1, K); p(10, 1, 1, 2, B); p(10, 3, 1, 1, B); },
  cross: p => { p(2, 3, 1, 1, K); p(3, 4, 1, 1, K); p(4, 4, 1, 1, K); p(9, 3, 1, 1, K); p(8, 4, 1, 1, K); p(7, 4, 1, 1, K); p(3, 5, 2, 2, K); p(7, 5, 2, 2, K); p(3, 9, 6, 1, K); p(2, 10, 1, 1, K); p(9, 10, 1, 1, K); },
  sad: p => { eyesDots(p); p(2, 2, 1, 1, K); p(3, 3, 2, 1, K); p(9, 2, 1, 1, K); p(7, 3, 2, 1, K); p(4, 9, 4, 1, K); p(3, 10, 1, 1, K); p(8, 10, 1, 1, K); p(3, 6, 1, 3, B); },
  cry: p => { p(2, 5, 3, 1, K); p(7, 5, 3, 1, K); p(2, 6, 1, 5, B); p(9, 6, 1, 5, B); p(4, 8, 4, 3, K); p(5, 9, 2, 2, R); },
  worried: p => { eyesDots(p); p(2, 3, 1, 1, K); p(3, 2, 2, 1, K); p(9, 3, 1, 1, K); p(7, 2, 2, 1, K); p(4, 9, 1, 1, K); p(5, 8, 2, 1, K); p(7, 9, 1, 1, K); p(10, 1, 1, 2, B); p(10, 3, 1, 1, B); },
  puzzled: p => { eyesDots(p); p(2, 2, 3, 1, K); p(7, 1, 3, 1, K); p(4, 8, 1, 1, K); p(5, 9, 1, 1, K); p(6, 8, 1, 1, K); p(7, 9, 1, 1, K); p(10, 0, 2, 1, P); p(11, 1, 1, 1, P); p(10, 2, 2, 1, P); p(10, 3, 1, 1, P); p(10, 5, 1, 1, P); },
  sleepy: p => { p(2, 5, 3, 1, K); p(7, 5, 3, 1, K); p(5, 8, 2, 2, K); p(8, 0, 3, 1, K); p(9, 1, 1, 1, K); p(8, 2, 3, 1, K); },
  hungry: p => { p(2, 3, 3, 3, W); p(7, 3, 3, 3, W); p(3, 4, 1, 1, K); p(8, 4, 1, 1, K); p(4, 7, 4, 3, K); p(5, 8, 2, 2, R); p(8, 8, 1, 1, B); p(8, 9, 1, 2, B); },
  loving: p => { p(2, 3, 2, 1, P); p(4, 3, 1, 1, P); p(2, 4, 3, 1, P); p(3, 5, 1, 1, P); p(7, 3, 2, 1, P); p(9, 3, 1, 1, P); p(7, 4, 3, 1, P); p(8, 5, 1, 1, P); p(3, 8, 6, 1, K); p(4, 9, 4, 1, R); },
  smug: p => { p(2, 5, 3, 1, K); p(7, 5, 3, 1, K); p(2, 4, 3, 1, Y); p(2, 2, 3, 1, K); p(7, 2, 3, 1, K); p(4, 8, 5, 1, K); p(9, 7, 1, 1, K); p(10, 6, 1, 1, K); },
  sheepish: p => { p(3, 4, 2, 2, K); p(7, 4, 2, 2, K); p(3, 4, 1, 1, W); p(7, 4, 1, 1, W); p(1, 6, 2, 1, P); p(9, 6, 2, 1, P); p(4, 8, 1, 1, K); p(5, 9, 2, 1, K); p(7, 8, 1, 1, K); p(10, 1, 1, 2, B); p(10, 3, 1, 1, B); },
  suspicious: p => { p(2, 5, 3, 1, K); p(7, 5, 3, 1, K); p(2, 4, 1, 1, W); p(3, 4, 2, 1, W); p(7, 4, 2, 1, W); p(3, 5, 1, 1, K); p(7, 5, 1, 1, K); p(2, 3, 3, 1, K); p(7, 3, 3, 1, K); p(3, 9, 6, 1, K); },
  breathless: p => { p(2, 5, 3, 1, K); p(7, 5, 3, 1, K); p(3, 8, 6, 3, K); p(4, 9, 4, 2, R); p(0, 1, 1, 2, B); p(11, 2, 1, 2, B); p(10, 7, 2, 1, W); p(0, 8, 2, 1, W); },
  mischievous: p => { p(2, 4, 3, 1, K); p(3, 5, 1, 1, K); p(7, 4, 3, 1, K); p(8, 5, 1, 1, K); p(2, 2, 1, 1, K); p(3, 3, 2, 1, K); p(9, 2, 1, 1, K); p(7, 3, 2, 1, K); p(2, 7, 8, 1, K); p(3, 8, 6, 1, W); p(3, 9, 6, 1, K); p(0, 0, 2, 2, R); p(10, 0, 2, 2, R); },
  holdbreath: p => { p(3, 4, 2, 2, K); p(7, 4, 2, 2, K); p(5, 8, 2, 2, K); p(0, 6, 3, 3, P); p(9, 6, 3, 3, P); },
};

/**
 * Paint the generic picture of a feeling into the atlas cell at (x0, y0) of `ctx` (a 2D canvas context): the bubble, the face, its features.
 * @returns {boolean} false for a name that is not a feeling
 */
export function paintFeeling(ctx, id, x0, y0) {
  const paint = PAINT[id];
  if (!paint) return false;
  ctx.save();
  ctx.translate(x0 + (ATLAS.cell - 96) / 2, y0 + (ATLAS.cell - 108) / 2); // the 48×54 picture at twice its size, in the middle of the cell
  ctx.scale(2, 2);
  paintCell(ctx, paint, id);
  ctx.restore();
  return true;
}
function paintCell(ctx, paint, id) {
  const cw = 48, x0 = 0, y0 = 0, r = 23, cx = x0 + cw / 2, cy = y0 + r + 1, u = 3;
  const disc = (rad, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill(); };
  // tail first (under the bubble), then the wooden ring and the cream
  ctx.fillStyle = '#4a3320'; ctx.beginPath(); ctx.moveTo(cx - 6, cy + r - 3); ctx.lineTo(cx + 6, cy + r - 3); ctx.lineTo(cx, cy + r + 6); ctx.fill();
  ctx.fillStyle = '#fff8e7'; ctx.beginPath(); ctx.moveTo(cx - 4, cy + r - 3); ctx.lineTo(cx + 4, cy + r - 3); ctx.lineTo(cx, cy + r + 3); ctx.fill();
  disc(r, '#4a3320'); disc(r - 2, '#fff8e7');
  // the face: a disc of 12×12 pixels
  const fx = cx - 6 * u, fy = cy - 6 * u;
  const skin = SKIN[id] || Y;
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const d = Math.hypot(x - 5.5, y - 5.5);
    if (d > 5.9) continue;
    ctx.fillStyle = d > 4.9 ? O : skin;
    ctx.fillRect(fx + x * u, fy + y * u, u, u);
  }
  paint((x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(fx + x * u, fy + y * u, w * u, h * u); });
}
