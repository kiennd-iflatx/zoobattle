/**
 * Big numbers (ui/big-number.js → shared/big-number) and the coin juice rules (game/coin-juice-rules.js):
 * how amounts are written, how big a burst is, how an amount is shared out among its coins, how the
 * counter rolls.
 */
import { formatBig, formatFull, formatGain } from '../ui/big-number.js';
import { burstOf, sharesOf, flightOf, tickOf, rollToward, JACKPOT_K, UNIT, LAUNCH_SEC } from '../game/coin-juice-rules.js';

describe('big numbers', () => {
  it('writes compact amounts with K / M / B / T and a decimal comma, cut, never rounded up', () => {
    const cases = [[0, '0'], [7, '7'], [999, '999'], [1000, '1K'], [1200, '1,2K'], [1250, '1,25K'], [1999, '1,99K'],
      [12345, '12,3K'], [99999, '99,9K'], [100000, '100K'], [999999, '999K'], [1e6, '1M'], [1250000, '1,25M'],
      [3450000, '3,45M'], [7.8e9, '7,8B'], [9.99e12, '9,99T'], [1.234e15, '1.234T'], [-5000, '-5K']];
    for (const [n, s] of cases) expect([n, formatBig(n)]).toEqual([n, s]);
  });

  it('writes full amounts with dot groups (price tags)', () => {
    expect(formatFull(5000)).toBe('5.000');
    expect(formatFull(1250000)).toBe('1.250.000');
    expect(formatFull(999)).toBe('999');
    expect(formatFull(-45000)).toBe('-45.000');
    expect(formatFull(12.9)).toBe('12');
  });

  it('signs a gain, with a real minus for a loss; bad input is 0', () => {
    expect(formatGain(11000)).toBe('+11K');
    expect(formatGain(-7500)).toBe('−7,5K');
    expect(formatGain(0)).toBe('0');
    expect(formatBig(undefined)).toBe('0');
    expect(formatFull(NaN)).toBe('0');
    expect(formatBig('2500')).toBe('2,5K');
  });
});

describe('coin bursts', () => {
  it('grows on a log scale of the amount in thousands', () => {
    expect(burstOf(3000)).toMatchObject({ tier: 's', count: 3, ring: false, jackpot: false });
    expect(burstOf(11000)).toMatchObject({ tier: 'm', count: 6 });
    expect(burstOf(60000)).toMatchObject({ tier: 'l', count: 12, ring: true, stars: false });
    expect(burstOf(250000)).toMatchObject({ tier: 'xl', count: 24, ring: true, stars: true, jackpot: false });
    expect(burstOf(JACKPOT_K * UNIT)).toMatchObject({ tier: 'xl', jackpot: true });
  });

  it('draws fewer coins on a weak device, never more coins than the amount, nothing for nothing', () => {
    expect(burstOf(250000, { low: true }).count).toBe(10);
    expect(burstOf(11000, { low: true }).count).toBe(4);
    expect(burstOf(2).count).toBe(2);
    expect(burstOf(0)).toMatchObject({ count: 0, jackpot: false });
    expect(burstOf(-5).count).toBe(0);
    expect(burstOf(5000, { jackpot: true }).jackpot).toBe(true);
    // out of a toy / a pair in the world: never fewer than asked, never more than the amount
    expect(burstOf(6000, { min: 6 }).count).toBe(6);
    expect(burstOf(4, { min: 6 }).count).toBe(4);
    expect(burstOf(60000, { min: 6 }).count).toBe(12);
  });

  it('shares an amount out among its coins exactly', () => {
    for (const [a, n] of [[11000, 6], [7, 3], [1, 4], [1234567, 24], [0, 3]]) {
      const s = sharesOf(a, n);
      expect(s).toHaveLength(n);
      expect(s.reduce((x, y) => x + y, 0)).toBe(a);
      expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
    }
  });

  it('every coin is in the counter within the 1.5 s effect budget; ticks climb up to 12 notes', () => {
    const last = flightOf(23, 24, 1);
    expect(last.delay + last.dur).toBeLessThanOrEqual(1.5);
    expect(flightOf(0, 6, 0).delay).toBeLessThan(LAUNCH_SEC);
    expect([tickOf(0), tickOf(5), tickOf(40), tickOf(-1)]).toEqual([0, 5, 11, 0]);
  });

  it('the counter rolls up quickly and shows spending at once', () => {
    let v = 1000;
    for (let i = 0; i < 30; i++) v = rollToward(v, 51000, 1 / 60);
    expect(v).toBe(51000);
    expect(rollToward(1000, 1500, 1 / 60)).toBeGreaterThan(1000);
    expect(rollToward(1000, 1500, 1 / 60)).toBeLessThan(1500);
    expect(rollToward(9000, 4000, 1 / 60)).toBe(4000);
  });
});
