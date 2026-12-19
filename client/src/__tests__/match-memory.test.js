/** A match the page reloaded in the middle of says so once (game/match-memory.js); one still on screen does not. */
import { MatchMemory } from '../game/match-memory.js';

jest.useFakeTimers();
const store = {};
beforeAll(() => { global.sessionStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }; });

describe('MatchMemory', () => {
  it('tells the kinds left over once, and not one that is back on screen', () => {
    MatchMemory.mark('duel'); MatchMemory.mark('race');
    MatchMemory.alive('duel', () => true);
    const told = [];
    MatchMemory.check(k => told.push(k), 1000);
    MatchMemory.check(k => told.push(k + '2'), 1000); // (only the first join of a page)
    jest.advanceTimersByTime(1000);
    expect(told).toEqual(['race']);
    expect(store.zoo_match_open).toBeUndefined();
  });
  it('a match that ended properly leaves no mark', () => {
    MatchMemory.mark('race'); MatchMemory.clear('race');
    expect(store.zoo_match_open).toBeUndefined();
  });
});
