/**
 * Plays a code-name effect (skill-fx/vfx-names.js: `hoa.impact.3`, `common.heal`…) with the libraries the game
 * already has, so a beast's skill or the battle only names it:
 *
 *   playVfx(name, { from, to, at, model, dir, scale, targets, onShake, onHitStop, onHit })   → { name, sec, stop(), done }
 *       (null for an unknown name)
 *       from: the caster's feet {x, y, z} · to: the target's feet · at: one spot (both, when from / to are left out)
 *       model: a body ({ g } or an Object3D) a cast / loop / status plays on (it may move: a loop follows it)
 *       dir {x, z}: the way a hit pushes (default from → to) · scale: × every size (a big beast)
 *       targets: the bodies or feet a group skill reaches (a chain jumps over them; spare spots when fewer than 3)
 *       onShake(strength 0..1), onHitStop(sec), onHit(index): the game's camera shake, hit-stop and damage, called
 *       at the beats the signature skills mark (the library shakes and stops nothing itself)
 *   preloadVfx()      load and bake ahead the pixel films the names use (a mode starting) · vfxFilmIds()
 *   vfxStats()        { live, pieces: { pool: drawn } } · vfxCost()  ms spent here since the last call (the lab's meter)
 *
 * What draws: gpu-particles.js pools (ring, puff, spark, sparkGlow, chip, swirl, streak: one draw call per pool for
 * every effect, written once when an effect starts and moved by the vertex shader, nothing per piece per frame),
 * fx.js fxImpact (the shared blow pool, recoloured per element), pixel-fx.js films (one block mesh; medium quality up)
 * and fx.js stars. No mesh, material or draw call of its own. Counts scale with Settings.qualityProfile().vfx (low
 * 0.35, medium 0.75, high 1; reduce motion 0.35 at most). Delayed parts (a splash, a film, a loop's bursts) wait on
 * fx.js's ticker (stepped by updateFx inside the frame hooks): no frame loop of its own.
 */
import { Settings } from '../settings.js';
import { getWorld, getEngine } from '../state.js';
import { addFxTicker, fxImpact, fxStars } from '../fx.js';
import { putParticle as put, gpStats } from '../gpu-particles.js';
import { pixelFx, loadPixelFx, warmPixelFxSoon } from '../pixel-fx.js';
import { RAMP, impactPlan, filmOptions } from './skill-fx-rules.js';
import { FILM_LEAN } from './index.js';
import { vfxLayers, parseVfx, travelSec, vfxSec, LOOK, SKILL_EL, VFX_NAMES, MAX_SEC, SPARE_TARGETS } from './vfx-names.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const level = () => { const q = Settings.get('quality'); return q === 'low' || q === 'medium' ? q : 'high'; };
const share = () => {
  const s = (Settings.qualityProfile() || {}).vfx || 1;
  return Settings.get('reduceMotion') ? Math.min(s, 0.35) : s;
};
const P = o => ({ x: (o && o.x) || 0, y: (o && o.y) || 0, z: (o && o.z) || 0 });
const gOf = m => (m ? (m.isObject3D ? m : m.g || null) : null);
const rgbs = new Map(); // a colour's [r, g, b] (0..1), made once per colour
const rgb = hex => { let c = rgbs.get(hex); if (!c) { c = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]; rgbs.set(hex, c); } return c; };

let costMs = 0;
const live = [];

/* ── Pieces (each a record in a shared pool) ──────────────────────── */

// `keep`: a count that stands at every level (the blow drawn from particles stands in for one whole splash)
function count(l) { return l.keep ? l.n : Math.max(1, Math.round((l.n || 1) * share())); }
function colorOf(l, i) { const c = l.colors || [l.color]; return rgb(c[i % c.length]); }

function ring(p, l, k) {
  const [r, g, b] = rgb(l.color);
  put('ring', p.x, p.y + 0.12, p.z, l.t || 0, 0, 0, 0, l.dur, r, g, b, 0.9, l.from * k, l.to * k, l.width, 0, 0, 0, 0, 0);
}

function puffs(p, l, k, ctx) {
  const n = count(l), sp = (l.spread || 1) * k;
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i);
    let a = (i / n) * TAU + rnd(0, 0.6);
    if (l.mode === 'back') a = Math.atan2(-ctx.dir.z, -ctx.dir.x) + rnd(-0.8, 0.8);
    const c = Math.cos(a), s = Math.sin(a), y = p.y + (l.y || 0) + rnd(0, 0.3);
    const s1 = (l.size || 0.35) * k * rnd(0.8, 1.2);
    let x = p.x + c * 0.15 * sp, z = p.z + s * 0.15 * sp, vx = c * sp * rnd(0.8, 1.6), vz = s * sp * rnd(0.8, 1.6);
    let vy = (l.rise || 0.5) * rnd(0.5, 1.2);
    if (l.mode === 'up') { vx *= 0.25; vz *= 0.25; }
    if (l.mode === 'in') { // start out, drawn in to a stop at the middle (a puff reaches A + B·dur/2)
      x = p.x + c * sp * 1.3; z = p.z + s * sp * 1.3; vx = -c * sp * 2.6 / l.dur; vz = -s * sp * 2.6 / l.dur;
    }
    if (l.mode === 'sink') { vx *= 0.3; vz *= 0.3; vy = (l.rise || -0.4) * rnd(0.7, 1.2); }
    put('puff', x, y, z, l.t + rnd(0, 0.08), vx, vy, vz, l.dur * rnd(0.85, 1), r, g, b, 0.95, s1 * 0.35, s1, rnd(-2, 2), rnd(0, 3), rnd(0, 3), 0, 0, 0);
  }
}

function sparks(p, l, k) {
  const n = count(l);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i), a = (i / n) * TAU + rnd(0, 0.5), sp = (l.speed || 2) * k * rnd(0.6, 1.2);
    put(l.glow ? 'sparkGlow' : 'spark', p.x, p.y + (l.y || 0), p.z, l.t + rnd(0, 0.06), Math.cos(a) * sp, (l.up || 2) * rnd(0.5, 1.1), Math.sin(a) * sp,
      l.dur * rnd(0.8, 1), r, g, b, 1, (l.size || 0.7) * k, rnd(-10, 10), rnd(0, 3), rnd(0, 3), l.glow || 0, p.y + 0.05, 0, 0);
  }
}

function chips(p, l, k) {
  const n = count(l);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i), a = rnd(0, TAU), sp = (l.speed || 1) * rnd(0.4, 1);
    put('chip', p.x + Math.cos(a) * 0.1, p.y + (l.y || 0), p.z + Math.sin(a) * 0.1, l.t + rnd(0, 0.08),
      Math.cos(a) * sp, (l.up || 2) * rnd(0.6, 1.15), Math.sin(a) * sp, l.dur * rnd(0.8, 1), r, g, b, 1,
      (l.size || 0.15) * k * rnd(0.75, 1.25), rnd(-9, 9), rnd(0, 3), rnd(0, 3), l.grav || 0, l.sway ? l.sway * rnd(0.6, 1.2) : 0, rnd(0, TAU), rnd(0, 3));
  }
}

function swirl(p, l, k) {
  const n = count(l), turn = (l.turn || 5) * (Math.random() < 0.5 ? 1 : -1);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i);
    put('swirl', p.x, p.y + (l.y || 0), p.z, l.t + rnd(0, l.stagger || 0), 0, (l.rise || 0) * rnd(0.7, 1.3), 0, l.dur * rnd(0.85, 1),
      r, g, b, 1, (l.size || 0.12) * k * rnd(0.8, 1.2), l.r0 * k * rnd(0.85, 1.15), l.r1 * k * rnd(0.85, 1.15), turn * rnd(0.8, 1.2),
      (i / n) * TAU + rnd(0, 0.5), rnd(-6, 6), 0, 0);
  }
}

/** Streaks: 'in' drawn to the middle, 'out' thrown out, 'up' rising round the body, 'down' falling on it, 'side' swept round. */
function streaks(p, l, k) {
  const n = count(l), reach = (l.reach || 1.5) * k, y0 = p.y + (l.y || 0);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i), a = (i / n) * TAU + rnd(0, 0.6), c = Math.cos(a), s = Math.sin(a);
    const dur = l.dur * rnd(0.85, 1.1), t0 = l.t + rnd(0, l.stagger || 0.04), d0 = (l.width || 0.05) * rnd(0.8, 1.2), d1 = (l.len || 0.6) * k * rnd(0.8, 1.2);
    let rec;
    if (l.mode === 'in' || l.mode === 'out') {
      const up = rnd(-0.25, 0.75), h = Math.sqrt(1 - up * up), dx = c * h, dy = up, dz = s * h, v = reach * 2 / dur;
      rec = l.mode === 'in'
        ? { x: p.x + dx * reach, y: y0 + dy * reach * 0.6, z: p.z + dz * reach, vx: -dx * v, vy: -dy * v * 0.6, vz: -dz * v }
        : { x: p.x + dx * 0.2, y: y0 + dy * 0.2, z: p.z + dz * 0.2, vx: dx * v, vy: dy * v * 0.6, vz: dz * v };
      rec.e = [0, 0, 1];
    } else if (l.mode === 'up') {
      const rr = reach * rnd(0.5, 1);
      rec = { x: p.x + c * rr, y: y0, z: p.z + s * rr, vx: 0, vy: rnd(3.2, 4.6) * k, vz: 0, e: [0, 0, 1] };
    } else if (l.mode === 'down') {
      const rr = reach * rnd(0.2, 1);
      rec = { x: p.x + c * rr, y: y0 + rnd(0, 0.6), z: p.z + s * rr, vx: 0, vy: -rnd(2.5, 3.5), vz: 0, e: [3, p.y + 0.05, 0] };
    } else { // side: swept round the middle
      const rr = reach * rnd(0.25, 0.5), v = reach * 2 / dur;
      rec = { x: p.x + c * rr, y: y0 + rnd(-0.3, 0.4), z: p.z + s * rr, vx: -s * v, vy: 0, vz: c * v, e: [0, 0, 1] };
    }
    put('streak', rec.x, rec.y, rec.z, t0, rec.vx, rec.vy, rec.vz, dur, r, g, b, 1, d0, d1, 0, 0, rec.e[0], rec.e[1], rec.e[2], 0);
  }
}

/** A travel's body: pieces flying from → to together (stretched along the flight); `rock`: lobbed and bouncing. */
function body(ctx, l, k) {
  const { from, to } = ctx, fly = ctx.fly, n = l.rock ? l.n : count(l);
  const dx = to.x - from.x, dz = to.z - from.z, dist = Math.hypot(dx, dz) || 1, px = -dz / dist, pz = dx / dist;
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i), off = (l.side || 0) + rnd(-1, 1) * (l.spread || 0), up = rnd(-1, 1) * (l.spread || 0);
    const x = from.x + px * off, z = from.z + pz * off, y = from.y + (l.y || 0.9) + up, lag = i * 0.03;
    if (l.rock) {
      const G = 14, T = fly, vy = (0.02 - y + 0.5 * G * T * T) / T;
      put('chip', x, y, z, lag, dx / T, vy, dz / T, T + 0.45, r, g, b, 1, l.width * rnd(0.7, 1.2), rnd(-8, 8), rnd(0, 3), rnd(0, 3), G, 0, 0, rnd(0, 3));
    } else if (l.wave) { // weaving round the line (tier 2 and 3: a helix)
      put('streak', x, y, z, lag, dx / fly, (to.y - from.y) / fly, dz / fly, fly * 1.1, r, g, b, 1, l.width * rnd(0.8, 1.15), l.len * rnd(0.8, 1.1), l.wave.amp, l.wave.freq, 0, 0, 3, l.wave.phase + i * 0.5);
    } else {
      put('streak', x, y, z, lag, dx / fly, (to.y - from.y) / fly, dz / fly, fly * 1.1, r, g, b, 1, l.width * rnd(0.8, 1.15), l.len * rnd(0.8, 1.1), 0, 0, 0, -50, 0, 0);
    }
  }
}

/** A travel's trail: pieces left along the path as the body passes (each starts when the body is there). */
function trail(ctx, l, k) {
  const { from, to } = ctx, fly = ctx.fly, n = count(l);
  for (let i = 0; i < n; i++) {
    const u = (i + rnd(0.2, 0.8)) / n, t0 = u * fly;
    const p = { x: from.x + (to.x - from.x) * u + rnd(-0.12, 0.12), y: from.y + (to.y - from.y) * u, z: from.z + (to.z - from.z) * u + rnd(-0.12, 0.12) };
    const one = { ...l, n: 1, t: t0, dur: l.life, y: (l.y || 0.9) + rnd(-0.12, 0.12) };
    if (l.piece === 'puff') puffs(p, { ...one, spread: 0.25, rise: 0.4, mode: 'out', colors: [l.colors[i % l.colors.length]] }, k, ctx);
    else if (l.piece === 'spark' || l.piece === 'sparkGlow') sparks(p, { ...one, colors: [l.colors[i % l.colors.length]], speed: 0.7, up: 1, glow: l.piece === 'sparkGlow' ? 0.5 : 0 }, k);
    else if (l.piece === 'chip') chips(p, { ...one, colors: [l.colors[i % l.colors.length]], speed: 0.5, up: 0.6, grav: 2.5, sway: 2 }, k);
    else if (l.piece === 'swirl') swirl(p, { ...one, colors: [l.colors[i % l.colors.length]], r0: 0.2, r1: 0.5, turn: 9, rise: 0.4 }, k);
    else if (l.piece === 'streak') streaks(p, { ...one, colors: [l.colors[i % l.colors.length]], mode: 'out', width: l.size, len: 0.35, reach: 0.5 }, k);
  }
}

/* ── Signature parts: standing shapes, strokes, flights ─────────────── */

const segRec = (ax, ay, az, bx, by, bz, t0, dur, w, col, flick = 0) =>
  put('streak', ax, ay, az, t0, bx - ax, by - ay, bz - az, dur, col[0], col[1], col[2], 1, w, 0, 0, 0, 0, 0, 2, flick);

/** Standing shapes (gpu-particles stake pools): round a point, at its middle, or in a line from the caster on past the target. */
function stakes(p, l, ctx, h) {
  const n = Math.max(1, Math.round(l.n * Math.max(0.5, share()))), k = ctx.k, low = level() === 'low';
  const rows = l.place === 'line' && l.rows ? 2 : 1, a0 = rnd(0, TAU);
  for (let i = 0; i < n * rows; i++) {
    let x = p.x, z = p.z, yaw = rnd(0, TAU), size = l.size * k;
    const j = Math.floor(i / rows), t0 = (l.t || 0) + j * (l.stagger || 0);
    if (l.place === 'ring') {
      const a = a0 + (j / n) * TAU + (l.spinOff || 0) + rnd(-0.12, 0.12), r = l.radius * k * rnd(0.9, 1.1);
      x += Math.cos(a) * r; z += Math.sin(a) * r;
      const fx = l.face === 'in' ? -Math.cos(a) : Math.cos(a), fz = l.face === 'in' ? -Math.sin(a) : Math.sin(a);
      yaw = Math.atan2(fx, fz);
    } else if (l.place === 'line') {
      const { from, to, dir } = ctx, len = Math.hypot(to.x - from.x, to.z - from.z) + (l.ahead || 0), u = (j + 1) / n;
      const side = rows > 1 ? (i % 2 ? 1 : -1) * l.rows * 0.5 : 0;
      x = from.x + dir.x * len * u - dir.z * side + rnd(-0.1, 0.1); z = from.z + dir.z * len * u + dir.x * side + rnd(-0.1, 0.1);
      yaw = Math.atan2(dir.x, dir.z) + rnd(-0.3, 0.3);
      size *= 1 + ((l.grow || 1) - 1) * u;
    }
    const [r, g, b] = colorOf(l, i);
    put(l.shape, x, p.y, z, t0, yaw, (l.from || 0) * k, l.spin || 0, l.dur, r, g, b, 1, size * rnd(0.88, 1.12), l.stretch || 1, l.tilt0 || 0, l.tilt1 || 0, l.inT || 0.2, l.outT || 0.75, 0, 0);
    // a landing's dust and sparks once per shape; low keeps only the beats and the blows (the rest is the tail)
    if (l.land) shifted(low ? l.land.filter(q => q.k === 'beat' || q.k === 'splash') : l.land, ctx, h, t0 + (l.inT || 0.2) * l.dur, { x, y: p.y, z });
  }
}

/** A lightning stroke from P to Q: a zigzag of still segments drawn in quickly, a thick one and a thin one, flickering. */
function bolt(P, Q, l, t) {
  const low = level() === 'low', segs = low ? Math.max(3, Math.round((l.segs || 6) * 0.7)) : l.segs || 6, cols = (l.colors || [0xffffff]).map(rgb);
  for (let s = 0; s < (low ? 1 : 2); s++) {
    const w = (s ? 0.4 : 1) * l.width, jit = (s ? 0.6 : 1) * (l.jitter || 0.3);
    let ax = P.x, ay = P.y, az = P.z;
    for (let i = 1; i <= segs; i++) {
      const u = i / segs, sway = i === segs ? 0 : Math.sin(u * Math.PI) * jit;
      const bx = P.x + (Q.x - P.x) * u + rnd(-1, 1) * sway, by = P.y + (Q.y - P.y) * u + rnd(-0.6, 0.6) * sway, bz = P.z + (Q.z - P.z) * u + rnd(-1, 1) * sway;
      segRec(ax, ay, az, bx, by, bz, t + i * 0.006, l.dur, w, cols[(i + s) % cols.length], l.flick || 0);
      ax = bx; ay = by; az = bz;
    }
  }
}

/** The targets of a group skill: the ones given, then spare spots round the last one (a chain always jumps). */
function targetsOf(ctx, want = 1) {
  const out = ctx.targets.slice();
  const last = out[out.length - 1] || ctx.to;
  for (let i = out.length; i < want; i++) { const a = Math.atan2(ctx.dir.z, ctx.dir.x) + (i % 2 ? 1.1 : -1.1) * Math.ceil(i / 2); out.push({ x: last.x + Math.cos(a) * 2.4, y: last.y, z: last.z + Math.sin(a) * 2.4 }); }
  return out;
}

/** Chain lightning: caster → target → target…, a hit and a beat at each. */
function chain(l, ctx, h) {
  const T = targetsOf(ctx, SPARE_TARGETS);
  let prev = { x: ctx.from.x, y: ctx.from.y + 1.1, z: ctx.from.z };
  T.forEach((q, j) => {
    const t = (l.t || 0) + j * l.hop, Q = { x: q.x, y: q.y + 0.9, z: q.z };
    bolt(prev, Q, l, t);
    shifted(l.hit, ctx, h, t, q);
    beatLater(h, ctx, t, { shake: l.shake, stop: j === 0 ? l.stop : 0, hit: j });
    prev = Q;
  });
}

/** The camera's right and up (a slash is drawn on the screen plane). */
function camAxes() {
  const eng = getEngine(), c = eng && eng.camera;
  if (!c) return { r: [1, 0, 0], u: [0, 1, 0] };
  const m = c.matrixWorld.elements;
  return { r: [m[0], m[1], m[2]], u: [m[4], m[5], m[6]] };
}
/** A crescent through the point on the screen plane, its chord turned `angle`, drawn in over `sweep` s. */
function slash(p, l, ctx) {
  const { r, u } = camAxes(), R = l.radius * ctx.k, span = l.span || 1.2, cols = l.colors.map(rgb);
  const segs = level() === 'low' ? Math.max(5, Math.round((l.segs || 12) * 0.6)) : l.segs || 12;
  const ca = Math.cos(l.angle), sa = Math.sin(l.angle), cb = Math.cos(l.angle + Math.PI / 2), sb = Math.sin(l.angle + Math.PI / 2);
  const d = [r[0] * ca + u[0] * sa, r[1] * ca + u[1] * sa, r[2] * ca + u[2] * sa], n = [r[0] * cb + u[0] * sb, r[1] * cb + u[1] * sb, r[2] * cb + u[2] * sb];
  const mid = [p.x, p.y + (l.y || 1) * ctx.k, p.z], c = [mid[0] - n[0] * R, mid[1] - n[1] * R, mid[2] - n[2] * R];
  const at = phi => [0, 1, 2].map(i => c[i] + R * (Math.cos(phi) * n[i] + Math.sin(phi) * d[i]));
  let A = at(-span / 2);
  for (let i = 1; i <= segs; i++) {
    const B = at(-span / 2 + span * i / segs), w = l.width * ctx.k * (0.3 + 0.7 * Math.sin(Math.PI * (i - 0.5) / segs));
    segRec(A[0], A[1], A[2], B[0], B[1], B[2], (l.t || 0) + l.sweep * i / segs, l.dur, w, cols[i % cols.length]);
    A = B;
  }
}

/** Cracks: dark lines zigzagging out over the ground from the point, spreading. */
function cracks(p, l, ctx) {
  const col = rgb(l.color), y = p.y + 0.03, k = ctx.k, low = level() === 'low';
  const n = low ? Math.max(3, Math.round(l.n * 0.6)) : l.n, segs = low ? Math.max(2, l.segs - 1) : l.segs;
  for (let a = 0; a < n; a++) {
    let ang = (a / n) * TAU + rnd(-0.3, 0.3), x0 = p.x, z0 = p.z;
    for (let i = 1; i <= segs; i++) {
      ang += rnd(-0.45, 0.45);
      const step = (l.len * k / segs) * rnd(0.8, 1.2), x1 = x0 + Math.cos(ang) * step, z1 = z0 + Math.sin(ang) * step;
      segRec(x0, y, z0, x1, y, z1, (l.t || 0) + i * 0.025, l.dur - i * 0.025, l.width * k * (1 - 0.6 * (i - 1) / segs), col);
      x0 = x1; z0 = z1;
    }
  }
}

/** Pillars of light: still segments standing round the point, flickering. */
function beams(p, l, ctx) {
  const n = Math.max(2, Math.round(l.n * Math.max(0.6, share()))), cols = l.colors.map(rgb);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd(-0.2, 0.2), x = p.x + Math.cos(a) * l.radius, z = p.z + Math.sin(a) * l.radius;
    segRec(x, p.y, z, x, p.y + l.h * rnd(0.7, 1), z, (l.t || 0) + i * 0.03, l.dur, l.width, cols[i % cols.length], l.flick || 0);
  }
}

/**
 * A formation flying a path: from the caster (lifted `lift.up`, `lift.back` behind) or from the sky (`sky` offset over
 * the landing spot) to the target / spot, in `time` s, falling with `grav` or weaving (`wave`); every piece a time
 * `lag` behind the first on the same path (a dragon's body, a bird's wings, a meteor's tail), its trail left along it.
 */
function fly(p, l, ctx, h) {
  const k = (l.scale || 1) * ctx.k, T = l.time, g = l.grav || 0;
  const P1 = { x: p.x, y: p.y + (l.sky ? 0 : (l.y || 0)), z: p.z };
  let P0;
  if (l.sky) P0 = { x: P1.x + l.sky.x, y: P1.y + l.sky.y, z: P1.z + l.sky.z };
  else {
    const c = ctx.from, up = l.lift ? l.lift.up : 0, back = l.lift ? l.lift.back : 0;
    P0 = { x: c.x - ctx.dir.x * back, y: c.y + (l.y || 0) + up, z: c.z - ctx.dir.z * back };
  }
  const vx = (P1.x - P0.x) / T, vz = (P1.z - P0.z) / T, vy = (P1.y - P0.y) / T + (l.wave ? 0 : 0.5 * g * T);
  const hn = Math.hypot(vx, vz) || 1, sx = -vz / hn, sz = vx / hn;
  for (const pc of l.pieces) {
    const [r, gg, b] = rgb(pc.color), side = (pc.side || 0) * k, up = (pc.up || 0) * k;
    const x = P0.x + sx * side, y = P0.y + up, z = P0.z + sz * side, t0 = (l.t || 0) + (pc.lag || 0);
    if (l.wave) put('streak', x, y, z, t0, vx, vy, vz, T * 1.15, r, gg, b, 1, pc.width * k, pc.len * k, l.wave.amp * k, l.wave.freq, 0, 0, 3, 0);
    else put('streak', x, y, z, t0, vx, vy, vz, T * 1.25, r, gg, b, 1, pc.width * k, pc.len * k, 0, 0, g, P1.y + up * 0.3, 0, 0);
  }
  for (const tr of l.trail || []) {
    const n = count(tr);
    for (let i = 0; i < n; i++) {
      const tt = (i + rnd(0.2, 0.8)) / n * T;
      const q = { x: P0.x + vx * tt, y: P0.y + vy * tt - (l.wave ? 0 : 0.5 * g * tt * tt), z: P0.z + vz * tt };
      const one = { n: 1, t: (l.t || 0) + tt, dur: tr.life, y: 0, colors: [tr.colors[i % tr.colors.length]], keep: true };
      if (tr.piece === 'puff') puffs(q, { ...one, spread: 0.3, rise: 0.5, mode: 'out', size: tr.size }, ctx.k, ctx);
      else sparks(q, { ...one, speed: 0.8, up: 1.2, size: tr.size, glow: tr.piece === 'sparkGlow' ? 0.6 : 0 }, ctx.k);
    }
  }
}

/** Layers played from `dt` s on, at a point (a stake's landing, a target of a chain, a meteor's spot). */
function shifted(list, ctx, h, dt, point) {
  draw(list.map(l => ({ ...l, t: (l.t || 0) + dt, at: point })), ctx, h);
}
/** The game's beats: onShake(strength 0..1), onHitStop(sec), onHit(index) at the moment they land. */
function beatLater(h, ctx, t, b) {
  const fire = () => {
    const o = ctx.o;
    if (b.shake && o.onShake) o.onShake(b.shake);
    if (b.stop && o.onHitStop) o.onHitStop(b.stop);
    if (b.hit !== undefined && b.hit >= 0 && o.onHit) o.onHit(b.hit);
  };
  if (t > 0) h.timers.push({ at: h.t + t, fn: fire }); else fire();
}

/* ── Films, splash, stars (from medium quality up; low draws only the pools) ── */

function film(p, l, k, ctx, h) {
  if (level() === 'low') return;
  const el = SKILL_EL[ctx.el] || 'wind', follow = l.at === 'model' ? ctx.g : null;
  const list = l.id === 'impact' ? impactPlan(el).films.map(f => ({ ...f, scale: (f.scale || 1) * l.scale })) : [l];
  for (const f of list) {
    const fx = l.id === 'impact' ? filmOptions(f, el) : (l.pal ? { palette: RAMP[LOOK[ctx.el].film] } : null);
    const e = pixelFx(f.id, p.x, p.y + (f.y || 0), p.z, { fx, scale: (f.scale || 1) * k, span: f.span || null, follow, loop: l.hold ? true : null, lean: FILM_LEAN });
    if (e && l.hold) h.timers.push({ at: h.t + l.hold, fn: () => e.stop() });
  }
}

/**
 * The blow at low quality: the shared blow pool builds each splash's facets on the CPU when it starts (a few ms on an
 * old tablet), so low draws it from the particle pools instead: rays thrown out and a few lumps in the splash's tones.
 */
function lowSplash(p, l, ctx, ramps) {
  const outer = ramps ? ramps.outer : [0xff9440, 0xe8622a], mid = ramps ? ramps.mid : [0xffe27a, 0xffc02e], s = l.size / 0.75;
  const y = (l.y || 0.8) * ctx.k;
  streaks(p, { t: 0, dur: 0.26, n: l.big ? 7 : 5, keep: true, colors: [mid[0], outer[0], outer[1]], mode: 'out', width: 0.11 * s, len: 0.5 * s, reach: 1.1 * s, y }, ctx.k);
  sparks(p, { t: 0, dur: 0.4, n: 3, keep: true, colors: [outer[0], mid[1]], speed: 2.2 * s, up: 2.2, size: 1.3 * s, glow: 0, y }, ctx.k);
}

/* ── One effect ───────────────────────────────────────────────────── */

const where = (ctx, at) => {
  if (at && typeof at === 'object') return at;
  if (at === 'caster') return ctx.from;
  if (at === 'target') return ctx.to;
  if (at === 'model' && ctx.g) return P(ctx.g.position);
  return ctx.to;
};

/** Draw a list of layers from now (each starts `l.t` s later: the pools take the delay, the rest waits on a timer). */
function draw(list, ctx, h) {
  const k = ctx.k;
  const low = level() === 'low';
  for (const l of list) {
    if (low && l.fine) continue; // a finishing touch high and medium draw (a second, thinner stroke)
    const p = where(ctx, l.at);
    switch (l.k) {
      case 'ring': ring(p, l, k); break;
      case 'puffs': puffs(p, l, k, ctx); break;
      case 'sparks': sparks(p, l, k); break;
      case 'chips': chips(p, l, k); break;
      case 'swirl': swirl(p, l, k); break;
      case 'streaks': streaks(p, l, k); break;
      case 'body': body(ctx, l, k); break;
      case 'trail': trail(ctx, l, k); break;
      // the rest waits for its time on the ticker (they cannot be told to start later)
      case 'splash': case 'film': case 'stars':
        if (l.t > 0) h.timers.push({ at: h.t + l.t, fn: () => drawNow(l, ctx, h) }); else drawNow(l, ctx, h);
        break;
      case 'stakes': stakes(p, l, ctx, h); break;
      case 'chain': chain(l, ctx, h); break;
      case 'slash': slash(p, l, ctx); break;
      case 'cracks': cracks(p, l, ctx); break;
      case 'beams': beams(p, l, ctx); break;
      case 'fly': fly(l.at && typeof l.at === 'object' ? l.at : ctx.to, l, ctx, h); break;
      case 'beat': beatLater(h, ctx, l.t || 0, l); break;
      case 'each': for (const q of ctx.targets) shifted(l.layers, ctx, h, l.t || 0, q); break;
      case 'spots': {
        const c = ctx.to, a0 = Math.atan2(ctx.dir.z, ctx.dir.x);
        for (let i = 0; i < l.n; i++) {
          const last = i === l.n - 1, a = a0 + Math.PI / 2 + (i / Math.max(1, l.n - 1)) * Math.PI * 1.4;
          const q = last ? c : { x: c.x + Math.cos(a) * l.radius * ctx.k, y: c.y, z: c.z + Math.sin(a) * l.radius * ctx.k };
          shifted(l.layers(i, l.n), ctx, h, l.t || 0, q);
        }
        break;
      }
      case 'emit':
        for (let t = l.t || 0; t <= (l.t || 0) + l.sec + 1e-6; t += l.every) h.timers.push({ at: h.t + t, fn: () => draw(l.layers, ctx, h) });
        break;
      default: break;
    }
  }
}
function drawNow(l, ctx, h) {
  const p = where(ctx, l.at);
  if (l.k === 'splash') {
    const look = LOOK[ctx.el], ramps = l.ordinary || !look ? null : look.ramps;
    if (level() === 'low' || l.lite) lowSplash(p, l, ctx, ramps);
    else fxImpact(p.x, p.y + (l.y || 0.8) * ctx.k, p.z, { dir: ctx.dir, size: l.size * ctx.k, big: !!l.big, ramps });
  } else if (l.k === 'film') film(p, l, ctx.k, ctx, h);
  else if (l.k === 'stars') {
    if (ctx.g && ctx.model && ctx.model.g) fxStars(ctx.model, l.sec, 1.3 * ctx.k + 0.4);
    else if (level() !== 'low') pixelFx('stunned', p.x, p.y + 1, p.z, { scale: ctx.k, lean: FILM_LEAN });
  }
}

/** How long a name runs over a throw (by whole metres, kept). */
const secs = new Map();
function secOf(name, dist) {
  const key = name + '|' + Math.round(dist);
  let s = secs.get(key);
  if (s === undefined) { s = vfxSec(name, Math.round(dist)); secs.set(key, s); }
  return s;
}
/** A name's layers, built once (the player never changes them: a part played elsewhere is a copy). */
const built = new Map();
function layersOf(name) {
  let L = built.get(name);
  if (!L) { L = vfxLayers(name); built.set(name, L); }
  return L;
}

export function playVfx(name, o = {}) {
  const t0 = performance.now();
  const v = parseVfx(name), list = v && layersOf(v.name);
  if (!list || !getWorld()) return null;
  const g = gOf(o.model);
  const mp = g ? P(g.position) : null;
  const at = o.at ? P(o.at) : null;
  const from = o.from ? P(o.from) : mp || at || { x: 0, y: 0, z: 0 };
  const to = o.to ? P(o.to) : at || mp || from;
  let dx = o.dir ? o.dir.x : to.x - from.x, dz = o.dir ? o.dir.z : to.z - from.z;
  const dn = Math.hypot(dx, dz);
  if (dn < 1e-4) { dx = 1; dz = 0; } else { dx /= dn; dz /= dn; }
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const tg = (o.targets || []).map(q => P(q && q.g ? q.g.position : q && q.isObject3D ? q.position : q));
  const ctx = {
    el: v.el || 'hoa', from, to, g, model: o.model && o.model.g ? o.model : null, dir: { x: dx, z: dz }, o,
    targets: tg.length ? tg : [to],
    k: Math.max(0.3, Math.min(3, +o.scale || 1)), fly: travelSec(dist, v.tier || 2),
  };
  const h = {
    name: v.name, t: 0, timers: [], sec: Math.min(MAX_SEC, secOf(v.name, dist)), dead: false,
    stop() { h.dead = true; h.timers.length = 0; const i = live.indexOf(h); if (i >= 0) live.splice(i, 1); },
    get done() { return h.dead || (h.t >= h.sec && !h.timers.length); },
  };
  draw(list, ctx, h);
  live.push(h);
  costMs += performance.now() - t0;
  return h;
}

addFxTicker({
  busy: () => live.length > 0,
  update(dt) {
    if (!live.length) return;
    const t0 = performance.now(), d = Math.min(0.1, Math.max(0, dt || 0));
    for (let i = live.length - 1; i >= 0; i--) {
      const h = live[i];
      h.t += d;
      for (let j = h.timers.length - 1; j >= 0; j--) {
        const tm = h.timers[j];
        if (h.t >= tm.at) { h.timers.splice(j, 1); tm.fn(); }
      }
      if (h.t >= h.sec && !h.timers.length) { h.dead = true; live.splice(i, 1); }
    }
    costMs += performance.now() - t0;
  },
  clear() { for (const h of live) h.dead = true; live.length = 0; },
});

/** Every pixel film a code name can play (preloadVfx loads them). */
export function vfxFilmIds() {
  const ids = new Set(['stunned']);
  const walk = list => { for (const l of list) { if (l.k === 'emit') walk(l.layers); if (l.k === 'film') { if (l.id === 'impact') for (const el of Object.values(SKILL_EL)) for (const f of impactPlan(el).films) ids.add(f.id); else ids.add(l.id); } } };
  for (const n of VFX_NAMES) walk(vfxLayers(n));
  return [...ids];
}
/**
 * Load the pixel films the names use and bake them ahead, off the frame (pixel-fx warmPixelFxSoon), each with the
 * options it plays with: a film baked on its first play stalls that frame (tens of ms on an old tablet).
 */
export async function preloadVfx() {
  await loadPixelFx(vfxFilmIds());
  const want = [{ id: 'stunned' }];
  const walk = (list, el) => {
    for (const l of list) {
      if (l.k === 'emit') walk(l.layers, el);
      if (l.k === 'film' && l.id !== 'impact') want.push({ id: l.id, fx: l.pal ? { palette: RAMP[LOOK[el].film] } : null, span: null });
    }
  };
  for (const n of VFX_NAMES) walk(vfxLayers(n), parseVfx(n).el || 'hoa');
  warmPixelFxSoon(want);
}

/** Effects playing and the pieces each pool draws now (the lab). */
export function vfxStats() { return { live: live.length, pieces: gpStats() }; }
/** Milliseconds this module spent (starting effects, stepping their timers) since the last call. */
export function vfxCost() { const ms = costMs; costMs = 0; return ms; }
