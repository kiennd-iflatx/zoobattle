/**
 * worldSerial (game/state.js): a module that must tell "is this the world I saw" keeps this number, never the world
 * (a world held by a module variable stays alive after it is thrown away: world-leak-check.js).
 */
import { worldSerial } from '../game/state.js';

describe('worldSerial', () => {
  test('0 for none, stable per world, different per world', () => {
    const a = {}, b = {};
    expect(worldSerial(null)).toBe(0);
    expect(worldSerial(undefined)).toBe(0);
    const ia = worldSerial(a);
    expect(ia).toBeGreaterThan(0);
    expect(worldSerial(a)).toBe(ia);
    expect(worldSerial(b)).not.toBe(ia);
  });
});
