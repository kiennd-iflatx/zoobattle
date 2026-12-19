/**
 * shared/ has one source: the .ts files (ESM, imported by the client, loaded by Node's type stripping on the
 * server). Each shared/x.js is a one-line CommonJS shim onto x.ts so the server's require('…/shared/x') stays as
 * it is. A second copy of the code in a .js would drift: these tests keep every .js a shim and every .ts reachable.
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..');
const list = (ext: string): string[] => fs.readdirSync(DIR).filter((f: string) => f.endsWith(ext)).map((f: string) => f.slice(0, -ext.length)).sort();
/** game-data's default export is the object (the client imports it as `import gameData from …`). */
const shimOf = (name: string) => (name === 'game-data'
  ? "module.exports = require('./game-data.ts').default;\n"
  : `module.exports = require('./${name}.ts');\n`);

describe('shared .js files are one-line shims onto the .ts', () => {
  it('every shared/*.js is exactly its shim line', () => {
    const wrong = list('.js').filter(n => fs.readFileSync(path.join(DIR, n + '.js'), 'utf8') !== shimOf(n));
    expect(wrong).toEqual([]);
  });

  it('every .js has its .ts and every .ts its .js (the server requires the .js)', () => {
    expect(list('.js')).toEqual(list('.ts'));
  });

  it('a shim hands out the very module of the .ts (one copy of its state)', () => {
    for (const n of list('.js')) {
      const ts = require(path.join(DIR, n + '.ts'));
      expect(require(path.join(DIR, n + '.js'))).toBe(n === 'game-data' ? ts.default : ts);
    }
  });

  it('no other module file is left in shared/ (index.cjs and the like)', () => {
    expect(fs.readdirSync(DIR).filter((f: string) => /\.(cjs|mjs)$/.test(f))).toEqual([]);
  });
});

export {}; // a module, not a script: its consts do not clash with other test files in tsc
