/**
 * The feel of a landing blow, as pure rules (game-data `duelFeel`, read by impact.js, act.js, fight.js, sounds.js):
 * which tier a blow is, how long it holds, how big its number is, what a graphics level keeps of a show, and which
 * sounds may play together. No drawing here: the tests read it.
 */

/** 'hit' an ordinary blow, 'skill' a Linh Thú's skill, 'big' a Thần Thú / a big combo. */
export const TIERS = ['hit', 'skill', 'big'];

/** @param {{ skill?: boolean, big?: boolean }} blow */
export const tierOf = ({ skill = false, big = false } = {}) => (big ? 'big' : skill ? 'skill' : 'hit');

/** How long the world holds still as the blow lands, ms at ×1. */
export const stopMs = (F, tier, rarity) => (tier === 'skill' && F.stopByRarity[rarity]) || F.stop[tier] || F.stop.skill;

/** The screen shake of a landing blow, m (the stage clamps it to duel.show.caps.shake). */
export const shakeBy = (F, tier) => F.shake[tier] ?? F.shake.skill;

/** The class of a damage number: its tier, and 'big' / 'huge' by the share of the victim's full health. */
export function numberClass(F, { tier = 'hit', dmg = 0, max = 1, counter = false } = {}) {
  const share = max > 0 ? dmg / max : 0, N = F.number;
  const size = share >= N.hugeShare ? 'huge' : share >= N.bigShare ? 'big' : tier;
  return { cls: `${counter ? 'counter' : tier === 'hit' ? '' : 'skill'} ${size === 'huge' || size === 'big' ? size : ''}`.trim(), scale: N.size[size] ?? 1, size };
}

/** What a graphics level ('low' | 'medium' | 'high') keeps: shapes (most in one show), fx (particle share), land (share of the landing's own). */
export const qualityOf = (F, level) => F.quality[level] || F.quality.high;

/**
 * The shape beats a show keeps at a level: all at 'high'; fewer below, the biggest and longest kept (a shape that
 * covers the screen or lasts counts for more), in their own order. Other beats are not touched.
 * @param {Array<{ what: string, at: number, p: object, i: number }>} beats
 */
export function keepShapes(beats, most) {
  const shapes = beats.filter(b => b.what === 'shape');
  if (shapes.length <= most) return beats;
  const weight = b => (b.p.ms || 0) * (Array.isArray(b.p.size) ? Math.max(...b.p.size) : b.p.size || 1) * (b.p.power ?? 1);
  const keep = new Set([...shapes].sort((a, b) => weight(b) - weight(a)).slice(0, Math.max(0, most)));
  return beats.filter(b => b.what !== 'shape' || keep.has(b));
}

/** A count of particles at this tier and level (never below 1 while the level draws anything). */
export const countOf = (F, n, tier, level) => {
  const k = (F.tierSize[tier] ?? 1) * qualityOf(F, level).land;
  return k > 0 ? Math.max(1, Math.round(n * k)) : 0;
};

/**
 * Whether a sound may start now: at most `most` voices in the last `windowMs`; a louder (higher priority) one may
 * always push in, a weaker one over the limit is dropped. `recent` = [{ at, pri }] of the sounds that started
 * (kept by the caller, this prunes it).
 */
export function voiceFree(V, recent, now, pri) {
  for (let i = recent.length - 1; i >= 0; i--) if (now - recent[i].at > V.windowMs) recent.splice(i, 1);
  if (recent.length < V.most) return true;
  return pri > Math.min(...recent.map(r => r.pri));
}

/** How much a sound matters when many start together: the blow itself 3, the rest 2, tails and whooshes 1. */
export const voicePri = name => (/_impact$|^duel_(hit|crit|big|counter|slap)$/.test(name) ? 3 : /^duel_tail_|^whoosh$|^duel_dash$/.test(name) ? 1 : 2);
