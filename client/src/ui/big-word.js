/**
 * The big word in the middle of the screen ("CHẠY VỀ CỔNG!", "TÓM ĐƯỢC!", the replay film's word): one at a time.
 * Each owner (game-hud.js's status word, raid.js's stamp, the replay film) claims the slot when it shows a word;
 * the word on screen before it is hidden at once, so two never sit on top of each other. The comic words floating
 * in the world (sfx-text.js) read `bigWordRects()` and keep out of the band the big word takes. Leaf: no imports.
 */
const holders = new Map(); // key → { el, hide }

/** `key` shows `el` now: every other big word goes (its own `hide`). */
export function claimBigWord(key, el, hide) {
  for (const [k, h] of holders) {
    if (k === key) continue;
    holders.delete(k);
    try { h.hide(); } catch (_) { /* its owner is gone */ }
  }
  holders.set(key, { el, hide });
}
/** `key`'s word is gone (it hid it itself). */
export function releaseBigWord(key) { holders.delete(key); }

/** The screen boxes of the big words showing now ({ top, bottom, left, right } px). */
export function bigWordRects() {
  const out = [];
  for (const { el } of holders.values()) {
    if (!el || el.hidden || !el.isConnected) continue;
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.width > 0) out.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
  }
  return out;
}

/**
 * Where a floating word centred at (x, y) with half height `hh` goes so it stays out of the bands: the same y when
 * it is clear of them, else just above the band (or just under it when there is no room above). Pure.
 */
export function keepOut(y, hh, rects, gap = 6) {
  for (const r of rects) {
    if (y + hh < r.top - gap || y - hh > r.bottom + gap) continue;
    const up = r.top - gap - hh;
    return up > hh + 40 ? up : r.bottom + gap + hh;
  }
  return y;
}
