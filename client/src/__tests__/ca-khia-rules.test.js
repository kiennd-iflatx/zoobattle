/** Cà khịa on the screen, the pure part (game/ca-khia/rules.js): the show's phases and blows, the card's section, the notice, titles. */
import gameData from '@shared/game-data';
import { scriptOf } from '@shared/ca-khia';
import { phaseAt, cloudOf, dueBlows, scriptFor, standOf, slotSpot, sectionOf, bandLeftMin, historyRow, noticeOf, titleLabel, titleRows, mapMarks, RUN_MS, AFTER_MS, LATE_MS } from '../game/ca-khia/rules.js';

const fight = (o = {}) => ({ id: 'r:1', at: 1000, lockAt: 1000 + 9000, endAt: 1000 + 20000, seed: 77, x: 5, z: 6, sides: [{ a: 1, squad: [{ id: 'a' }, { id: 'b' }] }, { a: 2, squad: [{ id: 'c' }] }], helpers: [[], []], win: null, ...o });
const sawExpect = (saw, exp) => { if (saw !== exp) throw new Error(`FAIL saw ${JSON.stringify(saw)} expected ${JSON.stringify(exp)}`); };

describe('the show timeline', () => {
  it('runs in, blows, a cloud round the lock, the end, then gone', () => {
    const f = fight(), [c0, c1] = cloudOf(f);
    sawExpect(phaseAt(f, 999), 'wait');
    sawExpect(phaseAt(f, f.at + 10), 'run');
    sawExpect(phaseAt(f, f.at + RUN_MS + 1), 'blows');
    sawExpect(phaseAt(f, c0), 'cloud');
    expect(c0).toBeLessThan(f.lockAt); expect(c1).toBeGreaterThan(f.lockAt); // (the cloud straddles the lock)
    sawExpect(phaseAt(f, c1), 'blows');
    sawExpect(phaseAt(f, f.endAt), 'done');
    sawExpect(phaseAt(f, f.endAt + AFTER_MS), 'gone');
  });
  it('plays the blows whose time came, and skips stale ones (a hidden tab came back)', () => {
    const f = fight(), script = [[100, 0, 0, 0, 0], [200, 1, 0, 1, 1], [5000, 0, 1, 0, 0]];
    expect(dueBlows(f, script, f.at + 50, f.at + 250).map(h => h[0])).toEqual([100, 200]);
    expect(dueBlows(f, script, f.at + 100, f.at + 250).map(h => h[0])).toEqual([200]);
    expect(dueBlows(f, script, f.at, f.at + 5000 + LATE_MS + 1).map(h => h[0])).toEqual([]); // (all older than LATE_MS by then)
  });
  it('rebuilds the server\'s script from the seed (a screen that came in mid-fight)', () => {
    const f = fight();
    expect(scriptFor(gameData, f)).toEqual(scriptOf(gameData, 77, 0, 9000, [2, 1]));
    const won = fight({ win: 1 });
    expect(scriptFor(gameData, won)).toEqual(scriptOf(gameData, 77, 0, 9000, [2, 1]).concat(scriptOf(gameData, 77, 9000, 20000, [2, 1], 1)));
    expect(scriptFor(gameData, won).filter(h => h[4] === 2).length).toBe(2); // (each loser knocked flying once)
  });
  it('stands the sides on the line between the owners, a row each, helpers a step back', () => {
    const st = standOf(fight(), { x: 0, z: 6 }, { x: 10, z: 6 });
    expect(st.sides[0].x).toBeLessThan(st.x); expect(st.sides[1].x).toBeGreaterThan(st.x);
    const a = slotSpot(st, 0, 0, 2), b = slotSpot(st, 0, 1, 2), h = slotSpot(st, 0, 0, 1, 1);
    expect(a.x).toBeCloseTo(b.x); expect(Math.abs(a.z - b.z)).toBeCloseTo(0.95);
    expect(h.x).toBeLessThan(st.sides[0].x); // (side 0's helper stands further from the middle)
    const none = standOf(fight(), null, null);
    expect(Number.isFinite(none.dx)).toBe(true);
  });
});

describe('the card section and the notice', () => {
  it('asks first, then says how many paid fights are left, or why not (the server\'s reason)', () => {
    expect(sectionOf(null)).toMatchObject({ busy: true, can: false });
    expect(sectionOf({ can: true, left: 3 })).toMatchObject({ can: true, lineKey: 'khia.leftToday', params: { n: 3 } });
    expect(sectionOf({ can: true, left: 0 })).toMatchObject({ can: true, lineKey: 'khia.noneToday' });
    expect(sectionOf({ can: false, reason: 'Người đó đang băng bó', code: 'server-khia.bandagedThem' })).toMatchObject({ can: false, line: 'Người đó đang băng bó', lineKey: null });
  });
  it('bandage minutes round up, none when over', () => {
    sawExpect(bandLeftMin(0, 5), 0);
    sawExpect(bandLeftMin(1000 + 61000, 1000), 2);
    sawExpect(bandLeftMin(1000, 2000), 0);
  });
  it('the one picked on gets who did it and the revenge button (grey while bandaged)', () => {
    const lost = noticeOf({ role: 'target', won: false, band: 10 + 5 * 60000, by: 'Tuấn', revenge: 9, line: { at: 1, k: 'targetLoss', v: 2, name: 'Tuấn', min: 5 } }, 10);
    expect(lost.title).toEqual({ key: 'khia.teasedYou', params: { name: 'Tuấn' } });
    expect(lost.revenge).toEqual({ agent: 9, can: false, min: 5 });
    expect(lost.line).toMatchObject({ key: 'khia.h_targetLoss_2', params: { name: 'Tuấn', min: 5 } });
    const won = noticeOf({ role: 'target', won: true, band: 0, by: 'Tuấn', revenge: 9 }, 10);
    expect(won.revenge).toEqual({ agent: 9, can: true, min: 0 });
    const starter = noticeOf({ role: 'start', won: true, band: 0, titleUp: { id: 'king', tier: 1 } }, 10);
    expect(starter.title.key).toBe('khia.win'); expect(starter.revenge).toBe(null); expect(starter.titleUp).toEqual({ id: 'king', tier: 1 });
    expect(noticeOf({ role: 'help', won: false }, 0).title.key).toBe('khia.loss');
  });
  it('a history row is its pack line', () => {
    expect(historyRow({ at: 5, k: 'helpWin', v: 3, name: 'An', min: 0 })).toEqual({ key: 'khia.h_helpWin_3', params: { name: 'An', min: 0 }, at: 5 });
  });
});

describe('titles and the map', () => {
  it('a title over a head is its name and tier, tiers clamped', () => {
    expect(titleLabel(null)).toBe(null);
    expect(titleLabel({ id: 'boss', tier: 3 })).toEqual({ key: 'khia.title_boss', tierKey: 'khia.tier_3', tier: 3 });
    expect(titleLabel({ id: 'boss', tier: 9 }).tier).toBe(3);
  });
  it('lists all 8 titles with the count towards the next tier; the chosen one marked', () => {
    const K = gameData.caKhia;
    const rows = titleRows(K, { title: 'king', titles: [{ id: 'king', tier: 1, n: 12 }], counts: { startWin: 12, help: 3 } });
    sawExpect(rows.length, 8);
    const king = rows.find(r => r.id === 'king'), helper = rows.find(r => r.id === 'helper');
    expect(king).toMatchObject({ tier: 1, n: 12, need: K.titles.king.tiers[1], chosen: true, max: false });
    expect(helper).toMatchObject({ tier: 0, n: 3, need: K.titles.helper.tiers[0], chosen: false });
    expect(titleRows(K, null).every(r => r.tier === 0)).toBe(true);
  });
  it('the map marks only the fights still on', () => {
    const m = new Map([['a', { id: 'a', x: 1, z: 2, over: false }], ['b', { id: 'b', x: 3, z: 4, over: true }]]);
    expect(mapMarks(m)).toEqual([{ id: 'a', x: 1, z: 2 }]);
  });
});
