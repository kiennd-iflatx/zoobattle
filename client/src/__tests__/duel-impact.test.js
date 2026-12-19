/** The feel of a landing blow: tiers of hold, number sizes, what a graphics level keeps, the voice limit, and every element's own mark. */
import fs from 'fs';
import path from 'path';
import gameData from '@shared/game-data';
import { TIERS, tierOf, stopMs, shakeBy, numberClass, qualityOf, keepShapes, countOf, voiceFree, voicePri } from '../game/duel/impact-rules.js';

const F = gameData.duelFeel;
const sounds = fs.readFileSync(path.join(__dirname, '../game/duel/sounds.js'), 'utf8');

test('the hold grows with the tier: a hit tiny, a skill 60-120 ms by rarity, a Thần Thú the biggest', () => {
  expect(stopMs(F, 'hit')).toBeLessThan(stopMs(F, 'skill'));
  for (const r of ['rare', 'epic', 'legendary']) { const ms = stopMs(F, 'skill', r); expect(ms).toBeGreaterThanOrEqual(60); expect(ms).toBeLessThanOrEqual(120); }
  expect(stopMs(F, 'skill', 'legendary')).toBeGreaterThanOrEqual(stopMs(F, 'skill', 'rare'));
  expect(stopMs(F, 'big')).toBeGreaterThan(stopMs(F, 'skill', 'legendary'));
  expect(tierOf({})).toBe('hit'); expect(tierOf({ skill: true })).toBe('skill'); expect(tierOf({ skill: true, big: true })).toBe('big');
});
test('the shake grows with the tier and stays under the stage cap', () => {
  expect(shakeBy(F, 'hit')).toBeLessThan(shakeBy(F, 'skill')); expect(shakeBy(F, 'skill')).toBeLessThan(shakeBy(F, 'big'));
  expect(shakeBy(F, 'big')).toBeLessThanOrEqual(gameData.duel.show.caps.shake);
});
test('a damage number grows with the share of the health it took, and a counter is marked', () => {
  expect(numberClass(F, { tier: 'hit', dmg: 5, max: 100 })).toMatchObject({ cls: '', scale: 1 });
  expect(numberClass(F, { tier: 'skill', dmg: 5, max: 100 }).cls).toBe('skill');
  const big = numberClass(F, { tier: 'skill', dmg: 35, max: 100 }), huge = numberClass(F, { tier: 'skill', dmg: 60, max: 100 });
  expect(big.cls).toContain('big'); expect(huge.cls).toContain('huge');
  expect(huge.scale).toBeGreaterThan(big.scale); expect(big.scale).toBeGreaterThan(1);
  expect(numberClass(F, { tier: 'skill', dmg: 5, max: 100, counter: true }).cls).toContain('counter');
});
test('a graphics level keeps fewer shapes and particles; Low keeps no landing particles', () => {
  expect(qualityOf(F, 'high').shapes).toBeGreaterThan(qualityOf(F, 'medium').shapes);
  expect(qualityOf(F, 'medium').shapes).toBeGreaterThan(qualityOf(F, 'low').shapes);
  expect(qualityOf(F, 'high').fx).toBeGreaterThan(qualityOf(F, 'medium').fx); expect(qualityOf(F, 'medium').fx).toBeGreaterThan(qualityOf(F, 'low').fx);
  expect(countOf(F, 10, 'skill', 'low')).toBe(0);
  expect(countOf(F, 10, 'skill', 'high')).toBe(10); expect(countOf(F, 10, 'skill', 'medium')).toBeLessThan(10);
  expect(countOf(F, 10, 'big', 'high')).toBeGreaterThan(countOf(F, 10, 'skill', 'high'));
});
test('every skill show keeps its hit when shapes are trimmed, the biggest and longest shape stays', () => {
  const beats = [{ what: 'shape', at: 0, p: { ms: 100, size: 1 } }, { what: 'shape', at: 10, p: { ms: 600, size: [1, 2] } }, { what: 'hit', at: 200, p: {} }, { what: 'shape', at: 20, p: { ms: 300, size: 1 } }];
  const kept = keepShapes(beats, 1);
  expect(kept.filter(b => b.what === 'shape')).toEqual([beats[1]]); expect(kept.some(b => b.what === 'hit')).toBe(true);
  expect(keepShapes(beats, 9)).toBe(beats);
  for (const [id, a] of Object.entries(gameData.duelActs)) expect(keepShapes(a.beats.map(([at, what, p = {}], i) => ({ at, what, p, i })), qualityOf(F, 'low').shapes).some(b => b.what === 'hit')).toBe(true);
});
test('at most three voices start together; a weaker one over the limit is dropped, a blow always gets in', () => {
  const recent = [];
  for (const pri of [2, 2, 2]) { expect(voiceFree(F.voices, recent, 1000, pri)).toBe(true); recent.push({ at: 1000, pri }); }
  expect(voiceFree(F.voices, recent, 1010, 1)).toBe(false);
  expect(voiceFree(F.voices, recent, 1010, 2)).toBe(false);
  expect(voiceFree(F.voices, recent, 1010, 3)).toBe(true);
  expect(voiceFree(F.voices, recent, 1000 + F.voices.windowMs + 5, 1)).toBe(true); // (the window passed)
  expect(voicePri('skill_hoa_impact')).toBe(3); expect(voicePri('duel_tail_kim')).toBe(1); expect(voicePri('slap')).toBe(2);
});
test('every element has its own landing mark and its own tail sound, and the tiers have their sizes', () => {
  for (const el of ['hoa', 'thuy', 'moc', 'kim', 'tho']) {
    expect(F.land[el].length).toBeGreaterThanOrEqual(3);
    expect(new RegExp(`Sound.define\\('duel_tail_${el}'`).test(sounds)).toBe(true);
    for (const p of F.land[el]) expect(['ring', 'sparks', 'puffs']).toContain(p.op);
  }
  for (const name of ['duel_crit', 'duel_big']) expect(sounds).toContain(`Sound.define('${name}'`);
  for (const t of TIERS) expect(F.tierSize[t]).toBeGreaterThan(0);
  expect(new Set(['hoa', 'thuy', 'moc', 'kim', 'tho'].map(el => F.land[el][0].color)).size).toBe(5); // (each its own colour)
});
