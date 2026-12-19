/** A Linh Thú's head tag (Sở Thú, the home) has words: it has only a tagName, never a name (an empty tag is a black bar). */
import { tagLabel, petParts, petTagShows, petTagFade, revealPetTag } from '../ui/tag-anchor.js';

describe('head tag words', () => {
  test('a Linh Thú shows its tag name, never empty', () => {
    const pet = { isPet: true, tagName: 'Bạch Hạc ★★' };
    expect(tagLabel(pet)).toBe('Bạch Hạc ★★');
    expect(tagLabel(pet, n => n).trim().length).toBeGreaterThan(2);
  });
  test('a squad tag adds how many others walk with the lead', () => {
    expect(tagLabel({ isPet: true, tagName: 'Bạch Hạc ★★', squadSize: 5 })).toBe('Bạch Hạc ★★ +4');
  });
  test('a person shows their (shown) name', () => {
    expect(tagLabel({ name: 'Minh' }, n => `>${n}`)).toBe('>Minh');
  });
});

describe('a companion tag is light', () => {
  const g = (x, z) => ({ position: { x, z } });
  const me = { g: g(0, 0) };
  test('mine: no tag at all', () => {
    expect(petTagShows({ isPet: true, owner: me, tagName: 'A ★', g: g(1, 0) }, me, 0)).toBe(false);
  });
  test("another's: hidden far, shows a few seconds when near, again after going away", () => {
    const p = { isPet: true, tagName: 'A ★', g: g(20, 0) };
    expect(petTagShows(p, me, 0)).toBe(false);
    p.g = g(2, 0);
    expect(petTagShows(p, me, 10)).toBe(true);
    expect(petTagShows(p, me, 20)).toBe(false);
    expect(petTagShows(p, me, 21)).toBe(false); // still near: not again
    p.g = g(30, 0); petTagShows(p, me, 22); p.g = g(2, 0);
    expect(petTagShows(p, me, 30)).toBe(true);
  });
  test('a tap shows it and it fades out', () => {
    const p = { isPet: true, tagName: 'A ★', g: g(20, 0) };
    revealPetTag(p, 100);
    expect(petTagShows(p, me, 101)).toBe(true);
    expect(petTagFade(p, 104.8)).toBeLessThan(1);
    expect(petTagShows(p, me, 106)).toBe(false);
  });
});

describe('a tag in two parts', () => {
  test('name and tail (stars, +N): the tail never gets cut', () => {
    expect(petParts({ isPet: true, tagName: 'Kỳ Nhông Lửa Salamander ★★', squadSize: 3 })).toEqual(['Kỳ Nhông Lửa Salamander', '★★ +2']);
    expect(petParts({ isPet: true, tagName: 'Cóc Tía' })).toEqual(['Cóc Tía', '']);
  });
});
