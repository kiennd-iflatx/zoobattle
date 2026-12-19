/**
 * What a reward holds besides coins and XP, as words and one icon, for the claim line, the panel and the toast of a claim. One reader of
 * every kind (shared/reward-kinds giftsOf): a new kind of gift in data shows without a line here. Names come from the laid game-data (any language).
 */
import gameData from '@shared/game-data';
import { giftsOf } from '@shared/reward-kinds';
import { t } from '../../i18n.js';

const nameOf = (k, id) => {
  const G = gameData;
  if (k === 'item') return (G.items[id] || {}).name || id;
  if (k === 'flair') return ((G.flair && G.flair.items[id]) || {}).name || id;
  if (k === 'trophy') return ((G.trophy && G.trophy.items[id]) || {}).name || id;
  if (k === 'beast') return ((G.spirits.species[id]) || {}).name || id;
  if (k === 'egg') return t('homequest.giftEgg', { rarity: (G.spirits.rarities[id] || {}).name || id });
  return '';
};
const ICONS = { egg: '🥚', trophy: '🏆', beast: '🐾', shard: '💎', token: '🎟️' };
/** The emoji of one gift (the pop over her head shows one). */
export const giftIcon = g => g.k === 'item' ? (gameData.items[g.id] || {}).icon || '🎁' : g.k === 'flair' ? ((gameData.flair.items[g.id] || {}).icon || '✨') : ICONS[g.k] || '🎁';
/** "Cap ×2 + Trophy" of a list of gifts ({ k, id, n }). */
export function giftText(gifts) {
  return (gifts || []).map(g => g.k === 'shard' ? t('homequest.giftShards', { n: g.n }) : g.k === 'token' ? t('homequest.giftTokens', { n: g.n }) : `${giftIcon(g)} ${nameOf(g.k, g.id)}${g.n > 1 ? ` ×${g.n}` : ''}`).join(' + ');
}
/** The gifts of a reward row of data (rewards.homequest.daily.x…). */
export const giftsOfRow = row => giftsOf(row || {});
