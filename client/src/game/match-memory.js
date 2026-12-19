/**
 * A match (a duel, a race) the page was reloaded in the middle of: nothing says it ended, the player is just back. The match is
 * marked here while it runs (sessionStorage: it survives a reload, not a new tab) and cleared when it ends in a proper way; the
 * first join of a page that finds a mark left, with no such match picked up again, says so once.
 */
const KEY = 'zoo_match_open';
const alive = {};          // kind → () => is a match of this kind on screen again
let checked = false;

const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch (_) { return {}; } };
const write = o => { try { if (Object.keys(o).length) sessionStorage.setItem(KEY, JSON.stringify(o)); else sessionStorage.removeItem(KEY); } catch (_) { /* private mode */ } };

export const MatchMemory = {
  mark(kind) { const o = read(); if (!o[kind]) { o[kind] = 1; write(o); } },
  clear(kind) { const o = read(); if (o[kind]) { delete o[kind]; write(o); } },
  /** A match of this kind that is on screen again says so (a rejoined duel). */
  alive(kind, fn) { alive[kind] = fn; },
  /** (the first join of a page) After `waitMs` the marks left over, no match back: [kind] each is told once, and cleared. */
  check(tell, waitMs = 5000) {
    if (checked) return;
    checked = true;
    const o = read();
    if (!Object.keys(o).length) return;
    setTimeout(() => {
      const left = read();
      for (const kind of Object.keys(left)) { if (!(alive[kind] && alive[kind]())) tell(kind); delete left[kind]; }
      write(left);
    }, waitMs);
  },
};
