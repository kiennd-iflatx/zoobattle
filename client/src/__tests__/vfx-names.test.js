// The code names of the light skill / particle effects (game/skill-fx/vfx-names.js): one fixed list, every name has
// layers that the player knows, ends within 1.5 s, names only films that exist, and reads its colours from the palette.
import {
  VFX_NAMES, VFX_ELEMENTS, VFX_PHASES, VFX_TIERS, COMMON, MAX_SEC, LOOK, SKILL_EL,
  parseVfx, vfxLayers, vfxDescribe, vfxSec, vfxPieces, vfxTable, travelSec, tierSize,
} from '../game/skill-fx/vfx-names.js';
import { ELEMENTS } from '../game/skill-fx/skill-fx-rules.js';
import fs from 'fs';
import path from 'path';
import { CATALOG } from '../vendor/pixelfx/catalog.js';
import { libIdOf } from '../game/pixel-fx-rules.js';

const KINDS = ['ring', 'puffs', 'sparks', 'chips', 'swirl', 'streaks', 'body', 'trail', 'splash', 'film', 'stars', 'emit'];
const walk = (list, fn) => { for (const l of list) { fn(l); if (l.k === 'emit') walk(l.layers, fn); } };

test('one list: element × phase × tier, then the common set, each name once', () => {
  expect(VFX_NAMES.length).toBe(VFX_ELEMENTS.length * VFX_PHASES.length * VFX_TIERS.length + COMMON.length);
  expect(new Set(VFX_NAMES).size).toBe(VFX_NAMES.length);
  expect(VFX_ELEMENTS).toEqual(['kim', 'moc', 'thuy', 'hoa', 'tho', 'gio']);
  expect(COMMON).toEqual(['hit', 'dust', 'heal', 'stun', 'buff', 'debuff', 'freeze', 'burn', 'vanish', 'appear', 'cheer', 'win']);
  expect(VFX_NAMES).toContain('hoa.impact.3');
  expect(VFX_NAMES).toContain('common.heal');
  for (const n of VFX_NAMES) expect(n).toMatch(/^(?:(?:kim|moc|thuy|hoa|tho|gio)\.(?:cast|travel|impact|loop)\.[123]|common\.[a-z]+)$/);
});

test('names parse back; the game element aliases land on the same names; anything else is null', () => {
  for (const n of VFX_NAMES) expect(parseVfx(n).name).toBe(n);
  expect(parseVfx('wind.cast.2').name).toBe('gio.cast.2');
  expect(parseVfx('fire.impact.1').name).toBe('hoa.impact.1');
  for (const bad of ['', 'hoa', 'hoa.impact', 'hoa.impact.4', 'hoa.boom.1', 'common.nope', 'common.heal.2', null]) expect(parseVfx(bad)).toBe(null);
  expect(vfxLayers('nope.cast.1')).toBe(null);
  for (const el of VFX_ELEMENTS) expect(ELEMENTS).toContain(SKILL_EL[el]);
});

test('every name draws something, only with layers the player knows, within 1.5 s', () => {
  for (const n of VFX_NAMES) {
    const L = vfxLayers(n);
    expect([n, L.length > 0]).toEqual([n, true]);
    walk(L, l => expect([n, KINDS.includes(l.k)]).toEqual([n, true]));
    const sec = vfxSec(n, 14); // the longest throw the lab and battle use
    expect([n, sec > 0.2 && sec <= MAX_SEC + 1e-9]).toEqual([n, true]);
    expect(vfxDescribe(n).length).toBeGreaterThan(10);
  }
});

test('films named exist in the pixelfx library', () => {
  for (const n of VFX_NAMES) walk(vfxLayers(n), l => { if (l.k === 'film' && l.id !== 'impact') expect([n, l.id, !!CATALOG[libIdOf(l.id)]]).toEqual([n, l.id, true]); });
});

test('a higher tier is bigger and has more pieces', () => {
  expect(tierSize(1)).toBeLessThan(tierSize(2));
  expect(tierSize(2)).toBeLessThan(tierSize(3));
  for (const el of VFX_ELEMENTS) for (const ph of VFX_PHASES) {
    expect(vfxPieces(`${el}.${ph}.1`)).toBeLessThan(vfxPieces(`${el}.${ph}.2`));
    expect(vfxPieces(`${el}.${ph}.2`)).toBeLessThan(vfxPieces(`${el}.${ph}.3`));
  }
});

test('light: no name asks for more than 260 pieces at high quality', () => {
  for (const n of VFX_NAMES) expect([n, vfxPieces(n) <= 260]).toEqual([n, true]);
});

test('colours: the element main tones are the game hành colours, gió its own; no pure white anywhere', () => {
  // wild-beast/beast-body.js HANH_HEX, read from its source (the module pulls the whole game in)
  const src = fs.readFileSync(path.resolve(__dirname, '../game/wild-beast/beast-body.js'), 'utf8');
  const HANH_HEX = Object.fromEntries([...src.match(/HANH_HEX = \{([^}]*)\}/)[1].matchAll(/(\w+): (0x[0-9a-f]+)/g)].map(m => [m[1], +m[2]]));
  expect(Object.keys(HANH_HEX)).toEqual(['kim', 'moc', 'thuy', 'hoa', 'tho']);
  for (const el of ['kim', 'moc', 'thuy', 'hoa', 'tho']) expect(LOOK[el].main).toBe(HANH_HEX[el]);
  for (const n of VFX_NAMES) walk(vfxLayers(n), l => {
    for (const c of [...(l.colors || []), ...(l.color != null ? [l.color] : [])]) expect([n, c]).not.toEqual([n, 0xffffff]);
  });
  for (const el of VFX_ELEMENTS) for (const r of Object.values(LOOK[el].ramps)) expect(r).not.toContain(0xffffff);
});

test('a travel takes longer over a longer throw, never a crawl nor a blink', () => {
  expect(travelSec(2)).toBeGreaterThanOrEqual(0.28);
  expect(travelSec(40)).toBeLessThanOrEqual(0.85);
  expect(travelSec(10)).toBeLessThan(travelSec(14));
});

test('the table lists every name with its line', () => {
  const t = vfxTable().split('\n');
  expect(t.length).toBe(VFX_NAMES.length + 2);
  expect(t[2]).toContain('`kim.cast.1`');
});
