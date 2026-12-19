/**
 * Tier floors of the Linh Thú skills (game-data skillLooks tiers.<tier>.finish): the landing of a rare skill is clearly more than an
 * ordinary hit, an epic more than a rare, a legendary more than an epic, at every graphics level; the landing's bloom, rings and sparks,
 * the flash (epic up), the dim (legendary), the aftershocks and the stronger shake come by tier, and Medium keeps the look of High.
 * The counts are what the effects kit is asked for (helpers/skill-measure.js), no browser.
 */
import gameData from '@shared/game-data';
import { cutKind } from '../game/skill-show/cut-rules.js';
import { allSkills, basics, measure } from './helpers/skill-measure.js';

const T = gameData.skillLooks.tiers, FLOOR = { rare: { area: 40, sprites: 40 }, epic: { area: 90, sprites: 65 }, legendary: { area: 270, sprites: 80 } };
const by = (tier, q) => allSkills().filter(e => e.tier === tier).map(e => measure(e, q));
const min = (rows, f) => Math.min(...rows.map(f)), med = (rows, f) => rows.map(f).sort((a, b) => a - b)[rows.length >> 1];

describe('the tier finish in data', () => {
  test('escalates: bloom, rings, sparks, rays, aftershocks, shake; a flash from epic, a dim for legendary', () => {
    const [r, e, l] = ['rare', 'epic', 'legendary'].map(t => T[t].finish);
    for (const k of ['glow', 'rings', 'sparks', 'rays', 'pops', 'shake', 'flash', 'dim']) { expect(e[k]).toBeGreaterThanOrEqual(r[k]); expect(l[k]).toBeGreaterThanOrEqual(e[k]); }
    expect(r.flash).toBe(0); expect(e.flash).toBeGreaterThan(0); expect(l.flash).toBeGreaterThan(e.flash);
    expect(e.dim).toBe(0); expect(l.dim).toBeGreaterThan(0);
    expect(r.rings).toBeGreaterThanOrEqual(2);
    expect(gameData.duelFeel.stopByRarity.rare).toBeLessThan(gameData.duelFeel.stopByRarity.epic);
    expect(gameData.duelFeel.stopByRarity.epic).toBeLessThan(gameData.duelFeel.stopByRarity.legendary);
  });
  test('epic and legendary get the painting band, rare a name pop', () => {
    expect(cutKind({ tier: 'rare' })).toBe('pop');
    expect(cutKind({ tier: 'epic' })).toBe('full'); expect(cutKind({ tier: 'legendary' })).toBe('full');
  });
});

describe('every Linh Thú skill reaches its tier floor', () => {
  for (const q of ['high', 'medium']) for (const tier of ['rare', 'epic', 'legendary']) {
    test(`${tier} at ${q}: the landing is no weaker than the floor and has 3+ kinds of layer`, () => {
      const rows = by(tier, q), f = FLOOR[tier], k = q === 'high' ? 1 : 0.5;
      for (const r of rows) {
        expect([r.id, r.land.area >= f.area * k]).toEqual([r.id, true]);
        expect([r.id, r.land.sprites >= f.sprites * k]).toEqual([r.id, true]);
        expect([r.id, r.land.kinds >= 3]).toEqual([r.id, true]);
      }
    });
  }
  test('the tiers do not overlap: the weakest of a tier beats the middle of the one below (and the ordinary hit)', () => {
    const o = basics().map(e => measure(e, 'high')), [r, e, l] = ['rare', 'epic', 'legendary'].map(t => by(t, 'high'));
    expect(min(r, x => x.land.area)).toBeGreaterThan(Math.max(...o.map(x => x.land.area)) * 2);
    expect(min(e, x => x.land.area)).toBeGreaterThan(med(r, x => x.land.area));
    expect(min(l, x => x.land.area)).toBeGreaterThan(med(e, x => x.land.area));
  });
  test('Medium keeps the look: over a third of the landing area and a ceiling on the whole show', () => {
    for (const e of allSkills()) {
      const h = measure(e, 'high'), m = measure(e, 'medium');
      expect([e.id, m.land.area >= h.land.area * 0.35]).toEqual([e.id, true]);
      expect([e.id, m.sprites <= h.sprites * 0.8]).toEqual([e.id, true]);
    }
  });
});
