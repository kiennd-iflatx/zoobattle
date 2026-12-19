/** audio/sound.js: every effect has ONE definition (a later duplicate silently won), 'roar' and 'whistle' play their animal calls, 'hit_freeze_crack' has a synth. */
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '../audio/sound.js'), 'utf8');
/** The keys written at the top level of a literal (two spaces in). */
const keysOf = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  return [...src.slice(a, b).matchAll(/^ {2}([a-zA-Z_][\w]*):/gm)].map(m => m[1]);
};

test('no effect is defined twice in SFX', () => {
  const keys = keysOf('const SFX = {', '\nconst CALLS');
  const seen = new Set(), dup = [];
  for (const k of keys) { if (seen.has(k)) dup.push(k); seen.add(k); }
  expect(dup).toEqual([]);
  expect(keys).toEqual(expect.arrayContaining(['shutter', 'coin_tick', 'hit_freeze_crack']));
});

test('roar and whistle are animal calls that Sound.play reaches; the freeze crack has a synth', () => {
  const calls = keysOf('const CALLS = {', '\nconst FAMILY');
  expect(calls).toEqual(expect.arrayContaining(['roar', 'whistle']));
  expect(src.slice(src.indexOf('function playNow(name, arg) {')).slice(0, 200)).toMatch(/!SFX\[name\] && CALLS\[name\]/);
  const sfx = keysOf('const SFX = {', '\nconst CALLS');
  expect(sfx).toContain('hit_freeze_crack'); // (sound.js uses import.meta: read as text, not run)
  expect(sfx).not.toContain('roar');
  expect(sfx).not.toContain('whistle');
  expect(src).toMatch(/can\(name\) \{ return !!\(SFX\[name\] \|\| CALLS\[name\]\)/);
});
