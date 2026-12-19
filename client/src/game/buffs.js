/**
 * Buffs — the timed treats the server gives (profile `buffs`: a meal eaten hungry doubles XP, incense in
 * the Làng raises coins; numbers in game-data rewards.buffs). The server applies them to every reward;
 * this side only shows them: what is active, its multiplier and the time left on the server's clock.
 */
import gameData from '@shared/game-data';
import { Profile } from './profile-state.js';
import { worldNow } from './server-clock.js';

import '../i18n.js';
import { formatNum } from '../ui/big-number.js';
/** The treat a snack eaten hungry gives: its buff's multiplier (snacks.items.<id>.grants.buff → rewards.buffs), 1 for none. */
export function snackMult(itemId) {
  const s = gameData.snacks.items[itemId], b = s && s.grants && gameData.rewards.buffs[s.grants.buff];
  return b ? b.mult : 1;
}

/** Active buffs, the one ending last first: [{ kind, name, icon, affect, mult, left }] (left in seconds). */
export function activeBuffs() {
  const all = Profile.state && Profile.state.buffs;
  if (!all) return [];
  const now = worldNow();
  return Object.entries(all)
    .map(([kind, b]) => ({ kind, ...b, left: Math.ceil((b.until - now) / 1000) }))
    .filter(b => b.left > 0)
    .sort((a, b) => b.left - a.left);
}

/** The XP buff on now (a meal), or null. */
export function xpBuff() {
  return activeBuffs().find(b => b.affect === 'xp' && !b.mults) || null;
}

/** "×2" / "×1,5" */
export const multText = m => '×' + formatNum(Math.round(m * 10) / 10);

/** "4:05" */
export const clockText = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
