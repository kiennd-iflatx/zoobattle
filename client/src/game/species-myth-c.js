/**
 * Linh Thú redrawn against their card art to read from the card duel's camera (2026-12-12, worst first), in the format
 * of species-myth-b.js (its `make`). Listed last in spirit-shapes.js: these win over the generated and older shapes.
 * +x is the front, y up from the ground, z to the sides; a body about 5 units long. Budget ≤ ~1500 triangles a big one.
 */
import { make, chain, UPRIGHT_TURN } from './species-myth-b.js';

/** A point `len` along the direction `deg` in the x-z plane (from +x towards +z). */
const D = 180 / Math.PI;

/** A serpentine dragon's body: boxes along an S in x-z (read from above), bobbing in y, thick at the neck, thin to the tail. */
function dragonBody(k, { col, dark, belly, fin, n = 9, x0 = 2.2, step = 0.78, y0 = 1.9, th0 = 1.55, th1 = 0.5, curve = 1.6 }) {
  const P = i => { const x = x0 - i * step; return [x, y0 + 0.4 * Math.sin(0.7 * x), curve * Math.sin(0.85 * x - 0.4)]; };
  for (let i = 0; i < n; i++) {
    const [ax, ay, az] = P(i), [bx2, by, bz2] = P(i + 1), cx = (ax + bx2) / 2, cy = (ay + by) / 2, cz = (az + bz2) / 2;
    const len = Math.hypot(bx2 - ax, bz2 - az) + 0.12, th = th0 + (th1 - th0) * i / (n - 1), yaw = Math.atan2(bz2 - az, ax - bx2) * D;
    k.b(cx, cy - th / 2, cz, len, th, th * 1.05, col, { r: [['y', yaw, [cx, cy, cz]]], on: [['D', 0, 1, 0, 1, belly], ['T', 0, 1, 0.35, 0.65, dark]] });
    if (i % 2 === 0 && i < n - 1) k.b(cx, cy + th / 2 - 0.05, cz, 0.55, 0.5 + th * 0.3, 0.16, fin, { t: ['+y', 0.15, 0.6, -0.25, 0], r: [['y', yaw, [cx, cy, cz]]] }); // dorsal fin
  }
  return P;
}

/** Short dragon legs with claws at body points (x, y, z), front ones first. */
function dragonLegs(k, P, idx, { col, claw }) {
  idx.forEach((i, n) => {
    const [x, y, z] = P(i);
    for (const s of [1, -1]) {
      const p = k.part({ role: 'leg', at: [x, y, z + s * 0.45], amp: 16, ph: (n ? Math.PI : 0) + (s > 0 ? Math.PI : 0), front: !n });
      k.b(x + 0.1, y - 1.1, z + s * 0.75, 0.45, 1.1, 0.45, col, { p, r: [['x', s * 28, [x, y, z + s * 0.45]]] });
      k.b(x + 0.3, Math.max(0.05, y - 1.45), z + s * 1.05, 0.75, 0.3, 0.6, col, { p, on: [['F', 0.05, 0.3, 0, 1, claw], ['F', 0.4, 0.6, 0, 1, claw], ['F', 0.7, 0.95, 0, 1, claw]] });
    }
  });
}

/** A dragon's head facing +x at (x, y): horns swept back, a mane behind, long whiskers, open jaws, glowing eyes. */
function dragonHead(k, { x, y, col, dark, belly, horn, mane, eye, mouth = '#8a1f1f' }) {
  const h = k.part({ role: 'head', at: [x - 0.4, y + 0.4, 0] });
  k.b(x, y, 0, 1.5, 1.2, 1.4, col, { p: h, t: ['+x', 0.85, 0.85], on: [...k.eyes(eye, 0.55, 0.85, 0.06, 0.26, 0.65), ['T', 0, 1, 0.35, 0.65, dark]] });
  k.b(x + 1.25, y + 0.25, 0, 1.3, 0.62, 1.1, col, { p: h, t: ['+x', 0.75, 0.75], on: [['F', 0.15, 0.35, 0.5, 0.9, dark], ['F', 0.65, 0.85, 0.5, 0.9, dark], ['T', 0.6, 1, 0.3, 0.7, belly]] }); // snout and nostrils
  k.b(x + 0.85, y - 0.05, 0, 1.5, 0.3, 0.95, mouth);
  k.b(x + 0.75, y - 0.5, 0, 1.6, 0.4, 1.05, belly, { p: h, r: [['z', -14, [x, y - 0.1, 0]]], t: ['+x', 0.75, 0.7] }); // open lower jaw
  k.m(x + 1.7, y - 0.1, 0.42, 0.16, 0.3, 0.12, '#fff6e0', { p: h, t: ['-y', 0.2, 0.2] });                      // fangs
  k.m(x - 0.1, y + 1.0, 0.45, 0.32, 1.7, 0.32, horn, { p: h, t: ['+y', 0.25, 0.25], r: [['z', 58], ['x', 22]] });  // horns swept back
  k.m(x - 0.55, y + 1.5, 0.6, 0.24, 0.7, 0.24, horn, { p: h, t: ['+y', 0.3, 0.3], r: [['z', 20], ['x', 30]] });   // their tines
  k.m(x + 1.6, y + 0.35, 0.55, 0.12, 0.12, 1.8, belly, { p: h, r: [['y', -40], ['x', -18]] });                   // long whiskers
  for (const [dx, dy, hh, lean] of [[-0.7, 0.6, 1.2, 70], [-0.9, 0.1, 1.1, 80], [-0.6, 1.0, 1.0, 55]]) k.spikes(x + dx, y + dy, 0.45, 0.55, hh, mane, lean, 36, { p: h }); // mane
  return h;
}

/* ── Thanh Long: the azure dragon of the east ── */
function thanh_long() {
  const k = make('dragon', '#2f9e58'), G = '#2f9e58', GD = '#1d6a3a', BE = '#e8e0a8', FN = '#5fd0b0';
  const P = dragonBody(k, { col: G, dark: GD, belly: BE, fin: FN });
  dragonLegs(k, P, [1, 5], { col: G, claw: '#f0e6c0' });
  const [hx, hy] = P(0);
  dragonHead(k, { x: hx + 0.5, y: hy - 0.2, col: G, dark: GD, belly: BE, horn: '#f0e0b0', mane: FN, eye: '!#ffd84a' });
  const [tx, ty, tz] = P(9);
  k.flame(tx - 0.3, ty - 0.3, tz, 0.9);                                                                          // a tuft of light on the tail
  return k.done();
}

/* ── Hoàng Long: the golden dragon of the centre ── */
function hoang_long() {
  const k = make('dragon', '#e0a82a'), Y = '#e8b02a', YD = '#b57a14', BE = '#fff0c0', MN = '#e0502a';
  const P = dragonBody(k, { col: Y, dark: YD, belly: BE, fin: MN, curve: 1.05 });
  dragonLegs(k, P, [1, 5], { col: Y, claw: '#fff0d0' });
  const [hx, hy] = P(0);
  dragonHead(k, { x: hx + 0.5, y: hy - 0.2, col: Y, dark: YD, belly: BE, horn: '#fff0d0', mane: MN, eye: '!#ff4a2a' });
  const [tx, ty, tz] = P(9);
  k.flame(tx - 0.3, ty - 0.3, tz, 0.9);
  return k.done();
}

/* ── Huyền Vũ: the black tortoise with a snake coiled round it ── */
function huyen_vu() {
  const k = make('walk', '#343b36'), SH = '#343b36', SP = '#56625a', RM = '#6a7a4a', G = '#3d8a4a', GD = '#2a6a38', BL = '#c8d68a', SN = '#4aa05a', SB = '#e0e08a', EY = '!#ffd84a';
  k.legs(1.5, -1.5, 1.55, 1.3, { w: 0.9, thigh: G, shin: G, foot: GD, claw: '#e8dcb0', amp: 12 });
  k.b(0, 0.85, 0, 4.8, 0.35, 3.9, RM);                                                                           // the shell's rim
  // the shell: a stepped dome with lighter plate lines over the top
  const plates = [['T', 0.05, 0.95, 0.05, 0.1, SP], ['T', 0.05, 0.95, 0.9, 0.95, SP], ['T', 0.32, 0.36, 0.05, 0.95, SP], ['T', 0.64, 0.68, 0.05, 0.95, SP]];
  k.b(0, 1.2, 0, 4.5, 1.1, 3.6, SH, { t: ['+y', 0.84, 0.82], on: [['S', 0, 1, 0.1, 0.2, SP], ['F', 0, 1, 0.1, 0.2, SP], ['B', 0, 1, 0.1, 0.2, SP]] });
  k.b(-0.05, 2.3, 0, 3.7, 0.7, 2.9, SH, { t: ['+y', 0.76, 0.74], on: plates });
  k.b(-0.05, 3.0, 0, 2.6, 0.32, 2.0, SH, { on: [['T', 0.3, 0.7, 0.3, 0.7, SP], ['T', 0.45, 0.55, 0, 1, SP]] });
  k.b(0, 0.6, 0, 3.8, 0.3, 3.2, BL);                                                                             // pale belly plate
  const h = k.part({ role: 'head', at: [2.4, 1.5, 0] });                                                         // the tortoise's head
  k.b(2.7, 1.1, 0, 1.2, 0.8, 0.9, G, { p: h, on: [['S', 0, 1, 0, 0.3, BL]] });
  k.b(3.45, 1.25, 0, 1.0, 0.85, 1.0, G, { p: h, t: ['+x', 0.8, 0.8], on: [...k.eyes(EY, 0.5, 0.8, 0.06, 0.22, 0.6), ['F', 0.2, 0.8, 0.05, 0.15, GD]] });
  k.b(-2.55, 1.0, 0, 0.6, 0.4, 0.5, G, { t: ['-x', 0.4, 0.4] });                                                  // stubby tail
  // the snake: a coil round the shell's rim, then rising from the back and arching over with its head held high
  const ring = 10;
  for (let i = 0; i < ring; i++) {
    const a = (i + 0.5) / ring * Math.PI * 2, cx = Math.cos(a) * 2.45, cz = Math.sin(a) * 2.05, len = 1.5, yaw = -(a + Math.PI / 2) * D;
    if (cx > 2.0 && Math.abs(cz) < 0.8) continue;                                                                // (leave the tortoise's neck free)
    k.b(cx, 1.15, cz, len, 0.5, 0.5, SN, { r: [['y', yaw, [cx, 1.15, cz]]], on: [['T', 0, 1, 0.3, 0.7, GD], ['S', 0, 1, 0, 0.35, SB]] });
  }
  const t = k.part({ role: 'tail', at: [-2.3, 1.4, 1.0], ax: [0, 1, 0], amp: 7, f: 0.6 });
  const end = chain(k, [-2.3, 1.4], 1.0, [[1.3, 0.55, 75, SN], [1.3, 0.52, 62, SN], [1.2, 0.5, 35, SN], [1.1, 0.48, 5, SN], [0.6, 0.46, -20, SN]], t);
  k.b(end[0] + 0.45, end[1] - 0.35, 1.0, 1.0, 0.6, 0.75, SN, { p: t, t: ['+x', 0.75, 0.7], on: [...k.eyes(EY, 0.55, 0.85, 0.05, 0.25, 0.6), ['F', 0.1, 0.9, 0, 0.2, SB]] });
  k.b(end[0] + 1.1, end[1] - 0.2, 1.0, 0.5, 0.06, 0.12, '!#ff4a6a', { p: t });                                    // its tongue
  return k.done();
}

/* ── Bạch Trạch: the white lion-goat of wisdom, horned and trimmed in gold ── */
function bach_trach() {
  const k = make('walk', '#f4f2ea'), W = '#f4f2ea', WS = '#ddd8c8', GO = '#e8b832', GD = '#b8861a', MN = '#fbf3d6', EY = '!#ffcf3a';
  k.legs(1.4, -1.3, 0.62, 2.3, { w: 0.72, thigh: W, shin: W, foot: WS, cuff: GO, amp: 18 });
  k.b(0, 2.0, 0, 3.8, 1.6, 1.9, W, { t: [['-x', 0.9, 0.9], ['+y', 0.95, 0.82]], on: [['S', 0.15, 0.4, 0.45, 0.55, GO], ['S', 0.2, 0.3, 0.55, 0.75, GO], ['T', 0.1, 0.8, 0.4, 0.6, WS]] }); // body, gold swirls
  k.b(1.45, 1.8, 0, 1.2, 2.1, 2.1, W, { t: ['+y', 0.85, 0.8] });                                                 // chest
  k.b(1.75, 2.6, 0, 1.4, 2.0, 2.6, MN, { t: [['+y', 0.75, 0.8], ['-y', 0.8, 0.8]] });                            // the cream mane
  for (const [x, y, z, hh, lean, out] of [[1.3, 4.1, 0.9, 1.0, 30, 30], [1.1, 4.0, -0.9, 1.0, 30, -30], [0.9, 3.9, 0, 1.2, 40, 0]]) k.spike(x, y, z, 0.55, hh, GO, lean, out); // golden locks
  const h = k.part({ role: 'head', at: [2.3, 3.7, 0] });
  k.b(2.6, 3.35, 0, 1.4, 1.35, 1.45, W, { p: h, t: ['+x', 0.88, 0.85], on: [...k.eyes(EY, 0.5, 0.75, 0.08, 0.26, 0.65), ['F', 0.06, 0.94, 0.8, 0.9, GO]] });
  k.b(3.4, 3.35, 0, 0.7, 0.65, 0.95, W, { p: h, on: [['F', 0.3, 0.7, 0.55, 0.9, '#3a2a2a'], ['F', 0.2, 0.8, 0.05, 0.15, WS]] }); // muzzle, nose
  k.b(3.3, 2.85, 0, 0.5, 0.6, 0.5, MN, { p: h, t: ['-y', 0.4, 0.4] });                                            // beard
  k.m(2.3, 4.55, 0.45, 0.38, 1.3, 0.38, GO, { p: h, t: ['+y', 0.6, 0.6], r: [['z', 30], ['x', 14]] });             // horns sweeping back…
  k.m(1.4, 5.35, 0.75, 0.32, 0.9, 0.32, GO, { p: h, t: ['+y', 0.3, 0.3], r: [['z', 95], ['x', 18]] });              // …and curling down
  k.m(2.4, 4.4, 0.85, 0.5, 0.25, 0.4, W, { p: h, r: [['x', 30]] });                                               // ears
  const t = k.part({ role: 'tail', at: [-1.9, 3.3, 0], ax: [1, 0, 0], amp: 8, f: 0.6 });
  const end = chain(k, [-1.9, 3.3], 0, [[1.1, 0.38, 140, W], [1.0, 0.32, 105, W]], t);
  k.flame(end[0], end[1] - 0.2, 0, 0.8, t);                                                                       // the golden flame tuft
  return k.done();
}

/* ── Kỳ Lân: the qilin, a golden scaled deer with red flame mane and tail ── */
function ky_lan() {
  const k = make('walk', '#e0b040'), Y = '#e6b43a', YS = '#c8922a', CR = '#fbe6a8', RD = '#c8361e', EY = '!#ffe04a';
  k.legs(1.3, -1.3, 0.5, 2.9, { w: 0.46, thigh: Y, shin: Y, foot: RD, cuff: '!#ff7a2a', amp: 22 });
  const scales = [0.15, 0.4, 0.65].flatMap(u => [['S', u, u + 0.12, 0.5, 0.65, YS], ['S', u + 0.12, u + 0.24, 0.72, 0.87, YS], ['T', u, u + 0.12, 0.2, 0.4, YS], ['T', u + 0.12, u + 0.24, 0.6, 0.8, YS]]);
  k.b(0, 2.7, 0, 3.5, 1.35, 1.4, Y, { t: [['-x', 0.9, 0.9], ['+y', 0.95, 0.85]], on: [...scales, ['S', 0, 1, 0, 0.25, CR]] });
  k.b(1.4, 2.55, 0, 1.0, 1.7, 1.45, Y, { t: ['+y', 0.85, 0.8], on: [['F', 0.15, 0.85, 0, 0.8, CR]] });
  k.b(1.9, 3.5, 0, 0.75, 1.7, 0.75, Y, { r: [['z', -22, [1.9, 3.5, 0]]], on: [['F', 0.1, 0.9, 0, 1, CR]] });          // neck reaching up
  const h = k.part({ role: 'head', at: [2.4, 4.9, 0] });
  k.b(2.7, 4.75, 0, 1.15, 0.85, 0.85, Y, { p: h, t: ['+x', 0.7, 0.75], on: [...k.eyes(EY, 0.5, 0.78, 0.08, 0.26, 0.55), ['F', 0.3, 0.7, 0.05, 0.2, '#6a3a1a']] });
  k.m(2.3, 5.55, 0.32, 0.4, 0.22, 0.2, Y, { p: h, r: [['x', 40]] });                                               // ears
  for (const s of [1, -1]) {                                                                                       // branching antlers
    k.b(2.35, 5.55, s * 0.25, 0.18, 1.0, 0.18, '#c8a060', { p: h, r: [['z', 18], ['x', -s * 18]] });
    k.b(2.05, 6.3, s * 0.45, 0.14, 0.6, 0.14, '#c8a060', { p: h, r: [['z', 55], ['x', -s * 20]] });
    k.b(2.5, 6.2, s * 0.4, 0.14, 0.55, 0.14, '#c8a060', { p: h, r: [['z', -25], ['x', -s * 25]] });
  }
  for (const [x, y, hh, lean] of [[1.5, 4.4, 1.0, 50], [1.75, 4.95, 0.9, 40], [1.2, 3.9, 0.9, 60]]) {            // the flame mane down the neck
    k.spike(x, y, 0, 0.5, hh, '!#ff5a2a', lean, 0, { d: 0.6 });
    k.spike(x - 0.1, y - 0.1, 0, 0.35, hh * 0.7, '!#ffb03a', lean, 0, { d: 0.66 });
  }
  const t = k.part({ role: 'tail', at: [-1.8, 3.6, 0], ax: [1, 0, 0], amp: 10, f: 0.7 });
  k.flame(-2.1, 3.5, 0, 1.25, t);                                                                                  // the flame tail
  return k.done();
}

/* ── Bạch Hổ: the white tiger of the west, black-striped, ice-blue eyes ── */
function bach_ho() {
  const k = make('walk', '#f3f4f8'), W = '#f3f4f8', WS = '#d8dce6', K = '#25272f', CR = '#ffffff', PK = '#e8a0a8', EY = '!#5ad8ff';
  const bands = (face, from, to, up0 = 0, up1 = 1) => [0, 1, 2, 3, 4, 5].map(i => { const u = from + (to - from) * i / 6; return [face, u, u + 0.05, up0, up1, K]; });
  k.legs(1.5, -1.45, 0.62, 2.05, { w: 0.74, thigh: W, shin: W, foot: W, claw: '#cfd3dc', crack: K, amp: 22 });
  k.b(-0.1, 2.0, 0, 4.2, 1.55, 1.8, W, { t: [['-x', 0.9, 0.9], ['+y', 0.95, 0.85]], on: [...bands('S', 0.05, 0.85, 0.25, 1), ...bands('T', 0.05, 0.85), ['S', 0, 1, 0, 0.2, WS]] });
  k.b(1.6, 1.8, 0, 1.25, 1.95, 2.05, W, { t: ['+y', 0.88, 0.85], on: [['F', 0.2, 0.8, 0, 0.75, CR], ['S', 0.3, 0.36, 0.5, 1, K], ['S', 0.6, 0.66, 0.55, 1, K], ['T', 0.3, 0.36, 0, 1, K]] });
  const h = k.part({ role: 'head', at: [2.4, 3.1, 0] });
  k.b(2.8, 2.55, 0, 1.5, 1.35, 1.75, W, { p: h, t: ['+x', 0.86, 0.86], on: [...k.eyes(EY, 0.5, 0.72, 0.1, 0.24, 0.65), ['F', 0.47, 0.53, 0.75, 1, K], ['F', 0.3, 0.38, 0.82, 1, K], ['F', 0.62, 0.7, 0.82, 1, K], ['T', 0.1, 0.9, 0.42, 0.58, K], ['S', 0.3, 0.38, 0.4, 0.9, K]] });
  k.b(3.6, 2.5, 0, 0.62, 0.7, 1.15, CR, { p: h, on: [['F', 0.35, 0.65, 0.6, 0.9, PK], ['F', 0.45, 0.55, 0.2, 0.6, K], ['T', 0.35, 0.65, 0.6, 1, PK]] }); // white muzzle, pink nose
  k.b(3.55, 2.1, 0, 0.55, 0.4, 0.9, CR, { p: h });
  k.m(2.95, 2.4, 0.95, 0.9, 0.95, 0.3, W, { p: h, t: ['-y', 0.6, 0.5], on: [['L', 0.3, 0.4, 0.2, 0.9, K]] });       // cheek ruff
  k.m(2.4, 3.85, 0.62, 0.4, 0.5, 0.5, W, { p: h, t: ['+y', 0.5, 0.5], on: [['F', 0.2, 0.8, 0.1, 0.8, K]] });     // ears, black-backed
  const t = k.part({ role: 'tail', at: [-2.2, 3.2, 0], ax: [0, 1, 0], amp: 14, f: 0.7 });
  chain(k, [-2.2, 3.2], 0, [[1.2, 0.38, 205, W, [['S', 0.4, 0.55, 0, 1, K]]], [1.1, 0.34, 240, W, [['S', 0.3, 0.45, 0, 1, K], ['S', 0.7, 0.85, 0, 1, K]]], [0.8, 0.32, 285, K]], t);
  return k.done();
}

/* ── Chim Lạc: the golden crane-like bird of the bronze drums, wings spread, a long bill and a crest ── */
function chim_lac() {
  const k = make('fly', '#e8b048'), GO = '#e8b048', GD = '#c8862a', CR = '#fbe6b0', BK = '#e8a030', TP = '#8a5a24', CS = '!#ff6a2a', EY = '!#ff3a1a';
  k.b(0, 2.0, 0, 2.6, 1.05, 1.15, GO, { t: [['-x', 0.7, 0.7], ['+x', 0.8, 0.8]], on: [['D', 0, 1, 0, 1, CR], ['T', 0.1, 0.9, 0.4, 0.6, GD]] });
  const h = k.part({ role: 'head', at: [1.4, 2.6, 0] });
  chain(k, [1.2, 2.4], 0, [[0.9, 0.5, 35, GO], [0.8, 0.45, 15, GO]], h);                                          // the neck reaching forward
  k.b(2.95, 2.75, 0, 0.8, 0.65, 0.65, GO, { p: h, on: [...k.eyes(EY, 0.5, 0.78, 0.1, 0.2, 0.6), ['T', 0, 1, 0.3, 0.7, GD]] });
  k.b(4.15, 2.95, 0, 2.1, 0.16, 0.2, BK, { p: h, t: ['+x', 0.3, 0.3] });                                         // the long thin bill
  k.b(4.0, 2.82, 0, 1.8, 0.12, 0.16, '#c8781e', { p: h, t: ['+x', 0.3, 0.3] });
  for (const [x, hh, lean] of [[2.7, 1.0, 60], [2.55, 0.85, 75], [2.85, 0.7, 45]]) k.spike(x, 3.35, 0, 0.22, hh, CS, lean, 0, { d: 0.2, p: h }); // red crest plumes
  k.legs(-0.4, -0.6, 0.25, 2.0, { w: 0.2, thigh: GD, shin: '#a06a2a', foot: '#a06a2a', amp: 4 });             // thin legs tucked under
  // long tail plumes streaming back, fanned a little
  [[-18, 3.2, GO], [0, 3.6, GD], [18, 3.2, GO]].forEach(([deg, len, col], i) => k.b(-1.3 - len / 2, 2.25 - i * 0.03, 0, len, 0.14, 0.55, col, { r: [['y', deg, [-1.2, 2.3, 0]]], t: ['-x', 1, 1.6], on: [['T', 0, 0.25, 0, 1, TP]] }));
  k.wings([0.5, 2.7, 0.45], { arm: GD, cover: GO, mid: CR, tip: TP, up: 18, kink: 10, l1: 2.6, l2: 2.0, plume: 3.4, amp: 18, n: 5 });
  return k.done();
}

/* ── Kim Ngưu: the golden buffalo, wide swept horns ── */
function kim_nguu() {
  const k = make('walk', '#e8b032'), Y = '#e8b032', YD = '#b8841c', YL = '#f6d670', HN = '#8a8070', MZ = '#5a3a1a', EY = '!#ff8a2a';
  k.legs(1.6, -1.5, 0.72, 2.1, { w: 0.85, thigh: Y, shin: YD, foot: '#4a3a24', amp: 16 });
  k.b(-0.2, 2.0, 0, 4.4, 2.0, 2.3, Y, { t: [['-x', 0.9, 0.88], ['+y', 0.95, 0.85]], on: [['T', 0.1, 0.9, 0.35, 0.65, YL], ['S', 0, 1, 0, 0.25, YD]] });
  k.b(1.4, 3.6, 0, 1.6, 0.6, 2.0, Y, { t: ['+y', 0.7, 0.8], on: [['T', 0, 1, 0.3, 0.7, YL]] });                    // shoulder hump
  const h = k.part({ role: 'head', at: [2.4, 3.0, 0] });
  k.b(2.9, 2.0, 0, 1.4, 1.45, 1.5, Y, { p: h, t: ['+x', 0.85, 0.85], on: [...k.eyes(EY, 0.55, 0.78, 0.05, 0.2, 0.6), ['T', 0.2, 0.8, 0.3, 0.7, YL]] });
  k.b(3.75, 1.95, 0, 0.6, 0.85, 1.2, MZ, { p: h, on: [['F', 0.2, 0.4, 0.5, 0.8, '#2a1a0a'], ['F', 0.6, 0.8, 0.5, 0.8, '#2a1a0a']] }); // dark muzzle
  for (const s2 of [1, -1]) {                                                                                         // wide horns: out, back and up
    k.b(2.75, 3.1, s2 * 1.3, 0.5, 0.5, 1.9, HN, { p: h, t: [s2 > 0 ? '+z' : '-z', 0.7, 0.7] });
    k.b(2.4, 3.3, s2 * 2.3, 0.4, 1.3, 0.4, HN, { p: h, t: ['+y', 0.3, 0.3], r: [['z', 35], ['x', -s2 * 30]] });
  }
  k.m(2.55, 2.95, 0.95, 0.5, 0.3, 0.45, Y, { p: h, r: [['x', 20]] });                                               // ears
  const t = k.part({ role: 'tail', at: [-2.3, 3.3, 0], ax: [0, 1, 0], amp: 12, f: 0.7 });
  const e = chain(k, [-2.3, 3.3], 0, [[1.0, 0.22, 250, YD], [0.9, 0.2, 265, YD]], t);
  k.b(e[0], e[1] - 0.5, 0, 0.4, 0.6, 0.4, '#5a3a1a', { p: t });
  return k.done();
}

/* ── Nghê: the golden lion-dog, a great dark-gold mane, roaring ── */
function nghe() {
  const k = make('walk', '#e0a83a'), Y = '#e8b04a', YD = '#c08030', MN = '#a8601e', MN2 = '#c8782a', EY = '!#ffd23a', MO = '#7a1f1f';
  k.legs(1.4, -1.3, 0.6, 2.0, { w: 0.72, thigh: Y, shin: Y, foot: YD, claw: '#fff0d0', amp: 22 });
  k.b(-0.1, 1.9, 0, 3.8, 1.45, 1.6, Y, { t: [['-x', 0.88, 0.88], ['+y', 0.95, 0.85]], on: [['T', 0, 1, 0.4, 0.6, YD]] });
  k.b(1.55, 1.7, 0, 1.4, 2.6, 2.5, MN, { t: [['+y', 0.85, 0.85], ['-y', 0.85, 0.85]], on: [['S', 0, 1, 0.3, 0.38, MN2], ['S', 0, 1, 0.6, 0.68, MN2]] }); // the mane
  for (const [y, z, lean, out] of [[3.9, 0.8, 40, 40], [3.9, -0.8, 40, -40], [4.1, 0, 55, 0], [2.6, 1.2, 30, 70], [2.6, -1.2, 30, -70]]) k.spike(1.2, y, z, 0.6, 0.9, MN2, lean, out); // mane locks
  const h = k.part({ role: 'head', at: [2.3, 2.9, 0] });
  k.b(2.65, 2.25, 0, 1.15, 1.25, 1.35, Y, { p: h, t: ['+x', 0.88, 0.85], on: [...k.eyes(EY, 0.55, 0.8, 0.08, 0.24, 0.6), ['F', 0.3, 0.7, 0.85, 1, YD]] });
  k.b(3.45, 2.5, 0, 0.6, 0.55, 0.95, Y, { p: h, on: [['F', 0.3, 0.7, 0.55, 0.95, '#3a2214']] });                    // muzzle and nose
  k.b(3.3, 2.15, 0, 0.75, 0.35, 0.85, MO, { p: h });                                                                  // the roaring mouth
  k.m(3.6, 2.05, 0.3, 0.16, 0.4, 0.14, '#fff6e0', { p: h, t: ['-y', 0.2, 0.2] });                                    // fangs
  k.b(3.15, 1.8, 0, 0.8, 0.35, 0.85, Y, { p: h, r: [['z', -12, [2.8, 2.0, 0]]] });                                    // lower jaw
  const t = k.part({ role: 'tail', at: [-2.0, 3.0, 0], ax: [0, 1, 0], amp: 14, f: 0.7 });
  const e = chain(k, [-2.0, 3.0], 0, [[1.1, 0.26, 150, Y], [1.0, 0.24, 100, Y]], t);
  k.b(e[0], e[1] - 0.2, 0, 0.6, 0.7, 0.6, MN, { p: t, t: ['+y', 0.6, 0.6] });                                       // tail tuft
  return k.done();
}

/* ── Kim Quy: the golden turtle carrying the returned sword ── */
function kim_quy() {
  const k = make('walk', '#e0a92e'), SH = '#e8b438', SD = '#b8821e', RM = '#f0d070', SK = '#d8a838', EY = '!#ffcf3a', BL = '#e8eef4', HI = '#a8281e';
  k.legs(1.5, -1.5, 1.55, 1.3, { w: 0.9, thigh: SK, shin: SK, foot: SD, claw: '#fff0c0', amp: 12 });
  k.b(0, 0.85, 0, 4.8, 0.35, 3.9, RM);
  const plates = [['T', 0.05, 0.95, 0.05, 0.1, SD], ['T', 0.05, 0.95, 0.9, 0.95, SD], ['T', 0.32, 0.36, 0.05, 0.95, SD], ['T', 0.64, 0.68, 0.05, 0.95, SD]];
  k.b(0, 1.2, 0, 4.5, 1.1, 3.6, SH, { t: ['+y', 0.84, 0.82], on: [['S', 0, 1, 0.1, 0.2, SD], ['F', 0, 1, 0.1, 0.2, SD], ['B', 0, 1, 0.1, 0.2, SD]] });
  k.b(-0.05, 2.3, 0, 3.7, 0.7, 2.9, SH, { t: ['+y', 0.76, 0.74], on: plates });
  k.b(-0.05, 3.0, 0, 2.6, 0.32, 2.0, SH, { on: [['T', 0.3, 0.7, 0.3, 0.7, SD], ['T', 0.45, 0.55, 0, 1, SD]] });
  const h = k.part({ role: 'head', at: [2.4, 1.5, 0] });
  k.b(2.7, 1.1, 0, 1.2, 0.8, 0.9, SK, { p: h });
  k.b(3.45, 1.25, 0, 1.0, 0.9, 1.05, SK, { p: h, t: ['+x', 0.8, 0.8], on: [...k.eyes(EY, 0.5, 0.8, 0.06, 0.22, 0.6), ['F', 0.2, 0.8, 0.05, 0.15, SD]] });
  k.b(-2.55, 1.0, 0, 0.6, 0.4, 0.5, SK, { t: ['-x', 0.4, 0.4] });
  // the sword lying across the shell, its blade shining, a red and gold hilt
  k.b(0.4, 3.32, 0.3, 4.2, 0.16, 0.42, BL, { r: [['y', -18, [0.4, 3.32, 0.3]]], t: ['+x', 0.2, 0.6], on: [['T', 0, 1, 0.4, 0.6, '!#ffffff']] });
  k.b(-1.95, 3.28, 1.05, 0.28, 0.28, 1.1, '#e8c040', { r: [['y', -18, [-1.95, 3.28, 1.05]]] });
  k.b(-2.55, 3.3, 1.25, 0.9, 0.24, 0.26, HI, { r: [['y', -18, [-2.55, 3.3, 1.25]]] });
  return k.done();
}

/* ── Voi Chín Ngà: the nine-tusked elephant under a red and gold saddle cloth ── */
function voi_chin_nga() {
  const k = make('walk', '#9a9db0'), G = '#9a9db0', GD = '#7a7d90', IV = '#fff6e0', RD = '#c8302a', GO = '#e8b832', EY = '!#ffd23a';
  k.legs(1.6, -1.6, 1.15, 2.2, { w: 1.3, thigh: G, shin: G, foot: GD, claw: IV, amp: 12 });
  k.b(-0.1, 2.0, 0, 4.6, 2.9, 3.2, G, { t: [['-x', 0.88, 0.85], ['+y', 0.92, 0.8]], on: [['S', 0, 1, 0, 0.12, GD]] });
  k.b(-0.2, 4.6, 0, 2.6, 0.32, 3.5, RD, { on: [['T', 0, 1, 0, 0.08, GO], ['T', 0, 1, 0.92, 1, GO], ['T', 0.4, 0.6, 0.3, 0.7, GO]] }); // saddle cloth on top…
  k.m(-0.2, 3.2, 1.65, 2.4, 1.5, 0.12, RD, { on: [['L', 0, 1, 0, 0.12, GO], ['L', 0.35, 0.65, 0.4, 0.8, GO]] });    // …hanging down the sides
  const h = k.part({ role: 'head', at: [2.2, 3.6, 0] });
  k.b(2.75, 2.7, 0, 1.6, 2.1, 2.2, G, { p: h, t: ['+x', 0.85, 0.85], on: k.eyes(EY, 0.55, 0.72, 0.06, 0.16, 0.6) });
  k.m(2.3, 2.5, 1.5, 0.3, 2.0, 1.6, G, { p: h, t: ['-y', 0.7, 0.7], on: [['L', 0.15, 0.85, 0.15, 0.85, '#c8a0a8']] }); // big ears
  chain(k, [3.6, 3.3], 0, [[0.9, 0.75, -70, G], [0.9, 0.62, -90, G], [0.7, 0.52, -60, G]], h);                       // the trunk
  // nine tusks: four each side in a fan, one in the middle
  [[0.25, 2.6, -30], [0.45, 2.85, -18], [0.65, 3.1, -6], [0.85, 2.4, -42]].forEach(([z, y, deg]) => k.m(3.4, y, z, 1.3, 0.2, 0.2, IV, { p: h, t: ['+x', 0.3, 0.3], r: [['z', deg], ['y', -12]] }));
  k.b(3.5, 2.2, 0, 1.0, 0.18, 0.18, IV, { p: h, t: ['+x', 0.3, 0.3], r: [['z', -50]] });
  k.b(2.6, 4.7, 0, 0.9, 0.3, 1.0, RD, { p: h, on: [['T', 0.2, 0.8, 0.2, 0.8, GO]] });                               // a little headdress
  const t = k.part({ role: 'tail', at: [-2.4, 3.6, 0], ax: [0, 1, 0], amp: 10, f: 0.7 });
  chain(k, [-2.4, 3.6], 0, [[1.0, 0.2, 250, GD], [0.5, 0.3, 270, '#4a4a54']], t);
  return k.done(-0.2);
}

/* ── Cửu Long Vàng: the golden flying ram, fleece of curls, curled horns and feathered wings ── */
function cuu_long_vang() {
  const k = make('fly', '#f3c23a'), Y = '#f3c23a', YL = '#fbe08a', YD = '#c8921e', HN = '#a8781e', EY = '!#ff8a2a';
  k.legs(1.0, -1.0, 0.55, 1.6, { w: 0.5, thigh: YL, shin: YD, foot: '#6a4a1a', amp: 18 });
  k.b(-0.1, 1.5, 0, 3.2, 1.6, 1.9, YL, { t: [['-x', 0.85, 0.85], ['+y', 0.92, 0.8]] });                               // fleece
  [[0.9, 3.0, 0.5], [0, 3.05, -0.5], [-0.9, 2.95, 0.4], [0.5, 3.0, -0.6], [-0.5, 2.95, 0.6]].forEach(([x, y, z], i) => k.b(x, y, z, 0.75, 0.35, 0.75, i % 2 ? Y : YL)); // curls on top
  [[0.6, 2.2], [-0.4, 2.0], [-1.1, 2.3]].forEach(([x, y]) => k.m(x, y, 0.98, 0.7, 0.6, 0.12, Y));                    // curls on the flanks
  const h = k.part({ role: 'head', at: [1.6, 2.6, 0] });
  k.b(2.0, 2.1, 0, 1.0, 1.05, 0.95, Y, { p: h, t: ['+x', 0.8, 0.8], on: [...k.eyes(EY, 0.55, 0.8, 0.08, 0.24, 0.6), ['F', 0.3, 0.7, 0.05, 0.25, YD]] });
  for (const s2 of [1, -1]) {                                                                                         // curled ram horns
    k.b(1.75, 2.85, s2 * 0.6, 0.5, 0.5, 0.5, HN, { p: h, on: [['T', 0.2, 0.8, 0.2, 0.8, '#c89a3a']] });
    k.b(1.45, 2.35, s2 * 0.85, 0.45, 0.6, 0.4, HN, { p: h, r: [['z', 30]] });
    k.b(1.75, 2.05, s2 * 0.88, 0.35, 0.35, 0.35, HN, { p: h });
  }
  k.wings([0.3, 2.7, 0.75], { arm: YD, cover: Y, mid: YL, tip: '#fff4c0', up: 24, kink: 14, l1: 1.6, l2: 1.3, plume: 2.2, amp: 18, n: 5 });
  return k.done();
}

/* ── Ngựa Gióng: the iron horse breathing fire, armour plates, a red saddle, a flame mane and tail ── */
function ngua_giong() {
  const k = make('walk', '#6a737f'), I = '#6a737f', ID = '#454c56', IL = '#9aa3ae', RD = '#b8281e', GO = '#e8b832', EY = '!#ff8a2a';
  k.legs(1.5, -1.5, 0.6, 3.0, { w: 0.62, thigh: I, shin: ID, foot: '#2a2e34', cuff: RD, amp: 24 });
  const plates = [0.15, 0.4, 0.65].map(u => ['S', u, u + 0.03, 0.2, 1, ID]).concat([['S', 0, 1, 0.15, 0.2, IL], ['T', 0, 1, 0.1, 0.14, IL], ['T', 0, 1, 0.86, 0.9, IL]]);
  k.b(0, 2.9, 0, 3.9, 1.5, 1.55, I, { t: [['-x', 0.9, 0.9], ['+y', 0.95, 0.85]], on: plates });
  k.b(-0.2, 4.4, 0, 1.6, 0.25, 1.7, RD, { on: [['T', 0, 1, 0, 0.1, GO], ['T', 0, 1, 0.9, 1, GO]] });                  // saddle
  k.m(-0.2, 3.5, 0.82, 1.4, 0.9, 0.08, RD, { on: [['L', 0, 1, 0, 0.15, GO]] });
  k.b(1.75, 3.7, 0, 0.9, 1.9, 0.9, I, { r: [['z', -28, [1.75, 3.7, 0]]], on: [['S', 0, 1, 0.3, 0.36, ID], ['S', 0, 1, 0.62, 0.68, ID]] }); // armoured neck
  const h = k.part({ role: 'head', at: [2.5, 5.1, 0] });
  k.b(2.85, 4.85, 0, 1.4, 0.85, 0.85, I, { p: h, t: ['+x', 0.8, 0.85], on: [...k.eyes(EY, 0.5, 0.78, 0.08, 0.24, 0.55), ['T', 0.1, 0.9, 0.35, 0.65, IL], ['F', 0.25, 0.75, 0.1, 0.3, ID]] });
  k.m(2.4, 5.65, 0.28, 0.3, 0.45, 0.2, I, { p: h, t: ['+y', 0.4, 0.4] });                                            // ears
  k.flame(3.9, 4.7, 0, 0.75, h);                                                                                      // fire from the nostrils
  for (const [x, y, hh, lean] of [[1.9, 5.3, 1.1, 40], [1.6, 4.8, 1.0, 50], [1.3, 4.3, 0.9, 60]]) {                  // the flame mane
    k.spike(x, y, 0, 0.5, hh, '!#ff5a1a', lean, 0, { d: 0.55 });
    k.spike(x - 0.1, y - 0.1, 0, 0.35, hh * 0.7, '!#ffc04a', lean, 0, { d: 0.6 });
  }
  const t = k.part({ role: 'tail', at: [-2.0, 3.9, 0], ax: [0, 1, 0], amp: 12, f: 0.7 });
  k.flame(-2.4, 3.3, 0, 1.2, t);                                                                                      // the flame tail
  return k.done();
}

/* ── Cá Chép Hóa Rồng: the golden carp becoming a dragon: red fins, whiskers, little horns ── */
function ca_chep_hoa_rong() {
  const k = make('swim', '#f0902a'), O = '#f0962a', OL = '#fbc860', OD = '#c8681e', RF = '#e8402a', RF2 = '#f87a3a', WH = '#fff0c0', EY = '#1d1d1d';
  const scales = [0.2, 0.35, 0.5, 0.65].flatMap((u, i) => [['S', u, u + 0.07, 0.4 + (i % 2) * 0.15, 0.55 + (i % 2) * 0.15, OD], ['T', u, u + 0.07, 0.25 + (i % 2) * 0.3, 0.4 + (i % 2) * 0.3, OD]]);
  k.b(0, 0.6, 0, 3.6, 2.0, 2.0, O, { t: [['-x', 0.6, 0.65], ['+x', 0.85, 0.85]], on: [...scales, ['D', 0, 1, 0, 1, OL], ['S', 0, 1, 0, 0.25, OL]] });
  k.b(2.0, 0.8, 0, 1.3, 1.6, 1.7, O, { t: ['+x', 0.75, 0.8], on: [['F', 0.3, 0.7, 0.15, 0.3, '#a83a1e'], ['S', 0.1, 0.3, 0.55, 0.8, '#ffffff'], ['S', 0.15, 0.25, 0.58, 0.75, EY]] }); // head: mouth, eyes
  k.m(2.9, 0.95, 0.4, 0.1, 0.1, 1.6, WH, { r: [['y', -35], ['z', -12]] });                                           // long whiskers
  k.m(1.9, 2.3, 0.35, 0.22, 0.75, 0.22, WH, { t: ['+y', 0.3, 0.3], r: [['z', 30]] });                                  // little horns
  k.b(-0.1, 2.5, 0, 2.4, 0.85, 0.24, RF, { t: ['+y', 0.55, 1, -0.35, 0], on: [['S', 0, 1, 0.8, 1, RF2]] });           // one tall red dorsal fin
  const fins = [1, -1].map(s2 => k.part({ role: 'fin', at: [1.2, 0.9, s2 * 0.95], ax: [1, 0, 0], amp: s2 * 14, f: 1 }));
  k.m(1.0, 0.7, 1.35, 0.9, 0.12, 0.8, RF, { p: fins, r: [['x', 25]] });                                               // red side fins
  const t = k.part({ role: 'tail', at: [-1.8, 1.6, 0], ax: [0, 1, 0], amp: 18, f: 1 });
  k.b(-2.2, 1.1, 0, 0.9, 1.0, 0.9, O, { p: t, t: ['-x', 0.6, 0.6] });
  k.b(-3.1, 0.5, 0, 1.4, 2.3, 0.14, RF, { p: t, t: ['-x', 1, 1.5], on: [['S', 0, 1, 0.45, 0.55, RF2]] });            // the red tail fan
  return k.done();
}

/* ── shared bodies for the rares ── */
/** A horse or deer: barrel, slim legs, a neck reaching up, a long head; returns the head part. */
function horseBody(k, { col, belly = col, leg = col, hoof, mane, len = 3.6, legW = 0.5, hip = 2.8, eye }) {
  k.legs(len * 0.37, -len * 0.37, 0.48, hip, { w: legW, thigh: col, shin: leg, foot: hoof, amp: 22 });
  k.b(0, hip - 0.1, 0, len, 1.35, 1.35, col, { t: [['-x', 0.9, 0.9], ['+y', 0.95, 0.85]], on: [['S', 0, 1, 0, 0.25, belly], ['D', 0, 1, 0, 1, belly]] });
  k.b(len * 0.5, hip + 0.6, 0, 0.75, 1.8, 0.75, col, { r: [['z', -26, [len * 0.5, hip + 0.6, 0]]] });
  const h = k.part({ role: 'head', at: [len * 0.62, hip + 2.0, 0] });
  k.b(len * 0.72, hip + 1.75, 0, 1.25, 0.75, 0.78, col, { p: h, t: ['+x', 0.75, 0.8], on: [...k.eyes(eye, 0.5, 0.78, 0.08, 0.24, 0.5), ['F', 0.3, 0.7, 0.05, 0.25, '#3a2a1a']] });
  k.m(len * 0.6, hip + 2.45, 0.25, 0.3, 0.4, 0.18, col, { p: h, t: ['+y', 0.4, 0.4] });
  if (mane) for (const [dx, dy, hh, lean] of [[0.35, 2.3, 0.9, 40], [0.1, 1.8, 0.85, 50], [-0.15, 1.3, 0.8, 60]]) k.spike(len * 0.5 + dx, hip + dy - 0.4, 0, 0.45, hh, mane, lean, 0, { d: 0.5 });
  return h;
}
/** A lion: barrel, a mane round the shoulders, a big head; returns the head part. */
function lionBody(k, { col, belly = col, mane, mane2 = mane, claw = '#fff0d0', eye, len = 3.8 }) {
  k.legs(len * 0.38, -len * 0.34, 0.6, 2.0, { w: 0.72, thigh: col, shin: col, foot: col, claw, amp: 22 });
  k.b(-0.1, 1.9, 0, len, 1.45, 1.6, col, { t: [['-x', 0.88, 0.88], ['+y', 0.95, 0.85]], on: [['S', 0, 1, 0, 0.25, belly]] });
  if (mane) {
    k.b(len * 0.4, 1.7, 0, 1.4, 2.6, 2.5, mane, { t: [['+y', 0.85, 0.85], ['-y', 0.85, 0.85]], on: [['S', 0, 1, 0.3, 0.38, mane2], ['S', 0, 1, 0.6, 0.68, mane2]] });
    for (const [y, z, lean, out] of [[3.9, 0.8, 40, 40], [3.9, -0.8, 40, -40], [4.1, 0, 55, 0]]) k.spike(len * 0.32, y, z, 0.6, 0.9, mane2, lean, out);
  }
  const h = k.part({ role: 'head', at: [len * 0.6, 2.9, 0] });
  k.b(len * 0.7, 2.25, 0, 1.15, 1.25, 1.35, col, { p: h, t: ['+x', 0.88, 0.85], on: k.eyes(eye, 0.55, 0.8, 0.08, 0.24, 0.6) });
  k.b(len * 0.7 + 0.8, 2.4, 0, 0.6, 0.6, 0.95, col, { p: h, on: [['F', 0.3, 0.7, 0.55, 0.95, '#3a2214']] });
  return h;
}
const tailTuft = (k, x, y, col, tuft) => {
  const t = k.part({ role: 'tail', at: [x, y, 0], ax: [0, 1, 0], amp: 14, f: 0.7 });
  const e = chain(k, [x, y], 0, [[1.1, 0.26, 150, col], [1.0, 0.24, 100, col]], t);
  k.b(e[0], e[1] - 0.2, 0, 0.6, 0.7, 0.6, tuft, { p: t, t: ['+y', 0.6, 0.6] });
  return t;
};

/* ── Giải Trãi: the golden one-horned beast of justice, an orange mane ── */
function giai_trai() {
  const k = make('walk', '#d8b070'), C = '#dcb474', CL = '#f0d8a0', MN = '#e0782a', HN = '#4a3a2a', EY = '!#ffcf3a';
  const h = horseBody(k, { col: C, belly: CL, hoof: '#5a3a1a', mane: MN, eye: EY });
  k.b(2.55, 5.05, 0, 0.22, 1.3, 0.22, HN, { p: h, t: ['+y', 0.2, 0.2], r: [['z', -30]] });                                // the single horn
  tailTuft(k, -1.8, 3.1, C, MN);
  return k.done();
}

/* ── Nhân Sư: the sphinx, a lion's golden body under a striped royal headdress ── */
function nhan_su() {
  const k = make('walk', '#d9b77a'), G = '#dcb87a', GL = '#f0d8a8', BL = '#2f5fc0', GO = '#e8b832', SK = '#c8945a', EY = '!#4af0ff';
  const h = lionBody(k, { col: G, belly: GL, eye: EY });
  const stripes = [0.1, 0.3, 0.5, 0.7, 0.9].map(v => ['S', 0, 1, v, v + 0.1, GO]);
  k.b(2.55, 2.2, 0, 1.0, 1.9, 1.9, BL, { p: h, t: [['+y', 0.75, 0.6], ['-y', 1.25, 1.1]], on: stripes });                 // the headdress falling to the shoulders
  k.b(2.6, 4.0, 0, 1.0, 0.3, 1.1, GO, { p: h });
  k.b(3.0, 4.1, 0, 0.22, 0.55, 0.22, GO, { p: h, on: [['F', 0, 1, 0.4, 0.8, '!#4af0ff']] });                              // the cobra on the brow
  k.b(3.35, 2.4, 0, 0.32, 1.3, 1.0, SK, { p: h, on: [...k.eyes(EY, 0.55, 0.72, 0.12, 0.24, 0.6), ['F', 0.35, 0.65, 0.2, 0.3, '#6a3a2a']] }); // a human face
  k.b(3.4, 1.8, 0, 0.3, 0.6, 0.3, BL, { p: h, on: [['F', 0, 1, 0.3, 0.4, GO], ['F', 0, 1, 0.6, 0.7, GO]] });              // the braided beard
  tailTuft(k, -2.0, 3.0, G, GO);
  return k.done();
}

/* ── Thanh Sư: the green lion, a darker mane, gold eyes, roaring ── */
function thanh_su() {
  const k = make('walk', '#3fae6a'), G = '#46b06c', GL = '#8ad8a0', MN = '#1f7a48', MN2 = '#2f9058', EY = '!#ffd23a';
  const h = lionBody(k, { col: G, belly: GL, mane: MN, mane2: MN2, eye: EY });
  k.b(3.45, 2.0, 0, 0.75, 0.32, 0.85, '#7a1f1f', { p: h });                                                              // roaring mouth
  k.m(3.75, 1.9, 0.3, 0.16, 0.4, 0.14, '#fff6e0', { p: h, t: ['-y', 0.2, 0.2] });
  k.m(2.4, 3.5, 0.55, 0.4, 0.4, 0.35, G, { p: h, on: [['F', 0.2, 0.8, 0.2, 0.8, MN]] });                                  // ears
  tailTuft(k, -2.0, 3.0, G, MN);
  return k.done();
}

/* ── Salamander: the fire lizard, low and long, flames along its back and tail ── */
function salamander() {
  const k = make('walk', '#e8501e'), R = '#e8501e', RD = '#a8281e', BE = '#f8b04a', LA = '!#ffd84a', EY = '!#ffe04a';
  k.legs(1.4, -1.2, 1.15, 0.9, { w: 0.55, thigh: R, shin: R, foot: RD, claw: '#3a1a10', amp: 26 });
  k.b(0, 0.6, 0, 3.6, 1.0, 1.7, R, { t: [['-x', 0.7, 0.7], ['+y', 0.95, 0.8]], on: [['D', 0, 1, 0, 1, BE], ['S', 0, 1, 0, 0.25, BE], ['T', 0.1, 0.25, 0.3, 0.45, LA], ['T', 0.45, 0.6, 0.55, 0.7, LA], ['T', 0.75, 0.88, 0.3, 0.45, LA], ['S', 0.3, 0.42, 0.5, 0.7, RD]] });
  const h = k.part({ role: 'head', at: [1.9, 1.2, 0] });
  k.b(2.4, 0.7, 0, 1.4, 0.8, 1.3, R, { p: h, t: ['+x', 0.7, 0.75], on: [...k.eyes(EY, 0.55, 0.85, 0.06, 0.22, 0.5), ['T', 0.2, 0.8, 0.3, 0.7, RD]] });
  k.flame(3.4, 0.8, 0, 0.6, h);                                                                                          // breathing flame
  for (const x of [1.1, 0.3, -0.5, -1.3]) k.flame(x, 1.45, 0, 0.75);                                                     // flames along the back
  const t = k.part({ role: 'tail', at: [-1.8, 1.0, 0], ax: [0, 1, 0], amp: 16, f: 0.8 });
  const e = chain(k, [-1.8, 1.0], 0, [[1.3, 0.75, 185, R], [1.2, 0.55, 175, R], [1.0, 0.4, 165, R]], t);
  k.flame(e[0], e[1] - 0.2, 0, 0.8, t);
  return k.done();
}

/* ── Bạch Lộc: the white deer with golden antlers ── */
function bach_loc() {
  const k = make('walk', '#f4f4f0'), W = '#f6f5f0', WS = '#d8d4c6', AN = '#e8b84a', AD = '#b8862a', EY = '!#7af0ff', HIP = 2.5;
  const h = horseBody(k, { col: W, belly: WS, hoof: AD, eye: EY, len: 3.4, legW: 0.62, hip: HIP });
  const top = HIP + 2.45;                                                                                                // the crown of the head
  for (const s2 of [1, -1]) {                                                                                             // two thick branching golden antlers, 3 tines each, wide apart
    k.b(2.15, top - 0.1, s2 * 0.3, 0.3, 1.5, 0.3, AN, { p: h, r: [['z', 12], ['x', -s2 * 24]] });                         // main beam
    k.b(1.75, top + 1.3, s2 * 0.8, 0.26, 1.1, 0.26, AN, { p: h, r: [['z', 40], ['x', -s2 * 26]] });                       // fork back
    k.b(2.5, top + 1.3, s2 * 0.75, 0.26, 1.0, 0.26, AN, { p: h, r: [['z', -22], ['x', -s2 * 30]] });                      // fork front
    k.b(2.1, top + 0.7, s2 * 1.05, 0.22, 0.8, 0.22, AD, { p: h, r: [['x', -s2 * 62]] });                                  // brow tine
    k.b(2.05, top - 0.15, s2 * 0.3, 0.46, 0.22, 0.46, AD, { p: h });                                                      // darker base
  }
  k.b(len3(0.32), HIP + 0.55, 0, 1.1, 0.9, 1.5, '#f2f0e6', { on: [['S', 0, 1, 0.2, 0.8, WS]] });                         // pale chest ruff
  k.b(0.9, HIP + 1.2, 0, 1.2, 0.18, 1.1, AN, { on: [['T', 0, 1, 0.25, 0.75, AD]] });                                      // golden saddle stripe along the back
  for (const [x, y] of [[-0.8, 0.4], [0.1, 0.55], [0.95, 0.3]]) k.m(x, HIP + y, 0.69, 0.5, 0.42, 0.07, AN);              // golden flank spots
  k.b(-1.85, HIP + 0.4, 0, 0.5, 0.6, 0.5, W, { t: ['+y', 0.7, 0.7] });                                                    // white scut
  return k.done();
}
const len3 = f => 3.4 * f;

/* ── Cá Ông: the whale of the south sea, blue above, a pale grooved throat, a spout of water ── */
function ca_ong() {
  const k = make('swim', '#4a6a8a'), B = '#3f6a98', BD = '#2a4a70', BE = '#e3ecf3', GR = '#b8c8d8', WA = '!#bfefff';
  k.b(0.4, 0.5, 0, 5.4, 2.4, 2.6, B, { t: [['-x', 0.5, 0.55], ['+x', 0.9, 0.9]], on: [['D', 0, 1, 0, 1, BE], ['S', 0.35, 1, 0, 0.3, BE], ...[0.08, 0.18].map(v => ['S', 0.5, 1, v, v + 0.03, GR]), ['T', 0, 1, 0.42, 0.58, BD], ['S', 0.72, 0.93, 0.42, 0.72, BE], ['S', 0.8, 0.86, 0.5, 0.64, '#16181f'], ['T', 0.62, 0.95, 0.15, 0.4, '#cdbf9a'], ['T', 0.2, 0.42, 0.62, 0.85, '#cdbf9a'], ['S', 0.45, 0.62, 0.62, 0.9, BD], ['S', 0.1, 0.3, 0.4, 0.6, GR], ['F', 0, 1, 0.1, 0.45, BE]] });
  const fins = [1, -1].map(s2 => k.part({ role: 'fin', at: [2.0, 0.9, s2 * 1.3], ax: [1, 0, 0], amp: s2 * 10, f: 0.7 }));
  k.m(1.8, 0.7, 1.9, 1.3, 0.16, 1.3, B, { p: fins, r: [['x', 20]], on: [['D', 0, 1, 0, 1, BE], ['T', 0.55, 1, 0.5, 1, BD]] });
  k.b(-0.2, 2.8, 0, 0.8, 0.5, 0.2, BD, { t: ['+y', 0.3, 1, -0.3, 0] });                                                    // small dorsal fin
  k.b(1.0, 2.85, 0, 0.5, 0.3, 0.5, '#cdbf9a', { t: ['+y', 0.7, 0.7] });                                                  // a crust of barnacles on the head
  k.b(2.2, 2.9, 0, 0.3, 1.2, 0.3, WA, { t: ['+y', 2.5, 2.5] });                                                           // the spout
  const t = k.part({ role: 'tail', at: [-2.3, 1.5, 0], ax: [0, 0, 1], amp: 10, f: 0.7 });
  k.b(-3.0, 1.1, 0, 1.6, 0.9, 1.0, B, { p: t, t: ['-x', 0.6, 0.6] });
  k.b(-4.2, 1.45, 0, 1.2, 0.2, 3.2, B, { p: t, t: ['-x', 1, 1.2], on: [['T', 0, 1, 0.45, 0.55, BD], ['D', 0, 1, 0, 1, BE]] }); // flukes
  return k.done();
}

/**
 * An upright brute seen from the duel's camera (high, from the side): its arms hang from the shoulders turned `out`
 * degrees away from the body, so from above it is a broad cross (shoulders, arms, fists), not a column. `draw(p, s)`
 * adds the boxes of one arm (the left one, +z; `m` mirrors it), each turned out about the shoulder [x, y, z].
 */
function outArms(k, [x, y, z], { out = 22, amp = 12 }, draw) {
  const p = [1, -1].map(s => k.part({ role: 'leg', at: [x, y, s * z], amp, ph: s > 0 ? Math.PI : 0, front: true, arm: true }));
  const r = (extra = []) => [...extra, ['x', -out, [x, y, z]]];
  draw(p, r);
  return p;
}

/* ── Golem: a hulking mossy stone giant, boulder shoulders over a small sunk head, long arms with huge fists hung out wide, glowing runes ── */
function golem() {
  const k = make('walk', '#7a776b'), S = '#7e7a6c', S2 = '#5f5b4f', S3 = '#36332c', MO = '#3f7024', M2 = '#558e30', RU = '!#4dffb4';
  // a square rune ring painted in a face rectangle (across a0..a1, up b0..b1)
  const rune = (f, a0, a1, b0, b1) => { const ta = (a1 - a0) * 0.22, tb = (b1 - b0) * 0.22; return [[f, a0, a1, b1 - tb, b1, RU], [f, a0, a1, b0, b0 + tb, RU], [f, a0, a0 + ta, b0, b1, RU], [f, a1 - ta, a1, b0, b1, RU]]; };
  const crack = (f, a, b0, b1) => [f, a, a + 0.05, b0, b1, S3];
  outArms(k, [0.2, 5.0, 2.2], { out: 16, amp: 12 }, (p, r) => {
    k.m(0.2, 4.0, 2.75, 2.6, 2.1, 2.5, S, { p, r: r(), t: ['+y', 0.8, 0.8], on: [['T', 0.05, 0.6, 0.1, 0.65, MO], ['T', 0.45, 0.95, 0.45, 0.95, MO], ['T', 0.3, 0.55, 0.55, 0.8, M2], ...rune('S', 0.25, 0.75, 0.25, 0.75), crack('S', 0.12, 0, 0.6), crack('F', 0.7, 0.1, 0.8)] }); // boulder shoulder, moss on top
    k.m(0.0, 6.1, 2.6, 1.3, 0.35, 1.2, M2, { p, r: r() });                                                                                // a tuft of moss on it
    k.m(0.3, 2.6, 2.9, 1.5, 1.6, 1.4, S2, { p, r: r(), on: [crack('S', 0.5, 0.2, 1)] });                                                  // upper arm
    k.m(0.45, 1.15, 3.0, 1.9, 1.6, 1.8, S, { p, r: r(), t: ['-y', 0.85, 0.85], on: [['T', 0, 0.5, 0, 1, MO], ['S', 0.3, 0.7, 0.35, 0.55, RU], crack('S', 0.85, 0.1, 0.9)] }); // rocky forearm
    k.m(0.6, 0.0, 3.0, 2.2, 1.25, 2.1, S2, { p, r: r(), t: ['+y', 0.9, 0.9], on: [['F', 0.08, 0.92, 0.2, 0.28, S3], ['F', 0.08, 0.92, 0.55, 0.63, S3], ['S', 0.7, 0.76, 0, 1, S3], ['S', 0.4, 0.46, 0, 1, S3]] }); // huge fist, knuckles
  });
  const leg = [1, -1].map(s => k.part({ role: 'leg', at: [-0.3, 2.2, s * 1.3], amp: 14, ph: s > 0 ? 0 : Math.PI, front: false }));
  k.m(-0.3, 0.9, 1.35, 1.8, 1.5, 1.7, S2, { p: leg, t: ['-y', 0.9, 0.9], on: [['S', 0.2, 0.6, 0.3, 0.6, MO]] });                          // thigh
  k.m(-0.1, 0, 1.45, 2.2, 1.05, 2.0, S, { p: leg, t: ['+y', 0.85, 0.85], on: [['F', 0.3, 0.36, 0, 0.8, S3], ['F', 0.64, 0.7, 0, 0.8, S3]] }); // stone foot
  k.b(-0.3, 1.9, 0, 1.9, 1.1, 2.8, S3);                                                                                                     // hips
  k.b(0.1, 2.8, 0, 2.7, 2.3, 4.0, S2, { t: ['-y', 0.72, 0.62], on: [['S', 0.15, 0.55, 0.35, 0.75, MO]] });                                   // belly and back
  k.m(0.85, 3.7, 0.85, 1.4, 1.5, 1.6, S, { t: ['-y', 0.8, 0.8], on: [...rune('F', 0.25, 0.75, 0.3, 0.75), crack('T', 0.3, 0.2, 0.8)] });   // two chest plates, a rune on each
  k.b(-0.4, 5.0, 0, 2.3, 0.8, 3.4, S2, { t: ['+y', 0.8, 0.8], on: [['T', 0.05, 0.6, 0.1, 0.55, MO], ['T', 0.4, 0.95, 0.45, 0.9, MO]] });                                    // a mossy hump between the shoulders
  k.b(-0.6, 5.8, 0.4, 1.2, 0.3, 1.3, M2);
  // the head: small, sunk between the shoulders and thrust forward, a jutting brow over glowing eyes
  const h = k.part({ role: 'head', at: [1.0, 4.8, 0], amp: 3 });
  k.b(1.7, 4.1, 0, 2.0, 1.6, 2.0, S, { p: h, t: ['+y', 0.85, 0.85], on: [...k.eyes(RU, 0.38, 0.62, 0.08, 0.32, 0.55), ['F', 0.25, 0.75, 0.08, 0.2, S3], ['T', 0.1, 0.5, 0.2, 0.6, MO]] });
  k.b(1.95, 5.15, 0, 1.4, 0.4, 2.0, S2, { p: h, t: ['+x', 0.9, 0.9] });                                                                     // brow ridge
  k.b(1.3, 5.6, -0.2, 0.9, 0.3, 1.0, M2, { p: h });                                                                                         // moss on its crown
  k.b(1.85, 3.8, 0, 1.5, 0.45, 1.5, S2, { p: h });                                                                                          // jaw
  return { ...k.done(), turn: UPRIGHT_TURN };
}

/* ── Yeti: a big shaggy white ape, long arms hung out wide with blue-grey claws, a blue-grey face roaring, ice shards on its back and shoulders ── */
function yeti() {
  const k = make('walk', '#eef4fa'), W = '#eaf3fb', W2 = '#bcd2e6', SK = '#6f8fb0', SD = '#465f7e', ICE = '!#62d8ff', IC2 = '!#a5ecff', EYE = '!#d8f8ff', MOUTH = '#4a1c2a', FANG = '#ffffff';
  // a shard of ice leaning `lean` back and `out` to the side (degrees), on `p` and turned with it (`r`)
  const shard = (x, y, z, w, h, col, lean, out, o = {}) => k.m(x, y, z, w, h, w, col, { t: ['+y', 0.12, 0.12], p: o.p, r: [['z', lean, [x, y, z]], ['x', -out, [x, y, z]], ...(o.r || [])] });
  outArms(k, [0.1, 4.8, 2.0], { out: 30, amp: 14 }, (p, r) => {
    k.m(0.1, 3.6, 2.45, 2.1, 2.0, 2.0, W, { p, r: r(), t: ['+y', 0.75, 0.75], on: [['S', 0, 1, 0, 0.2, W2]] });                   // shaggy shoulder
    k.m(0.3, 2.2, 2.65, 1.6, 1.7, 1.5, W, { p, r: r(), on: [['S', 0, 1, 0, 0.25, W2], ['B', 0, 1, 0, 0.3, W2]] });                   // upper arm
    k.m(0.2, 1.7, 3.35, 0.9, 1.2, 0.5, W2, { p, r: r(), t: ['-y', 0.3, 0.6] });                                                       // a hank of fur hanging from it
    k.m(0.5, 0.85, 2.7, 1.6, 1.5, 1.5, W, { p, r: r(), t: ['-y', 0.85, 0.85], on: [['S', 0, 1, 0, 0.3, W2]] });                      // forearm
    k.m(0.75, 0.05, 2.7, 1.7, 0.9, 1.6, SK, { p, r: r(), t: ['+y', 0.9, 0.9], on: [['F', 0.06, 0.26, 0, 0.55, FANG], ['F', 0.4, 0.6, 0, 0.55, FANG], ['F', 0.74, 0.94, 0, 0.55, FANG], ['T', 0, 1, 0.75, 1, SD]] }); // big hand, white claws
    shard(-0.1, 5.2, 2.5, 0.6, 1.6, ICE, 18, 28, { p, r: r() });                                                                    // ice on the shoulder
    shard(0.6, 5.0, 2.9, 0.45, 1.1, IC2, -12, 46, { p, r: r() });
    shard(-0.6, 4.8, 2.9, 0.45, 1.0, IC2, 34, 40, { p, r: r() });
  });
  const leg = [1, -1].map(s => k.part({ role: 'leg', at: [-0.2, 2.1, s * 1.1], amp: 16, ph: s > 0 ? 0 : Math.PI, front: false }));
  k.m(-0.2, 0.55, 1.15, 1.7, 1.7, 1.6, W, { p: leg, t: ['-y', 0.85, 0.9], on: [['S', 0, 1, 0, 0.25, W2]] });                         // thigh
  k.m(0.1, 0, 1.2, 2.1, 0.6, 1.6, SK, { p: leg, t: ['+y', 0.8, 0.85], on: [['F', 0.08, 0.26, 0, 0.5, FANG], ['F', 0.41, 0.59, 0, 0.5, FANG], ['F', 0.74, 0.92, 0, 0.5, FANG]] }); // foot
  k.b(-0.3, 1.8, 0, 1.9, 1.1, 2.7, W2);                                                                                                // hips
  k.b(0.1, 2.6, 0, 2.6, 2.3, 3.6, W, { t: ['-y', 0.75, 0.65], on: [['F', 0.18, 0.82, 0.2, 0.85, SK], ['F', 0.48, 0.52, 0.2, 0.85, SD], ['F', 0.2, 0.8, 0.5, 0.55, SD]] }); // chest, the bare blue-grey breast
  k.b(-0.4, 4.6, 0, 2.3, 0.9, 3.7, W, { t: ['+y', 0.8, 0.85] });                                                                       // the hunched back
  shard(-1.2, 4.7, 0.6, 0.6, 1.6, ICE, 36, 18);                                                                                       // ice shards down its back, behind where a rider sits
  k.spike(-1.6, 4.3, 0, 0.6, 1.4, IC2, 58);
  // the head, thrust forward from the hump: a white hood of fur, a blue-grey face with ice-blue eyes and a roaring open mouth
  const h = k.part({ role: 'head', at: [0.9, 4.6, 0], amp: 4 }), up = [['z', 20, [0.9, 4.2, 0]]]; // (its face raised to the sky, roaring: seen from above)
  k.b(1.2, 3.9, 0, 2.0, 2.1, 2.2, W, { p: h, r: up, t: ['+y', 0.75, 0.8] });                                                                  // hood of fur
  k.b(2.15, 4.55, 0, 0.6, 1.3, 1.9, SK, { p: h, r: up, on: [['F', 0.08, 0.42, 0.42, 0.78, EYE], ['F', 0.58, 0.92, 0.42, 0.78, EYE], ['F', 0.16, 0.32, 0.5, 0.68, SD], ['F', 0.68, 0.84, 0.5, 0.68, SD], ['S', 0.45, 1, 0.42, 0.78, EYE]] }); // face, glowing eyes
  k.b(2.35, 5.65, 0, 0.8, 0.45, 2.1, W, { p: h, r: up, t: ['+x', 0.8, 0.9] });                                                                // shaggy brow
  k.b(2.6, 4.15, 0, 0.85, 0.55, 1.4, SK, { p: h, r: up, on: [['F', 0.3, 0.7, 0.5, 0.9, SD], ['D', 0, 1, 0, 1, MOUTH]] });                    // upper jaw and nose
  k.b(2.5, 3.6, 0, 0.8, 0.55, 1.25, MOUTH, { p: h, r: up });                                                                                  // the open mouth
  k.m(2.88, 3.75, 0.45, 0.18, 0.42, 0.18, FANG, { p: h, r: up, t: ['-y', 0.3, 0.3] });                                                        // fangs
  k.b(2.4, 3.15, 0, 1.1, 0.45, 1.4, SK, { p: h, r: [['z', -12, [1.9, 3.6, 0]], ...up], on: [['T', 0.45, 1, 0.1, 0.9, MOUTH]] });             // the dropped lower jaw
  k.m(3.05, 3.6, 0.4, 0.16, 0.34, 0.16, FANG, { p: h, r: [['z', -12, [1.9, 3.6, 0]], ...up] });                                              // and its fangs
  k.m(1.9, 3.7, 1.0, 1.0, 1.6, 0.55, W, { p: h, r: up, t: ['-y', 0.45, 0.5] });                                                              // shaggy cheeks hanging down
  return { ...k.done(), turn: UPRIGHT_TURN };
}

/* ── Minotaur: a dark bull-headed brute, horns spread wide, glowing eyes, bronze spiked pauldrons, a gold buckle, fists hung out wide ── */
function minotaur() {
  const k = make('walk', '#6b4530'), F = '#6e4731', FD = '#3f281b', MZ = '#8a6448', BZ = '#9c6428', GD = '#ffcf4a', LE = '#6a3420', BO = '#f2e2b8', HV = '#1e1612', EY = '!#ffb52e';
  outArms(k, [0.1, 4.9, 2.1], { out: 24, amp: 14 }, (p, r) => {
    k.m(0.1, 3.7, 2.5, 1.8, 1.7, 1.7, F, { p, r: r(), t: ['+y', 0.85, 0.85] });                                                       // shoulder
    k.m(0.0, 4.9, 2.55, 1.9, 0.75, 1.9, BZ, { p, r: r(), t: ['+y', 0.7, 0.7], on: [['S', 0, 1, 0, 0.25, GD], ['F', 0, 1, 0, 0.25, GD], ['B', 0, 1, 0, 0.25, GD], ['T', 0.35, 0.65, 0.35, 0.65, GD]] }); // bronze pauldron
    k.m(0.3, 5.4, 2.85, 0.45, 0.9, 0.45, BO, { p, r: r([['x', -20, [0.3, 5.4, 2.85]]]), t: ['+y', 0.12, 0.12] });                       // its spikes
    k.m(-0.45, 5.4, 2.75, 0.4, 0.75, 0.4, BO, { p, r: r([['z', 14, [-0.45, 5.4, 2.75]], ['x', -14, [-0.45, 5.4, 2.75]]]), t: ['+y', 0.12, 0.12] });
    k.m(0.35, 2.35, 2.7, 1.5, 1.45, 1.45, BZ, { p, r: r(), on: [['S', 0, 1, 0, 0.18, GD], ['F', 0, 1, 0, 0.18, GD], ['S', 0, 1, 0.82, 1, GD], ['F', 0, 1, 0.82, 1, GD]] }); // bracer
    k.m(0.6, 1.05, 2.75, 1.75, 1.35, 1.65, FD, { p, r: r(), t: ['-y', 0.9, 0.9], on: [['F', 0.28, 0.34, 0, 0.7, F], ['F', 0.66, 0.72, 0, 0.7, F]] }); // fist
  });
  const leg = [1, -1].map(s => k.part({ role: 'leg', at: [-0.2, 2.4, s * 1.0], amp: 18, ph: s > 0 ? 0 : Math.PI, front: false }));
  k.m(-0.1, 1.25, 1.05, 1.7, 1.4, 1.5, F, { p: leg, t: ['-y', 0.75, 0.8] });                                                         // thigh
  k.m(-0.35, 0.45, 1.1, 1.1, 1.0, 1.1, FD, { p: leg, t: ['+y', 0.85, 0.85] });                                                       // shin
  k.m(0.0, 0, 1.1, 1.5, 0.55, 1.3, HV, { p: leg, t: ['+y', 0.8, 0.85], on: [['F', 0.46, 0.54, 0, 1, '#6d5d52']] });                  // cloven hoof
  k.b(-0.2, 2.2, 0, 1.9, 0.75, 2.6, LE, { on: [['S', 0, 1, 0.6, 1, GD], ['F', 0, 1, 0.6, 1, GD], ['B', 0, 1, 0.6, 1, GD]] });      // belt
  k.b(0.8, 2.15, 0, 0.35, 0.85, 1.0, GD, { on: [['F', 0.25, 0.75, 0.25, 0.75, '!#ff8a2a']] });                                     // its gold buckle
  k.b(0.7, 1.1, 0, 0.3, 1.2, 1.3, LE, { t: ['-y', 1, 0.7] });                                                                       // loin cloth
  k.b(0.1, 2.9, 0, 2.5, 2.2, 3.6, F, { t: ['-y', 0.75, 0.65], on: [['F', 0.47, 0.53, 0.1, 0.8, FD], ['F', 0.12, 0.88, 0.5, 0.56, FD], ['T', 0.1, 0.9, 0.42, 0.5, LE]] }); // chest, a strap across it
  k.b(-0.4, 4.7, 0, 2.2, 0.8, 3.1, F, { t: ['+y', 0.8, 0.75] });                                                                    // hunched back
  const h = k.part({ role: 'head', at: [0.9, 4.9, 0], amp: 4 }), up = [['z', 12, [0.9, 4.4, 0]]];
  k.b(1.35, 4.3, 0, 2.0, 1.9, 2.2, F, { p: h, r: up, t: ['+y', 0.85, 0.85], on: k.eyes(EY, 0.5, 0.74, 0.04, 0.28, 0.6) });        // bull's head
  k.b(2.55, 4.1, 0, 1.1, 1.25, 1.65, MZ, { p: h, r: up, t: ['+x', 0.9, 0.85], on: [['F', 0.15, 0.35, 0.5, 0.8, FD], ['F', 0.65, 0.85, 0.5, 0.8, FD], ['F', 0.2, 0.8, 0.1, 0.2, FD]] }); // pale muzzle, nostrils
  k.b(3.15, 3.8, 0, 0.18, 0.55, 0.7, GD, { p: h, r: up });                                                                         // the nose ring
  k.b(1.2, 6.05, 0, 1.0, 0.35, 1.1, FD, { p: h, r: up });                                                                           // a dark forelock
  k.m(1.0, 5.2, 1.25, 0.6, 0.45, 0.7, F, { p: h, r: up, t: ['+z', 0.6, 0.6] });                                                     // ears
  // horns: out to the sides, then up and forward, dark at the tips
  k.m(1.25, 5.55, 1.85, 0.85, 0.8, 2.0, BO, { p: h, r: up, t: ['+z', 0.75, 0.75, 0, 0.25] });
  k.m(1.4, 5.85, 3.05, 0.75, 1.5, 0.75, BO, { p: h, r: [['z', -22, [1.4, 5.85, 3.05]], ['x', 12, [1.4, 5.85, 3.05]], ...up], t: ['+y', 0.55, 0.55] });
  k.m(1.95, 7.2, 3.05, 0.42, 0.8, 0.42, FD, { p: h, r: [['z', -38, [1.95, 7.2, 3.05]], ...up], t: ['+y', 0.15, 0.15] });
  const t1 = k.part({ role: 'tail', at: [-1.0, 2.8, 0], ax: [0, 1, 0], amp: 18, f: 0.9 });
  const e = chain(k, [-0.9, 2.9], 0, [[1.1, 0.32, 200, F], [1, 0.28, 235, F]], t1);
  k.b(e[0] - 0.1, e[1] - 0.7, 0, 0.6, 0.9, 0.6, FD, { p: t1, t: ['-y', 0.3, 0.3] });                                               // its tuft
  return { ...k.done(), turn: UPRIGHT_TURN };
}

/* ── Bạch Hạc: the white crane, black neck and flight feathers, a red crown, long red legs trailing ── */
function bach_hac() {
  const k = make('fly', '#f6f6f2'), W = '#f6f6f2', WS = '#d9d7cc', BK = '#2a2a2e', RD = '#d8352a', BL = '#e6c878', LG = '#b8402e', PK = '#f2d4c8';
  k.b(0, 2.3, 0, 3.2, 1.25, 1.35, W, { t: [['-x', 0.7, 0.75], ['+x', 0.85, 0.85]], on: [['D', 0, 1, 0, 1, WS], ['S', 0.55, 0.95, 0.4, 0.85, PK], ['T', 0.05, 0.35, 0.2, 0.8, WS]] });
  const h = k.part({ role: 'head', at: [1.5, 3.2, 0] });
  chain(k, [1.35, 3.1], 0, [[0.9, 0.5, 50, BK], [0.9, 0.46, 20, BK]], h);                                                // the long black neck
  k.b(3.1, 3.7, 0, 0.8, 0.6, 0.62, W, { p: h, on: [...k.eyes('#16181f', 0.5, 0.78, 0.1, 0.18, 0.55), ['T', 0.1, 0.7, 0.2, 0.8, RD], ['S', 0, 0.5, 0.1, 0.4, BK]] }); // white head, red crown, black cheek
  k.b(3.75, 3.78, 0, 1.4, 0.2, 0.26, BL, { p: h, t: ['+x', 0.35, 0.4] });                                                 // long yellow bill
  k.legs(-0.6, -1.0, 0.3, 2.2, { w: 0.2, thigh: LG, shin: LG, foot: BK, amp: 4 });                                           // long red legs trailing back
  k.b(-1.9, 2.5, 0, 1.4, 0.14, 0.9, BK, { t: ['-x', 1, 1.4], on: [['T', 0, 0.3, 0.2, 0.8, '#4a4a52']] });                     // black tail feathers
  k.wings([0.4, 3.2, 0.5], { arm: WS, cover: W, mid: W, tip: BK, up: 20, kink: 12, l1: 2.5, l2: 1.8, plume: 3.0, amp: 18, n: 4 });
  return k.done();
}

/* ── Kim Ô: the golden three-legged crow of the sun, a ring of rays blazing behind it ── */
function kim_o() {
  const k = make('fly', '#f5c033'), GO = '#f5c033', GD = '#c8901e', OR = '#ff7a1e', YL = '#ffe27a', RD = '!#e02020', BK = '#3a2a1a', LG = '#e07a1a';
  k.b(0, 1.5, 0, 2.4, 1.8, 1.7, GO, { t: [['-x', 0.8, 0.85], ['+y', 0.95, 0.9]], on: [['D', 0, 1, 0, 1, GD], ['S', 0.5, 0.95, 0.3, 0.7, YL]] });
  const h = k.part({ role: 'head', at: [1.3, 2.8, 0] });
  k.b(1.9, 2.3, 0, 1.3, 1.3, 1.25, GO, { p: h, on: [...k.eyes(RD, 0.5, 0.78, 0.08, 0.22, 0.55), ['T', 0.2, 0.8, 0.2, 0.8, YL], ['F', 0.1, 0.9, 0.2, 0.4, OR]] });
  k.b(3.0, 2.55, 0, 1.1, 0.55, 0.6, BK, { p: h, t: ['+x', 0.4, 0.55] });                                                  // dark hooked bill
  k.b(1.7, 3.55, 0, 0.5, 0.7, 0.25, OR, { p: h, t: ['+y', 0.2, 0.3], r: [['z', -25]] });                                  // a flame crest
  for (const [x, z] of [[0.4, 0], [0.55, 0.5], [0.55, -0.5]]) k.b(x, 0, z, 0.22, 0.9, 0.22, LG, { on: [['F', 0, 1, 0, 0.2, BK]] }); // three legs
  k.b(0.3, 0, 0, 0.8, 0.18, 1.5, LG);                                                                                      // and their feet
  // the sun disc behind it: two squares turned half a step make an octagon, a bright core, eight rays
  const cx = -1.8, cy = 2.2, cz = 0;
  k.b(cx, cy - 1.7, cz, 0.16, 3.4, 3.4, OR);
  k.b(cx, cy - 1.7, cz, 0.16, 3.4, 3.4, OR, { r: [['x', 45, [cx, cy, cz]]] });
  k.b(cx - 0.12, cy - 1.0, cz, 0.12, 2.0, 2.0, YL, { on: [['F', 0.3, 0.7, 0.3, 0.7, '#fff3b0']] });
  for (let i = 0; i < 8; i++) k.b(cx - 0.05, cy + 1.9, cz, 0.3, 0.9, 0.3, '!#ffc23a', { t: ['+y', 0.15, 0.15], r: [['x', i * 45, [cx, cy, cz]]] });
  k.wings([0.4, 2.4, 0.5], { arm: GD, cover: GO, mid: GO, tip: OR, up: 22, kink: 12, l1: 2.5, l2: 1.8, plume: 2.8, amp: 18, n: 4 });
  return k.done();
}

export const MYTH_C = { bach_hac: bach_hac(), kim_o: kim_o(), thanh_long: thanh_long(), hoang_long: hoang_long(), huyen_vu: huyen_vu(), bach_trach: bach_trach(), ky_lan: ky_lan(), bach_ho: bach_ho(), chim_lac: chim_lac(),
  kim_nguu: kim_nguu(), nghe: nghe(), kim_quy: kim_quy(), voi_chin_nga: voi_chin_nga(), cuu_long_vang: cuu_long_vang(),
  ngua_giong: ngua_giong(), ca_chep_hoa_rong: ca_chep_hoa_rong(),
  giai_trai: giai_trai(), nhan_su: nhan_su(), thanh_su: thanh_su(), salamander: salamander(), bach_loc: bach_loc(), ca_ong: ca_ong(), golem: golem(), yeti: yeti(), minotaur: minotaur() };
