/**
 * Guard: no pixel icon is named that does not exist. Every emoji alias of ui/icons.js leads to a drawn icon (a cut of
 * unused icons once left 25 aliases pointing at nothing and the Đua Mây HUD threw every frame), and every icon name
 * written as a literal in client code (pixelIcon('x'), setIcon(el, 'x')...) has a pixel grid.
 */
jest.mock('../ui/dom.js', () => ({ btn: () => null }));
import fs from 'fs';
import path from 'path';
import { ALIASES, hasIcon } from '../ui/icons.js';

const SRC = path.join(__dirname, '..');
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== '__tests__') walk(p); } else if (/\.(js|ts)$/.test(e.name)) files.push(p);
  }
})(SRC);

describe('pixel icons resolve', () => {
  test('every alias leads to a drawn icon', () => {
    const missing = Object.entries(ALIASES).filter(([k]) => !hasIcon(k)).map(([k, v]) => `${k} -> ${v}`);
    expect(missing).toEqual([]);
  });

  test('every icon name literal in client code exists', () => {
    const re = /\b(?:pixelIcon|hasIcon|setIcon)\(\s*(?:[a-zA-Z_.]+\s*,\s*)?'([a-z][a-z0-9_]*(?::[a-z0-9_]+)?)'/g;
    const missing = [];
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      for (const m of src.matchAll(re)) if (!hasIcon(m[1])) missing.push(`${path.relative(SRC, f)}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });
});

describe('trick cards', () => {
  test('every TRICK_ICON value (and the fallback) has a pixel grid, the drum too', () => {
    const src = fs.readFileSync(path.join(SRC, 'game/duel/pics.js'), 'utf8');
    const TRICK_ICON = Object.fromEntries([...src.match(/TRICK_ICON = \{([^}]*)\}/)[1].matchAll(/(\w+): '([^']+)'/g)].map((m) => [m[1], m[2]]));
    expect(Object.keys(TRICK_ICON).length).toBeGreaterThan(8);
    const missing = Object.entries(TRICK_ICON).filter(([, v]) => !hasIcon(v)).map(([k, v]) => `${k} -> ${v}`);
    expect(missing).toEqual([]);
    expect(hasIcon('question')).toBe(true);
  });
});
