import { boxRect, pickByRect } from '../game/linh-pen/screen-pick.js';

const ortho = (x, y) => ({ x: x * 10, y: y * 10, ok: true });

describe('screen-pick', () => {
  test('boxRect spans the projected corners', () => {
    const r = boxRect({ x: 0, y: 0, z: 0 }, { x: 2, y: 3, z: 1 }, (x, y) => ortho(x, y));
    expect(r).toEqual({ x0: 0, y0: 0, x1: 20, y1: 30 });
  });
  test('boxRect skips corners behind the camera, null when all are', () => {
    expect(boxRect({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }, () => ({ x: 0, y: 0, ok: false }))).toBeNull();
    const r = boxRect({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }, (x, y, z) => ({ ...ortho(x, y), ok: z === 0 }));
    expect(r).toEqual({ x0: 0, y0: 0, x1: 10, y1: 10 });
  });
  test('pickByRect: inside, padded edge, outside', () => {
    const items = [{ id: 'a', rect: { x0: 100, y0: 100, x1: 200, y1: 300 }, dist: 5 }];
    expect(pickByRect(items, 150, 150)).toBe('a');
    expect(pickByRect(items, 90, 310, 12)).toBe('a');
    expect(pickByRect(items, 80, 150, 12)).toBeNull();
    expect(pickByRect([], 1, 1)).toBeNull();
  });
  test('pickByRect: overlapping boxes, the one centred nearest the finger wins; equal, the nearer to the camera', () => {
    const items = [{ id: 'a', rect: { x0: 0, y0: 0, x1: 100, y1: 100 }, dist: 9 }, { id: 'b', rect: { x0: 50, y0: 50, x1: 150, y1: 150 }, dist: 4 }];
    expect(pickByRect(items, 60, 60)).toBe('a');
    expect(pickByRect(items, 90, 90)).toBe('b');
    expect(pickByRect(items, 10, 10)).toBe('a');
    expect(pickByRect(items, 75, 75)).toBe('b');
  });
  test('pickByRect: a beast whose meshes the ray strikes beats a box that only holds the point; the nearest strike wins', () => {
    const big = { id: 'big', rect: { x0: 0, y0: 0, x1: 300, y1: 300 }, dist: 1 };
    expect(pickByRect([big, { id: 'small', rect: { x0: 100, y0: 100, x1: 140, y1: 140 }, dist: 8, hit: 7 }], 120, 120)).toBe('small');
    expect(pickByRect([{ id: 'f', rect: null, dist: 8, hit: 9 }, { id: 'n', rect: null, dist: 8, hit: 3 }], 5, 5)).toBe('n');
  });
});
