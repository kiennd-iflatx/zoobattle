/**
 * Linh Thú of world myth, second half: the shapes of fifteen beasts in the format of spirit-voxels.js (built by
 * spirit-shape.js, drawn and moved by species-spirit.js like the others). Pure data, made by a few shared builders:
 * +x is the front, y up from the ground, z to the sides. `own: true`: nothing is guessed, a box moves with the part
 * (`rig`) it was given. A colour '!#rrggbb' shines.
 */
const D = 180 / Math.PI;
/** rad: how far an upright one (arms hung out from broad shoulders) turns its chest to the card duel's camera (duel/beast.js). */
export const UPRIGHT_TURN = 1.0;
const FACE = { B: [0], F: [1], D: [2], T: [3], R: [4], L: [5], S: [4, 5] }; // back, front, down, top, right (-z), left (+z), both sides

/** A beast being built. `b` one box (centre x, bottom y, centre z), `m` the same on both sides, `part` a moving part. */
export function make(mv, c) {
  const still = { r: [], b: [] }, groups = [still], byPart = new Map();
  const k = {
    part: rig => ({ ax: [0, 0, 1], amp: 0, ph: 0, f: 1, ...rig }),
    /**
     * t: tapers; r: turns [axis, degrees, pivot?] (about the bottom's middle), in order; p: its part;
     * on: painted rectangles [face, across from, across to, up from, up to, colour] in shares of the face (front and back:
     * across = z; sides: across = x; top: across = x, up = z).
     */
    b(x, y, z, w, h, d, col, { t, r, p, on } = {}) {
      const rot = (r || []).map(([ax, deg, at]) => [ax, deg, ...(at || [x, y, z])]);
      const paint = (on || []).flatMap(([f, a0, a1, b0, b1, pc]) => FACE[f].map(i => (i < 2 ? [i, b0, b1, a0, a1, pc] : [i, a0, a1, b0, b1, pc])));
      const box = [x - w / 2, y, z - d / 2, w, h, d, col, 0, t || 0, paint];
      let G = rot.length ? null : p ? byPart.get(p) : still;
      if (!G) { G = { r: rot, b: [], rig: p }; groups.push(G); if (p && !rot.length) byPart.set(p, G); }
      G.b.push(box);
      return k;
    },
    /** On the left (+z) and mirrored on the right; `p` may be [left part, right part]. */
    m(x, y, z, w, h, d, col, o = {}) {
      const [pl, pr] = Array.isArray(o.p) ? o.p : [o.p, o.p];
      const list = o.t ? (Array.isArray(o.t[0]) ? o.t : [o.t]) : [];
      const t = list.map(([f, ka, kb, oa = 0, ob = 0]) => (f[1] === 'z' ? [(f[0] === '+' ? '-' : '+') + 'z', ka, kb, oa, ob] : [f, ka, kb, oa, -ob]));
      k.b(x, y, z, w, h, d, col, { ...o, p: pl });
      return k.b(x, y, -z, w, h, d, col, {
        ...o, p: pr, t: t.length ? t : 0,
        r: (o.r || []).map(([ax, deg, at]) => [ax, ax === 'z' ? deg : -deg, at && [at[0], at[1], -at[2]]]),
        on: (o.on || []).map(([f, a0, a1, b0, b1, c2]) => {
          const g = f === 'L' ? 'R' : f === 'R' ? 'L' : f;
          return f === 'F' || f === 'B' ? [g, 1 - a1, 1 - a0, b0, b1, c2] : f === 'T' || f === 'D' ? [g, a0, a1, 1 - b1, 1 - b0, c2] : [g, a0, a1, b0, b1, c2];
        }),
      });
    },
    /** A spike (horn, crystal, flame, fang) leaning `lean` degrees back and `out` degrees to the side. */
    spike(x, y, z, w, h, col, lean = 0, out = 0, o = {}) { return k.b(x, y, z, w, h, o.d || w, col, { t: ['+y', 0.12, 0.12], r: [['z', lean], ['x', out]], p: o.p }); },
    spikes(x, y, z, w, h, col, lean = 0, out = 0, o = {}) { return k.m(x, y, z, w, h, o.d || w, col, { t: ['+y', 0.12, 0.12], r: [['z', lean], ['x', out]], p: o.p }); },
    /** Four walking legs: front pair first. look: { w, thigh, shin, foot, claw, cuff }. */
    legs(front, hind, z, top, look) { for (const [x, f] of [[front, true], [hind, false]]) k.leg(x, z, top, f, look); return k; },
    leg(x, z, top, f, { w = 0.9, thigh, shin, foot, claw, cuff, crack, amp = 22 }) {
      const p = [1, -1].map(s => k.part({ role: 'leg', at: [x, top, s * z], amp, ph: (f ? 0 : Math.PI) + (s > 0 ? Math.PI : 0), front: f }));
      k.m(x, top * 0.44, z, w * (f ? 1.15 : 1.4), top * 0.72, w * 1.15, thigh, { t: ['-y', 0.72, 0.8], p, on: crack ? [['L', 0.4, 0.55, 0.2, 0.9, crack], ['F', 0.4, 0.6, 0.1, 0.5, crack]] : 0 });
      k.m(x - (f ? 0 : 0.12), 0.25, z, w * 0.8, top * 0.5, w * 0.8, shin, { p, on: cuff ? [['S', 0, 1, 0.45, 0.8, cuff], ['F', 0, 1, 0.45, 0.8, cuff], ['B', 0, 1, 0.45, 0.8, cuff]] : 0 });
      k.m(x + 0.2, 0, z, w * 1.4, 0.5, w * 1.2, foot, { t: ['+y', 0.8, 0.85], p, on: claw ? [['F', 0.06, 0.26, 0, 0.55, claw], ['F', 0.4, 0.6, 0, 0.55, claw], ['F', 0.74, 0.94, 0, 0.55, claw]] : 0 });
      return k;
    },
    /** A pair of glowing eyes painted round the front corners of a head's box. */
    eyes: (col, y0 = 0.55, y1 = 0.8, z = 0.08, w = 0.28, x = 0.72) => [['F', z, z + w, y0, y1, col], ['F', 1 - z - w, 1 - z, y0, y1, col], ['S', x, 1, y0, y1, col]],
    /** Feathered wings held up in a V: an arm, then primaries fanned from it. */
    wings([x, y, z], { arm, cover, mid, tip, up = 38, kink = 22, l1 = 2.6, l2 = 1.8, plume = 3.2, amp = 22, n = 5 }) {
      for (const s of [1, -1]) {
        const p = k.part({ role: 'wing', at: [x, y, s * z], ax: [1, 0, 0], amp: -s * amp, f: 1.2 });
        const in_ = [['x', -s * up, [x, y, s * z]]], ez = s * (z + l1), out = [['x', -s * kink, [x, y, ez]], ...in_];
        const toTip = s > 0 ? '+z' : '-z';
        k.b(x, y - 0.25, s * (z + l1 / 2 - 0.2), 0.95, 0.55, l1 + 0.4, arm, { r: in_, p, t: [toTip, 0.8, 0.8] });
        k.b(x - 1, y - 0.16, s * (z + l1 / 2), 1.3, 0.3, l1, cover, { r: in_, p });
        for (let i = 0; i < 3; i++) k.b(x - 2.25 - i * 0.18, y - 0.12 + i * 0.01, s * (z + 0.35 + i * l1 / 3), 1.7 + i * 0.35, 0.18, l1 / 3 * 0.96, mid, { r: in_, p, t: ['-x', 1, 0.45], on: [['T', 0, 0.36, 0, 1, tip], ['D', 0, 0.36, 0, 1, tip]] });
        k.b(x, y - 0.22, ez + s * l2 / 2, 0.75, 0.45, l2, arm, { r: out, p, t: [toTip, 0.5, 0.6] });
        k.b(x - 0.7, y - 0.14, ez + s * l2 * 0.45, 0.95, 0.26, l2 * 0.9, cover, { r: out, p, t: [toTip, 0.6, 1] });
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1), len = plume * (0.72 + 0.28 * Math.sin(Math.PI * (0.25 + u * 0.6))), pz = ez + s * l2 * (0.15 + 0.8 * u), px = x - 0.55 + 0.45 * u;
          const on = [['T', 0, 1, s > 0 ? 0.62 : 0, s > 0 ? 1 : 0.38, tip], ['D', 0, 1, s > 0 ? 0.62 : 0, s > 0 ? 1 : 0.38, tip]];
          k.b(px, y - 0.08 + i * 0.03, pz + s * len / 2, 0.78, 0.16, len, i % 2 ? mid : cover, { r: [['y', -s * (74 - 68 * u), [px, y, pz]], ...out], p, t: [toTip, 0.25, 0.6], on });
        }
      }
      return k;
    },
    /** A flame: three tongues, red, orange and yellow. */
    flame(x, y, z, u, p) {
      k.spike(x - 0.3 * u, y, z + 0.12 * u, 0.7 * u, 1.3 * u, '!#ff4f1a', 24, 10, { p });
      k.spike(x - 0.05 * u, y, z - 0.2 * u, 0.75 * u, 1.75 * u, '!#ff8a1f', 8, -6, { p });
      return k.spike(x + 0.22 * u, y, z + 0.15 * u, 0.6 * u, 1.15 * u, '!#ffd84a', -10, 6, { p });
    },
    /** `seat`: where along the body a rider sits (x), when not in its middle. */
    done: seat => ({ mv, c, own: true, seat, groups: groups.filter(G => G.b.length) }),
  };
  return k;
}
/** A point `len` along a direction `deg` (from +x towards +y) from [x, y]. */
const along = (x, y, deg, len) => [x + Math.cos(deg / D) * len, y + Math.sin(deg / D) * len];
/** A chain of boxes end to end (a tail, a snake, a neck): steps [length, thickness, degrees, colour, paint?] from [x, y] at z; returns its end. */
export function chain(k, [x, y], z, steps, p, width = 1) {
  for (const [len, th, deg, col, on] of steps) {
    k.b(x + len / 2, y - th / 2, z, len + th * 0.35, th, th * width, col, { r: [['z', deg, [x, y, z]]], p, on });
    [x, y] = along(x, y, deg, len);
  }
  return [x, y];
}

/* ── Côn Bằng: the whale that becomes the great bird ───────────── */
function con_bang() {
  const k = make('fly', '#2c6f9e'), BL = '#22608f', BD = '#153f60', CR = '#eef3f2', GR = '#b9cdd8';
  k.b(0.4, 1, 0, 4.4, 2.4, 3, BL, { t: [['-x', 0.86, 0.8, 0.1], ['+x', 0.92, 0.95, -0.05], ['+y', 0.95, 0.72]], on: [['T', 0.1, 0.9, 0.38, 0.62, BD]] });
  const head = k.part({ role: 'head', at: [2.4, 2, 0] });
  k.b(3.7, 1.75, 0, 2.8, 1.6, 2.85, BL, { t: [['+x', 0.42, 0.62, -0.2], ['+y', 1, 0.75]], p: head, on: [['S', 0.16, 0.3, 0.16, 0.42, '!#ffd23f'], ['S', 0.19, 0.26, 0.18, 0.36, '#16181f'], ['T', 0.2, 0.9, 0.42, 0.58, BD]] });
  k.b(3.75, 0.95, 0, 2.8, 0.95, 2.75, CR, { t: [['+x', 0.7, 0.68, 0.25], ['-y', 0.8, 0.7]], p: head, on: [0.15, 0.4, 0.65].flatMap(v => [['S', 0, 0.86, v, v + 0.08, GR]]) });
  k.b(0.3, 0.7, 0, 4.6, 0.9, 2.5, CR, { t: ['-y', 0.85, 0.7], on: [['S', 0, 1, 0.3, 0.42, GR], ['S', 0, 1, 0.65, 0.77, GR]] });
  const t1 = k.part({ role: 'tail', at: [-1.6, 2.2, 0], amp: 9, f: 0.7 });
  k.b(-2.8, 1.25, 0, 2.7, 1.9, 2.2, BL, { t: [['-x', 0.62, 0.6, 0.15]], p: t1, on: [['S', 0, 1, 0, 0.3, CR]] });
  k.b(-4.9, 1.72, 0, 2, 1.15, 1.3, BD, { t: [['-x', 0.5, 0.5]], p: t1 });
  k.m(-6.1, 2.1, 1.05, 1.2, 0.35, 2.2, BL, { t: [['+z', 0.4, 0.6, -0.5]], r: [['y', -16]], p: t1, on: [['T', 0, 0.3, 0, 1, CR]] });
  k.m(1.4, 0.75, 2.2, 1.2, 0.32, 2.4, BD, { t: [['+z', 0.45, 0.6, -0.5]], r: [['x', 24, [1.4, 1.1, 1.3]], ['y', -22, [1.4, 1, 1.3]]], on: [['D', 0, 1, 0, 1, CR]], p: [1, -1].map(s => k.part({ role: 'fin', at: [1.4, 1.1, s * 1.3], ax: [1, 0, 0], amp: s * 8, f: 0.7 })) });
  k.wings([0.9, 3, 0.8], { arm: '#6b3f22', cover: '#9a6434', mid: '#e0bd80', tip: '#4d2f1c', up: 34, kink: 20, l1: 2.5, l2: 1.9, plume: 3.5, amp: 18 });
  return k.done();
}

/* ── Băng Phượng: the ice phoenix ──────────────────────────────── */
function bang_phuong() {
  const k = make('fly', '#9fdcff'), B = '#8fd2fb', L = '#d9f4ff', DP = '#3f8fd6', GL = '!#8cf0ff', TIP = '!#eafcff';
  k.b(0, 1.7, 0, 2.6, 1.6, 1.7, B, { t: [['-x', 0.7, 0.65, 0.1], ['+x', 0.85, 0.8, 0.2]], on: [['F', 0.1, 0.9, 0.1, 0.9, L], ['S', 0.3, 1, 0, 0.35, L]] });
  const leg = [1, -1].map(s => k.part({ role: 'leg', at: [-0.1, 1.8, s * 0.45], amp: 8, ph: 0, front: false }));
  k.m(-0.1, 0.9, 0.45, 0.6, 1, 0.5, L, { t: ['-y', 0.5, 0.6], p: leg });
  k.m(0.1, 0.5, 0.45, 0.75, 0.45, 0.45, DP, { t: ['-y', 0.6, 0.9], p: leg });
  const h = k.part({ role: 'head', at: [1, 2.9, 0] });
  k.b(1.35, 2.5, 0, 0.95, 1.9, 1, B, { r: [['z', -14]], t: ['+y', 0.72, 0.75], p: h, on: [['F', 0.15, 0.85, 0, 1, L]] });
  k.b(2.05, 4, 0, 1.25, 1.1, 1.05, L, { t: ['+x', 0.75, 0.75], p: h, on: [['S', 0.55, 0.85, 0.42, 0.75, '#1d5fae'], ['S', 0.62, 0.78, 0.5, 0.7, '!#7ff0ff']] });
  k.b(2.9, 4.05, 0, 0.75, 0.5, 0.5, DP, { t: ['+x', 0.3, 0.3, -0.12], p: h });
  for (const [x, hh, lean] of [[2.2, 1.5, 8], [1.85, 1.9, 34], [1.6, 1.7, 60]]) k.spike(x, 4.85, 0, 0.42, hh, GL, lean, 0, { p: h });
  k.spikes(1.7, 4.8, 0.3, 0.3, 1.2, L, 45, 22, { p: h });
  k.wings([0.4, 3, 0.6], { arm: DP, cover: B, mid: L, tip: TIP, up: 36, kink: 22, l1: 2.2, l2: 1.6, plume: 3.4, amp: 24 });
  // long plumes, each ending in a glowing eye of ice
  for (const [dz, len, drop, ph] of [[0, 3.4, -20, 0], [0.5, 2.8, -8, 0.8], [-0.5, 2.8, -8, 1.6]]) {
    const p = k.part({ role: 'tail', at: [-1.2, 2.5, dz], ax: [0, 1, 0], amp: 9, ph, f: 0.8 }), yaw = dz * 46, at = [-1.2, 2.5, dz];
    const plume = (x, y, w, th, d, col, o = {}) => k.b(-1.2 - x, 2.4 + y, dz, w, th, d, col, { t: o.t, p, on: o.on, r: [['z', -drop * (1 + (o.more || 0)), at], ['y', yaw, at]] });
    plume(len / 2, 0, len, 0.24, 0.75, B, { t: ['-x', 1, 0.7], on: [['T', 0, 1, 0.38, 0.62, L]] });
    plume(len + 0.8, 0.02, 1.9, 0.24, 1.15, L, { t: [['+x', 1, 0.4], ['-x', 1, 0.1]], on: [['T', 0.45, 0.85, 0.28, 0.72, DP], ['T', 0.54, 0.76, 0.38, 0.62, GL]] });
  }
  k.m(-1.8, 2.2, 0.3, 2.2, 0.22, 0.6, DP, { t: ['-x', 1, 0.25], r: [['y', 24], ['z', 28]] });
  return k.done();
}

/* ── Hoả Long: the western fire dragon ─────────────────────────── */
function hoa_long() {
  const k = make('fly', '#c2321f'), R = '#a02216', DK = '#520f0d', BE = '#f0c573', BO = '#e6d6ac', ME = '#f2702a', FI = '!#ffc53a', FR = '!#ff7a1f';
  k.b(-0.2, 2, 0, 4.2, 2.1, 2.2, R, { t: [['-x', 0.75, 0.75], ['+y', 0.95, 0.7]], on: [['T', 0, 1, 0.38, 0.62, DK]] });
  k.b(1.5, 1.9, 0, 1.6, 2.5, 2.1, R, { t: ['+y', 0.8, 0.7], on: [['F', 0.18, 0.82, 0, 1, BE], ...[0.2, 0.45, 0.7].map(v => ['F', 0.18, 0.82, v, v + 0.06, '#c98f42'])] });
  k.b(0.1, 1.75, 0, 3.4, 0.4, 1.4, BE);
  k.legs(1.5, -1.6, 1.1, 2.5, { w: 0.95, thigh: R, shin: R, foot: DK, claw: BO, amp: 6 });
  const h = k.part({ role: 'head', at: [1.6, 4.2, 0] });
  k.b(1.75, 3.6, 0, 1.3, 2.1, 1.4, R, { r: [['z', -8]], t: ['+y', 0.8, 0.8], p: h, on: [['F', 0.15, 0.85, 0, 1, BE], ['F', 0.15, 0.85, 0.3, 0.36, '#c98f42'], ['F', 0.15, 0.85, 0.66, 0.72, '#c98f42'], ['B', 0.35, 0.65, 0, 1, DK]] });
  k.b(2.35, 5.3, 0, 1.6, 1.35, 1.55, R, { p: h, t: ['+x', 0.85, 0.85], on: [...k.eyes('!#ffe04a', 0.5, 0.78, 0.04, 0.26, 0.7), ['T', 0, 1, 0.35, 0.65, DK]] });
  k.b(3.55, 5.5, 0, 1.4, 0.6, 1.1, R, { p: h, t: ['+x', 0.7, 0.75], on: [['F', 0.1, 0.3, 0.4, 0.8, DK], ['F', 0.7, 0.9, 0.4, 0.8, DK], ['S', 0.5, 0.64, 0, 0.35, '#fff4dc'], ['S', 0.8, 0.94, 0, 0.35, '#fff4dc']] });
  k.b(3.2, 4.8, 0, 1.6, 0.4, 0.95, DK, { p: h, r: [['z', -16, [2.4, 4.9, 0]]], on: [['T', 0.2, 0.9, 0.15, 0.85, FI]] });
  k.b(3.1, 5.1, 0, 0.8, 0.45, 0.7, FI, { p: h });
  for (const [x, w, hh, lean] of [[4.5, 0.7, 1.5, -92], [4.4, 0.45, 1.9, -84]]) k.spike(x, 5.15, 0, w, hh, w > 0.5 ? FR : FI, lean, 0, { p: h });
  k.m(1.75, 6.4, 0.5, 0.45, 1.9, 0.45, BO, { p: h, t: ['+y', 0.2, 0.2, -0.5], r: [['z', 48], ['x', 16]] });
  k.m(1.9, 5.5, 0.85, 0.4, 1, 0.3, DK, { p: h, t: ['+y', 0.15, 0.3], r: [['z', 62], ['x', 34]] });
  k.spike(3.9, 6, 0, 0.35, 0.6, BO, 14, 0, { p: h });
  for (const [x, y, s] of [[0.9, 4.7, 1.1], [0, 4, 1.1], [-0.9, 3.95, 1], [-1.8, 3.8, 0.9]]) k.spike(x, y - 0.1, 0, 0.75, s, DK, 24, 0, { d: 0.35 });
  const t1 = k.part({ role: 'tail', at: [-2, 3, 0], ax: [0, 1, 0], amp: 12, f: 0.8 });
  const end = chain(k, [-2, 3], 0, [[1.8, 1.25, 198, R], [1.7, 0.95, 186, R], [1.5, 0.65, 158, R]], t1);
  k.b(end[0] - 0.4, end[1] - 0.2, 0, 1.4, 0.3, 1.3, FR, { t: [['-x', 1, 0.05], ['+x', 1, 0.5]], r: [['z', -32]], p: t1 });
  k.spike(-2.9, 3.1, 0, 0.5, 0.6, DK, 24, 0, { p: t1, d: 0.28 }).spike(-4.5, 2.6, 0, 0.45, 0.55, DK, 20, 0, { p: t1, d: 0.25 });
  // wings of skin: an arm, three fingers, a panel between each two
  for (const s of [1, -1]) {
    const x = 0.5, y = 4, z = 0.7, l1 = 2.4, p = k.part({ role: 'wing', at: [x, y, s * z], ax: [1, 0, 0], amp: -s * 16, f: 1 });
    const in_ = [['x', -s * 34, [x, y, s * z]]], ez = s * (z + l1), out = [['x', -s * 14, [x, y, ez]], ...in_], tip = s > 0 ? '+z' : '-z', root = s > 0 ? '-z' : '+z';
    k.b(x, y - 0.25, s * (z + l1 / 2), 0.6, 0.55, l1 + 0.3, DK, { r: in_, p, t: [tip, 0.75, 0.75] });
    k.b(x - 1.7, y - 0.05, s * (z + l1 / 2), 3.2, 0.14, l1, ME, { r: in_, p, t: [root, 0.7, 1, 0.4] });
    k.b(x + 0.1, y - 0.1, ez, 0.4, 1, 0.4, BO, { t: ['+y', 0.1, 0.1], r: [['x', s * 20], ['z', -20], ...out], p });
    const fing = [[-6, 4.2], [34, 4.6], [72, 4.2]];
    fing.forEach(([deg, len]) => k.b(x, y - 0.12, ez + s * len / 2, 0.28, 0.26, len, DK, { t: [tip, 0.3, 0.5], r: [['y', -s * deg, [x, y, ez]], ...out], p }));
    [[14, 3.9, 2.7], [53, 4, 2.6], [96, 3.2, 2.5]].forEach(([deg, len, w], i) => k.b(x, y - 0.06, ez + s * len / 2, w, 0.12, len, i === 1 ? '#e2551f' : ME, { t: [root, 0.08, 1], r: [['y', -s * deg, [x, y, ez]], ...out], p }));
  }
  return k.done();
}

/* ── Cửu Vĩ Hồ: the nine-tailed fox ────────────────────────────── */
function cuu_vi_ho() {
  const k = make('walk', '#f08526'), O = '#f28a2a', OD = '#d2641a', CR = '#fff3dc', SO = '#4a2618';
  k.b(0, 2, 0, 3.6, 1.5, 1.5, O, { t: [['-x', 0.95, 0.85], ['+y', 0.96, 0.75]], on: [['T', 0, 1, 0.35, 0.65, OD], ['S', 0.1, 0.8, 0, 0.16, CR]] });
  k.b(1.5, 1.9, 0, 1.1, 1.9, 1.6, O, { t: ['+y', 0.8, 0.75], on: [['F', 0.1, 0.9, 0, 0.95, CR], ['S', 0.5, 1, 0, 0.5, CR]] });
  k.b(2, 1.7, 0, 0.5, 1, 1, CR, { t: ['-y', 0.3, 0.3] });
  k.legs(1.4, -1.3, 0.55, 2.2, { w: 0.62, thigh: O, shin: SO, foot: SO });
  const h = k.part({ role: 'head', at: [1.8, 3.5, 0] });
  k.b(1.75, 3.2, 0, 0.9, 1.1, 1.05, O, { p: h, on: [['F', 0.1, 0.9, 0, 1, CR]] });
  k.b(2.25, 3.9, 0, 1.4, 1.3, 1.7, O, { p: h, t: [['+x', 0.85, 0.8], ['+y', 0.9, 0.85]], on: [['F', 0, 0.3, 0, 0.45, CR], ['F', 0.7, 1, 0, 0.45, CR], ['F', 0.1, 0.36, 0.5, 0.74, '#3a1608'], ['F', 0.64, 0.9, 0.5, 0.74, '#3a1608'], ['F', 0.15, 0.31, 0.54, 0.7, '!#ffd23f'], ['F', 0.69, 0.85, 0.54, 0.7, '!#ffd23f'], ['S', 0.5, 1, 0, 0.45, CR], ['F', 0.46, 0.54, 0.76, 0.98, '!#ff5a2a']] });
  k.m(2, 3.75, 0.85, 0.7, 0.9, 0.4, CR, { p: h, t: ['-y', 0.3, 0.2], r: [['x', 24]] });
  k.b(3.25, 4, 0, 1, 0.55, 0.65, CR, { p: h, t: ['+x', 0.7, 0.6], on: [['F', 0.2, 0.8, 0.45, 1, '#20130e'], ['T', 0, 1, 0, 1, O]] });
  k.m(1.9, 5, 0.58, 0.55, 1.3, 0.6, O, { p: h, t: ['+y', 0.15, 0.2], r: [['x', 10], ['z', 6]], on: [['F', 0.25, 0.75, 0.05, 0.6, SO]] });
  // the fan of nine: plumes with air between them, each fat in the middle and bending up to a pale burning tip
  const fan = [[-84, 46], [-66, 22], [-46, 46], [-24, 18], [0, 38], [24, 18], [46, 46], [66, 22], [84, 46]];
  fan.forEach(([side, back], i) => {
    const at = [-1.6, 3, 0], p = k.part({ role: 'tail', at, ax: [1, 0, 0], amp: 5, ph: i * 0.75, f: 0.55 });
    const len = 5 - Math.abs(i - 4) * 0.2, col = i % 2 ? OD : O;
    const put = (y, dx, w, hh, c, t, bend = 0) => k.b(-1.6 + dx, 3 + y, 0, w, hh, w * 0.8, c, { t, p, r: [['z', bend], ['z', back, at], ['x', side, at]] });
    put(0, 0, 0.36, len * 0.36, OD, ['+y', 1.5, 1.5]);
    put(len * 0.33, 0, 0.9, len * 0.34, col, [['-y', 0.55, 0.55], ['+y', 0.9, 0.9]]);
    put(len * 0.62, 0, 0.94, len * 0.14, i % 2 ? '!#ff9a2a' : '!#ffc04a', [['-y', 0.94, 0.94]]);
    put(len * 0.75, 0, 0.94, len * 0.34, i % 2 ? '!#ffd06a' : '!#fff0c4', ['+y', 0.08, 0.1], -22);
  });
  return k.done();
}

/* ── Cerberus: the hound of three heads ────────────────────────── */
function cerberus() {
  const k = make('walk', '#2b2730'), B = '#2e2a35', B2 = '#443d4a', LA = '!#ff7a1c', FI = '!#ffc23a', RE = '!#ff4a1a';
  k.b(-0.5, 2.2, 0, 4.2, 1.9, 2, B, { t: [['-x', 0.8, 0.8], ['+y', 0.96, 0.75]], on: [['S', 0.1, 0.3, 0.5, 0.57, LA], ['S', 0.26, 0.32, 0.2, 0.55, LA], ['S', 0.42, 0.64, 0.62, 0.69, LA], ['S', 0.6, 0.66, 0.35, 0.66, LA], ['T', 0.05, 0.75, 0.46, 0.54, LA], ['T', 0.3, 0.34, 0.2, 0.8, LA]] });
  k.b(1.4, 2, 0, 1.9, 2.5, 2.9, B, { t: ['+y', 0.85, 0.8], on: [['F', 0.47, 0.53, 0.05, 0.6, LA], ['F', 0.3, 0.5, 0.5, 0.56, LA], ['F', 0.5, 0.72, 0.36, 0.42, LA], ['S', 0.3, 0.38, 0.2, 0.8, LA], ['T', 0.2, 0.28, 0.1, 0.9, LA]] });
  k.legs(1.5, -1.9, 1.05, 2.5, { w: 0.95, thigh: B, shin: B, foot: B2, claw: '#ffcf8a', crack: LA });
  const dog = (p, x, y, z, yaw, s) => {
    const at = [x, y, z], R = [['y', yaw, at]], q = (dx, dy, dz, w, h, d, col, o = {}) => k.b(x + dx * s, y + dy * s, z + dz * s, w * s, h * s, d * s, col, { ...o, p, r: [...(o.r || []), ...R] });
    q(-0.5, -1.1, 0, 1.1, 1.9, 1.15, B, { r: [['z', -24]], t: ['+y', 0.9, 0.9], on: [['S', 0.4, 0.6, 0.1, 0.8, LA]] });
    q(0.5, 0.2, 0, 1.4, 1.25, 1.4, B, { t: ['+x', 0.85, 0.8], on: [...k.eyes(FI, 0.48, 0.74, 0.06, 0.28, 0.72), ['T', 0.2, 1, 0.44, 0.56, LA]] });
    q(1.6, 0.42, 0, 1.15, 0.55, 0.85, B2, { t: ['+x', 0.85, 0.75], on: [['F', 0.25, 0.75, 0.4, 1, '#120f14'], ['S', 0.42, 0.54, 0, 0.5, '#fff4dc'], ['S', 0.76, 0.92, 0, 0.5, '#fff4dc']] });
    q(1.35, 0, 0, 1.2, 0.3, 0.75, B2, { r: [['z', -18, [x + 0.8 * s, y + 0.1 * s, z]]], on: [['T', 0.1, 0.95, 0.15, 0.85, RE]] });
    for (const e of [1, -1]) q(0.15, 1.35, e * 0.48, 0.45, 0.95, 0.4, B, { t: ['+y', 0.12, 0.2], r: [['x', e * 10]], on: [['F', 0.25, 0.75, 0, 0.6, RE]] });
    q(-0.35, 1.1, 0, 0.6, 1.1, 0.6, LA, { t: ['+y', 0.1, 0.1], r: [['z', 28]] });
    q(-0.85, 0.5, 0, 0.6, 1.3, 0.7, FI, { t: ['+y', 0.1, 0.1], r: [['z', 48]] });
  };
  dog(k.part({ role: 'head', at: [1.7, 4.2, 0] }), 2.2, 4.6, 0, 0, 1.12);
  dog(k.part({ role: 'tail', at: [1.7, 3.6, 1], ax: [0, 1, 0], amp: 7, f: 0.45 }), 2, 3.85, 1.75, -34, 0.95);
  dog(k.part({ role: 'tail', at: [1.7, 3.6, -1], ax: [0, 1, 0], amp: 7, f: 0.4, ph: 2 }), 2, 3.85, -1.75, 34, 0.95);
  const t1 = k.part({ role: 'tail', at: [-2.5, 3.7, 0], ax: [0, 1, 0], amp: 16, f: 0.9 });
  const e = chain(k, [-2.5, 3.6], 0, [[1.1, 0.6, 165, B], [1, 0.45, 130, B]], t1);
  k.spike(e[0], e[1] - 0.2, 0, 0.6, 1.2, FI, 30, 0, { p: t1 });
  return k.done();
}

/* ── the body of a guardian lion (niên thú, chimera, thao thiết) ── */
function lion(k, { col, dark, paw, claw, cuff, z = 1.1, w = 1, top = 2.4, on }) {
  k.b(-0.3, 2.1, 0, 4.4, 1.9, 2.2, col, { t: [['-x', 0.88, 0.85], ['+y', 0.96, 0.8]], on });
  k.b(1.2, 1.9, 0, 1.8, 2.4, 2.6, dark || col, { t: ['+y', 0.85, 0.8] });
  k.legs(1.4, -1.8, z, top, { w, thigh: col, shin: col, foot: paw, claw, cuff });
  return k;
}

/* ── Niên Thú: the New Year beast ──────────────────────────────── */
function nien_thu() {
  const k = make('walk', '#d0281e'), R = '#d62a20', RD = '#951a1c', G = '#ffc23a', J = '#16a08a', JG = '!#5affd0', CR = '#fff0cf', FI = '!#ff8a1f', FY = '!#ffd24a';
  lion(k, { col: R, paw: RD, claw: '#fff6df', cuff: J, on: [['S', 0.08, 0.24, 0.2, 0.28, G], ['S', 0.2, 0.25, 0.2, 0.5, G], ['S', 0.08, 0.14, 0.45, 0.52, G]] });
  // saddle cloth of jade with a gold edge, gold tassels under it
  k.b(-0.4, 2.7, 0, 1.8, 1.4, 2.3, J, { t: ['+y', 0.95, 0.82], on: [['S', 0, 1, 0, 0.14, G], ['S', 0, 0.1, 0, 1, G], ['S', 0.9, 1, 0, 1, G], ['S', 0.36, 0.64, 0.36, 0.64, G], ['T', 0, 0.1, 0, 1, G], ['T', 0.9, 1, 0, 1, G], ['T', 0.35, 0.65, 0.35, 0.65, G]] });
  k.m(-0.4, 2.2, 1.12, 1.4, 0.55, 0.14, FY, { t: ['-y', 0.7, 1] });
  k.m(1.1, 3.4, 1.15, 1.3, 1.2, 0.4, G, { t: ['+y', 0.5, 0.6, -0.5], r: [['x', 14]] });
  const h = k.part({ role: 'head', at: [1.9, 3.6, 0] });
  k.b(2, 3.2, 0, 1.4, 2.7, 3.1, RD, { p: h, t: [['-x', 0.8, 0.8], ['+y', 0.9, 0.8]] });
  k.b(2.9, 3.5, 0, 1.7, 2.1, 2.7, R, { p: h, t: ['+y', 0.9, 0.85], on: [['F', 0, 0.1, 0, 0.7, J], ['F', 0.9, 1, 0, 0.7, J], ['S', 0.1, 0.8, 0.1, 0.3, CR]] });
  k.m(3.75, 4.55, 0.72, 0.35, 0.75, 0.95, '#fffaf0', { p: h, on: [['F', 0.25, 0.75, 0.15, 0.85, FY], ['F', 0.38, 0.62, 0.25, 0.75, '#16181f']] });
  k.m(3.8, 5.2, 0.8, 0.6, 0.45, 1.2, G, { p: h, t: [['+z', 0.6, 1, -0.3]], r: [['x', -16, [3.8, 5.2, 0.2]]] });
  k.b(3.95, 4.05, 0, 0.8, 0.75, 1, '#ff5a3a', { p: h, t: ['+x', 0.8, 0.8], on: [['F', 0.12, 0.32, 0.1, 0.45, RD], ['F', 0.68, 0.88, 0.1, 0.45, RD]] });
  k.b(3.75, 3.6, 0, 0.8, 0.5, 2.5, G, { p: h, t: ['+x', 0.9, 0.85], on: [0.04, 0.2, 0.36, 0.56, 0.72, 0.88].map(a => ['F', a, a + 0.1, 0, 0.5, '#ffffff']) });
  k.b(3.5, 3, 0, 0.9, 0.5, 2, '#6a1014', { p: h, on: [['F', 0.06, 0.16, 0.5, 1, '#ffffff'], ['F', 0.84, 0.94, 0.5, 1, '#ffffff'], ['F', 0.3, 0.7, 0.5, 1, '#ff6a5a']] });
  k.b(3.5, 2.4, 0, 0.8, 0.7, 2, CR, { p: h, t: ['-y', 0.3, 0.5] });
  k.b(3.55, 5.5, 0, 0.7, 0.8, 0.8, G, { p: h, t: ['+y', 0.6, 0.5], on: [['F', 0.25, 0.75, 0.2, 0.75, JG]] });
  k.m(2.6, 5.4, 0.85, 0.55, 1.8, 0.55, CR, { p: h, t: ['+y', 0.2, 0.2, -0.3, 0.4], r: [['x', 24], ['z', 12]], on: [['S', 0, 1, 0.3, 0.4, '#c98f42'], ['F', 0, 1, 0.3, 0.4, '#c98f42']] });
  k.m(2.9, 4.4, 1.5, 0.9, 0.9, 0.3, J, { p: h, t: ['+z', 0.3, 0.4, -0.4, 0.2], r: [['y', -24]] });
  for (const [x, y, z, hh, out, c] of [[1.7, 5.3, 0.5, 1.5, 12, FI], [1.4, 4.9, 1.2, 1.4, 42, '#ff4a26'], [1.3, 4, 1.5, 1.3, 74, FI], [1.3, 3.1, 1.4, 1.2, 104, '#ff4a26']]) k.spikes(x, y, z, 0.75, hh, c, 34, out, { p: h });
  k.spike(1.6, 5.4, 0, 0.8, 1.8, FY, 30, 0, { p: h });
  const t1 = k.part({ role: 'tail', at: [-2.4, 3.4, 0], ax: [0, 1, 0], amp: 14, f: 0.8 });
  const e = chain(k, [-2.3, 3.4], 0, [[1, 0.7, 160, R], [1, 0.6, 115, R]], t1);
  k.b(e[0], e[1] - 0.2, 0, 1.2, 1.9, 1, FI, { t: [['+y', 0.1, 0.2, 0.3], ['-y', 0.6, 0.6]], p: t1 });
  k.b(e[0] + 0.1, e[1] - 0.1, 0, 0.7, 1.3, 1.1, FY, { t: ['+y', 0.1, 0.2, 0.2], p: t1 });
  return k.done();
}

/* ── Chimera: lion, goat and snake ─────────────────────────────── */
function chimera() {
  const k = make('walk', '#e0a23c'), L = '#e3a53f', LD = '#c98428', M = '#7a3a14', M2 = '#a8541c', GO = '#d8d2c6', GD = '#a39c90', HO = '#4d3f34', S = '#4f9a3c', SD = '#2f6a2c', SB = '#d9e08a';
  lion(k, { col: L, dark: LD, paw: LD, claw: '#fff6df', on: [['T', 0, 1, 0.4, 0.6, LD], ['S', 0, 1, 0, 0.15, '#f4cf86']] });
  const h = k.part({ role: 'head', at: [2, 3.8, 0] });
  k.b(1.9, 2.4, 0, 1.5, 3.3, 3.3, M, { p: h, t: [['-x', 0.75, 0.75], ['+y', 0.9, 0.75]] });
  k.b(2.6, 2.8, 0, 0.8, 2.7, 2.7, M2, { p: h, t: [['-y', 0.6, 0.5], ['+y', 0.9, 0.8]] });
  k.b(3.1, 3.5, 0, 1.3, 1.7, 1.8, L, { p: h, on: [...k.eyes('#4a1f0c', 0.54, 0.78, 0.05, 0.3, 0.74), ['F', 0.1, 0.3, 0.57, 0.73, '!#ffc21f'], ['F', 0.7, 0.9, 0.57, 0.73, '!#ffc21f'], ['S', 0.8, 1, 0.57, 0.73, '!#ffc21f']] });
  k.b(3.95, 3.85, 0, 0.8, 0.75, 1.1, '#f4cf86', { p: h, t: ['+x', 0.9, 0.85], on: [['F', 0.28, 0.72, 0.6, 1, '#4a2318'], ['F', 0.1, 0.22, 0, 0.35, '#ffffff'], ['F', 0.78, 0.9, 0, 0.35, '#ffffff']] });
  k.b(3.75, 3.3, 0, 0.8, 0.35, 0.9, '#f4e3bd', { p: h, r: [['z', -14]], on: [['T', 0, 1, 0.1, 0.9, '#c22a2a']] });
  k.m(2.7, 5.2, 0.85, 0.35, 0.6, 0.6, L, { p: h, t: ['+y', 0.6, 0.6] });
  for (const [y, z, out] of [[5.3, 0.6, 22], [4.6, 1.4, 60], [3.4, 1.5, 96]]) k.spikes(1.9, y, z, 0.9, 1.1, M2, 18, out, { p: h });
  k.spike(2, 2.6, 0, 1.2, 1.4, M, 172, 0, { p: h });
  // the goat looks over the mane
  const g = k.part({ role: 'tail', at: [0.1, 3.8, 0], ax: [0, 1, 0], amp: 9, f: 0.4 });
  k.b(-0.15, 3.6, 0, 1.1, 2.4, 1.1, GO, { p: g, r: [['z', -8]], t: ['+y', 0.8, 0.8], on: [['B', 0.3, 0.7, 0, 1, GD]] });
  k.b(0.45, 5.6, 0, 1.2, 1.1, 1.05, GO, { p: g, on: k.eyes('!#ffb52e', 0.5, 0.75, 0.04, 0.22, 0.66) });
  k.b(1.35, 5.5, 0, 0.9, 0.65, 0.7, GO, { p: g, t: ['+x', 0.8, 0.8], on: [['F', 0.1, 0.4, 0.4, 0.7, HO], ['F', 0.6, 0.9, 0.4, 0.7, HO], ['S', 0.4, 1, 0.2, 0.3, HO]] });
  k.spike(1.4, 5.5, 0, 0.45, 0.9, GD, 180, 0, { p: g });
  k.m(0.3, 6, 0.75, 0.35, 0.3, 0.9, GD, { p: g, t: ['+z', 0.5, 0.5], r: [['x', 24]] });
  k.m(0.35, 6.6, 0.32, 0.55, 1.5, 0.45, HO, { p: g, t: ['+y', 0.75, 0.75], r: [['z', 30], ['x', 14]], on: [['S', 0, 1, 0.3, 0.42, '#8a7a66'], ['S', 0, 1, 0.65, 0.77, '#8a7a66']] });
  k.m(-0.45, 7.7, 0.68, 0.42, 1.4, 0.36, HO, { p: g, t: ['+y', 0.15, 0.2], r: [['z', 98], ['x', 10]] });
  // the snake for a tail
  const t1 = k.part({ role: 'tail', at: [-2.4, 3.5, 0], ax: [0, 1, 0], amp: 14, f: 0.7 });
  const e = chain(k, [-2.2, 3.4], 0, [[1.2, 0.75, 178, S], [1.2, 0.72, 128, S], [1.3, 0.68, 84, S, [['S', 0.2, 0.5, 0, 1, SD]]], [1.1, 0.62, 48, S]], t1);
  k.b(e[0] + 0.5, e[1] - 0.2, 0, 1.4, 0.65, 1.1, S, { p: t1, t: ['+x', 0.7, 0.65], on: [['S', 0.5, 0.75, 0.45, 0.9, '!#ffd23f'], ['T', 0.1, 0.6, 0.3, 0.7, SD]] });
  k.b(e[0] + 0.6, e[1] - 0.5, 0, 1.2, 0.25, 0.8, SB, { p: t1, r: [['z', -22, [e[0], e[1], 0]]], on: [['T', 0, 1, 0.1, 0.9, '#d8304a']] });
  k.m(e[0] + 1, e[1] - 0.5, 0.25, 0.14, 0.4, 0.12, '#ffffff', { p: t1 });
  return k.done(-1.3);
}

/* ── Hoả Hầu: the fire monkey with golden eyes ─────────────────── */
function hoa_hau() {
  const k = make('walk', '#dd4a20'), R = '#c93f1c', RD = '#8f2414', PE = '#ffb68a', GO = '#ffcb4a', FI = '!#ff8a1f', FY = '!#ffd84a', FR = '!#ff4f1a';
  // knuckle-walking on both fists, a flame licking from each wrist (no arm held up)
  const arms = [1, -1].map(s => k.part({ role: 'leg', at: [0.7, 3.6, s * 1.2], amp: 20, ph: s > 0 ? Math.PI : 0, front: true, arm: true }));
  for (const s of [1, -1]) {
    const p = arms[s > 0 ? 0 : 1];
    k.b(1.1, 2, s * 1.35, 0.95, 1.9, 0.95, R, { t: ['-y', 0.85, 0.85], r: [['z', 14]], p });
    k.b(1.55, 0.45, s * 1.45, 0.95, 1.9, 0.95, R, { t: ['+y', 0.8, 0.8], p, on: [['S', 0, 1, 0.05, 0.3, GO], ['F', 0, 1, 0.05, 0.3, GO], ['B', 0, 1, 0.05, 0.3, GO]] });
    k.b(1.75, 0, s * 1.45, 1.2, 0.55, 1, PE, { p, t: ['+x', 0.7, 1] });
    k.spike(1.4, 1.2, s * 1.9, 0.55, 1.2, FI, 12, 24 * s, { p });
  }
  const leg = [1, -1].map(s => k.part({ role: 'leg', at: [-0.7, 2, s * 0.9], amp: 20, ph: s > 0 ? 0 : Math.PI, front: false }));
  k.m(-0.4, 1, 1.15, 1.8, 1.2, 1, R, { t: ['+x', 0.85, 0.9], r: [['z', 18]], p: leg });
  k.m(-0.1, 0.35, 1.25, 0.8, 1.2, 0.8, RD, { p: leg });
  k.m(0.2, 0, 1.3, 1.6, 0.45, 0.95, PE, { t: ['+x', 0.8, 0.9], p: leg });
  k.b(-0.6, 1.6, 0, 1.7, 1.3, 1.9, R, { on: [['S', 0, 1, 0.55, 0.9, GO], ['F', 0, 1, 0.55, 0.9, GO], ['B', 0, 1, 0.55, 0.9, GO]] });
  k.b(-0.3, 2.5, 0, 2.5, 1.7, 2.3, R, { t: ['-y', 0.85, 0.8], on: [['F', 0.2, 0.8, 0, 0.9, PE]] });
  const h = k.part({ role: 'head', at: [0.8, 4, 0] });
  k.b(1.1, 3.6, 0, 1.7, 1.9, 2.1, R, { p: h, t: ['+y', 0.85, 0.85] });
  k.b(1.95, 3.65, 0, 0.3, 1.5, 1.6, PE, { p: h, on: [['F', 0.06, 0.42, 0.5, 0.8, '#8a2010'], ['F', 0.58, 0.94, 0.5, 0.8, '#8a2010'], ['F', 0.1, 0.38, 0.54, 0.76, FY], ['F', 0.62, 0.9, 0.54, 0.76, FY], ['F', 0.22, 0.28, 0.56, 0.74, '#16181f'], ['F', 0.72, 0.78, 0.56, 0.74, '#16181f']] });
  k.b(2.15, 3.7, 0, 0.45, 0.6, 1.05, '#ffd0ac', { p: h, t: ['+x', 0.85, 0.85], on: [['F', 0.15, 0.85, 0.15, 0.3, '#7a2418'], ['F', 0.36, 0.46, 0.7, 0.9, '#7a2418'], ['F', 0.54, 0.64, 0.7, 0.9, '#7a2418']] });
  k.m(1.75, 3.2, 0.95, 0.7, 1.4, 0.45, GO, { p: h, t: ['-y', 0.3, 0.3], r: [['x', 18]] });
  k.b(1.95, 2.95, 0, 0.5, 0.75, 1, GO, { p: h, t: ['-y', 0.3, 0.3] });
  k.m(1, 4.2, 1.2, 0.5, 0.75, 0.45, PE, { p: h });
  k.b(1.12, 5.05, 0, 1.9, 0.36, 2.1, GO, { p: h, on: [['F', 0.4, 0.6, 0, 1, '!#ff3a2a']] });
  k.spike(2, 5.2, 0, 0.45, 0.7, GO, -4, 0, { p: h, d: 0.7 });
  for (const [x, z, hh, w, c, lean, out] of [[1.1, 0, 2.1, 1, FI, 16, 0], [1.4, 0, 1.5, 0.8, FY, 4, 0], [0.6, 0, 1.6, 0.9, FR, 46, 0]]) k.spike(x, 5.3, z, w, hh, c, lean, out, { p: h });
  k.spikes(1, 5.3, 0.6, 0.75, 1.4, FR, 22, 22, { p: h });
  const t1 = k.part({ role: 'tail', at: [-1.3, 2.4, 0], ax: [0, 1, 0], amp: 14, f: 0.7 });
  const e = chain(k, [-1.2, 2.2], 0, [[1.4, 0.5, 196, R], [1.6, 0.48, 125, R], [1.6, 0.46, 86, R], [0.9, 0.46, 50, R]], t1);
  k.flame(e[0] + 0.1, e[1] - 0.25, 0, 1.1, t1);
  return k.done(-0.85);
}

/* ── Cóc Tía: the purple toad of treasure ──────────────────────── */
function coc_tia() {
  const k = make('walk', '#8a52b8'), P = '#8a52b8', PD = '#5a3388', CR = '#f0e2b0', WA = '#d4557f', G = '#ffc233', GD = '#9a6a10', J = '!#2fffa4', EY = '!#ffc81f', CL = '#fff0c0', BL = '#f08fb0', WT = '#b983e6';
  /** A coin: two flat squares turned a half step make an octagon; a square hole. `flat`: lying on the ground, else standing, facing +x. */
  const coin = (x, y, z, s, flat) => {
    if (flat) { k.b(x, y, z, s, 0.14, s, G, { on: [['T', 0.36, 0.64, 0.36, 0.64, GD]] }); k.b(x, y, z, s, 0.14, s, G, { r: [['y', 45, [x, y, z]]] }); return; }
    k.b(x, y, z, 0.16, s, s, G, { on: [['F', 0.36, 0.64, 0.36, 0.64, GD]] });
    k.b(x, y, z, 0.16, s, s, G, { r: [['x', 45, [x, y + s / 2, z]]] });
  };
  // body: layers of a squat dome, sloping down to the head
  k.b(-0.9, 0.35, 0, 4.4, 1.2, 3.9, P, { t: ['+y', 0.88, 0.88], on: [['S', 0.1, 0.9, 0, 0.42, CR], ['F', 0.12, 0.88, 0, 0.42, CR]] }); // a cream belly
  k.b(-1, 1.5, 0, 3.6, 1.1, 3.3, P, { t: [['+y', 0.72, 0.72], ['+x', 0.85, 0.9, -0.3, 0]] });
  k.b(-1.3, 2.55, 0, 2.5, 0.7, 2.3, P, { t: ['+y', 0.6, 0.6], on: [['S', 0.1, 0.9, 0, 0.35, PD]] });
  // legs: front arms with claws, folded hind haunches
  const fl = [1, -1].map(s => k.part({ role: 'leg', at: [1.3, 1.6, s * 1.6], amp: 12, ph: s > 0 ? Math.PI : 0, front: true }));
  const hl = [1, -1].map(s => k.part({ role: 'leg', at: [-1.7, 1.5, s * 1.9], amp: 9, ph: s > 0 ? 0 : Math.PI, front: false }));
  k.m(1.2, 0.2, 2.1, 1.1, 1.8, 1, P, { t: ['+y', 0.9, 0.8], r: [['z', -10]], p: fl, on: [['L', 0.2, 0.35, 0.5, 0.65, WA], ['L', 0.55, 0.7, 0.3, 0.45, WA]] });
  k.m(1.75, 0, 2.2, 1.6, 0.45, 1.5, PD, { t: ['-x', 1, 0.7], p: fl, on: [['F', 0.04, 0.24, 0, 1, CL], ['F', 0.4, 0.6, 0, 1, CL], ['F', 0.76, 0.96, 0, 1, CL]] });
  k.m(-1.8, 0.3, 2.2, 2.5, 2.4, 1.5, P, { t: [['+y', 0.6, 0.75, -0.1], ['+x', 0.8, 0.9]], p: hl, on: [['L', 0.2, 0.4, 0.5, 0.7, WA], ['L', 0.5, 0.7, 0.3, 0.5, WA], ['L', 0.6, 0.8, 0.65, 0.85, WA], ['T', 0.2, 0.5, 0.3, 0.7, WA]] });
  k.m(-0.9, 0, 2.55, 2, 0.45, 1.4, PD, { t: ['-x', 1, 0.6], p: hl, on: [['F', 0.04, 0.24, 0, 1, CL], ['F', 0.4, 0.6, 0, 1, CL], ['F', 0.76, 0.96, 0, 1, CL]] });
  // head: a sloping snout, a grinning dark mouth, a cream throat, big golden eyes on domes up top
  const h = k.part({ role: 'head', at: [0.8, 2.2, 0] });
  k.b(1.9, 0.4, 0, 2.8, 2.1, 3.6, P, { p: h, t: [['+x', 0.7, 0.92, -0.45], ['+y', 0.9, 0.92]], on: [['F', 0.04, 0.96, 0, 0.42, CR], ['S', 0.45, 1, 0, 0.3, CR], ['F', 0, 1, 0.42, 0.52, '#2a1238'], ['S', 0.1, 1, 0.3, 0.4, '#2a1238'], ['F', 0.3, 0.38, 0.66, 0.8, PD], ['F', 0.62, 0.7, 0.66, 0.8, PD], ['F', 0, 0.07, 0.5, 0.64, '#2a1238'], ['F', 0.93, 1, 0.5, 0.64, '#2a1238'], ['S', 0.45, 0.8, 0.5, 0.75, BL]] });
  k.m(1.25, 2.3, 1.25, 1.7, 0.55, 1.5, P, { p: h, t: ['+y', 0.85, 0.85], on: [['T', 0, 1, 0, 1, '#9b62c9']] });
  // big round eyes: a cream dome, a golden iris, a great black pupil and a white glint, looking straight ahead
  k.m(1.3, 2.8, 1.3, 1.4, 1.2, 1.3, CL, { p: h, t: ['+y', 0.65, 0.65], on: [['F', 0.08, 0.92, 0.12, 0.88, EY], ['F', 0.16, 0.84, 0.14, 0.86, '#1c0d28'], ['F', 0.5, 0.74, 0.5, 0.76, '#ffffff'], ['T', 0.2, 0.9, 0.2, 0.8, '#f2e6c0']] });
  k.b(1.7, 2.45, 0, 0.9, 0.25, 0.9, G, { p: h, r: [['y', 45]] });
  k.b(1.7, 2.6, 0, 0.6, 0.45, 0.6, J, { p: h, r: [['y', 45]], t: ['+y', 0.6, 0.6] });
  k.m(2.2, 2.3, 0.9, 0.4, 0.2, 0.4, WT, { p: h, t: ['+y', 0.6, 0.6] });
  k.m(0.6, 2.6, 0.5, 0.4, 0.22, 0.4, WT, { p: h });
  k.b(3, 0.25, 0, 1.3, 1.05, 2.9, CR, { p: h, t: [['+x', 0.85, 0.9], ['+y', 0.95, 0.95]], on: [['T', 0.1, 0.9, 0.55, 0.62, '#d6c288'], ['F', 0.45, 0.55, 0.1, 0.9, '#d6c288']] });
  k.m(1.75, 1.2, 1.85, 0.4, 0.55, 0.4, G, { p: h, on: [['F', 0.3, 0.7, 0.3, 0.7, J]] });
  // the necklace of old coins with a jade ring
  k.b(3.55, 1.15, 0, 0.18, 0.2, 3, '#8a3a1e');
  for (const z of [-1.2, 1.2]) coin(3.7, 0.5, z, 0.75, false);
  k.b(3.8, 0.1, 0, 0.26, 0.95, 0.95, J, { r: [['x', 45, [3.8, 0.58, 0]]], on: [['F', 0.32, 0.68, 0.32, 0.68, CR]] });
  // back: warts, a great coin and green jewels
  for (const [x, y, z, s] of [[-0.5, 2.9, 0.9, 0.42], [-1.4, 2.75, 1.0, 0.45], [-0.9, 3, 0.2, 0.38], [-2.1, 2.2, 1.1, 0.45], [-0.1, 2.75, 1.3, 0.34], [-1.9, 2.7, 0.5, 0.36]]) k.m(x, y, z, s, s * 0.7, s, WT, { t: ['+y', 0.5, 0.5] });
  k.b(-1.3, 3.2, 0, 0.9, 0.5, 0.9, J, { r: [['y', 45]], t: ['+y', 0.6, 0.6] });
  k.m(0.4, 1.8, 1.95, 0.8, 0.5, 0.2, G, { on: [['S', 0.25, 0.75, 0.2, 0.8, J]] });
  // coins scattered round its feet
  coin(2.9, 0, 1.6, 0.9, true); coin(3.3, 0, -1.2, 0.8, true); coin(-3, 0, 1.5, 0.8, true); coin(-3.4, 0.14, 1.9, 0.7, true); coin(1, 0, -3.3, 0.8, true);
  return k.done();
}

/* ── Behemoth of rock ──────────────────────────────────────────── */
function behemoth() {
  const k = make('walk', '#5a4c42'), B = '#4a3f38', BD = '#2c2521', A = '#8f7d66', A2 = '#6e5f4e', LA = '!#ff7a1a', BO = '#f0e0b8';
  k.b(-0.4, 2, 0, 4.8, 2.4, 2.8, B, { t: [['-x', 0.75, 0.75], ['+y', 0.95, 0.75]], on: [['S', 0.05, 0.5, 0.2, 0.28, LA], ['S', 0.42, 0.5, 0.2, 0.6, LA], ['S', 0.2, 0.28, 0.28, 0.75, LA], ['S', 0, 1, 0, 0.1, BD]] });
  k.b(1.3, 2, 0, 2.2, 2.9, 3.3, B, { t: ['+y', 0.85, 0.72], on: [['F', 0.1, 0.9, 0, 0.5, BD], ['F', 0.3, 0.5, 0.12, 0.18, LA], ['F', 0.48, 0.54, 0.15, 0.4, LA]] });
  k.legs(1.5, -2, 1.5, 2.6, { w: 1.2, thigh: B, shin: BD, foot: A2, claw: BO, crack: LA });
  // plates over the back, each with its spike, and boulders on the shoulders
  [[1.3, 4.75, 2.6, 1.9, 1.6], [0, 4.25, 2.5, 1.8, 1.5], [-1.2, 4.05, 2.1, 1.5, 1.25], [-2.2, 3.7, 1.6, 1.2, 1]].forEach(([x, y, d, s], i) => {
    k.b(x, y - 0.25, 0, 1.45, 0.6, d, i % 2 ? A2 : A, { t: ['+y', 0.75, 0.7], r: [['z', 10]] });
    k.spike(x - 0.1, y + 0.2, 0, 0.9, s, i % 2 ? A : BO, 22);
    if (!i) k.spikes(x - 0.1, y - 0.1, d * 0.42, 0.65, s * 0.75, A, 18, 34);
  });
  k.m(1.4, 2.9, 1.75, 1.8, 1.8, 1, A2, { t: [['+z', 0.6, 0.6], ['+y', 0.8, 0.8]], on: [['L', 0.4, 0.5, 0.1, 0.8, BD]] });
  k.spikes(1.4, 3.8, 2.15, 0.75, 1.3, BO, 8, 52);
  const h = k.part({ role: 'head', at: [2.2, 3.6, 0] });
  k.b(2.7, 2.9, 0, 1.6, 1.8, 2.1, B, { p: h, t: ['+x', 0.9, 0.9], on: k.eyes('!#ff4a1f', 0.5, 0.72, 0.03, 0.2, 0.62) });
  k.b(2.6, 4.2, 0, 1.6, 0.75, 2.4, A, { p: h, t: [['+y', 0.75, 0.75], ['+x', 0.5, 0.8, -0.15]] });
  k.b(4, 3.3, 0, 1.4, 1, 1.6, B, { p: h, t: ['+x', 0.75, 0.75], on: [['S', 0.1, 0.22, 0, 0.3, '#ffffff'], ['S', 0.4, 0.52, 0, 0.3, '#ffffff'], ['S', 0.7, 0.84, 0, 0.35, '#ffffff'], ['F', 0.1, 0.25, 0, 0.35, '#ffffff'], ['F', 0.75, 0.9, 0, 0.35, '#ffffff'], ['F', 0.12, 0.3, 0.55, 0.8, BD], ['F', 0.7, 0.88, 0.55, 0.8, BD]] });
  k.b(3.7, 2.45, 0, 1.7, 0.55, 1.4, BD, { p: h, r: [['z', -14, [2.9, 2.7, 0]]], t: ['+x', 0.8, 0.8], on: [['T', 0.1, 0.95, 0.12, 0.88, LA], ['S', 0.8, 0.95, 0.5, 1.2, '#ffffff']] });
  k.b(4.3, 4.15, 0, 0.95, 2, 0.8, BO, { p: h, t: ['+y', 0.1, 0.1, 0.55] });
  k.b(3.5, 4.3, 0, 0.65, 0.95, 0.6, BO, { p: h, t: ['+y', 0.1, 0.1, 0.1] });
  k.spikes(2.2, 4.5, 1, 0.5, 1.1, BO, 30, 34, { p: h });
  k.spikes(2.4, 3, 1.1, 0.6, 1, A, 40, 92, { p: h });
  const t1 = k.part({ role: 'tail', at: [-2.6, 3.2, 0], ax: [0, 1, 0], amp: 12, f: 0.7 });
  const e = chain(k, [-2.5, 3], 0, [[1.6, 1.5, 194, B], [1.5, 1.1, 182, B], [1.3, 0.75, 160, B]], t1);
  k.spike(-3.3, 3.2, 0, 0.6, 0.9, A, 20, 0, { p: t1 }).spike(-4.6, 2.9, 0, 0.5, 0.7, A, 20, 0, { p: t1 });
  k.b(e[0], e[1] - 0.55, 0, 1, 1.1, 1.1, A2, { p: t1 });
  k.spikes(e[0], e[1], 0.4, 0.4, 0.9, BO, 0, 80, { p: t1 });
  return k.done(-0.7);
}

/* ── Thao Thiết: the bronze glutton ────────────────────────────── */
function thao_thiet() {
  const k = make('walk', '#4b5148'), B = '#465049', BD = '#2d3230', G = '#e6b23c', GD = '#a87a24', J = '!#3dffb0', EY = '!#ffb02a', BO = '#d9c08a', M = '#2a2f33', M2 = '#5b6a66';
  const curl = [['S', 0.08, 0.34, 0.72, 0.8, G], ['S', 0.08, 0.13, 0.3, 0.8, G], ['S', 0.08, 0.28, 0.3, 0.38, G], ['S', 0.23, 0.28, 0.3, 0.6, G], ['S', 0.45, 0.66, 0.72, 0.8, G], ['S', 0.45, 0.5, 0.3, 0.8, G]];
  lion(k, { col: B, dark: BD, paw: BD, claw: BO, cuff: G, z: 1.2, w: 1.1, top: 2.5, on: [...curl, ['T', 0, 0.8, 0.4, 0.6, BD]] });
  // shoulder discs of gold with jade hearts
  k.m(1.2, 2.9, 1.35, 1.6, 1.6, 0.35, G, { r: [['z', 45, [1.2, 3.7, 1.35]]], on: [['L', 0.18, 0.82, 0.18, 0.82, GD], ['L', 0.36, 0.64, 0.36, 0.64, J]] });
  const h = k.part({ role: 'head', at: [1.9, 3.6, 0] });
  k.b(2, 2.8, 0, 1.6, 3, 3.4, M, { p: h, t: [['-x', 0.75, 0.75], ['+y', 0.85, 0.8]] });
  k.b(3, 3, 0, 1.9, 2.4, 2.9, B, { p: h, t: ['+y', 0.9, 0.85], on: [['S', 0.1, 0.7, 0.16, 0.28, G]] });
  // the mask: gold brows, eyes of amber, a jade on the brow
  k.m(4, 4.2, 0.75, 0.3, 0.65, 1.05, '#241c14', { p: h, on: [['F', 0.1, 0.9, 0.12, 0.85, EY], ['F', 0.4, 0.6, 0.12, 0.85, '#3a1408']] });
  k.m(4, 4.8, 0.85, 0.75, 0.5, 1.35, G, { p: h, t: [['+z', 0.5, 1, -0.4]], r: [['x', -24, [4, 4.8, 0.2]]], on: [['F', 0.1, 0.9, 0.2, 0.4, GD]] });
  k.b(4, 4.95, 0, 0.7, 1.15, 0.95, G, { p: h, t: ['+y', 0.7, 0.3], on: [['F', 0.28, 0.72, 0.15, 0.6, J]] });
  k.b(4.2, 3.85, 0, 0.9, 0.75, 1.15, M2, { p: h, t: ['+x', 0.8, 0.85], on: [['F', 0.1, 0.35, 0.15, 0.5, M], ['F', 0.65, 0.9, 0.15, 0.5, M]] });
  k.b(4, 3.35, 0, 0.9, 0.6, 2.6, G, { p: h, t: ['+x', 0.85, 0.85], on: [0.03, 0.22, 0.4, 0.52, 0.7, 0.89].map(a => ['F', a, a + 0.09, 0, a < 0.1 || a > 0.8 ? 0.95 : 0.5, '#fff6df']) });
  k.b(3.7, 2.4, 0, 1.1, 0.95, 2.1, '#7a1a1a', { p: h, on: [['F', 0.2, 0.8, 0, 0.5, '#e0483a']] });
  k.b(3.8, 2.05, 0, 1.3, 0.55, 2.2, B, { p: h, t: ['-y', 0.8, 0.8], on: [['F', 0.08, 0.2, 0.5, 1, '#fff6df'], ['F', 0.8, 0.92, 0.5, 1, '#fff6df']] });
  k.m(4.1, 2.4, 0.85, 0.3, 0.9, 0.3, '#fff6df', { p: h, t: ['+y', 0.3, 0.3] });
  k.b(3.9, 1.35, 0, 0.6, 0.8, 1, M2, { p: h, t: ['-y', 0.2, 0.3] });
  // ram's horns: out and up
  k.m(2.9, 5.1, 1, 0.8, 1.2, 0.8, BO, { p: h, t: ['+y', 0.85, 0.85], r: [['x', 46]], on: [['F', 0, 1, 0.4, 0.55, GD], ['S', 0, 1, 0.4, 0.55, GD]] });
  k.m(2.9, 5.8, 1.85, 0.7, 1.4, 0.7, BO, { p: h, t: ['+y', 0.7, 0.7, 0.2], r: [['x', 8]], on: [['F', 0, 1, 0.4, 0.5, GD], ['S', 0, 1, 0.4, 0.5, GD]] });
  k.m(3.1, 7.1, 2.05, 0.5, 1, 0.5, G, { p: h, t: ['+y', 0.1, 0.1, 0.3, -0.3] });
  for (const [x, y, z, hh, out, c] of [[1.7, 5.2, 0.5, 1.3, 14, M2], [1.4, 4.6, 1.4, 1.4, 56, M], [1.4, 3.6, 1.5, 1.2, 88, M2], [1.6, 2.6, 1.4, 1, 118, M]]) k.spikes(x, y, z, 0.85, hh, c, 38, out, { p: h });
  k.spike(0.6, 4.2, 0, 0.8, 1, M2, 36).spike(-0.4, 3.9, 0, 0.7, 0.8, M, 36);
  const t1 = k.part({ role: 'tail', at: [-2.4, 3.4, 0], ax: [0, 1, 0], amp: 12, f: 0.7 });
  const e = chain(k, [-2.3, 3.4], 0, [[1, 0.8, 160, B], [1.1, 0.65, 105, B]], t1);
  k.b(e[0] - 0.1, e[1] - 0.2, 0, 1.4, 1.2, 0.9, M2, { p: t1, t: ['+y', 0.7, 0.8, 0.3] });
  k.b(e[0] + 0.3, e[1] + 0.9, 0, 0.9, 1.1, 0.7, G, { p: t1, t: ['+y', 0.1, 0.2, 0.5] });
  return k.done();
}

/* ── Anubis: the jackal of the sands ───────────────────────────── */
function anubis() {
  const k = make('walk', '#2b2d3a'), B = '#2e303d', B2 = '#434658', G = '#ffc53a', GD = '#c98f1e', BL = '#2f6fd0', CY = '!#5af0ff';
  k.b(-0.4, 3, 0, 4, 1.35, 1.35, B, { t: [['-x', 0.95, 0.9], ['+y', 0.96, 0.8], ['-y', 1, 0.8]], on: [['T', 0, 1, 0.42, 0.58, B2]] });
  k.b(1.3, 2.7, 0, 1.6, 2, 1.8, B, { t: ['+y', 0.85, 0.75] });
  // a cloth of the temple over the back
  k.b(-0.6, 3.15, 0, 1.5, 1.35, 1.6, BL, { t: ['+y', 0.96, 0.85], on: [['S', 0, 1, 0, 0.16, G], ['S', 0, 0.12, 0, 1, G], ['S', 0.88, 1, 0, 1, G], ['T', 0, 0.12, 0, 1, G], ['T', 0.88, 1, 0, 1, G], ['S', 0.4, 0.6, 0.35, 0.75, CY], ['T', 0.42, 0.58, 0, 1, G]] });
  k.legs(1.4, -2, 0.62, 3.3, { w: 0.56, thigh: B, shin: B, foot: B2, claw: G, cuff: G });
  // the broad collar
  k.b(1.75, 3.9, 0, 1.5, 0.85, 2, G, { r: [['z', -24]], t: ['+y', 0.75, 0.7], on: [['F', 0, 1, 0.3, 0.5, BL], ['S', 0, 1, 0.3, 0.5, BL], ['F', 0.38, 0.62, 0.1, 0.8, CY], ['B', 0, 1, 0.3, 0.5, BL], ['F', 0, 1, 0.75, 0.88, GD]] });
  const h = k.part({ role: 'head', at: [1.7, 4.6, 0] });
  k.b(1.85, 4.4, 0, 1, 1.7, 1, B, { p: h, r: [['z', -10]] });
  k.b(2.3, 5.7, 0, 1.4, 1.25, 1.35, B, { p: h, t: ['+x', 0.8, 0.8], on: [['F', 0.04, 0.34, 0.5, 0.74, G], ['F', 0.66, 0.96, 0.5, 0.74, G], ['F', 0.1, 0.28, 0.54, 0.7, CY], ['F', 0.72, 0.9, 0.54, 0.7, CY], ['S', 0.6, 1, 0.5, 0.72, CY], ['S', 0.3, 0.6, 0.54, 0.62, G]] });
  k.b(3.5, 5.75, 0, 1.5, 0.6, 0.75, B, { p: h, t: ['+x', 0.65, 0.65, -0.05], on: [['F', 0.15, 0.85, 0.4, 1, '#0f1016'], ['S', 0.2, 1, 0.2, 0.28, B2], ['T', 0, 0.7, 0.4, 0.6, B2]] });
  k.m(2.1, 6.75, 0.5, 0.55, 2.3, 0.6, B, { p: h, t: [['+y', 0.12, 0.2], ['-y', 0.8, 0.8]], r: [['x', 9], ['z', 5]], on: [['F', 0.22, 0.78, 0.08, 0.8, G], ['F', 0.36, 0.64, 0.12, 0.6, '#e88a5a']] });
  // the striped headcloth falling behind and at the sides
  const stripes = [0.12, 0.36, 0.6, 0.84].map(v => ['S', 0, 1, v, v + 0.12, G]).concat([0.12, 0.36, 0.6, 0.84].flatMap(v => [['B', 0, 1, v, v + 0.12, G], ['F', 0, 1, v, v + 0.12, G]]));
  k.b(1.75, 4.6, 0, 0.8, 2.3, 1.9, BL, { p: h, t: [['+y', 0.8, 0.65], ['-y', 1.1, 1]], r: [['z', 4]], on: stripes });
  k.m(2.1, 4.5, 0.85, 0.55, 1.6, 0.4, BL, { p: h, t: ['+y', 0.9, 0.9], on: stripes });
  k.b(2.4, 6.85, 0, 1.1, 0.25, 1.2, G, { p: h });
  k.spike(3, 6.8, 0, 0.35, 0.8, G, -6, 0, { p: h });
  const t1 = k.part({ role: 'tail', at: [-2.3, 3.9, 0], ax: [0, 1, 0], amp: 14, f: 0.8 });
  const e = chain(k, [-2.2, 4], 0, [[1.2, 0.5, 205, B], [1.3, 0.55, 230, B]], t1);
  k.b(e[0], e[1] - 0.5, 0, 0.7, 0.8, 0.7, G, { p: t1, t: ['-y', 0.4, 0.4] });
  return k.done();
}

export const MYTH_B = { con_bang: con_bang(), bang_phuong: bang_phuong(), hoa_long: hoa_long(), cuu_vi_ho: cuu_vi_ho(), cerberus: cerberus(), nien_thu: nien_thu(), chimera: chimera(), hoa_hau: hoa_hau(), coc_tia: coc_tia(), behemoth: behemoth(), thao_thiet: thao_thiet(), anubis: anubis() };
