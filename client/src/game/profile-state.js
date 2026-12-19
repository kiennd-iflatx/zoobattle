/**
 * Profile state — The latest profile the server sent. Null outside online rooms, which is
 * also how game features know whether they apply.
 */
import gameData from '@shared/game-data';
import { storeOf } from './bag-rules.js';
import { ownWhy as ladderOwnWhy } from '@shared/species-ladder';

import { t } from '../i18n.js';
const listeners = new Set();
let state = null;
let owned = {}; // the animals I keep: { species: { world, pen: [stars] } } (MSG.LADDER_INFO, asked when a Hồ sơ loài opens)

export const Profile = {
  get state() { return state; },
  get online() { return state !== null; },
  /** Playing without an account: nothing is saved between sessions, so no album. */
  get guest() { return !!(state && state.guest); },

  /** @param {(state: Object|null, previous: Object|null) => void} fn */
  on(fn) { listeners.add(fn); },
  off(fn) { listeners.delete(fn); },

  set(next) {
    const previous = state;
    state = next;
    for (const fn of listeners) fn(state, previous);
  },

  /** The animals I keep (worlds and the Chuồng Quý), as the server last told. */
  get owned() { return owned; },
  setOwned(next) { owned = next || {}; for (const fn of listeners) fn(state, state); },

  /** The player as the species-ladder rules see them (the same shape the server builds in profile.ladderView). */
  ladderView() {
    const s = state || {};
    return {
      met: Object.keys(s.speciesDiscovery || {}), ownable: (s.ladder && s.ladder.ownable) || [],
      bestfriend: Object.entries(s.speciesDiscovery || {}).filter(([, d]) => d.bestFriend).map(([id]) => id),
      friendship: s.friendship || {}, cards: s.cards || {}, owned,
    };
  },

  /** Why the species cannot be owned yet (null = it can): { text, need, have } (shared/species-ladder, the server's rule). */
  ownWhy(species) { return ladderOwnWhy(this.ladderView(), species, gameData); },

  friendshipOf(species) {
    return (state && state.friendship[species]) || 0;
  },

  /** The species' rarity tier { name, petAt, level } (game-data friendship.rarity), or null. */
  companionRule(species) {
    const sp = gameData.species[species];
    return sp ? gameData.friendship.rarity[sp.rarity] || null : null;
  },

  /** What still stands between the player and walking with a species: { points, level } still missing (0 = done). */
  companionMissing(species) {
    const rule = this.companionRule(species);
    if (!rule) return { points: Infinity, level: Infinity };
    return {
      points: Math.max(0, rule.petAt - this.friendshipOf(species)),
      level: Math.max(0, rule.level - ((state && state.level) || 1)),
    };
  },

  /** The two conditions of the species' tier as short lines: [{ done, text }]. */
  companionGoals(species) {
    const rule = this.companionRule(species);
    if (!rule) return [];
    const value = this.friendshipOf(species), level = (state && state.level) || 1;
    return [
      { done: value >= rule.petAt, text: t('play.thanThiet', { p0: Math.min(value, rule.petAt), petAt: rule.petAt }) },
      { done: level >= rule.level, text: t('play.cap2', { p0: Math.min(level, rule.level), level: rule.level }) },
    ];
  },

  /** Same check as the server's PlayerProfile.companionLock (the server decides). */
  canWalkWith(species) {
    const m = this.companionMissing(species);
    return m.points === 0 && m.level === 0;
  },

  /**
   * Whether one more `itemId` fits: the server's own test (profile.js _fits; gift slots past the bag are no room).
   * Clothes (wardrobe) and finds (finds store) have no slots and always fit.
   */
  bagTakes(itemId) {
    const def = state && gameData.items[itemId];
    if (!def || storeOf(def) !== 'bag') return true; // not known yet: let the server answer
    return state.inventory.some((e, i) => (e ? e.item === itemId && e.qty < def.stack : i < state.slotCount));
  },

  /** First food in the bag, preferring what the species likes. @returns slot index or -1 */
  bestFoodSlot(species) {
    if (!state) return -1;
    const favorites = gameData.species[species] ? gameData.species[species].favorite : [];
    const isFood = e => e && gameData.items[e.item].food;
    const favorite = state.inventory.findIndex(e => isFood(e) && (favorites.includes(e.item) || gameData.items[e.item].universalFavorite));
    return favorite >= 0 ? favorite : state.inventory.findIndex(isFood);
  },
};

/** The food the player picked in the bag; feeding uses it first. */
export const Selection = {
  slot: -1,
  foodItem() {
    const entry = state && state.inventory[this.slot];
    return entry && gameData.items[entry.item].food ? entry.item : null;
  },
};
