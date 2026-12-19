/**
 * Species art: a cute pixel-art picture of each real animal (big glossy eyes, pink cheeks,
 * real-life colours and markings) and of each Linh Thú, drawn in code on a 32×32 grid and
 * outlined automatically. Every species of the encyclopedia has one (species-art.test.js).
 *
 * Each species is a short list of shapes (ellipses, rectangles, polygons, thick lines) painted
 * in order; a pixel takes the colour of the last shape whose area holds its centre, so there is
 * no anti-aliasing. `on: true` paints only over pixels already filled (stripes, spots, bellies).
 * After painting, every empty pixel touching the shape becomes a dark version of its neighbour:
 * the outline. Rendered once per species to a data URL and cached; a species without art here
 * returns '' and the caller falls back to `species-portrait.js` (its model, pixelated).
 * An undiscovered species shows the same shape as a single grey silhouette with a "?" in the middle.
 */

const N = 32;
const INK = '#2b1d16', WHITE = '#ffffff', BLUSH = '#f4a0a8';
const OUTLINE_INTO = [30, 20, 14]; // outlines are each colour mixed into this dark brown
const OUTLINE_MIX = 0.6;

/* ── Painter ─────────────────────────────────────────────────── */

function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len)) : 0;
  return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
}

function painter() {
  const px = new Array(N * N).fill(null);
  const fill = (test, c, on) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (on && !px[i]) continue;
      if (test(x + 0.5, y + 0.5)) px[i] = c;
    }
  };
  const p = {
    px,
    ell(cx, cy, rx, ry, c, on) { fill((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c, on); return p; },
    circ(cx, cy, r, c, on) { return p.ell(cx, cy, r, r, c, on); },
    /** Upper half of an ellipse (domes). */
    dome(cx, cy, rx, ry, c, on) { fill((x, y) => y <= cy && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c, on); return p; },
    rect(x0, y0, w, h, c, on) { fill((x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h, c, on); return p; },
    poly(pts, c, on) { fill((x, y) => inPoly(pts, x, y), c, on); return p; },
    line(x1, y1, x2, y2, w, c, on) { fill((x, y) => segDist(x, y, x1, y1, x2, y2) <= w / 2, c, on); return p; },
    /** A thick line through several points. */
    path(pts, w, c, on) { for (let i = 1; i < pts.length; i++) p.line(...pts[i - 1], ...pts[i], w, c, on); return p; },
    dot(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && x < N && y >= 0 && y < N) px[y * N + x] = c; return p; },
    /** Mirror a drawing step around the vertical centre line: fn(m) gets m(x) = x or 32 - x. */
    pair(fn) { fn(x => x); fn(x => N - x); return p; },
  };
  return p;
}

/* ── Face helpers (front views are symmetric around x = 16) ──── */

/** Two glossy eyes, w×h pixels, `gap` pixels from the centre line, white shine top-left. */
function eyes(p, y, gap, { w = 2, h = 3, c = INK, shine = WHITE } = {}) {
  for (const x of [16 - gap - w, 16 + gap]) {
    p.rect(x, y, w, h, c);
    p.dot(x, y, shine);
  }
}
/** A single side-view eye. */
function eye(p, x, y, { w = 2, h = 2, c = INK } = {}) { p.rect(x, y, w, h, c); p.dot(x, y, WHITE); }
function cheeks(p, y, gap, w = 2) { p.rect(16 - gap - w, y, w, 1, BLUSH); p.rect(16 + gap, y, w, 1, BLUSH); }
/** "ω" mouth under a nose. */
function mouthW(p, y, c = INK) {
  for (const [x, dy] of [[13, 0], [14, 1], [15, 0], [16, 0], [17, 1], [18, 0]]) p.dot(x, y + dy, c);
}
function noseTri(p, y, c, w = 5, h = 2.5) { p.poly([[16 - w / 2, y], [16 + w / 2, y], [16, y + h]], c); }
/** A long-snouted dragon face from the front: antler horns, flame mane, whiskers and beard (the Linh Thú dragons). */
function dragonFace(p, c) {
  p.pair(m => p.poly([[m(8), 9], [m(1), 9.5], [m(4.5), 13], [m(0.5), 16], [m(5), 18], [m(1.5), 22], [m(8), 21]], c.mane));
  p.pair(m => p.path([[m(12), 8], [m(9.5), 4], [m(7.5), 1]], 2, c.horn).path([[m(10), 4.5], [m(12.5), 1.5]], 1.4, c.horn));
  p.ell(16, 13.5, 8.5, 7, c.skin);
  p.pair(m => p.ell(m(11.5), 10, 3, 1.4, c.dark));
  p.ell(16, 20.5, 7.5, 5.5, c.skin);
  p.ell(16, 23.5, 6, 2.6, c.light, true);
  p.pair(m => p.ell(m(13.5), 18.5, 1.2, 0.9, c.dark));
  p.path([[11, 22.5], [16, 24], [21, 22.5]], 1, c.dark);
  p.pair(m => p.dot(m(13) - (m(13) > 16 ? 1 : 0), 23.5, WHITE));
  p.poly([[13, 26], [19, 26], [16, 30.5]], c.mane);
  p.pair(m => p.path([[m(9), 20], [m(4), 22], [m(2.5), 26], [m(4), 29]], 1, c.whisker));
  eyes(p, 12.5, 3, { h: 3 });
  cheeks(p, 16.5, 6);
}

/* ── The animals ─────────────────────────────────────────────── */

const ART = {
  lion(p) {
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      p.circ(16 + Math.cos(a) * 12, 16.5 + Math.sin(a) * 12, 2.8, '#9c4f1f');
    }
    p.circ(16, 16.5, 12.5, '#9c4f1f').circ(16, 16.5, 10.8, '#c46f2a');
    p.pair(m => p.circ(m(9.5), 9.5, 3, '#eeae48').circ(m(9.5), 9.5, 1.5, '#b97a3a'));
    p.ell(16, 17.5, 8.5, 8, '#f2b84b');
    p.ell(16, 22, 4.8, 3, '#fde6b8');
    eyes(p, 14, 3);
    noseTri(p, 19, '#6b3a22');
    mouthW(p, 22, '#6b3a22');
    cheeks(p, 19, 6);
  },
  cub(p) {
    p.pair(m => p.circ(m(8.5), 9, 3.6, '#e8b55a').circ(m(8.5), 9, 1.8, '#c98f46'));
    p.ell(16, 17.5, 10.5, 9.5, '#efc068');
    p.ell(16, 9.5, 3, 1.6, '#d9a24f', true);
    p.ell(16, 22.5, 4.8, 3.2, '#fbe8c4');
    eyes(p, 14, 3, { h: 4 });
    noseTri(p, 20, '#7a4529', 4, 2);
    mouthW(p, 22.5, '#7a4529');
    cheeks(p, 19, 7);
  },
  zebra(p) {
    const ink = '#26262a';
    p.pair(m => p.poly([[m(8), 12], [m(8), 2.5], [m(13), 8]], '#e9e9e4').poly([[m(9), 9], [m(9), 5], [m(11.5), 8]], '#c9a9a9').poly([[m(8.4), 5], [m(8.2), 2.5], [m(10), 4]], ink));
    p.poly([[12, 8], [12.5, 2], [14.5, 5], [16, 1], [17.5, 5], [19.5, 2], [20, 8]], ink);
    p.ell(16, 16.5, 8, 11, '#f8f8f4');
    p.line(9, 9, 23, 9, 1.4, ink, true).line(10, 11.5, 22, 11.5, 1.2, ink, true);
    p.pair(m => p.line(m(7.5), 19.5, m(10.5), 19, 1.2, ink, true));
    p.ell(16, 23.5, 5.2, 4.2, '#4a4a52');
    p.pair(m => p.ell(m(14), 23.5, 0.9, 1.1, '#111'));
    p.path([[14.5, 26], [16, 26.6], [17.5, 26]], 1, '#111');
    eyes(p, 14, 3);
    cheeks(p, 18, 3);
  },
  giraffe(p) {
    p.pair(m => p.rect(m(12) - (m(12) > 16 ? 2 : 0), 3, 2, 6, '#d9a441').circ(m(12) + (m(12) > 16 ? -1 : 1), 3.5, 1.9, '#6b4423'));
    p.pair(m => p.ell(m(6), 11.5, 4, 1.8, '#e8b04a').ell(m(6), 11.5, 2.4, 0.8, '#f6d9a0'));
    p.ell(16, 16.5, 8.5, 10.5, '#f0b84b');
    for (const [x, y, rx, ry] of [[11, 10, 2.2, 1.6], [21, 9.5, 2, 1.5], [16, 7.5, 1.6, 1.2], [9, 17.5, 1.4, 2], [23, 17.5, 1.4, 2]]) {
      p.ell(x, y, rx, ry, '#a8642a', true);
    }
    p.ell(16, 23, 6, 4.2, '#f6d9a0');
    p.pair(m => p.ell(m(13.8), 23, 0.9, 1.1, '#6b4423'));
    eyes(p, 14, 3);
    cheeks(p, 18, 6);
  },
  elephant(p) {
    p.pair(m => p.ell(m(6.5), 14, 6, 8.5, '#8e959e').ell(m(6.5), 14, 4, 6.5, '#e3b1b6'));
    p.ell(16, 13.5, 8.5, 8.5, '#9aa1aa');
    p.pair(m => p.ell(m(11.8), 20.5, 1.2, 2.6, '#fffaf0'));
    p.path([[16, 17], [16, 25], [17.5, 28]], 4.2, '#9aa1aa');
    p.rect(13, 21, 6, 1, '#7f8690', true).rect(13, 24, 6, 1, '#7f8690', true);
    eyes(p, 11, 3);
    cheeks(p, 15, 6);
  },
  baby(p) {
    p.pair(m => p.ell(m(7), 14.5, 5.5, 7.5, '#a3a9b2').ell(m(7), 14.5, 3.6, 5.5, '#f0bcc4'));
    p.ell(16, 14.5, 8.5, 8.5, '#aab0b9');
    p.circ(16, 6.8, 1.6, '#aab0b9');
    p.path([[16, 18], [16, 23], [18, 25.5]], 4, '#aab0b9');
    p.rect(14, 21, 4, 1, '#8c939c', true);
    eyes(p, 12, 3, { h: 4 });
    cheeks(p, 17, 6);
  },
  hippo(p) {
    p.pair(m => p.circ(m(9), 6.5, 2.4, '#8f7f97').circ(m(9), 6.5, 1.1, '#e7a3b4'));
    p.ell(16, 12.5, 9.5, 7, '#9c8ca4');
    p.pair(m => p.circ(m(11), 9.5, 2.8, '#9c8ca4'));
    p.ell(16, 21, 12.5, 8, '#b3a1b8');
    p.pair(m => p.ell(m(11.5), 17, 1.5, 1.1, '#5e4e66'));
    p.line(8, 24, 24, 24, 1, '#5e4e66');
    p.pair(m => p.rect(m(10) - (m(10) > 16 ? 2 : 0), 24.5, 2, 2, WHITE));
    eyes(p, 8, 3, { h: 2 });
    p.pair(m => p.rect(m(6) - (m(6) > 16 ? 2 : 0), 20, 2, 1, '#f0a0b0'));
  },
  bear(p) {
    p.pair(m => p.circ(m(8), 9, 4, '#8a5530').circ(m(8), 9, 2, '#5e3a20'));
    p.ell(16, 17.5, 11, 10, '#8a5530');
    p.ell(16, 22, 5.2, 3.8, '#d4a373');
    p.ell(16, 20, 2.3, 1.4, INK);
    p.line(16, 21, 16, 23, 1, INK);
    mouthW(p, 23);
    eyes(p, 14, 4);
    cheeks(p, 19, 7);
  },
  panda(p) {
    p.pair(m => p.circ(m(8), 8.5, 4, '#26262a'));
    p.ell(16, 17.5, 11, 10, '#fafaf6');
    p.pair(m => p.ell(m(11), 16, 3.2, 4, '#26262a'));
    p.pair(m => { const x = m(11) > 16 ? 19 : 11; p.rect(x, 15, 2, 2, WHITE).dot(x + 1, 16, INK); });
    p.ell(16, 22.5, 4.6, 3.2, WHITE);
    p.ell(16, 20.6, 2, 1.2, INK);
    mouthW(p, 22.5);
    cheeks(p, 20, 7);
  },
  red_panda(p) {
    p.pair(m => p.ell(m(8.5), 9, 4.2, 4.6, '#fbf4ea').ell(m(8.5), 9.8, 2.6, 3, '#7a3418'));
    p.ell(16, 17.5, 11, 9.5, '#d0602a');
    p.pair(m => p.ell(m(11), 12.5, 1.6, 1.1, WHITE).ell(m(10), 21, 3.6, 3, '#fbf4ea'));
    p.ell(16, 22, 4.2, 3, '#fbf4ea');
    p.pair(m => p.line(m(11.5), 18, m(10.5), 22.5, 1.5, '#7a3418'));
    p.ell(16, 20.4, 1.8, 1.1, INK);
    mouthW(p, 22);
    eyes(p, 15, 3);
  },
  wolf(p) {
    p.pair(m => p.poly([[m(5), 13], [m(7.5), 2], [m(13), 9]], '#7f858e').poly([[m(7), 11], [m(8), 5.5], [m(11), 9.5]], '#d9b8b0'));
    p.ell(16, 17, 10.5, 9, '#8d929a');
    p.ell(16, 10.5, 3, 4, '#6f747c', true);
    p.pair(m => p.ell(m(10.5), 21, 4.2, 3.6, '#f2f2ee'));
    p.ell(16, 22.5, 4, 3.4, '#f2f2ee');
    p.ell(16, 20, 2.2, 1.3, INK);
    mouthW(p, 22);
    eyes(p, 14, 3, { c: '#3b2a12' });
    p.pair(m => p.dot(m(12.5) - (m(12.5) > 16 ? 1 : 0), 16, '#e0a82a'));
  },
  koala(p) {
    p.pair(m => p.circ(m(6.5), 11, 5.2, '#9aa0a6').circ(m(6.5), 11.5, 3.2, '#f3f1ee'));
    p.ell(16, 18, 10.5, 9.5, '#a7adb3');
    p.ell(16, 20.5, 2.8, 3.8, '#3a3433');
    p.dot(15, 18, '#6a6463');
    eyes(p, 15, 5, { h: 2 });
    cheeks(p, 22, 6);
  },
  polar_bear(p) {
    p.pair(m => p.circ(m(8), 9, 3.8, '#efe9dc').circ(m(8), 9, 1.8, '#cfc5b4'));
    p.ell(16, 17.5, 11, 10, '#f7f3ea');
    p.ell(16, 22, 5, 3.6, WHITE);
    p.ell(16, 20, 2.3, 1.4, INK);
    p.line(16, 21, 16, 23, 1, INK);
    mouthW(p, 23);
    eyes(p, 14, 4);
    cheeks(p, 19, 7);
  },
  arctic_fox(p) {
    p.pair(m => p.poly([[m(5), 14], [m(7), 2], [m(13.5), 10]], '#f4f2ec').poly([[m(7), 11.5], [m(7.8), 5.5], [m(11), 10]], '#d6cfc6'));
    p.pair(m => p.poly([[m(3), 21], [m(8), 15], [m(9), 25]], '#f4f2ec'));
    p.ell(16, 17.5, 10, 8.5, '#fbfaf6');
    p.ell(16, 22, 3.8, 2.8, WHITE);
    p.ell(16, 20.4, 1.8, 1.1, INK);
    mouthW(p, 22);
    eyes(p, 14, 3);
    cheeks(p, 19, 6);
  },
  tiger(p) {
    p.pair(m => p.circ(m(8), 9, 3.6, '#e98328').circ(m(8), 9, 1.8, '#fff1df'));
    p.ell(16, 17.5, 11, 9.5, '#ef8a2c');
    p.rect(15, 8, 2, 4, INK, true);
    p.pair(m => p.line(m(12.5), 9, m(12.5), 11.5, 1, INK, true)
      .line(m(5), 15, m(9), 16, 1.3, INK, true).line(m(5), 19, m(8.5), 19, 1.3, INK, true));
    p.pair(m => p.ell(m(10.5), 21.5, 4.4, 3.2, '#fff6e8').dot(Math.round(m(11)) - (m(11) > 16 ? 1 : 0), 12.5, '#fff6e8'));
    p.ell(16, 22.5, 3.8, 3, '#fff6e8');
    noseTri(p, 19.5, '#e0787f', 4, 2);
    mouthW(p, 22);
    eyes(p, 14, 3);
  },
  antelope(p) {
    p.pair(m => p.path([[m(13), 9], [m(11), 4], [m(11.5), 1.5]], 1.7, '#4a3626'));
    p.pair(m => p.ell(m(6.5), 12, 4.2, 2, '#c48a4f').ell(m(6.5), 12, 2.6, 0.9, '#f2d4b0'));
    p.ell(16, 17, 7.5, 11, '#c98a4a');
    p.pair(m => p.ell(m(12), 15, 2.6, 2.6, '#f8efe2'));
    p.ell(16, 25, 4.6, 3.2, '#f8efe2');
    p.pair(m => p.dot(Math.round(m(14.5)) - (m(14.5) > 16 ? 1 : 0), 25, INK));
    eyes(p, 14, 3);
    cheeks(p, 19, 4);
  },
  penguin(p) {
    p.pair(m => p.poly([[m(7), 15], [m(3), 24], [m(7.5), 24]], '#2b2f3a'));
    p.ell(16, 18, 9.5, 12, '#2b2f3a');
    p.ell(16, 21, 6.8, 9, '#fbfbf6');
    p.pair(m => p.circ(m(13), 12.5, 3.4, '#fbfbf6'));
    eyes(p, 11, 2);
    p.poly([[14, 15], [18, 15], [16, 18]], '#f2a22c');
    p.pair(m => p.ell(m(12.5), 30, 3, 1.3, '#f2a22c'));
    cheeks(p, 15, 5);
  },
  flamingo(p) {
    p.path([[12, 23], [12, 30]], 1, '#e5768f');
    p.path([[16, 23], [17, 26], [15, 28]], 1, '#e5768f');
    p.poly([[5, 17], [2, 15], [3, 20]], '#ee7f9b');
    p.ell(12, 19, 8, 5.5, '#f49ab0');
    p.ell(11, 18.5, 5, 3.4, '#ee7f9b');
    p.path([[18, 17], [21.5, 12], [20, 8], [21, 5.5]], 3, '#f49ab0');
    p.circ(21.5, 5.5, 3.2, '#f49ab0');
    p.poly([[23.5, 4.5], [28.5, 6], [27.5, 9.5], [24, 7.5]], '#fff1e0');
    p.poly([[26.8, 5.5], [28.5, 6], [27.5, 9.5], [26.2, 8.4]], INK);
    eye(p, 21, 4);
    p.rect(19, 7, 2, 1, BLUSH);
  },
  parrot(p) {
    p.poly([[13, 27], [19, 27], [17, 31], [15, 31]], '#2f7fd0');
    p.pair(m => p.ell(m(8), 21, 3.6, 7, '#2f7fd0'));
    p.rect(4, 16, 8, 2, '#f4c430', true).rect(20, 16, 8, 2, '#f4c430', true);
    p.ell(16, 21, 7.5, 8.5, '#d8343a');
    p.circ(16, 11.5, 7, '#e0403c');
    p.pair(m => p.ell(m(12), 12, 3, 3.4, WHITE));
    eyes(p, 11, 3);
    p.poly([[13, 14], [19, 14], [18, 18], [16, 20.5], [14, 18]], '#f3ead8');
    p.poly([[14.5, 17], [17.5, 17], [16, 19.5]], '#2b2b2b');
    p.pair(m => p.rect(m(14) - (m(14) > 16 ? 1 : 0), 29, 1, 2, '#5a5a5a'));
  },
  monkey(p) {
    p.pair(m => p.circ(m(5.5), 16, 3.8, '#7a4a2a').circ(m(5.5), 16, 2.2, '#f0c9a0'));
    p.ell(16, 15.5, 10, 10, '#7a4a2a');
    p.poly([[14, 6], [16, 3], [18, 6], [16, 8]], '#7a4a2a');
    p.pair(m => p.circ(m(12.5), 15, 4, '#f0c9a0'));
    p.ell(16, 21, 6.5, 5, '#f0c9a0');
    eyes(p, 13, 2);
    p.dot(15, 19, '#7a4a2a').dot(16, 19, '#7a4a2a');
    p.path([[13, 22], [16, 23.5], [19, 22]], 1, '#9a5a32');
    cheeks(p, 18, 5);
  },
  chameleon(p) {
    p.path([[10, 19], [7, 23], [5, 21]], 2.2, '#5fb34a');
    p.circ(5.5, 22.5, 3.4, '#5fb34a').circ(5.5, 22.5, 1.3, '#3f8a33');
    p.path([[13, 20], [12, 25]], 1.6, '#5fb34a').path([[20, 20], [21, 25]], 1.6, '#5fb34a');
    p.rect(10, 25, 4, 1, '#3f8a33').rect(19, 25, 4, 1, '#3f8a33');
    p.ell(16, 16.5, 8, 5.5, '#6cc04e');
    p.poly([[10, 11.5], [12, 9], [14, 11], [16, 9], [18, 11], [20, 9.5], [21, 12]], '#4f9e3a');
    p.line(10, 15, 21, 15, 1.2, '#a6dc6a', true).line(11, 18, 20, 18, 1, '#a6dc6a', true);
    p.poly([[21, 10], [29, 14.5], [28, 20], [21, 20.5]], '#6cc04e');
    p.circ(24.5, 15, 2.8, '#4f9e3a');
    eye(p, 24, 14);
    p.line(23, 18.5, 28, 18, 1, '#3f8a33');
    p.rect(22, 16, 2, 1, BLUSH);
  },
  butterfly(p) {
    const edge = '#2b2220', wing = '#f08a24';
    p.pair(m => p.ell(m(9), 11, 7.6, 7.6, edge).ell(m(9.5), 11, 6.2, 6.2, wing)
      .ell(m(10), 22, 5.8, 6.2, edge).ell(m(10.5), 21.5, 4.6, 5, wing));
    p.pair(m => p.line(m(15), 13, m(6), 7, 1, edge, true).line(m(15), 18, m(8), 24, 1, edge, true));
    for (const [x, y] of [[3, 9], [4, 13], [7, 5], [6, 25], [9, 27]]) p.dot(x, y, WHITE).dot(31 - x, y, WHITE);
    p.ell(16, 17, 1.8, 9, edge);
    p.circ(16, 7, 2.6, edge);
    p.pair(m => p.path([[m(15), 5], [m(12), 1.5]], 1, edge));
    p.dot(15, 7, WHITE).dot(16, 7, WHITE);
  },
  dolphin(p) {
    const skin = '#6fa3c8';
    p.poly([[8, 15], [3, 13], [3, 20], [8, 19]], skin);
    p.poly([[4, 16.5], [1, 11], [2.5, 16.5], [1, 22]], skin);
    p.poly([[12, 12.5], [18, 12], [13, 6]], skin);
    p.ell(16, 17, 10, 5.5, skin);
    p.ell(27, 18.5, 3.6, 1.8, skin);
    p.ell(16, 20.5, 9, 2.6, '#dfeef6', true);
    p.poly([[15, 20], [12, 25], [18, 21]], '#5a8fb6');
    eye(p, 21, 15);
    p.line(24, 19.4, 28, 19.8, 1, '#3b6f94');
    p.rect(19, 18, 2, 1, BLUSH);
  },
  shark(p) {
    const skin = '#7d8b99';
    p.poly([[7, 16], [1, 8], [3, 17], [1, 26], [7, 20]], skin);
    p.poly([[12, 12.5], [18.5, 12.5], [13, 4]], skin);
    p.ell(16.5, 18, 11, 6, skin);
    p.ell(17.5, 21.5, 9.5, 3.4, '#f2f2ee', true);
    p.poly([[15, 21], [11, 27], [18, 22]], '#6a7785');
    p.line(18, 16, 18, 19, 1, '#5f6c78').line(16, 16, 16, 19, 1, '#5f6c78');
    eye(p, 22, 15);
    p.path([[21, 21], [24, 21.6], [27, 20.6]], 1, INK);
    p.dot(22, 22, WHITE).dot(24, 22, WHITE).dot(26, 21, WHITE);
    p.rect(20, 18, 2, 1, BLUSH);
  },
  sea_turtle(p) {
    const skin = '#a3c46e';
    p.ell(7, 23, 3.2, 1.6, skin).ell(9, 11.5, 3.2, 1.6, skin);
    p.poly([[18, 20], [27, 27], [22, 19.5]], skin).poly([[19, 13], [26, 7], [22, 14]], skin);
    p.circ(26, 16, 3.6, skin);
    p.ell(15, 17, 9.5, 7.5, '#4f8a37');
    p.ell(15, 17, 5, 4, '#78ad4f', true);
    for (const [x, y] of [[9, 14], [9, 20], [21, 14], [21, 20], [15, 11], [15, 23]]) p.ell(x, y, 1.6, 1.3, '#78ad4f', true);
    eye(p, 26, 15);
    p.line(27, 18, 29, 17.6, 1, '#6a8f42');
    p.rect(24, 17, 1, 1, BLUSH);
  },
  jellyfish(p) {
    for (const x of [9, 12.5, 16, 19.5, 23]) p.path([[x, 17], [x - 1, 21], [x + 1, 25], [x, 29]], 1.3, '#c98ad6');
    p.dome(16, 18, 11.5, 13, '#e9a6e6');
    p.rect(4, 17, 24, 2, '#d58bd8');
    p.ell(11, 10, 2, 3, '#fbe3fa');
    eyes(p, 12, 3, { h: 2 });
    p.path([[15, 15], [16, 15.5], [17, 15]], 1, '#9a4f9e');
    cheeks(p, 14, 6);
  },
  manta_ray(p) {
    const skin = '#3d4a5c';
    p.line(16, 24, 16, 31, 1, skin);
    p.pair(m => p.rect(m(12) - (m(12) > 16 ? 2 : 0), 4, 2, 5, skin));
    p.poly([[16, 6], [30, 17], [22, 19], [16, 25], [10, 19], [2, 17]], skin);
    p.ell(16, 16, 7, 5, '#4f5d70', true);
    for (const [x, y] of [[11, 18], [21, 18], [14, 21], [18, 21]]) p.dot(x, y, '#c9d3dd');
    eyes(p, 10, 3, { h: 2, shine: '#c9d3dd', c: '#11161d' });
    p.path([[14, 13], [16, 14], [18, 13]], 1, '#11161d');
    cheeks(p, 12, 5);
  },
  octopus(p) {
    const skin = '#e8584a';
    for (const [x, dx] of [[8, -3], [12, -1.5], [16, 0], [20, 1.5], [24, 3]]) {
      p.path([[x, 19], [x + dx, 25], [x + dx * 1.6, 28]], 2.6, skin);
      p.circ(x + dx * 1.6 + (dx < 0 ? 1 : dx > 0 ? -1 : 1), 28.5, 1.3, skin);
    }
    p.ell(16, 13.5, 10.5, 10, skin);
    for (const [x, y] of [[10, 8], [21, 7], [16, 5], [23, 12]]) p.circ(x, y, 1.2, '#f2867a', true);
    p.pair(m => p.circ(m(12), 15, 2.6, WHITE));
    p.pair(m => { const x = m(12) > 16 ? 20 : 12; p.rect(x - 1, 14, 2, 3, INK).dot(x - 1, 14, WHITE); });
    p.path([[15, 19], [16, 20], [17, 19]], 1, '#9e2f26');
    cheeks(p, 18, 6);
  },
  clownfish(p) {
    const orange = '#f27a1a';
    p.poly([[7, 16], [1, 10], [1, 22]], INK).poly([[6.5, 16], [2.5, 12], [2.5, 20]], orange);
    p.ell(15, 9.5, 6, 3, INK).ell(15, 10, 5, 2.4, orange);
    p.ell(16, 16, 10.5, 7, orange);
    for (const [x, w] of [[19, 3], [11, 3]]) {
      p.rect(x - 1, 6, 1, 20, INK, true).rect(x, 6, w, 20, WHITE, true).rect(x + w, 6, 1, 20, INK, true);
    }
    p.poly([[14, 21], [11, 26], [17, 22]], INK).poly([[14, 21.5], [12, 25], [16.5, 22]], orange);
    eye(p, 23, 13);
    p.path([[25, 18], [26, 18.5]], 1, INK);
    p.rect(23, 16, 2, 1, BLUSH);
  },
  beluga(p) {
    const skin = '#f4f6f8';
    p.poly([[5, 17], [1, 12], [2.5, 17], [1, 23]], skin);
    p.ell(15, 18, 12, 7, skin);
    p.circ(23.5, 15, 6, skin);
    p.ell(28.5, 18.5, 2.2, 1.6, skin);
    p.ell(15, 23, 11, 2.6, '#d6e4ee', true);
    p.poly([[15, 21], [12, 26], [18, 22]], '#e2ebf2');
    eye(p, 24, 14);
    p.path([[24, 19.5], [27, 20], [29, 19]], 1, '#9fb2c2');
    p.rect(21, 17, 2, 1, BLUSH);
  },
  owl(p) {
    p.pair(m => p.poly([[m(5), 3], [m(11), 8], [m(6), 11]], '#7a5230'));
    p.ell(16, 18, 11, 12, '#9a6c3e');
    p.ell(16, 23.5, 7, 6.5, '#e8d2a8');
    for (const [x, y] of [[13, 21], [16, 20], [19, 21], [14, 25], [18, 25]]) p.dot(x, y, '#9a6c3e');
    p.pair(m => p.circ(m(11.5), 13, 5, '#efe0c2').circ(m(11.5), 13, 3.3, '#f4c430').circ(m(11.5), 13.5, 1.9, INK));
    p.pair(m => p.dot(Math.round(m(11)) - (m(11) > 16 ? 1 : 0), 12, WHITE));
    p.poly([[14.5, 16], [17.5, 16], [16, 19.5]], '#e39a1c');
    p.pair(m => p.rect(m(13) - (m(13) > 16 ? 2 : 0), 29, 2, 2, '#e39a1c'));
  },
  bat(p) {
    const wing = '#4a3a5a', fur = '#5b4a6b';
    p.pair(m => p.poly([[m(15), 13], [m(2), 7], [m(1), 14], [m(4), 13], [m(4.5), 18], [m(7.5), 16], [m(9.5), 21], [m(14), 19]], wing));
    p.pair(m => p.poly([[m(10.5), 11], [m(10), 2.5], [m(15), 8]], fur).poly([[m(11.5), 9.5], [m(11.2), 5], [m(13.6), 8]], '#d9a0b4'));
    p.ell(16, 19.5, 5.5, 7, fur);
    p.circ(16, 13, 6, fur);
    p.ell(16, 21, 3.5, 4.5, '#7a6a8a');
    eyes(p, 11, 2, { h: 2 });
    p.dot(15, 16, WHITE).dot(16, 16, WHITE);
    cheeks(p, 14, 4);
  },
  firefly(p) {
    const body = '#3b3346';
    p.ell(16, 23, 9.5, 7.5, '#fff6b8');
    p.pair(m => p.poly([[m(14), 13], [m(5), 10], [m(5), 19], [m(13), 19]], '#d6ecf6'));
    p.ell(16, 23, 5.5, 6, '#f9e04a');
    p.ell(14.5, 21, 1.4, 2, '#fffbe0');
    p.ell(16, 16, 4.2, 4, body);
    p.ell(16, 13.5, 4.8, 2, '#e8743a');
    p.pair(m => p.path([[m(14.5), 6], [m(11.5), 1.5]], 1, body));
    p.circ(16, 9, 4, body);
    p.pair(m => { const x = m(13) > 16 ? 17 : 13; p.rect(x, 8, 2, 2, WHITE).dot(x + (x > 16 ? 0 : 1), 9, INK); });
    p.rect(11, 11, 2, 1, BLUSH).rect(19, 11, 2, 1, BLUSH);
  },
  toucan(p) {
    p.rect(7, 26, 4, 5, '#22232a');
    p.ell(13, 19, 7, 10, '#22232a');
    p.circ(14, 10, 6, '#22232a');
    p.ell(15, 14, 4.2, 4.6, '#fff1c8', true);
    p.rect(12, 26, 3, 2, '#d8343a', true);
    p.poly([[18, 6.5], [30, 9], [29.5, 14], [18, 14.5]], '#f59a1e');
    p.rect(18, 6, 12, 2.2, '#f6c33a', true);
    p.poly([[27, 8.5], [30, 9], [29.5, 14], [27.5, 13]], INK);
    p.circ(15, 9, 2.4, '#6fc6e8');
    eye(p, 14, 8);
    p.pair(m => p.rect(m(12) - (m(12) > 16 ? 1 : 0), 29, 1, 2, '#6fc6e8'));
  },
  peacock(p) {
    p.dome(16, 22, 15, 20, '#2f8c6a');
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.08 + k * 0.14);
      const x = 16 - Math.cos(a) * 11, y = 22 - Math.sin(a) * 13;
      p.circ(x, y, 2.5, '#d9b23a').circ(x, y, 1.7, '#2aa38f').circ(x, y, 1, '#1f3f8a');
    }
    p.ell(16, 23, 4.8, 7, '#1f5fb8');
    p.path([[16, 18], [16, 12]], 3.4, '#2f78d0');
    p.circ(16, 11.5, 3.6, '#2f78d0');
    for (const x of [14, 16, 18]) p.path([[x, 8], [x + (x - 16) * 0.6, 4.5]], 1, '#1f5fb8').dot(Math.round(x + (x - 16) * 0.6), 4, '#2aa38f');
    eyes(p, 10, 1, { h: 2 });
    p.poly([[15, 13], [17, 13], [16, 15]], '#d9b48a');
    p.pair(m => p.rect(m(14) - (m(14) > 16 ? 1 : 0), 29, 1, 2, '#9a8a7a'));
  },

  /* Species of the shared world (front faces first, then whole or side views) */
  deer(p) {
    const antler = '#7a5232';
    p.pair(m => p.path([[m(13), 8], [m(10), 4.5], [m(9), 1.5]], 1.6, antler).path([[m(10.5), 5], [m(6.5), 3.5]], 1.3, antler).path([[m(12), 6.5], [m(13.5), 2.5]], 1.2, antler));
    p.pair(m => p.ell(m(6.5), 12, 4.4, 2.2, '#b8763e').ell(m(6.5), 12, 2.8, 1, '#f2d4b0'));
    p.ell(16, 17, 8, 10.5, '#c07f45');
    p.ell(16, 24, 5, 3.6, '#f6e6cf');
    p.ell(16, 22.3, 2.2, 1.3, INK);
    p.path([[14.5, 25.5], [16, 26.2], [17.5, 25.5]], 1, '#6b4423');
    p.dot(14, 10, '#f6e6cf').dot(17, 9, '#f6e6cf').dot(15, 8, '#f6e6cf');
    eyes(p, 14, 3);
    cheeks(p, 19, 5);
  },
  fox(p) {
    p.pair(m => p.poly([[m(5), 14], [m(7), 2], [m(13.5), 10]], '#d9692a').poly([[m(7), 11.5], [m(7.8), 5.5], [m(11), 10]], '#f6dcc4').poly([[m(6.6), 4.5], [m(7), 2], [m(8.4), 4]], '#3a2418'));
    p.pair(m => p.poly([[m(3), 21], [m(8), 15], [m(9), 25]], '#fbf4ea'));
    p.ell(16, 17.5, 10, 8.5, '#e47a30');
    p.pair(m => p.ell(m(10.5), 22, 4.6, 3.4, '#fbf4ea', true));
    p.ell(16, 22.5, 3.8, 3, '#fbf4ea');
    p.ell(16, 20.4, 1.8, 1.1, INK);
    mouthW(p, 22);
    eyes(p, 14, 3);
    cheeks(p, 18, 6);
  },
  rhino(p) {
    const skin = '#a19d95';
    p.pair(m => p.ell(m(8.5), 6.5, 2, 3.2, '#8a867f').ell(m(8.5), 6.8, 0.9, 2, '#d9b0a8'));
    p.ell(16, 15, 9, 8.5, skin);
    p.ell(16, 22, 8, 6, '#aaa69e');
    p.poly([[13, 21], [19, 21], [16.3, 12], [15.7, 12]], '#efe3c8');
    p.poly([[14.8, 11], [17.2, 11], [16, 7.5]], '#efe3c8');
    p.pair(m => p.ell(m(11.5), 24.5, 1, 0.8, '#5e5a54'));
    p.path([[12, 26.5], [16, 27.3], [20, 26.5]], 1, '#7f7b74');
    eyes(p, 15, 5, { h: 2 });
    cheeks(p, 18, 6);
  },
  leopard(p) {
    const rosette = '#5a3a1e';
    p.pair(m => p.circ(m(8), 9, 3.6, '#d9a040').circ(m(8), 9, 1.8, '#6b4423'));
    p.ell(16, 17.5, 11, 9.5, '#e8b450');
    for (const [x, y] of [[10, 11], [22, 11], [16, 9.5], [6.5, 16.5], [25.5, 16.5], [8, 13], [24, 13], [13, 11], [19, 11]]) {
      p.circ(x, y, 1.2, rosette, true);
    }
    p.pair(m => p.ell(m(10.5), 21.5, 4.4, 3.2, '#fff3dc'));
    p.ell(16, 22.5, 3.8, 3, '#fff3dc');
    noseTri(p, 19.5, '#c8706a', 4, 2);
    mouthW(p, 22, '#6b4423');
    eyes(p, 14, 3);
  },
  cheetah(p) {
    const dark = '#3a2a1a';
    p.pair(m => p.circ(m(8.5), 9, 3, '#d9a040').circ(m(8.5), 9, 1.5, dark));
    p.ell(16, 17.5, 10.5, 9.5, '#ebba5c');
    for (const [x, y] of [[11, 10], [20, 10], [15, 9], [17, 11], [7, 15], [24, 15], [8, 18], [23, 18], [13, 12], [18, 8]]) p.dot(x, y, dark);
    p.pair(m => p.ell(m(10.5), 21.5, 4.2, 3.2, '#fff3dc'));
    p.ell(16, 22.5, 3.8, 3, '#fff3dc');
    p.pair(m => p.line(m(11.5), 16.5, m(13), 21.5, 1.3, dark));
    noseTri(p, 19.5, dark, 4, 2);
    mouthW(p, 22.3, dark);
    eyes(p, 14, 3);
  },
  gorilla(p) {
    const fur = '#34343a', face = '#77707e';
    p.pair(m => p.circ(m(5.5), 16, 2.8, fur).circ(m(5.5), 16, 1.4, face));
    p.ell(16, 16.5, 10, 11, fur);
    p.ell(16, 7, 5, 4, fur);
    p.ell(16, 18.5, 7, 7.5, face);
    p.ell(16, 12.5, 7, 1.6, '#4a4650');
    p.ell(16, 19.3, 3.2, 1.8, '#4f4a56');
    p.pair(m => p.dot(m(15) - (m(15) > 16 ? 1 : 0), 19, INK));
    p.ell(16, 23.5, 4.5, 2.4, '#8a8290');
    p.path([[13.5, 23.5], [16, 24.3], [18.5, 23.5]], 1, '#2a2228');
    eyes(p, 14, 2);
    cheeks(p, 18, 5);
  },
  kangaroo(p) {
    p.pair(m => p.ell(m(10), 6.5, 2.6, 6, '#b8784a').ell(m(10), 7, 1.3, 4.2, '#efc8b0'));
    p.ell(16, 17, 8.5, 9, '#c4844e');
    p.ell(16, 23, 5, 4.4, '#f2dcc2');
    p.ell(16, 20.6, 2.2, 1.3, INK);
    mouthW(p, 22.5);
    eyes(p, 14, 3);
    cheeks(p, 18, 5);
  },
  sloth(p) {
    const mask = '#5a4430';
    p.ell(16, 16.5, 11, 10.5, '#a8906e');
    p.ell(16, 8.5, 5, 1.8, '#8a7454', true);
    p.ell(16, 17.5, 8.5, 8, '#e9dcc2');
    p.pair(m => p.path([[m(12.5), 14], [m(10), 18]], 3.2, mask));
    eyes(p, 14, 3);
    p.ell(16, 20, 2, 1.3, '#3a2a20');
    p.path([[12.5, 22], [14, 23.5], [16, 23.8], [18, 23.5], [19.5, 22]], 1, mask);
    cheeks(p, 21, 6);
  },
  raccoon(p) {
    const mask = '#2e2c32';
    p.pair(m => p.poly([[m(5), 13], [m(7), 4], [m(12.5), 9]], '#7c7a80').poly([[m(6.8), 10.5], [m(7.6), 6.5], [m(10.5), 9.2]], '#efe9e2'));
    p.ell(16, 17.5, 11, 9, '#8e8c92');
    p.rect(15, 9, 2, 5, '#5e5c62', true);
    p.pair(m => p.ell(m(10.5), 15, 4.6, 2.8, mask));
    p.pair(m => p.ell(m(10.5), 11.5, 3.4, 1, '#f4f1ec'));
    p.ell(16, 21.5, 5, 3.6, '#f4f1ec');
    p.ell(16, 20, 2, 1.2, INK);
    mouthW(p, 22);
    eyes(p, 14, 3);
    cheeks(p, 19, 7);
  },
  rabbit(p) {
    p.pair(m => p.ell(m(11.5), 7, 2.8, 7, '#efe6d8').ell(m(11.5), 7.5, 1.4, 5.2, '#f2b0bc'));
    p.ell(16, 19.5, 10, 8.5, '#f7f1e6');
    p.ell(16, 23, 4.5, 3, WHITE);
    noseTri(p, 21, '#e8808f', 3, 1.5);
    mouthW(p, 22.5, '#b07060');
    eyes(p, 17, 3);
    cheeks(p, 21, 6);
  },
  bison(p) {
    const fur = '#3e2716';
    p.pair(m => p.path([[m(9), 12], [m(4), 11], [m(3.5), 7]], 2.2, '#e6dcc6'));
    p.pair(m => p.ell(m(6), 15, 2.6, 1.6, '#4a2f1c'));
    p.ell(16, 18, 9.5, 9.5, '#5a3a22');
    for (const x of [9, 12, 16, 20, 23]) p.circ(x, 8.5, 2.6, fur);
    p.ell(16, 11.5, 8.5, 4.5, fur);
    p.ell(16, 28, 3.2, 2.4, fur);
    p.ell(16, 23.5, 5.5, 4, '#7a5a42');
    p.pair(m => p.ell(m(14), 23.5, 0.9, 1.1, '#2a1a10'));
    p.pair(m => p.ell(m(11), 16, 2.2, 1.8, '#8a6448'));
    eyes(p, 15, 4, { h: 2 });
    cheeks(p, 18, 6);
  },
  warthog(p) {
    p.pair(m => p.poly([[m(5), 12], [m(6), 5], [m(11), 9]], '#8a7262').poly([[m(6.5), 10.5], [m(7), 7], [m(9.5), 9]], '#d8a8a0'));
    p.poly([[13, 9], [14, 3], [16, 6], [18, 3], [19, 9]], '#4a3a2e');
    p.ell(16, 15.5, 9, 8, '#9a8070');
    p.pair(m => p.ell(m(9.5), 18.5, 1.2, 1.4, '#8a7262'));
    p.ell(16, 23, 6.5, 4.5, '#b39484');
    p.ell(16, 24, 4, 2.6, '#d4aaa2');
    p.pair(m => p.path([[m(11), 25.5], [m(7.5), 22.5], [m(7), 18]], 1.5, '#fbf3e2'));
    p.pair(m => p.ell(m(14.5), 24, 0.7, 1, '#5e4438'));
    eyes(p, 13, 3, { h: 2 });
    cheeks(p, 17, 5);
  },
  meerkat(p) {
    const fur = '#d8b88a';
    p.pair(m => p.circ(m(7.5), 13, 2, '#5a4430'));
    p.ell(16, 15, 8, 8, fur);
    p.ell(16, 23, 4.5, 6, fur);
    p.ell(16, 22.5, 3.4, 4, '#f0dcbc', true);
    p.pair(m => p.ell(m(12), 14.5, 2.8, 2.4, '#4a3424'));
    eyes(p, 13, 3);
    p.ell(16, 26.5, 1.8, 1.1, INK);
    p.path([[15, 28], [16, 28.6], [17, 28]], 1, '#6b4a30');
    cheeks(p, 19, 5);
  },
  squirrel(p) {
    p.path([[24, 28], [28, 22], [28.5, 13], [25, 6.5]], 6, '#b0642e');
    p.path([[26.5, 23], [27, 15]], 1.4, '#d8905a', true);
    p.pair(m => p.poly([[m(8), 11], [m(8.5), 3], [m(12.5), 8]], '#c8743a').poly([[m(9), 9], [m(9), 5.5], [m(11), 8]], '#f2c8a8'));
    p.ell(16, 17.5, 9, 8.5, '#cf7c3e');
    p.pair(m => p.ell(m(11), 21, 3.4, 2.6, '#fbecd6'));
    p.ell(16, 22, 3.4, 3, '#fbecd6');
    p.ell(16, 20, 1.8, 1.1, INK);
    p.rect(15, 22.5, 2, 2, WHITE);
    eyes(p, 15, 3);
    cheeks(p, 19, 6);
  },
  hedgehog(p) {
    for (let k = 0; k <= 12; k++) {
      const a = Math.PI * (0.85 + k * 1.3 / 12), w = 0.2;
      p.poly([[16 + Math.cos(a - w) * 9, 17 + Math.sin(a - w) * 9], [16 + Math.cos(a) * 14.5, 17 + Math.sin(a) * 14.5], [16 + Math.cos(a + w) * 9, 17 + Math.sin(a + w) * 9]], '#5e4028');
    }
    p.ell(16, 17, 11, 10, '#7a5638');
    p.ell(16, 21, 7.5, 7, '#efd9b8');
    p.ell(16, 25, 3.5, 3, '#f5e4c8');
    p.ell(16, 25.2, 1.6, 1, INK);
    eyes(p, 18, 3, { h: 2 });
    cheeks(p, 22, 5);
  },
  camel(p) {
    const fur = '#d0a066', dark = '#a8783e';
    for (const x of [8, 11.5, 18, 21.5]) p.rect(x, 20, 2, 9, x % 1 ? dark : fur).rect(x - 0.5, 28.5, 3, 1.5, dark);
    p.path([[6.5, 15], [5, 21]], 1, dark);
    p.ell(15, 17, 9, 5.5, fur);
    p.ell(13, 11.5, 5, 4.2, fur);
    p.ell(13, 9, 3, 1.4, '#dcb27a', true);
    p.path([[22, 16], [25, 10], [25.5, 7]], 3.4, fur);
    p.ell(24.5, 3.8, 1, 1.2, dark);
    p.ell(26.5, 6.5, 3.6, 2.6, fur);
    p.ell(29, 7.8, 1.8, 2, '#dcae74');
    p.dot(30, 7, '#6b4a2a');
    p.path([[28.5, 9.2], [30, 9.4]], 1, '#8a6238');
    eye(p, 26, 5);
    p.rect(25, 8, 2, 1, BLUSH);
  },
  seal(p) {
    const whisker = '#6a737c';
    p.ell(16, 16.5, 11, 10.5, '#a7b0b8');
    p.ell(16, 22, 6, 4, '#c9d0d6');
    eyes(p, 13, 3, { w: 3, h: 3 });
    p.ell(16, 20, 2, 1.2, INK);
    mouthW(p, 22);
    p.pair(m => { const x = v => m(v) - (m(v) > 16 ? 1 : 0); p.dot(x(12), 22, whisker).dot(x(11), 23.5, whisker).dot(x(12.5), 25, whisker); });
    cheeks(p, 19, 7);
  },
  otter(p) {
    const whisker = '#8a6a4a';
    p.pair(m => p.circ(m(7.5), 10, 2.2, '#6b4a30'));
    p.ell(16, 16.5, 10, 9, '#7a5435');
    p.ell(16, 21, 7.5, 5.5, '#e8d3b4');
    p.pair(m => p.ell(m(12), 19.5, 3, 2.5, '#e8d3b4'));
    p.ell(16, 18.6, 2.2, 1.3, INK);
    mouthW(p, 20.5);
    p.pair(m => { const x = v => m(v) - (m(v) > 16 ? 1 : 0); p.dot(x(11), 20, whisker).dot(x(11.5), 22, whisker); });
    eyes(p, 13, 3);
    cheeks(p, 16.5, 6.5);
  },
  walrus(p) {
    const whisker = '#7a5248';
    p.ell(16, 14, 10.5, 9, '#a8786a');
    p.pair(m => p.path([[m(13), 20], [m(13), 28.5]], 1.8, '#fbf3e2'));
    p.pair(m => p.ell(m(12.5), 19, 4, 3.4, '#c49284'));
    p.pair(m => { const x = v => m(v) - (m(v) > 16 ? 1 : 0); p.dot(x(10.5), 18, whisker).dot(x(12.5), 19, whisker).dot(x(10.5), 20.5, whisker); });
    p.ell(16, 15.6, 1.8, 1, '#5a3a30');
    eyes(p, 10, 4, { h: 2 });
    cheeks(p, 13.5, 7);
  },
  crab(p) {
    const shell = '#e0502e', dark = '#b03a20';
    p.pair(m => { for (const y of [18, 21, 24]) p.path([[m(9), y], [m(4), y + 2], [m(3), y + 5]], 1.4, shell); });
    p.pair(m => p.path([[m(9), 16], [m(5.5), 11]], 2, shell).circ(m(5.5), 8, 3.6, shell).line(m(5.5), 4.5, m(5.5), 8, 1, dark, true));
    p.ell(16, 19, 9, 6.5, shell);
    p.ell(16, 16.5, 6, 2.2, '#f07a52', true);
    p.pair(m => p.line(m(13), 14, m(12.5), 9.5, 1.2, shell).circ(m(12.5), 8, 2.1, WHITE));
    p.pair(m => { const x = m(12.5) > 16 ? 19 : 12; p.rect(x, 7, 1, 2, INK); });
    p.path([[14, 21], [16, 22], [18, 21]], 1, '#8a2a18');
    cheeks(p, 19, 5);
  },
  eagle(p) {
    p.poly([[3, 19], [1, 30], [10, 27]], '#4a2e1a');
    p.ell(12, 22, 9, 8.5, '#5a3a22');
    p.ell(12, 22, 5, 5, '#6b4a2e', true);
    p.rect(11, 30, 5, 1.5, '#f2b632');
    p.ell(12, 17, 6, 3, '#f6f2ea');
    p.circ(16, 12, 7.5, '#f6f2ea');
    p.poly([[21, 9.5], [27, 10.5], [29, 13.5], [27.5, 17], [26.5, 14.5], [21, 15.5]], '#f2b632');
    p.poly([[26.5, 14], [29, 13.5], [27.5, 17]], '#d48a1a');
    p.line(15, 9, 21.5, 9.5, 1.2, '#d8d0c2');
    p.rect(18, 10, 2, 2, '#e0a82a').dot(19, 11, INK).dot(18, 10, WHITE);
    p.rect(15, 14, 2, 1, BLUSH);
  },
  swan(p) {
    const white = '#fbfbf6';
    p.poly([[4, 20], [1.5, 13], [9, 18]], white);
    p.ell(13, 22, 10, 6.5, white);
    p.ell(12, 20.5, 7, 3.6, '#e9e5dc', true);
    p.line(8, 21, 16, 20, 1, '#d8d2c6', true);
    p.path([[20, 21], [23.5, 16], [21, 11], [21.5, 7]], 3.2, white);
    p.circ(22.5, 6.5, 3.3, white);
    p.poly([[25, 5.5], [30, 7.5], [25.5, 9]], '#f28a2a');
    p.poly([[24.3, 5], [26, 5.6], [25.4, 8.3]], '#26262a');
    eye(p, 21, 5);
    p.rect(20, 8, 2, 1, BLUSH);
  },
  bee(p) {
    const ink = '#2e2620';
    p.pair(m => p.ell(m(8), 12, 5, 4, '#d6ecf6').ell(m(8.5), 12.5, 3, 2.2, '#eef7fb'));
    p.poly([[14.5, 28], [17.5, 28], [16, 31]], ink);
    p.ell(16, 22, 8.5, 7, '#f5c227');
    p.rect(6, 20, 20, 2.5, ink, true).rect(6, 25, 20, 2.5, ink, true);
    p.pair(m => p.path([[m(14), 7], [m(11.5), 2.5]], 1, ink).circ(m(11.5), 2.5, 1.2, ink));
    p.circ(16, 11.5, 6, '#f9d23a');
    eyes(p, 10, 2.5, { h: 2 });
    p.path([[15, 14], [16, 14.6], [17, 14]], 1, '#8a5a1a');
    cheeks(p, 13, 4.5);
  },
  crocodile(p) {
    const g = '#5e8f3a', dark = '#3f6a26';
    p.poly([[1, 21], [9, 17], [9, 23.5]], g);
    p.rect(7.5, 23, 3, 4, g).rect(14.5, 23, 3, 4, g);
    p.ell(12, 20, 7.5, 4.5, g);
    p.ell(12, 23, 6.5, 1.6, '#c9d48a', true);
    for (const x of [6, 9, 12, 15]) p.dot(x, 15, dark);
    p.ell(21, 18, 4.5, 4, g);
    p.rect(21, 15.5, 9, 3.5, g);
    p.rect(21, 19.5, 8, 2, '#7aa850');
    for (const x of [23, 25, 27]) p.dot(x, 19, WHITE);
    p.circ(20.5, 13.5, 2.4, g);
    eye(p, 20, 12.5);
    p.dot(29, 16, dark);
    p.rect(17, 17, 2, 1, BLUSH);
  },
  seahorse(p) {
    const c = '#f2a23a', ridge = '#d88426';
    p.path([[14, 22], [13, 27], [16, 29.5], [19, 27.5], [17.5, 25.5]], 2.6, c);
    p.poly([[10.5, 14], [7, 16.5], [10.5, 20]], '#f8cf7a');
    p.ell(15, 17, 5, 7, c);
    p.ell(17, 18, 2.4, 5, '#f8cf7a', true);
    for (const y of [13, 16, 19, 22]) p.line(10, y, 13, y, 1, ridge, true);
    p.path([[19, 9], [25, 10.5]], 2.6, c);
    p.circ(25.5, 10.8, 1.3, c);
    p.poly([[13, 5], [14.5, 1.5], [17, 4]], c);
    p.circ(16, 8, 4.5, c);
    eye(p, 16, 7);
    p.rect(16, 10, 2, 1, BLUSH);
  },
  pufferfish(p) {
    const spike = '#c8902a';
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2, w = 0.16;
      p.poly([[16 + Math.cos(a - w) * 9, 16 + Math.sin(a - w) * 9], [16 + Math.cos(a) * 12.5, 16 + Math.sin(a) * 12.5], [16 + Math.cos(a + w) * 9, 16 + Math.sin(a + w) * 9]], spike);
    }
    p.poly([[6, 16], [1, 11], [1, 21]], '#e8b84a');
    p.circ(16, 16, 10, '#f2cf62');
    p.ell(17, 21.5, 8, 4, '#fbf2d0', true);
    for (const [x, y] of [[12, 10], [17, 8.5], [10, 15], [14, 13]]) p.circ(x, y, 1, spike, true);
    p.poly([[13, 18], [10, 22], [16, 20]], '#e8b84a');
    p.circ(21, 14, 2.8, WHITE);
    p.rect(21, 13, 2, 3, INK).dot(21, 13, WHITE);
    p.ell(26.5, 18, 1.6, 1.4, '#f08a5a');
    p.rect(19, 18, 2, 1, BLUSH);
  },
  starfish(p) {
    const pts = [];
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 6 : 14.5;
      pts.push([16 + Math.cos(a) * r, 17 + Math.sin(a) * r]);
    }
    p.poly(pts, '#f08a5a');
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + k * Math.PI * 2 / 5;
      for (const d of [8, 11]) p.dot(16 + Math.cos(a) * d, 17 + Math.sin(a) * d, '#fcd2b0');
    }
    eyes(p, 14, 2, { h: 2 });
    p.path([[15, 18.5], [16, 19.1], [17, 18.5]], 1, '#a04a2a');
    cheeks(p, 17, 4);
  },
  ostrich(p) {
    const leg = '#e3a49a';
    p.path([[12, 22], [11, 27], [12, 30.5]], 1.6, leg).path([[16, 22], [17, 27], [16, 30.5]], 1.6, leg);
    p.rect(11, 30, 3, 1.5, leg).rect(15, 30, 3, 1.5, leg);
    p.ell(5, 15, 3, 3.5, '#fbfaf6');
    p.ell(13, 18, 8.5, 6, '#2e2a2a');
    p.ell(12, 17, 5, 3, '#4a4444', true);
    p.ell(15, 21.5, 4, 1.4, '#fbfaf6', true);
    p.path([[19, 15], [21, 9], [21, 5]], 2.4, '#e8b8a8');
    p.circ(21.5, 4.5, 3, '#d8c8b8');
    p.poly([[24, 3.8], [28.5, 5], [24, 6.6]], leg);
    eye(p, 21, 3);
    p.rect(19, 6, 2, 1, BLUSH);
  },

  /* World-only species (sold in the village market; models in game/species-extra.js) */
  saola(p) {
    const fur = '#7a4a28', dark = '#2e1e14', W = '#fbf3e2';
    p.pair(m => p.path([[m(13.5), 9], [m(12.6), 4], [m(12.2), 0.5]], 1.6, dark));     // long straight horns
    p.pair(m => p.ell(m(6), 12.5, 4.6, 2, fur).ell(m(6), 12.5, 3, 0.9, '#d8a880'));
    p.ell(16, 17, 7.5, 10.5, fur);
    p.pair(m => p.line(m(10.5), 12, m(13.5), 13, 1.2, W, true));                       // white brow marks
    p.pair(m => p.ell(m(11.2), 21, 1.8, 2.6, W, true));                                // white cheek marks
    p.ell(16, 24.5, 4.4, 3.4, '#4a2e1a');
    p.ell(16, 27.4, 2.8, 1, W, true);
    p.pair(m => p.dot(Math.round(m(14.5)) - (m(14.5) > 16 ? 1 : 0), 24, INK));
    eyes(p, 14.5, 3);
    cheeks(p, 19, 5);
  },
  douc(p) {
    const grey = '#9a968e', K = '#2e2c30', W = '#fbf6ea';
    p.pair(m => p.ell(m(8.5), 21.5, 4, 5, W));                                         // white whiskers fanning out
    p.ell(16, 15, 10, 10, grey);
    p.ell(16, 7.5, 8.5, 3.6, K, true);                                                 // dark brow band
    p.ell(16, 18, 6.5, 7, '#f0a848');                                                  // golden face
    p.ell(16, 25, 5, 3, W);                                                            // white chin
    p.pair(m => p.line(m(11.5), 15, m(14), 16.2, 1.4, INK));                           // slanted eyes
    p.ell(16, 20.5, 1.6, 1, '#b8702e');
    p.path([[14.5, 22.5], [16, 23.2], [17.5, 22.5]], 1, '#9a5a28');
    cheeks(p, 19, 5);
  },
  sun_bear(p) {
    const fur = '#2e2826';
    p.ell(16, 30, 11, 5, fur);
    p.path([[9.5, 27], [12, 30.4], [16, 31.4], [20, 30.4], [22.5, 27]], 1.8, '#f0b443'); // golden U on the chest
    p.pair(m => p.circ(m(8.5), 8.5, 3, fur).circ(m(8.5), 8.5, 1.4, '#4a403c'));
    p.ell(16, 16, 10.5, 9.5, fur);
    p.ell(16, 20, 5.5, 4.2, '#d9a468');                                                // pale muzzle
    p.ell(16, 18.2, 2.2, 1.4, INK);
    p.line(16, 19, 16, 21, 1, INK);
    mouthW(p, 21);
    eyes(p, 12.5, 4, { h: 2 });
    cheeks(p, 17, 7);
  },
  pangolin(p) {
    const dark = '#5e4430', plate = '#9a7a4e', skin = '#c8a886';
    p.path([[8, 21], [4, 23], [2, 19.5], [3.5, 15.5]], 4.2, dark);                     // tail curling round
    p.rect(10, 22, 2.5, 5, dark).rect(18, 22, 2.5, 5, dark);
    p.ell(15, 17.5, 9, 6.5, dark);
    for (const [x, y] of [[9, 14.5], [13, 12.5], [17, 12.5], [21, 14.5], [11, 17.5], [15, 16.5], [19, 17.5], [13, 21], [17, 21], [4, 18], [5, 22]]) {
      p.ell(x, y, 1.9, 1.3, plate, true);                                             // overlapping scales
    }
    p.ell(24.5, 19, 4, 3, skin);
    p.poly([[26.5, 17.2], [31, 19.6], [26.5, 21.2]], skin);                            // pointed snout
    p.dot(30, 19, '#3a2a20');
    eye(p, 24, 17.5);
    p.rect(22, 20, 2, 1, BLUSH);
  },
  tam_dao_newt(p) {
    const K = '#3e2e26', O = '#f06a2a';
    p.path([[1.5, 14], [6, 17], [10, 18]], 3, K);                                      // flat tail
    p.path([[2.5, 16], [7, 18.6]], 1, O, true);
    p.path([[11, 21], [9.5, 25]], 1.6, K).path([[18, 21], [20, 25]], 1.6, K);
    p.rect(8, 25, 3, 1, O).rect(19.5, 25, 3, 1, O);
    p.ell(15, 18.5, 7.5, 3.6, K);
    p.ell(15, 21, 7, 1.6, O, true);                                                    // orange-red belly…
    for (const x of [11, 14, 17]) p.dot(x, 21, INK);                                   // …with black spots
    for (const x of [10, 13, 16, 19]) p.dot(x, 15, '#6a5446');                         // warty back
    p.ell(24, 18, 4.5, 3.2, K);
    p.ell(25, 20.4, 3.6, 1, O, true);
    eye(p, 25, 16);
    p.path([[26, 19.4], [28.5, 19]], 1, '#1e1612');
    p.rect(22, 19, 2, 1, BLUSH);
  },
  pheasant(p) {
    const bl = '#2c3d6e', leg = '#c0503c';
    p.path([[13, 23], [12, 29]], 1.3, leg).path([[17, 23], [18, 29]], 1.3, leg);
    p.rect(10.5, 29, 3, 1.2, leg).rect(17, 29, 3, 1.2, leg);
    p.poly([[10, 17], [3, 7], [1, 10], [6, 20]], '#1f2c52');                          // arched tail
    p.ell(15, 19, 8, 5.5, bl);
    p.ell(14, 18, 5, 3, '#4a68a8', true);                                              // glossy wing
    p.path([[20, 16], [22, 10]], 3, bl);
    p.circ(22.5, 8.5, 3.4, bl);
    p.poly([[21, 6], [16.5, 1], [19.5, 1.5], [24, 5.5]], '#f6f4ec');                  // white crest, swept back
    p.ell(23.6, 9, 2.2, 2.2, '#d23c2a');                                               // red face
    eye(p, 23, 8);
    p.poly([[25.5, 8.5], [28.5, 9.5], [25.5, 10.5]], '#e8dcc0');
  },
  capybara(p) {
    const fur = '#a8703e';
    p.pair(m => p.circ(m(9), 9, 2.2, '#7a5030'));
    p.ell(16, 17.5, 9.5, 10, fur);
    p.rect(8, 13, 16, 13, fur);                                                        // the boxy head
    p.ell(16, 24, 6.5, 4.5, '#8a5a32');
    p.ell(16, 22.5, 4, 1.6, '#3a2818');                                                // wide nose
    p.path([[14, 26], [16, 26.8], [18, 26]], 1, '#3a2818');
    eyes(p, 13, 4, { h: 2 });
    cheeks(p, 17, 6);
    p.ell(15, 6.5, 3, 2.2, '#f2c335').circ(18, 5, 1.7, '#f2c335');                    // a little bird on its head
    p.dot(20, 5, '#e8893c').dot(18, 4, INK);
  },
  alpaca(p) {
    const wool = '#f6efe0', face = '#e8dcc4';
    p.pair(m => p.ell(m(9), 6, 1.6, 4, face).ell(m(9), 6.5, 0.7, 2.6, '#d8b8a8'));    // banana ears
    p.ell(16, 28, 8, 5, wool);
    p.ell(16, 16.5, 7, 10, face);
    for (const [x, y, r] of [[11.5, 8, 3.2], [16, 6, 3.6], [20.5, 8, 3.2], [13.5, 10, 3], [18.5, 10, 3]]) p.circ(x, y, r, wool); // pom-pom hairdo
    p.ell(16, 22.5, 4.2, 3.2, '#f8f2e8');
    p.path([[14.5, 21], [16, 22], [17.5, 21]], 1, '#6b4a3a');
    p.line(16, 22, 16, 23.5, 1, '#6b4a3a');
    p.path([[14.5, 24.5], [16, 25], [17.5, 24.5]], 1, '#6b4a3a');
    eyes(p, 14, 3, { w: 3, h: 3 });
    cheeks(p, 18, 5);
  },
  lemur(p) {
    const grey = '#a8a49c', W = '#f6f3ec', K = '#2e2c30';
    p.path([[26, 30], [29, 22], [28, 14], [25, 9]], 3.2, W);                           // ringed tail, curled up
    for (const [x, y] of [[28.7, 26], [29, 19.5], [27.4, 13]]) p.circ(x, y, 1.7, K, true);
    p.circ(25, 8.5, 1.8, K);
    p.pair(m => p.poly([[m(6), 12], [m(7), 4], [m(12), 9]], grey).poly([[m(7.5), 10], [m(8), 6], [m(10.5), 9]], W));
    p.ell(16, 16, 10, 9, grey);
    p.ell(16, 19, 7, 7.5, W);                                                          // white face
    p.pair(m => p.ell(m(12), 16, 2.8, 3.2, K));                                        // black eye patches
    p.pair(m => p.circ(m(12), 16, 1.6, '#f0a030'));                                    // amber eyes
    p.pair(m => p.rect(m(12) - (m(12) > 16 ? 1 : 0), 15, 1, 2, INK));
    p.ell(16, 24, 2.6, 2, K);                                                          // black nose
    cheeks(p, 20, 5);
  },
  snow_leopard(p) {
    const fur = '#e0dcd2', ros = '#5c5852';
    p.pair(m => p.circ(m(8), 9.5, 3.2, fur).circ(m(8), 9.5, 1.6, ros));
    p.ell(16, 17.5, 11, 9.5, fur);
    for (const [x, y] of [[10, 11], [22, 11], [16, 9], [7, 16], [25, 16], [13, 10.5], [19, 10.5], [8, 20], [24, 20]]) {
      p.circ(x, y, 1.3, ros, true).dot(x, y, fur);                                     // hollow rosettes
    }
    p.pair(m => p.ell(m(10.5), 21.5, 4.4, 3.2, '#f8f6f0'));
    p.ell(16, 22.5, 3.8, 3, '#f8f6f0');
    noseTri(p, 19.5, '#d88a8a', 4, 2);
    mouthW(p, 22, '#6b5a52');
    eyes(p, 14, 3, { c: '#4a6a48' });
  },
  reindeer(p) {
    const ant = '#d8c49a';
    p.pair(m => p.path([[m(13), 9], [m(9), 5], [m(5), 2.2]], 1.6, ant).path([[m(9.5), 5.5], [m(10), 1.6]], 1.3, ant)
      .path([[m(7), 3.5], [m(3), 4.5]], 1.2, ant).path([[m(12), 8], [m(14), 4.5]], 1.2, ant));       // big branching antlers
    p.pair(m => p.ell(m(6.5), 12.5, 4, 2, '#8a6a52').ell(m(6.5), 12.5, 2.4, 0.9, '#e8cdb8'));
    p.ell(16, 28, 8, 4.5, '#f2ead8');                                                  // shaggy pale throat
    p.ell(16, 17, 7.5, 10.5, '#9a7a5e');
    p.ell(16, 24, 5, 3.6, '#6b5440');
    p.ell(16, 22.5, 2.4, 1.4, INK);
    p.path([[14.5, 25.5], [16, 26.2], [17.5, 25.5]], 1, '#3a2a1c');
    eyes(p, 14, 3);
    cheeks(p, 19, 5);
  },
  narwhal(p) {
    const skin = '#9aa4ac';
    p.poly([[5, 17], [1, 12], [2.5, 17], [1, 23]], skin);
    p.ell(14, 18, 11, 6, skin);
    p.circ(22, 16.5, 5, skin);
    p.ell(14, 22.5, 10, 2.2, '#e4e8ea', true);
    for (const [x, y] of [[9, 14], [13, 13], [17, 14], [11, 16.5], [15, 16]]) p.dot(x, y, '#6a747c'); // mottled back
    p.line(25.5, 15, 31.5, 9.5, 1.2, '#f2e8d0');                                       // the tusk: one long tooth
    p.dot(27.3, 13.4, '#c8b890').dot(29.4, 11.4, '#c8b890');
    p.poly([[14, 21], [11, 26], [17, 22]], '#8a949c');
    eye(p, 22, 15);
    p.path([[22, 19.5], [25, 20], [27, 19]], 1, '#6a747c');
    p.rect(20, 17.5, 2, 1, BLUSH);
  },
  axolotl(p) {
    const pink = '#f4aab8', gill = '#e05a7a';
    p.pair(m => { for (const [x1, y1, x2, y2] of [[9, 12, 3.5, 6], [8, 15, 1.5, 13.5], [8.5, 18, 2.5, 21.5]]) p.line(m(x1), y1, m(x2), y2, 2, gill); });
    p.pair(m => { for (const [x, y] of [[5, 8], [3.5, 10], [4, 13], [2.5, 16], [4, 20]]) p.dot(m(x) - (m(x) > 16 ? 1 : 0), y, '#f48aa4'); });
    p.ell(16, 24.5, 6, 5, pink);
    p.ell(16, 25.5, 4, 3, '#f8c8d0', true);
    p.pair(m => p.rect(m(9.5) - (m(9.5) > 16 ? 2 : 0), 26, 2, 3, pink));
    p.ell(16, 16.5, 9, 7, pink);                                                       // wide, flat head
    eyes(p, 13, 5, { h: 2 });
    p.path([[12, 19], [14, 20.3], [16, 20.5], [18, 20.3], [20, 19]], 1, '#b0506a');    // big smile
    cheeks(p, 17, 7);
  },
  platypus(p) {
    const fur = '#7a5236', bill = '#3e3e46';
    p.ell(5, 20, 4, 2.5, '#6a4428');                                                   // flat tail
    p.poly([[10, 22], [7, 27], [12, 26]], bill).poly([[17, 22], [16, 27], [20, 26.5]], bill); // webbed feet
    p.ell(14, 19, 8.5, 5.5, fur);
    p.ell(14, 22.5, 7, 2, '#d0a880', true);
    p.circ(21.5, 16.5, 4.2, fur);
    p.poly([[23.5, 15.5], [31, 16.8], [31, 20], [23.5, 19.5]], bill);                  // flat duck bill
    p.rect(28, 17, 1, 1, '#1d1d22');
    eye(p, 21, 15);
    p.rect(19, 17.5, 2, 1, BLUSH);
  },
  kiwi(p) {
    const fur = '#8a6440', dark = '#6a4a30', leg = '#d8c49a';
    p.path([[13, 25], [12, 29]], 1.6, leg).path([[18, 25], [19, 29]], 1.6, leg);
    p.rect(10.5, 29, 3, 1.3, leg).rect(18, 29, 3, 1.3, leg);
    p.ell(15, 18, 10, 8, fur);
    for (const [x, y] of [[9, 14], [12, 12], [8, 19], [12, 22], [16, 13], [17, 20]]) p.line(x, y, x + 1.5, y + 1, 1, dark, true); // hair-like feathers
    p.circ(23, 13, 4, fur);
    p.path([[26, 14], [29, 18], [30.5, 23]], 1.3, '#ead8b0');                          // long, down-curved beak
    p.dot(30, 23, '#8a7a5a');                                                          // nostrils at the tip
    p.dot(23, 12, INK);
    p.rect(21, 14, 2, 1, BLUSH);
  },
  cow(p) {
    const ink = '#3a2c22';
    p.pair(m => p.poly([[m(9), 8], [m(7.5), 2.5], [m(12), 6.5]], '#e6dcc0'));
    p.pair(m => p.ell(m(5), 11.5, 4, 2.4, ink).ell(m(5.2), 11.7, 2.4, 1.2, '#e9b3a8'));
    p.ell(16, 16, 9, 10, '#fbf7ec');
    p.ell(9.5, 13, 4.6, 5.4, ink, true);
    p.ell(23.5, 12, 3.4, 4, ink, true);
    p.ell(16, 24, 7.5, 5, '#f0b9b0');
    p.pair(m => p.ell(m(13), 23.5, 1.1, 1.4, '#9a5f58'));
    p.path([[13.5, 26.6], [16, 27.4], [18.5, 26.6]], 1, '#9a5f58');
    for (const x of [10, 20]) p.rect(x - 0.5, 14, 3, 4, WHITE);
    eyes(p, 14, 4);
    cheeks(p, 19, 5);
  },
  pig(p) {
    p.pair(m => p.poly([[m(5), 12], [m(6), 3.5], [m(13), 8]], '#e08f8a').poly([[m(6.8), 10.5], [m(7.2), 6], [m(10.5), 8.4]], '#c9726f'));
    p.ell(16, 17.5, 11, 10, '#f5b7ae');
    p.ell(16, 21, 5.4, 4, '#e6948e');
    p.pair(m => p.ell(m(14), 21, 1, 1.6, '#9a4f4c'));
    p.path([[13.5, 25.8], [16, 26.6], [18.5, 25.8]], 1, '#b5625e');
    eyes(p, 14, 4);
    cheeks(p, 18, 7);
  },
  sheep(p) {
    const wool = '#fbf7ec', face = '#4d4138';
    for (const [x, y, r] of [[8, 10, 5], [24, 10, 5], [5.5, 17, 4.5], [26.5, 17, 4.5], [9, 24, 4.6], [23, 24, 4.6], [16, 7, 6], [16, 26, 5]]) p.circ(x, y, r, wool);
    p.ell(16, 16, 10, 9.5, wool);
    p.pair(m => p.ell(m(6), 15.5, 3.6, 2, face));
    p.ell(16, 18.5, 6.8, 8, face);
    for (const [x, y, r] of [[12, 10.5, 3], [16, 9.5, 3.4], [20, 10.5, 3]]) p.circ(x, y, r, '#f1eadb');
    for (const x of [11, 18]) p.rect(x, 15, 3, 4, WHITE);
    eyes(p, 15, 2.5);
    noseTri(p, 21.5, '#e8a0a0', 3, 1.5);
    mouthW(p, 23, '#d8c8b8');
    cheeks(p, 20, 4);
  },
  goat(p) {
    const horn = '#6f5c46';
    p.pair(m => p.path([[m(12.5), 8], [m(10), 4], [m(6.5), 2.5]], 2.4, horn));
    p.pair(m => p.ell(m(5.5), 14, 4, 1.9, '#8f6d46').ell(m(5.7), 14.1, 2.4, 0.9, '#e6c0a8'));
    p.poly([[13, 26], [19, 26], [16, 31.5]], '#f3ead6');
    p.ell(16, 16.5, 8, 10, '#d8bd92');
    p.rect(14.5, 6, 3, 10, '#f3ead6', true);
    p.ell(16, 23.5, 5, 4, '#f3ead6');
    noseTri(p, 21.5, '#8a5f50', 3, 1.5);
    mouthW(p, 23.2, '#8a5f50');
    eyes(p, 14, 3);
    cheeks(p, 19, 5);
  },
  chicken(p) {
    const red = '#d2403a';
    for (const [x, y] of [[12.5, 5], [16, 3.8], [19.5, 5]]) p.circ(x, y, 2.3, red);
    p.ell(16, 21, 10.5, 9, '#d98a4a');
    p.pair(m => p.ell(m(7), 22, 2.6, 5.2, '#a85f2c', true));
    p.circ(16, 13, 8, '#e89c5a');
    p.ell(16, 25, 5.5, 4.4, '#f3cf9c', true);
    p.poly([[12.8, 14.5], [19.2, 14.5], [16, 18.6]], '#f6bd3c');
    p.pair(m => p.ell(m(14.6), 20, 1.3, 2, red));
    eyes(p, 11, 3);
    cheeks(p, 15, 5);
  },
  duck(p) {
    p.poly([[2, 18], [4, 13.5], [9, 18]], '#efe8d4');
    p.ell(14, 23, 11.5, 6.5, '#fdfaf0');
    p.ell(11.5, 22, 6, 3.4, '#ebe3cd', true);
    p.line(7, 23, 15, 23, 1, '#d8ceb4', true);
    p.circ(20, 11, 6.6, '#fdfaf0');
    p.ell(19, 17, 4.2, 4, '#fdfaf0');
    p.poly([[25, 10], [31, 11.5], [30, 14], [25, 14]], '#f09a32');
    p.line(26, 12.4, 30, 12.6, 0.8, '#c8741c', true);
    eye(p, 21, 8, { h: 3 });
    p.rect(19, 13, 2, 1, BLUSH);
  },
  horse(p) {
    const mane = '#3f2818';
    p.pair(m => p.poly([[m(9), 9], [m(9.5), 2], [m(13.5), 7]], '#a9683a').poly([[m(10), 7.5], [m(10.3), 4.4], [m(12), 7]], '#e0b090'));
    p.ell(16, 16, 7.6, 11, '#b0703e');
    p.poly([[11.5, 10], [13, 3], [16, 1.5], [19, 3], [20.5, 10], [17.5, 12], [16, 8], [14.5, 12]], mane);
    p.poly([[15, 12], [17, 12], [17.5, 20], [14.5, 20]], '#fbf4e6', true);
    p.ell(16, 24.5, 5.6, 4.4, '#7a4a2a');
    p.pair(m => p.ell(m(14), 24, 0.9, 1.3, '#3a2416'));
    p.path([[14, 27], [16, 27.6], [18, 27]], 1, '#3a2416');
    eyes(p, 14, 3.5);
    cheeks(p, 19, 4);
  },

  /* ── Farm newcomers of the homestead ── */

  chick(p) {
    const y = '#f6cd4a', d = '#e2ac2c', o = '#e8893c';
    p.rect(11, 28, 3, 2.5, o).rect(18, 28, 3, 2.5, o);
    p.ell(16, 22, 10, 7.5, y);
    p.pair(m => p.ell(m(7), 21.5, 2.4, 4.4, d, true));
    p.circ(15, 5.2, 1.7, y).circ(17.6, 4.8, 1.5, y);                                   // fluff on top
    p.circ(16, 13, 8, y);
    p.poly([[13.5, 15], [18.5, 15], [16, 18]], o);
    eyes(p, 11.5, 3);
    cheeks(p, 15.5, 5);
  },
  rooster(p) {
    const red = '#d2403a', gold = '#e0953e', tail = '#2f5650';
    p.pair(m => p.path([[m(10), 24], [m(4.5), 16], [m(3), 8]], 3, tail).path([[m(9), 26], [m(3.5), 21], [m(1.5), 15]], 2.2, '#335a44'));
    for (const [x, y, r] of [[12, 5.2, 2.4], [16, 3.4, 2.8], [20, 5.2, 2.4]]) p.circ(x, y, r, red);
    p.ell(16, 23.5, 10.5, 7.5, '#b8582c');
    p.pair(m => p.ell(m(7), 23, 2.6, 5, '#9a4422', true));
    p.ell(16, 29.5, 8, 3.5, '#335a44', true);
    p.ell(16, 17, 8, 6.5, gold);                                                       // golden hackles
    p.circ(16, 12, 7.2, gold);
    p.ell(16, 12.5, 5.6, 4.2, '#c8402e', true);                                        // red face
    p.poly([[13, 13.8], [19, 13.8], [16, 17.6]], '#f6bd3c');
    p.pair(m => p.ell(m(14.7), 19.2, 1.3, 2, red));
    eyes(p, 10.5, 3);
  },
  dog(p) {
    const coat = '#d98a44', cream = '#f6e8cc';
    p.ell(16, 28.5, 7.5, 4, coat).ell(16, 29.5, 5, 3, cream, true);                   // chest
    p.pair(m => p.poly([[m(5.5), 14], [m(7), 2.5], [m(13.5), 9]], coat).poly([[m(7.4), 11], [m(8), 6], [m(11), 9]], '#f3d0a8'));
    p.ell(16, 17, 11, 9.5, coat);
    p.ell(16, 23, 8.5, 5.5, cream, true);                                              // the shiba's pale cheeks
    p.pair(m => p.ell(m(11.5), 11.5, 1.6, 1, cream));                                   // eyebrow dots
    p.ell(16, 19.6, 2.3, 1.4, '#3a2a20');
    mouthW(p, 21.3, '#3a2a20');
    eyes(p, 13.5, 3.5);
    cheeks(p, 18, 6.5);
  },
  cat(p) {
    const coat = '#e39a52', dark = '#b8662e', cream = '#f6e6cc';
    p.pair(m => p.poly([[m(5), 14], [m(6), 3.5], [m(13), 9]], coat).poly([[m(6.8), 11.5], [m(7.2), 6.5], [m(10.6), 9.5]], '#f4b0b4'));
    p.ell(16, 18, 11, 9, coat);
    for (const x of [13.5, 16, 18.5]) p.line(x, 9.5, x, 12.5, 1, dark, true);            // tabby "M" on the forehead
    p.pair(m => p.line(m(5.5), 16.5, m(8.5), 17, 1, dark, true).line(m(5.5), 19.5, m(8.5), 19, 1, dark, true));
    p.ell(16, 22.5, 5, 3.5, cream);
    p.pair(m => p.line(m(3.5), 21.5, m(9.5), 22, 0.8, cream, true));                   // whiskers
    noseTri(p, 20.4, '#e8808f', 3, 1.5);
    mouthW(p, 22, '#9a6050');
    eyes(p, 14.5, 3.5);
    cheeks(p, 19.5, 7);
  },
  piglet(p) {
    p.pair(m => p.poly([[m(6), 13], [m(6.5), 5.5], [m(12.5), 9.5]], '#e8a29b').poly([[m(7.5), 11], [m(7.8), 7.5], [m(10.5), 9.4]], '#d07e78'));
    p.ell(16, 18.5, 10, 8.5, '#f7c4bb');
    p.ell(16, 21.8, 4.6, 3.4, '#eba29c');
    p.pair(m => p.ell(m(14.3), 21.8, 0.9, 1.4, '#9a4f4c'));
    p.path([[14, 25.8], [16, 26.5], [18, 25.8]], 1, '#b5625e');
    eyes(p, 14.5, 3.5, { h: 3 });
    cheeks(p, 18.5, 6.5);
  },
  duckling(p) {
    const y = '#f8da6a', d = '#e6be44', o = '#f09a32';
    p.rect(11, 28.5, 3, 2, o).rect(16, 28.5, 3, 2, o);
    p.poly([[3, 20], [4.5, 15.5], [9, 20]], d);
    p.ell(14, 23, 10, 6.5, y);
    p.ell(11.5, 22, 5, 3.2, d, true);
    p.circ(18, 5.4, 1.6, y).circ(20.6, 5, 1.4, y);                                     // fluff on top
    p.circ(19.5, 12.5, 7, y);
    p.poly([[25, 11.5], [31, 12.5], [30.5, 15], [25, 15]], o);
    p.line(26, 13.4, 30, 13.6, 0.8, '#c8741c', true);
    eye(p, 21, 9.5, { h: 3 });
    p.rect(19, 14.5, 2, 1, BLUSH);
  },

  /* ── Red List species of the Chuồng Quý (speciesSets.precious) ── */

  pygmy_hippo(p) {
    const skin = '#665c68', dark = '#3e3640';
    p.pair(m => p.circ(m(9.5), 7.5, 2.2, skin).circ(m(9.5), 7.5, 1, '#d98fa0'));
    p.ell(16, 14, 9, 7.5, skin);
    p.ell(12.5, 10, 2.2, 1.2, '#7c7280', true);                                        // glossy shine
    p.ell(16, 21.5, 10.5, 7, '#7a6e7c');
    p.pair(m => p.rect(m(12.5) - (m(12.5) > 16 ? 2 : 0), 18, 2, 1, dark));
    p.line(8, 24.5, 24, 24.5, 1, dark);
    p.pair(m => p.ell(m(7.5), 21.5, 2, 1.5, '#d98fa0'));                              // pink cheeks of the skin
    eyes(p, 11, 3, { h: 3 });
  },
  tasmanian_devil(p) {
    const fur = '#28242b';
    p.ell(16, 30, 10, 4.5, fur);
    p.ell(16, 29.5, 7, 1.4, '#f4eee2', true);                                          // white chest band
    p.pair(m => p.circ(m(7), 8, 4, fur).circ(m(7), 8.5, 2.4, '#e88a9a'));              // pink ears
    p.ell(16, 17, 10.5, 9.5, fur);
    p.ell(16, 22, 6, 4.6, '#3c363f');
    p.ell(16, 19.6, 2.2, 1.3, '#e07a8a');
    p.ell(16, 24, 3.4, 1.8, '#a8323e');                                                // the famous gape
    p.pair(m => p.dot(m(14.5) - (m(14.5) > 16 ? 1 : 0), 23, WHITE));
    eyes(p, 14, 3);
    cheeks(p, 19, 7);
  },
  komodo(p) {
    const g = '#7d7562', dark = '#58513f';
    p.poly([[0, 26], [9, 19], [9, 24.5]], g);
    p.rect(7, 23, 3, 4.5, g).rect(15, 23, 3, 4.5, g);
    p.rect(6.5, 27, 4, 1, dark).rect(14.5, 27, 4, 1, dark);
    p.ell(13, 21, 8, 4.3, g);
    p.ell(13, 24, 6.5, 1.4, '#a89a78', true);
    for (const [x, y] of [[8, 19], [11, 18], [14, 19], [17, 18], [10, 21], [15, 21]]) p.dot(x, y, dark);
    p.ell(21.5, 18, 4, 3.6, g);                                                         // thick neck
    p.ell(25, 15.5, 4.6, 3.6, g);                                                       // big blunt head
    p.ell(28.5, 16.8, 2.4, 2, g);
    p.line(23.5, 18.5, 30, 18.5, 1, dark);
    p.path([[30.5, 19.5], [31.5, 20.5]], 1, '#f0c040').path([[30.5, 19.5], [31.5, 18.8]], 1, '#f0c040'); // forked yellow tongue
    eye(p, 25, 14);
    p.rect(22.5, 16.5, 2, 1, BLUSH);
  },
  golden_tamarin(p) {
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2;
      p.circ(16 + Math.cos(a) * 11, 15.5 + Math.sin(a) * 11, 3, '#f6b43a');
    }
    p.circ(16, 15.5, 11.5, '#f6b43a').circ(16, 15.5, 9.5, '#e8942a');
    p.ell(16, 30, 7, 3.5, '#f6b43a');
    p.ell(16, 17, 6.2, 7.2, '#9a6650');                                                // bare face
    p.ell(16, 21.5, 3.6, 2.6, '#b07a62');
    p.pair(m => p.dot(m(15) - (m(15) > 16 ? 1 : 0), 20, '#4a2a1e'));
    p.path([[14.5, 23], [16, 23.6], [17.5, 23]], 1, '#5a3426');
    eyes(p, 15, 2.5);
    cheeks(p, 19, 4);
  },
  wild_dog(p) {
    const K = '#2e2620', tan = '#c99a5a', W = '#f2e8d4';
    p.pair(m => p.ell(m(7), 7.5, 4.2, 5.5, K).ell(m(7), 8, 2.6, 3.8, '#b8805a'));     // big round ears
    p.ell(16, 17, 9.5, 8.5, tan);
    p.ell(10, 13, 2.6, 2, K, true).ell(22.5, 16, 2.4, 2.8, W, true);                  // painted patches
    p.ell(20, 11, 2, 1.5, K, true).ell(8.5, 19, 2, 2.5, W, true).ell(23, 21, 1.6, 1.6, K, true);
    p.rect(15, 8, 2, 8, K, true);                                                      // dark line down the brow
    p.ell(16, 22.5, 4.4, 3.4, K);
    p.ell(16, 20.4, 2, 1.2, '#111');
    mouthW(p, 22.5, '#8a7a70');
    eyes(p, 14, 3, { c: '#3b2a12' });
    cheeks(p, 18, 6);
  },
  pygmy_elephant(p) {
    const skin = '#958c88';
    p.pair(m => p.ell(m(5.5), 15.5, 6, 10, '#8a827e').ell(m(6), 16, 4, 8, '#e2b0b2')); // oversized ears
    p.ell(16, 14, 9, 9, skin);
    p.path([[15.5, 4.5], [16, 3], [17.5, 3.2]], 1, '#5a5450');                        // hair tuft
    p.path([[16, 18], [16, 24], [14.5, 27], [12.5, 26.5]], 4, skin);                   // short curled trunk
    p.rect(13.5, 21, 5, 1, '#7c7470', true).rect(13.5, 23.5, 5, 1, '#7c7470', true);
    eyes(p, 12, 3, { h: 3 });
    cheeks(p, 16, 6);
  },
  proboscis_monkey(p) {
    const fur = '#c8742e', cream = '#f4e4c4';
    p.ell(16, 30, 10, 4, '#c4bba8');
    p.ell(16, 15, 9.5, 9, fur);
    p.ell(16, 8.5, 8, 4, '#a8501e', true);                                             // reddish cap
    p.pair(m => p.ell(m(8.5), 20, 3.4, 4.6, cream));
    p.ell(16, 25, 6, 3, cream);
    p.ell(16, 17, 6, 6.5, '#e8a07c');
    eyes(p, 13.5, 2.5);
    p.ell(16, 20.5, 2.8, 3.4, '#e07850');                                              // the big drooping nose
    p.ell(16, 23.5, 2.6, 1.6, '#e07850');
    p.dot(15, 23, '#8a3a20').dot(16, 23, '#8a3a20');
    p.path([[14.5, 26], [16, 26.6], [17.5, 26]], 1, '#8a4a30');
    cheeks(p, 18, 5);
  },
  orangutan(p) {
    const hair = '#c8561e', face = '#6e4e42';
    p.pair(m => p.poly([[m(5), 16], [m(2), 28], [m(9), 27]], hair));                  // shaggy hair falling
    p.ell(16, 17, 11, 11, hair);
    p.poly([[10, 8], [12.5, 3], [14.5, 6], [16.5, 2], [18.5, 5.5], [21, 3.5], [22, 8]], hair);
    p.ell(16, 7.5, 5, 1.6, '#a2401a', true);
    p.ell(16, 18, 9, 7.5, face);                                                       // wide face with cheek pads
    p.ell(16, 18, 6.2, 6, '#8e6a5a');
    p.line(11, 14, 21, 14, 1, '#5a3e32');
    p.ell(16, 22.5, 4.4, 3, '#a8836e');
    p.pair(m => p.dot(m(15) - (m(15) > 16 ? 1 : 0), 20, '#4a3228'));
    p.path([[13.5, 23.5], [16, 24.4], [18.5, 23.5]], 1, '#4a3228');
    p.ell(16, 27.5, 3.6, 2.2, hair);
    eyes(p, 15.5, 2.5, { h: 2 });
    cheeks(p, 19, 5);
  },
  aye_aye(p) {
    const fur = '#3e3834';
    p.pair(m => p.ell(m(5.5), 8, 5.2, 6.8, '#2a2624').ell(m(5.5), 8.5, 3.4, 4.8, '#7a5a50')); // huge ears
    p.ell(16, 30, 8, 3.5, fur);
    p.ell(16, 17, 9, 9, fur);
    p.poly([[10.5, 11], [12.5, 6.5], [14.5, 9], [16, 6], [17.5, 9], [19.5, 6.5], [21.5, 11]], fur);
    p.ell(16, 19, 6.5, 6.5, '#8a7c6e');
    p.pair(m => p.circ(m(12.5), 16.5, 2.8, '#f0b030'));                                // big orange eyes
    p.pair(m => p.circ(m(12.5), 16.8, 1.4, INK));
    p.pair(m => p.dot(Math.round(m(12)) - (m(12) > 16 ? 1 : 0), 15, WHITE));
    p.ell(16, 21.5, 1.6, 1.1, '#e8a0a0');
    p.rect(15, 23.5, 2, 1.5, WHITE);
    p.path([[25, 29], [27, 24], [28.5, 20], [29, 17.5]], 1, '#6a5a50');               // the long thin finger
    cheeks(p, 20, 5);
  },
  gharial(p) {
    const g = '#7f8a66', dark = '#5a6448';
    p.poly([[0, 24], [9, 18.5], [9, 24]], g);
    p.rect(6, 22, 3, 4, g).rect(12, 22, 3, 4, g);
    p.ell(11, 21, 6.5, 3.8, g);
    p.ell(11, 23.5, 5.5, 1.3, '#d8d4a8', true);
    for (const x of [6, 9, 12, 15]) p.dot(x, 17, dark);
    p.ell(18.5, 19.5, 3.6, 3, g);
    p.rect(18, 19, 12, 2, g);                                                          // very long thin snout
    p.circ(29.5, 18.6, 1.6, '#6a7452');                                                // the ghara knob
    for (const x of [21, 23, 25, 27]) p.dot(x, 21, WHITE);
    p.circ(17.5, 16.8, 1.8, g);
    eye(p, 17, 16);
    p.rect(15.5, 19, 2, 1, BLUSH);
  },
  okapi(p) {
    const brown = '#4a2a22', W = '#f6efe2';
    p.path([[5, 14], [4, 19]], 1, brown);
    p.rect(6.5, 19, 2.5, 10, brown).rect(10, 19, 2.5, 10, brown).rect(17, 19, 2.5, 10, brown).rect(20.5, 19, 2.5, 10, brown);
    p.ell(14, 16.5, 9, 4.5, brown);
    for (const y of [15.5, 17.5, 19.5, 21.5, 23.5, 25.5]) p.line(4, y, 12.8, y, 1, W, true);       // zebra stripes on the rump
    for (const y of [22.5, 24.5]) p.line(16.5, y, 23.5, y, 1, W, true);
    p.rect(6.5, 28, 6, 1, '#1e120e').rect(17, 28, 6, 1, '#1e120e');
    p.poly([[17.5, 14.5], [21, 6.5], [25, 7], [22.5, 16]], brown);
    p.ell(22.5, 4, 1.4, 2.6, brown);
    p.ell(25, 8, 3.4, 2.8, brown);
    p.ell(28, 10, 3, 2, '#e2cdb0');                                                    // pale cheeks and muzzle
    p.dot(30, 10, '#1e120e');
    eye(p, 25, 7);
    p.rect(24, 10, 2, 1, BLUSH);
  },
  whooping_crane(p) {
    const W = '#fbfbf6', K = '#2e2e2e';
    p.path([[12, 23], [12, 31]], 1, K).path([[15, 23], [16, 31]], 1, K);
    p.ell(11, 19, 8, 5, W);
    p.ell(10, 18.5, 5.5, 3.2, '#ecece6');
    p.poly([[2, 19], [6, 17.5], [6.5, 21.5]], K);                                      // black wing tips
    p.path([[17, 17], [20.5, 11], [21, 6]], 2.6, W);
    p.circ(22, 5.5, 3, W);
    p.ell(22, 3.3, 2.4, 1.3, '#d8343a', true);                                         // red crown
    p.poly([[20.5, 6.5], [23.5, 6.5], [21.5, 9.5]], K);                                // black moustache
    p.poly([[24, 4.5], [30.5, 6.5], [24, 7]], '#c8a050');
    eye(p, 22, 4.5, { c: '#8a6a10' });
    p.rect(19.5, 6, 1, 1, BLUSH);
  },
  javan_rhino(p) {
    const skin = '#8e9298', fold = '#6e7278';
    p.pair(m => p.ell(m(8.5), 6.5, 2, 3, '#7e8288').ell(m(8.5), 6.8, 0.9, 1.8, '#d0aca8'));
    p.ell(16, 15, 9, 8.5, skin);
    p.path([[8, 11.5], [11, 9.5], [16, 9], [21, 9.5], [24, 11.5]], 1, fold, true);     // armour-like folds
    p.pair(m => p.line(m(7.5), 16, m(9.5), 19, 1, fold, true));
    p.ell(16, 22, 8, 6, '#9a9ea4');
    p.poly([[14, 18], [18, 18], [16.3, 12.5], [15.7, 12.5]], '#c4b8a0');               // one short horn
    p.pair(m => p.ell(m(11.5), 24, 1, 0.8, '#5c6066'));
    p.poly([[14.5, 26], [17.5, 26], [16, 28.5]], '#9a9ea4');                           // pointed upper lip
    p.path([[12, 26.5], [14.5, 27]], 1, fold).path([[17.5, 27], [20, 26.5]], 1, fold);
    eyes(p, 15, 5, { h: 2 });
    cheeks(p, 18, 6);
  },
  amur_leopard(p) {
    const fur = '#f0d090', ros = '#4a3424', inner = '#d8a858';
    p.pair(m => p.poly([[m(3.5), 16], [m(1.5), 22], [m(7), 23]], fur));                // thick winter ruff
    p.pair(m => p.circ(m(8), 9, 3.6, fur).circ(m(8), 9, 1.8, '#5a3a22'));
    p.ell(16, 17.5, 11, 9.5, fur);
    for (const [x, y] of [[9.5, 10.5], [22.5, 10.5], [16, 9], [6.5, 14.5], [25.5, 14.5], [6.5, 19.5], [25.5, 19.5]]) {
      p.circ(x, y, 1.6, ros, true).circ(x, y, 0.8, inner, true);                       // big open rosettes
    }
    p.pair(m => p.ell(m(10.5), 21.5, 4.4, 3.2, '#fff8e8'));
    p.ell(16, 22.5, 3.8, 3, '#fff8e8');
    noseTri(p, 19.5, '#d07870', 4, 2);
    mouthW(p, 22, '#6b4423');
    eyes(p, 14, 3);
  },
  kakapo(p) {
    const green = '#7aa83a', dark = '#4e7a26', disc = '#c8c878';
    p.pair(m => p.rect(m(12) - (m(12) > 16 ? 2 : 0), 29, 2, 2, '#a08a88'));
    p.ell(16, 19, 11, 11.5, green);
    for (const y of [20, 23, 26]) p.pair(m => p.line(m(5.5), y, m(9.5), y + 1.5, 1, dark, true));
    p.pair(m => p.ell(m(12), 14, 4.6, 4.6, disc));                                     // owl-like face disc
    p.ell(16, 17.5, 6, 4.5, disc);
    p.pair(m => p.line(m(7.5), 17, m(5), 18, 1, '#e8e0b0'));                           // whisker feathers
    eyes(p, 13, 3, { h: 2 });
    p.poly([[14.5, 16], [17.5, 16], [16, 20]], '#efe4c8');
    cheeks(p, 16, 6);
  },
  philippine_eagle(p) {
    const brown = '#9a6630', cream = '#f4ead6', dark = '#5a3a1e';
    for (let k = 0; k <= 10; k++) {                                                    // shaggy lion-like crest
      const a = Math.PI * (0.88 + k / 10 * 1.24);
      p.line(16, 15, 16 + Math.cos(a) * 14.5, 15 + Math.sin(a) * 13.5, 2.6, brown);
    }
    for (let k = 1; k <= 9; k += 2) {
      const a = Math.PI * (0.88 + k / 10 * 1.24);
      p.line(16 + Math.cos(a) * 9, 15 + Math.sin(a) * 9, 16 + Math.cos(a) * 13, 15 + Math.sin(a) * 12.5, 1, '#d8b888');
    }
    p.ell(16, 30, 9, 4, cream);
    p.ell(16, 17, 8.5, 8.5, cream);
    p.pair(m => p.line(m(8.5), 12.5, m(13.5), 13.5, 1.3, dark));
    p.pair(m => p.circ(m(11.5), 15.5, 2, '#9ab8d0'));                                 // blue-grey eyes
    p.pair(m => p.rect(m(11.5) - (m(11.5) > 16 ? 1 : 0), 15, 1, 2, INK));
    p.pair(m => p.dot(Math.round(m(11)) - (m(11) > 16 ? 1 : 0), 14.5, WHITE));
    p.poly([[13, 17], [19, 17], [20, 21], [17.5, 26], [16, 27.5], [14.5, 26], [12, 21]], '#5a6068'); // huge arched beak
    p.ell(16, 18.5, 2.4, 1.2, '#8a9098', true);
    p.poly([[15, 25], [17, 25], [16, 28]], '#2e3238');
    cheeks(p, 19, 6);
  },

  /* ── Wild rare species of Săn Ảnh Thú Hiếm (game-data wildlife) ── */

  cheo_cheo(p) {
    const brown = '#8a5a34', dark = '#4a3020', silver = '#bab6ae';
    p.rect(8, 21, 1, 8, dark).rect(10.5, 21, 1, 8, dark).rect(18.5, 21, 1, 8, dark).rect(20.5, 21, 1, 8, dark); // tiny thin legs
    p.poly([[5, 20], [6.5, 14], [11, 11.5], [16, 12.5], [21, 15], [22, 20], [18, 22.5], [8, 22.5]], brown); // arched back, high rump
    p.poly([[5, 20], [6.5, 14], [11, 11.5], [15, 12.2], [12, 17], [7, 21]], silver, true); // silver hind quarters
    p.ell(24, 15.5, 3.6, 3.2, brown);
    p.poly([[26, 14.5], [30.5, 17], [26.5, 18.5]], brown);
    p.dot(30, 17, '#1e120e');
    p.ell(22.5, 11.8, 1.1, 1.8, brown);
    p.line(21.5, 18, 23.5, 21, 1, '#f4ece0', true);
    eye(p, 23.5, 14, { w: 2, h: 3 });
    p.rect(22, 17, 2, 1, BLUSH);
  },
  cao_vit_gibbon(p) {
    const fur = '#e0b868', cap = '#2e2620';
    p.pair(m => p.path([[m(8), 20], [m(4.5), 25], [m(4), 31]], 3, fur));              // long arms hanging
    p.ell(16, 29, 8, 4.5, fur);
    p.ell(16, 16, 9.5, 9.5, fur);
    p.ell(16, 9, 7, 4, cap, true);                                                     // black crown patch
    p.ell(16, 18, 6.4, 7, '#f6e4b8');
    p.ell(16, 18, 5.2, 6, '#6a5a50');
    eyes(p, 15.5, 2, { h: 2 });
    p.ell(16, 22, 1.6, 1.9, '#2a1a14');                                                // singing "oh"
    p.pair(m => p.dot(m(15) - (m(15) > 16 ? 1 : 0), 19, '#3a2a22'));
    cheeks(p, 19, 4);
  },
  snub_nosed_monkey(p) {
    const K = '#2a2a2e', W = '#f6f0e2';
    p.ell(16, 30, 9, 4, W);
    p.ell(16, 15.5, 10.5, 9.5, K);
    p.pair(m => p.ell(m(8), 19, 3.5, 5, W));
    p.ell(16, 24.5, 5, 3, W);
    p.ell(16, 16, 6, 5, '#8ab4d0');                                                    // pale blue face
    eyes(p, 14, 2.5);
    p.rect(15, 18.5, 2, 1, '#6a8aa0');
    p.dot(15, 19, '#3a4a5a').dot(16, 19, '#3a4a5a');                                   // turned-up nose
    p.ell(16, 22, 2.8, 1.4, '#e89aa0');                                                // pink lips
    cheeks(p, 18, 5);
  },
  swinhoe_turtle(p) {
    const shell = '#6e7a5a', spot = '#c8c078', skin = '#8a9068';
    p.ell(8, 23, 3.2, 1.4, skin).ell(21, 23, 3.2, 1.4, skin);
    p.ell(14.5, 19, 11.5, 4.6, shell);                                                 // big flat soft shell
    p.ell(14.5, 22, 11.5, 1.4, '#7e8a64', true);
    for (const [x, y] of [[8, 18], [12, 16], [16, 17], [20, 16], [11, 20], [18, 20], [23, 18]]) p.dot(x, y, spot);
    p.path([[24, 19], [27, 16]], 3, skin);
    p.ell(27.5, 14.5, 3.2, 2.6, skin);
    p.rect(29.5, 13.5, 2.5, 1.5, skin);                                                // snorkel snout
    p.dot(26, 16, spot).dot(28, 16.5, spot);
    eye(p, 27, 13);
    p.rect(25, 15, 2, 1, BLUSH);
  },
  sarus_crane(p) {
    const grey = '#9aa2aa', red = '#d8504a';
    p.poly([[9, 17], [2, 7], [6, 6], [15, 15]], '#848c94');                            // one wing up in the dance
    p.path([[12, 23], [12, 31]], 1, '#e0a0a0').path([[15, 23], [16, 31]], 1, '#e0a0a0');
    p.ell(11, 19, 8, 5, grey);
    p.ell(10, 18.5, 5.5, 3.2, '#8a929a');
    p.poly([[2, 19], [6, 17.5], [6.5, 22]], '#7a828a');
    p.path([[17, 17], [20.5, 11], [21, 6]], 2.6, grey);
    p.path([[20.5, 11], [21, 6]], 2.6, red);                                           // red bare head and neck
    p.circ(22, 5.5, 3, red);
    p.ell(22, 3.3, 2, 1.1, '#c4c8cc', true);
    p.poly([[24, 4.5], [30.5, 6.5], [24, 7]], '#5a5a5a');
    eye(p, 22, 4.5, { c: '#c86a10' });
  },
  owston_civet(p) {
    const buff = '#e8d4ac', band = '#3a2c22';
    p.path([[1.5, 13], [2.5, 18], [7, 20]], 2.4, buff);
    for (const [x, y] of [[1.8, 14.5], [2.8, 18.5]]) p.circ(x, y, 1.2, band, true);   // ringed tail
    p.rect(8, 21, 2.4, 6, band).rect(18, 21, 2.4, 6, band);
    p.ell(13.5, 19, 8, 4.2, buff);
    for (const x of [8.5, 12, 15.5, 19]) p.line(x, 14, x, 22, 1.8, band, true);       // dark bands across the back
    p.ell(24, 17, 4, 3.5, buff);
    p.poly([[26, 15], [31.5, 18], [26, 20]], buff);
    p.dot(31, 18, band);
    p.line(21, 15.5, 27, 16, 1, band, true);
    p.circ(22.5, 13.5, 1.6, buff).circ(22.5, 13.5, 0.7, '#d8a090');
    eye(p, 24, 16);
    p.rect(23, 18.5, 2, 1, BLUSH);
  },
  malayan_tapir(p) {
    const K = '#34343c', W = '#f4f2ec';
    p.rect(6, 21, 3, 7, K).rect(10, 21, 3, 7, K).rect(17, 21, 3, 7, K).rect(20.5, 21, 3, 7, K);
    p.ell(14, 17.5, 10, 5.5, K);
    p.poly([[7, 11], [16, 11], [17, 24], [9, 24], [7, 21]], W, true);                  // white saddle
    p.ell(25, 15, 4.5, 4, '#44444e');
    p.path([[28.5, 16], [30.5, 18], [30, 20.5]], 2, '#44444e');                        // short trunk
    p.circ(23, 10, 2, W).circ(23, 10.3, 1.2, '#44444e');                               // white-rimmed ear
    eye(p, 25, 13.5);
    p.rect(26, 16.5, 2, 1, BLUSH);
  },
  shoebill(p) {
    const grey = '#8a96a0', dark = '#6a7680', bill = '#d8c8a0';
    p.path([[10, 24], [10, 31]], 1.4, '#4a4a50').path([[13, 24], [13.5, 31]], 1.4, '#4a4a50');
    p.ell(10, 19, 7, 6.5, grey);
    p.ell(9, 19.5, 5, 4.5, dark);
    p.line(5, 18, 11, 20, 1, grey, true).line(5, 21, 11, 23, 1, grey, true);
    p.ell(14, 13, 4, 4, grey);
    p.circ(15, 9, 5.5, grey);
    p.poly([[11, 6], [8.5, 4], [12, 4.5]], grey);                                      // little tuft
    p.poly([[18.5, 7.5], [29, 9.5], [31, 12.5], [28.5, 15], [18.5, 14]], bill);        // the shoe-shaped bill
    p.poly([[28.5, 9.5], [31, 11], [31, 13.5], [29.5, 13]], '#a89868');
    p.line(20, 12, 30, 12.6, 0.8, '#a89868');
    p.circ(14.5, 8.5, 1.8, '#f0eab0');                                                 // pale staring eye
    p.rect(14, 8, 1, 2, INK);
    p.rect(12.5, 11, 2, 1, BLUSH);
  },
  hirola(p) {
    const fur = '#c4a47a', horn = '#5a4a3a';
    p.pair(m => p.path([[m(13), 9], [m(9.5), 5.5], [m(10.5), 1]], 1.7, horn));         // lyre-shaped horns
    p.pair(m => p.dot(Math.round(m(10)) - (m(10) > 16 ? 1 : 0), 5, '#8a7a6a').dot(Math.round(m(10)) - (m(10) > 16 ? 1 : 0), 3, '#8a7a6a'));
    p.pair(m => p.ell(m(6.5), 11.5, 4, 1.8, fur).ell(m(6.5), 11.5, 2.5, 0.8, '#f4e0c4'));
    p.ell(16, 17, 7.5, 11, fur);
    p.pair(m => p.circ(m(12), 15, 3, '#fbf6ea').circ(m(12), 15, 1.9, fur));            // white "spectacles"
    p.path([[12.5, 11.5], [16, 13.5], [19.5, 11.5]], 1, '#fbf6ea');
    p.ell(16, 25, 4.4, 3, '#a8845a');
    p.pair(m => p.dot(Math.round(m(14.5)) - (m(14.5) > 16 ? 1 : 0), 25, INK));
    eyes(p, 14, 3);
    cheeks(p, 20, 4);
  },
  sifaka(p) {
    const W = '#f8f6f0';
    p.pair(m => p.path([[m(8), 24], [m(4), 16], [m(4.5), 9]], 3, W));                 // arms up in the dance
    p.ell(16, 30, 8, 4, W);
    p.ell(16, 16, 9.5, 9.5, W);
    p.ell(16, 8.5, 6.5, 3.5, '#7a4a2a', true);                                         // chocolate crown
    p.ell(16, 19, 5, 6, '#2e2a2c');                                                    // black face
    p.pair(m => p.circ(m(13.5), 17, 1.9, '#f0c030'));                                  // yellow eyes
    p.pair(m => p.rect(m(13.5) - (m(13.5) > 16 ? 1 : 0), 16, 1, 2, INK));
    p.pair(m => p.dot(Math.round(m(13)) - (m(13) > 16 ? 1 : 0), 16, WHITE));
    p.ell(16, 22, 1.4, 1, '#5a5052');
    cheeks(p, 20, 6);
  },
  black_footed_ferret(p) {
    const buff = '#e8cc98', K = '#2e2824', W = '#fbf6ea';
    p.ell(16, 29, 6, 4, buff);
    p.pair(m => p.ell(m(12), 30.5, 2.4, 1.5, K));                                      // black feet
    p.pair(m => p.circ(m(8.5), 9, 3, buff).circ(m(8.5), 9.3, 1.6, '#e8a8a0'));
    p.ell(16, 16, 9.5, 8.5, buff);
    p.ell(16, 11, 5, 2.4, W, true);
    p.ell(16, 15.5, 9.5, 2.6, K, true);                                                // black mask
    p.ell(16, 21, 5, 3.5, W);
    p.ell(16, 19.6, 1.8, 1.1, '#6a4a40');
    mouthW(p, 21);
    eyes(p, 14.5, 3, { h: 2, c: '#120c0a' });
    cheeks(p, 18.5, 6);
  },
  pygmy_loris(p) {
    const fur = '#c0784a';
    p.pair(m => p.path([[m(8), 21], [m(5), 13], [m(8.5), 6.5]], 2.6, fur));            // hands over the head
    p.pair(m => p.circ(m(9.5), 6, 1.8, '#d89a70'));
    p.ell(16, 29, 7, 4, fur);
    p.pair(m => p.circ(m(8.5), 10.5, 2, fur));
    p.ell(16, 17, 9.5, 8.5, fur);
    p.pair(m => p.circ(m(12), 16, 3.8, '#6a3a22'));                                    // dark eye rings
    p.rect(15, 9, 2, 12, '#fbf0e0', true);                                             // white stripe down the nose
    p.pair(m => p.circ(m(12), 16, 2.6, '#2a1a10'));
    p.pair(m => p.rect(Math.round(m(11)) - (m(11) > 16 ? 2 : 0), 14.5, 2, 1, WHITE));
    p.ell(16, 22, 3, 2, '#fbf0e0');
    p.ell(16, 21, 1.2, 0.8, '#5a3020');
    cheeks(p, 21, 6);
  },

  /* ── Linh Thú: creatures of legend out of eggs (game-data spirits) ── */

  bach_ho(p) {
    const fur = '#f2f3f7', K = '#2a2a33';
    p.pair(m => p.circ(m(8), 9, 3.6, '#dfe8f5').circ(m(8), 9, 1.8, '#f2a0a8'));
    p.ell(16, 17.5, 11, 9.5, fur);
    p.rect(13, 7, 6, 1, K, true).rect(14, 9, 4, 1, K, true).rect(13, 11, 6, 1, K, true).rect(15, 7, 2, 5, K, true); // 王 on the brow
    p.pair(m => p.line(m(5), 15, m(9), 16, 1.3, K, true).line(m(5), 19, m(8.5), 19, 1.3, K, true));
    p.pair(m => p.ell(m(10.5), 21.5, 4.4, 3.2, WHITE));
    p.ell(16, 22.5, 3.8, 3, WHITE);
    noseTri(p, 19.5, '#e0909a', 4, 2);
    mouthW(p, 22, K);
    eyes(p, 14, 3, { c: '#2a6a9a' });                                                  // ice-blue eyes
  },
  bach_trach(p) {
    const W = '#f6f4ec', mane = '#e4e0d2', gold = '#e8c860';
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      p.circ(16 + Math.cos(a) * 10.5, 16.5 + Math.sin(a) * 10.5, 3, mane);
    }
    p.circ(16, 16.5, 11, mane);
    p.pair(m => p.path([[m(12.5), 9], [m(9.5), 4.5], [m(10.5), 1.5]], 2, '#c9a86a'));   // curved horns
    p.pair(m => p.ell(m(6), 13, 3, 1.6, W).ell(m(6), 13, 1.8, 0.7, gold));
    p.ell(16, 17.5, 8.5, 8.5, W);
    p.poly([[16, 8.5], [18, 11], [16, 13.5], [14, 11]], gold);                          // the all-knowing third eye
    p.rect(15, 10, 2, 2, INK);
    p.dot(15, 10, WHITE);
    eyes(p, 15.5, 3, { h: 2 });
    p.ell(16, 22, 4.5, 3, '#fffdf6');
    p.ell(16, 20.5, 1.8, 1.1, '#c9a0a0');
    mouthW(p, 22, '#8a7a6a');
    p.poly([[14, 25], [18, 25], [16, 30.5]], W);                                       // goat beard
    cheeks(p, 19.5, 6);
  },
  ga_chin_cua(p) {
    const red = '#e02020', gold = '#f3b23a', green = '#1f6b4a', leg = '#e8b040';
    p.path([[10, 18], [5, 10], [2, 9]], 2.6, green).path([[10, 19], [4, 15], [1, 16]], 2.6, '#2a8a5e').path([[10, 20], [5, 21], [2, 24]], 2.4, green); // sickle tail
    p.path([[13.5, 25], [13.5, 30]], 1, leg).path([[17.5, 25], [18, 30]], 1, leg);
    p.rect(11, 30, 4, 1, leg).rect(16, 30, 4, 1, leg);
    for (const [x, y] of [[12, 26], [15, 27], [12, 28], [15, 29], [16, 26], [19, 27], [16, 28], [19, 29], [12, 30]]) p.dot(x, y, '#fff1c0'); // nine spurs
    p.ell(15, 20, 7.5, 6, '#d8452a');
    p.ell(14, 20, 5, 3.6, '#a8301e');
    p.line(10, 22.5, 18, 22.5, 1, gold, true);
    p.ell(20, 14, 4.5, 5.5, gold);                                                     // golden hackles
    for (const x of [19.5, 21.5, 23.5]) p.circ(x, 5, 1.6, red);
    p.circ(22, 9.5, 4, '#f0a030');
    p.poly([[25.5, 9], [29.5, 10.5], [25.5, 12]], '#f3d070');
    p.ell(24.5, 13.5, 1.2, 1.8, red);
    eye(p, 22, 8.5);
    p.rect(20, 11, 2, 1, BLUSH);
  },
  cuu_long_vang(p) {
    const gold = '#f4c13a', face = '#fff0b0', horn = '#c8962a';
    p.pair(m => p.poly([[m(9), 14], [m(1), 5], [m(2), 10], [m(0.5), 12.5], [m(3), 16], [m(8), 19]], '#fff4d0')); // little wings
    p.pair(m => p.line(m(3), 9, m(8), 14, 1, '#e8c870', true).line(m(2.5), 13, m(8), 17, 1, '#e8c870', true));
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * Math.PI * 2;
      p.circ(16 + Math.cos(a) * 8.5, 16 + Math.sin(a) * 8.5, 3, gold);                // golden fleece
    }
    p.circ(16, 16, 9, gold);
    p.pair(m => p.circ(m(8), 14.5, 3.8, horn).circ(m(8), 14.5, 2.2, '#e8b450').circ(m(8), 14.5, 0.9, horn)); // curled horns
    p.ell(16, 9.5, 4.5, 2.6, '#fbd35a');
    p.ell(16, 19, 5, 7, face);
    eyes(p, 16, 2.5, { h: 2 });
    p.ell(16, 23.5, 2.2, 1.3, '#c88a6a');
    p.path([[14.5, 25], [16, 25.6], [17.5, 25]], 1, '#a8704a');
    cheeks(p, 20, 3.5, 1.5);
  },
  bach_hac(p) {
    const W = '#f6f6f6', K = '#2a2a2e';
    p.ell(9, 29, 6, 2.4, '#e2ecf6').ell(17.5, 28.5, 6, 2.8, '#e2ecf6').ell(25, 29.5, 4.5, 2, '#e2ecf6'); // a lucky cloud
    p.path([[13, 23], [13, 28]], 1, K).path([[16, 23], [17, 28]], 1, K);
    p.poly([[10, 17], [3, 4], [8, 5], [16, 15]], '#dedede');                            // wing up in the dance
    p.poly([[3, 4], [8, 5], [6.5, 8.5], [3.5, 7.5]], K);
    p.ell(12, 19, 7.5, 4.8, W);
    p.poly([[5, 18], [1, 22.5], [8, 22]], K);                                          // black bustle
    p.path([[17, 17], [20.5, 11], [21, 6]], 2.6, K);                                   // black neck
    p.circ(22, 5.5, 3, W);
    p.ell(22.5, 3, 2, 1.2, '#e02020', true);                                           // red crown
    p.ell(23.5, 6, 1.4, 1.8, K, true);
    p.poly([[24, 4.5], [30.5, 6.5], [24, 7]], '#c8c0a0');
    eye(p, 21, 4.5);
  },
  bach_loc(p) {
    const W = '#f4f4f0', gold = '#f3c64a';
    p.pair(m => p.path([[m(13), 8], [m(10), 4.5], [m(9), 1.5]], 1.8, gold).path([[m(10.5), 5], [m(6.5), 3.5]], 1.4, gold).path([[m(12), 6.5], [m(13.5), 2.5]], 1.3, gold)); // golden antlers
    p.pair(m => p.ell(m(6.5), 12, 4.4, 2.2, '#e2e0d8').ell(m(6.5), 12, 2.8, 1, '#f2c8c0'));
    p.ell(16, 17, 8, 10.5, W);
    p.dot(14, 10, '#ecd890').dot(17, 9, '#ecd890').dot(15, 8, '#ecd890');
    p.ell(16, 24, 5, 3.6, WHITE);
    p.ell(16, 22.3, 2.2, 1.3, '#6a5a5a');
    p.path([[14.5, 25.5], [16, 26.2], [17.5, 25.5]], 1, '#9a7a6a');
    p.rect(20.5, 27, 1, 3, '#d8c8a0');                                                 // a lingzhi held in the mouth
    p.ell(21.5, 26.5, 3.4, 1.9, '#a8401e');
    p.ell(21.5, 26, 2.2, 0.9, '#c8602e', true);
    eyes(p, 14, 3);
    cheeks(p, 19, 5);
  },
  thanh_long(p) {
    dragonFace(p, { skin: '#2fae5a', light: '#d8f0b0', dark: '#1f7a3e', horn: '#f5f0d8', mane: '#9be36a', whisker: '#d8f0b0' });
  },
  voi_chin_nga(p) {
    const skin = '#ece6d6', ivory = '#fffaf0';
    p.pair(m => p.ell(m(6.5), 14, 6, 8.5, '#9a9db0').ell(m(6.5), 14, 4, 6.5, '#c89aa6'));
    p.ell(16, 13.5, 8.5, 8.5, skin);
    p.ell(16, 7, 4.5, 2, '#f3c64a', true);                                             // golden headdress
    p.circ(16, 7.5, 1.2, '#b8322a');
    for (const [x1, y1, x2, y2] of [[13, 17, 5.5, 13], [13, 18.5, 4, 17.5], [13, 20, 4, 22], [13.5, 21.5, 6, 26.5]]) { // nine tusks
      p.pair(m => p.line(m(x1), y1, m(x2), y2, 1.5, ivory));
    }
    p.path([[16, 17], [16, 25], [17.5, 28]], 4.2, skin);
    p.rect(14, 21, 5, 1, '#cfc8b6', true).rect(14, 24, 5, 1, '#cfc8b6', true);
    p.line(13.5, 25.5, 11.5, 28.5, 1.5, ivory);
    eyes(p, 11, 3);
    cheeks(p, 15, 6);
  },
  thunderbird(p) {
    const green = '#2c5a3e', mid = '#3e7a52', yellow = '#ffd83a', red = '#d8452a';
    p.pair(m => p.poly([[m(12), 12], [m(0.5), 7], [m(1), 12], [m(2.5), 12.5], [m(2), 16], [m(4), 16], [m(4.5), 19.5], [m(7), 19], [m(13), 20]], green)); // spread wings
    p.pair(m => p.path([[m(12), 14], [m(2), 10]], 1.2, yellow, true).path([[m(12), 17], [m(4), 15.5]], 1, red, true));
    p.poly([[12, 25], [20, 25], [22, 31], [16, 29], [10, 31]], green);
    p.ell(16, 19, 5.5, 8, mid);
    p.path([[16.5, 13], [14.5, 18], [17.5, 19], [15.5, 24.5]], 1.2, yellow, true);     // lightning on the chest
    p.pair(m => p.poly([[m(12.5), 6.5], [m(10), 1], [m(15), 4.5]], green));
    p.circ(16, 9, 5, mid);
    p.ell(16, 9.5, 4.5, 3, '#e9edf5');
    eyes(p, 8.5, 2, { h: 2 });
    p.poly([[14.5, 11], [17.5, 11], [17, 14], [16, 15], [15, 14]], yellow);
    cheeks(p, 11.5, 4, 1);
  },
  thanh_su(p) {
    const mane = '#165c34';
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      p.circ(16 + Math.cos(a) * 12, 16.5 + Math.sin(a) * 12, 2.8, mane);
    }
    p.circ(16, 16.5, 12.5, mane).circ(16, 16.5, 10.8, '#1f7a46');
    for (let k = 0; k < 12; k++) {
      const a = (k + 0.5) / 12 * Math.PI * 2;
      p.circ(16 + Math.cos(a) * 11.5, 16.5 + Math.sin(a) * 11.5, 1, '#3fae6a');      // curls in the mane
    }
    p.pair(m => p.circ(m(9.5), 9.5, 3, '#8ed6a0').circ(m(9.5), 9.5, 1.5, '#3fae6a'));
    p.ell(16, 17.5, 8.5, 8, '#8ed6a0');
    p.ell(16, 22, 4.8, 3, '#e8f0c0');
    eyes(p, 14, 3);
    noseTri(p, 19, '#1f3a2a');
    mouthW(p, 21.5, '#1f3a2a');
    p.ell(16, 24, 1.6, 1.2, '#e02020');                                                // tongue out
    cheeks(p, 19, 6);
  },
  thanh_dieu(p) {
    const teal = '#1fa38a', blue = '#2f7fd6';
    p.path([[9, 20], [4, 24], [2, 29]], 1.6, teal).path([[9, 21], [6, 27], [6, 30]], 1.6, blue); // long tail streamers
    p.circ(2, 29, 1.5, blue).circ(6, 30, 1.3, teal);
    p.rect(13, 24, 1, 2, '#3a3a3a').rect(16, 24, 1, 2, '#3a3a3a');
    p.ell(14, 18, 7, 6.5, teal);
    p.ell(16, 21, 4.5, 3.5, '#9be3c8', true);
    p.ell(12, 17.5, 4.5, 3.2, blue);
    p.line(9, 18.5, 15, 18.5, 1, '#9be3c8', true);
    p.path([[17, 6], [14.5, 2.5], [12, 2]], 1.4, blue).path([[18, 6], [17, 2], [15.5, 0.8]], 1.2, teal); // crest
    p.circ(19, 10.5, 5, teal);
    p.poly([[23.5, 10], [26.5, 11], [23.5, 12.5]], '#3a3a3a');
    p.rect(25, 11.5, 5.5, 3.5, '#fbf6ea');                                             // the letter it carries
    p.path([[25, 11.5], [27.5, 13.5], [30, 11.5]], 0.8, '#c8b89a');
    p.dot(27, 13, '#d8343a');
    eye(p, 20, 9);
    p.rect(18.5, 12, 2, 1, BLUSH);
  },
  quetzalcoatl(p) {
    const teal = '#1fa88a', dark = '#127a68', red = '#e8302a';
    const ruff = [red, '#f3e070', '#2fc0c0', '#2fae6a'];
    for (let k = 0; k < 16; k++) {                                                     // feathered ruff
      const a = k / 16 * Math.PI * 2;
      p.line(16, 14.5, 16 + Math.cos(a) * 13.5, 14.5 + Math.sin(a) * 12.5, 2.6, ruff[k % 4]);
    }
    p.ell(16, 28, 12.5, 3.6, teal);                                                    // coils
    p.line(5, 28.5, 27, 28.5, 1, '#f3e070', true);
    for (const x of [7, 11, 21, 25]) p.dot(x, 27, dark);
    p.ell(16, 15, 7, 7, teal);
    p.ell(16, 19.5, 5, 3.5, teal);
    p.ell(16, 10.5, 4, 1.8, dark, true);
    p.pair(m => p.dot(m(15) - (m(15) > 16 ? 1 : 0), 19, dark));
    p.path([[16, 22], [16, 24.5]], 1, red);                                            // forked tongue
    p.dot(14, 25, red).dot(17, 25, red);
    eyes(p, 14, 2.5, { h: 2 });
    cheeks(p, 17, 5);
  },
  chim_lac(p) {
    const brown = '#8a5a2a', light = '#b8864a', teal = '#4fa38a';
    for (let k = 0; k < 8; k++) {                                                      // the bronze drum's sun
      const a = k / 8 * Math.PI * 2 + 0.4;
      p.line(25, 24, 25 + Math.cos(a) * 6.5, 24 + Math.sin(a) * 6.5, 1.4, '#d8a030');
    }
    p.circ(25, 24, 3.6, '#f0c860').circ(25, 24, 1.6, '#d8a030');
    p.path([[8, 20], [3, 23], [1, 27]], 1.6, brown).path([[9, 21], [5, 26], [4, 30]], 1.6, teal); // tail feathers
    p.poly([[10, 17], [4, 7], [8, 6], [16, 16]], light);                               // wing up
    p.line(6, 8, 13, 16, 1, teal, true);
    p.ell(12, 19, 6, 3.6, brown);
    p.path([[16, 18], [20, 13], [21, 9]], 2, brown);                                   // long neck
    p.path([[20, 6.5], [15, 3], [10, 2.5]], 1.4, teal).path([[21, 6], [17, 2], [13, 0.8]], 1, '#f3c64a'); // long crest
    p.circ(21.5, 8, 2.6, brown);
    p.poly([[23.5, 7], [31.5, 9.5], [23.5, 9.5]], '#5a3a10');                          // very long beak
    eye(p, 21, 7);
  },
  huyen_vu(p) {
    const shell = '#3f6d6a', dark = '#2f3a44', skin = '#4a5a52', snake = '#3a8f6a';
    p.ell(8, 26, 2.6, 2, skin).ell(21, 26, 2.6, 2, skin);
    p.ell(26.5, 22, 3.5, 3, skin);
    p.dome(14.5, 25, 11.5, 10, shell);
    p.rect(3, 24, 23, 2, '#2f4a48');
    p.path([[8, 25], [9.5, 20], [14.5, 18], [19.5, 20], [21, 25]], 1, dark, true);
    p.line(14.5, 15, 14.5, 18, 1, dark, true);
    p.path([[3.5, 24], [5.5, 18.5], [10, 15.5], [13, 11.5], [12.5, 7.5], [15.5, 5.5]], 2.4, snake); // the snake coiled round it
    p.path([[5.5, 18.5], [10, 15.5]], 1, '#c8d890', true);
    p.ell(18, 5.5, 3, 2.2, snake);
    p.line(21, 6, 23, 6.5, 1, '#e8302a');
    eye(p, 18, 4.5);
    eye(p, 27, 21);
    p.rect(25, 23, 2, 1, BLUSH);
  },
  kim_quy(p) {
    const shell = '#b8821e', plate = '#f0c85a', skin = '#c9b35a';
    p.ell(7, 25, 2.8, 2, skin).ell(20, 25.5, 2.8, 2, skin);
    p.path([[22, 22], [25, 20]], 3, skin);
    p.ell(26.5, 19, 3.8, 3.2, skin);
    p.dome(14, 24, 11, 9.5, shell);
    for (const [x, y, rx, ry] of [[14, 18.5, 3, 2.6], [8, 21.5, 2.4, 2], [20, 21.5, 2.4, 2], [11, 15.5, 1.8, 1.2], [17, 15.5, 1.8, 1.2]]) {
      p.ell(x, y, rx, ry, plate, true);                                                // golden plates
    }
    p.rect(3, 23, 22, 2, '#8a6010');
    p.rect(24, 20.5, 8, 1, '#eef2f6');                                                 // the sword it brings back
    p.rect(21, 20.5, 3, 1, '#c8901e').rect(23.5, 19.5, 1, 3, '#e0a92e');
    eye(p, 27, 17.5);
  },
  ca_chep_hoa_rong(p) {
    const body = '#e8483a', gold = '#ffd83a', horn = '#f5e2a0';
    p.poly([[7, 26], [1, 31], [2.5, 24.5], [0.5, 19], [7, 22]], '#f0902a');           // tail fin
    p.path([[8, 23.5], [13, 18.5]], 7, body);
    p.path([[13, 18.5], [19, 12.5]], 8.5, body);
    p.circ(20, 11, 5, body);
    p.path([[9, 25.5], [14, 21.5], [19, 16.5]], 2, '#f5e2a0', true);
    for (const [x, y] of [[9, 21], [12, 18], [15, 15], [12, 22], [15, 19], [18, 16]]) p.dot(x, y, '#c8302a'); // scales
    p.poly([[8, 18], [10, 13], [14.5, 12.5], [12.5, 17]], gold);
    p.poly([[17, 18.5], [21.5, 21], [17, 21]], gold);
    p.path([[18, 7], [16, 3], [17, 1]], 1.6, horn).path([[20.5, 6.5], [21, 2.5], [23, 1]], 1.6, horn); // dragon horns
    p.path([[24, 9], [28, 11], [30, 15]], 1, gold).path([[23, 6.5], [27, 4], [30, 4.5]], 1, gold); // whiskers
    p.circ(24.5, 8, 1.1, '#a8281e');
    eye(p, 21, 9);
    p.rect(19, 12, 2, 1, BLUSH);
  },
  ca_ong(p) {
    const skin = '#4a6a8a';
    p.path([[22, 9], [22, 5]], 1.4, '#bfe6ff').path([[22, 5.5], [19.5, 2.5], [18, 3]], 1.2, '#bfe6ff').path([[22, 5.5], [24.5, 2.5], [26, 3]], 1.2, '#bfe6ff'); // spout
    p.poly([[5, 17], [1, 11], [2.5, 17], [1, 23]], skin);
    p.ell(14, 18, 11, 6.5, skin);
    p.ell(23.5, 17.5, 7, 6.5, skin);
    p.ell(16, 23, 11, 2.6, '#c9d6e2', true);
    p.line(10, 24.5, 26, 23.5, 1, '#9ab0c4', true);
    p.poly([[15, 21], [11, 27], [18, 22.5]], '#3a5a78');
    for (const [x, y] of [[17, 13], [20, 12], [12, 14]]) p.dot(x, y, '#e3ecf3');
    eye(p, 25, 16);
    p.path([[22, 20.5], [26, 21], [29.5, 19.5]], 1, '#2e4458');
    p.rect(24, 18.5, 2, 1, BLUSH);
  },
  hippocampus(p) {
    const teal = '#2e8a7e', light = '#7fe0d0';
    p.path([[13, 22], [9, 26], [5, 26.5], [3.5, 23.5], [5, 21]], 3.2, teal);           // curled fish tail
    p.poly([[5, 21], [1, 16.5], [3, 21.5], [0.5, 25], [5.5, 23]], light);
    p.poly([[18, 16], [15, 13], [17, 12], [15, 9], [18, 9], [17, 5], [21, 6]], light);  // fin mane
    p.ell(16, 18, 6.5, 5, teal);
    p.poly([[19, 21], [23, 27], [20, 27], [17, 22]], light).poly([[15.5, 22], [17.5, 28], [14.5, 28], [13.5, 23]], light);
    p.poly([[17, 15], [19, 7], [24, 7], [22, 17]], teal);
    p.poly([[22, 5.5], [22.5, 2.5], [24, 5.5]], teal);
    p.ell(24, 8.5, 3.6, 3, teal);
    p.ell(27.5, 10, 2.6, 1.9, teal);
    p.dot(29, 9, '#16181f');
    for (const [x, y] of [[10, 24], [6, 25], [13, 18], [16, 20]]) p.dot(x, y, '#2a6fb0');
    eye(p, 24, 7.5);
    p.rect(22.5, 10, 2, 1, BLUSH);
  },
  phuong_hoang(p) {
    const gold = '#f3c64a', red = '#e8432e', blue = '#2f7fd6', green = '#2fae6a', orange = '#e8a020';
    p.path([[10, 20], [5, 24], [2, 29]], 2, red).path([[11, 21], [8.5, 26], [8, 30]], 2, blue).path([[9, 19], [4, 19], [1.5, 22]], 2, green); // tail plumes
    p.circ(2, 29, 1.5, gold).circ(8, 30, 1.4, gold).circ(1.5, 22, 1.3, gold);
    p.path([[13, 23], [13, 27]], 1, orange).path([[15.5, 23], [16, 27]], 1, orange);
    p.poly([[11, 17], [3, 5], [7, 4], [10, 8], [12, 3], [16, 9], [17, 15]], red);      // wings up
    p.line(5, 6, 13, 16, 1.2, orange, true).line(10, 5, 15, 14, 1, gold, true);
    p.ell(14, 19, 6, 4.6, gold);
    p.path([[18, 17], [20, 12]], 2.6, gold);
    p.path([[20, 7], [17, 3], [15, 3.5]], 1.2, red).path([[21, 7], [21, 2.5], [19.5, 1]], 1.2, blue); // crest
    p.circ(15, 3.5, 1.1, green);
    p.circ(21, 10, 3.4, gold);
    p.poly([[24, 9], [27.5, 10.5], [24, 11.5]], orange);
    p.ell(23, 12.5, 1, 1.5, red);
    eye(p, 21.5, 9);
    p.rect(19.5, 11, 2, 1, BLUSH);
  },
  chu_tuoc(p) {
    const red = '#e0281e', orange = '#ff8a1e', yellow = '#ffd23a';
    p.pair(m => p.poly([[m(12), 14], [m(1), 4], [m(3), 9], [m(0.5), 11], [m(3.5), 14], [m(1), 17], [m(5), 19], [m(3), 23], [m(9), 22], [m(13), 21]], red)); // flame wings
    p.pair(m => p.poly([[m(12), 15], [m(4), 8], [m(6), 13], [m(4), 17], [m(7), 19], [m(12), 19.5]], orange));
    p.pair(m => p.poly([[m(12), 16], [m(7), 12], [m(8.5), 16], [m(7), 18.5], [m(12), 18.5]], yellow));
    p.poly([[12, 24], [9, 31], [13, 28], [16, 31.5], [19, 28], [23, 31], [20, 24]], orange); // flame tail
    p.poly([[14, 25], [13, 30], [16, 28.5], [19, 30], [18, 25]], yellow);
    p.ell(16, 19, 5.5, 7, red);
    p.ell(16, 21, 3.5, 4.5, orange, true);
    p.poly([[13, 6], [12, 1], [14.5, 4], [16, 0.5], [17.5, 4], [20, 1], [19, 6]], orange); // flame crest
    p.circ(16, 10, 5, red);
    eyes(p, 9, 2, { h: 2 });
    p.poly([[14.5, 12], [17.5, 12], [16, 14.5]], yellow);
    cheeks(p, 12, 4, 1);
  },
  ngua_giong(p) {
    const iron = '#6a737f', fire = '#ff8a1e', fy = '#ffc23a';
    p.poly([[9, 12], [7, 4], [10, 7], [11, 1], [14, 5], [16, 0], [18, 5], [21, 1], [22, 7], [25, 4], [23, 12]], fire); // a mane of fire
    p.poly([[11, 10], [11, 5], [13, 7], [16, 3], [19, 7], [21, 5], [21, 10]], fy);
    p.pair(m => p.poly([[m(8.5), 10], [m(8), 3.5], [m(12.5), 7.5]], iron));
    p.ell(16, 16, 7.6, 11, iron);
    p.poly([[15, 9], [17, 9], [17.5, 19], [14.5, 19]], '#9aa3ae', true);
    p.pair(m => p.dot(m(10) - (m(10) > 16 ? 1 : 0), 12, '#9aa3ae').dot(m(10) - (m(10) > 16 ? 1 : 0), 19, '#9aa3ae')); // rivets
    p.poly([[13, 27], [19, 27], [21, 31.5], [16, 29.5], [11, 31.5]], fire);            // breathing fire
    p.poly([[14.5, 27.5], [17.5, 27.5], [16, 30]], fy);
    p.ell(16, 24.5, 5.6, 4.2, '#4a515c');
    p.pair(m => p.ell(m(14), 24, 0.9, 1.3, '#ff8a1e'));
    eyes(p, 14, 3.5);
    cheeks(p, 19, 4);
  },
  kim_o(p) {
    const body = '#ffd23a', wing = '#e0a020', leg = '#c8201a';
    for (let k = 0; k < 12; k++) {                                                     // the sun it lives in
      const a = k / 12 * Math.PI * 2;
      p.line(16, 15, 16 + Math.cos(a) * 14.5, 15 + Math.sin(a) * 14.5, 2.4, '#e8501e');
    }
    p.circ(16, 15, 11, '#ff7a1e').circ(16, 15, 9, '#ff9a3a');
    p.pair(m => p.poly([[m(13), 15], [m(5), 10], [m(6), 14], [m(4), 17], [m(8), 19], [m(13), 20]], wing));
    p.path([[13, 23], [13, 29]], 1, leg).path([[16, 23], [16, 30]], 1, leg).path([[19, 23], [19, 29]], 1, leg); // three legs
    p.rect(11, 29, 3, 1, leg).rect(14.5, 30, 3, 1, leg).rect(18, 29, 3, 1, leg);
    p.ell(16, 18, 5, 6, body);
    p.circ(16, 10.5, 4.2, body);
    eyes(p, 9.5, 1.8, { h: 2 });
    p.poly([[14.5, 12], [17.5, 12], [16, 15.5]], '#3a2a1a');
    cheeks(p, 12.5, 4, 1);
  },
  ngua_chin_hong_mao(p) {
    const coat = '#8a5a34', red = '#e8302a', dark = '#b8201a';
    p.pair(m => p.poly([[m(7), 11], [m(5.5), 4], [m(10), 8]], coat));
    for (let k = 0; k < 9; k++) {                                                      // nine red manes
      const x = 8 + k * 2;
      p.poly([[x - 1.6, 11], [x, k % 2 ? 3.5 : 1], [x + 1.6, 11]], k % 2 ? dark : red);
    }
    p.ell(16, 17, 7.6, 10.5, coat);
    p.poly([[12, 7], [16, 13], [20, 7]], red);
    p.poly([[15, 13], [17, 13], [17.5, 20], [14.5, 20]], '#fbf4e6', true);
    p.ell(16, 25, 5.6, 4.2, '#6e4428');
    p.pair(m => p.ell(m(14), 24.5, 0.9, 1.3, '#3a2416'));
    p.path([[14, 27.5], [16, 28.1], [18, 27.5]], 1, '#3a2416');
    eyes(p, 14.5, 3.5);
    cheeks(p, 19.5, 4);
  },
  salamander(p) {
    const y = '#ffd23a', o = '#ffb02e', r = '#ff5a1e';
    for (const [x, h] of [[7, 11], [11, 8], [15, 10], [19, 7.5]]) {                    // flames on its back
      p.poly([[x - 2.6, 18], [x, h], [x + 2.6, 18]], r);
      p.poly([[x - 1.3, 18], [x, h + 3.5], [x + 1.3, 18]], o);
    }
    p.path([[9, 21], [4, 22], [2, 19], [3.5, 16.5]], 2.6, o);
    p.rect(9, 22, 2.5, 4, o).rect(18, 22, 2.5, 4, o);
    p.ell(14.5, 19.5, 7, 3.6, y);
    for (const [x, yy] of [[10, 18.5], [13.5, 20.5], [17, 18.5], [19.5, 21]]) p.ell(x, yy, 1, 0.8, '#16181f', true);
    p.ell(23.5, 18, 4.5, 3.4, y);
    p.path([[25, 20], [27, 20.5], [28.5, 19.5]], 1, '#c8601e');
    eye(p, 24, 16);
    p.rect(22, 19, 2, 1, BLUSH);
  },
  ky_lan(p) {
    const gold = '#e0b040', red = '#e8483a', dark = '#b8861e';
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      p.circ(16 + Math.cos(a) * 11.5, 16.5 + Math.sin(a) * 11.5, 3, red);             // curly red mane
    }
    p.circ(16, 16.5, 12, red);
    for (let k = 0; k < 12; k++) {
      const a = (k + 0.5) / 12 * Math.PI * 2;
      p.circ(16 + Math.cos(a) * 11.5, 16.5 + Math.sin(a) * 11.5, 1, '#f3c64a');
    }
    p.pair(m => p.poly([[m(7.5), 11], [m(5), 6], [m(11), 9]], gold));
    p.ell(16, 17, 9.5, 8.5, gold);
    p.ell(16, 11, 4, 2, dark, true);
    p.poly([[14.8, 10], [17.2, 10], [16, 2]], '#f5e2a0');                              // the single horn
    p.pair(m => p.line(m(10), 12, m(14), 12.8, 1.3, red));
    eyes(p, 14, 3.5, { h: 3 });
    p.ell(16, 20, 3, 1.8, dark);
    p.ell(16, 23.5, 4.5, 2, '#a8281e');
    p.rect(13, 22.5, 6, 1, WHITE);
    p.pair(m => p.path([[m(9), 21], [m(5), 23], [m(4), 26]], 1, '#f2e6b8'));
    p.poly([[13, 25.5], [19, 25.5], [16, 30]], red);
    cheeks(p, 19, 7);
  },
  hoang_long(p) {
    dragonFace(p, { skin: '#f0c850', light: '#f5e2a0', dark: '#a86a14', horn: '#8a5a14', mane: '#c98a1e', whisker: '#7a4a1e' });
  },
  nghe(p) {
    const brown = '#8a5a2a', face = '#c28a4a';
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      p.circ(16 + Math.cos(a) * 11, 16.5 + Math.sin(a) * 11, 3, brown);                // curly mane
    }
    p.circ(16, 16.5, 11.5, brown);
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      p.circ(16 + Math.cos(a) * 10.5, 16.5 + Math.sin(a) * 10.5, 1.2, '#f6f6f4');
    }
    p.pair(m => p.ell(m(7.5), 11.5, 2.5, 3.5, '#a8743a'));
    p.ell(16, 17.5, 8.5, 8, face);
    p.pair(m => p.path([[m(9), 11.5], [m(11), 10.5], [m(14), 11.5]], 1.2, brown));
    p.pair(m => p.circ(m(12), 15, 3, '#f6f6f4').circ(m(12), 15.3, 1.8, INK));         // bulging eyes
    p.pair(m => p.dot(Math.round(m(11)) - (m(11) > 16 ? 1 : 0), 14, WHITE));
    p.ell(16, 20, 2.6, 1.8, '#5a3a1a');
    p.path([[11, 22.5], [16, 24.5], [21, 22.5]], 1, '#5a3a1a');
    p.pair(m => p.dot(m(13) - (m(13) > 16 ? 1 : 0), 24, WHITE));
    cheeks(p, 20, 6);
  },
  kim_nguu(p) {
    const gold = '#e0a92e', horn = '#d8bc78';
    p.pair(m => p.path([[m(11), 9], [m(5), 9], [m(1.5), 5], [m(2), 1.5]], 2.6, horn));  // wide crescent horns
    p.pair(m => p.ell(m(7), 13, 3.4, 1.6, gold).ell(m(7), 13, 2, 0.7, '#f0b8a0'));
    p.ell(16, 16, 8, 10, gold);
    p.ell(12, 12, 1.2, 2, '#f0c860', true);
    p.ell(16, 8.5, 3.5, 2, '#b8821e');
    p.ell(16, 24, 6, 4, '#f5e9c8');
    p.pair(m => p.ell(m(13.5), 24, 1, 1.2, '#7a5a14'));
    p.path([[14, 27], [16, 27.6], [18, 27]], 1, '#7a5a14');
    eyes(p, 14, 3.5);
    cheeks(p, 19, 5);
  },
  giai_trai(p) {
    const fur = '#c9a46a', dark = '#6a4a2a';
    p.pair(m => p.ell(m(6.5), 11.5, 4, 1.8, fur).ell(m(6.5), 11.5, 2.5, 0.8, '#e8c8a8'));
    p.ell(16, 16.5, 7.5, 10, fur);
    p.poly([[14.5, 9], [17.5, 9], [16.5, 1], [15.5, 1]], '#3a2a1a');                   // the one horn of justice
    p.dot(15, 6, '#6a5a4a').dot(16, 4, '#6a5a4a');
    p.pair(m => p.line(m(10.5), 12, m(14), 13.5, 1.3, dark));                         // stern brows
    eyes(p, 14.5, 3);
    p.ell(16, 23.5, 4.6, 3.4, '#e0c49a');
    p.ell(16, 22, 1.8, 1, dark);
    p.poly([[13.5, 26], [18.5, 26], [16, 31.5]], '#a8844a');
    cheeks(p, 19, 4.5);
  },
  nhan_su(p) {
    const gold = '#e8c040', blue = '#2f5aa8', skin = '#d9b77a', paw = '#c09a5e';
    p.pair(m => p.ell(m(9), 29.5, 4.4, 2.4, paw).line(m(7), 29, m(7), 31, 1, '#9a7840', true)); // lion paws
    p.ell(16, 11, 9.5, 7, gold);                                                       // the striped nemes
    p.pair(m => p.poly([[m(8), 11], [m(4.5), 27], [m(11), 27], [m(11.5), 16]], gold));
    for (const y of [7.5, 10.5, 13.5, 16.5, 19.5, 22.5, 25.5]) p.line(3, y, 29, y, 1, blue, true);
    p.ell(16, 16.5, 6, 7, skin);
    p.rect(10, 9, 12, 1.5, gold);
    p.circ(16, 8, 1.3, '#2f8a4a');
    p.dot(15, 7, '#e8302a');
    eyes(p, 14.5, 2.5, { h: 2 });
    p.pair(m => p.line(m(11), 14, m(14.5), 14, 1, '#1a2a4a'));
    p.line(16, 16.5, 16, 18.5, 1, '#b8935a');
    p.path([[14, 21], [16, 21.8], [18, 21]], 1, '#9a6a3a');
    p.rect(15, 23, 2, 4, blue);
    p.rect(15, 24, 2, 1, gold).rect(15, 26, 2, 1, gold);
    cheeks(p, 18.5, 4);
  },
};

/* ── Rendering ───────────────────────────────────────────────── */

const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const cache = new Map();

// Undiscovered species: the whole shape in one warm grey, a cream "?" in the middle
const SIL = hex('#a9a08e'), SIL_EDGE = hex('#7d7464'), Q_FILL = hex('#fff8e7'), Q_EDGE = hex('#5e5648');
const QUESTION = [
  '.xxxxx..',
  'xxxxxxx.',
  'xx...xxx',
  '.....xxx',
  '....xxx.',
  '...xxx..',
  '...xx...',
  '...xx...',
  '........',
  '...xx...',
  '...xx...'];

/** Colour of every pixel (null = empty) for one species, outline included. */
function pixels(fn) {
  const p = painter();
  fn(p);
  const rgb = p.px.map(c => c && hex(c));
  return rgb.map((c, i) => {
    if (c) return c;
    // Outline: a darker shade of the first filled neighbour
    const x = i % N, y = (i / N) | 0;
    const n = (x > 0 && rgb[i - 1]) || (x < N - 1 && rgb[i + 1]) || (y > 0 && rgb[i - N]) || (y < N - 1 && rgb[i + N]);
    return n ? n.map((v, k) => Math.round(v + (OUTLINE_INTO[k] - v) * OUTLINE_MIX)) : null;
  });
}

/** The same shape as `pixels`, all one grey, with the "?" stamped over its middle. */
function silhouette(px) {
  const filled = new Set(px.map((c, i) => (c ? i : -1)).filter(i => i >= 0));
  const out = px.map((c, i) => {
    if (!c) return null;
    const x = i % N, y = (i / N) | 0;
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx < 0 || ny < 0 || nx >= N || ny >= N || !filled.has(ny * N + nx);
    });
    return edge ? SIL_EDGE : SIL;
  });
  const qw = QUESTION[0].length, qh = QUESTION.length;
  const x0 = (N - qw) >> 1, y0 = (N - qh) >> 1;
  const inQ = (x, y) => x >= 0 && y >= 0 && x < qw && y < qh && QUESTION[y][x] === 'x';
  for (let y = -1; y <= qh; y++) for (let x = -1; x <= qw; x++) {
    let c = null;
    if (inQ(x, y)) c = Q_FILL;
    else {
      for (let dy = -1; dy <= 1 && !c; dy++) for (let dx = -1; dx <= 1; dx++) if (inQ(x + dx, y + dy)) { c = Q_EDGE; break; }
    }
    if (c) out[(y0 + y) * N + x0 + x] = c;
  }
  return out;
}

function toUrl(px) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const g = canvas.getContext('2d');
  const img = g.createImageData(N, N);
  px.forEach((c, i) => { if (c) img.data.set([c[0], c[1], c[2], 255], i * 4); });
  g.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function draw(species, locked) {
  const key = species + (locked ? '|locked' : '');
  if (!cache.has(key)) {
    let url = '';
    try {
      if (ART[species]) { const px = pixels(ART[species]); url = toUrl(locked ? silhouette(px) : px); }
    } catch (e) { url = ''; }
    cache.set(key, url);
  }
  return cache.get(key);
}

/** Data URL of the drawn picture of `species`, or '' when it has none (or there is no canvas). */
export const speciesArt = species => draw(species, false);

/** The colours of the drawn picture (32×32 [r, g, b] or null), outline included; null when `species` has no art. Pure: no canvas. */
export const speciesArtPixels = species => (ART[species] ? pixels(ART[species]) : null);
