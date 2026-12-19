/**
 * The kinds a reward can hold, one list for both sides (docs/claude/qua-tang.md). A reward is a plain object in game-data:
 * { coins, xp, items: [[id, n]], flair: [id], friendship: [[species, n]], streakTokens, spiritShards, trophy, egg, beast }.
 * Old spellings stay: outfit (one item id) = items, plate (one flair id) = flair. Anything else a row carries (box, dailyCap…)
 * is not a kind: `unknownKinds` says which keys a given table may not use. Pure.
 */

/** What the player's profile pays itself (PlayerProfile._applyReward). */
const PROFILE_KINDS = ['coins', 'xp', 'items', 'flair', 'friendship', 'streakTokens', 'spiritShards'];
/** What needs the world (a plug-in's hook): a trophy of the yard, an egg in the pen's nest, a Linh Thú. */
const WORLD_KINDS = ['trophy', 'egg', 'beast'];
/** Spellings of the old rows. */
const ALIASES = ['outfit', 'plate'];
const ALL_KINDS = [...PROFILE_KINDS, ...WORLD_KINDS, ...ALIASES];

type Amount = Record<string, any>;
const list = (v: any): any[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** Keys of `a` that are not a reward kind nor in `extra` (what the table keeps beside the reward). */
export function unknownKinds(a: Amount, extra: string[] = []): string[] {
  return Object.keys(a || {}).filter(k => k[0] !== '_' && !ALL_KINDS.includes(k) && !extra.includes(k));
}

/** The profile's part, in the shape of _applyReward, and the world's part: { trophy: [id], egg: [rarity], beast: [id] }. */
export function split(a: Amount): { profile: Amount; world: { trophy: string[]; egg: string[]; beast: string[] } } {
  a = a || {};
  const profile: Amount = {};
  for (const k of PROFILE_KINDS) if (a[k] !== undefined && a[k] !== 0 && !(Array.isArray(a[k]) && !a[k].length)) profile[k] = a[k];
  if (a.outfit) profile.items = [...(profile.items || []), ...list(a.outfit).map(id => [id, 1])];
  if (a.plate || a.flair) profile.flair = [...list(a.flair), ...list(a.plate)];
  return { profile, world: { trophy: list(a.trophy), egg: list(a.egg), beast: list(a.beast) } };
}

/** Rewards as one: numbers add, lists join. */
export function merge(...parts: Amount[]): Amount {
  const out: Amount = {};
  for (const a of parts) {
    const { profile, world } = split(a);
    for (const [k, v] of Object.entries({ ...profile, ...world })) {
      if (typeof v === 'number') out[k] = (out[k] || 0) + v;
      else if (Array.isArray(v) && v.length) out[k] = [...(out[k] || []), ...v];
    }
  }
  return out;
}

/** The reward without its coins and XP: what a row of data adds to the numbers the server already fixed. */
export function rest(a: Amount): Amount {
  const { coins, xp, ...more } = merge(a);
  return more;
}

export interface Gift { k: 'item' | 'flair' | 'egg' | 'trophy' | 'beast' | 'shard' | 'token'; id: string; n: number }
/** What a reward holds besides coins and XP, for a line or a toast: icon and name come from the id (client/src/game/homequest/gifts.js). */
export function giftsOf(a: Amount): Gift[] {
  const { profile, world } = split(a), out: Gift[] = [];
  for (const [id, n] of profile.items || []) out.push({ k: 'item', id, n: n || 1 });
  for (const id of profile.flair || []) out.push({ k: 'flair', id, n: 1 });
  for (const id of world.egg) out.push({ k: 'egg', id, n: 1 });
  for (const id of world.trophy) out.push({ k: 'trophy', id, n: 1 });
  for (const id of world.beast) out.push({ k: 'beast', id, n: 1 });
  if (profile.spiritShards) out.push({ k: 'shard', id: '', n: profile.spiritShards });
  if (profile.streakTokens) out.push({ k: 'token', id: '', n: profile.streakTokens });
  return out;
}
