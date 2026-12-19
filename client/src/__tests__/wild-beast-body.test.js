/** Thú Hoang's body: it faces where it aims (+x model axis), and its body never sinks under the ground (a flier keeps its hover). */
import { headingOf, underMiddle, groundClamp, MIN_Y } from '../game/wild-beast/beast-math.js';

describe('Thú Hoang body maths', () => {
  it('a model whose nose is +x, turned by headingOf(f), points along (cos f, sin f) of the x–z plane', () => {
    for (const f of [0, 0.7, Math.PI / 2, 2.4, -1.3, Math.PI]) {
      const r = headingOf(f), nose = { x: Math.cos(r), z: -Math.sin(r) }; // (rotation about y takes +x to (cos r, -sin r))
      expect(nose.x).toBeCloseTo(Math.cos(f), 9);
      expect(nose.z).toBeCloseTo(Math.sin(f), 9);
    }
    expect(headingOf(Math.PI / 2)).toBeCloseTo(-Math.PI / 2, 9); // (the old code's π/2 − f was 90° off)
  });
  const rig = { len0: 8, h0: 4, wid0: 3, gs: 1 };
  it('a leaning body is held over the ground, whatever the lean', () => {
    for (const [p, r] of [[0, 0], [0.4, 0], [-0.4, 0], [0.3, 1.2], [0, 1.35], [-0.8, -1.2]]) {
      const y = groundClamp(rig, 0, p, r);
      expect(y - underMiddle(4, 2, 1.5, p, r)).toBeGreaterThanOrEqual(MIN_Y - 1e-9);
    }
  });
  it('a flier that hovers high keeps its hover; one that leans too low is lifted', () => {
    expect(groundClamp(rig, 6, 0.1, 0)).toBe(6);           // wants to be at 6 m: stays
    expect(groundClamp(rig, 0.5, 0.5, 0)).toBeGreaterThan(0.5); // a nod of 0.5 rad of an 8 m body would sink it: raised
    expect(groundClamp({ ...rig, gs: 1.2 }, 0, 0, 0)).toBeCloseTo(MIN_Y + 2.4, 9);
  });
});
