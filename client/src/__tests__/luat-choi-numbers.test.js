/**
 * docs/nana/luat-bai.md and luat-choi.md write every number as "<number> (<game-data key>)". This test reads each such mention and fails
 * when the key is gone or the number no longer matches game-data, so the rules file cannot go stale silently.
 *
 * Reading a number: "40.000" (dot = thousands) · "1,3" (comma = decimal) · "8%" (game-data holds 0.08) · "x1,3" / "×1,3" ·
 * "40K" / "1,2M" (coins; the file holds shown amounts, so K = 1.000 and M = 1.000.000, no further scale) ·
 * lists "1 / 2 / 4" or a range "12-20" (the whole list in game-data, in order).
 * A "(key)" with no number before it must still resolve.
 */
import fs from 'fs';
import path from 'path';

const gameData = require('../../../shared/game-data');

const FILES = [
  { name: 'luat-bai.md', prefix: 'B' },
  { name: 'luat-choi.md', prefix: 'G' },
].map(f => ({ ...f, text: fs.readFileSync(path.join(__dirname, '../../../docs/nana', f.name), 'utf8') }));
const TEXT = FILES.map(f => f.text).join('\n');

const KEY = '([A-Za-z_][\\w]*(?:\\.[\\w]+|\\[\\d+\\])+)';
// a number (or a list of them) followed by at most four plain words and then (key)
const NUM = '[x×]?\\d[\\d.,]*\\s?(?:%|K|M)?';
const LIST = `${NUM}(?:\\s*(?:\\/|-|–)\\s*${NUM})*`;
const MENTION = new RegExp(`(${LIST})((?:\\s+[^\\s()\\d\\[\\]]+){0,4})\\s*\\(${KEY}\\)`, 'g');
const BARE = new RegExp(`\\(${KEY}\\)`, 'g');

function resolve(key) {
  let cur = gameData;
  for (const part of key.replace(/\[(\d+)\]/g, '.$1').split('.')) {
    if (cur === null || cur === undefined || typeof cur !== 'object' || !(part in cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

/** One written number as game-data holds it (a % is a fraction there). */
function read(token) {
  let t = token.trim().replace(/^[x×]/, '');
  let pct = false, mult = 1;
  if (t.endsWith('%')) { pct = true; t = t.slice(0, -1); }
  if (/K$/.test(t)) { mult = 1e3; t = t.slice(0, -1); } else if (/M$/.test(t)) { mult = 1e6; t = t.slice(0, -1); }
  t = t.trim().replace(/[.,]$/, '');
  const num = /^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, '')) : Number(t.replace(',', '.'));
  return pct ? num / 100 : num * mult;
}
const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

describe('docs/nana/luat-bai.md + luat-choi.md numbers match game-data', () => {
  const mentions = [];
  for (const line of TEXT.split('\n')) {
    for (const m of line.matchAll(MENTION)) mentions.push({ line, written: m[1], key: m[3] });
  }
  const bare = new Set();
  for (const m of TEXT.matchAll(BARE)) bare.add(m[1]);

  test('the file is there and cites many numbers', () => {
    expect(mentions.length).toBeGreaterThan(100);
  });

  test('every (key) resolves in game-data', () => {
    const lost = [...bare].filter(k => resolve(k) === undefined);
    expect(lost).toEqual([]);
  });

  test('every number written before a (key) equals the game-data value', () => {
    const wrong = [];
    for (const { written, key } of mentions) {
      const value = resolve(key);
      const tokens = written.split(/\s*(?:\/|-|–)\s*/).filter(Boolean).map(read);
      const list = Array.isArray(value) ? value : [value];
      if (!list.every(v => typeof v === 'number')) { wrong.push(`${written} (${key}): not a number in game-data (${JSON.stringify(value)})`); continue; }
      // a list: all the numbers in order, or the last number of a longer sentence for one value
      const ok = tokens.length === list.length ? tokens.every((n, i) => same(n, list[i])) : list.length === 1 && same(tokens[tokens.length - 1], list[0]);
      if (!ok) wrong.push(`${written} (${key}): game-data has ${JSON.stringify(value)}`);
    }
    expect(wrong).toEqual([]);
  });

  test.each(FILES)('$name rules numbered 1.. (prefix $prefix) without gaps', ({ text, prefix }) => {
    const ids = [...text.matchAll(new RegExp(`^- \\*\\*${prefix}(\\d+)\\.\\*\\*`, 'gm'))].map(m => Number(m[1]));
    expect(ids.length).toBeGreaterThan(30);
    expect(ids).toEqual(ids.map((_, i) => i + 1));
  });

  test('every cited rule id exists', () => {
    const have = new Set(FILES.flatMap(({ text, prefix }) => [...text.matchAll(new RegExp(`^- \\*\\*(${prefix}\\d+)\\.\\*\\*`, 'gm'))].map(m => m[1])));
    const lost = [...new Set([...TEXT.matchAll(/\b([BG]\d+)\b/g)].map(m => m[1]))].filter(id => !have.has(id));
    expect(lost).toEqual([]);
  });
});
