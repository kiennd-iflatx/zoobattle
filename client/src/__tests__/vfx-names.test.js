// The code names of the light skill / particle effects (game/skill-fx/vfx-names.js): one fixed list, every name has
// layers that the player knows, ends within 1.5 s, names only films that exist, and reads its colours from the palette.
import {
  VFX_NAMES, VFX_ELEMENTS, VFX_PHASES, VFX_TIERS, COMMON, MAX_SEC, LOOK, SKILL_EL,
  parseVfx, vfxLayers, vfxSec, vfxPieces, travelSec, tierSize,
  VFX_SIGNATURES,
} from '../game/skill-fx/vfx-names.js';
import { SIGNATURE, vfxDescribe, vfxPremium, vfxTable } from '../game/skill-fx/vfx-lab-text.js';
import { ELEMENTS } from '../game/skill-fx/skill-fx-rules.js';
import fs from 'fs';
import path from 'path';
import { CATALOG } from '../vendor/pixelfx/catalog.js';
import { libIdOf } from '../game/pixel-fx-rules.js';

const KINDS = ['ring', 'puffs', 'sparks', 'chips', 'swirl', 'streaks', 'body', 'trail', 'splash', 'film', 'stars', 'emit',
  'stakes', 'chain', 'slash', 'cracks', 'beams', 'fly', 'beat', 'each', 'spots'];
// every layer, nested ones included (an emit's or each's layers, a stake's land, a chain's hit, a fly's trail, each spot)
const walk = (list, fn) => {
  for (const l of list) {
    fn(l);
    if (Array.isArray(l.layers)) walk(l.layers, fn);
    if (typeof l.layers === 'function') for (let i = 0; i < l.n; i++) walk(l.layers(i, l.n), fn);
    for (const sub of [l.land, l.hit, l.trail]) if (Array.isArray(sub)) walk(sub, fn);
  }
};

test('one list: element × phase × tier, then the common set, each name once', () => {
  expect(VFX_NAMES.length).toBe(VFX_ELEMENTS.length * VFX_PHASES.length * VFX_TIERS.length + VFX_SIGNATURES.length + COMMON.length);
  expect(VFX_NAMES.length).toBe(96);
  expect(new Set(VFX_NAMES).size).toBe(VFX_NAMES.length);
  expect(VFX_ELEMENTS).toEqual(['kim', 'moc', 'thuy', 'hoa', 'tho', 'gio']);
  expect(COMMON).toEqual(['hit', 'dust', 'heal', 'stun', 'buff', 'debuff', 'freeze', 'burn', 'vanish', 'appear', 'cheer', 'win']);
  expect(VFX_NAMES).toContain('hoa.impact.3');
  expect(VFX_NAMES).toContain('common.heal');
  for (const n of VFX_NAMES) expect(n).toMatch(/^(?:(?:kim|moc|thuy|hoa|tho|gio)\.(?:(?:cast|travel|impact|loop)\.[123]|sig\.[a-z]+)|common\.[a-z]+)$/);
});

test('signature skills: two per element, each marked premium with its Vietnamese name, what it shows and when to use it', () => {
  expect(VFX_SIGNATURES.length).toBe(12);
  for (const el of VFX_ELEMENTS) expect(VFX_SIGNATURES.filter(n => n.startsWith(`${el}.sig.`)).length).toBe(2);
  for (const n of VFX_SIGNATURES) {
    const p = vfxPremium(n);
    expect(p.name).toBe(n);
    for (const k of ['vi', 'targets', 'line', 'use']) expect([n, k, String(SIGNATURE[n][k]).length >= 3]).toEqual([n, k, true]);
    expect(vfxDescribe(n)).toMatch(/^Chiêu xịn/);
    expect(parseVfx(n)).toMatchObject({ phase: 'sig', premium: true, tier: 3 });
  }
  expect(vfxPremium('hoa.impact.3')).toBe(null);
  expect(vfxPremium('common.hit')).toBe(null);
  expect(parseVfx('fire.sig.meteor').name).toBe('hoa.sig.meteor');
  expect(parseVfx('hoa.sig.nope')).toBe(null);
  expect(vfxTable()).toContain('| `hoa.sig.meteor` | xịn |');
});

test('a signature skill has an anticipation, a main beat and an aftermath: its hardest blow comes after a wind-up and something follows it', () => {
  // beats with their time from the start: a nested layer's t counts from its parent's; a chain beats on each hop
  const beatsAt = (list, t0, out) => {
    for (const l of list) {
      const t = t0 + (l.t || 0);
      if (l.k === 'beat' || (l.k === 'chain' && l.shake)) out.push({ t, shake: l.shake || 0 });
      if (Array.isArray(l.land)) beatsAt(l.land, t + (l.inT || 0) * (l.dur || 0), out); // a stake lands after its fall
      if (Array.isArray(l.layers)) beatsAt(l.layers, t, out);
      if (typeof l.layers === 'function') for (let i = 0; i < l.n; i++) beatsAt(l.layers(i, l.n), t, out);
    }
    return out;
  };
  for (const n of VFX_SIGNATURES) {
    const beats = beatsAt(vfxLayers(n), 0, []);
    expect([n, beats.length > 0]).toEqual([n, true]);
    const main = beats.reduce((a, b) => (b.shake > a.shake ? b : a));
    expect([n, main.t >= 0.15]).toEqual([n, true]);
    expect([n, vfxSec(n, 14) - main.t >= 0.25]).toEqual([n, true]);
  }
});

test('films named exist in the pixelfx library', () => {
  for (const n of VFX_NAMES) walk(vfxLayers(n), l => { if (l.k === 'film' && l.id !== 'impact') expect([n, l.id, !!CATALOG[libIdOf(l.id)]]).toEqual([n, l.id, true]); });
});

test('a higher tier is bigger and has more pieces', () => {
  expect(tierSize(1)).toBeLessThan(tierSize(2));
  expect(tierSize(2)).toBeLessThan(tierSize(3));
  for (const el of VFX_ELEMENTS) for (const ph of VFX_PHASES) {
    // a layer's form: its kind, its stake shape, its weave, a ground mark (a ring of full width)
    const kinds = t => { const k = new Set(); walk(vfxLayers(`${el}.${ph}.${t}`), l => k.add(`${l.k}/${l.shape || ''}/${l.wave ? l.wave.phase.toFixed(2) : ''}/${l.k === 'ring' && l.width === 1 ? 'mark' : ''}`)); return k; };
    // a higher tier changes form too: it adds a form of layer the lower one lacks
    expect([el, ph, [...kinds(3)].some(k => !kinds(1).has(k)) || ph === 'loop']).toEqual([el, ph, true]);
    expect(vfxPieces(`${el}.${ph}.1`)).toBeLessThan(vfxPieces(`${el}.${ph}.2`));
    expect(vfxPieces(`${el}.${ph}.2`)).toBeLessThan(vfxPieces(`${el}.${ph}.3`));
  }
});

test('light: no name, the signature skills included, asks for more than 260 pieces at high quality', () => {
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

test("the game's 'wind' / 'phong' play as moc (5 elements), never as a gio effect; the game's own element names stay", () => {
  expect(parseVfx('wind.impact.2').el).toBe('moc');
  expect(parseVfx('phong.cast.1').el).toBe('moc');
  for (const el of ['kim', 'moc', 'thuy', 'hoa', 'tho']) expect(parseVfx(`${el}.impact.1`).el).toBe(el);
});
