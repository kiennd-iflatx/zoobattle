/** The 🎮 games button never floats on the main screen (client-ui.md: the middle stays free, buttons in fixed places): a phone has it in the ⚙️ panel's footer. */
import fs from 'fs';
import path from 'path';

const root = path.resolve(__dirname, '..');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === '__tests__' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
const files = walk(root).filter(f => /\.(js|ts|css)$/.test(f));
const read = f => fs.readFileSync(f, 'utf8');

describe('the games button', () => {
  test('no second 🎮 button is put into the dock (a round button over the thumb corner stood alone mid-screen)', () => {
    const hits = files.filter(f => /dock-games|mirrorOnDock/.test(read(f))).map(f => path.relative(root, f));
    expect(hits).toEqual([]);
  });
  test('no rule places a dock child by pixel offsets except the hand and its two neighbours', () => {
    const css = files.filter(f => f.endsWith('.css')).map(read).join('\n');
    const kinds = new Set([...css.matchAll(/\.dock > (\.[\w-]+)[^{]*\{[^}]*position: absolute;[^}]*(?:right|bottom): *[\d.]+px/g)].map(m => m[1]));
    expect([...kinds].filter(k => !['.act', '.prompt', '.dock-ride', '.dock-toss'].includes(k))).toEqual([]);
  });
  test('the phone reaches the games card from the system panel footer, shown only while the bar has the button', () => {
    expect(read(path.join(root, 'ui/system-panel.js'))).toMatch(/gamesFootBtn/);
    expect(read(path.join(root, 'styles/hud/system-bar.css'))).toMatch(/#gamesFootBtn/);
  });
});
