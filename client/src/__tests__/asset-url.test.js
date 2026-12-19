// Every address of a /duel or /sfx file goes through assetUrl (ui/asset-url.js), so a repainted picture has a new address.
import fs from 'fs';
import path from 'path';

const SRC = path.resolve(__dirname, '..');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  const f = path.join(dir, e.name);
  return e.isDirectory() ? (e.name === '__tests__' ? [] : walk(f)) : [f];
});

test('no script writes the address of a duel / sfx file by hand', () => {
  const bad = [];
  for (const f of walk(SRC).filter(f => /\.(js|ts)$/.test(f))) {
    if (f.endsWith(path.join('ui', 'asset-url.js')) || f.endsWith('review-lab-audit.js')) continue; // (the dev lab reads raw files)
    fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (/^\s*(\*|\/\/|\/\*)/.test(line)) return;
      const code = line.replace(/\/\/.*$/, '');
      if (/['"`]\/?(duel|sfx)\/[^'"`]*/.test(code) && !/assetUrl\(/.test(code)) bad.push(`${path.relative(SRC, f)}:${i + 1}: ${line.trim()}`);
      if (/duel\/['"`]|BASE_URL \+ ?['"]duel/.test(code)) bad.push(`${path.relative(SRC, f)}:${i + 1}: ${line.trim()}`);
    });
  }
  expect(bad).toEqual([]);
});
