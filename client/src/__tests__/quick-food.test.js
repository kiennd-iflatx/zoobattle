/**
 * The out-of-food card's offer: the species' favourite food the shop sells, at the server's quick price
 * (round(price × shop.quickMult), server/src/profile.js buy), what feeding it pays (the shared rule the
 * server pays by), the confirm step once the day's rewarded feeds are used up, and the SHOP_BUY it sends.
 */
import gameData from '@shared/game-data';
import { feedReward } from '@shared/feed-reward';
import { quickFoodFor, quickPrice, foodOffer, quickBuyMessage, noteFeedResult, feedCappedToday } from '../game/quick-food.js';

const { items: ITEMS, shop: SHOP, species: SPECIES } = gameData;
const shopFoods = SHOP.items.filter(id => ITEMS[id].food);

describe('quick food', () => {
  it('costs round(price × shop.quickMult), the server rule', () => {
    for (const id of shopFoods) expect(quickPrice(id)).toBe(Math.round(ITEMS[id].price * SHOP.quickMult));
    expect(quickPrice('apple')).toBe(7500);   // 5.000 × 1.5
    expect(quickPrice('insect')).toBe(9000);  // 6.000 × 1.5
    expect(quickPrice('meat')).toBe(15000);
    expect(quickPrice('premium_feed')).toBe(45000);
    expect(quickPrice('no_such_item')).toBe(0);
  });

  it('offers the cheapest favourite the shop sells as food, for every species', () => {
    const offerable = shopFoods.filter(f => !ITEMS[f].universalFavorite);
    for (const [id, sp] of Object.entries(SPECIES)) {
      const offer = quickFoodFor(id);
      const liked = sp.favorite.filter(f => offerable.includes(f));
      const low = Math.min(...liked.map(f => ITEMS[f].price));
      const want = liked.find(f => ITEMS[f].price === low); // the first of the cheapest
      expect([id, offer && offer.item]).toEqual([id, want]);
      expect(offer).toMatchObject({ price: ITEMS[want].price, quick: quickPrice(want), favorite: true });
    }
  });

  it('never offers the premium feed', () => {
    const premium = shopFoods.filter(f => ITEMS[f].universalFavorite);
    expect(premium).toContain('premium_feed');
    const sp = Object.keys(SPECIES)[0], saved = SPECIES[sp].favorite;
    SPECIES[sp].favorite = ['premium_feed'];
    try {
      expect(quickFoodFor(sp).item).not.toBe('premium_feed');
      SPECIES[sp].favorite = ['premium_feed', 'meat'];
      expect(quickFoodFor(sp)).toMatchObject({ item: 'meat', favorite: true });
    } finally {
      SPECIES[sp].favorite = saved;
    }
    for (const id of Object.keys(SPECIES)) expect(quickFoodFor(id).item).not.toBe('premium_feed');
  });

  it('a species with no favourite on sale gets the cheapest food, not marked favourite', () => {
    const cheapest = Math.min(...shopFoods.map(f => ITEMS[f].price));
    const offer = quickFoodFor('no_such_species');
    expect(ITEMS[offer.item].price).toBe(cheapest);
    expect(offer.favorite).toBe(false);
    // A species that likes only things the shop does not sell
    const sp = Object.keys(SPECIES)[0], saved = SPECIES[sp].favorite;
    SPECIES[sp].favorite = ['pearl'];
    try {
      const o = quickFoodFor(sp);
      expect(ITEMS[o.item].food).toBe(true);
      expect(ITEMS[o.item].price).toBe(cheapest);
      expect(o.favorite).toBe(false);
    } finally {
      SPECIES[sp].favorite = saved;
    }
  });

  it('shows what the feed pays by the shared rule: the byFood row of a loved food, for every species', () => {
    const fa = gameData.rewards.feedAnimal;
    for (const id of Object.keys(SPECIES)) {
      const o = foodOffer(id);
      const want = feedReward(gameData, o.item, id);
      expect([id, o.pay]).toEqual([id, { coins: want.coins, xp: want.xp }]);
      // Every offer is a loved food, so it pays its own row and comes out ahead of the quick price
      expect(o.pay).toEqual({ coins: fa.byFood[o.item].coins, xp: fa.byFood[o.item].xp });
      expect(o.pay.coins).toBeGreaterThan(o.quick);
    }
    expect(foodOffer('tiger')).toMatchObject({ item: 'meat', quick: 15000, pay: { coins: fa.byFood.meat.coins, xp: fa.byFood.meat.xp } });
    expect(foodOffer('penguin')).toMatchObject({ item: 'fish', quick: 12000, pay: { coins: fa.byFood.fish.coins } });
    expect(foodOffer('bear')).toMatchObject({ item: 'apple', quick: 7500, pay: { coins: fa.byFood.apple.coins } });
  });

  it('a food the species does not love pays the default (the server pays the same)', () => {
    const fa = gameData.rewards.feedAnimal;
    const sp = Object.keys(SPECIES)[0], saved = SPECIES[sp].favorite;
    SPECIES[sp].favorite = ['pearl'];
    try {
      const o = foodOffer(sp);
      expect(o.favorite).toBe(false);
      expect(o.pay).toEqual({ coins: fa.coins, xp: fa.xp });
      expect(o.pay).toEqual((({ coins, xp }) => ({ coins, xp }))(feedReward(gameData, o.item, sp)));
    } finally {
      SPECIES[sp].favorite = saved;
    }
  });

  it('a companion\'s card shows no pay and is never capped', () => {
    expect(foodOffer('tiger', { pet: true })).toMatchObject({ pay: null, capped: false, confirm: false });
    expect(foodOffer('tiger', { pet: true, capped: true })).toMatchObject({ pay: null, capped: false, confirm: false });
  });

  it('capped: no pay line, the buy button is the confirm step', () => {
    const o = foodOffer('tiger', { capped: true, coins: 100000 });
    expect(o).toMatchObject({ item: 'meat', quick: 15000, pay: null, capped: true, confirm: true, blocked: '' });
    expect(foodOffer('tiger', { capped: false })).toMatchObject({ capped: false, confirm: false });
  });

  it('says why the buy button is off: offline, too few coins, a full bag', () => {
    const bagFull = () => false, bagOk = () => true;
    expect(foodOffer('tiger', { coins: 100000, bagTakes: bagOk, online: true }).blocked).toBe('');
    expect(foodOffer('tiger', { coins: 15000, bagTakes: bagOk }).blocked).toBe('');
    expect(foodOffer('tiger', { coins: 14999 }).blocked).toBe('Cần 🪙15.000, bạn có 🪙14.999');
    expect(foodOffer('tiger', { coins: 100000, bagTakes: bagFull }).blocked).toBe('Túi đồ đầy · bỏ bớt đồ rồi mua nhé');
    expect(foodOffer('tiger', { coins: 0, bagTakes: bagFull, online: false }).blocked).toBe('Mất kết nối, đợi một chút nhé');
    expect(foodOffer('tiger', { coins: null }).blocked).toBe(''); // not known yet: the server answers
    // The bag is asked about the offered food
    const asked = [];
    foodOffer('penguin', { bagTakes: id => { asked.push(id); return true; } });
    expect(asked).toEqual(['fish']);
    // Capped and short of coins: still the confirm step, off with the reason
    expect(foodOffer('tiger', { capped: true, coins: 3 })).toMatchObject({ confirm: true, blocked: 'Cần 🪙15.000, bạn có 🪙3' });
  });

  it('sends SHOP_BUY quick with the species, confirm only from the confirm step, companion for my pet', () => {
    expect(quickBuyMessage(foodOffer('tiger'), 'tiger')).toEqual({ itemId: 'meat', quick: true, species: 'tiger' });
    expect(quickBuyMessage(foodOffer('tiger', { capped: true }), 'tiger')).toEqual({ itemId: 'meat', quick: true, species: 'tiger', confirm: true });
    expect(quickBuyMessage(foodOffer('tiger', { pet: true, capped: true }), 'tiger', true)).toEqual({ itemId: 'meat', quick: true, species: 'tiger', companion: true });
  });

  it('remembers, for the game day (00:00 UTC), a species whose rewarded feeds are used up', () => {
    const day = Date.UTC(2026, 10, 27, 23, 0);
    expect(feedCappedToday('tiger', day)).toBe(false);
    noteFeedResult({ op: 'feed', ok: true, species: 'tiger', capped: false, left: 1 }, day);
    noteFeedResult({ op: 'pet', ok: true, species: 'tiger', capped: true }, day);
    noteFeedResult({ op: 'feed', ok: false, species: 'tiger', left: 0 }, day);
    expect(feedCappedToday('tiger', day)).toBe(false);
    noteFeedResult({ op: 'feed', ok: true, species: 'tiger', capped: true }, day);
    expect(feedCappedToday('tiger', day)).toBe(true);
    expect(feedCappedToday('lion', day)).toBe(false);
    expect(feedCappedToday('tiger', day + 50 * 60 * 1000)).toBe(true); // 23:50 UTC: the same day
    expect(feedCappedToday('tiger', day + 2 * 3600 * 1000)).toBe(false); // past midnight UTC: paid again
  });

  it('knows ahead from the last paid feed (left 0) and from a quick buy refused as capped', () => {
    const day = Date.UTC(2026, 10, 28, 9, 0);
    // The third feed still pays; its `left: 0` says the fourth would not
    noteFeedResult({ op: 'feed', ok: true, species: 'lion', capped: false, left: 0 }, day);
    expect(feedCappedToday('lion', day)).toBe(true);
    expect(foodOffer('lion', { capped: feedCappedToday('lion', day) })).toMatchObject({ confirm: true, pay: null });
    // A fresh login does not know: the server's refusal tells it
    expect(feedCappedToday('zebra', day)).toBe(false);
    noteFeedResult({ op: 'buy', ok: false, capped: true, species: 'zebra', itemId: 'carrot' }, day);
    expect(feedCappedToday('zebra', day)).toBe(true);
    // A cooldown refusal is not capped
    noteFeedResult({ op: 'buy', ok: false, species: 'giraffe', reason: 'Hươu cao cổ vừa ăn no, đợi 50s nữa nhé' }, day);
    expect(feedCappedToday('giraffe', day)).toBe(false);
  });
});
