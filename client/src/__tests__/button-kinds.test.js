/** Every button kind a view asks for is a kind the kit has, and the pack's look styles every kind (a bare
 *  "button with no face" was a kind or class nobody styled). */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

function walk(dir, out) {
  for (const n of fs.readdirSync(dir, { withFileTypes: true })) {
    if (n.name === '__tests__' || n.name === 'gallery-screens' || n.name === 'node_modules') continue;
    const p = path.join(dir, n.name);
    if (n.isDirectory()) walk(p, out);
    else if (/\.js$/.test(n.name)) out.push(p);
  }
  return out;
}

const KINDS = (read('ui2/button.js').match(/const KINDS = \[([^\]]+)\]/)[1].match(/'([a-z-]+)'/g) || []).map((s) => s.slice(1, -1));
const LOOK = read('ui-packs/v1/look.css');

test('the kit has kinds', () => { expect(KINDS.length).toBeGreaterThan(5); });

// 'icon' has no look of its own: an icon button is styled by its class (ui-x, ui-back, ui-iconbtn, ...)
test.each(KINDS.filter((k) => k !== 'icon'))('look.css styles .ui-btn-%s', (kind) => {
  expect(LOOK.includes('.ui-btn-' + kind)).toBe(true);
});

test('every kind a view passes to button({ kind }) is a kit kind', () => {
  const bad = [];
  for (const file of [...walk(path.join(SRC, 'ui'), []), ...walk(path.join(SRC, 'game'), [])]) {
    const src = fs.readFileSync(file, 'utf8');
    const re = /(?:button|kitButton)\(\s*\{[^{}]*?\bkind:\s*'([^']*)'/g;
    let m;
    while ((m = re.exec(src))) if (m[1] && !KINDS.includes(m[1])) bad.push(path.relative(SRC, file) + ': ' + m[1]);
  }
  expect(bad).toEqual([]);
});
