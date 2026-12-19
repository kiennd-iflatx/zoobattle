/**
 * Blocky value noise as a small DataTexture (big blocks + fine chips, nearest filter, repeating): the dissolve of the
 * arena's slash ribbon and shock ring (game/arena/fx.js) and of their WebGPU twins (engine/gpu/shader-looks.js), each
 * made the same way. An engine library: no game imports.
 */
import * as THREE from 'three';

export function noiseTexture(n = 64) {
  const data = new Uint8Array(n * n * 4);
  const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = 0.65 * h(x >> 3, y >> 3) + 0.35 * h(x >> 1, y >> 1); // big blocks + fine chips
    const i = (y * n + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = Math.round(v * 255); data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
