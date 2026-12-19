/**
 * Feelings (game/feelings.js): the names, the sticker sets and where each picture is in the one atlas image.
 */
import fs from 'fs';
import path from 'path';
import { FEELINGS, SHEETS, ATLAS, CELLS, ROWS, slotOf, setOfLook, genericCell } from '../game/feelings.js';
import { CHARACTERS } from '../game/characters/character-model.js';

describe('feelings', () => {
  test('every sheet names real feelings, once each', () => {
    for (const [set, ids] of Object.entries(SHEETS)) {
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect([set, FEELINGS.includes(id)]).toEqual([set, true]);
    }
    expect(new Set(FEELINGS).size).toBe(FEELINGS.length);
  });

  test('a sheet belongs to a character of the game; its set is the one a person of that character shows', () => {
    for (const set of Object.keys(SHEETS)) expect(CHARACTERS[set]).toBeTruthy();
    expect(setOfLook({ character: 'nana' })).toBe('nana');
    expect(setOfLook({ character: 'hero' })).toBe('generic');
    expect(setOfLook(undefined)).toBe('generic');
  });

  test('every cell is a different place in the atlas, inside it', () => {
    const seen = new Set();
    const put = s => { expect(s).toBeTruthy(); expect(s.col).toBeLessThan(ATLAS.cols); expect(s.row).toBeLessThan(ROWS); seen.add(s.row * ATLAS.cols + s.col); };
    for (const [set, ids] of Object.entries(SHEETS)) for (const id of ids) put(slotOf(set, id));
    for (const id of FEELINGS) put(slotOf('generic', id));
    expect(seen.size).toBe(CELLS);
  });

  test('a feeling a character has no sticker for falls back to the painted one; an unknown name is no feeling', () => {
    expect(slotOf('nana', 'worried').set).toBe('generic');
    expect(slotOf('nana', 'happy').set).toBe('nana');
    expect(slotOf('anything', 'cross').set).toBe('generic');
    expect(slotOf('nana', 'zzz')).toBeNull();
    const g = slotOf('generic', 'worried');
    expect(g.row * ATLAS.cols + g.col).toBe(genericCell('worried'));
  });

  test('the cut sheet image (scripts/cut-stickers.py) is the size of the cells it holds', () => {
    const f = fs.readFileSync(path.join(__dirname, '../assets/stickers.webp'));
    expect(f.toString('ascii', 0, 4)).toBe('RIFF');
    expect(f.toString('ascii', 8, 12)).toBe('WEBP');
    const w = 1 + (f[24] | f[25] << 8 | f[26] << 16), h = 1 + (f[27] | f[28] << 8 | f[29] << 16);
    const drawn = Object.values(SHEETS).reduce((n, s) => n + s.length, 0);
    expect(w).toBe(ATLAS.cols * ATLAS.cell);
    expect(h).toBe(Math.ceil(drawn / ATLAS.cols) * ATLAS.cell);
  });
});
