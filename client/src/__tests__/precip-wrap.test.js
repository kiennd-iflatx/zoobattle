import { wrapNear } from '../game/precip-wrap.js';

describe('wrapNear (weather drops stay in the world)', () => {
  test('a drop inside the box does not move when the centre moves a little', () => {
    expect(wrapNear(10, 0, 46)).toBe(10);
    expect(wrapNear(10, 5, 46)).toBe(10); // player walked 5 m: the drop stays where it was
  });
  test('a drop left behind comes back in at the far side', () => {
    expect(wrapNear(-20, 10, 46)).toBeCloseTo(26); // -20 is 30 m behind: wraps 46 m ahead
  });
  test('a far teleport brings every drop into the box', () => {
    for (const v of [-500, -23, 0, 22.9, 400]) {
      const w = wrapNear(v, 120, 46);
      expect(w).toBeGreaterThanOrEqual(97);
      expect(w).toBeLessThan(143);
    }
  });
});
