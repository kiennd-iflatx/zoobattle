/**
 * Bag rules on the client: where an item is kept (bag slots, wardrobe, finds store, as the server's
 * profile.js), how many finds are held (the exchange for a Hộp Tre), the Đồ nhặt rows, the Trang phục
 * groups and which items get "Dùng".
 */
import gameData from '@shared/game-data';
import { storeOf, findTotal, findRows, wardrobeGroups, isConsumable } from '../game/bag-rules.js';

const { items } = gameData;

describe('bag rules', () => {
  it('clothes go to the wardrobe, finds to the finds store, the rest to bag slots', () => {
    for (const def of Object.values(items)) {
      const want = def.type === 'equipment' ? 'wardrobe' : def.type === 'collectible' ? 'finds' : 'bag';
      expect(storeOf(def)).toBe(want);
    }
    expect(storeOf(items.apple)).toBe('bag');
    expect(storeOf(items.hotdog_ticket)).toBe('bag');
    expect(storeOf(items.rename_card)).toBe('bag');
  });

  it('the finds total counts every kind held', () => {
    expect(findTotal({ pearl: 2, map_fragment: 3, fossil: 1 })).toBe(6);
    expect(findTotal({})).toBe(0);
    expect(findTotal(undefined)).toBe(0);
  });

  it('Đồ nhặt rows follow game-data order with the count', () => {
    const rows = findRows({ fossil: 2, pearl: 120, map_fragment: 1, nope: 4 }, items);
    const order = Object.keys(items);
    expect(rows.map(r => r.id)).toEqual(['pearl', 'map_fragment', 'fossil'].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
    expect(rows.find(r => r.id === 'pearl')).toEqual({ id: 'pearl', qty: 120 });
  });

  it('Trang phục groups every piece owned by wearing place, the worn one marked', () => {
    const state = { wardrobe: { tee_red: 1, hat_golden: 2, jeans: 1 }, equipped: { hat: 'hat_safari', body: 'tee_sky' } };
    const groups = wardrobeGroups(state, items, ['hat', 'body', 'legs', 'face', 'back', 'tool']);
    expect(groups.map(g => g.slot)).toEqual(['hat', 'body', 'legs']);
    const hat = groups[0].pieces;
    expect(hat).toEqual(expect.arrayContaining([{ id: 'hat_safari', worn: true, qty: 0 }, { id: 'hat_golden', worn: false, qty: 2 }]));
    expect(groups[1].pieces.filter(x => x.worn).map(x => x.id)).toEqual(['tee_sky']);
    expect(wardrobeGroups({ wardrobe: {}, equipped: {} }, items, ['hat'])).toEqual([]);
  });

  it('every item with game-data consume gets Dùng, nothing else does', () => {
    for (const def of Object.values(items)) expect(isConsumable(def)).toBe(!!def.consume);
    expect(isConsumable(items.hotdog_ticket)).toBe(true);
    expect(isConsumable(items.apple)).toBe(false);
  });
});
