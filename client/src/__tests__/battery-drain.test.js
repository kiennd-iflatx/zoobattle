import { createDrainMeter } from '../game/battery-drain.js';

const MIN = 60000;
describe('battery drain meter', () => {
  test('too short a window or too small a change is still measuring', () => {
    const m = createDrainMeter();
    expect(m.update(0.8, false, 0).state).toBe('measuring');
    expect(m.update(0.78, false, 1 * MIN).state).toBe('measuring'); // 1 min
    expect(m.update(0.795, false, 5 * MIN).state).toBe('measuring'); // 0.5 %
  });
  test('rate in %/hour once 2 min and 1 % are reached', () => {
    const m = createDrainMeter();
    m.update(0.8, false, 0);
    const r = m.update(0.79, false, 6 * MIN); // 1 % in 6 min = 10 %/h
    expect(r.state).toBe('rate');
    expect(r.perHour).toBeCloseTo(10, 5);
  });
  test('charging reports charging; a change of charging restarts the window', () => {
    const m = createDrainMeter();
    m.update(0.8, false, 0);
    expect(m.update(0.7, true, 10 * MIN).state).toBe('charging');
    expect(m.update(0.7, false, 11 * MIN).state).toBe('measuring');
    m.update(0.68, false, 21 * MIN);
    expect(m.update(0.65, false, 31 * MIN).perHour).toBeCloseTo(15, 5);
  });
  test('a level jump up while discharging restarts; a long silence restarts', () => {
    const m = createDrainMeter();
    m.update(0.8, false, 0);
    expect(m.update(0.85, false, 10 * MIN).state).toBe('measuring');
    m.update(0.80, false, 20 * MIN);
    m.update(0.75, false, 28 * MIN);
    expect(m.update(0.70, false, 36 * MIN).state).toBe('rate');
    expect(m.update(0.60, false, 80 * MIN).state).toBe('measuring'); // 40 min gap
  });
  test('no sample: none; bad numbers ignored', () => {
    const m = createDrainMeter();
    expect(m.reading().state).toBe('none');
    expect(m.update(NaN, false, 0).state).toBe('none');
  });
});
