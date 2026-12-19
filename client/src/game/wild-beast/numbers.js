/**
 * Thú Hoang: the damage numbers over the beast, a pool of at most MAX sprites made once (each its own small canvas, redrawn only
 * when its number changes): a number of the same source within MERGE_MS adds up into the one already rising, so a crowd's blows are
 * a few numbers, not a rain. Kinds: 'mine' (gold, big: my tap), 'kick' (the combo's kick), 'skill' (sun, big), 'crit' (sun, bigger,
 * CHÍ MẠNG), 'room' (small white, everyone else's blows summed). They rise, pop and fade in LIFE s; nothing is built while they live.
 */
import * as THREE from 'three';
import { formatBig } from '@shared/big-number';

const MAX = 24, MERGE_MS = 250, LIFE = 0.9, W = 160, H = 64;
const LOOK = {
  mine: { fill: '#ffd23f', size: 2.1, px: 46 }, kick: { fill: '#ffe9a0', size: 1.35, px: 46 },
  skill: { fill: '#ffd23f', size: 3.2, px: 54 }, crit: { fill: '#ff8a3a', size: 3.9, px: 58 }, room: { fill: '#ffffff', size: 0.9, px: 32 },
};

export function createNumbers(parent, cap = MAX) {
  const pool = [];
  for (let i = 0; i < Math.min(MAX, cap); i++) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
    const s = new THREE.Sprite(mat);
    s.renderOrder = 40; s.visible = false; s.frustumCulled = false;
    parent.add(s);
    pool.push({ s, canvas, ctx: canvas.getContext('2d'), tex, mat, live: false, t: 0, key: '', val: 0, kind: 'mine', at: 0, x: 0, y: 0, z: 0, vx: 0 });
  }
  function draw(e, text) {
    const L = LOOK[e.kind] || LOOK.mine, c = e.ctx;
    c.clearRect(0, 0, W, H);
    c.font = `900 ${L.px}px Nunito, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = 9; c.strokeStyle = '#4a3320';
    c.strokeText(text, W / 2, H / 2 + 2);
    c.fillStyle = L.fill; c.fillText(text, W / 2, H / 2);
    e.tex.needsUpdate = true;
  }
  /** A number at (x, y, z): `key` its source (merged within MERGE_MS), `val` the damage, `kind` its look. */
  function show(key, x, y, z, val, kind = 'mine') {
    if (!(val > 0)) return;
    const now = performance.now();
    let e = pool.find(p => p.live && p.key === key && p.kind === kind && now - p.at < MERGE_MS);
    if (e) { e.val += val; e.t = Math.min(e.t, 0.1); draw(e, formatBig(e.val)); return; }
    e = pool.find(p => !p.live) || pool.reduce((a, b) => (a.t > b.t ? a : b));
    Object.assign(e, { live: true, t: 0, key, val, kind, at: now, x: x + (Math.random() - 0.5) * 1.2, y, z: z + (Math.random() - 0.5) * 1.2, vx: (Math.random() - 0.5) * 0.6 });
    draw(e, formatBig(val));
    e.s.visible = true;
  }
  function update(dt) {
    for (const e of pool) {
      if (!e.live) continue;
      e.t += dt;
      if (e.t >= LIFE) { e.live = false; e.s.visible = false; continue; }
      const L = LOOK[e.kind] || LOOK.mine, k = e.t / LIFE;
      const pop = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : 1.2 - Math.min(0.2, (k - 0.15) * 0.6);
      e.s.position.set(e.x + e.vx * e.t, e.y + e.t * 1.6, e.z);
      e.s.scale.set(L.size * 2.5 * pop, L.size * pop, 1);
      e.mat.opacity = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
    }
  }
  function clear() { for (const e of pool) { e.live = false; e.s.visible = false; } }
  function dispose() { for (const e of pool) { e.s.removeFromParent(); e.tex.dispose(); e.mat.dispose(); } pool.length = 0; }
  return { show, update, clear, dispose };
}
