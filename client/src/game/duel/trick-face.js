/** The few words on a trick card's own face (cards.js): as big as fit on the board under its picture. */
import { trickFace } from './pics.js';

const LINE = 1.08, MOST = 46, TRY = 40, LINES = 3;

/** The words in `n` lines, the widest as narrow as can be. */
function broken(words, n, width) {
  if (n === 1) return [words.join(' ')];
  let best = null, least = Infinity;
  for (let i = 1; i <= words.length - n + 1; i++) {
    const lines = [words.slice(0, i).join(' '), ...broken(words.slice(i), n - 1, width)], most = Math.max(...lines.map(width));
    if (most < least) { least = most; best = lines; }
  }
  return best;
}

/** `font(px)` the CSS font of that size; x, y, w, h the board. */
export function writeTrick(g, id, font, x, y, w, h, colour) {
  const words = trickFace(id).split(' ');
  let px = 0, lines = [];
  g.font = font(TRY);
  const width = l => g.measureText(l).width;
  for (let n = 1; n <= Math.min(LINES, words.length); n++) {
    const l = broken(words, n, width), fits = Math.min(MOST, h / (n * LINE), w / Math.max(...l.map(width)) * TRY);
    if (fits > px) { px = fits; lines = l; }
  }
  g.font = font(Math.floor(px));
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = colour;
  lines.forEach((l, i) => g.fillText(l, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * px * LINE));
}
