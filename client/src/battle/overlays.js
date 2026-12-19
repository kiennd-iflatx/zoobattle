/**
 * Everything drawn per beast but not its body, each kind ONE instanced mesh for the whole match (no draw call per beast):
 * the team ring under the feet, the drop shadow of a beast in the air, the thin health bar (only once it was hit), the
 * spit blobs in flight, and the brawl clouds (puffs, limbs, stars). Plus the pooled "BỐP!" words (sprites).
 * Each frame: begin(), add(...) per item, end().
 */
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

function inst(geo, mat, max, root, order = 0) {
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, _c.setHex(0xffffff));
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = order;
  root.add(mesh);
  let n = 0;
  return {
    mesh,
    begin() { n = 0; },
    add(x, y, z, sx, sy, sz, q = null, color = 0xffffff) {
      if (n >= max) return;
      _p.set(x, y, z); _s.set(sx, sy, sz);
      _m.compose(_p, q || _q.identity(), _s);
      mesh.setMatrixAt(n, _m);
      mesh.setColorAt(n, typeof color === 'number' ? _c.setHex(color) : color);
      n++;
    },
    end() { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; },
  };
}

export function makeOverlays(root, toonMat) {
  const ring = inst(new THREE.RingGeometry(0.78, 1, 28), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }), 80, root, 2);
  const blob = inst(new THREE.CircleGeometry(1, 18), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }), 80, root, 2);
  // health bar: a dark back and a coloured fill, flat panels turned to the camera
  const barGeo = new THREE.PlaneGeometry(1, 1); barGeo.translate(0.5, 0, 0);
  const barMat = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true });
  const barBack = inst(barGeo, barMat.clone(), 80, root, 10);
  const barFill = inst(barGeo, barMat.clone(), 80, root, 11);
  barFill.mesh.material.depthTest = false;
  const blobGeo = new THREE.IcosahedronGeometry(0.28, 0);
  const shot = inst(blobGeo, toonMat({ color: 0xffffff, flatShading: true }), 40, root);
  const puff = inst(new THREE.IcosahedronGeometry(1, 1), toonMat({ color: 0xffffff, flatShading: true, emissive: 0x8a8a8a, emissiveIntensity: 1 }), 90, root, 3);
  const limb = inst(new THREE.BoxGeometry(1, 1, 1), toonMat({ color: 0xffffff }), 40, root, 3);
  const star = inst(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: 0xffe14a }), 40, root, 4);
  return { ring, blob, barBack, barFill, shot, puff, limb, star, FLAT };
}

/* ── Words that pop out of a brawl ("BỐP!") ───────────────────── */
const WORDS = ['BỐP!', 'BỤP!', 'CHÁT!', 'HỰ!', 'ỐI!', 'BINH!', 'TOẸT!'];
const COLORS = ['#ffd23f', '#ff7a3a', '#ffffff', '#7fe0ff', '#ff5a8a'];
const texCache = new Map();
function wordTex(text, color) {
  const key = text + color;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = text.length > 6 ? 512 : 256; c.height = 128;
  const g = c.getContext('2d');
  let px = 78;
  g.font = `900 ${px}px Nunito, "Arial Black", sans-serif`;
  const fit = (c.width - 30) / Math.max(1, g.measureText(text).width);
  if (fit < 1) { px = Math.floor(px * fit); g.font = `900 ${px}px Nunito, "Arial Black", sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = '#3a2410'; g.strokeText(text, c.width / 2, 66);
  g.fillStyle = color; g.fillText(text, c.width / 2, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.wide = c.width / 256;
  texCache.set(key, t);
  return t;
}
export function makeWords(root, max) {
  const pool = [];
  for (let i = 0; i < max; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    s.visible = false; s.renderOrder = 20; root.add(s);
    pool.push({ s, t: 0, life: 0, x: 0, y: 0, z: 0, k: 1 });
  }
  return {
    pop(x, y, z, text = null, k = 1) {
      const w = pool.find(p => !p.s.visible) || pool.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b));
      const word = text || WORDS[Math.floor(Math.random() * WORDS.length)];
      w.s.material.map = wordTex(word, COLORS[Math.floor(Math.random() * COLORS.length)]); w.s.material.needsUpdate = true;
      w.x = x; w.y = y; w.z = z; w.t = 0; w.life = 0.75; w.k = k; w.wide = w.s.material.map.userData.wide || 1; w.s.visible = true;
      w.s.material.rotation = (Math.random() - 0.5) * 0.5;
    },
    update(dt) {
      for (const w of pool) {
        if (!w.s.visible) continue;
        w.t += dt;
        const u = w.t / w.life;
        if (u >= 1) { w.s.visible = false; continue; }
        const grow = u < 0.18 ? 0.4 + 3.6 * u : 1.05 - 0.1 * u;
        w.s.scale.set(2.6 * w.k * grow * (w.wide || 1), 1.3 * w.k * grow, 1);
        w.s.position.set(w.x, w.y + u * 0.9, w.z);
        w.s.material.opacity = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
      }
    },
  };
}
