/**
 * The player level has no top: game-data `levelCurve` gives the XP of the first levels (anchor points, linear between),
 * `levelTail` the cost of every level after the last anchor (a level costs base, base + step, … up to cap, then cap for ever),
 * `rewards.levelUp.<level>` the gift of the early levels and `rewards.levelForever` the gift of every level after the last
 * anchor (a small one each level, a bigger one every 10, the biggest every 50). One source for the server (profile) and the client
 * (level card, goals); numbers only in game-data. Pure.
 */

type Curve = Array<[number, number]>;
interface Tail { base: number; step: number; cap: number; bigEvery: number; biggestEvery: number }
interface Gift { coins?: number; items?: Array<[string, number]> }
interface Data { levelCurve: Curve; levelTail: Tail; rewards: { levelUp: Record<string, Gift>; levelForever: { every: Gift; every10: Gift; every50: Gift } } }

/** The last level with its own anchor in levelCurve (the tail starts after it). */
export const anchorLevel = (data: Data): number => data.levelCurve[data.levelCurve.length - 1][0];

/** XP needed to reach `level` (level 1 = 0). */
export function xpForLevel(level: number, data: Data): number {
  const curve = data.levelCurve;
  if (level <= 1) return 0;
  const [last, lastXp] = curve[curve.length - 1];
  if (level > last) {
    const { base, step, cap } = data.levelTail;
    const n = level - last;                                 // levels paid after the last anchor
    const m = Math.floor((cap - base) / step) + 1;          // levels that still grow before the cap
    const grown = Math.min(n, m);
    return lastXp + grown * base + step * grown * (grown - 1) / 2 + Math.max(0, n - m) * cap;
  }
  for (let i = 1; i < curve.length; i++) {
    const [l1, x1] = curve[i], [l0, x0] = curve[i - 1];
    if (level <= l1) return Math.round(x0 + (x1 - x0) * (level - l0) / (l1 - l0));
  }
  return lastXp;
}

/** The level `xp` reaches (no top). */
export function levelForXp(xp: number, data: Data): number {
  const last = anchorLevel(data);
  let level = 1;
  // inside the anchors: walk (≤ 100 steps); past them: jump with the cap's constant step, then walk the last few
  while (level < last && xp >= xpForLevel(level + 1, data)) level++;
  if (level < last) return level;
  const { cap } = data.levelTail;
  const beyond = xp - xpForLevel(last, data);
  if (beyond > 0) level = last + Math.max(0, Math.floor(beyond / cap) - 1); // never over-shoots: every level costs ≤ cap
  while (xp >= xpForLevel(level + 1, data)) level++;
  return level;
}

/** The gift (coins, items) a level pays, or null (a level in the early range with no gift). */
export function levelGiftOf(level: number, data: Data): Gift | null {
  const own = data.rewards.levelUp[String(level)];
  if (own) return own;
  if (level <= anchorLevel(data)) return null;
  const F = data.rewards.levelForever;
  const { bigEvery, biggestEvery } = data.levelTail;
  return level % biggestEvery === 0 ? F.every50 : level % bigEvery === 0 ? F.every10 : F.every;
}

/** How many of the `marks` (ascending) a value has reached: the show-off tier of a Bậc (raid.pen.badgeAt) or a level (levelTail.badgeAt). */
export function tierOf(value: number, marks: number[]): number {
  let n = 0;
  for (const m of marks || []) { if (value >= m) n++; else break; }
  return n;
}

/** The next level above `level` that pays a bigger gift (a multiple of 10 past the last anchor, else the next listed level). */
export function nextGiftLevel(level: number, data: Data): number {
  const last = anchorLevel(data);
  const listed = Object.keys(data.rewards.levelUp).map(Number).filter(l => l > level);
  if (listed.length) return Math.min(...listed);
  const every = data.levelTail.bigEvery;
  return (Math.floor(Math.max(level, last) / every) + 1) * every;
}
