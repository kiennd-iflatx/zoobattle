/** The device id of a guest's telemetry (game/newbie-device.js): made once, kept, valid for the server; webdriver flag. */
import { deviceId, automated } from '../game/newbie-device.js';

beforeEach(() => {
  const store = new Map();
  global.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  global.crypto = require('crypto').webcrypto;
});

test('one id per device, kept between calls, in the shape the server accepts', () => {
  const a = deviceId();
  expect(a).toMatch(/^[a-z0-9]{8,32}$/);
  expect(deviceId()).toBe(a);
});

test('no storage: no id (the server uses the socket)', () => {
  global.localStorage = { getItem() { throw new Error('private'); }, setItem() { throw new Error('private'); } };
  expect(deviceId()).toBeUndefined();
});

test('webdriver is reported', () => {
  global.navigator = { webdriver: true };
  expect(automated()).toBe(true);
  global.navigator = { webdriver: false };
  expect(automated()).toBe(false);
});
