/** walk-bob-rules.js: a soft bob (no cusp), a capped phase step, a view level that eases, a step height that eases and snaps. */
import gameData from '@shared/game-data';
import { bobWave, bobStep, bobReach, easeLift } from '../game/walk-bob-rules.js';

const cfg = gameData.gait;

test('the bob is zero at a footfall, one mid-step, two bumps per stride, and has no derivative jump', () => {
  expect(bobWave(0)).toBeCloseTo(0, 9);
  expect(bobWave(Math.PI / 2)).toBeCloseTo(1, 9);
  expect(bobWave(Math.PI)).toBeCloseTo(0, 9);
  const h = 1e-4;
  for (const p of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
    const left = (bobWave(p) - bobWave(p - h)) / h, right = (bobWave(p + h) - bobWave(p)) / h;
    expect(Math.abs(right - left)).toBeLessThan(0.01); // |sin| had a slope jump of 2 here at its zeros
  }
});

test('the phase step is never negative and never over the cap; zero speed = zero step', () => {
  expect(bobStep(0, cfg.maxStep)).toBe(0);
  expect(bobStep(-1, cfg.maxStep)).toBe(0);
  expect(bobStep(0.3, cfg.maxStep)).toBe(0.3);
  expect(bobStep(1.78, cfg.maxStep)).toBe(cfg.maxStep);
  expect(cfg.maxStep).toBeLessThanOrEqual(0.7);
});

test('the chase level is under a centimetre and eases to the walk level without a snap', () => {
  expect(cfg.chase).toBeLessThanOrEqual(0.01);
  expect(bobReach(undefined, true, 0.016, cfg)).toBe(cfg.chase);
  let r = cfg.chase, prev = r;
  for (let i = 0; i < 18; i++) { r = bobReach(r, false, 1 / 60, cfg); expect(r - prev).toBeLessThan((cfg.walk - cfg.chase) * 0.2); prev = r; }
  expect(r).toBeGreaterThan(cfg.chase + (cfg.walk - cfg.chase) * 0.9); // ~0.3 s
  expect(r).toBeLessThanOrEqual(cfg.walk);
});

test('the step height rises quickly, falls a little slower, never overshoots, never lags past the clamps', () => {
  let y = 0;
  for (let i = 0; i < 6; i++) y = easeLift(y, 0.2, 1 / 60, cfg, false); // 0.1 s up
  expect(y).toBeGreaterThan(0.17); expect(y).toBeLessThanOrEqual(0.2);
  let d = 0.2;
  for (let i = 0; i < 6; i++) d = easeLift(d, 0, 1 / 60, cfg, false);
  expect(d).toBeGreaterThan(0); // still a little above 0 after 0.1 s
  expect(d).toBeGreaterThanOrEqual(0);
  expect(easeLift(0, 1, 1 / 60, cfg, false)).toBeGreaterThanOrEqual(1 - cfg.maxSink - 1e-9); // a tall step: never deeper than maxSink
  expect(easeLift(1, 0, 1 / 60, cfg, false)).toBeLessThanOrEqual(cfg.maxFloat + 1e-9);
  let z = 0, mx = 0;
  for (let i = 0; i < 200; i++) { z = easeLift(z, 0.3, 1 / 30, cfg, false); mx = Math.max(mx, z); }
  expect(mx).toBeLessThanOrEqual(0.3); expect(z).toBe(0.3);
});

test('a jump or a first call takes the target at once', () => {
  expect(easeLift(0.4, 0, 1 / 60, cfg, true)).toBe(0);
  expect(easeLift(undefined, 0.3, 1 / 60, cfg, false)).toBe(0.3);
});
