/**
 * Gom Xèng, the numbers of the show (pure, unit tested): how many coins fly for an amount on each graphics level, when each
 * one leaves and lands, how its path bends, the note it clinks on and the buzz. The look is ./gom-xu.js.
 * Sizes follow game/coin-juice-rules.js burstOf: 0 small (s), 1 middle (m), 2 big (l, xl).
 */
import { burstOf } from '../coin-juice-rules.js';

export const MAX_COINS = 24;           // never more flying at once, whatever the haul
export const LAUNCH_SEC = 0.42;        // a coin leaves the chest and climbs to the top of its arc
const COUNT = { high: [5, 9, 15, 22], medium: [4, 7, 11, 16], low: [3, 4, 5, 6] }; // by tier s, m, l, xl
const TIER_AT = { s: 0, m: 1, l: 2, xl: 3 };

/**
 * The show for `amount` on a graphics level ('high' | 'medium' | 'low'), `calm` = reduced motion (one coin, no arc).
 * @returns {{ size: number, count: number, stagger: number, flySec: number, sparkle: boolean, tier: string }}
 */
export function showOf(amount, quality = 'high', calm = false) {
  const b = burstOf(amount, { low: quality === 'low' });
  const at = TIER_AT[b.tier] || 0, row = COUNT[quality] || COUNT.high;
  const count = calm ? Math.min(1, b.count) : Math.min(MAX_COINS, Math.min(b.count || 0, row[at]) || row[at]);
  return {
    tier: b.tier,
    size: at >= 2 ? 2 : at,
    count: b.count > 0 ? Math.max(1, count) : 0,
    stagger: Math.min(0.09, Math.max(0.035, 0.85 / Math.max(1, count))),
    flySec: 0.42,
    sparkle: !calm && quality !== 'low' && at >= 2,
  };
}

/** When coin i of n lands (s after the show starts): its launch, then its turn in the stream. */
export const landAt = (i, stagger, flySec) => LAUNCH_SEC + i * stagger + flySec;

/** The note (0..1) of coin i of n: rising across the burst, the last one at the top. */
export const noteOf = (i, n) => (n <= 1 ? 1 : Math.max(0, Math.min(1, i / (n - 1))));

/** The buzz pattern (ms) for navigator.vibrate by size, or null for none (calm). */
export function buzzOf(size, calm = false) {
  if (calm) return null;
  return size >= 2 ? [18, 24, 14, 24, 14, 24, 40] : size === 1 ? [16, 30, 14, 30, 30] : [14, 30, 24];
}

/** The path of a coin at time u (s since its launch): rises along its arc, waits at the top, then flies to the counter along a bent curve. dx, dy = how far it climbs from the chest; the first `LAUNCH_SEC` is the arc. */
export function coinPos(from, to, arc, u, leave, flySec) {
  const lu = Math.min(1, Math.max(0, u / LAUNCH_SEC)), up = 1 - (1 - lu) * (1 - lu);
  const ax = from.x + arc.dx * (1 - (1 - lu) * (1 - lu)), ay = from.y - arc.h * up;
  if (u <= leave) return { x: ax, y: ay + Math.sin(Math.max(0, u - LAUNCH_SEC) * 14) * 2, spin: u * 16, done: false, flying: false };
  const f = Math.min(1, (u - leave) / flySec), e = f * f * (3 - 2 * f) * 0.4 + f * f * 0.6; // slow off the hand, fast at the counter
  const cx = (ax + to.x) / 2 - arc.bend * 60, cy = Math.min(ay, to.y) - 40; // the curve bows up and to the side
  const x = (1 - e) * (1 - e) * ax + 2 * (1 - e) * e * cx + e * e * to.x, y = (1 - e) * (1 - e) * ay + 2 * (1 - e) * e * cy + e * e * to.y;
  return { x, y, spin: u * 16, done: f >= 1, flying: true };
}
