import { mergeTimeline, meetPose, orbPose, absorbPose, growPose, litAt, MERGE } from '../game/spirit-fx/merge-rules.js';
import { starProgress, copiesOfCard } from '../../../shared/duel/homes.ts';

const duel = { stars: [1, 2, 4, 8] };

describe('merge show timing', () => {
  test('the run takes longer for a longer way, within bounds', () => {
    expect(mergeTimeline({ dist: 0.1 }).run).toBe(MERGE.runMin);
    expect(mergeTimeline({ dist: 99 }).run).toBe(MERGE.runMax);
    const a = mergeTimeline({ dist: 2 }), b = mergeTimeline({ dist: 3 });
    expect(b.run).toBeGreaterThan(a.run);
  });
  test('parts follow each other; a star-up lasts longer than a plain copy', () => {
    const p = mergeTimeline({ dist: 2, lit: 2, pips: 4, up: false }), u = mergeTimeline({ dist: 2, lit: 2, pips: 4, up: true });
    expect(p.meetAt).toBeLessThan(p.orbAt); expect(p.orbAt).toBeLessThan(p.resultAt); expect(p.resultAt).toBeLessThan(p.end);
    expect(u.burstAt).toBeGreaterThan(u.resultAt); expect(u.end).toBeGreaterThan(p.end);
  });
  test('reduced motion is shorter', () => {
    expect(mergeTimeline({ dist: 3, up: true, calm: true }).end).toBeLessThan(mergeTimeline({ dist: 3, up: true }).end);
  });
  test('the copy ends on the old one and the poses stay finite', () => {
    expect(meetPose(0).come).toBe(0); expect(meetPose(1).come).toBe(1);
    for (let u = 0; u <= 1.0001; u += 0.05) for (const v of Object.values(meetPose(u))) expect(Number.isFinite(v)).toBe(true);
    expect(orbPose(1).go).toBe(1); expect(orbPose(0).go).toBe(0);
    expect(absorbPose(0.3).gx).toBeCloseTo(1, 5);
  });
  test('the grow beat ends at rest, jumps leave the ground', () => {
    expect(growPose(0).gy).toBeCloseTo(1, 5);
    let top = 0; for (let t = 0; t < 2; t += 0.02) top = Math.max(top, growPose(t).lift);
    expect(top).toBeGreaterThan(0.2);
    expect(growPose(MERGE.grow + MERGE.jumps + 0.01).done).toBe(true);
    expect(Math.max(...[0.1, 0.2, 0.3].map(t => growPose(t, true).lift))).toBe(0);
  });
  test('the pips light one by one and stop at the last', () => {
    expect(litAt(0, 2, 4)).toBe(2); expect(litAt(MERGE.pipGap * 1.01, 2, 4)).toBe(3); expect(litAt(9, 2, 4)).toBe(4);
  });
});

describe('star progress (shared/duel/homes.ts)', () => {
  test('3 copies: 3/4 toward ★3 in 4 pips', () => {
    const p = starProgress(duel, 3);
    expect(p).toMatchObject({ stars: 2, copies: 3, goal: 4, next: 3, pips: 4, filled: 3, max: false });
  });
  test('1 copy toward ★2, 7 toward ★4 (8 pips), 16 is the last star', () => {
    expect(starProgress(duel, 1)).toMatchObject({ goal: 2, pips: 2, filled: 1 });
    expect(starProgress(duel, 7)).toMatchObject({ stars: 3, goal: 8, pips: 8, filled: 7 });
    expect(starProgress(duel, 9)).toMatchObject({ stars: 4, goal: 16, pips: 8, filled: 4 });
    expect(starProgress(duel, 16)).toMatchObject({ stars: 5, max: true, goal: 0 });
  });
  test('a pip lights only when its copies are in', () => { expect(starProgress(duel, 15).filled).toBe(7); });
  test('copies from a card (stars + copies its next star still takes)', () => {
    expect(copiesOfCard(duel, 2, 1)).toBe(3); expect(copiesOfCard(duel, 1, 1)).toBe(1); expect(copiesOfCard(duel, 5, 0)).toBe(16);
  });
});
