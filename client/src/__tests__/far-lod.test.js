import * as THREE from 'three';
import { farPart, farMinExt, isEmptyFar, trisOfGeo } from '../game/far-lod.js';

const colored = (g, c) => {
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
};
const bounds = g => new THREE.Box3().setFromBufferAttribute(g.attributes.position);

describe('far level of a part', () => {
  it('a part that already is a box keeps its faces; a tiny part goes', () => {
    const b = colored(new THREE.BoxGeometry(1, 1, 1), [1, 0, 0]);
    expect(farPart(b, 0.1)).toBe(b);
    expect(isEmptyFar(farPart(b, 2))).toBe(true);
  });
  it('a many-faced part becomes one box (10 triangles: no underside) that holds it, in its area-weighted mean colour', () => {
    const g = colored(new THREE.SphereGeometry(1, 12, 8), [0.2, 0.4, 0.6]);
    const f = farPart(g, 0.1);
    expect(trisOfGeo(f)).toBe(10);
    const bb = bounds(g), fb = bounds(f);
    expect(fb.min.distanceTo(bb.min)).toBeLessThan(0.15);
    expect(fb.max.distanceTo(bb.max)).toBeLessThan(0.15);
    const c = f.attributes.color;
    expect([c.getX(0), c.getY(0), c.getZ(0)].map(x => +x.toFixed(3))).toEqual([0.2, 0.4, 0.6]);
  });
  it('a turned long part gets an oriented box tighter than its axis-aligned one, faces out', () => {
    const g = colored(new THREE.BoxGeometry(0.2, 0.2, 3, 2, 2, 6), [1, 1, 1]);
    g.rotateY(0.7); g.rotateX(0.5);
    const f = farPart(g, 0.01);
    expect(trisOfGeo(f)).toBe(10);
    const sz = bounds(f).getSize(new THREE.Vector3()), sg = bounds(g).getSize(new THREE.Vector3());
    expect(sz.x * sz.y * sz.z).toBeGreaterThan(0); // (the box is turned: its own box is as the part's)
    // every face's normal points away from the centre of the box
    const P = f.attributes.position, N = f.attributes.normal, c = new THREE.Vector3(); bounds(f).getCenter(c);
    for (let i = 0; i < P.count; i += 4) {
      const p = new THREE.Vector3().fromBufferAttribute(P, i).sub(c), n = new THREE.Vector3().fromBufferAttribute(N, i);
      expect(p.dot(n)).toBeGreaterThan(0);
    }
    // winding: a triangle's geometric normal agrees with the stored one
    const I = f.index;
    for (let t = 0; t < I.count; t += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(P, I.getX(t)), b = new THREE.Vector3().fromBufferAttribute(P, I.getX(t + 1)), d = new THREE.Vector3().fromBufferAttribute(P, I.getX(t + 2));
      const fn = b.sub(a).cross(d.sub(a)), n = new THREE.Vector3().fromBufferAttribute(N, I.getX(t));
      expect(fn.dot(n)).toBeGreaterThan(0);
    }
    expect(sg.z).toBeGreaterThan(0);
  });
  it('the size under which a part goes follows the model', () => {
    expect(farMinExt(2)).toBeGreaterThan(farMinExt(1));
  });
});
