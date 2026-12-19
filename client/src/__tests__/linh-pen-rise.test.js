/** The pen's level-up moment, brought back from the old Chuồng Quý (game/linh-pen/pen-rise-rules.js, pen-rise.js). */
import { riseAt, RISE, levelsUp, showsRise } from '../game/linh-pen/pen-rise-rules.js';
import vi from '../../../shared/i18n/vi/pen.json';
import en from '../../../shared/i18n/en/pen.json';

describe('the pen level-up timeline', () => {
  it('sinks the old pen, then raises the new one storey by storey, in 3-4 s', () => {
    expect(riseAt(0)).toEqual({ old: 1, house: 0 });
    expect(riseAt(RISE.sink[1]).old).toBe(0);
    expect(riseAt(RISE.floors[0] - 0.01).house).toBe(0);
    expect(riseAt(RISE.floors[1] + RISE.step).house).toBeCloseTo(2 / RISE.floors.length, 5);
    expect(riseAt(RISE.end).house).toBe(1);
    expect(RISE.end).toBeGreaterThanOrEqual(3); expect(RISE.end).toBeLessThanOrEqual(4);
  });
  it('plays only for a step up in a pen already standing, never at the first draw', () => {
    expect(levelsUp(-1, 0)).toBe(false); expect(levelsUp(-1, 3)).toBe(false);
    expect(levelsUp(0, 1)).toBe(true); expect(levelsUp(2, 3)).toBe(true);
    expect(levelsUp(3, 3)).toBe(false); expect(levelsUp(3, 2)).toBe(false);
  });
  it('plays the whole show only into a new family, a plain step is a short cue', () => {
    const form = lv => (lv < 4 ? 'straw' : 'bamboo');
    expect(showsRise(3, 4, form)).toBe(true); expect(showsRise(1, 2, form)).toBe(false); expect(showsRise(-1, 4, form)).toBe(false);
  });
  it('has its words in both languages', () => { for (const k of ['riseLevel', 'skip']) { expect(vi[k]).toBeTruthy(); expect(en[k]).toBeTruthy(); } expect(vi.riseLevel).toContain('{level}'); });
});
