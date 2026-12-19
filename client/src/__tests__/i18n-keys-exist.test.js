/**
 * Guard: every text key written as a literal in client code (t / tn / tt / tr / textOf) exists in BOTH language packs.
 * A cut once deleted the play2.* lines of the Thủy Cung facts and only the dev console said so.
 */
import fs from 'fs';
import path from 'path';

const SRC = path.join(__dirname, '..');
const PACKS = path.join(__dirname, '../../../shared/i18n');
const pack = lang => {
  const out = {};
  for (const f of fs.readdirSync(path.join(PACKS, lang))) out[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(PACKS, lang, f), 'utf8'));
  return out;
};
const has = (p, key) => {
  const i = key.indexOf('.');
  const area = p[key.slice(0, i)];
  const k = key.slice(i + 1);
  return !!area && [k, k + '.other', k + '.one'].some(x => Object.prototype.hasOwnProperty.call(area, x)); // tn() counts: key.one / key.other
};
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== '__tests__') walk(p); } else if (/\.(js|ts)$/.test(e.name)) files.push(p);
  }
})(SRC);

test('every literal t(\'area.key\') of client code exists in vi and en', () => {
  const vi = pack('vi'), en = pack('en'), areas = new Set(Object.keys(vi));
  const re = /(?<![\w.$])(?:t|tn|tt|tr|ti|textOf)\(\s*['"`]([a-zA-Z0-9_]+\.[a-zA-Z0-9_.]+)['"`](?!\s*\+)/g;
  const missing = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(re)) {
      if (/[_.]$/.test(m[1])) continue; // a prefix of a built key
      if (!areas.has(m[1].split('.')[0])) continue; // not a text key (a file name, a number...)
      if (!has(vi, m[1]) || !has(en, m[1])) missing.push(`${path.relative(SRC, f)}: ${m[1]}`);
    }
  }
  expect(missing).toEqual([]);
});
