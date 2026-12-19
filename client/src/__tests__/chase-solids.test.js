import * as THREE from 'three';
import { stepSolids, solidAt, dropSolids } from '../game/chase-solids.js';

describe('chase solids: the drawn scene folded into a height band grid', () => {
  const root = new THREE.Group();
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 4), new THREE.MeshBasicMaterial()); roof.position.set(10, 4, 10); // a roof 3.85-4.15 m up
  const ground = new THREE.Mesh(new THREE.BoxGeometry(50, 0.2, 50), new THREE.MeshBasicMaterial()); ground.position.set(0, 0, 0);
  root.add(roof, ground);
  const world = { staticRoot: root };
  beforeAll(() => { dropSolids(); expect(stepSolids(world, 1000)).toBe(true); });
  test('inside the roof: solid', () => expect(solidAt(10, 4, 10)).toBe(true));
  test('under the roof, the camera line passes', () => expect(solidAt(10, 1.5, 10)).toBe(false));
  test('over the roof, it passes', () => expect(solidAt(10, 5, 10)).toBe(false));
  test('the ground is no blocker', () => expect(solidAt(0, 0.3, 0)).toBe(false));
});
