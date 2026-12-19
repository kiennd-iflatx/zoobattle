import { nextRatio, median, SLOW_MS, FLOOR } from '../game/frame-budget-rules.js';

describe('frame budget', () => {
  test('a device keeping up keeps its resolution', () => {
    expect(nextRatio(16.7, 2)).toBe(2);
    expect(nextRatio(33.4, 1.5)).toBe(1.5);   // a phone capped at 30 fps (battery saving)
    expect(nextRatio(SLOW_MS, 2)).toBe(2);
    expect(nextRatio(0, 2)).toBe(2);          // no frames measured
  });
  test('a slow one steps down towards one pixel per CSS pixel, never below', () => {
    expect(nextRatio(60, 2)).toBe(1.6);
    expect(nextRatio(60, 1.6)).toBe(1.25);
    expect(nextRatio(60, 1.25)).toBe(FLOOR);
    expect(nextRatio(60, 1)).toBe(1);
    expect(nextRatio(60, 0.75)).toBe(0.75);   // a screen already under 1 (old phones) is left alone
  });
  test('the middle frame counts, not a few hitches', () => {
    expect(median([16, 17, 16, 900, 16])).toBe(16);
    expect(median([50, 60])).toBe(55);
    expect(median([])).toBe(0);
  });
});

import { cutAt, upper, judge, crowdLimits, crowdWouldCut, peopleCap, CROWD_MAX, UP_WINDOWS, BOUNCE_MS, SLOW_WINDOWS } from '../game/frame-budget-rules.js';

const LIM = { full: 24, shown: 80, spirits: 18, pets: 40, teamAll: true, keepM: 22, far: 250, inst: 120 }; // crowd-lod CROWD.medium
const start = (o = {}) => ({ ratio: 2, crowd: 0, slow: 0, fast: 0, up: UP_WINDOWS, upAt: 0, ...o });
const run = (st, mids, canCut, t0 = 0) => mids.reduce((s, m, i) => judge(m, s, typeof canCut === 'function' ? canCut(s) : canCut, t0 + i * 4000), st);

describe('the resolution first, then far people to pictures', () => {
  it('slow: the resolution steps down first even in a crowd', () => {
    const s = run(start(), [60], true);
    expect(s).toMatchObject({ crowd: 0, ratio: 1.6 });
  });
  it('a smooth or a 30 fps device changes nothing, crowd or not', () => {
    for (const mid of [16.7, 33.4, 0]) expect(run(start(), Array(20).fill(mid), true)).toMatchObject({ ratio: 2, crowd: 0 });
  });
  it('at the floor and still slow in a crowd: a crowd step after SLOW_WINDOWS windows', () => {
    let s = run(start({ ratio: 1 }), Array(SLOW_WINDOWS - 1).fill(42), true);
    expect(s.crowd).toBe(0);
    s = judge(42, s, true, 0);
    expect(s).toMatchObject({ crowd: 1, ratio: 1 });
  });
  it('a severely slow window at the floor takes the step at once; nothing to cut waits', () => {
    expect(judge(60, start({ ratio: 1 }), true, 0).crowd).toBe(1);
    expect(judge(60, start({ ratio: 1 }), false, 0).crowd).toBe(0);
  });
  it('never more than CROWD_MAX steps', () => {
    expect(run(start({ ratio: 1 }), Array(20).fill(60), st => st.crowd < CROWD_MAX).crowd).toBe(CROWD_MAX);
  });
  it('a step comes back after UP_WINDOWS smooth windows; one that bounces waits twice as long', () => {
    let s = run(start({ ratio: 1, crowd: 2 }), Array(UP_WINDOWS).fill(20), true);
    expect(s.crowd).toBe(1);
    const back = s.upAt;
    s = judge(42, s, true, back + 4000); s = judge(42, s, true, back + 8000);
    expect(s.crowd).toBe(2);
    expect(s.up).toBe(UP_WINDOWS * 2);
    s = run(s, Array(UP_WINDOWS).fill(20), true, back + BOUNCE_MS * 3);
    expect(s.crowd).toBe(2);
    s = run(s, Array(UP_WINDOWS).fill(20), true, back + BOUNCE_MS * 6);
    expect(s.crowd).toBe(1);
  });
});

describe('crowd limits per step: never a Linh Thú or a companion', () => {
  it('step 0 is the quality row; steps only move far people', () => {
    expect(crowdLimits(LIM, 0)).toBe(LIM);
    for (let n = 1; n <= CROWD_MAX; n++) expect(crowdLimits(LIM, n)).toMatchObject({ spirits: 18, pets: 40, teamAll: true, full: 24 });
    expect(crowdLimits(LIM, 1)).toMatchObject({ shown: 40, keepM: 13, inst: 60 });
    expect(crowdLimits(LIM, 2)).toMatchObject({ shown: 27, keepM: 10, inst: 40 });
  });
  it('a step is taken only when more players are on screen than it still draws as people', () => {
    expect(peopleCap(LIM)).toBe(144);
    expect(peopleCap(crowdLimits(LIM, 1))).toBe(84);
    expect(crowdWouldCut(LIM, 0, { others: 60 })).toBe(false);
    expect(crowdWouldCut(LIM, 0, { others: 100 })).toBe(true);
    expect(crowdWouldCut(LIM, CROWD_MAX, { others: 400 })).toBe(false);
  });
});

import { raiseRatio, RATIO_UP_WINDOWS, RATIO_UP_MS } from '../game/frame-budget-rules.js';

describe('dynamic resolution', () => {
  const st = (o = {}) => ({ ratio: 2, crowd: 0, slow: 0, fast: 0, up: UP_WINDOWS, upAt: 0, ...o });
  const go = (s, mids, cap, t0 = 0) => mids.reduce((x, m, i) => judge(m, x, false, t0 + i * 4000, cap), s);

  it('a 2015 iPad at Cao (25 fps, 39.5 ms) steps down; a phone capped at 30 fps does not', () => {
    expect(go(st(), [39.5, 39.5], 2).ratio).toBe(1.6);
    expect(go(st(), Array(10).fill(33.4), 2).ratio).toBe(2);
  });

  it('steps back up after RATIO_UP_WINDOWS smooth windows, never over the cap', () => {
    let s = go(st({ ratio: 1.25 }), Array(RATIO_UP_WINDOWS - 1).fill(RATIO_UP_MS - 4), 2);
    expect(s.ratio).toBe(1.25);
    s = judge(RATIO_UP_MS - 4, s, false, 99000, 2);
    expect(s.ratio).toBe(1.6);
    s = go(s, Array(RATIO_UP_WINDOWS * 3).fill(10), 2, 200000);
    expect(s.ratio).toBe(2);
    expect(raiseRatio(1.9, 2)).toBe(2);
  });

  it('a raise that is slow again within 20 s goes back down and stays (no flicker)', () => {
    let s = go(st({ ratio: 1.25 }), Array(RATIO_UP_WINDOWS).fill(15), 2, 0);
    expect(s.ratio).toBe(1.6);
    const at = s.rUpAt;
    s = judge(45, s, false, at + 15000, 2); s = judge(45, s, false, at + 19000, 2);
    expect(s.ratio).toBe(1.25);
    expect(s.rLock).toBe(true);
    s = go(s, Array(RATIO_UP_WINDOWS * 2).fill(10), 2, at + 60000);
    expect(s.ratio).toBe(1.25);
  });

  it('crowd steps come back before the resolution', () => {
    let s = go(st({ ratio: 1.25, crowd: 1 }), Array(UP_WINDOWS).fill(15), 2);
    expect(s).toMatchObject({ crowd: 0, ratio: 1.25 });
  });

  it('30–50 fps holds where it is (between the two marks)', () => {
    expect(go(st({ ratio: 1.6 }), Array(20).fill(25), 2).ratio).toBe(1.6);
  });
});

describe('upper', () => {
  it('a pace slipping between 33 and 50 ms is slow; a few hitches are not', () => {
    expect(upper([33, 50, 33, 50, 50, 33, 50, 33, 50, 50])).toBe(50);
    expect(upper([16, 16, 16, 16, 16, 16, 16, 90, 90, 16])).toBe(16);
    expect(upper([])).toBe(0);
  });
});

describe('cutAt', () => {
  it('jumps over the steps that cut nothing here', () => {
    expect(cutAt(LIM, 0, { others: 3 })).toBe(-1);
    expect(cutAt(LIM, 0, { others: 100 })).toBe(0);
    expect(cutAt(LIM, 1, { others: 100 })).toBe(1);
  });
});

describe('resolution changes are rare', () => {
  test('no second change within RATIO_GAP_MS, either way', () => {
    let s = judge(60, { ratio: 2, crowd: 0, slow: 0, fast: 0, up: 8 }, false, 100000, 2);
    expect(s.ratio).toBeLessThan(2);
    const r = s.ratio;
    s = judge(60, s, false, 104000, 2);
    expect(s.ratio).toBe(r);
    s = judge(60, s, false, 100000 + 15000, 2);
    expect(s.ratio).toBeLessThan(r);
  });
});
