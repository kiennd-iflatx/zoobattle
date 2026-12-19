/**
 * The landing of a blow: every element leaves its own mark where a blow lands (fire embers and a heat ring, water
 * splash rings and drops, wood leaves, metal sparks, earth rocks and dust), whatever the skill's own show drew.
 * The marks are data (game-data duelFeel.land) played with the shared particle helpers (rings, puffs, sparks: one
 * draw call each for every effect on screen). High draws all, Medium fewer particles, Low none (the flash, the
 * number and the sound of the blow stay).
 */
import gameData from '@shared/game-data';
import { Settings } from '../settings.js';
import { countOf, shakeBy, stopMs } from './impact-rules.js';

const hex = s => parseInt(s.slice(1), 16);

/**
 * @param {object} show player.js Show
 * @param {string} el hoa | thuy | moc | kim | tho
 * @param {{ x: number, y: number, z: number }} at the spot (m)
 * @param {'hit'|'skill'|'big'} tier
 * @returns {number} the pieces drawn (the tests and the audit count them)
 */
export function landing(show, el, at, tier) {
  const F = gameData.duelFeel, plan = F.land[el], level = Settings.get('quality');
  if (!plan) return 0;
  const k = countOf(F, 1, tier, level);
  if (!k) return 0;
  let made = 0;
  for (const p of plan) {
    const kk = F.tierSize[tier] * F.quality[level].land;
    if (p.op === 'ring') {
      show.fx.ring(at.x, at.z, { color: hex(p.color), from: p.from * Math.max(0.7, kk), to: p.to * Math.max(0.7, kk), dur: p.dur, y: 0.2, width: p.width, delay: p.delay || 0 });
      made++;
    } else if (p.op === 'sparks') {
      const n = countOf(F, p.n, tier, level);
      show.fx.sparks(at.x, (p.y ?? 0.3), at.z, { count: n, color: hex(p.color), speed: p.speed, up: p.up, dur: p.dur, size: p.size, glow: p.glow || 0, min: 1 });
      made += n;
    } else if (p.op === 'puffs') {
      const n = countOf(F, p.n, tier, level);
      show.fx.puffs(at.x, at.z, { count: n, base: 0.1, spread: p.spread * Math.max(0.8, kk), color: hex(p.color), dur: p.dur, rise: p.rise ?? 0.6, drift: p.drift ?? 1 });
      made += n;
    }
  }
  return made;
}

/** The shake of a landing blow (a nudge for a hit, more for a skill, most for a Thần Thú). */
export const shake = (show, tier) => show.stage.kick(shakeBy(gameData.duelFeel, tier), 0.03);

/** The hold of a landing blow at this tier, ms (act.js stands still for it). */
export const holdOf = (tier, rarity) => stopMs(gameData.duelFeel, tier, rarity);
