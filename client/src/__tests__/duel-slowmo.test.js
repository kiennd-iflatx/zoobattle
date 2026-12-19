import { Clock } from '../game/duel/clock.js';
import { slowPlan } from '../game/duel/slowmo-rules.js';

const F = { slow: 0.3, capMs: 850, lowSlow: 0.55, lowCapMs: 400 };

describe('the clock eases a speed change over real time', () => {
  test('a ramp goes down by degrees and lands exactly', () => {
    const c = new Clock(); c.speedTo(0.3, 150);
    const seen = [];
    for (let i = 0; i < 12; i++) { c.update(1 / 60); seen.push(c.speed); }
    expect(seen[0]).toBeLessThan(1); expect(seen[0]).toBeGreaterThan(0.3); // (not a sudden drop)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1]);
    expect(c.speed).toBeCloseTo(0.3, 5);
  });
  test('speedTo(x, 0) is at once and cancels a ramp', () => {
    const c = new Clock(); c.speedTo(0.3, 1000); c.update(0.05); c.speedTo(1, 0);
    expect(c.speed).toBe(1); c.update(0.05); expect(c.speed).toBe(1);
  });
  test('tweens still advance every frame while slowed', () => {
    const c = new Clock(); c.speed = 0.3; const ks = [];
    c.run(1000, k => ks.push(k), x => x);
    for (let i = 0; i < 10; i++) c.update(1 / 60);
    expect(ks.length).toBe(10); expect(new Set(ks).size).toBe(10);
  });
});
describe('slowPlan', () => {
  test('high quality: full slow with bars; low or reduced motion: milder, shorter, no bars', () => {
    expect(slowPlan(F, 'high', false)).toEqual({ slow: 0.3, cap: 850, bars: true });
    expect(slowPlan(F, 'low', false)).toEqual({ slow: 0.55, cap: 400, bars: false });
    expect(slowPlan(F, 'high', true).bars).toBe(false);
  });
});
