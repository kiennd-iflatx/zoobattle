/** A squad's formation: the right hand beside the owner, a V behind, tighter on a narrow path, a half circle when standing. */
import gameData from '@shared/game-data';
import { walkSpot, standSpot, turnHeading, unitOf, liftOf, SQUAD_MAX } from '../game/squad-rules.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const back = (s, h) => -((s.x) * Math.cos(h) + (s.z) * -Math.sin(h)); // metres behind the owner at the origin facing h
const side = (s, h) => s.x * Math.sin(h) + s.z * Math.cos(h);

describe('walking V', () => {
  const h = 0.7, u = 1.5, spots = [...Array(SQUAD_MAX)].map((_, i) => walkSpot(i, 0, 0, h, u));
  test('every beast faces the way the owner goes', () => { spots.forEach(s => expect(s.h).toBe(h)); });
  test('all are behind the owner; the lead is the nearest, on the right, the tips are the farthest', () => {
    spots.forEach(s => expect(back(s, h)).toBeGreaterThan(0));
    expect(back(spots[0], h)).toBeLessThan(back(spots[1], h));
    expect(side(spots[0], h)).toBeGreaterThan(0);
    for (let i = 2; i < SQUAD_MAX; i++) expect(back(spots[i], h)).toBeGreaterThan(back(spots[i - 2], h));
  });
  test('two arms: they alternate sides', () => { expect(Math.sign(side(spots[1], h))).toBe(-1); expect(Math.sign(side(spots[2], h))).toBe(1); });
  test('no two overlap each other or the owner', () => {
    for (let i = 0; i < SQUAD_MAX; i++) {
      expect(dist(spots[i], { x: 0, z: 0 })).toBeGreaterThan(u * 0.9);
      for (let j = i + 1; j < SQUAD_MAX; j++) expect(dist(spots[i], spots[j])).toBeGreaterThan(u * 0.8);
    }
  });
  test('a narrow path tightens the V into two columns, never in front', () => {
    for (let i = 0; i < SQUAD_MAX; i++) {
      const t = walkSpot(i, 0, 0, h, u, true), w = spots[i];
      expect(Math.abs(side(t, h))).toBeLessThan(Math.abs(side(w, h)));
      expect(back(t, h)).toBeGreaterThan(0);
    }
  });
});

describe('standing half circle', () => {
  const h = 0, u = 1.5, spots = [...Array(SQUAD_MAX)].map((_, i) => standSpot(i, 0, 0, h, u));
  test('behind the owner, on one half circle, each facing outward', () => {
    spots.forEach(s => { expect(back(s, h)).toBeGreaterThan(0); expect(Math.cos(s.h) * s.x + -Math.sin(s.h) * s.z).toBeGreaterThan(0); });
  });
  test('they do not overlap', () => {
    for (let i = 0; i < SQUAD_MAX; i++) for (let j = i + 1; j < SQUAD_MAX; j++) expect(dist(spots[i], spots[j])).toBeGreaterThan(u * 0.7);
  });
});

describe('the group turns together', () => {
  test('the heading eases toward the owner and takes the short way round', () => {
    const a = turnHeading(0, 1, 0.1);
    expect(a).toBeGreaterThan(0); expect(a).toBeLessThan(1);
    expect(turnHeading(3.0, -3.0, 0.1)).toBeGreaterThan(3.0); // across ±π, not back through 0
  });
  test('unit grows with bigger beasts, bounded; fliers rise a little more at the back', () => {
    expect(unitOf([0.3])).toBeLessThan(unitOf([1.2]));
    expect(unitOf([])).toBeGreaterThanOrEqual(1.3); expect(unitOf([9])).toBeLessThanOrEqual(2.6);
    expect(liftOf(0, false)).toBe(0); expect(liftOf(4, true)).toBeGreaterThan(liftOf(1, true));
  });
});

describe('a rank-sized squad stays inside the ride reach', () => {
  const REACH = 3.2; // linh-ride/plugin.js: Space offers the ride within this many metres (3.8 while on offer)
  const cap = gameData.spirits.size.formMaxR;
  test.each(gameData.spirits.rarityOrder)('%s: the lead stands and walks nearer than REACH whatever the beast radius (up to the biggest, 1.1 m)', () => {
    for (const r of [0.3, 0.5, 0.81, 0.9, 1.1]) {
      const u = unitOf([r, r], cap), stand = standSpot(0, 0, 0, 0, u), walk = walkSpot(0, 0, 0, 0, u);
      expect(Math.hypot(stand.x, stand.z)).toBeLessThan(REACH);
      expect(Math.hypot(walk.x, walk.z)).toBeLessThan(REACH);
    }
  });
  test('without the cap a 0.9 m beast (a rank-sized legendary) would stand at REACH', () => {
    expect(Math.hypot(standSpot(0, 0, 0, 0, unitOf([0.9])).x, standSpot(0, 0, 0, 0, unitOf([0.9])).z)).toBeGreaterThanOrEqual(REACH);
  });
});
