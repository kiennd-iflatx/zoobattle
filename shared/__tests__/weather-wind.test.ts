import { weatherAt, windAt, WEATHER } from '../world-clock.ts';

const DAY = 24 * 3600 * 1000, STEP = 30000;
const walk = (from: number, days: number, fn: (t: number) => void) => { for (let t = from; t < from + days * DAY; t += STEP) fn(t); };

describe('weather is present (game-data clock.weather)', () => {
  test('rain or snow covers at least a quarter of the time, in both seasons', () => {
    for (const month of [5, 11]) { // June: rain, December: snow
      let wet = 0, n = 0;
      walk(Date.UTC(2026, month, 1), 7, t => { n++; if (weatherAt(t).kind !== 'clear') wet++; });
      expect(wet / n).toBeGreaterThan(0.25);
      expect(wet / n).toBeLessThan(0.6);
    }
  });
  test('a storm is a rain (never snow) and some showers are storms, some are not', () => {
    let storm = 0, plain = 0;
    walk(Date.UTC(2026, 5, 1), 7, t => { const w = weatherAt(t); if (w.storm) { storm++; expect(w.kind).toBe('rain'); } else if (w.kind === 'rain') plain++; });
    expect(storm).toBeGreaterThan(0);
    expect(plain).toBeGreaterThan(storm);
    walk(Date.UTC(2026, 11, 1), 3, t => expect(weatherAt(t).storm).toBeFalsy());
  });
  test('a shower fades in and out (intensity 0..1)', () => {
    const t = Date.UTC(2026, 5, 1);
    let top = 0;
    walk(t, 2, x => { const i = weatherAt(x).intensity; expect(i).toBeGreaterThanOrEqual(0); expect(i).toBeLessThanOrEqual(1); top = Math.max(top, i); });
    expect(top).toBe(1);
  });
});

describe('windAt', () => {
  test('blows part of the time, 0..1, also on a clear sunny stretch', () => {
    let wind = 0, n = 0, clearWind = 0;
    walk(Date.UTC(2026, 5, 1), 7, t => { n++; const w = windAt(t); expect(w).toBeGreaterThanOrEqual(0); expect(w).toBeLessThanOrEqual(1); if (w > 0) { wind++; if (weatherAt(t).kind === 'clear') clearWind++; } });
    expect(wind / n).toBeGreaterThan(0.15);
    expect(wind / n).toBeLessThan(0.6);
    expect(clearWind).toBeGreaterThan(0);
  });
  test('the same moment gives the same wind (every player sees one sky)', () => {
    expect(windAt(1.7e12)).toBe(windAt(1.7e12));
    expect(WEATHER.wind.slotMs).toBeGreaterThan(0);
  });
});
