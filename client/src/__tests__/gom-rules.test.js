import { showOf, noteOf, buzzOf, coinPos, MAX_COINS, LAUNCH_SEC } from '../game/linh-pen/gom-rules.js';

describe('Gom Xèng show rules', () => {
  it('a small haul flies a few coins, a big one more, never past the cap; Thấp stays small', () => {
    const small = showOf(3000, 'high'), mid = showOf(20000, 'high'), big = showOf(900000, 'high');
    expect(small.count).toBeLessThan(mid.count);
    expect(mid.count).toBeLessThan(big.count);
    expect(big.count).toBeLessThanOrEqual(MAX_COINS);
    expect(showOf(900000, 'low').count).toBeLessThanOrEqual(6);
    expect(showOf(900000, 'low').sparkle).toBe(false);
    expect(big.sparkle).toBe(true);
    expect(small.sparkle).toBe(false);
  });
  it('reduced motion: one coin and no sparkle; nothing at all for no coins', () => {
    const c = showOf(900000, 'high', true);
    expect(c.count).toBe(1); expect(c.sparkle).toBe(false);
    expect(showOf(0, 'high').count).toBe(0);
  });
  it('the whole show lands inside about two seconds', () => {
    const s = showOf(900000, 'high');
    expect(LAUNCH_SEC + (s.count - 1) * s.stagger + s.flySec).toBeLessThan(2);
  });
  it('the notes rise across the burst, the last at the top', () => {
    expect(noteOf(0, 10)).toBe(0); expect(noteOf(9, 10)).toBe(1); expect(noteOf(4, 10)).toBeLessThan(noteOf(5, 10)); expect(noteOf(0, 1)).toBe(1);
  });
  it('buzz: none when calm, longer for a big haul', () => {
    expect(buzzOf(2, true)).toBeNull(); expect(buzzOf(2).length).toBeGreaterThan(buzzOf(0).length);
  });
  it('a coin starts at the chest and ends at the counter', () => {
    const from = { x: 100, y: 500 }, to = { x: 40, y: 30 }, arc = { dx: 60, h: 100, bend: 1 };
    const a = coinPos(from, to, arc, 0, 0.8, 0.4), b = coinPos(from, to, arc, 0.8 + 0.4, 0.8, 0.4);
    expect(a.x).toBeCloseTo(100, 0); expect(a.done).toBe(false);
    expect(b.done).toBe(true); expect(b.x).toBeCloseTo(40, 0); expect(b.y).toBeCloseTo(30, 0);
  });
});
