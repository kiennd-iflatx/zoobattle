import * as THREE from 'three';
import { staticShadowCaster, releaseStaticsUnder, staticCasterCount } from '../engine/shadow-cache.js';
import { runWorldLeave } from '../engine/world-leave.js';

const caster = (geo) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial()); m.castShadow = true; return m; };

describe('still casters leave with their world', () => {
  test('releaseStaticsUnder drops only what stood under the root and frees the geometry listener', () => {
    const shared = new THREE.BoxGeometry(1, 1, 1); // a cached geometry that outlives the world
    const a = new THREE.Group(), b = new THREE.Group();
    const n0 = staticCasterCount();
    const ma = caster(shared), mb = caster(new THREE.BoxGeometry(1, 1, 1));
    a.add(staticShadowCaster(ma)); b.add(staticShadowCaster(mb));
    expect(staticCasterCount()).toBe(n0 + 2);
    expect(releaseStaticsUnder(a)).toBe(1);
    expect(staticCasterCount()).toBe(n0 + 1);
    expect(shared._listeners && shared._listeners.dispose ? shared._listeners.dispose.length : 0).toBe(0);
    expect(ma.userData._staticGone).toBeNull();
    runWorldLeave([b, null]);
    expect(staticCasterCount()).toBe(n0);
  });
});
