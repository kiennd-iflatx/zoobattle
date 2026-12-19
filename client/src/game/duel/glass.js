/** The screen cracks like glass: thin white lines from a blow, then the pieces fly (combo-act.js; drawn with shapes.js's quads, no draw call of its own). */
import * as THREE from 'three';

const NEAR = 1.2, RAYS = 13, RINGS = [0.16, 0.36, 0.66], PIECES = 16, TAU = Math.PI * 2;
const dice = n => { const v = Math.sin(n * 91.7 + 4.1) * 43758.5453; return v - Math.floor(v); };
const _c = new THREE.Vector3();

/**
 * @param {import('./shapes.js').Shapes} S
 * @param {{ at?: [number, number], seed?: number, tint?: string, burst?: number }} p `at`: where it is struck (-1..1 of the screen); `burst`: when the pieces fly (0..1 of it; none: it only fades)
 */
export function glass(S, cam, right, up, ahead, p, k) {
  const hy = Math.tan(cam.fov * Math.PI / 360) * NEAR, hx = hy * cam.aspect, far = Math.hypot(hx, hy) * 1.15, [ax, ay] = p.at || [0, 0], seed = p.seed || 1, burst = p.burst ?? 2;
  const grown = Math.min(1, k / 0.12), fade = k < burst ? Math.min(1, (1 - k) / 0.25) : Math.max(0, 1 - (k - burst) / 0.12), n = parseInt((p.tint || '#ffffff').slice(1), 16), tint = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  const ray = i => (i + dice(seed + i) * 0.75) / RAYS * TAU, point = (a, r) => [ax * hx + Math.cos(a) * r, ay * hy + Math.sin(a) * r];
  const line = ([x0, y0], [x1, y1], w, show) => {
    const dx = (x1 - x0) / 2, dy = (y1 - y0) / 2, l = Math.hypot(dx, dy) || 1, o = w * hy;
    for (const [off, c, cover] of [[o * 0.7, [0.05, 0.06, 0.1], 0.45], [0, tint, 0.85]]) {
      _c.copy(cam.position).addScaledVector(ahead, NEAR).addScaledVector(right, (x0 + x1) / 2 + off).addScaledVector(up, (y0 + y1) / 2 - off);
      S.put(S.high, 'white', _c, right, up, [dx, dy, -dy / l * o, dx / l * o], c.map(v => v * show), cover * show);
    }
  };
  if (fade > 0) for (let i = 0; i < RAYS; i++) {
    const a = ray(i), reach = far * grown * (0.55 + dice(seed + i * 3) * 0.6), mid = reach * (0.35 + dice(seed + i * 5) * 0.2), bend = a + (dice(seed + i * 7) - 0.5) * 0.35;
    const m = point(a, mid), e = point(bend, reach);
    line(point(a, 0), m, 0.0075, fade); line(m, e, 0.0045, fade);
    if (i % 2 === 0) for (const r of RINGS.slice(0, 2)) if (r < grown) line(point(a, far * r), point(ray((i + 1) % RAYS), far * r * (0.8 + dice(i + seed) * 0.4)), 0.004, fade * 0.8);
  }
  if (k >= burst) {
    const u = (k - burst) / (1 - burst);
    for (let i = 0; i < PIECES; i++) {
      const a = dice(seed + i * 11) * TAU, r0 = far * (0.15 + dice(seed + i * 13) * 0.75), [x, y] = point(a, r0 + far * u * (0.35 + dice(i) * 0.7)), s = hy * (0.1 + dice(seed + i * 17) * 0.16), t = a + u * (dice(i * 3) - 0.5) * 9, squash = Math.cos(u * 8 + i), show = (1 - u) * 0.55;
      _c.copy(cam.position).addScaledVector(ahead, NEAR).addScaledVector(right, x).addScaledVector(up, y - hy * u * u * 1.6);
      S.put(S.high, 'white', _c, right, up, [Math.cos(t) * s, Math.sin(t) * s, -Math.sin(t) * s * 0.6 * squash + s * 0.3, Math.cos(t) * s * 0.7 * squash], tint.map(v => v * show), show * 0.5);
    }
  }
}
