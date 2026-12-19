/** Short screens: extra children of the system panel root must have a grid cell (else they fall into the nav / sub cells). */
const fs = require('fs');
const path = require('path');
const css = fs.readFileSync(path.join(__dirname, '../styles/features/hub.css'), 'utf8');

test('every extra root child of the system panel has a scr-low grid cell', () => {
  const names = ['sys-build'];
  for (const n of names) {
    const re = new RegExp('\\.scr-low \\.gamePanel\\.sysPanel > \\.' + n + ' \\{[^}]*grid-row: 4');
    expect({ cls: n, placed: re.test(css) }).toEqual({ cls: n, placed: true });
  }
});
