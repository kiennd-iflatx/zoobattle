/** view-zoom-rules.js: how a wheel turn, a pinch and a step of walking become a zoom factor and a lean of the view. */
import { clampFactor, wheelStep, pinchFactor, aheadOffset, KEY_STEP } from '../game/view-zoom-rules.js';
import { Settings } from '../game/settings.js';

describe('view zoom rules', () => {
  test('the factor stays between the limits, and a broken value falls back to the usual view', () => {
    expect(clampFactor(5, 0.5, 2.2)).toBe(2.2);
    expect(clampFactor(0.1, 0.5, 2.2)).toBe(0.5);
    expect(clampFactor(NaN, 0.5, 2.2)).toBe(1);
    expect(clampFactor(NaN, 1.2, 2.2)).toBe(1.2);
  });
  test('a wheel notch about 12%, up = nearer, one event never more than 35%', () => {
    expect(wheelStep(-100)).toBeGreaterThan(1.1);
    expect(wheelStep(-100)).toBeLessThan(1.16);
    expect(wheelStep(100)).toBeLessThan(0.92);
    expect(wheelStep(-5000)).toBeCloseTo(1.35);
    expect(wheelStep(5000)).toBeCloseTo(1 / 1.35);
    expect(wheelStep(-3, 1)).toBeGreaterThan(1.1); // lines
    expect(wheelStep(-4, 0, true)).toBeGreaterThan(wheelStep(-4, 0, false)); // a pinch is stronger per unit
  });
  test('a pinch follows the span of the fingers, and a first span too small to trust does nothing', () => {
    expect(pinchFactor(200, 100)).toBe(2);
    expect(pinchFactor(50, 100)).toBe(0.5);
    expect(pinchFactor(10000, 100)).toBe(4);
    expect(pinchFactor(50, 3)).toBe(1);
    expect(KEY_STEP).toBeGreaterThan(1);
  });
  test('the view leans ahead of a walker along the heading, and not at all standing', () => {
    expect(aheadOffset(0, 0, false)).toBeNull();
    expect(aheadOffset(0, 5, false)).toBeNull();
    const east = aheadOffset(0, 5, true, 5);          // heading 0 = +x
    expect(east.x).toBeGreaterThan(1.5);
    expect(Math.abs(east.z)).toBeLessThan(1e-9);
    const north = aheadOffset(Math.PI / 2, 5, true, 5); // heading π/2 = −z
    expect(north.z).toBeLessThan(-1.5);
    expect(aheadOffset(0, 2.5, true, 5).x).toBeCloseTo(east.x / 2);
  });
  test('every graphics level gives limits that contain the default, and a lower level never sees farther', () => {
    const { low, medium, high } = { low: 'low', medium: 'medium', high: 'high' };
    const lim = q => { const prev = Settings.get('quality'); Settings.set('quality', q); const r = Settings.qualityProfile(); Settings.set('quality', prev); return r; };
    for (const q of [low, medium, high]) {
      const p = lim(q);
      expect(p.zoomOut).toBeLessThanOrEqual(Settings.DEFAULTS.viewZoom);
      expect(p.zoomIn).toBeGreaterThan(1);
    }
    expect(lim(low).zoomOut).toBeGreaterThanOrEqual(lim(high).zoomOut);
  });
});
