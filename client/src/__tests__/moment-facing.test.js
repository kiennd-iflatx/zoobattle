import { facing, turnToward } from '../game/moment/facing.js';

// The model's forward axis is +x turned by rotation.y = heading: forward = (cos h, -sin h).
const fwd = h => [Math.cos(h), -Math.sin(h)];

describe('moment walkers face their way', () => {
  test.each([[1, 0], [0, 1], [-1, 0], [0, -1], [3, 4], [-2, 5]])('step (%p,%p) goes where the model looks', (dx, dz) => {
    const [fx, fz] = fwd(facing(2, 3, 2 + dx, 3 + dz, 0));
    const n = Math.hypot(dx, dz);
    expect(fx).toBeCloseTo(dx / n, 6);
    expect(fz).toBeCloseTo(dz / n, 6);
  });
  test('a tiny step keeps the heading', () => { expect(facing(0, 0, 0.001, 0, 1.2)).toBe(1.2); });
  test('turns the short way', () => { expect(turnToward(3.0, -3.0, 0.5)).toBeGreaterThan(3.0); });
});
