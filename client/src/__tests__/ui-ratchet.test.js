/**
 * Only-down counters for the UI v2 cleanup: the numbers in ui-ratchet.json may only fall. A number ABOVE its ceiling fails.
 * Lower is fine: if you reduced a number, lower the ceiling in ui-ratchet.json in the same commit
 * (`RATCHET_WRITE=1 npx jest client/src/__tests__/ui-ratchet.test.js` replaces a ceiling only when today's number is smaller, and prints each one).
 */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..');
const PACK = path.join(SRC, 'ui-packs/v1');
const FEATURES = path.join(PACK, 'features');
const CEILINGS = path.join(__dirname, 'ui-ratchet.json');

const read = f => fs.readFileSync(f, 'utf8');
const count = (s, re) => (s.match(re) || []).length;
const listDir = (dir, ext) => fs.readdirSync(dir).filter(f => f.endsWith(ext)).sort().map(f => path.join(dir, f));
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(css|js)$/.test(e.name)) out.push(p);
  }
  return out;
}

function measure() {
  const featureFiles = listDir(FEATURES, '.css');
  const featureText = featureFiles.map(read);
  const bytes = {};
  featureFiles.forEach((f, i) => { bytes['features/' + path.basename(f)] = Buffer.byteLength(featureText[i]); });
  const all = featureText.join('\n');
  const viewFiles = listDir(path.join(SRC, 'ui'), '.js').filter(f => f.endsWith('-view.js'));
  const tokensText = read(path.join(PACK, 'tokens.css'));
  const names = [...new Set([...tokensText.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]))];
  const uses = Object.fromEntries(names.map(n => [n, 0]));
  for (const f of walk(SRC)) {
    const text = read(f);
    for (const m of text.matchAll(/var\(\s*(--[\w-]+)/g)) if (m[1] in uses) uses[m[1]]++;
  }
  return {
    fileBytes: bytes,
    scrClasses: count(all, /\.scr-(phone|low|tab|desk)/g),
    orientationMedia: count(all, /@media\s*\(orientation/g),
    viewElFunctions: viewFiles.reduce((n, f) => n + count(read(f), /function el\(/g), 0),
    tokensUsedAtMostOnce: names.filter(n => uses[n] <= 1).length,
    totalBytes: Object.values(bytes).reduce((a, b) => a + b, 0) + Buffer.byteLength(read(path.join(PACK, 'look.css'))),
  };
}

/** Replace a ceiling only when the measured number is smaller. Returns the lines to print. Does not add keys. */
function lowerCeilings(measured, ceilings) {
  const lowered = [];
  const walk = (m, c, path) => {
    if (!m || typeof m !== 'object' || !c || typeof c !== 'object') return;
    for (const key of Object.keys(m)) {
      if (!Object.prototype.hasOwnProperty.call(c, key)) continue;
      const next = path ? path + '.' + key : key;
      const mv = m[key];
      const cv = c[key];
      if (typeof mv === 'number' && typeof cv === 'number') {
        if (mv < cv) {
          lowered.push(next + ' ' + cv + ' → ' + mv);
          c[key] = mv;
        }
      } else if (mv && cv && typeof mv === 'object' && typeof cv === 'object') {
        walk(mv, cv, next);
      }
    }
  };
  walk(measured, ceilings, '');
  return lowered;
}

const HINT = 'lower is fine: if you reduced it, lower the ceiling in ui-ratchet.json in the same commit';
const m = measure();
const ceil = JSON.parse(read(CEILINGS));
if (process.env.RATCHET_WRITE) {
  const lowered = lowerCeilings(m, ceil);
  for (const line of lowered) console.log('lowered ' + line);
  if (lowered.length) fs.writeFileSync(CEILINGS, JSON.stringify(ceil, null, 2) + '\n');
}

function check(counter, file, measured, ceiling) {
  if (ceiling === undefined) throw new Error(`ratchet: ${counter} ${file}: no ceiling in ui-ratchet.json (new file? add it with its size)`);
  if (measured > ceiling) throw new Error(`ratchet: ${counter} ${file}: measured ${measured} > ceiling ${ceiling}; ${HINT}`);
}

describe('ui ratchet (only-down counters)', () => {
  test('1 bytes of each features/*.css', () => {
    for (const [f, n] of Object.entries(m.fileBytes)) check('file bytes', f, n, ceil.fileBytes[f]);
  });
  test('2 .scr-phone|low|tab|desk in features/*.css', () => check('scr classes', 'features/*.css', m.scrClasses, ceil.scrClasses));
  test('3 @media (orientation in features/*.css', () => check('orientation media', 'features/*.css', m.orientationMedia, ceil.orientationMedia));
  test('4 function el( in ui/*-view.js', () => check('function el(', 'ui/*-view.js', m.viewElFunctions, ceil.viewElFunctions));
  test('5 tokens used 0 or 1 times', () => check('tokens used <=1', 'tokens.css', m.tokensUsedAtMostOnce, ceil.tokensUsedAtMostOnce));
  test('6 total bytes features/*.css + look.css', () => check('total bytes', 'features/*.css + look.css', m.totalBytes, ceil.totalBytes));
});

describe('RATCHET_WRITE is lower-only', () => {
  test('a smaller number replaces its ceiling and a larger one does not', () => {
    const measured = { fileBytes: { 'features/a.css': 3, 'features/b.css': 9 }, scrClasses: 1, extra: 5 };
    const ceilings = { fileBytes: { 'features/a.css': 4, 'features/b.css': 8, 'features/c.css': 2 }, scrClasses: 1, gone: 7 };
    const lowered = lowerCeilings(measured, ceilings);
    expect(lowered).toEqual(['fileBytes.features/a.css 4 → 3']);
    expect(ceilings.fileBytes['features/a.css']).toBe(3);
    expect(ceilings.fileBytes['features/b.css']).toBe(8);
    expect(ceilings.fileBytes['features/c.css']).toBe(2);
    expect(ceilings.scrClasses).toBe(1);
    expect(ceilings.gone).toBe(7);
    expect(ceilings.extra).toBeUndefined();
  });
});
