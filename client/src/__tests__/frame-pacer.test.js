import { createPacer, capFromSearch, effectiveCap } from '../game/frame-pacer.js';

// Rendered timestamps of a display at `hz`, vsync jitter ±`jitter` ms (seeded), optional stall (no callbacks)
function run(hz, { seconds = 10, jitter = 0, stall = null, fps } = {}) {
  const p = createPacer(fps), v = 1000 / hz, out = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0, t = 1000; t < 1000 + seconds * 1000; i++, t = 1000 + i * v) {
    if (stall && t >= stall.at && t < stall.at + stall.ms) continue;
    const ts = t + (rnd() * 2 - 1) * jitter;
    if (p.shouldRender(ts)) out.push(ts);
  }
  return out;
}
const gaps = a => a.slice(1).map((v, i) => v - a[i]);
const rate = a => (a.length - 1) / ((a[a.length - 1] - a[0]) / 1000);

describe('frame pacer', () => {
  test.each([60, 75, 90, 120, 144, 165, 240])('%i Hz: about 60 fps, never over', hz => {
    for (const jitter of [0, 1.5]) {
      const r = rate(run(hz, { jitter }));
      expect(r).toBeLessThanOrEqual(60.5);
      expect(r).toBeGreaterThanOrEqual(hz >= 120 ? 59 : 57);
    }
  });
  test('60 Hz draws every vsync, 120 Hz every second one, evenly', () => {
    expect(run(60, { jitter: 1 }).length).toBeGreaterThanOrEqual(595);
    const g = gaps(run(120, { jitter: 1 }));
    expect(Math.max(...g)).toBeLessThan(19);
    expect(Math.min(...g)).toBeGreaterThan(14);
  });
  test('gaps are only as uneven as the refresh rate forces', () => {
    for (const hz of [90, 144]) {
      const v = 1000 / hz, g = gaps(run(hz));
      expect(Math.max(...g)).toBeLessThanOrEqual(Math.ceil(1000 / 60 / v) * v + 0.01);
      expect(Math.min(...g)).toBeGreaterThanOrEqual(Math.floor(1000 / 60 / v) * v - 0.01);
    }
  });
  test('after a stall: one frame at once, no catch-up burst', () => {
    for (const hz of [60, 120, 144]) {
      const r = run(hz, { stall: { at: 4000, ms: 800 } });
      const after = r.filter(t => t >= 4800);
      expect(after[0] - 4800).toBeLessThan(1000 / hz + 1);
      expect(Math.min(...gaps(after))).toBeGreaterThan(1000 / 60 - 4);
    }
  });
  test('cap 0 draws every callback; fpscap url param', () => {
    expect(run(144, { fps: 0 }).length).toBe(1440);
    expect(capFromSearch('?stats&fpscap=0')).toBe(0);
    expect(capFromSearch('?fpscap=30')).toBe(30);
    expect(capFromSearch('')).toBeNull();
  });
});

describe('battery saver: 30 fps cap', () => {
  test.each([60, 120, 144])('%i Hz: about 30 fps, never over', hz => {
    for (const jitter of [0, 1.5]) {
      const r = rate(run(hz, { jitter, fps: 30 }));
      expect(r).toBeLessThanOrEqual(30.3);
      expect(r).toBeGreaterThanOrEqual(28.5);
    }
  });
  test('setFps switches the cap at once', () => {
    const p = createPacer(60); let n60 = 0, n30 = 0;
    for (let t = 0; t < 1000; t += 1000 / 60) if (p.shouldRender(t)) n60++;
    p.setFps(30);
    for (let t = 1000; t < 2000; t += 1000 / 60) if (p.shouldRender(t)) n30++;
    expect(n60).toBeGreaterThanOrEqual(59);
    expect(n30).toBeGreaterThanOrEqual(29);
    expect(n30).toBeLessThanOrEqual(31);
  });
  test('?fpscap wins over the setting', () => {
    expect(effectiveCap('', false)).toBe(60);
    expect(effectiveCap('', true)).toBe(30);
    expect(effectiveCap('?fpscap=0', true)).toBe(0);
    expect(effectiveCap('?fpscap=45', false)).toBe(45);
  });
});
