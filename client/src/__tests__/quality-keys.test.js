/** Every key the client reads from Settings.qualityProfile() exists in all three graphics levels (a dropped key once made every Low device take the High path in the hatch / merge shows). */
const fs = require('fs');
const path = require('path');
import { Settings } from '../game/settings.js';

function sources(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (f.name !== '__tests__' && f.name !== 'node_modules') sources(p, out); } else if (/\.(js|ts)$/.test(f.name)) out.push(p);
  }
  return out;
}
test('every qualityProfile() key read by the client is in low, medium and high', () => {
  const read = new Set();
  for (const f of sources(path.join(__dirname, '..'))) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(/qualityProfile\(\)(?:\s*\|\|\s*\{[^}]*\})?\)?\.(\w+)/g)) read.add(m[1]);
    for (const m of s.matchAll(/(?:const|let)\s+(\w+)\s*=\s*Settings\.qualityProfile\(\)/g)) {
      for (const u of s.matchAll(new RegExp(`\\b${m[1]}\\.(\\w+)`, 'g'))) read.add(u[1]);
    }
  }
  const rows = ['low', 'medium', 'high'].map(q => { Settings.set('quality', q); return Settings.qualityProfile(); });
  const OPTIONAL = new Set(['viewFar', 'map']); // (viewFar: Low only, read with a fallback; map: a .map() on a variable of the same name)
  const missing = [...read].filter(k => !OPTIONAL.has(k)).filter(k => rows.some(r => !(k in r)));
  expect(missing).toEqual([]);
});
