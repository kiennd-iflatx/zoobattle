/**
 * A moment of my own that nothing may cover (the newcomer's egg and hatch, game/newbie.js), like a booth round's
 * focus mode but without taking any control: while a hold is on, news and cards wait in the notices' held queue
 * (ui/notifications.js busy), tips do not start and a showing one steps aside (game/tips.js blocked), earned
 * boxes wait (ui/box-button.js). Releasing the last hold shows what waited (flushHeldNotices). Leaf module.
 */
const holds = new Set();
const ends = new Set(), starts = new Set();

export const MomentHold = {
  /** @param {string} key who holds @param {boolean} on */
  set(key, on) {
    if (on) { const first = !holds.size; holds.add(key); if (first) for (const f of starts) f(); return; }
    if (holds.delete(key) && !holds.size) for (const f of ends) f();
  },
  /** A hold is on. */
  on: () => holds.size > 0,
  /** `fn()` when the last hold is released. */
  onEnd(fn) { ends.add(fn); return () => ends.delete(fn); },
  /** `fn()` when a hold starts with none on before (a card already showing can step aside). */
  onStart(fn) { starts.add(fn); return () => starts.delete(fn); },
  /** Leaving the game: nothing stays held. */
  clear() { if (holds.size) { holds.clear(); for (const f of ends) f(); } },
};
