/**
 * Pop words ("BỐP!", "CHÁT!"): pooled sprites that grow, float up and fade. The text is always passed in by the host
 * (translated there); this file holds no words. One canvas texture per (text, colour), freed by dispose().
 */
import * as THREE from 'three';

export function createWords(root, max, look) {
  const W = look.word, tex = new Map(), pool = [];
  function textureOf(text, color) {
    const key = text + '|' + color;
    let t = tex.get(key);
    if (t) return t;
    const c = document.createElement('canvas'); c.width = text.length > 6 ? 512 : 256; c.height = 128;
    const g = c.getContext('2d');
    let px = 78;
    g.font = `900 ${px}px Nunito, "Arial Black", sans-serif`;
    const fit = (c.width - 30) / Math.max(1, g.measureText(text).width);
    if (fit < 1) { px = Math.floor(px * fit); g.font = `900 ${px}px Nunito, "Arial Black", sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 16; g.strokeStyle = '#3a2410'; g.strokeText(text, c.width / 2, 66); // (the pop word's outline: a canvas, not UI text)
    g.fillStyle = color; g.fillText(text, c.width / 2, 64);
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.wide = c.width / 256;
    tex.set(key, t);
    return t;
  }
  for (let i = 0; i < max; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
    s.visible = false; s.renderOrder = 20; root.add(s);
    pool.push({ s, t: 0, life: 0, x: 0, y: 0, z: 0, k: 1, wide: 1 });
  }
  return {
    /** Pop `text` at a point; k = size; tint = a CSS colour (else one of the look's colours at random). A full pool recycles the oldest. Empty text pops nothing. */
    pop(text, x, y, z, k = 1, tint = null) {
      if (!text || !pool.length) return;
      const w = pool.find(p => !p.s.visible) || pool.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b));
      const color = tint || W.colors[Math.floor(Math.random() * W.colors.length)];
      w.s.material.map = textureOf(String(text), color); w.s.material.needsUpdate = true;
      Object.assign(w, { x, y, z, t: 0, life: W.life, k, wide: w.s.material.map.userData.wide || 1 });
      w.s.visible = true;
      w.s.material.rotation = (Math.random() - 0.5) * 0.5;
    },
    update(dt) {
      for (const w of pool) {
        if (!w.s.visible) continue;
        w.t += dt;
        const u = w.t / w.life;
        if (u >= 1) { w.s.visible = false; continue; }
        const grow = u < 0.18 ? 0.4 + 3.6 * u : 1.05 - 0.1 * u;
        w.s.scale.set(W.size[0] * w.k * grow * w.wide, W.size[1] * w.k * grow, 1);
        w.s.position.set(w.x, w.y + u * W.rise, w.z);
        w.s.material.opacity = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
      }
    },
    get live() { return pool.reduce((a, w) => a + (w.s.visible ? 1 : 0), 0); },
    clear() { for (const w of pool) w.s.visible = false; },
    dispose() {
      for (const w of pool) { root.remove(w.s); w.s.material.dispose(); }
      pool.length = 0;
      for (const t of tex.values()) t.dispose();
      tex.clear();
    },
  };
}
