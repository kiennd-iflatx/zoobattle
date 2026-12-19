/**
 * Quick food — what the out-of-food card (ui/food-card.js) offers to buy on the spot for one animal, what it
 * costs there, what feeding it pays and whether the card must ask first. Pure: game data only, no DOM
 * (client test quick-food.test.js).
 *
 * The offer is the cheapest of the species' favourites (`species.<id>.favorite`) that the Cửa hàng Zoo
 * sells as animal food (`items.<id>.food`, listed in `shop.items`); a species with none gets the cheapest
 * food sold. Never the premium feed (`universalFavorite`: every species likes it, but at its quick price a
 * feed would lose coins). Bought on the spot it costs round(price × shop.quickMult), the server's own rule
 * (profile.js buy); feeding it pays shared/feed-reward, the rule the server pays by.
 */
import gameData from '@shared/game-data';
import { feedReward } from '@shared/feed-reward';
import { gameDay } from '../text-ambient.js';
import { formatFull } from '../ui/big-number.js';

import { t } from '../i18n.js';
const { items: ITEMS, shop: SHOP, species: SPECIES } = gameData;

/** Animal foods the shop sells that may be offered on the spot, in shop order (not the premium feed). */
const SHOP_FOODS = SHOP.items.filter(id => ITEMS[id] && ITEMS[id].food && !ITEMS[id].universalFavorite);
/** The cheapest of `ids` (the first one on a tie), or null. */
const cheapest = ids => ids.reduce((best, id) => (!best || ITEMS[id].price < ITEMS[best].price ? id : best), null);

/** Price of one `itemId` bought on the spot. */
export function quickPrice(itemId) {
  const def = ITEMS[itemId];
  return def ? Math.round(def.price * SHOP.quickMult) : 0;
}

/**
 * The food to offer for a species: { item, price, quick, favorite } (price = at the shop, quick = on
 * the spot), or null when the shop sells no food at all.
 */
export function quickFoodFor(speciesId) {
  const sp = SPECIES[speciesId];
  const likes = sp && Array.isArray(sp.favorite) ? sp.favorite : [];
  const item = cheapest(likes.filter(id => SHOP_FOODS.includes(id))) || cheapest(SHOP_FOODS);
  if (!item) return null;
  const favorite = likes.includes(item);
  return { item, price: ITEMS[item].price, quick: quickPrice(item), favorite };
}

/**
 * What the card shows for one animal, or null when the shop sells no food:
 *   { item, price, quick, favorite,
 *     pay:     { coins, xp } the feed pays (shared/feed-reward), null for my companion or once capped,
 *     capped:  this species' rewarded feeds are used up today (the card says "only ❤️"),
 *     confirm: the buy button is the confirm step ("Vẫn mua (chỉ +❤️)"); its tap sends `confirm: true`,
 *     blocked: why the buy button is off now (Vietnamese), or '' }
 * @param {string} speciesId
 * @param {{ pet?: boolean, capped?: boolean, coins?: number|null, bagTakes?: (itemId: string) => boolean, online?: boolean }} s
 *   pet: my companion (its food pays nothing, never capped); capped: known used up today (feedCappedToday,
 *   or the server just said so); coins: what I have (null: unknown); bagTakes: whether one more fits in the bag
 */
export function foodOffer(speciesId, s = {}) {
  const offer = quickFoodFor(speciesId);
  if (!offer) return null;
  const capped = !s.pet && !!s.capped;
  const pay = s.pet || capped ? null : (({ coins, xp }) => ({ coins, xp }))(feedReward(gameData, offer.item, speciesId));
  const blocked = s.online === false ? t('play.matKetNoiDoi')
    : typeof s.coins === 'number' && s.coins < offer.quick ? t('play.canBanCo', { p0: formatFull(offer.quick), p1: formatFull(s.coins) })
    : s.bagTakes && !s.bagTakes(offer.item) ? t('play.tuiDoDayBo') : '';
  return { ...offer, pay, capped, confirm: capped, blocked };
}

/** The SHOP_BUY payload for an offer (foodOffer) bought for `speciesId`. */
export function quickBuyMessage(offer, speciesId, pet = false) {
  return {
    itemId: offer.item, quick: true, species: speciesId,
    ...(pet ? { companion: true } : {}), ...(offer.confirm ? { confirm: true } : {}),
  };
}

/* ── Species whose rewarded feeds are used up today ───────────────── */
// The server says so on a feed result (`left` 0 after it, or `capped`: rewards.feedAnimal.dailyPerSpecies
// a game day) and on a quick buy it refused (`capped`); remembered for this session only, keyed by the game's
// day (server/src/day.js) so it lapses when the server's count does.
const capped = new Set();
const dayOf = ms => gameDay(ms, gameData.homeQuest.resetUtcHour);

/** Note a game result (GAME_RESULT): a feed that used up the day's rewarded feeds, a quick buy refused as capped. */
export function noteFeedResult(r, now = Date.now()) {
  if (!r || typeof r.species !== 'string') return;
  const usedUp = r.op === 'feed' ? r.ok && (r.capped || r.left === 0) : r.op === 'buy' && !r.ok && !!r.capped;
  if (usedUp) capped.add(dayOf(now) + ':' + r.species);
}

/** True when this species' rewarded feeds are known to be used up today. */
export function feedCappedToday(speciesId, now = Date.now()) {
  return capped.has(dayOf(now) + ':' + speciesId);
}
