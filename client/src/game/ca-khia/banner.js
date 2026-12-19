/**
 * The banner at the start of a fight: "{A} ⚔ {B}" over its middle for about two seconds, each name in its side's colour. One sprite
 * per banner (a small canvas, freed when it ends); the host passes the already translated line with `{a}` and `{b}` swapped for
 * marks (`MARK_A`, `MARK_B`), so a language may order them as it likes.
 *   createBanner(root) → { pop(line, nameA, nameB, colorA, colorB, x, y, z), update(dt), clear(), dispose(), live }
 */
import * as THREE from 'three';

export const MARK_A = '\u0001', MARK_B = '\u0002';
const LIFE = 2.2, W = 1024, H = 128, SIZE = [12, 1.5];
const dark = '#3a2410';

/** The pieces of a line, in order: [{ text, side: 0 | 1 | null }]. */
export function piecesOf(line, nameA, nameB) {
  return String(line).split(new RegExp(`(${MARK_A}|${MARK_B})`)).filter(Boolean).map(p => (p === MARK_A ? { text: nameA, side: 0 } : p === MARK_B ? { text: nameB, side: 1 } : { text: p, side: null }));
}

export function createBanner(root) {
  const live = [];
  function pop(line, nameA, nameB, colorA, colorB, x, y, z) {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext && c.getContext('2d');
    if (!g) return null;
    const parts = piecesOf(line, nameA, nameB);
    let px = 76;
    const font = n => `900 ${n}px Nunito, "Arial Black", sans-serif`;
    g.font = font(px);
    const total = () => parts.reduce((s, p) => s + g.measureText(p.text).width, 0);
    const fit = (W - 40) / Math.max(1, total());
    if (fit < 1) { px = Math.floor(px * fit); g.font = font(px); }
    g.textAlign = 'left'; g.textBaseline = 'middle';
    let at = (W - total()) / 2;
    for (const p of parts) {
      g.fillStyle = dark; g.fillText(p.text, at + 4, H / 2 + 5); // (a dark shadow under the letters: no outline)
      g.fillStyle = p.side === 0 ? colorA : p.side === 1 ? colorB : '#fff8e7'; g.fillText(p.text, at, H / 2);
      at += g.measureText(p.text).width;
    }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
    s.renderOrder = 21; s.position.set(x, y, z); s.scale.set(SIZE[0] * 0.4, SIZE[1] * 0.4, 1); root.add(s);
    live.push({ s, t: 0, y });
    return s;
  }
  function drop(i) { const b = live[i]; b.s.removeFromParent(); b.s.material.map.dispose(); b.s.material.dispose(); live.splice(i, 1); }
  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const b = live[i];
      b.t += dt;
      const u = b.t / LIFE;
      if (u >= 1) { drop(i); continue; }
      const k = u < 0.12 ? 0.4 + 5 * u : 1; // (pops in, holds, fades out)
      b.s.scale.set(SIZE[0] * k, SIZE[1] * k, 1);
      b.s.position.y = b.y + u * 0.5;
      b.s.material.opacity = u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1;
    }
  }
  function clear() { while (live.length) drop(live.length - 1); }
  return { pop, update, clear, dispose: clear, get live() { return live.length; } };
}
