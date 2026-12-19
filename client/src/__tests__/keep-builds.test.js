import fs from 'fs';
import path from 'path';
import { keepBuilds } from '../../keep-builds.ts';

const b = (id, ...files) => ({ id, files });

describe('keepBuilds: the last 3 builds keep their assets', () => {
  test('1st to 3rd build: nothing removed', () => {
    let m = null;
    for (const n of [1, 2, 3]) {
      const r = keepBuilds(m, b(String(n), `assets/a${n}.js`));
      expect(r.remove).toEqual([]);
      m = r.manifest;
    }
    expect(m.builds.map(x => x.id)).toEqual(['1', '2', '3']);
  });
  test('4th build: only the 1st build files go; a file the later builds still use stays', () => {
    const m = { builds: [b('1', 'assets/a1.js', 'assets/shared.js'), b('2', 'assets/a2.js', 'assets/shared.js'), b('3', 'assets/a3.js')] };
    const r = keepBuilds(m, b('4', 'assets/a4.js'));
    expect(r.remove).toEqual(['assets/a1.js']);
    expect(r.manifest.builds.map(x => x.id)).toEqual(['2', '3', '4']);
  });
  test('a broken manifest starts fresh', () => {
    expect(keepBuilds({ builds: 'x' }, b('1', 'assets/a.js'))).toEqual({ manifest: { builds: [b('1', 'assets/a.js')] }, remove: [] });
  });
});

describe('hud.css: the button row takes no taps, only its buttons', () => {
  const css = fs.readFileSync(path.resolve(__dirname, '../ui-packs/v1/features/hud.css'), 'utf8');
  test('.hd-row is pointer-events none and its children auto (empty grid cells must not cover the quest chevron)', () => {
    const row = /\.hd-row \{[^}]*\}/.exec(css)[0];
    expect(row).toMatch(/pointer-events:\s*none/);
    expect(css).toMatch(/\.hd-row > \* \{ pointer-events: auto; \}/);
  });
});
