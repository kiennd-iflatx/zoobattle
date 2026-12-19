/**
 * Feeding play (game-data feedPlay.wish + rewards.feedAnimal.wish), the rules both sides agree on:
 *   wishOf(data, speciesId, ms)   "Thú đòi món": now and then a species asks for one of its favourite foods
 *                                 (the shop sells it; never the premium feed). A pure function of the wall clock
 *                                 and the species, so every player sees the same wish and the server checks it
 *                                 without any message: time is cut into windowMin windows, a species has
 *                                 `chance` of a wish in a window, shown for its first showMin minutes.
 * Server: server/src/profile.js feed; client: game/feed-wish-view.js. The one source: feed-play.js only re-exports it.
 */
import { heldFoods } from './homestead.ts';

export interface WishData {
  feedPlay?: { wish?: { windowMin: number; showMin: number; chance: number } };
  species: Record<string, { favorite?: string[] }>;
  items: Record<string, { food?: boolean; universalFavorite?: boolean }>;
  shop?: { items?: string[] };
}
export interface Wish { item: string; window: number; until: number }

/** 32-bit string hash (FNV-1a) → 0..1. */
export function unit(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

/** Foods a species may ask for: its favourites that the shop sells as food (not the premium feed) and Nana can hold (the garden's crops, plaza.stall), shop order. */
export function wishFoods(data: WishData, speciesId: string): string[] {
  const sp = data.species[speciesId];
  const likes = sp && Array.isArray(sp.favorite) ? sp.favorite : [];
  const sold = (data.shop && Array.isArray(data.shop.items)) ? data.shop.items : [];
  const grown = heldFoods();
  return sold.filter(id => likes.includes(id) && grown.includes(id) && data.items[id] && data.items[id].food && !data.items[id].universalFavorite);
}

/** The wish of `speciesId` at `ms`, or null. */
export function wishOf(data: WishData, speciesId: string, ms: number): Wish | null {
  const W = data.feedPlay && data.feedPlay.wish;
  if (!W || !(W.windowMin > 0)) return null;
  const len = W.windowMin * 60000;
  const window = Math.floor(ms / len);
  const start = window * len, until = start + Math.min(W.showMin, W.windowMin) * 60000;
  if (ms >= until) return null;
  if (unit(`${speciesId}|${window}`) >= W.chance) return null;
  const foods = wishFoods(data, speciesId);
  if (!foods.length) return null;
  const item = foods[Math.floor(unit(`${window}|${speciesId}|food`) * foods.length) % foods.length];
  return { item, window, until };
}
