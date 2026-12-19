import { claimBigWord, releaseBigWord, keepOut } from '../ui/big-word.js';

describe('big word: one at a time', () => {
  test('a new big word hides the one before it', () => {
    const hidden = [];
    claimBigWord('game', null, () => hidden.push('game'));
    claimBigWord('raid', null, () => hidden.push('raid'));
    expect(hidden).toEqual(['game']);
    claimBigWord('raid', null, () => hidden.push('raid')); // the same owner again: nothing else to hide
    expect(hidden).toEqual(['game']);
    releaseBigWord('raid');
    claimBigWord('film', null, () => hidden.push('film'));
    expect(hidden).toEqual(['game']); // released words are not hidden twice
  });
  test('floating words keep out of the band, above it when there is room', () => {
    const band = [{ top: 280, bottom: 350, left: 0, right: 400 }];
    expect(keepOut(100, 20, band)).toBe(100);
    expect(keepOut(300, 20, band)).toBe(280 - 6 - 20);
    expect(keepOut(360, 20, band)).toBe(254);
    const high = [{ top: 40, bottom: 110, left: 0, right: 400 }];
    expect(keepOut(80, 20, high)).toBe(110 + 6 + 20); // no room above: under it
    expect(keepOut(300, 20, [])).toBe(300);
  });
});
