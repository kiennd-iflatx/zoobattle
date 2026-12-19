/**
 * The Linh Thú built by hand (species-myth-*.js): small helpers that write a creature in the form spirit-shape.js reads
 * (spirit-voxels.js has the same form, generated): { mv (= spirits.species.<id>.way), c, groups }. It faces +x, y is up,
 * its feet stand on y = 0, a body is about 5 units long (game-data `len` sets its metres). One mesh a moving part, one
 * vertex-coloured material; a colour '!#rrggbb' shines (eyes, magic), '+#rrggbb' is a little brighter than paint (snow white). A box: [x, y, z (min corner), w, h, d, colour, 0,
 * taper], taper = [face ('+x' … '-z'), ka, kb, oa, ob]: that face's two other axes (in x, y, z order) × ka, kb, then moved
 * by oa, ob: 0.1, 0.1 = a spike, 1, 1, 2 = leaning. The motions (move.role): head leg wing side tail fin tentacle.
 */
const FLIP = { '+z': '-z', '-z': '+z' };
const mirTaper = t => t && (t[0][1] === 'z' ? [FLIP[t[0]], ...t.slice(1)] : [t[0], t[1], t[2], t[3] || 0, -(t[4] || 0)]);
/** A box on the other side. */
export const mir = ([x, y, z, w, h, d, c, p, t]) => [x, y, -z - d, w, h, d, c, p, mirTaper(t)];
/** Boxes and their mirror images. */
export const both = (...bs) => [...bs, ...bs.map(mir)];
/** A box in the middle (z = 0), and one at z (its inner side). */
export const bx = (x, y, w, h, d, c, t) => [x, y, -d / 2, w, h, d, c, 0, t];
export const bz = (x, y, z, w, h, d, c, t) => [x, y, z, w, h, d, c, 0, t];
/** Paint on every face it touches. */
export const paint = (x, y, z, w, h, d, c) => [x, y, z, w, h, d, c, 1];

/** Groups: the body (the first one of a creature), one that turns about a point, one only placed turned, and a left-right pair. */
const flat = bs => bs.flatMap(b => (typeof b[0] === 'number' ? [b] : flat(b))); // boxes, and lists of boxes
export const body = (...b) => ({ r: [], b: flat(b) });
export const part = (move, at, b, turns = []) => ({ r: [['z', 0, ...at], ...turns.map(([ax, deg]) => [ax, deg, ...at])], b: flat(b), move });
export const fixed = (at, turns, b) => ({ r: turns.map(([ax, deg]) => [ax, deg, ...at]), b: flat(b), still: true });
export function pair(g) {
  const move = g.move && { ...g.move, ...(g.move.role === 'leg' ? { ph: (g.move.ph || 0) + Math.PI } : { amp: -g.move.amp }) };
  return [g, { ...g, move, b: g.b.map(mir), r: g.r.map(([ax, deg, x, y, z]) => [ax, ax === 'z' ? deg : -deg, x, y, -z]) }];
}

/**
 * Two legs (left and right): hip height, how far from the middle, thickness; `hind` bends back; foot colour.
 * @returns two groups
 */
export function legs({ x, z, hip, w = 0.8, d = w, col, foot = col, footH = 0.35, toe = 0.35, hind = false, thigh = 1.5, thighCol = col, shin = col }) {
  const k = hip * 0.45, back = hind ? -0.35 : 0.1;
  return pair(part({ role: 'leg', amp: 20, ph: hind ? Math.PI : 0 }, [x, hip, z + d / 2], [
    bz(x - w * thigh / 2, k, z - d * 0.1, w * thigh, hip - k + 0.5, d * 1.25, thighCol, ['-y', 0.62, 0.8, back, 0]),
    bz(x - w / 2 + back, footH, z, w, k - footH + 0.05, d, shin, ['-y', 0.9, 0.9, -back * 0.6, 0]),
    bz(x - w / 2 + back * 0.4 - 0.05, 0, z - 0.06, w + toe, footH, d + 0.12, foot),
  ]));
}

/** A lion's, wolf's or bear's trunk from rump (x 0) to chest (x L), its back at `top`. @returns boxes */
export const trunk = ({ L, top, h, w, col, chest = col, belly = col }) => [
  bx(0, top - h * 0.95, L * 0.36, h * 0.9, w * 0.95, col, ['-x', 0.75, 0.75, 0, 0]),
  bx(L * 0.32, top - h * 0.86, L * 0.32, h * 0.8, w * 0.84, belly),
  bx(L * 0.55, top - h, L * 0.45, h * 1.08, w * 1.1, chest, ['+x', 0.82, 0.8, 0.1, 0]),
];

/** A feathered wing spread out from the shoulder `at`, raised `up` degrees, swept back `sweep`, its
 * feathers hanging down `tilt` (so it shows its face to whoever looks from the front). @returns two groups */
export function birdWings({ at, span, chord, up = 74, sweep = 6, tilt = 30, n = 6, cols: [bone, mid, tip, cover = mid], amp = 16, f = 0.4, role = 'wing', fan = 1.25 }) {
  const [x, y, z] = at, step = span / n, b = [
    bz(x - 0.35, y - 0.2, z, 0.85, 0.42, span * 0.55, bone, ['+z', 0.8, 0.8, -0.1, 0]),
    bz(x - 0.4, y - 0.16, z + span * 0.5, 0.7, 0.34, span * 0.5, bone, ['+z', 0.4, 0.5, -0.5, 0]),
    bz(x - chord * 0.52, y - 0.02, z + 0.1, chord * 0.58, 0.24, span * 0.8, cover, ['+z', 0.7, 0.8, -0.1, 0]),
  ];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), len = chord * (0.75 + 0.5 * Math.sin(u * 2.4));
    b.push(bz(x - len, y - 0.12 - (i % 2) * 0.06, z + 0.05 + i * step, len, 0.14, step * 1.08, i % 2 ? tip : mid, ['-x', 1, fan * 0.9, 0, (i + 0.5) * step * (fan - 1) + 0.1]));
  }
  return pair(part({ role, ax: [1, 0, 0], amp: -amp, f }, at, b, [['z', tilt], ['y', -sweep], ['x', -up]]));
}

/** A dragon's or a bat's wing: bones fanned out over skin. @returns two groups */
export function skinWings({ at, span, chord, up = 74, sweep = 6, tilt = 30, n = 3, bone, skin, skin2 = skin, claw = bone, amp = 14, f = 0.35, role = 'wing' }) {
  const [x, y, z] = at, step = span / n, b = [
    bz(x - 0.3, y - 0.2, z, 0.6, 0.45, span * 0.5, bone, ['+z', 0.8, 0.8, 0.3, 0]),
    bz(x + 0.02, y - 0.16, z + span * 0.48, 0.5, 0.36, span * 0.55, bone, ['+z', 0.4, 0.5, -1.1, 0]),
    bz(x + 0.3, y - 0.1, z + span * 0.46, 0.75, 0.3, 0.3, claw, ['+x', 0.15, 0.15, 0.2, 0]),
  ];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, len = chord * (0.85 + 0.35 * Math.sin(u * 2.6)), wide = 1.22;
    b.push(bz(x - len, y - 0.06, z + i * step, len + 0.15 - u * 0.3, 0.1, step * 1.02, i % 2 ? skin2 : skin, ['-x', 1, wide, 0, (i + 0.5) * step * (wide - 1)]));
    b.push(bz(x - len * 1.2, y - 0.12, z + (i + 1) * step - 0.12, len * 1.2, 0.24, 0.24, bone, ['-x', 0.3, 0.3, 0, (i + 1) * step * (wide - 1)]));
  }
  return pair(part({ role, ax: [1, 0, 0], amp: -amp, f }, at, b, [['z', tilt], ['y', -sweep], ['x', -up]]));
}

/** A row of back spikes leaning back, from x0 to x1 (heights y0 to y1). @returns boxes */
export const spikes = ({ x0, x1, y0, y1 = y0, n, size, col, thick = 0.22, lean = -0.5 }) => Array.from({ length: n }, (_, i) => {
  const u = n > 1 ? i / (n - 1) : 0, s = Array.isArray(size) ? size[0] + (size[1] - size[0]) * u : size;
  return bx(x0 + (x1 - x0) * u - s * 0.35, y0 + (y1 - y0) * u - 0.1, s * 0.7, s, thick, col, ['+y', 0.12, 0.5, lean * s, 0]);
});

/** A dragon's head: its jaws open, nose to +x, the back of the skull at (x, y). @returns boxes */
export const dragonHead = ({ x, y, s = 1, col, jaw = col, horn, eye, mouth = '#7a1f1f', fin = null, hornLen = 1.6, hornUp = 0.9, nose = col, teeth = '#fff6e0' }) => [
  bx(x, y, 1.5 * s, 1.25 * s, 1.5 * s, col, ['+x', 0.85, 0.9, -0.1 * s, 0]),
  bx(x + 1.35 * s, y + 0.18 * s, 1.5 * s, 0.75 * s, 1.15 * s, nose, ['+x', 0.7, 0.7, -0.1 * s, 0]),
  bx(x + 0.7 * s, y - 0.12 * s, 1.7 * s, 0.32 * s, 0.95 * s, mouth, ['+x', 1, 0.8, -0.15 * s, 0]),
  bx(x + 0.5 * s, y - 0.5 * s, 2 * s, 0.4 * s, 1.1 * s, jaw, ['+x', 0.7, 0.65, -0.45 * s, 0]),
  ...both(
    bz(x + 0.95 * s, y + 0.6 * s, 0.56 * s, 0.5 * s, 0.32 * s, 0.22 * s, eye),
    bz(x + 0.75 * s, y + 0.9 * s, 0.4 * s, 0.9 * s, 0.26 * s, 0.4 * s, horn, ['+x', 0.5, 0.5, -0.1 * s, 0]),
    bz(x - 0.1 * s, y + 0.85 * s, 0.35 * s, 0.42 * s, hornLen * s, 0.36 * s, horn, ['+y', 0.2, 0.2, -hornUp * hornLen * s, 0.3 * s]),
    bz(x + 2.3 * s, y - 0.22 * s, 0.22 * s, 0.22 * s, 0.45 * s, 0.16 * s, teeth, ['-y', 0.2, 0.2, 0, 0]),
    ...(fin ? [bz(x - 0.5 * s, y - 0.15 * s, 0.6 * s, 0.9 * s, 1.1 * s, 0.18 * s, fin, ['-x', 1.35, 1, 0.25 * s, 0.75 * s])] : []),
  ),
];
