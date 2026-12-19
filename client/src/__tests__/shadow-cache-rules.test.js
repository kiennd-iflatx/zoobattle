/** When the cached shadows of the still world can be reused (engine/shadow-cache.js). */
import { marginTexels, keepShadowBox, staticShadowStale, casterSignature } from '../engine/shadow-cache-rules.js';

describe('marginTexels', () => {
  test('whole texels covering the margin, the texel size unchanged', () => {
    expect(marginTexels(1024, 25, 3)).toBe(62);   // 3 m / (50/1024 m) = 61.4 → 62
    expect(marginTexels(2048, 25, 3)).toBe(123);
    const extra = marginTexels(1024, 25, 3), half = 25 + extra * (50 / 1024);
    expect(2 * half / (1024 + 2 * extra)).toBeCloseTo(50 / 1024, 12);
    expect(half - 25).toBeGreaterThanOrEqual(3);
  });
  test('no shadows or no margin: nothing added', () => {
    expect(marginTexels(0, 25, 3)).toBe(0);
    expect(marginTexels(1024, 25, 0)).toBe(0);
  });
});

describe('keepShadowBox', () => {
  const axes = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }];
  const at = (x, y, z) => ({ x, y, z });
  test('stays while the ideal centre is within the margin on every light axis', () => {
    expect(keepShadowBox(at(0, 0, 0), at(2.9, -2.9, 1), axes, true, 3)).toBe(true);
    expect(keepShadowBox(at(0, 0, 0), at(3.1, 0, 0), axes, true, 3)).toBe(false);
    expect(keepShadowBox(at(0, 0, 0), at(0, 0, -3.1), axes, true, 3)).toBe(false);
  });
  test('moves on the first frame, when the sun turned, or without a margin', () => {
    expect(keepShadowBox(null, at(0, 0, 0), axes, true, 3)).toBe(false);
    expect(keepShadowBox(at(0, 0, 0), at(0.1, 0, 0), axes, false, 3)).toBe(false);
    expect(keepShadowBox(at(0, 0, 0), at(0.1, 0, 0), axes, true, 0)).toBe(false);
  });
  test('measured along the light axes, not the world ones', () => {
    const s = Math.SQRT1_2, tilted = [{ x: s, y: 0, z: s }, { x: 0, y: 1, z: 0 }, { x: -s, y: 0, z: s }];
    expect(keepShadowBox(at(0, 0, 0), at(2.5, 0, 2.5), tilted, true, 3)).toBe(false); // 3.54 m along the first axis
    expect(keepShadowBox(at(0, 0, 0), at(2, 0, 2), tilted, true, 3)).toBe(true);      // 2.83 m
  });
});

describe('staticShadowStale', () => {
  const map = {};
  const base = () => ({ map, w: 1148, h: 1148, box: [-28, 28, 28, -28, 1, 120], light: [-18, 40, -6], target: [0, 0, 0], sig: '3:42' });
  test('the same state reuses the cached depth', () => {
    expect(staticShadowStale(base(), base())).toBe(null);
    expect(staticShadowStale(base(), { ...base(), light: [-18 + 1e-7, 40, -6] })).toBe(null);
  });
  test('first frame, a new map, another size or box', () => {
    expect(staticShadowStale(null, base())).toBe('first');
    expect(staticShadowStale(base(), { ...base(), map: {} })).toBe('map');
    expect(staticShadowStale(base(), { ...base(), map: null })).toBe('map');
    expect(staticShadowStale(base(), { ...base(), w: 2294, h: 2294 })).toBe('size');
    expect(staticShadowStale(base(), { ...base(), box: [-28, 28, 28, -28, 30, 60] })).toBe('box'); // Đua Mây's focus
  });
  test('the box stepped or the sun turned: the light or its target moved', () => {
    expect(staticShadowStale(base(), { ...base(), light: [-15, 40, -6], target: [3, 0, 0] })).toBe('moved');
    expect(staticShadowStale(base(), { ...base(), light: [-17, 41, -6] })).toBe('moved');
  });
  test('a still caster came, went, was hidden or moved', () => {
    expect(staticShadowStale(base(), { ...base(), sig: '4:99' })).toBe('scene');
  });
});

describe('casterSignature', () => {
  const m = (id, x = 0) => ({ id, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1] } });
  test('changes with the set shown and with a parent moving or turning them', () => {
    const a = m(1), b = m(2), c = m(3);
    const s = casterSignature([a, b, c]);
    expect(casterSignature([a, b, c])).toBe(s);
    expect(casterSignature([a, c])).not.toBe(s);
    expect(casterSignature([a, b, c, m(4)])).not.toBe(s);
    expect(casterSignature([a, b, m(3, 0.5)])).not.toBe(s);
    const turned = m(3); turned.matrixWorld.elements[0] = 0; turned.matrixWorld.elements[2] = -1; turned.matrixWorld.elements[8] = 1; turned.matrixWorld.elements[10] = 0;
    expect(casterSignature([a, b, turned])).not.toBe(s); // a gate swung on its hinge
    expect(casterSignature([])).toBe('0:0');
  });
});
