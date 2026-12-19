import { onSessionSlow, onSessionLate, firstLoadRetry, startRoute } from '../instant-play.js';
import { Portal } from '../portal/index.js';
import { blockPortalKeys } from '../portal/crazygames.js';

afterEach(() => Portal.install(null));

test('web build: a first visit (no session, no device) sees the start card; a returning device goes straight in; the portal never sees it', () => {
  const base = { portal: false, wantsMenu: false, needsLock: false, serverDown: false };
  expect(startRoute({ ...base, firstVisit: true })).toBe('menu');
  expect(startRoute({ ...base, firstVisit: false })).toBe('join');
  expect(startRoute({ ...base, portal: true, firstVisit: true })).toBe('join');
});

test('a slow session check still auto-joins on the portal, and does not reveal the menu', () => {
  expect(onSessionSlow(true)).toBe('guest-join');
  expect(onSessionSlow(false)).toBe('menu'); // other platforms keep their behaviour
});

test('a portal account that links late never reloads the page', () => {
  expect(onSessionLate()).toBe('keep-guest');
});

test('a portal first-load room request retries with a backoff, other platforms do not', () => {
  const waits = [0, 1, 2, 3, 4, 5].map(i => firstLoadRetry(true, i));
  expect(waits).toEqual([500, 1000, 2000, 2000, 2000, null]);
  expect(firstLoadRetry(false, 0)).toBeNull();
});


test('the portal swallows Escape before any game handler', () => {
  const handlers = [];
  const win = { addEventListener: (type, fn, cap) => handlers.push({ type, fn, cap }) };
  blockPortalKeys(win);
  expect(handlers).toHaveLength(1);
  expect(handlers[0].cap).toBe(true);
  const stop = jest.fn();
  handlers[0].fn({ key: 'Escape', stopImmediatePropagation: stop });
  handlers[0].fn({ key: 'a', stopImmediatePropagation: stop });
  expect(stop).toHaveBeenCalledTimes(1);
});
