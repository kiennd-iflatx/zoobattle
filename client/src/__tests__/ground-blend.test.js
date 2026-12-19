/**
 * Ground blend: two grounds meet in a stepped band, never across paving; grounds that do not mix
 * (snow, the aquarium floor) stay pure colours.
 */
const { blendGround, mixHex, SUB } = require('../game/ground-blend.js');

const GRASS = 0x5a8a34, SAND = 0xc49a45, SNOW = 0xaec4d4;
const W = 40, H = 10;
const tilesOf = (res, gx1, gx2) => {
  const out = new Set();
  for (let tz = 0; tz < res.rows; tz++) for (let tx = gx1 * SUB; tx < gx2 * SUB; tx++) out.add(res.color[tz * res.cols + tx]);
  return out;
};

describe('blendGround', () => {
  test('a grass/sand border steps through mixed colours, the middle of each side stays pure', () => {
    const res = blendGround({ W, H, grounds: [{ color: GRASS, mix: true }, { color: SAND, mix: true }], groundAt: gx => (gx < 20 ? 0 : 1) });
    expect(res.cols).toBe(W * SUB);
    expect(tilesOf(res, 0, 10)).toEqual(new Set([GRASS]));
    expect(tilesOf(res, 30, 40)).toEqual(new Set([SAND]));
    const band = tilesOf(res, 16, 24);
    expect(band.has(mixHex(GRASS, SAND, 0.5))).toBe(true);
    expect(band.has(mixHex(GRASS, SAND, 0.25))).toBe(true);
  });

  test('grounds that do not mix only dither between the two pure colours', () => {
    const res = blendGround({ W, H, grounds: [{ color: GRASS, mix: true }, { color: SNOW, mix: false }], groundAt: gx => (gx < 20 ? 0 : 1) });
    expect(tilesOf(res, 0, W)).toEqual(new Set([GRASS, SNOW]));
    const band = tilesOf(res, 17, 23);
    expect(band.has(GRASS) && band.has(SNOW)).toBe(true);
  });

  test('a path between two grounds keeps both edges hard', () => {
    const res = blendGround({
      W, H, grounds: [{ color: GRASS, mix: true }, { color: SAND, mix: true }],
      groundAt: gx => (gx < 20 ? 0 : 1), isPath: gx => gx >= 18 && gx < 22,
    });
    expect(tilesOf(res, 0, 18)).toEqual(new Set([GRASS]));
    expect(tilesOf(res, 22, 40)).toEqual(new Set([SAND]));
  });

  test('the same map gives the same tiles every time', () => {
    const o = { W, H, grounds: [{ color: GRASS, mix: true }, { color: SAND, mix: true }], groundAt: gx => (gx < 20 ? 0 : 1) };
    expect(Array.from(blendGround(o).color)).toEqual(Array.from(blendGround(o).color));
  });
});
