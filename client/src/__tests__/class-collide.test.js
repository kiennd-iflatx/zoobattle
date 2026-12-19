// `sp` is a Linh Thú card's class (pics.js tone): no other stylesheet may style a bare `.sp`
// (the pips' `.sp { display: inline-flex }` once broke the whole card detail of every Linh Thú).
import fs from 'fs';
import path from 'path';

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
test('no stylesheet defines a bare .sp rule with layout', () => {
  const bad = [];
  for (const f of walk(path.resolve(__dirname, '..')).filter(f => f.endsWith('.css')))
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/(^|[\s,}])\.sp\s*\{[^}]*display\s*:/.test(l)) bad.push(`${path.basename(f)}:${i + 1}`); });
  expect(bad).toEqual([]);
});
