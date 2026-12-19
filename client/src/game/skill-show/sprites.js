/**
 * Skill lab sprites: every small texture of the showcase is drawn here at load (canvas / ImageData), nothing is downloaded.
 * Grey or white with an alpha so one instance colour tints them; ~0.8 MB of GPU memory in all, no mipmaps.
 */
import * as THREE from 'three';

/* value noise + fractal (deterministic, 2D) */
function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fractal(x, y, s, oct = 4) {
  let sum = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { sum += amp * vnoise(x * f, y * f, s + i * 17); amp *= 0.5; f *= 2; }
  return sum;
}
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

function tex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
/** fn(x, y) with x, y in -1..1 (y up) → [r, g, b, a] 0..1 */
function pixels(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [r, gg, b, a] = fn((i + 0.5) / w * 2 - 1, 1 - (j + 0.5) / h * 2);
      const o = (j * w + i) * 4;
      img.data[o] = r * 255; img.data[o + 1] = gg * 255; img.data[o + 2] = b * 255; img.data[o + 3] = clamp(a) * 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
function paint(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h);
  return c;
}

function flame(seed) {
  return pixels(128, 128, (x, y) => {
    const t = (y + 1) / 2; // 0 foot .. 1 tip
    const wob = (fractal(x * 1.6 + seed, t * 2.4, seed) - 0.5) * 0.9 * t;
    const half = 0.8 * Math.sin(Math.PI * Math.min(1, Math.pow(t * 1.02, 0.7))) * Math.pow(1 - t * 0.9, 0.25) + 0.01;
    const d = Math.abs(x - wob) / half;
    let i = Math.pow(clamp(1 - d), 1.2) * (1 - t * 0.3) * smooth(0.97, 0.7, t);
    i *= 0.55 + 0.9 * fractal(x * 3 + seed * 3, t * 4 - seed, seed + 5);
    const core = Math.pow(clamp(i * 1.5), 2.4);
    return [1, 0.82 + 0.18 * core, 0.45 + 0.55 * core, i];
  });
}
function smoke(seed) {
  return pixels(96, 96, (x, y) => {
    const r = Math.hypot(x, y);
    const n = fractal(x * 1.8 + seed, y * 1.8 + seed * 2, seed, 4);
    const a = smooth(1, 0.15, r + (n - 0.5) * 0.8) * (0.5 + n * 0.8);
    const light = 0.62 + 0.38 * clamp(0.5 - x * 0.35 + y * 0.5);
    return [light, light, light, a];
  });
}
function spark() {
  return pixels(128, 32, (x, y) => {
    const along = clamp((x + 1) / 2);
    const head = Math.pow(along, 2.6);
    const wid = Math.pow(clamp(1 - Math.abs(y) / (0.15 + 0.85 * Math.pow(along, 0.5))), 1.6);
    const cap = smooth(1.02, 0.86, x);
    const a = head * wid * cap + Math.exp(-((x - 0.82) ** 2 * 60 + y * y * 14)) * 0.9;
    return [1, 1, 1, a];
  });
}
function ring() {
  return pixels(128, 128, (x, y) => {
    const r = Math.hypot(x, y);
    const a = Math.exp(-((r - 0.82) ** 2) * 220) + smooth(0.82, 0, r) * 0.1 + Math.exp(-((r - 0.9) ** 2) * 40) * 0.12;
    return [1, 1, 1, a * smooth(1, 0.94, r)];
  });
}
function glow() {
  return pixels(64, 64, (x, y) => {
    const r = Math.hypot(x, y);
    const a = Math.pow(clamp(1 - r), 2.4) + Math.pow(clamp(1 - r * 3), 2) * 0.6;
    return [1, 1, 1, a];
  });
}
function leaf() {
  return paint(64, 64, (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.rotate(-Math.PI / 4);
    const grad = g.createLinearGradient(-26, 0, 26, 0);
    grad.addColorStop(0, '#9a9a9a'); grad.addColorStop(0.55, '#ffffff'); grad.addColorStop(1, '#cfcfcf');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(-27, 0);
    g.bezierCurveTo(-14, -22, 14, -20, 27, 0);
    g.bezierCurveTo(14, 20, -14, 22, -27, 0);
    g.fill();
    g.strokeStyle = 'rgba(70,70,70,0.9)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-27, 0); g.lineTo(24, 0); g.stroke();
    g.lineWidth = 1.2; g.strokeStyle = 'rgba(90,90,90,0.55)';
    for (let k = -3; k <= 3; k++) {
      if (!k) continue;
      g.beginPath(); g.moveTo(k * 6, 0); g.lineTo(k * 6 + 7, k > 0 ? 10 - Math.abs(k) : -(10 - Math.abs(k))); g.stroke();
    }
  });
}
function bubble() {
  return pixels(64, 64, (x, y) => {
    const r = Math.hypot(x, y);
    const rim = Math.exp(-((r - 0.86) ** 2) * 160);
    const hi = Math.exp(-(((x + 0.38) ** 2 + (y - 0.4) ** 2)) * 38) * 1.1;
    const lo = Math.exp(-(((x - 0.4) ** 2 + (y + 0.42) ** 2)) * 60) * 0.45;
    return [1, 1, 1, (rim * 0.75 + hi + lo + smooth(0.86, 0, r) * 0.07) * smooth(1, 0.93, r)];
  });
}
function rock() {
  return paint(64, 64, (g, w, h) => {
    const pts = [[8, 40], [14, 14], [34, 6], [54, 20], [56, 46], [36, 58], [16, 54]];
    const cx = 32, cy = 34;
    g.fillStyle = '#9d9d9d';
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % pts.length];
      const lit = clamp(0.5 + ((x + nx) / 2 - cx) * -0.012 + ((y + ny) / 2 - cy) * -0.014, 0.1, 1);
      const v = Math.round(110 + lit * 145);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath(); g.moveTo(cx, cy - 4); g.lineTo(x, y); g.lineTo(nx, ny); g.closePath(); g.fill();
    });
    g.strokeStyle = 'rgba(40,40,40,0.8)'; g.lineWidth = 2;
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
  });
}
function slash() {
  return pixels(128, 128, (x, y) => {
    const dA = 1 - Math.hypot(x, y);
    const dB = Math.hypot(x - 0.24, y) - 1.0;
    if (dA <= 0 || dB <= 0) return [1, 1, 1, Math.max(0, 1 + Math.min(dA, dB) * 40) * 0];
    const body = smooth(0, 0.05, dA) * smooth(0, 0.07, dB);
    const bright = 0.4 + 0.6 * Math.pow(clamp(1 - dA / 0.35), 1.6);
    return [1, 1, 1, body * bright];
  });
}
function rays() {
  return paint(96, 96, (g, w, h) => {
    g.translate(w / 2, h / 2);
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2 + (k % 2) * 0.1, len = k % 2 ? 30 : 46;
      const grad = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(Math.cos(a + 1.57) * 2.2, Math.sin(a + 1.57) * 2.2);
      g.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      g.lineTo(Math.cos(a - 1.57) * 2.2, Math.sin(a - 1.57) * 2.2); g.fill();
    }
    const gl = g.createRadialGradient(0, 0, 0, 0, 0, 22);
    gl.addColorStop(0, 'rgba(255,255,255,1)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill();
  });
}
function cracks() {
  return paint(128, 128, (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.lineCap = 'round'; g.lineJoin = 'round';
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const branch = (x, y, a, len, width, depth) => {
      g.lineWidth = width;
      g.beginPath(); g.moveTo(x, y);
      let px = x, py = y;
      const steps = Math.max(3, Math.round(len / 7));
      for (let i = 0; i < steps; i++) {
        a += (rnd() - 0.5) * 0.9;
        px += Math.cos(a) * len / steps; py += Math.sin(a) * len / steps;
        g.lineTo(px, py);
        if (depth < 2 && rnd() < 0.34) {
          const keep = [px, py, a];
          g.stroke();
          branch(px, py, a + (rnd() < 0.5 ? 0.7 : -0.7), len * 0.45, Math.max(0.8, width * 0.55), depth + 1);
          g.beginPath(); g.moveTo(keep[0], keep[1]);
        }
      }
      g.stroke();
    };
    g.strokeStyle = '#fff';
    for (let k = 0; k < 9; k++) branch(0, 0, k / 9 * Math.PI * 2 + rnd() * 0.5, 50 + rnd() * 12, 4.2 - (k % 3) * 0.6, 0);
    const gl = g.createRadialGradient(0, 0, 0, 0, 0, 14);
    gl.addColorStop(0, 'rgba(255,255,255,1)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill();
  });
}
function blot() {
  return pixels(128, 128, (x, y) => {
    const r = Math.hypot(x, y);
    const n = fractal(x * 2.3 + 4, y * 2.3 + 9, 3, 4);
    const edge = r + (n - 0.5) * 0.7;
    const a = smooth(0.95, 0.25, edge) * (0.55 + 0.45 * smooth(0.7, 0.1, edge));
    const rim = Math.exp(-((edge - 0.62) ** 2) * 40);
    return [0.55 + rim * 0.45, 0.55 + rim * 0.45, 0.55 + rim * 0.45, a];
  });
}
function glyph() {
  return paint(192, 192, (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
    g.lineWidth = 3.4; g.beginPath(); g.arc(0, 0, 88, 0, 7); g.stroke();
    g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 78, 0, 7); g.stroke();
    g.lineWidth = 2.4; g.beginPath(); g.arc(0, 0, 52, 0, 7); g.stroke();
    for (let k = 0; k < 24; k++) { // tick marks between the two outer rings
      const a = k / 24 * Math.PI * 2;
      g.beginPath(); g.moveTo(Math.cos(a) * 80, Math.sin(a) * 80); g.lineTo(Math.cos(a) * 86, Math.sin(a) * 86); g.stroke();
    }
    g.lineWidth = 2.6;
    for (let tri = 0; tri < 2; tri++) { // two triangles = a star
      g.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = k / 3 * Math.PI * 2 + tri * Math.PI / 3 - Math.PI / 2;
        g.lineTo(Math.cos(a) * 52, Math.sin(a) * 52);
      }
      g.closePath(); g.stroke();
    }
    for (let k = 0; k < 8; k++) { // small runes: a stroke and a dot
      const a = k / 8 * Math.PI * 2;
      g.save(); g.rotate(a); g.translate(66, 0);
      g.lineWidth = 2.2; g.beginPath(); g.moveTo(-4, -4); g.lineTo(4, 0); g.lineTo(-4, 4); g.stroke();
      g.beginPath(); g.arc(8, 0, 1.6, 0, 7); g.fill(); g.restore();
    }
    const gl = g.createRadialGradient(0, 0, 0, 0, 0, 40);
    gl.addColorStop(0, 'rgba(255,255,255,0.7)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill();
  });
}
/** Across a ribbon: soft edge (additive) and a firm edge with a dark rim (vines). */
function band(solid) {
  return pixels(8, 32, (x, y) => {
    const e = Math.abs(y);
    if (solid) {
      const rim = smooth(0.55, 0.95, e), a = smooth(1, 0.9, e);
      return [1 - rim * 0.5, 1 - rim * 0.42, 1 - rim * 0.5, a];
    }
    return [1, 1, 1, Math.pow(clamp(1 - e), 1.5)];
  });
}

let cache = null;
/** All sprite textures (made once, on first use). */
export function sprites() {
  if (cache) return cache;
  cache = {
    glow: tex(glow()), flameA: tex(flame(1)), flameB: tex(flame(7)), smoke: tex(smoke(2)), spark: tex(spark()),
    ring: tex(ring()), leaf: tex(leaf()), bubble: tex(bubble()), rock: tex(rock()), slash: tex(slash()), rays: tex(rays()),
    cracks: tex(cracks()), blot: tex(blot()), glyph: tex(glyph()), band: tex(band(false)), vine: tex(band(true)),
  };
  return cache;
}
/** GPU bytes of every sprite (the budget the page prints). */
export function spriteBytes() {
  let n = 0;
  for (const t of Object.values(sprites())) n += t.image.width * t.image.height * 4;
  return n;
}
