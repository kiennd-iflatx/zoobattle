import { remotePosture } from '../game/ride-posture.js';

describe('remotePosture', () => {
  test('a reported posture wins', () => {
    expect(remotePosture('sit', true)).toBe('sit');
    expect(remotePosture('ride', false)).toBe('ride');
  });
  test('a mounted model with no reported posture stays seated (arena bots)', () => {
    expect(remotePosture(undefined, true)).toBe('ride');
    expect(remotePosture(null, true)).toBe('ride');
  });
  test('off a mount, no posture', () => {
    expect(remotePosture(undefined, false)).toBe(null);
  });
});
