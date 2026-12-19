import { eggOrder } from '../game/linh-pen/egg-order.js';

describe('eggOrder', () => {
  test('keeps laying order, so lining the third egg does not move it to the front', () => {
    const eggs = [{ id: 1, hatchAt: 300 }, { id: 2, hatchAt: 200 }, { id: 3, hatchAt: 400 }];
    expect(eggOrder(eggs).map(e => e.id)).toEqual([1, 2, 3]);
    eggs[2].hatchAt = 100; // the third egg lined: it hatches soonest now
    expect(eggOrder(eggs).map(e => e.id)).toEqual([1, 2, 3]);
    expect(eggOrder(null)).toEqual([]);
  });
});
