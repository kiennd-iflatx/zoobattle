/** Logging out must not fall back onto the device's own guest account: the start card comes back and a new guest starts clean. */
import { Auth } from '../auth.js';

function fakeStorage(init) {
  const m = new Map(Object.entries(init));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

beforeEach(() => { global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ ok: true }) })); });

test('logout drops the device secret (kept aside) so a reload has neither a session nor a device account', async () => {
  global.localStorage = fakeStorage({ 'zoo.device': 'secret-1', 'zoo.device.noted': '1' });
  await Auth.logout();
  expect(Auth.deviceToken()).toBeNull(); // the start card (firstVisit) shows
  expect(localStorage.getItem('zoo.device.kept')).toBe('secret-1'); // the old guest progress is not destroyed
  expect(localStorage.getItem('zoo.device.noted')).toBeNull();
});

test('a portal (CrazyGames) account keeps its secret on logout', async () => {
  global.localStorage = fakeStorage({ 'zoo.device': 'cg', 'zoo.device.portal': '1' });
  await Auth.logout();
  expect(Auth.deviceToken()).toBe('cg');
});
