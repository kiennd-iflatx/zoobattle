import gameData from '@shared/game-data';
import {
  penDist, reachable, aimScore, pickTarget, pickByDirection, pickNearPointer, flySec, arcPoint, judgeLanding, pickOutcome, OUTCOME_SEC,
} from '../game/feed-toss-rules.js';

const T = gameData.feedPlay.toss;
const INTERACT = gameData.ranges.interact;
const me = { x: 0, z: 0, heading: 0 }; // facing +x
const c = (x, z, o = {}) => ({ x, z, penD: 1, wish: false, ...o });

describe('Ném đồ ăn: aim', () => {
  it('penDist: 0 inside, straight distance outside', () => {
    const sp = { x1: 2, z1: -2, x2: 6, z2: 2 };
    expect(penDist(sp, 4, 0)).toBe(0);
    expect(penDist(sp, 0, 0)).toBe(2);
    expect(penDist(sp, 9, 6)).toBeCloseTo(5);
    expect(penDist(null, 0, 0)).toBe(Infinity);
  });
  it('reachable: the hand feed reach from the pen and the throw range', () => {
    expect(reachable(c(5, 0), me, T, INTERACT)).toBe(true);
    expect(reachable(c(5, 0, { penD: INTERACT + 0.1 }), me, T, INTERACT)).toBe(false); // too far from its pen: not allowed by hand either
    expect(reachable(c(T.range + 0.5, 0), me, T, INTERACT)).toBe(false);
  });
  it('auto-aim: one that likes the food first, in front before behind, near before far', () => {
    expect(pickTarget([c(3, 0), c(7, 0, { wish: true })], me, T, INTERACT).x).toBe(7);
    expect(pickTarget([c(-3, 0), c(3, 0)], me, T, INTERACT).x).toBe(3);
    expect(pickTarget([c(8, 0), c(3, 0)], me, T, INTERACT).x).toBe(3);
    expect(aimScore(c(3, 0), me)).toBeGreaterThan(aimScore(c(0, 3), me));
  });
  it('auto-aim: nothing in reach = no target', () => {
    expect(pickTarget([], me, T, INTERACT)).toBeNull();
    expect(pickTarget([c(T.range + 3, 0)], me, T, INTERACT)).toBeNull();
  });
  it('a drag points at the animal in its direction on screen, nothing when none lies that way', () => {
    const list = [{ id: 'right', sx: 300, sy: 200 }, { id: 'up', sx: 200, sy: 80 }, { id: 'farRight', sx: 600, sy: 210 }];
    const o = { sx: 200, sy: 200 };
    expect(pickByDirection(list, o, 40, 0).id).toBe('right');
    expect(pickByDirection(list, o, 0, -40).id).toBe('up');
    expect(pickByDirection(list, o, -40, 0)).toBeNull();
    expect(pickByDirection(list, o, 0, 0)).toBeNull();
  });
  it('the mouse picks the animal under it, within reach', () => {
    const list = [{ id: 'a', sx: 100, sy: 100 }, { id: 'b', sx: 300, sy: 100 }];
    expect(pickNearPointer(list, 290, 110).id).toBe('b');
    expect(pickNearPointer(list, 700, 700)).toBeNull();
  });
});

describe('Ném đồ ăn: flight and landing', () => {
  it('longer throws fly longer, within flySec', () => {
    expect(flySec(0, T)).toBeCloseTo(T.flySec[0]);
    expect(flySec(T.range * 3, T)).toBeCloseTo(T.flySec[1]);
    expect(flySec(T.range / 2, T)).toBeGreaterThan(T.flySec[0]);
  });
  it('the arc starts at the hand, ends at the mouth, and rises in between', () => {
    const a = { x: 0, y: 1.4, z: 0 }, b = { x: 6, y: 1, z: 0 };
    expect(arcPoint(a, b, 0, 2)).toEqual(a);
    expect(arcPoint(a, b, 1, 2)).toEqual(b);
    expect(arcPoint(a, b, 0.5, 2).y).toBeGreaterThan(2);
  });
  it('hit when the animal is still there, miss when it was taken away', () => {
    expect(judgeLanding({ x: 5, z: 5 }, { x: 5.4, z: 5, r: 0.5 })).toBe('hit');
    expect(judgeLanding({ x: 5, z: 5 }, { x: 9, z: 5, r: 0.5 })).toBe('miss');
  });
});

describe('Ném đồ ăn: the reaction', () => {
  const roll = v => () => v;
  const f = o => ({ hit: true, refused: false, favorite: true, wish: false, neighbour: false, ...o });
  it('a refusal and a miss come first', () => {
    expect(pickOutcome(f({ refused: true }), roll(0), T)).toBe('refuse');
    expect(pickOutcome(f({ hit: false }), roll(0), T)).toBe('ground');
  });
  it('a food it does not like is spat out; a wish is always caught (the dance follows)', () => {
    expect(pickOutcome(f({ favorite: false }), roll(0.99), T)).toBe('spit');
    expect(pickOutcome(f({ run: true }), roll(0), T)).toBe('run'); // a far animal that likes it runs to the food
    expect(pickOutcome(f({ run: true, favorite: false }), roll(0), T)).toBe('spit');
    expect(pickOutcome(f({ run: true, refused: true }), roll(0), T)).toBe('refuse');
    expect(pickOutcome(f({ wish: true, neighbour: true }), roll(0), T)).toBe('catch');
  });
  it('a favourite: bonk, squabble only with a pen-mate, else catch', () => {
    expect(pickOutcome(f(), roll(0), T)).toBe('bonk');
    expect(pickOutcome(f({ neighbour: true }), roll(T.bonk + 0.01), T)).toBe('squabble');
    expect(pickOutcome(f({ neighbour: false }), roll(T.bonk + 0.01), T)).toBe('catch');
    expect(pickOutcome(f({ neighbour: true }), roll(0.999), T)).toBe('catch');
  });
  it('every reaction stays within the effects budget', () => {
    for (const k of ['catch', 'bonk', 'squabble', 'spit', 'refuse', 'ground']) expect(OUTCOME_SEC[k]).toBeLessThanOrEqual(1.5);
    expect(OUTCOME_SEC.run).toBeLessThanOrEqual(2.5); // the trot to the food on top
  });
});

describe('Ném: which food is shown and thrown', () => {
  const { chooseFood } = require('../game/feed-toss-rules.js');
  const likes = id => ['carrot', 'cabbage', 'apple'].includes(id);
  const bag = [['cabbage', 49], ['carrot', 2]];
  it('the food it asks for first, with its own count', () => {
    expect(chooseFood({ bag, likes, wished: 'carrot', fallback: 'apple' })).toEqual({ item: 'carrot', count: 2, asking: true });
  });
  it('no wish or none of it in the bag: the food picked last that it likes, with its own count', () => {
    expect(chooseFood({ bag, likes, wished: null, fallback: 'apple' })).toEqual({ item: 'carrot', count: 2, asking: false });
    expect(chooseFood({ bag: [['wheat', 3], ['cabbage', 49]], likes, wished: 'carrot', fallback: 'apple' })).toEqual({ item: 'cabbage', count: 49, asking: false });
  });
  it('nothing suitable: 0, with the picture of the wished food, else a liked one', () => {
    expect(chooseFood({ bag: [['wheat', 3]], likes, wished: 'carrot', fallback: 'apple' })).toEqual({ item: 'carrot', count: 0, asking: false });
    expect(chooseFood({ bag: [], likes, wished: null, fallback: 'apple' })).toEqual({ item: 'apple', count: 0, asking: false });
  });
  it('of two animals the one asking for what she has comes first, then one she has a food for, then the nearer', () => {
    const me = { x: 0, z: 0, heading: 0 }, c = (x, o) => ({ x, z: 0, penD: 1, ...o });
    expect(pickTarget([c(2, { has: true }), c(6, { has: true, wish: true })], me, T, INTERACT).x).toBe(6);
    expect(pickTarget([c(2), c(6, { has: true })], me, T, INTERACT).x).toBe(6);
  });
});
