/**
 * The main house's chimney smoke: a few soft round puffs that swell, drift on the wind and fade as they climb. ONE InstancedMesh
 * (one draw call) of camera-facing discs drawn by a tiny shader (a soft edge, a per-puff alpha), so no box and no texture.
 * Off on low quality and with reduced motion; paler at night. chimneySmoke(parent, { x, y, z }) → { update(now), dispose() }.
 */
import * as THREE from 'three';
import { Settings } from '../settings.js';
import { Ambience } from '../ambience.js';

const PUFFS = 7, LIFE = 6.5, RISE = 2.8;
const hash = i => { const x = Math.sin(i * 91.7 + 3.1) * 43758.5453; return x - Math.floor(x); };

const VERT = `attribute float aA;
varying float vA;
varying vec2 vP;
void main() {
  vA = aA; vP = position.xy;
  vec3 c = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float s = instanceMatrix[0][0];
  vec4 mv = modelViewMatrix * vec4(c, 1.0);
  mv.xy += position.xy * s;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `uniform vec3 uTone;
varying float vA;
varying vec2 vP;
void main() {
  float d = length(vP);
  if (d > 1.0) discard;
  gl_FragColor = vec4(uTone, vA * smoothstep(1.0, 0.45, d));
}`;

export function chimneySmoke(parent, at) {
  const geo = new THREE.PlaneGeometry(2, 2, 1, 1), alpha = new Float32Array(PUFFS);
  geo.setAttribute('aA', new THREE.InstancedBufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTone: { value: new THREE.Color(0xeeeae2) } }, transparent: true, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, PUFFS), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), night = new THREE.Color(0xa9a8b0), day = new THREE.Color(0xeeeae2);
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.renderOrder = 2; parent.add(mesh);
  return {
    update(now) {
      const off = Settings.get('quality') === 'low' || Settings.get('reduceMotion');
      mesh.visible = !off;
      if (off) return;
      const t = now / 1000, wind = 0.35 + 0.5 * (Ambience.wind || 0), dim = 1 - 0.45 * (Ambience.night || 0);
      mat.uniforms.uTone.value.copy(day).lerp(night, Ambience.night || 0);
      for (let i = 0; i < PUFFS; i++) {
        const k = ((t / LIFE) + i / PUFFS) % 1, h = hash(i + Math.floor(t / LIFE + i / PUFFS) * 7);
        const r = 0.4 + k * 1.5 + h * 0.12; // swells as it climbs
        p.set(at.x + k * k * 1.5 * wind + Math.sin(k * 5 + i * 2) * 0.1 * k, at.y + k * RISE, at.z + (h - 0.5) * 0.25);
        s.set(r, r, r); m4.compose(p, q, s); mesh.setMatrixAt(i, m4);
        alpha[i] = 0.62 * dim * Math.min(1, k * 7) * (1 - k) * (1 - k * 0.3);
      }
      mesh.instanceMatrix.needsUpdate = true; mesh.geometry.attributes.aA.needsUpdate = true;
    },
    dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); },
  };
}
