/**
 * Kiểu tóc (client/src/game/hair-styles.js + wear.js dressLook): every style in game-data has boxes and the
 * other way round, every box stays small and near the head, a hat leaves nothing poking through, the look
 * key tells styles / colours / hats apart, and a chosen hair repaints the look.
 */
jest.mock('../engine/kit.js', () => ({ B: jest.fn() }));

const gameData = require('../../../shared/game-data');
const { HAIR_COLOURS, HAIR_RANDOM } = require('../../../shared/config');
const { B } = require('../engine/kit.js');
const { HAIR_STYLES, STREAKS, hairBoxes, hairKey, hairTop, hairLook, shade, styleOf } = require('../game/hair-styles.js');
const { dressLook } = require('../game/wear.js');

const base = { shirt: 1, pants: 2, hair: 0x4a2a12 };
const drawn = (look, dy = 0) => { B.mockClear(); hairBoxes({}, look, dy); return B.mock.calls.map(c => c.slice(0, 7)); };

describe('the styles', () => {
  it('game-data and the box table name the same styles; 12 plain and 15 wacky ones, about half of those free', () => {
    expect(Object.keys(HAIR_STYLES).sort()).toEqual(Object.keys(gameData.hair.styles).sort());
    expect(Object.keys(HAIR_STYLES)).toHaveLength(27);
    const wacky = Object.keys(HAIR_STYLES).slice(12), free = wacky.filter(id => gameData.hair.styles[id].price === 0).length;
    expect(free).toBeGreaterThanOrEqual(6); expect(free).toBeLessThanOrEqual(9);
  });

  it('every box is chunky and sits on or around the head (the head cube is x ±0.26, y 1.26-1.78, z ±0.26)', () => {
    for (const [id, st] of Object.entries(HAIR_STYLES)) {
      expect(st.boxes.length).toBeGreaterThan(0);
      for (const [w, h, d, x, y, z, tone] of st.boxes) {
        expect([w, h, d].every(v => v >= 0.01 && v <= 0.95)).toBe(true); // (the afro is the widest)
        expect(Math.abs(x)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(z)).toBeLessThanOrEqual(0.5);
        expect(y).toBeGreaterThan(0.6); // (the seaweed hangs lowest)
        expect(y + h).toBeLessThanOrEqual(2.4); // (the tall flat-top)
        expect(tone === undefined || tone === 1 || tone === -1 || (Number.isInteger(tone) && tone > 1 && tone <= 0xffffff)).toBe(true); // a shade or a colour of its own
      }
      // Nothing sits in front of the face below the brows (y 1.7): the painted face must show
      if (Object.keys(HAIR_STYLES).indexOf(id) >= 12) for (const [, h, d, x, y] of st.boxes) if (x > 0.2 && y < 1.68) expect(`${id}:${y + h <= 1.62 || d <= 0.12}`).toBe(`${id}:true`);
      expect(`${id}:${hairTop({ ...base, hairStyle: id })}`).toMatch(/:\d/);
    }
  });

  it('the old two shapes stay as they were: short and long', () => {
    expect(styleOf({ ...base })).toBe('short');
    expect(styleOf({ ...base, longHair: true })).toBe('long');
    // The crown is the pixel shell round the head (person-skin.js); its top stays where the old crown's was (1.87)
    expect(drawn({ ...base })).toEqual([[0.57, 0.57, 0.57, 0x4a2a12, -0.01, 1.3, 0], [0.17, 0.36, 0.56, 0x4a2a12, -0.2, 1.36, 0]]);
    expect(hairTop({ ...base })).toBeCloseTo(1.87, 6);
    expect(drawn({ ...base, longHair: true })[1]).toEqual([0.14, 0.75, 0.56, 0x4a2a12, -0.27, 0.95, 0]); // down past the shoulders
    expect(styleOf({ ...base, hairStyle: 'nope' })).toBe('short'); // an unknown id falls back
  });

  it('a style is drawn in the hair colour, ties and links one shade apart, and dy lowers it', () => {
    const boxes = drawn({ ...base, hairStyle: 'ponytail' });
    expect(boxes.some(b => b[3] === 0x4a2a12)).toBe(true);
    expect(boxes.some(b => b[3] === shade(0x4a2a12, -1))).toBe(true);
    expect(shade(0x808080, 1)).toBeGreaterThan(0x808080);
    expect(shade(0x808080, -1)).toBeLessThan(0x808080);
    const low = drawn({ ...base, hairStyle: 'ponytail' }, 1.26);
    low.forEach((b, i) => expect(b[5]).toBeCloseTo(boxes[i][5] - 1.26, 6));
  });
});

describe('under a hat', () => {
  it('nothing starts above the hat band, the crown stays; tall styles come down to the hat', () => {
    for (const id of Object.keys(HAIR_STYLES)) {
      const open = hairTop({ ...base, hairStyle: id });
      for (const hat of [{ cap: 0xc8322f }, { hatOn: true }]) {
        const look = { ...base, hairStyle: id, ...hat };
        for (const b of drawn(look)) expect(b[5]).toBeLessThan(1.76);
        expect(hairTop(look)).toBeLessThanOrEqual(open);
        expect(hairTop(look)).toBeLessThanOrEqual(1.88); // under the hat's top (cap 1.76 + 0.12)
      }
    }
    expect(hairTop({ ...base, hairStyle: 'bun' })).toBeGreaterThan(2);
    expect(hairTop({ ...base, hairStyle: 'bun', cap: 1 })).toBeLessThanOrEqual(1.87);
  });

  it('big hair squashes under a hat: the afro stays round the head but stops at the brim', () => {
    for (const id of ['afro', 'tallbuzz', 'flame', 'nest', 'softserve']) {
      expect(hairTop({ ...base, hairStyle: id })).toBeGreaterThan(2.05);
      const boxes = drawn({ ...base, hairStyle: id, cap: 1 }).slice(1); // past the shell
      for (const b of boxes) expect(b[5] + b[1]).toBeLessThanOrEqual(1.76 + 1e-9);
    }
    // the afro keeps its puff round the sides under the hat
    expect(drawn({ ...base, hairStyle: 'afro', cap: 1 }).some(b => b[2] >= 0.85)).toBe(true);
  });

  it('the cache key follows the style, the colour and the hat', () => {
    const keys = new Set();
    for (const id of Object.keys(HAIR_STYLES)) for (const hair of [0x111111, 0x222222]) for (const cap of [0, 1]) keys.add(hairKey({ ...base, hairStyle: id, hair, cap }));
    expect(keys.size).toBe(27 * 2 * 2);
    expect(hairKey({ ...base })).toBe(hairKey({ ...base, hairStyle: 'short' }));
    expect(hairKey({ ...base, longHair: true })).toBe(hairKey({ ...base, hairStyle: 'long' }));
    expect(hairKey({ ...base, cap: 5 })).toBe(hairKey({ ...base, hatOn: true })); // both hide the same boxes
  });
});

describe('a chosen hair on a look (dressLook)', () => {
  it('sets the style, the colour and long hair; null leaves the character as it is', () => {
    expect(dressLook(base, null, null)).toBe(base);
    expect(dressLook(base, {}, { style: null, colour: null })).toBe(base);
    const l = dressLook({ ...base, longHair: true }, {}, { style: 'buzz', colour: 'rose' });
    expect(l).toMatchObject({ hairStyle: 'buzz', hair: HAIR_COLOURS.rose, longHair: false });
    expect(dressLook(base, {}, { style: 'bob', colour: null })).toMatchObject({ hairStyle: 'bob', longHair: true, hair: base.hair });
    expect(dressLook(base, {}, { style: 'nope', colour: 'nope' })).toBe(base);
    expect(hairLook({ style: 'curly' }, HAIR_COLOURS)).toEqual({ hairStyle: 'curly', longHair: false });
  });

  it('a worn hat marks the look (hatOn) and clothes still repaint', () => {
    const hat = Object.keys(gameData.items).find(id => gameData.items[id].slot === 'hat');
    const l = dressLook(base, { hat, body: null }, { style: 'spiky', colour: null });
    expect(l.hatOn).toBe(true);
    expect(l.hairStyle).toBe('spiky');
    expect(base.hatOn).toBeUndefined(); // the base look is never changed
  });
});

describe('random people', () => {
  it('the pool has the natural browns and a few soft colours', () => {
    // the Xa Xỉ colours (gold, platinum, emerald: game-data `gate`) are never on random people
    expect(HAIR_RANDOM.length).toBe(6 + 18);
    expect(Object.keys(HAIR_COLOURS)).toHaveLength(21);
  });
  it('the striped colours exist and only they are painted in their own colours', () => {
    expect(Object.keys(STREAKS).every(id => HAIR_COLOURS[id] !== undefined)).toBe(true);
    for (const st of Object.values(STREAKS)) expect(st.colours.length).toBeGreaterThan(1);
  });
});
