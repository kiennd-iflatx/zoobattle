/** Every name a skill shouts and every line of the duel's moods is seen whole on a narrow phone, in every language. */
import fs from 'fs';
import path from 'path';
import { fitShout, FIT } from '../game/duel/shout.js';

const gameData = require('../../../shared/game-data');
const PACKS = path.join(__dirname, '../../../shared/i18n');
const langs = fs.readdirSync(PACKS).filter(l => fs.existsSync(path.join(PACKS, l, 'duel.json')));
const pack = Object.fromEntries(langs.map(l => [l, JSON.parse(fs.readFileSync(path.join(PACKS, l, 'duel.json'), 'utf8'))]));
const text = (lang, key) => pack[lang][key.replace(/^duel\./, '')];

// Nunito's heaviest capitals (measured in Chrome), in hundredths of the type's height; an unknown letter counts as the widest
const WIDE = { A: 76, B: 70, C: 69, D: 79, Đ: 79, E: 61, F: 58, G: 75, H: 79, I: 31, J: 39, K: 71, L: 58, M: 88, N: 76, O: 81, P: 68, Q: 81, R: 71, S: 65, T: 64, U: 75, V: 74, W: 113, X: 70, Y: 64, Z: 62, '-': 44, "'": 27, ' ': 29, '!': 27, '?': 48, ',': 27, '.': 27 };
const bare = c => c.normalize('NFD').replace(/[̀-ͯ]/g, '');
const wide = s => [...s.toUpperCase()].reduce((n, c) => n + (/\d/.test(c) ? 60 : WIDE[bare(c)] || 113), 0) / 100;
const TILT = Math.sin(4 * Math.PI / 180), EDGE = 0.27, PHONES = [360, 412];

const names = [...Object.entries(gameData.duelActs).filter(([, a]) => a.name).map(([id, a]) => [id, a.name]), ...Object.keys(gameData.duel.combos).map(id => [id, `duel.combo_${id}_shout`])];

test('a Linh Thú with a show of its own, and every combo, has a name in every language', () => {
  expect(names.length).toBeGreaterThan(65);
  for (const lang of langs) expect(names.filter(([, key]) => !text(lang, key)).map(([id]) => `${lang} ${id}`)).toEqual([]);
});

describe.each(PHONES)('%i px wide', w => {
  const type = Math.max(38, w * 0.12), bad = [];
  test.each(langs)('the names, %s: big, then on the sign', lang => {
    for (const [id, key] of names) {
      const s = (text(lang, key) || '').toUpperCase(), { lines, px } = fitShout(s, wide, w, type);
      const broad = (Math.max(...lines.map(wide)) + EDGE) * px + lines.length * px * TILT;
      if (lines.length > 2 || px < 24 || broad > w * 0.96) bad.push(`${id} "${s}": ${lines.length} lines, ${px} px, ${Math.round(broad)} px wide`);
      const up = Math.min(px, w * 0.55 * 1.3 / (wide(s) + 0.4)); // (one line over the painted board, a little more than half the screen)
      if (up < 15) bad.push(`${id} "${s}": ${up.toFixed(1)} px on the sign`);
    }
    expect(FIT).toBeLessThan(0.95);
    expect(bad).toEqual([]);
  });
  test.each(langs)('what the two say, %s: in three lines at most of a bubble beside the buttons', lang => {
    const lines = Object.values(gameData.duelMoods).flatMap(m => [m.joy, m.woe]).flatMap(m => (m && m.say) || []);
    expect(lines.length).toBeGreaterThan(6);
    for (const key of lines) {
      const s = text(lang, key), room = (w - 240 - 26) / 14;
      expect(`${lang} ${key}: ${s && Math.max(...s.split(' ').map(wide)) <= room && wide(s) <= room * 2.6}`).toBe(`${lang} ${key}: true`);
    }
  });
});
