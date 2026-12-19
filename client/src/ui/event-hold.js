/**
 * Quiet while I am in an event: news caused by OTHER players (a lobby opened, a friend request, an invite, a
 * raid on my pen) must not pop over the screen while I fight the boss, ride a chaos event, watch a show or wait in
 * a booth lobby. It waits in the 🔔 list and shows after (ui/notifications.js asks `EventHold.on()` for a notice
 * marked `others: true`; the event's own messages, rewards, results and my own actions are never marked).
 *
 * A source is a function a feature registers once (`EventHold.source('boss', () => …)`): true while I am in its
 * event. Pull style, so the sources need no start/end calls scattered through their code; `whenFree(fn)` runs `fn`
 * once nothing is on (a light 1 s check only while someone waits). Leaf module.
 */
const sources = new Map();
const waiting = new Set();
let timer = 0;

function check() {
  if (EventHold.on()) return;
  clearInterval(timer); timer = 0;
  for (const fn of [...waiting]) { waiting.delete(fn); fn(); }
}

export const EventHold = {
  /** @param {string} key  @param {() => boolean} fn  true while I am in the event */
  source(key, fn) { sources.set(key, fn); },
  /** Some event of mine is on. */
  on() { for (const fn of sources.values()) { try { if (fn()) return true; } catch { /* a broken source never holds the news */ } } return false; },
  /** `fn()` once no event is on (now, when none is); returns a cancel. */
  whenFree(fn) {
    if (!this.on()) { fn(); return () => {}; }
    waiting.add(fn);
    if (!timer) timer = setInterval(check, 1000);
    return () => { waiting.delete(fn); };
  },
  /** Test helper: forget every source and waiter. */
  _reset() { sources.clear(); waiting.clear(); clearInterval(timer); timer = 0; },
};
