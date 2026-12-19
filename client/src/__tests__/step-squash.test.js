/** step-squash-rules.js: the body presses at a footfall, untouched when standing, written into a reused object (nothing made per frame). */
import { STEP, stepSquash } from '../game/step-squash-rules.js';

const out = { sx: 1, sy: 1 };

test('feet together: pressed down and wide; feet apart: untouched', () => {
  expect(stepSquash(0, STEP.walkAmp, out)).toBe(true);
  expect(out.sy).toBeCloseTo(1 - STEP.sy, 6);
  expect(out.sx).toBeCloseTo(1 + STEP.sx, 6);
  stepSquash(Math.PI / 2, STEP.walkAmp, out);
  expect(out.sy).toBeCloseTo(1, 6);
  expect(out.sx).toBeCloseTo(1, 6);
});

test('standing still touches nothing; a run is held to a full walk', () => {
  expect(stepSquash(0, 0, out)).toBe(false);
  expect(out.sy).toBe(1);
  stepSquash(0, 3, out);
  expect(out.sy).toBeCloseTo(1 - STEP.sy, 6);
});

test('the press always lies between the limits over a whole stride, and the body bobs higher than before', () => {
  for (let i = 0; i < 200; i++) { stepSquash(i * 0.1, 0.45, out); expect(out.sy).toBeGreaterThanOrEqual(1 - STEP.sy - 1e-9); expect(out.sy).toBeLessThanOrEqual(1); }
  expect(STEP.bob).toBeGreaterThan(0.05);
});

import { pressStep } from '../game/step-squash-rules.js';

test('pressing never changes the base scale over many frames, even when other code keeps its own _px/_pz on the animal (nav.js)', () => {
  const sc = { x: 1.3, y: 1.3, z: 1.3, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
  const a = { _px: 5, _pz: 7 };
  for (let i = 0; i < 2000; i++) {
    a._px = i; a._pz = -i; // nav.js writes these every step
    pressStep(a, sc, i * 0.3, 0.45, false);
    expect(sc.x).toBeGreaterThan(1.3 * 0.99); expect(sc.x).toBeLessThan(1.3 * 1.05);
    expect(sc.y).toBeGreaterThan(1.3 * 0.9); expect(sc.y).toBeLessThanOrEqual(1.3);
  }
  pressStep(a, sc, 0, 0, false); // it stops: the base comes back exactly
  expect(sc).toMatchObject({ x: 1.3, y: 1.3, z: 1.3 });
});

test('someone else changing the scale in between becomes the new base (a growth, a dress-up)', () => {
  const sc = { x: 1, y: 1, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
  const a = {};
  pressStep(a, sc, 0.5, 0.45, false);
  sc.x = sc.y = sc.z = 2;
  pressStep(a, sc, 0.5, 0.45, true); // skipped now: left at 2
  expect(sc).toMatchObject({ x: 2, y: 2, z: 2 });
});
