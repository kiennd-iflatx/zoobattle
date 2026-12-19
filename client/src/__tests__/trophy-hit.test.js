/** The tap on a yard trophy is found by the finger's ray against the trophy's own box, not by the ground point. */
import { rayBoxDist, pickBoxes, boxOfTrophy } from '../game/trophy/hit.js';

const box = boxOfTrophy({ x: 0, z: 0 }, 1.5);
// a camera high up and to the south looking down at the cup at about 50 degrees
const from = { x: 0, y: 10, z: 8 };
const dirTo = (x, y, z) => { const d = { x: x - from.x, y: y - from.y, z: z - from.z }, n = Math.hypot(d.x, d.y, d.z); return { x: d.x / n, y: d.y / n, z: d.z / n }; };

describe('trophy tap by box', () => {
  test('a tap on the top of a tall cup counts (its ground point is far from the foot)', () => {
    const dir = dirTo(0, 1.4, 0);
    expect(rayBoxDist(from, dir, box)).toBeGreaterThan(0);
    // the same ray meets the ground well past the 1.1 m of the old rule
    const t = -from.y / dir.y;
    expect(Math.hypot(from.x + dir.x * t, from.z + dir.z * t - 0)).toBeGreaterThan(1.1);
  });
  test('a tap on the foot counts; a tap beside it or over it does not', () => {
    expect(rayBoxDist(from, dirTo(0, 0.1, 0), box)).not.toBeNull();
    expect(rayBoxDist(from, dirTo(2.5, 0.5, 0), box)).toBeNull();
    expect(rayBoxDist(from, dirTo(0, 3, 0), box)).toBeNull();
  });
  test('the nearest box wins, nothing is picked on a miss', () => {
    const boxes = [{ id: 'far', box: boxOfTrophy({ x: 0, z: -3 }, 1.5) }, { id: 'near', box: box }];
    expect(pickBoxes(from, dirTo(0, 0.8, 0), boxes)).toBe('near');
    expect(pickBoxes(from, dirTo(9, 0.8, 0), boxes)).toBeNull();
  });
});
