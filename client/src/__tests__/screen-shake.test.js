// The arena's screen shake (game/screen-shake.js): only for the render, off with its setting or Giảm chuyển động.
import * as THREE from 'three';
import { Settings } from '../game/settings.js';
import { screenShake, shakeCamera, unshakeCamera } from '../game/screen-shake.js';

beforeEach(() => { screenShake.reset(); Settings.set('screenShake', true); Settings.set('reduceMotion', false); });

test('on by default; a kick moves the camera for the render and puts it back exactly', () => {
  expect(Settings.get('screenShake')).toBe(true);
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(3, 10, 7);
  expect(screenShake.kick(0.14)).toBeGreaterThan(0);
  shakeCamera(cam);
  unshakeCamera(cam);
  expect(cam.position.x).toBeCloseTo(3, 9); expect(cam.position.y).toBeCloseTo(10, 9); expect(cam.position.z).toBeCloseTo(7, 9);
});

test('capped: one kick at most maxAmp, and a budget per second', () => {
  expect(screenShake.kick(5)).toBeLessThanOrEqual(0.3);
  let sum = 0;
  for (let i = 0; i < 20; i++) sum += screenShake.kick(0.2);
  expect(sum).toBeLessThanOrEqual(0.6);
});

test('off with "Rung màn hình" off, and with Giảm chuyển động', () => {
  Settings.set('screenShake', false);
  expect(screenShake.kick(0.14)).toBe(0);
  Settings.set('screenShake', true); Settings.set('reduceMotion', true);
  expect(screenShake.kick(0.14)).toBe(0);
  const cam = new THREE.PerspectiveCamera();
  shakeCamera(cam);
  expect(cam.position.length()).toBe(0);
});
