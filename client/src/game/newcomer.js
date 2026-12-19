/**
 * Người mới: the first minutes are quiet. A newcomer (ROOM_JOINED `newcomer`) gets no join line, no invitation
 * to a booth lobby, no night tip and, for the first QUIET_SEC, no red dots but the gift they are led to
 * (the Quà hôm nay dot stays once the first egg has hatched; before that the gift waits too). Leaf module
 * (no imports): ui/lobby-notice.js, game/tips.js and multiplayer.js ask it, game/newbie.js `update` ticks it.
 */
export const QUIET_SEC = 180;  // red dots wait this long
export const EARLY_SEC = 300;  // lobby invitations, the night tip and the join line wait this long

let at = null; // performance.now() of my arrival as a newcomer
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const body = () => (typeof document !== 'undefined' ? document.body : null);

export const Newcomer = {
  /** Called on every join: a newcomer starts the clock, anyone else clears it. */
  begin(on) { at = on ? now() : null; this.sync(false); },
  end() { at = null; this.sync(false); },
  /** Seconds since I arrived as a newcomer, or null when I am not one. */
  age() { return at == null ? null : (now() - at) / 1000; },
  /** In my first `sec` seconds (EARLY_SEC by default). */
  early(sec = EARLY_SEC) { const a = this.age(); return a != null && a < sec; },
  /** Body classes for the CSS: `newcomer-quiet` (dots hidden), `newcomer-gift-wait` (even the gift's). */
  sync(giftWaiting) {
    const b = body();
    if (!b) return;
    b.classList.toggle('newcomer-quiet', this.early(QUIET_SEC));
    b.classList.toggle('newcomer-gift-wait', this.early(QUIET_SEC) && !!giftWaiting);
  },
};
