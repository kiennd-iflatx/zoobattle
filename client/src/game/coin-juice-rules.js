/**
 * Coin juice rules (pure, unit tested): how big a burst of coins is for an amount, how the amount is
 * shared out among the coins that fly into the HUD counter, and how the counter rolls toward its value.
 * The look and the timing live in game/coin-juice.js (3D + 2D) and ui/coin-counter.js (the counter).
 *
 * `min` = at least this many coins (a toy or a pair in the world: a small reward must still read there).
 * Size is on a log scale of the amount in thousands (k = coins / 1000, the old coin before the ×1000
 * re-denomination: an apple fed = 11K → k 11):
 *   s   k < 5        3 coins (2 on low quality)
 *   m   5 ≤ k < 30   6 (4)     the tick climbs a step per coin
 *   l   30 ≤ k < 200 12 (6)    + a gold ground ring where they spring out
 *   xl  k ≥ 200      24 (10)   + stars round the counter, the counter bumps big
 * and a "Mưa Vàng" (gold rain from the top of the screen) for k ≥ JACKPOT_K or when the caller asks.
 */

export const UNIT = 1000;
export const JACKPOT_K = 500;          // 500K and up: a level-100 gift, a story chapter, a top league prize
export const MAX_TICK = 11;            // the tick climbs at most 12 notes (sound.js coin_tick)
export const LAUNCH_SEC = 0.6;         // spring out, fall, bounce
export const STAGGER_SEC = 0.03;       // each coin leaves for the counter this much after the one before
export const FLY_SEC = [0.35, 0.5];    // one coin's flight to the counter
export const RAIN = { high: 40, low: 12, sec: 1.35 };

const TIERS = [
  { id: 's', from: 0, coins: 3, low: 2 },
  { id: 'm', from: 5, coins: 6, low: 4 },
  { id: 'l', from: 30, coins: 12, low: 6, ring: true },
  { id: 'xl', from: 200, coins: 24, low: 10, ring: true, stars: true },
];

/**
 * The burst for `amount` coins. low = weak device / low quality (fewer coins). jackpot forces the rain.
 * @returns {{ tier: string, count: number, ring: boolean, stars: boolean, jackpot: boolean, k: number }}
 */
export function burstOf(amount, { low = false, jackpot = false, min = 0 } = {}) {
  const a = Math.max(0, Math.floor(Number(amount) || 0));
  const k = a / UNIT;
  let t = TIERS[0];
  for (const x of TIERS) if (k >= x.from) t = x;
  return {
    tier: t.id,
    count: a > 0 ? Math.min(Math.max(low ? t.low : t.coins, min), a) : 0,
    ring: !!t.ring,
    stars: !!t.stars,
    jackpot: a > 0 && (!!jackpot || k >= JACKPOT_K),
    k,
  };
}

/** `amount` split into `n` whole shares that add up to it exactly (the first ones a little bigger). */
export function sharesOf(amount, n) {
  const a = Math.max(0, Math.floor(Number(amount) || 0));
  const m = Math.max(1, Math.floor(n) || 1);
  const base = Math.floor(a / m), extra = a - base * m;
  return Array.from({ length: m }, (_, i) => base + (i < extra ? 1 : 0));
}

/** When coin i (of n) leaves for the counter and how long it flies (s), after the launch. */
export function flightOf(i, n, rnd = 0.5) {
  // a big burst leaves faster one after the other, so the last coin is in within the budget
  const delay = LAUNCH_SEC * 0.75 + i * Math.min(STAGGER_SEC, 0.45 / Math.max(1, n));
  const dur = FLY_SEC[0] + (FLY_SEC[1] - FLY_SEC[0]) * Math.max(0, Math.min(1, rnd));
  return { delay, dur };
}

/** The note of the i-th coin that lands in one burst (0 = the lowest). */
export const tickOf = (i) => Math.min(MAX_TICK, Math.max(0, i | 0));

/**
 * One frame of the counter rolling toward `target` from `shown`: up quickly (about `sec` to get there, the
 * last 0.2 % snaps), down at once (spending is not a show).
 */
export function rollToward(shown, target, dt, sec = 0.35) {
  if (!(target > shown)) return target;
  const gap = target - shown;
  if (gap <= Math.max(1, target * 0.002)) return target; // the last bit snaps (no endless crawl)
  const step = Math.max(gap * Math.min(1, dt / Math.max(0.05, sec)) * 4, gap * 0.08, 1);
  const next = Math.min(target, shown + step);
  return target - next <= Math.max(1, target * 0.002) ? target : next;
}
