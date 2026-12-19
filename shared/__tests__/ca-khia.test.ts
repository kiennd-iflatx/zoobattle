/**
 * Cà khịa's pure rules (shared/ca-khia.ts) against the decided numbers (grok-work/the-viec/ca-khia/kinh-te.md): pay, caps, the
 * bandage table, who wins, titles, the script.
 */
const gameData = require('../game-data.js');
const K = require('../ca-khia.js');

const R = gameData.rewards;
const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(0.051);

describe('the numbers', () => {
  it('game-data and rewards.khia pass the startup check; a broken one is refused', () => {
    expect(K.checkKhia(gameData)).toEqual([]);
    expect(K.checkKhia({ ...gameData, caKhia: { ...gameData.caKhia, even: [1.2, 1.5] } })).not.toEqual([]);
    expect(K.checkKhia({ ...gameData, rewards: { ...R, khia: { ...R.khia, win: { ...R.khia.win, weak: { coins: 1000, xp: 1 } } } } })).not.toEqual([]);
    expect(K.checkKhia({ ...gameData, rewards: { ...R, khia: undefined } })).toContain('rewards.khia: missing');
  });
  it('pays as decided: win 8K / 5K / 12K, loss 3K, help 5K / 2K / 8K, a bot × 0.5', () => {
    expect(K.payOf(R, 'start', { won: true, edge: 'even', bot: false })).toEqual({ coins: 8000, xp: 8 });
    expect(K.payOf(R, 'target', { won: true, edge: 'strong', bot: false })).toEqual({ coins: 5000, xp: 5 });
    expect(K.payOf(R, 'start', { won: true, edge: 'weak', bot: false })).toEqual({ coins: 12000, xp: 12 });
    expect(K.payOf(R, 'start', { won: false, edge: 'weak', bot: false })).toEqual({ coins: 3000, xp: 3 });
    expect(K.payOf(R, 'help', { won: true, edge: 'even', bot: false })).toEqual({ coins: 5000, xp: 5 });
    expect(K.payOf(R, 'help', { won: false, edge: 'weak', bot: false })).toEqual({ coins: 2000, xp: 2 });
    expect(K.payOf(R, 'help', { won: true, edge: 'weak', bot: false })).toEqual({ coins: 8000, xp: 8 });
    expect(K.payOf(R, 'start', { won: true, edge: 'even', bot: true })).toEqual({ coins: 4000, xp: 4 });
  });
  it('the day cap: whole under 60K, the soft floor over it, never 0', () => {
    expect(K.capCoins(R, 8000, 0)).toBe(8000);
    expect(K.capCoins(R, 8000, 56000)).toBe(4000 + Math.round(4000 * R.softDaily.floor));
    expect(K.capCoins(R, 8000, 60000)).toBe(Math.round(8000 * R.softDaily.floor));
    expect(K.capCoins(R, 0, 0)).toBe(0);
  });
  it('edges: 0.67 ≤ mine / theirs ≤ 1.5 is even', () => {
    expect(K.edgeOf(gameData, 10, 10)).toBe('even');
    expect(K.edgeOf(gameData, 16, 10)).toBe('strong');
    expect(K.edgeOf(gameData, 6, 10)).toBe('weak');
    expect(K.edgeOf(gameData, 5, 0)).toBe('strong');
  });
});

describe('the bandage (kinh-te.md §2 table)', () => {
  const T = (r: number, stronger: boolean, n: number) => K.bandageMin(gameData, 'start', r, { stronger, lostToday: n });
  it('a target who loses: 5–15 minutes', () => {
    near(K.bandageMin(gameData, 'target', 0.9), 6);
    near(K.bandageMin(gameData, 'target', 0.3), 12);
    expect(K.bandageMin(gameData, 'target', 0)).toBe(15);
    expect(K.bandageMin(gameData, 'target', 1)).toBe(5);
  });
  it('a starter who loses: 10.5 / 15 / 22.5, stronger ×1.5, ×1.25 a loss today, at most 60', () => {
    near(T(0.9, false, 0), 10.5); near(T(0.6, false, 0), 15); near(T(0.3, false, 0), 22.5);
    near(T(0.6, true, 0), 22.5); near(T(0.9, true, 2), 24.6); near(T(0.3, true, 2), 52.7);
    expect(T(0.3, true, 3)).toBe(60); expect(T(0.3, true, 99)).toBe(60);
  });
});

describe('the fight', () => {
  it('a plan is 15–30 s, locked within it, the same for the same seed', () => {
    for (let s = 1; s < 200; s++) {
      const p = K.planOf(gameData, s, 10 + (s % 7), 10);
      expect(p.ms).toBeGreaterThanOrEqual(15000); expect(p.ms).toBeLessThanOrEqual(30000);
      expect(p.lockMs).toBeGreaterThan(0); expect(p.lockMs).toBeLessThan(p.ms);
      expect(K.planOf(gameData, s, 10 + (s % 7), 10)).toEqual(p);
    }
  });
  it('the luck is small: a squad twice as strong always wins; helpers can turn a close one', () => {
    for (let s = 1; s < 300; s++) {
      const p = K.planOf(gameData, s, 20, 10);
      expect(K.outcomeOf(gameData, p, 20, 10).win).toBe(0);
      expect(K.outcomeOf(gameData, p, 10, 20).win).toBe(1);
      expect(K.outcomeOf(gameData, p, 10, 11, [0, 0]).r).toBeGreaterThan(0.5);
      expect(K.outcomeOf(gameData, p, 10, 11, [30, 0]).win).toBe(0);
    }
  });
  it('the script: blows inside the span; after the lock the loser takes most and every beast of it flies', () => {
    const p = K.planOf(gameData, 7, 10, 10), a = K.scriptOf(gameData, 7, 0, p.lockMs, [3, 2]);
    expect(a.length).toBeGreaterThan(3);
    expect(a.every((h: number[]) => h[0] >= 0 && h[0] < p.lockMs && h[2] < (h[1] === 0 ? 3 : 2) && h[3] < (h[1] === 0 ? 2 : 3) && h[4] !== 2)).toBe(true);
    const b = K.scriptOf(gameData, 7, p.lockMs, p.ms, [3, 2], 0);
    expect(b.filter((h: number[]) => h[4] === 2).map((h: number[]) => h[3])).toEqual([0, 1]);
    expect(b.every((h: number[]) => h[0] >= p.lockMs && h[0] < p.ms)).toBe(true);
    expect(K.scriptOf(gameData, 7, 0, p.lockMs, [3, 2])).toEqual(a);
  });
  it('squads: a squad row is its beasts; an empty squad has no power', () => {
    const id = Object.keys(gameData.spirits.species)[0];
    expect(K.squadOfRow({ id, s: 2, sq: [{ id, s: 1 }] })).toEqual([{ id, s: 2 }, { id, s: 1 }]);
    expect(K.squadOfRow(null)).toEqual([]);
    expect(K.squadPower(gameData, [])).toBe(0);
    expect(K.squadPower(gameData, [{ id, s: 5 }])).toBeGreaterThan(K.squadPower(gameData, [{ id, s: 1 }]));
    expect(K.squadPower(gameData, [{ id, s: 1 }, { id, s: 1 }])).toBeCloseTo(2 * K.beastPower(gameData, { id, s: 1 }));
  });
});

describe('titles', () => {
  it('what a fight counts, per role', () => {
    expect(K.countsOf(gameData, { role: 'start', won: true, helpers: 3 }).sort()).toEqual(['gangWin', 'start', 'startWin']);
    expect(K.countsOf(gameData, { role: 'start', won: false, stronger: true }).sort()).toEqual(['cockyLoss', 'loss', 'start']);
    expect(K.countsOf(gameData, { role: 'target', won: false }).sort()).toEqual(['loss', 'targetLoss']);
    expect(K.countsOf(gameData, { role: 'target', won: true, helpers: 1 })).toEqual([]);
    expect(K.countsOf(gameData, { role: 'help', won: true, rescue: true })).toEqual(['help', 'rescue']);
  });
  it('tiers and the shown one: the chosen when earned, else the highest', () => {
    const c = { startWin: 50, help: 10 };
    expect(K.titlesOf(gameData, c)).toEqual([{ id: 'king', tier: 2, n: 50 }, { id: 'helper', tier: 1, n: 10 }]);
    expect(K.shownTitle(gameData, c, 'helper')).toEqual({ id: 'helper', tier: 1 });
    expect(K.shownTitle(gameData, c, 'rooster')).toEqual({ id: 'king', tier: 2 });
    expect(K.shownTitle(gameData, {}, null)).toBeNull();
  });
});
