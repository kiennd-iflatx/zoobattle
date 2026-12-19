/**
 * Twinkles round the nest's eggs: ONE InstancedMesh (a flat unlit diamond) for the whole nest, a draw call however many eggs,
 * at most CAP glints. Higher tiers get more (GLINTS); each glint swells and fades over a CYCLE and reappears at a new spot
 * round the shell (deterministic from the egg and the cycle, no Math.random). `tick(seconds, eggs, on)` with `on` false hides them
 * (low quality, reduced motion). Positions are in the parent's space (the eggs' own parent).
 */
import * as THREE from 'three';
import { Settings } from '../settings.js';

const GLINTS = { mystery: 0, rare: 2, epic: 3, legendary: 5, dawn: 2 };
const CAP = 48, CYCLE = 1.9;
const hash = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();

export function eggGlints(parent) {
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), CAP);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.castShadow = false;
  parent.add(mesh);
  let key = '';
  return {
    tick(t, eggs, on) {
      let n = 0;
      if (on) eggs.forEach((egg, ei) => {
        const full = GLINTS[egg.tier] || 0, k = Settings.get('quality') === 'medium' ? Math.ceil(full / 2) : full, // (Vừa: half the twinkles)
           sc = egg.g.scale.x, glint = egg.look.glow;
        for (let i = 0; i < k && n < CAP; i++) {
          const cyc = t / CYCLE + i / k + ei * 0.37, id = Math.floor(cyc), f = cyc - id, a = hash(ei + i * 7.1, id) * Math.PI * 2, y = 0.18 + hash(id, ei + i) * 0.5, r = 0.4 + 0.1 * hash(i, id);
          const size = Math.sin(Math.PI * f) * (0.085 + 0.03 * (egg.tier === 'legendary')) * sc;
          _p.set(egg.g.position.x + Math.cos(a) * r * sc, egg.g.position.y + (y + 0.08) * sc, egg.g.position.z + Math.sin(a) * r * sc);
          _q.setFromEuler(_e.set(0, a, Math.PI * 0.25 * f));
          mesh.setMatrixAt(n, _m.compose(_p, _q, _s.set(size * 0.55, size * 1.4, size * 0.55)));
          mesh.setColorAt(n, _c.set(0xffffff).lerp(_c.set(glint), egg.tier === 'legendary' ? 0.25 : 0.0));
          n++;
        }
      });
      if (n !== mesh.count || key !== n + '') { mesh.count = n; key = n + ''; }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() { parent.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); },
  };
}
