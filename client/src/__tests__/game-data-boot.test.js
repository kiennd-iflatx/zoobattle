// Guard: the page asks the server for game data before main.ts runs, in the normal and the portal build alike
// (both go through boot.ts -> initLang); the bundled overlays are only the fallback.
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('boot.ts runs initLang (which syncs game data) before importing main.ts, for every build', () => {
  const boot = src('boot.ts');
  expect(boot.indexOf('initLang()')).toBeGreaterThan(-1);
  expect(boot.indexOf('initLang()')).toBeLessThan(boot.indexOf("import('./main.ts')"));
  expect((boot.match(/import\('\.\/main\.ts'\)/g) || []).length).toBe(1); // one way into the game, after the sync
});

test('initLang syncs the server game data and only falls back to the bundled overlays', () => {
  const lang = src('i18n-load.js');
  expect(lang).toMatch(/syncGameData\(/);
  expect(lang).toMatch(/applyGameData\(gameData/);
  expect(lang.indexOf('syncFromServer(code)')).toBeLessThan(lang.indexOf('finish(code)'));
  expect(lang).toMatch(/Portal\.url\('\/api\/game-data'\)/); // the portal build asks its server, not its own origin
});

test('the build defines the bundled hashes', () => {
  expect(fs.readFileSync(path.join(__dirname, '../../vite.config.ts'), 'utf8')).toMatch(/define:\s*\{\s*__GAME_DATA_HASHES__/);
});
