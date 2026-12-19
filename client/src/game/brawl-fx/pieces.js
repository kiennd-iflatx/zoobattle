/**
 * The pieces of the brawl effects, each kind ONE instanced mesh for the whole scene (no draw call per beast): dust puffs,
 * limbs poking out of a cloud, dizzy stars, spit blobs. begin() clears every kind, add(...) per piece, end() uploads;
 * anything past a kind's budget is dropped (never grows). dispose() frees the meshes, geometries and materials.
 */
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

function inst(geo, mat, max, root, order) {
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, _c.setHex(0xffffff));
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = order;
  root.add(mesh);
  let n = 0;
  return {
    mesh,
    get count() { return n; },
    begin() { n = 0; },
    add(x, y, z, sx, sy, sz, q = null, color = 0xffffff) {
      if (n >= max) return false;
      _p.set(x, y, z); _s.set(sx, sy, sz);
      _m.compose(_p, q || _q.identity(), _s);
      mesh.setMatrixAt(n, _m);
      mesh.setColorAt(n, _c.setHex(color));
      n++;
      return true;
    },
    end() { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; },
    dispose() { root.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); },
  };
}

/** @param {THREE.Object3D} root @param {(props: object) => THREE.Material} toonMat @param {object} budget @param {object} look */
export function createPieces(root, toonMat, budget, look) {
  const kinds = {
    puff: inst(new THREE.IcosahedronGeometry(1, 1), toonMat({ color: 0xffffff, flatShading: true, emissive: 0x8a8a8a, emissiveIntensity: 1 }), budget.puffs, root, 3),
    limb: inst(new THREE.BoxGeometry(1, 1, 1), toonMat({ color: 0xffffff }), budget.limbs, root, 3),
    star: inst(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: look.star }), budget.stars, root, 4),
    shot: inst(new THREE.IcosahedronGeometry(0.28, 0), toonMat({ color: 0xffffff, flatShading: true }), budget.shots, root, 3),
  };
  const all = Object.values(kinds);
  return {
    ...kinds,
    begin() { for (const k of all) k.begin(); },
    end() { for (const k of all) k.end(); },
    /** Draw calls this adds right now (one per kind that has pieces). */
    get drawn() { return all.reduce((a, k) => a + (k.count ? 1 : 0), 0); },
    get pieces() { return all.reduce((a, k) => a + k.count, 0); },
    dispose() { for (const k of all) k.dispose(); },
  };
}
