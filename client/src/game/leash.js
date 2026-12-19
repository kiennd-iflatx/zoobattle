/**
 * Leash — closes a popup opened from a place in the world (animal card, shop, game booth card)
 * once the player walks away from that place.
 *
 * The limit is the larger of `radius` and the distance at opening, plus `slack`: a card opened
 * from close by closes on leaving the area, one opened from afar (a tap on a far animal) stays
 * while the player stands still or comes closer and closes once they walk further off.
 * One leash per popup: tying it again replaces the previous one.
 */
import { app } from './player.js';

const CHECK_MS = 250;
const leashes = new Map(); // key -> { anchor, limit, onAway }
let timer = 0;

function playerXZ() {
  const p = app.player;
  return p ? p.g.position : null;
}

function check() {
  const me = playerXZ();
  if (!me) return;
  for (const [key, l] of leashes) {
    const a = l.anchor();
    if (!a) { leashes.delete(key); continue; }
    if (Math.hypot(a.x - me.x, a.z - me.z) > l.limit) {
      leashes.delete(key);
      l.onAway();
    }
  }
  if (!leashes.size) { clearInterval(timer); timer = 0; }
}

/**
 * @param {string} key one per popup
 * @param {() => ({x:number,z:number}|null)} anchor where the popup belongs (read live, so it may move)
 * @param {{ radius: number, slack?: number, onAway: () => void, fixed?: boolean }} opts
 */
export function tie(key, anchorFn, { radius, slack = 3, onAway, fixed = false }) {
  const me = playerXZ(), first = anchorFn();
  if (!me || !first) { leashes.delete(key); return; }
  // fixed: the place where the popup opened, not a thing that wanders off by itself (an animal in a big pen)
  const pin = fixed ? { x: first.x, z: first.z } : null;
  const anchor = pin ? () => pin : anchorFn;
  const a = first;
  const start = Math.hypot(a.x - me.x, a.z - me.z);
  leashes.set(key, { anchor, limit: Math.max(radius, start) + slack, onAway });
  if (!timer) timer = setInterval(check, CHECK_MS);
}
