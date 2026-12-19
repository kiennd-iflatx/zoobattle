/** The line's initLine keeps the lobby buttons under names of their own: a local `go` once shadowed the imported go(row) and the line's tap threw. */
const fs = require('fs');
const path = require('path');

test('line.js never declares a local that shadows an imported helper (go, pulse)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../game/homequest/line.js'), 'utf8');
  for (const name of ['go', 'pulse']) expect(src).not.toMatch(new RegExp(`\\b(const|let|var)\\s+${name}\\b`));
});
