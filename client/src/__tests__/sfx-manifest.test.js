/**
 * The sample layer's table (audio/sfx-manifest.js): the 28 names are there, every file exists as a small mp3, startMs is
 * measured, atPeak reads it, and a name without a sample (or with the setting off) takes the synth path.
 */
import fs from 'fs';
import path from 'path';
import { CHOSEN, MANIFEST, WARM, atPeak, entryOf, pickFile, rateOf, route } from '../audio/sfx-manifest.js';
import { CANDIDATES } from '../audio/sfx-candidates.js';

const DIR = path.resolve(__dirname, '../../public/sfx');
const NAMES = ['pop', 'success', 'whoosh', 'fanfare', 'coin', 'coin_burst', 'coin_tick', 'alarm', 'click', 'thud', 'heavy_thud', 'tick',
  'error', 'firework', 'box_stamp', 'box_pop', 'egg_crack', 'egg_hatch', 'splash', 'slip', 'bonk', 'cheer', 'shutter', 'chest', 'poof',
  'kart_egg', 'kart_zap', 'kart_hit', 'kart_thunder',
  'skill_hoa_impact', 'skill_tho_impact', 'skill_thuy_impact', 'skill_kim_impact', 'hit_freeze', 'hit_shock', 'hit_burn', 'hit_toss',
  'skill_hoa_cast', 'skill_kim_cast', 'skill_tho_cast'];

describe('sfx manifest', () => {
  it('has the 40 names with three candidates each; the manifest holds the chosen one, the rest keep the synth', () => {
    for (const n of NAMES) expect(CANDIDATES[n]).toHaveLength(3);
    for (const [n, id] of Object.entries(CHOSEN)) {
      expect(NAMES).toContain(n);
      const c = CANDIDATES[n].find(x => x.id === id);
      expect(MANIFEST[n].files).toEqual([c.file]);
      expect(MANIFEST[n].gain).toBeGreaterThan(0);
    }
    expect(Object.keys(MANIFEST).sort()).toEqual(Object.keys(CHOSEN).sort());
    for (const n of ['egg_crack', 'egg_hatch', 'chest']) expect(entryOf(n)).toBeNull();
  });
  it('every candidate is a small mp3 on disk, and the whole set stays under 1.5 MB', () => {
    let total = 0;
    for (const n of NAMES) for (const c of CANDIDATES[n]) {
      expect(c.file).toMatch(/\.mp3$/);
      const st = fs.statSync(path.join(DIR, c.file));
      total += st.size;
      expect(st.size).toBeGreaterThan(300);
      expect(c.startMs).toBeGreaterThanOrEqual(0);
      expect(c.startMs).toBeLessThan(c.ms);
    }
    expect(total).toBeLessThan(1.5 * 1024 * 1024);
  });
  it('atPeak reads startMs and is 0 for a name with no sample', () => {
    expect(atPeak('whoosh')).toBe(MANIFEST.whoosh.startMs);
    expect(atPeak('no_such_effect')).toBe(0);
    expect(atPeak('x', { x: { files: ['x.mp3'], gain: 1, startMs: 37 } })).toBe(37);
    expect(entryOf('toString')).toBeNull();
  });
  it('the warm list names chosen entries (15 of them)', () => {
    expect(WARM).toHaveLength(15);
    for (const n of WARM) expect(MANIFEST[n]).toBeDefined();
  });
  it('pickFile and rateOf', () => {
    expect(pickFile({ files: ['a', 'b'] }, () => 0)).toBe('a');
    expect(pickFile({ files: ['a', 'b'] }, () => 0.99)).toBe('b');
    expect(rateOf(MANIFEST.coin_tick, { k: 0 })).toBeCloseTo(0.9);
    expect(rateOf(MANIFEST.coin_tick, { k: 5 })).toBeCloseTo(1.4);
    expect(rateOf(MANIFEST.coin_tick, {})).toBe(1);
    expect(rateOf(MANIFEST.pop, { k: 1 })).toBe(1);
  });
});

describe('sample or synth', () => {
  it('setting off: always the synth, as today', () => {
    expect(route('pop', { enabled: false, loaded: true, hasSynth: true })).toBe('synth');
  });
  it('setting on: a decoded sample plays, an undecoded one falls back to the synth once and loads', () => {
    expect(route('pop', { enabled: true, loaded: true, hasSynth: true })).toBe('sample');
    expect(route('pop', { enabled: true, loaded: false, hasSynth: true })).toBe('load');
  });
  it('a name with no sample keeps the synth even when the setting is on', () => {
    expect(route('clap', { enabled: true, loaded: false, hasSynth: true })).toBe('synth');
    expect(route('chest', { enabled: true, loaded: false, hasSynth: true })).toBe('synth');
    expect(route('nothing', { enabled: true, loaded: false, hasSynth: false })).toBe('none');
  });
});
