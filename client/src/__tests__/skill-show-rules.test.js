/**
 * The skill show library and its cut-in rules (game/skill-show): every skill has a look line, every template builds a show whose
 * hits land inside it, and the cut-in rules never let a skill get boring (rarity gating, first use, memory, big turns, settings).
 */
import gameData from '@shared/game-data';
import { cutKind, memory, layoutOf, CUT_SETTINGS } from '../game/skill-show/cut-rules.js';
import { entries, showOf, ELEMENTS } from '../game/skill-show/library.js';

const store = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };

describe('library coverage', () => {
  const skills = entries().filter(e => e.type === 'skill');
  test('every Linh Thú has exactly one look and a duel act name', () => {
    const species = Object.keys(gameData.spirits.species);
    expect(skills.map(e => e.id).sort()).toEqual(species.slice().sort());
    for (const e of skills) {
      expect(gameData.skillLooks.templates[e.template]).toBeTruthy();
      expect(gameData.creatures[e.id].element).toBe(e.el);
      expect(gameData.spirits.species[e.id].rarity).toBe(e.tier);
    }
  });
  test('each element has an ordinary hit and a Thần Thú', () => {
    for (const el of ELEMENTS) { expect(entries().some(e => e.id === `basic_${el}`)).toBe(true); expect(entries().some(e => e.id === `divine_${el}`)).toBe(true); }
  });
  test('every show builds: moves, effects and hits in time, the last blow inside the show', () => {
    for (const e of entries()) {
      const S = showOf(e, { small: 1 });
      expect(S.moves.length).toBeGreaterThan(0); expect(S.fx.length).toBeGreaterThan(0); expect(S.hits.length).toBeGreaterThan(0);
      const last = S.hits[S.hits.length - 1];
      expect(last.at).toBeLessThan(S.end);
      for (const [at, fn] of S.fx) { expect(at).toBeLessThan(S.end); expect(typeof fn).toBe('function'); }
      expect(S.hits.every((h, i) => i === 0 || h.at >= S.hits[i - 1].at)).toBe(true);
      expect(['hit', 'skill', 'big']).toContain(last.tier);
    }
  });
  test('a whole skill fits the budget: the last blow lands by 1.4 s', () => {
    for (const e of entries().filter(x => x.type !== 'divine')) expect(showOf(e, { small: 1 }).hits.pop().at).toBeLessThanOrEqual(1400);
  });
});

describe('cut-in rules', () => {
  test('only epic and legendary get a band; the rest a name pop', () => {
    expect(cutKind({ tier: 'common' })).toBe('pop');
    expect(cutKind({ tier: 'rare' })).toBe('pop');
    expect(cutKind({ tier: 'epic' })).toBe('full');
    expect(cutKind({ tier: 'legendary' })).toBe('full');
  });
  test('the first use is full, later ones mini, and a skill of the last matches starts mini', () => {
    expect(cutKind({ tier: 'epic', seenInMatch: true })).toBe('mini');
    expect(cutKind({ tier: 'legendary', seenRecently: true })).toBe('mini');
  });
  test('a big scene in the turn shrinks the cut-in', () => {
    expect(cutKind({ tier: 'legendary', bigTurn: true })).toBe('mini');
    expect(cutKind({ tier: 'rare', bigTurn: true })).toBe('pop');
  });
  test('Thần Thú: two bands, one when Short, mini when Off', () => {
    expect(cutKind({ tier: 'divine', divine: true })).toBe('divine');
    expect(cutKind({ tier: 'divine', divine: true, setting: 'short' })).toBe('full');
    expect(cutKind({ tier: 'divine', divine: true, setting: 'off' })).toBe('mini');
  });
  test('the setting: Short is mini for all, Off only the name', () => {
    expect(CUT_SETTINGS).toEqual(['full', 'short', 'off']);
    expect(cutKind({ tier: 'legendary', setting: 'short' })).toBe('mini');
    expect(cutKind({ tier: 'legendary', setting: 'off' })).toBe('pop');
  });
  test('the memory keeps the skills of the last three matches', () => {
    const s = store();
    for (const m of [['a'], ['b', 'b'], ['c'], ['d']]) memory.save(m, s);
    expect(memory.seen('a', s)).toBe(false);
    for (const id of ['b', 'c', 'd']) expect(memory.seen(id, s)).toBe(true);
    expect(memory.load(s)).toEqual([['b'], ['c'], ['d']]);
  });
  test('layouts vary: the same beast always the same, never twice in a row, all of them used', () => {
    expect(layoutOf('bach_ho', 'kim')).toEqual(layoutOf('bach_ho', 'kim'));
    const used = new Set();
    for (const e of entries().filter(x => x.type === 'skill')) { const l = layoutOf(e.id, e.el); used.add(l.index); expect(layoutOf(e.id, e.el, l.index).index).not.toBe(l.index); }
    expect(used.size).toBe(gameData.skillLooks.cut.layouts.length);
  });
});
