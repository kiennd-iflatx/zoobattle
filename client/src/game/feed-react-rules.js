import { t } from '../i18n.js';
/**
 * Cho ăn: the funny little reaction after about one feed in four (pure; client test feed-react-rules.test.js).
 * Cosmetic only: it never changes the pay and never blocks a tap. Chance: game-data feedPlay.react.chance.
 *   leap     the animal jumps and snaps the food out of the air
 *   bonk     the food lands on a neighbour's head: it slaps me (existing slap gag, nothing moves)
 *   squabble two animals squabble over the food (needs a neighbour)
 */
export const REACTIONS = ['leap', 'bonk', 'squabble'];

/**
 * @param {() => number} rand  0..1
 * @param {number} chance      share of feeds that get a reaction
 * @param {boolean} neighbour  another animal stands near the fed one
 * @returns {'leap'|'bonk'|'squabble'|null}
 */
export function pickReaction(rand, chance, neighbour) {
  if (!(chance > 0) || rand() >= chance) return null;
  if (!neighbour) return 'leap';
  return REACTIONS[Math.min(REACTIONS.length - 1, Math.floor(rand() * REACTIONS.length))];
}

export const WORDS = {
  leap: [t('play.ngoam'), t('play.ham'), t('play.dop')],
  bonk: [t('play.cop'), t('play.ui'), t('play.bop')],
  squabble: [t('play.gru'), t('play.cuaTao'), t('play.gao')],
};
export const wordOf = (kind, i) => { const l = WORDS[kind] || ['!']; return l[Math.abs(i | 0) % l.length]; };

/** Hop height (m) at k in 0..1 of a leap of `n` hops. */
export const hopAt = (k, n = 1, h = 0.55) => (k <= 0 || k >= 1 ? 0 : Math.abs(Math.sin(k * n * Math.PI)) * h);
