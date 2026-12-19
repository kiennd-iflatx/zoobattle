/** Card rules v3 on the table: which events are new, the scene budget, the multiplier's climb, the preview's words, what a graphics level draws. */
import fs from 'fs';
import path from 'path';
import gameData from '@shared/game-data';
import { kindOf, named, Budget, climb, noteOf, fireOf, multText, shakeAt, previewWords, planOf, vibeOf } from '../game/duel/v3/rules.js';

const S = gameData.duelStage;
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

test('an event is read by its e, else its t; draw with no card is the match\'s draw', () => {
  expect(kindOf({ e: 'fight' })).toBe('fight');
  expect(kindOf({ t: 'chain' })).toBe('chain');
  expect(kindOf({ e: 'draw', card: { id: 'x' } })).toBe('draw');
  expect(kindOf({ t: 'draw' })).toBe('tie');
  expect(kindOf({ e: 'tie', side: null })).toBe('tie');
  const list = named([{ t: 'act', act: 2 }, { e: 'draw', card: {} }, { t: 'draw' }]);
  expect(list.map(e => e.e)).toEqual(['act', 'draw', 'tie']);
});

test('the budget: one long scene a turn, a scene seen before at half, the match near its total', () => {
  const b = new Budget(S.budget);
  b.newTurn(1);
  expect(b.ask('chain', 2400)).toBe(2400);                                  // the turn's long one
  expect(b.ask('flips', 2600)).toBeLessThan(S.budget.sceneMs);              // a second long one in the turn is cut under the limit
  b.newTurn(2);
  expect(b.ask('chain', 2400)).toBe(1200);                                  // seen before: half
  expect(b.ask('ambush', 800)).toBe(800);
  const total = new Budget(S.budget);
  total.add(S.budget.matchMs - 100);
  expect(total.ask('x', 1000)).toBe(Math.round(1000 * S.budget.quick));    // past the total: quick
  // a whole match's scenes at their length stay near the total
  const m = new Budget(S.budget); let sum = 0;
  for (let turn = 1; turn <= 12; turn++) { m.newTurn(turn); sum += m.ask('chain', 2400) + m.ask('ambush', 800) + m.ask('act' + (turn % 3), 1000); }
  expect(sum).toBeLessThan(S.budget.matchMs * 1.1);
});

test('the multiplier climbs along the ladder, one note higher each step, the digits burn from the fire mark', () => {
  const L = S.chain.ladder;
  expect(climb(L, 1, 3)).toEqual([1, 1, 1]);
  expect(climb(L, 2, 3)).toEqual([1, 1.5, 2]);
  expect(climb(L, 3, 5)).toEqual([1, 1.5, 2, 2.5, 3]);
  expect(climb(L, 9, 2)).toEqual([1, 3]);                                   // never past the cap
  for (let i = 1; i < 8; i++) expect(noteOf(i)).toBeGreaterThan(noteOf(i - 1));
  expect(fireOf(S.chain, 1.5)).toBe(0); expect(fireOf(S.chain, 2)).toBe(1); expect(fireOf(S.chain, 3)).toBe(2);
  expect(multText(1.5, 'en')).toBe('×1.5'); expect(multText(2, 'en')).toBe('×2'); expect(multText(1.5, 'vi')).toBe('×1,5');
  const shakes = [0, 1, 2, 3].map(i => shakeAt(S.chain.shake, i, 4));
  expect([...shakes].sort((a, b) => a - b)).toEqual(shakes);               // it grows
  expect(Math.max(...S.chain.shake)).toBeLessThanOrEqual(gameData.duel.show.caps.shake);
});

test('the preview says win with what is left, lose, close; a hidden card is "?"; chain and grit lines only when possible', () => {
  expect(previewWords(null).head).toMatchObject({ key: 'duel.pvUnknown', tone: 'hid' });
  expect(previewWords({ result: 'unknown' }).head.tone).toBe('hid');
  const win = previewWords({ result: 'win', hpLeftPct: 40.2, chain: { possible: true, overkill: 5, mult: 2 }, grit: true });
  expect(win.head).toMatchObject({ key: 'duel.pvWin', params: { pct: 40 } });
  expect(win.lines.map(l => l.key)).toEqual(['duel.pvChainMult', 'duel.pvGrit']);
  expect(previewWords({ result: 'lose', chain: { possible: false } }).lines).toEqual([]);
  expect(previewWords({ result: 'close', chain: {} }).head.key).toBe('duel.pvClose');
});

test('a graphics level: High all, Medium fewer particles and a smaller shake, Low only words, numbers and sound; calm: no shake or camera', () => {
  const hi = planOf('high'), mid = planOf('medium'), lo = planOf('low'), calm = planOf('high', true);
  expect(hi.fx).toBe(1); expect(mid.fx).toBeLessThan(1); expect(mid.fx).toBeGreaterThan(0); expect(lo.fx).toBe(0);
  expect(lo.camera).toBe(false); expect(lo.shake).toBe(0); expect(lo.vignette).toBe(false); expect(lo.confetti).toBe(0);
  expect(mid.camera).toBe(true); expect(mid.shake).toBeLessThan(hi.shake);
  expect(calm.shake).toBe(0); expect(calm.camera).toBe(false); expect(calm.pulse).toBe(false);
});

test('the three acts have a light, a score and a heartbeat that ends in the red; the acts start where the rules say', () => {
  const A = S.acts, sc = S.score.acts;
  expect(Object.keys(A)).toEqual(['1', '2', '3']);
  expect(A[1].vignette).toBe(0); expect(A[3].vignette).toBeGreaterThan(0);
  expect(sc[1].bpm).toBeLessThan(sc[2].bpm); expect(sc[2].bpm).toBeLessThan(sc[3].bpm);
  expect(sc[1].layers).not.toContain('drums'); expect(sc[2].layers).toContain('drums'); expect(sc[3].layers).toContain('heart');
  expect(S.actFrom).toEqual([1, 5, 11]);
  expect(S.cueMs).toBeLessThanOrEqual(1000); expect(S.flipMs).toBeLessThanOrEqual(1500); expect(S.ambushMs).toBeLessThanOrEqual(800);
  expect(S.chain.hopMs).toBe(400); expect(S.chain.holdMs).toBe(200);
  expect(S.finisher.capMs).toBe(850);
  expect(vibeOf(S.vibe, 'place')).toBeGreaterThan(0); expect(vibeOf(S.vibe, 'nope')).toBeNull();
});

test('every new text is in Vietnamese and English; every new sound is defined', () => {
  const need = ['actName1', 'actName2', 'actName3', 'ambush', 'hatch', 'hatchHint', 'pvWin', 'pvLose', 'pvClose', 'pvChain', 'pvChainMult', 'pvGrit', 'pvUnknown', 'chainBlocked', 'scorch', 'chainClear', 'capHit', 'oneMoreLast', 'overtime', 'clinchSub', 'drawWord', 'drawSub', 'deckElement'];
  for (const lang of ['vi', 'en']) { const pack = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../shared/i18n', lang, 'duel.json'), 'utf8')); for (const k of need) expect([lang, k, typeof pack[k]]).toEqual([lang, k, 'string']); }
  const src = read('game/duel/v3/sounds.js');
  for (const n of ['duel_cue', 'duel_tach', 'duel_ambush', 'duel_mult', 'duel_boong', 'duel_whistle', 'duel_winbell', 'duel_cop', 'duel_one', 'duel_clear']) expect(src).toContain(`'${n}'`);
  // every sound a v3 file plays is one that exists (in this family or the duel's own)
  const known = new Set([...src.matchAll(/define\('([a-z_]+)'/g)].map(m => m[1]).concat([...read('game/duel/sounds.js').matchAll(/define\('([a-z_]+)'/g)].map(m => m[1])));
  for (const f of ['chain.js', 'moments.js', 'handlers.js']) for (const m of read('game/duel/v3', f).matchAll(/snd\('([a-z_]+)'/g)) expect([f, m[1], known.has(m[1])]).toEqual([f, m[1], true]);
});
