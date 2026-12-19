/**
 * Hunger — how full the player is (online only). The server decides it: walking lowers it
 * (MSG.HUNGER while the whole number changes), a snack bought at a food stall fills it
 * (the profile update after op 'snack'). Hunger never slows anyone: from `hunger.warnAt` down the
 * player is hungry, and a snack eaten then also gives its treat (game-data snacks.items.<id>.grants,
 * e.g. a hot dog doubles XP for a while; game/buffs.js shows it). Offline nobody gets hungry.
 */
import gameData from '@shared/game-data';
import { Profile } from './profile-state.js';

const H = gameData.hunger;
const listeners = new Set();

export const Hunger = {
  max: H.max,
  warnAt: H.warnAt,
  /** 0..max, or null outside online rooms. */
  get fullness() { return Profile.state && typeof Profile.state.fullness === 'number' ? Profile.state.fullness : null; },
  /** The stomach is empty. */
  get hungry() { return !!(Profile.state && Profile.state.hungry); },
  /** Hungry enough that a snack now gives its treat (fullness at or under warnAt). */
  get peckish() { const f = Hunger.fullness; return f !== null && f <= H.warnAt; },

  /** @param {(fullness: number, hungry: boolean) => void} fn */
  on(fn) { listeners.add(fn); },

  /** Patch the profile with the server's walking update, without sending the whole profile around. */
  apply({ fullness, hungry }) {
    const s = Profile.state;
    if (!s || typeof fullness !== 'number') return;
    s.fullness = fullness;
    s.hungry = !!hungry;
    for (const fn of listeners) fn(fullness, s.hungry);
  },
};

Profile.on(p => { if (p) for (const fn of listeners) fn(Hunger.fullness, Hunger.hungry); });
