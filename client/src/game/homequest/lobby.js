/**
 * A lobby wait (Đua Mây, Đua Thú) as the quest line's top row while I wait. A leaf: a game registers its wait with `set(spec)`,
 * the line (./line.js) draws it and ./state.js `now()` puts it first. `peeking` = the player tapped the end chip to see the row the
 * lobby displaced (and taps it again to come back); it ends with the lobby.
 *   spec = { id, icon, read() → { text, frac, chip, start }, start(), leave(), leaveAsk, leaveAria, details: HTMLElement }
 */
let cur = null, peeking = false, org = false; // (org: the organizer flag I last drew)
const listeners = new Set();
const tell = () => { for (const f of listeners) f(); };

export const Lobby = {
  get spec() { return cur; },
  get peeking() { return peeking && !!cur; },
  on(fn) { listeners.add(fn); },
  /** Register or refresh my wait; the line redraws only when it is a new one or the organizer changed. */
  set(spec) {
    const fresh = !cur || cur.id !== spec.id || org !== !!spec.organizer;
    org = !!spec.organizer;
    if (!cur || cur.id !== spec.id) peeking = false;
    cur = spec;
    if (fresh) tell();
  },
  clear(id) { if (!cur || (id && cur.id !== id)) return; cur = null; peeking = false; tell(); },
  togglePeek() { if (cur) { peeking = !peeking; tell(); } },
  /** The row for the line (what: 'lobby'), or null. */
  row() {
    if (!cur) return null;
    const r = cur.read();
    return { what: 'lobby', id: cur.id, icon: cur.icon, text: r.text, frac: r.frac, chip: r.chip, canStart: !!r.start, two: false, n: 0, need: 0, done: false, claimed: false };
  },
};

/** The clock inside a row's text ("… · 1:28"), for the chip; '' when it has none. */
export const clockOf = text => { const m = /\d+:\d\d/.exec(text || ''); return m ? m[0] : ''; };

/**
 * What the line shows and what its end chip shows, from the lobby row and the row it would displace (pure).
 * lobby null → { main: other, chip: null }; waiting → { main: lobby, chip: other }; peeking at the other → { main: other, chip: lobby }.
 */
export function lobbyLine(lobby, other, peeking) {
  if (!lobby) return { main: other, chip: null };
  if (peeking && other) return { main: other, chip: lobby };
  return { main: lobby, chip: other || null };
}
