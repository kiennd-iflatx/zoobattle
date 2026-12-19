import * as THREE from 'three';
import { orbitPosition } from '../engine/engine.js';

describe('orbitPosition (camera put back after first-person view)', () => {
  test('sits DIST from the target at the fixed tilt and yaw', () => {
    const t = new THREE.Vector3(10, 0.6, -4);
    const p = orbitPosition(t, 0.7, 0.9, 33);
    expect(p.distanceTo(t)).toBeCloseTo(33, 5);
    expect(Math.acos((p.y - t.y) / 33)).toBeCloseTo(0.9, 5);
    expect(Math.atan2(p.x - t.x, p.z - t.z)).toBeCloseTo(0.7, 5);
  });
});
