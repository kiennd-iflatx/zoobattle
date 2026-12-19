import { placeCue, inFinalStretch, windLevel, PLACE_CUE_GAP_MS } from '../game/lane-race/audio-rules.js';

describe('lane race sound rules', () => {
  test('place cue: up, down, none', () => {
    expect(placeCue(3, 2, 10000, 0)).toBe('lane_pass');
    expect(placeCue(2, 3, 10000, 0)).toBe('lane_passed');
    expect(placeCue(2, 2, 10000, 0)).toBeNull();
    expect(placeCue(null, 2, 10000, 0)).toBeNull();
  });
  test('place cue is rate-limited to once per 1.5 s', () => {
    expect(placeCue(3, 2, 10000 + PLACE_CUE_GAP_MS - 1, 10000)).toBeNull();
    expect(placeCue(3, 2, 10000 + PLACE_CUE_GAP_MS, 10000)).toBe('lane_pass');
  });
  test('final stretch is the last 10 % and ends at the line', () => {
    expect(inFinalStretch(899, 1000)).toBe(false);
    expect(inFinalStretch(900, 1000)).toBe(true);
    expect(inFinalStretch(999, 1000)).toBe(true);
    expect(inFinalStretch(1000, 1000)).toBe(false);
    expect(inFinalStretch(5, 0)).toBe(false);
  });
  test('wind level is clamped', () => {
    expect(windLevel(0, 25)).toBe(0);
    expect(windLevel(500, 25)).toBe(1);
    expect(windLevel(10, 0)).toBe(0);
  });
});
