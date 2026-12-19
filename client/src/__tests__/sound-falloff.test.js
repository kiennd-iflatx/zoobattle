import { falloffGain, gainAt, FAR_M } from '../audio/falloff.js';

describe('positional sound falloff', () => {
  test('full on top of the source and near it', () => {
    expect(falloffGain(0)).toBe(1);
    expect(falloffGain(2.5)).toBe(1);
  });
  test('fades with distance and never rises', () => {
    let prev = 1;
    for (let d = 3; d <= 30; d += 1.5) { const g = falloffGain(d); expect(g).toBeLessThanOrEqual(prev); prev = g; }
    expect(falloffGain(15)).toBeGreaterThan(0.1);
    expect(falloffGain(15)).toBeLessThan(0.7);
  });
  test('silent from about 30 m', () => {
    expect(FAR_M).toBe(30);
    expect(falloffGain(30)).toBe(0);
    expect(falloffGain(80)).toBe(0);
  });
  test('bad numbers count as close; no listener hears all', () => {
    expect(falloffGain(NaN)).toBe(1);
    expect(gainAt(100, 100, null)).toBe(1);
    expect(gainAt(0, 0, { x: 40, z: 0 })).toBe(0);
    expect(gainAt(10, 0, { x: 11, z: 0 })).toBe(1);
  });
});
