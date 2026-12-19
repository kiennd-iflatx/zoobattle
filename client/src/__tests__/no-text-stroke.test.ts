// Safari/WebKit paints -webkit-text-stroke over the fill (two-tone text, accents eaten): outlines are `ring(radius, colour)` (client/ring-css.ts).
import fs from 'fs';
import path from 'path';
import { expandRing } from '../../ring-css';

const ROOT = path.resolve(__dirname, '../..');

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', 'dist-crazygames', '__tests__'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(css|html|ts|js)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('client text outlines', () => {
  test('no -webkit-text-stroke / paint-order: stroke anywhere in client CSS, HTML or style strings', () => {
    const bad = walk(ROOT).filter((f) => /-webkit-text-stroke|paint-order\s*:\s*stroke/.test(fs.readFileSync(f, 'utf8')));
    expect(bad.map((f) => path.relative(ROOT, f))).toEqual([]);
  });

  test('ring() expands to 16 even shadows, commas inside the colour stay whole', () => {
    const out = expandRing('ring(2px, var(--edge, #4a3320)), 0 4px 0 #000');
    expect(out.match(/ 0 var\(--edge, #4a3320\)/g)).toHaveLength(16);
    expect(out.endsWith(', 0 4px 0 #000')).toBe(true);
    expect(expandRing('ring(.1em, #000)')).toContain('calc(.1em * 1) calc(.1em * 0) 0 #000');
  });
});
