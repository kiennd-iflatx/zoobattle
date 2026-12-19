/**
 * The language core (i18n-core.js / .ts) and the language packs: both twins agree, a language never
 * lacks or invents keys against Vietnamese, params match, and the game-data overlays only touch
 * strings that exist.
 */
import fs from 'fs';
import path from 'path';
const coreJs = require('../i18n-core.js');
const coreTs = require('../i18n-core.ts');
const bigJs = require('../big-number.js');
const bigTs = require('../big-number.ts');
const gameData = require('../game-data');

const PACKS = path.join(__dirname, '../i18n');
const OVERLAYS = path.join(__dirname, '../game-data/i18n');
const readDir = (dir: string): Record<string, any> => {
  const out: Record<string, any> = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) out[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  return out;
};
const langs = fs.readdirSync(PACKS).filter(d => fs.statSync(path.join(PACKS, d)).isDirectory());
const params = (s: string) => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
const baseOf = (k: string) => k.replace(/\.(zero|one|two|few|many|other)$/, '');

for (const core of [coreJs, coreTs]) {
  describe('i18n core (' + (core === coreJs ? 'js' : 'ts') + ')', () => {
    const make = (lang: string) => core.createI18n({
      lang,
      packs: {
        vi: { 'a.hi': 'Chào {name}', 'a.only': 'Chỉ tiếng Việt', 'a.n.other': '{n} bạn', 'srv.x': 'Câu thô {x}' },
        en: { 'a.hi': 'Hello {name}', 'a.n.one': '{n} friend', 'a.n.other': '{n} friends', 'srv.x': 'Plain {x}' },
      },
    });
    it('fills params, leaves a missing one visible', () => {
      const i = make('en');
      expect(i.t('a.hi', { name: 'An' })).toBe('Hello An');
      expect(i.t('a.hi')).toBe('Hello {name}');
    });
    it('falls back to Vietnamese, then to the key (warning once)', () => {
      const seen: string[] = [];
      const i = core.createI18n({ lang: 'en', packs: { vi: { 'a.only': 'Việt' }, en: {} }, onMissing: (k: string) => seen.push(k) });
      expect(i.t('a.only')).toBe('Việt');
      expect(i.t('a.none')).toBe('a.none');
      i.t('a.none');
      expect(seen).toEqual(['a.none']);
    });
    it('picks the plural form of the language', () => {
      expect(make('en').tn('a.n', 1)).toBe('1 friend');
      expect(make('en').tn('a.n', 3)).toBe('3 friends');
      expect(make('vi').tn('a.n', 1)).toBe('1 bạn');
      expect(make('vi').tn('a.n', 5)).toBe('5 bạn');
    });
    it('textOf uses the code when the language has it, else the sentence', () => {
      expect(make('en').textOf({ code: 'srv.x', params: { x: 7 }, reason: 'Câu thô 7' })).toBe('Plain 7');
      expect(make('en').textOf({ code: 'srv.nope', reason: 'Câu thô' })).toBe('Câu thô');
      expect(make('en').textOf({ text: 'chỉ chữ' })).toBe('chỉ chữ');
      expect(make('en').textOf(null)).toBe('');
    });
    it('flattens areas and skips _meta', () => {
      expect(core.flattenAreas({ menu: { play: 'x' }, _meta: { name: 'n' } })).toEqual({ 'menu.play': 'x' });
    });
    it('merges an overlay in place and reports paths the target lacks', () => {
      const target = { species: { lion: { name: 'Sư tử', rarity: 'x' } } };
      const unknown = core.mergeOverlay(target, { species: { lion: { name: 'Lion' }, ghost: { name: 'G' } } });
      expect(target.species.lion).toEqual({ name: 'Lion', rarity: 'x' });
      expect(unknown).toEqual(['species.ghost']);
    });
  });
}

describe('i18n core twins agree', () => {
  it('interpolate / plural / flatten / merge give the same answers', () => {
    expect(coreTs.interpolate('a {x} {y}', { x: 1 })).toBe(coreJs.interpolate('a {x} {y}', { x: 1 }));
    for (const l of ['vi', 'en']) for (const n of [0, 1, 2, 5]) expect(coreTs.pluralOf(l, n)).toBe(coreJs.pluralOf(l, n));
    const areas = { a: { b: 'c' }, _m: { z: 'z' } };
    expect(coreTs.flattenAreas(areas)).toEqual(coreJs.flattenAreas(areas));
  });
});

describe('big numbers follow the language marks (both twins)', () => {
  afterEach(() => { bigJs.setNumberMarks({}); bigTs.setNumberMarks({}); });
  it('Vietnamese by default, English with . and ,', () => {
    for (const big of [bigJs, bigTs]) {
      expect(big.formatBig(1250)).toBe('1,25K');
      expect(big.formatFull(1234567)).toBe('1.234.567');
      big.setNumberMarks({ decimal: '.', group: ',' });
      expect(big.formatBig(1250)).toBe('1.25K');
      expect(big.formatBig(12300)).toBe('12.3K');
      expect(big.formatFull(1234567)).toBe('1,234,567');
      expect(big.formatGain(-5000)).toBe('−5K');
      big.setNumberMarks({});
    }
  });
});

describe('language packs', () => {
  const vi = coreJs.flattenAreas(readDir(path.join(PACKS, 'vi')));
  const viBases = new Set(Object.keys(vi).map(baseOf));
  it('Vietnamese is there and every pack value is a string', () => {
    expect(Object.keys(vi).length).toBeGreaterThan(100);
    for (const l of langs) for (const [k, v] of Object.entries(coreJs.flattenAreas(readDir(path.join(PACKS, l))))) expect([l, k, typeof v]).toEqual([l, k, 'string']);
  });
  for (const l of langs.filter(x => x !== 'vi')) {
    const mine = coreJs.flattenAreas(readDir(path.join(PACKS, l)));
    it(`${l}: no key Vietnamese lacks, none missing, same {params}`, () => {
      const extra = Object.keys(mine).filter(k => !(k in vi) && !viBases.has(baseOf(k)));
      expect(extra).toEqual([]);
      const mineBases = new Set(Object.keys(mine).map(baseOf));
      const missing = Object.keys(vi).filter(k => !(k in mine) && !mineBases.has(baseOf(k)));
      expect(missing).toEqual([]);
      const other = Object.keys(mine).filter(k => k in vi && params(vi[k]) !== params(mine[k]));
      expect(other).toEqual([]);
    });
    it(`${l}: has a _meta with name, locale and number marks`, () => {
      const meta = JSON.parse(fs.readFileSync(path.join(PACKS, l, '_meta.json'), 'utf8'));
      for (const k of ['name', 'locale', 'html', 'decimal', 'group']) expect(typeof meta[k]).toBe('string');
    });
  }
});

describe('game-data overlays', () => {
  const names = () => [
    ...Object.keys(gameData.species).map(id => `species.${id}.name`),
    ...Object.keys(gameData.wildlife.species).map(id => `wildlife.species.${id}.name`),
    ...Object.keys(gameData.spirits.species).map(id => `spirits.species.${id}.name`),
  ];
  for (const l of fs.existsSync(OVERLAYS) ? fs.readdirSync(OVERLAYS) : []) {
    const files = readDir(path.join(OVERLAYS, l));
    it(`${l}: every leaf is a string at a path game-data has`, () => {
      const copy = JSON.parse(JSON.stringify(gameData));
      const leaves: unknown[] = [];
      const walk = (o: any) => { for (const v of Object.values(o)) (v !== null && typeof v === 'object' ? walk(v) : leaves.push(v)); };
      for (const [file, overlay] of Object.entries(files)) {
        expect(Object.keys(overlay as object).length).toBeGreaterThan(0);
        expect(coreJs.mergeOverlay(copy, overlay)).toEqual([]);
        walk(overlay);
      }
      expect(leaves.length).toBeGreaterThan(0);
      for (const v of leaves) expect(typeof v).toBe('string');
    });
    it(`${l}: names every species, wild species and Linh Thú`, () => {
      const lacking = names().filter(p => {
        const file = files[p.split('.')[0]];
        return typeof p.split('.').reduce((o: any, k) => (o == null ? o : o[k]), file) !== 'string';
      });
      expect(lacking).toEqual([]);
      expect(names().length).toBeGreaterThan(140);
    });
  }
});
