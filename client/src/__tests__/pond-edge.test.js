/** At the fishing seat the player stands 0.2 m from the pond, inside the margin the walker's radius adds: a step on from there must stop
 *  smoothly at the edge (never "walk into the water, then the server pulls back"). */
import { obstDepth, stuckStep } from '../game/nav.js';

const R = 0.36;
const water = [{ rect: [4.6, -49.2, 22.6, -47], water: true }, { rect: [4.6, -54, 26.6, -51.2], water: true }]; // (the pond's two sides of the jetty, in world metres)
const seat = { x: 20, z: -49.4 }; // 0.2 m from the south bank water: inside its margin

describe('standing inside a blocker\'s margin', () => {
  test('the seat is inside the margin of the water, not in the water', () => {
    expect(obstDepth(water, seat.x, seat.z, R)).toBeGreaterThan(0);
    expect(obstDepth(water, seat.x, seat.z, 0)).toBe(0);
  });
  test('a step into the water goes nowhere nearer; a step away or along the bank is free', () => {
    const into = stuckStep(water, seat.x, seat.z, 0, 0.5, R);
    expect(into.z).toBeCloseTo(seat.z, 6);
    const away = stuckStep(water, seat.x, seat.z, 0, -0.3, R);
    expect(away.z).toBeCloseTo(seat.z - 0.3, 6);
    const along = stuckStep(water, seat.x, seat.z, 0.3, 0.3, R); // (sliding: the part along the bank goes on)
    expect(along.x).toBeCloseTo(seat.x + 0.3, 6);
    expect(along.z).toBeCloseTo(seat.z, 6);
  });
  test('walking in small steps toward the water never gets deeper than where it started', () => {
    let p = { ...seat };
    const d0 = obstDepth(water, p.x, p.z, R);
    for (let i = 0; i < 40; i++) { p = stuckStep(water, p.x, p.z, 0.02, 0.1, R); expect(obstDepth(water, p.x, p.z, R)).toBeLessThanOrEqual(d0 + 1e-6); }
    expect(obstDepth(water, p.x, p.z, 0)).toBe(0); // never inside the water itself (what the server refuses)
  });
  test('round blockers too', () => {
    const post = [{ x: 0, z: 0, r: 0.3 }];
    const p = { x: 0.5, z: 0 }; // 0.2 m from the post's edge, the walker's radius 0.36 reaches into it
    expect(obstDepth(post, p.x, p.z, R)).toBeGreaterThan(0);
    expect(stuckStep(post, p.x, p.z, -0.2, 0, R).x).toBeCloseTo(0.5, 6);
    expect(stuckStep(post, p.x, p.z, 0.2, 0, R).x).toBeCloseTo(0.7, 6);
  });
});
