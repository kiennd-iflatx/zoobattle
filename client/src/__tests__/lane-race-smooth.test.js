import { spring, springAngle, springYaw, bracket } from '../game/lane-race/smooth.js';

describe('lane race smoothing', () => {
  test('spring never overshoots and settles', () => {
    const st = { x: 0, v: 0 };
    let max = 0;
    for (let i = 0; i < 300; i++) { spring(st, 1, 12, 1 / 60); max = Math.max(max, st.x); }
    expect(max).toBeLessThanOrEqual(1 + 1e-9);
    expect(st.x).toBeCloseTo(1, 3);
  });
  test('spring starts with a velocity that ramps (no step)', () => {
    const st = { x: 0, v: 0 };
    spring(st, 1, 12, 1 / 60);
    expect(st.v).toBeLessThan(3);
  });
  test('spring is the same in one big step and many small ones', () => {
    const a = { x: 0, v: 0 }, b = { x: 0, v: 0 };
    spring(a, 1, 8, 0.2);
    for (let i = 0; i < 20; i++) spring(b, 1, 8, 0.01);
    expect(a.x).toBeCloseTo(b.x, 6);
  });
  test('angle spring turns the short way; yaw rate is limited', () => {
    const st = { x: 3.0, v: 0 };
    for (let i = 0; i < 200; i++) springAngle(st, -3.0, 10, 1 / 60);
    expect(Math.abs(Math.atan2(Math.sin(st.x + 3), Math.cos(st.x + 3)))).toBeLessThan(0.01);
    const y = { x: 0, v: 0 };
    let worst = 0;
    for (let i = 0; i < 60; i++) { springYaw(y, 2, 10, 1.2, 1 / 60); worst = Math.max(worst, Math.abs(y.v)); }
    expect(worst).toBeLessThanOrEqual(1.2 + 1e-9);
  });
  test('bracket finds the two samples round a time', () => {
    const S = [{ t: 1 }, { t: 1.1 }, { t: 1.2 }];
    const r = bracket(S, 1.15);
    expect(r.a).toBe(S[1]); expect(r.b).toBe(S[2]); expect(r.k).toBeCloseTo(0.5, 6);
    expect(bracket(S, 0.5).a).toBe(S[0]);
    const o = bracket(S, 2);
    expect(o.a).toBe(S[2]); expect(o.over).toBe(0.25);
    expect(bracket([], 1)).toBeNull();
  });
});
