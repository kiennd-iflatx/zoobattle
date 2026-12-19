/**
 * Linh Thú shapes (pure, unit tested): turns a creature of spirit-voxels.js (raw boxes of the design page
 * sample/wireframe.html) into the solid it draws, with the page's own rules, so the game shows what the
 * page shows:
 *   - a box is 8 corners from its min corner and size; a `taper` pulls one face's corners in or out
 *     (and shifts them); a group's rotations turn its boxes about their pivots, in order
 *   - texture patches (thin boxes marked so) are not solids: each paints a rectangle on every box face
 *     it lies on (within 0.2 in front of it), in that face's own coordinates, so it follows the taper
 *   - the solid is centred on its bounding box; `floor` is its lowest point
 *   - the rig gives moving parts their motion: wings flap (fliers), the head (the group with the eyes)
 *     nods, side fins and tails swing, tentacles wave, and the tall boxes standing on the floor in the
 *     body are legs (the small ones by them, hooves and claws, swing with them); a group may name its part
 *     (move = { role, ax?, amp, f?, ph? }) or that it has none (still: true); a group the page gives
 *     its own motion (GA) about z, standing on the floor, is a leg too, and one holding the eyes the head
 *   - a shape with `own: true` (species-myth-*.js) names its moving parts itself (a group's `rig`) and paints its
 *     patches by face (a box's 10th entry: [face, u0, u1, w0, w1, colour]): nothing is guessed
 * Then `waveOf` is the page's travelling wave for dragons and serpents, `bodyMotion` its bob / roll.
 *
 *   shapeOf(src)           { parts, anims, floor, top, r, fxr, dim, mv }
 *   faceQuads(part)        the 6 faces: corners (outward winding) + painted patches, each 4 corners
 */

// The 6 faces of a box: corner indices (bit 1 = +x, 2 = +y, 4 = +z) and the outward axis
const FACES = [[0, 2, 6, 4, -1, 0, 0], [1, 5, 7, 3, 1, 0, 0], [0, 4, 5, 1, 0, -1, 0], [2, 3, 7, 6, 0, 1, 0], [0, 1, 3, 2, 0, 0, -1], [4, 6, 7, 5, 0, 0, 1]];
const AX = f => (f[4] ? 0 : f[5] ? 1 : 2), SG = f => f[4] + f[5] + f[6], BIT = [1, 2, 4];
// Per face: the corners c00, c10 (along its first other axis), c01 (along its second), c11
const FC = FACES.map(f => {
  const ax = AX(f), [i0, i1] = [0, 1, 2].filter(i => i !== ax), b = SG(f) > 0 ? BIT[ax] : 0;
  return [b, b | BIT[i0], b | BIT[i1], b | BIT[i0] | BIT[i1]];
});
// Colours the page reads as eyes: the group holding them is the head
const EYES = new Set(['#16181f', '#ff3b30', '#7fd6ff', '#5ec8ff']);
export const MOVES = ['walk', 'waddle', 'fly', 'swim', 'dragon', 'serpent', 'hop', 'crab', 'perch', 'tent', 'slither'];

function rotP(p, [ax, deg, px, py, pz]) {
  const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), q = [p[0] - px, p[1] - py, p[2] - pz];
  let r;
  if (ax === 'z') r = [q[0] * c - q[1] * s, q[0] * s + q[1] * c, q[2]];
  else if (ax === 'x') r = [q[0], q[1] * c - q[2] * s, q[1] * s + q[2] * c];
  else r = [q[0] * c + q[2] * s, q[1], -q[0] * s + q[2] * c];
  return [r[0] + px, r[1] + py, r[2] + pz];
}
function taper(v, [f, ka, kb, oa, ob]) {
  const ax = 'xyz'.indexOf(f[1]), sg = f[0] === '+' ? 1 : -1, [i0, i1] = [0, 1, 2].filter(i => i !== ax);
  const on = i => !!(i & BIT[ax]) === (sg > 0);
  const sel = v.filter((_, i) => on(i)), c0 = sel.reduce((s, p) => s + p[i0], 0) / 4, c1 = sel.reduce((s, p) => s + p[i1], 0) / 4;
  return v.map((p, i) => {
    if (!on(i)) return p;
    const q = [...p];
    q[i0] = c0 + (p[i0] - c0) * ka + (oa || 0); q[i1] = c1 + (p[i1] - c1) * kb + (ob || 0);
    return q;
  });
}
const cen = p => [0, 1, 2].map(i => p.v.reduce((s, q) => s + q[i], 0) / 8);
const ext = (p, i) => [Math.min(...p.v.map(q => q[i])), Math.max(...p.v.map(q => q[i]))];

/** The page's rig: which parts move, about what, how far (degrees), at what phase and rate. */
function rig(sh, gm, c) {
  const P = sh.parts, mv = sh.mv, fly = mv === 'fly';
  if (sh.own) { // its parts are named: groups given the same `rig` move as one
    const made = new Map();
    for (const p of P) {
      const G = gm[p.gi].rig;
      if (G && !made.has(G)) made.set(G, { ...G, pv: G.at.map((v, i) => v - c[i]) });
      if (G) p.an = made.get(G);
      p.cx = cen(p)[0];
    }
    return;
  }
  gm.forEach((G, gi) => {
    if (!gi || !G.r.length || G.still) return;
    const ps = P.filter(p => p.gi === gi);
    if (!ps.length) return;
    const gc = [0, 1, 2].map(i => ps.reduce((s, p) => s + cen(p)[i], 0) / ps.length), [ax0, , px, py, pz] = G.r[0];
    let pv = [px - c[0], py - c[1], pz - c[2]], an = null;
    const low = Math.min(...ps.map(p => ext(p, 1)[0]));
    if (G.move) an = { ax: [0, 0, 1], ph: 0, f: 1, ...G.move, pv, side: gc[2] > 0 ? 1 : -1 };
    // a named motion about z on a group standing on the floor is a leg (a rooster's, a hippocampus's): it
    // steps with the stride like the body's legs, its swing and phase the page's
    else if (G.an && G.an.ax[2] === 1 && !G.an.ax[0] && !G.an.ax[1] && low - sh.floor < 0.05)
      an = { role: 'leg', ax: [0, 0, 1], pv, amp: G.an.amp, ph: G.an.ph || 0, f: G.an.f || 1, side: gc[2] > 0 ? 1 : -1 };
    // a named motion on the group with the eyes is the head: the game's pose turns it as every head
    else if (G.an && G.eye) an = { role: 'head', ax: [0, 0, 1], pv, amp: G.an.amp, ph: G.an.ph || 0, f: G.an.f || 1 };
    // any other motion the page names (GA, a whale's flukes beating up and down): it swings as a tail does
    else if (G.an) an = { role: 'tail', ax: G.an.ax, pv, amp: G.an.amp, ph: G.an.ph || 0, f: G.an.f || 1 };
    else if (mv === 'tent' && ax0 === 'y') {
      let d = [gc[0] - pv[0], 0, gc[2] - pv[2]];
      const L = Math.hypot(d[0], d[2]) || 1;
      d = d.map(x => x / L);
      an = { role: 'tentacle', ax: [-d[2], 0, d[0]], pv: [pv[0] + d[0] * 0.7, ps.reduce((m, p) => Math.max(m, ext(p, 1)[1]), -9), pv[2] + d[2] * 0.7], amp: 16, ph: Math.atan2(d[2], d[0]) * 2, f: 0.8 };
    } else if (ax0 === 'x' && Math.abs(gc[2]) > 0.8) an = { role: fly ? 'wing' : 'side', ax: [1, 0, 0], pv, amp: (fly ? 34 : mv === 'crab' ? 14 : 10) * (gc[2] > 0 ? -1 : 1), ph: 0, f: fly ? 1.5 : 1 };
    else if (G.eye && gc[0] >= pv[0] - 0.1) {
      if (ax0 !== 'z') pv = [pv[0], Math.min(...ps.map(p => ext(p, 1)[0])), pv[2]];
      an = { role: 'head', ax: [0, 0, 1], pv, amp: mv === 'perch' ? 7 : 4, ph: 1.2, f: mv === 'perch' ? 0.5 : 1 };
    } else if (ax0 === 'y' && Math.abs(gc[2]) > 1) an = { role: 'fin', ax: [0, 1, 0], pv, amp: (mv === 'swim' ? 18 : 9) * (gc[2] > 0 ? 1 : -1), ph: 0.5, f: 0.7 };
    else if (gc[0] < pv[0] - 0.1 && Math.abs(gc[2]) < 0.8) an = { role: 'tail', ax: [0, 1, 0], pv, amp: mv === 'perch' ? 10 : 18, ph: 0, f: 1.3 };
    if (an) ps.forEach(p => { p.an = an; });
  });
  if (['walk', 'waddle', 'fly', 'crab', 'swim'].includes(mv)) {
    const body = P.filter(p => p.gi === 0 && !p.an), gnd = body.filter(p => ext(p, 1)[0] - sh.floor < 0.05);
    const legs = gnd.filter(p => {
      const h = ext(p, 1)[1] - ext(p, 1)[0], w = Math.max(ext(p, 0)[1] - ext(p, 0)[0], ext(p, 2)[1] - ext(p, 2)[0]);
      return h >= 0.35 && h >= 0.6 * w && w < 1.8;
    });
    if (legs.length >= 2) {
      const mx = legs.reduce((s, p) => s + cen(p)[0], 0) / legs.length, two = legs.length <= 2;
      for (const p of legs) {
        const q = cen(p), [x0, x1] = ext(p, 0), [z0, z1] = ext(p, 2);
        p.an = { role: 'leg', ax: [0, 0, 1], pv: [q[0], ext(p, 1)[1], q[2]], amp: fly ? 10 : mv === 'waddle' ? 16 : 22, ph: (two ? 0 : (q[0] > mx ? 0 : Math.PI)) + (q[2] > 0 ? Math.PI : 0), f: 1, box: [x0, x1, z0, z1], front: q[0] > mx, side: q[2] > 0 ? 1 : -1 };
      }
      // hooves, claws and toes standing by a leg swing with it
      for (const p of gnd) if (!p.an && ext(p, 1)[1] - ext(p, 1)[0] < 0.4) {
        const q = cen(p), l = legs.find(L => q[0] > L.an.box[0] - 0.6 && q[0] < L.an.box[1] + 0.6 && q[2] > L.an.box[2] - 0.3 && q[2] < L.an.box[3] + 0.3);
        if (l) p.an = l.an;
      }
    }
  }
  // front or hind, for the legs of named groups (the body's legs know it already)
  const L = [...new Set(P.map(p => p.an).filter(an => an && an.role === 'leg'))];
  const mx = L.reduce((t, an) => t + an.pv[0], 0) / (L.length || 1);
  for (const an of L) if (an.front === undefined) an.front = an.pv[0] > mx + 0.01;
  for (const p of P) p.cx = cen(p)[0];
}

/** Build a creature: its solid parts, their anims, its size and the ring its aura stands on. */
export function shapeOf(src) {
  const groups = src.groups, base = src.c, parts = [];
  const gm = groups.map(G => ({ r: G.r, an: G.an, rig: G.rig, move: G.move, still: G.still, eye: G.b.some(b => b[7] === 1 && EYES.has(b[6])) }));
  groups.forEach((G, gi) => {
    const mk = b => {
      const [x, y, z, sx, sy, sz, k] = b;
      return { col: k || base, tap: b[8] || null, v: Array.from({ length: 8 }, (_, i) => [x + (i & 1 ? sx : 0), y + (i & 2 ? sy : 0), z + (i & 4 ? sz : 0)]), fd: FACES.map((_, fi) => (b[9] || []).filter(d => d[0] === fi).map(([, u0, u1, w0, w1, col]) => ({ col, u: [u0, u1], w: [w0, w1] }))) };
    };
    const geo = G.b.filter(b => b[7] !== 1).map(mk), dec = G.b.filter(b => b[7] === 1).map(mk);
    const rect = (v, f, ax) => [0, 1, 2].filter(i => i !== ax).map(i => { const vs = f.slice(0, 4).map(j => v[j][i]); return [Math.min(...vs), Math.max(...vs)]; });
    for (const d of dec) FACES.forEach((f, fi) => {
      const ax = AX(f), sg = SG(f), dc = d.v[f[0]][ax], dr = rect(d.v, f, ax);
      for (const g of geo) {
        const pc = g.v[f[0]][ax], dist = (dc - pc) * sg;
        if (dist < -0.02 || dist > 0.2) continue;
        const gr = rect(g.v, f, ax);
        if (dr.some((r, i) => r[1] <= gr[i][0] + 0.01 || r[0] >= gr[i][1] - 0.01)) continue;
        const uv = dr.map((r, i) => { const [l, h] = gr[i], w = h - l; return [Math.max(0, (r[0] - l) / w), Math.min(1, (r[1] - l) / w)]; });
        g.fd[fi].push({ col: d.col, u: uv[0], w: uv[1] });
      }
    });
    for (const g of geo) {
      if (g.tap) for (const t of Array.isArray(g.tap[0]) ? g.tap : [g.tap]) g.v = taper(g.v, t);
      for (const r of G.r) g.v = g.v.map(p => rotP(p, r));
      g.gi = gi;
      parts.push(g);
    }
  });
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const p of parts) for (const q of p.v) q.forEach((v, i) => { mn[i] = Math.min(mn[i], v); mx[i] = Math.max(mx[i], v); });
  const c = mn.map((v, i) => (src.own && i === 2 ? 0 : (v + mx[i]) / 2)); // (own: the spine stays at z = 0, whatever an arm held out)
  for (const p of parts) p.v = p.v.map(q => q.map((v, i) => v - c[i]));
  const sh = {
    mv: src.mv, own: !!src.own, seat: src.seat === undefined ? undefined : src.seat - c[0], parts, // seat: where along the body a rider sits
    r: Math.max(...parts.flatMap(b => b.v.map(p => Math.hypot(...p)))),
    dim: mx.map((v, i) => v - mn[i]), floor: mn[1] - c[1], top: mx[1] - c[1],
    fxr: Math.max(Math.abs(mn[0] - c[0]), Math.abs(mx[0] - c[0]), Math.abs(mn[2] - c[2]), Math.abs(mx[2] - c[2])) * 0.85 + 0.6,
  };
  rig(sh, gm, c);
  sh.anims = [...new Set(parts.map(p => p.an).filter(Boolean))];
  if (sh.own) sh.anims.sort((a, b) => !!b.front - !!a.front); // the front legs first (the left one, then the right)
  // The torso: the biggest still box of the body; its top is the back a rider sits on
  const still = parts.filter(p => (sh.own || p.gi === 0) && !p.an);
  const vol = p => (ext(p, 0)[1] - ext(p, 0)[0]) * (ext(p, 1)[1] - ext(p, 1)[0]) * (ext(p, 2)[1] - ext(p, 2)[0]);
  const torso = (still.length ? still : parts).reduce((a, b) => (vol(b) > vol(a) ? b : a));
  sh.back = ext(torso, 1)[1] - sh.floor;
  sh.torso = { x: ext(torso, 0), y: ext(torso, 1), z: ext(torso, 2) };
  return sh;
}

/** A part's faces: 4 corners each in outward order, and the patches painted on it (4 corners each). */
export function faceQuads(p) {
  const pc = cen(p);
  return FACES.map((f, fi) => {
    const [c00, c10, c01, c11] = FC[fi].map(i => p.v[i]);
    let quad = [c00, c10, c11, c01];
    // outward winding: the normal (Newell) must point away from the box's centre
    const n = [0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const a = quad[i], b = quad[(i + 1) % 4];
      n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const fcn = [0, 1, 2].map(i => quad.reduce((s, q) => s + q[i], 0) / 4);
    const flip = n[0] * (fcn[0] - pc[0]) + n[1] * (fcn[1] - pc[1]) + n[2] * (fcn[2] - pc[2]) < 0;
    if (Math.hypot(...n) < 1e-9) return null; // a face pinched to a line by a taper
    const order = q => (flip ? [q[0], q[3], q[2], q[1]] : q);
    quad = order(quad);
    const bl = (u, v) => { const q = c00.map((x, i) => x + (c10[i] - x) * u), w = c01.map((x, i) => x + (c11[i] - x) * u); return q.map((x, i) => x + (w[i] - x) * v); };
    const patches = p.fd[fi].map(d => ({ col: d.col, q: order([bl(d.u[0], d.w[0]), bl(d.u[1], d.w[0]), bl(d.u[1], d.w[1]), bl(d.u[0], d.w[1])]) }));
    return { q: quad, patches };
  });
}

const W = 6.5; // the page's base rate (rad/s)
/** The angle (radians) a moving part stands at, time T (s). */
export const animAngle = (an, T) => an.amp * Math.PI / 180 * Math.sin(W * an.f * T + an.ph);
/** Dragons ride a wave along their length (up), serpents swing sideways: the offset of a part at x. */
export function waveOf(mv, r, cx, T) {
  if (mv === 'dragon') return { y: r * 0.05 * Math.sin(cx * 0.8 - W * 0.5 * T), z: 0 };
  if (mv === 'serpent') return { y: 0, z: r * 0.08 * Math.sin(cx * 0.75 - W * 0.5 * T) };
  return null;
}
/** The whole body's bob (fraction of r) and roll (rad) for a way of moving, while it goes along. */
export function bodyMotion(mv, T) {
  if (mv === 'walk') return { up: 0, roll: 0.035 * Math.sin(W * T) };
  if (mv === 'waddle') return { up: 0.045 * Math.abs(Math.sin(W * 0.5 * T)), roll: 0.09 * Math.sin(W * 0.5 * T) };
  if (mv === 'fly') return { up: 0.05 * Math.sin(W * 0.5 * T), roll: 0 };
  if (mv === 'swim') return { up: 0.03 * Math.sin(W * 0.5 * T), roll: 0 };
  if (mv === 'dragon' || mv === 'serpent') return { up: 0.04 * Math.sin(W * 0.3 * T), roll: 0 };
  return { up: 0, roll: 0 };
}
