/** A sign box (kit.signMats: five faces one material, the front another) is two draw groups, not six, and keeps its faces. */
import * as THREE from 'three';
import { kit, G, add } from '../engine/kit.js';

describe('sign boxes', () => {
  test('five side faces are one group, the front another, over the same triangles', () => {
    const side = new THREE.MeshBasicMaterial(), front = new THREE.MeshBasicMaterial();
    const src = G.box(2, 1, 0.1);
    const m = add(src, [side, side, side, side, front, side], 0, 0, 0, null);
    expect(m.material).toEqual([side, front]);
    expect(m.geometry.groups).toEqual([{ start: 0, count: 30, materialIndex: 0 }, { start: 30, count: 6, materialIndex: 1 }]);
    expect(m.geometry.index.count).toBe(36);
    expect([...m.geometry.index.array].sort((a, b) => a - b)).toEqual([...src.index.array].sort((a, b) => a - b));
    // the front group holds the +z face (vertices 16..19 of a box geometry)
    expect([...m.geometry.index.array.slice(30)].every(i => i >= 16 && i < 20)).toBe(true);
    expect(add(src, [side, side, side, side, front, side], 0, 0, 0, null).geometry).toBe(m.geometry); // one geometry per source
    expect(src.groups.length).toBe(6); // the shared box is untouched
  });
  test('other material arrays stay as given', () => {
    const a = new THREE.MeshBasicMaterial(), b = new THREE.MeshBasicMaterial();
    const m = add(G.box(1, 1, 1), [a, b, a, b, a, b], 0, 0, 0, null);
    expect(m.material.length).toBe(6);
    expect(m.geometry.groups.length).toBe(6);
  });
});
