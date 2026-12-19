/** Where the "Dưới chân" looks stand: on the ground under the person on foot, under the mount while riding. */
import { feetPlacement, FOOT_R, FEET_LIFT, LOOK_FLOOR } from '../game/flair/feet-place.js';
import { groundUnder, PAVING_TOP } from '../game/ground-under.js';

describe('feetPlacement', () => {
  test('bag preview (no ground given): at the person, size 1', () => {
    expect(feetPlacement({ x: 3, y: 0.2, z: 4 }, null)).toEqual({ x: 3, y: 0.2, z: 4, s: 1 });
  });
  test('on foot in the world: on the ground, not at the body, which bobs with every stride', () => {
    for (const bob of [0, 0.03, 0.06]) {
      expect(feetPlacement({ x: 3, y: bob, z: 4 }, null, 0, FEET_LIFT)).toEqual({ x: 3, y: FEET_LIFT, z: 4, s: 1 });
    }
  });
  test('riding: the ground under the middle of the mount, not the seat', () => {
    const f = feetPlacement({ x: 3, y: 2.1, z: 4 }, { x: 3.5, y: 0, z: 4.2, r: 1.6 });
    expect(f).toEqual({ x: 3.5, y: 0, z: 4.2, s: 1.6 / FOOT_R });
    expect(feetPlacement({ x: 3, y: 2.1, z: 4 }, { x: 3.5, y: 0, z: 4.2, r: 1.6 }, 0, FEET_LIFT).y).toBe(FEET_LIFT);
  });
  test('a small mount never shrinks the look below its walking size', () => {
    expect(feetPlacement({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0, r: 0.5 }).s).toBe(1);
  });
  test('the lowest ground part of a look clears the paving stones and the Làng floor tiles', () => {
    expect(FEET_LIFT + LOOK_FLOOR).toBeGreaterThan(PAVING_TOP);
    expect(FEET_LIFT + LOOK_FLOOR).toBeGreaterThan(0.059);
  });
});

describe('groundUnder', () => {
  const flat = { lifts: [], liftAt: () => 0 };
  const at = (y, extra) => ({ g: { position: { x: 1, y, z: 2 } }, ...extra });
  test('the local player: its groundY, whatever its body does', () => {
    expect(groundUnder(flat, at(0.06, { groundY: 0 }))).toBe(0);
  });
  test('other people: their space', () => {
    expect(groundUnder(flat, at(0.05, { sp: { y: 0.3 } }))).toBe(0.3);
  });
  test('the stage floor and stairs come on top', () => {
    const stage = { lifts: [() => 1.2], liftAt: () => 1.2 };
    expect(groundUnder(stage, at(1.25, { groundY: 0 }))).toBeCloseTo(1.2);
  });
  test('nothing known: the body itself', () => {
    expect(groundUnder(null, at(0.4))).toBe(0.4);
  });
});
