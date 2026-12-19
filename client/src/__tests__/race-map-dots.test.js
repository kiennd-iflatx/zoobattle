/** Racers on the Sở Thú map: the dot list built from a tick, and when it is empty. */
import { makeDots, fillDots, clearDots } from '../game/race/map-dots.js';

const tick = racers => ({ elapsed: 3, racers });

describe('map dots from the race tick', () => {
  it('takes the runners that carry a spot, with their rank', () => {
    const d = makeDots();
    fillDots(d, tick([{ id: 1, rank: 2, x: 10, z: 4.5 }, { id: 2, rank: 1, x: -3, z: 0 }]));
    expect(d.n).toBe(2);
    expect([d.id[0], d.x[0], d.z[0], d.rank[0]]).toEqual([1, 10, 4.5, 2]);
  });
  it('skips finished, gone and spotless racers (a tick of an old server has no x, z)', () => {
    const d = makeDots();
    fillDots(d, tick([{ id: 1, rank: 1, done: true, x: 1, z: 1 }, { id: 2, rank: 2, status: 'left', x: 1, z: 1 }, { id: 3, rank: 3 }, { id: 4, rank: 4, x: NaN, z: 1 }]));
    expect(d.n).toBe(0);
  });
  it('a missing or odd tick leaves nothing, and a refill reuses the arrays', () => {
    const d = makeDots();
    fillDots(d, tick([{ id: 1, rank: 1, x: 1, z: 1 }]));
    const ids = d.id;
    fillDots(d, null); expect(d.n).toBe(0);
    fillDots(d, {}); expect(d.n).toBe(0);
    fillDots(d, tick([{ id: 9, rank: 1, x: 2, z: 2 }]));
    expect(d.id).toBe(ids); expect(d.n).toBe(1); expect(d.id[0]).toBe(9);
  });
  it('clearDots empties it at once', () => {
    const d = makeDots();
    fillDots(d, tick([{ id: 1, rank: 1, x: 1, z: 1 }]));
    clearDots(d); expect(d.n).toBe(0);
  });
});
