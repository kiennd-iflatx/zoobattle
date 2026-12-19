/** Which size of a pack icon the device loads, and that every variant the picker can name exists on disk. */
import fs from 'fs';
import path from 'path';
import { pickVariant, cssSizeOf, sheetPx, spriteStyle, SMALL_VARIANTS, BIG_VARIANTS } from '../ui-packs/icon-size.js';

const DIR = path.join(__dirname, '..', 'ui-packs', 'v1', 'icons');

describe('pickVariant', () => {
  test('desktop DPR 1: the smallest file that covers the box', () => {
    expect(pickVariant(96, 40, 1)).toBe(48);
    expect(pickVariant(96, 28, 1)).toBe(32);
    expect(pickVariant(96, 64, 1)).toBe(64);
  });
  test('phones (DPR 1.5, 2, 2.625, 3) never get less than the box needs', () => {
    for (const dpr of [1.5, 2, 2.625, 3]) {
      const v = pickVariant(96, 40, dpr);
      expect(v === 0 || v >= Math.ceil(40 * dpr)).toBe(true);
    }
    expect(pickVariant(96, 40, 2)).toBe(0);
  });
  test('bigger than the master or a bad DPR: the master / DPR 1', () => {
    expect(pickVariant(96, 200, 1)).toBe(0);
    expect(pickVariant(96, 40, NaN)).toBe(48);
    expect(pickVariant(96, 40, 0)).toBe(48);
  });
  test('Space ring art', () => {
    expect(pickVariant(256, cssSizeOf('space-normal'), 1)).toBe(128);
    expect(pickVariant(256, cssSizeOf('space-normal'), 1.5)).toBe(192);
    expect(pickVariant(256, cssSizeOf('space-normal'), 3)).toBe(0);
  });
  test('act pictures are drawn bigger', () => {
    expect(cssSizeOf('act-pen')).toBeGreaterThan(cssSizeOf('bag'));
  });
});

describe('variants on disk', () => {
  const masters = fs.readdirSync(DIR).filter(f => f.endsWith('.webp'));
  test('every master has all its variants', () => {
    for (const f of masters) {
      const list = /^space-/.test(f) ? BIG_VARIANTS : SMALL_VARIANTS;
      for (const px of list) expect(fs.existsSync(path.join(DIR, String(px), f))).toBe(true);
    }
  });
  test('no variant is heavier than 12 KB', () => {
    for (const d of [...SMALL_VARIANTS, ...BIG_VARIANTS]) {
      for (const f of fs.readdirSync(path.join(DIR, String(d)))) expect(fs.statSync(path.join(DIR, String(d), f)).size).toBeLessThan(12000);
    }
  });
});

describe('sprite sheets', () => {
  const map = JSON.parse(fs.readFileSync(path.join(DIR, 'sheets', 'map.json'), 'utf8'));
  test('sheet size follows the device', () => {
    expect(sheetPx(40, 1)).toBe(48);
    expect(sheetPx(40, 3)).toBe(96);
  });
  test('every small icon is on every sheet, no act or space art', () => {
    const smalls = fs.readdirSync(DIR).filter(f => f.endsWith('.webp') && !/^(act|space)-/.test(f)).map(f => f.slice(0, -5));
    for (const px of ['32', '48', '64', '96']) {
      expect(fs.existsSync(path.join(DIR, 'sheets', px + '.webp'))).toBe(true);
      expect(Object.keys(map[px].items).sort()).toEqual(smalls.sort());
    }
  });
  test('spriteStyle: cell fills the box, gutters stay outside', () => {
    const st = spriteStyle(map['48'], 48, 'bag');
    expect(parseFloat(st.size)).toBeCloseTo((map['48'].w / 48) * 100, 2);
    expect(st.pos).toMatch(/^[\d.]+% [\d.]+%$/);
    expect(spriteStyle(map['48'], 48, 'act-clap')).toBeNull();
  });
});
