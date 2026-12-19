/**
 * Nana's bag, as the client shows it. The server owns it (profile/food-bag.js, saved with the account, sent in the profile as
 * `food`): a pick, a throw and the windmill change it at once here (optimistic) and the next profile from the server sets
 * the real numbers. Crops go in (actions.js), the throw (game/feed-toss.js) takes one at a time, the bag panel (ui/bag.js)
 * shows it. Nothing to choose: the throw takes what the animal likes.
 */
import { Profile } from '../profile-state.js';

const held = new Map(); // item → how many; the kind picked last is the last key
const listeners = new Set();

function changed() { for (const f of listeners) f(); }
/** Take the server's numbers (keeping the order of what is already shown). */
function resync() {
  const food = (Profile.state && Profile.state.food) || {};
  for (const id of [...held.keys()]) if (!food[id]) held.delete(id);
  for (const [id, n] of Object.entries(food)) held.set(id, n); // (a kind already here keeps its place)
  changed();
}
Profile.on(p => { if (p) resync(); });

/** Set how many of `id` she has, as the kind picked last. */
function put(id, n) {
  held.delete(id);
  if (n > 0) held.set(id, n);
}

export const Carry = {
  /** The kind picked last, or null with nothing in hand. */
  get item() { return [...held.keys()].pop() || null; },
  countOf(id) { return held.get(id) || 0; },
  /** [[item, count]] in the order picked. */
  entries() { return [...held]; },
  /** The server's numbers again (a throw it refused). */
  resync,
  /** `fn()` on every change; returns the stop function. */
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  /** The kind (picked last first) that `likes` accepts, else the one picked last, else null. */
  bestFor(likes) { return [...held.keys()].reverse().find(likes) || this.item; },
  /** `n` more of `id`. */
  add(id, n = 1) { put(id, this.countOf(id) + n); changed(); },
  /** One `id` out of the hand (a throw): false when she has none. */
  take(id) {
    if (!held.has(id)) return false;
    const n = held.get(id) - 1;
    if (n > 0) held.set(id, n); else held.delete(id);
    changed();
    return true;
  },
  /** All of `from` becomes `to` (the windmill: wheat → grain). */
  convert(from, to) { const n = this.countOf(from); held.delete(from); if (n) this.add(to, n); },
};
