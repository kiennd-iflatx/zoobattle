/** The wardrobe's taps (ui/wardrobe-wish.js): shown at once, the last tap wins, a refusal gives back what is worn. */
import { createWish } from '../ui/wardrobe-wish.js';

function setup() {
  jest.useFakeTimers();
  const worn = { character: 'nana', hat: null }, sent = [];
  const wish = createWish({ actual: p => worn[p], send: (p, v) => sent.push([p, v]), changed: () => {} });
  return { worn, sent, wish };
}
afterEach(() => jest.useRealTimers());

test('a tap shows at once and is asked once', () => {
  const { worn, sent, wish } = setup();
  wish.tap('character', 'kid');
  expect(wish.value('character')).toBe('kid');
  worn.character = 'kid'; wish.settle(); wish.answer(true);
  expect(sent).toEqual([['character', 'kid']]);
  worn.character = 'dad'; // changed elsewhere: no wish left over it
  expect(wish.value('character')).toBe('dad');
});

test('quick taps end on the last one, one question at a time', () => {
  const { worn, sent, wish } = setup();
  wish.tap('character', 'kid'); wish.tap('character', 'dad'); wish.tap('character', 'pink');
  expect(sent).toEqual([['character', 'kid']]);
  worn.character = 'kid'; wish.settle();
  expect(wish.value('character')).toBe('pink');
  wish.answer(true);
  expect(sent).toEqual([['character', 'kid'], ['character', 'pink']]);
});

test('back to the first one before the answer is asked too (its news may still show the old one)', () => {
  const { sent, wish } = setup();
  wish.tap('hat', 'beanie'); wish.tap('hat', null);
  wish.answer(true);
  expect(sent).toEqual([['hat', 'beanie'], ['hat', null]]);
});

test('refused, or no answer: what is really worn comes back, and the next wish goes out', () => {
  const { sent, wish } = setup();
  wish.tap('hat', 'beanie'); wish.tap('character', 'kid');
  wish.answer(false);
  expect(wish.value('hat')).toBe(null);
  expect(sent[1]).toEqual(['character', 'kid']);
  jest.advanceTimersByTime(5000);
  expect(wish.value('character')).toBe('nana');
});
