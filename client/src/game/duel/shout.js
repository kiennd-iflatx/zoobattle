/** A shouted name's times, ms (big, hopping up to where it stays, gone at the earliest), and its size: pure, so a test can measure every name. */
export const SHOUT = { big: 350, hop: 220, stay: 1700 };
/** How much of the screen's width a big word may take (it stands a little askew, with a thick edge). */
export const FIT = 0.88;
/** A name's letters in one line, and the edge round them, in heights of its type. */
const EDGE = 0.27 + 0.4;

/** Broken at the space that leaves the shorter longest line. */
export function twoLines(text) {
  let best = [text], least = text.length;
  for (let i = text.indexOf(' '); i > 0; i = text.indexOf(' ', i + 1)) {
    const longest = Math.max(i, text.length - i - 1);
    if (longest <= least) { least = longest; best = [text.slice(0, i), text.slice(i + 1)]; }
  }
  return best;
}
/**
 * A name on a screen `w` px wide: in one line at `type` px if it goes in, else in two and as much smaller as it takes.
 * @param {(line: string) => number} wide a line's width at 1 px
 */
export function fitShout(text, wide, w, type) {
  const need = lines => Math.max(...lines.map(wide)) + EDGE, most = w * FIT, lines = need([text]) * type <= most ? [text] : twoLines(text);
  return { lines, px: Math.floor(Math.min(type, most / need(lines))) };
}
