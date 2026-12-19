/**
 * The parts every skill template is built from, all driven by a "look": { el, key, pal, T, acc, prop }.
 *   el      the hành (hoa thuy moc kim tho)            pal   its palette (numbers)         T   its tier's scale row (skillLooks.tiers)
 *   acc     { col, snd } the skill's own accent colour and impact sound                       prop  the small extra bits (skillLooks.props)
 * An element is an EMITTER SET (`bit`: what it throws, `gatherFx`, `impactFx` from the recipes of recipes.js); a tier scales
 * size / count / light / duration (`T`). Everything goes through the effects kit `V` (vfx.js): instanced sprites, ribbons, bolts,
 * decals, one temporary light; counts pass `V.n()` so Medium makes about half and Low none.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { FX, trail, helix } from './recipes.js';

const TAU = Math.PI * 2;
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[(Math.random() * a.length) | 0];
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hex = s => parseInt(String(s).slice(1), 16);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

const BURST = { hoa: 'fire.burst', thuy: 'water.crash', moc: 'wood.burst', kim: 'metal.burst', tho: 'earth.quake' };
const GATHER = { hoa: 'fire.charge', thuy: 'water.gather', moc: 'wood.gather', kim: 'metal.gather', tho: 'earth.gather' };

/** A look from a skillLooks entry: palettes as numbers, the tier row, the accent and its prop. */
export function lookOf(entry, tierName) {
  const D = gameData.skillLooks, P = D.elements[entry.el], tier = tierName || entry.tier;
  const pal = {
    key: P.key, core: hex(P.core), hot: hex(P.hot), mid: hex(P.mid), dark: hex(P.dark), ring: P.ring.map(hex), flash: hex(P.flash), decal: hex(P.decal),
  };
  const a = entry.accent || {}, prop = a.prop ? D.props[a.prop] : null;
  return {
    id: entry.id, el: entry.el, key: P.key, pal, tier, T: D.tiers[tier], template: entry.template,
    acc: { col: a.col ? hex(a.col) : pal.hot, snd: a.snd || 'duel_hit', prop: a.prop || '' }, prop,
  };
}

/* ── element emitter sets ─────────────────────────────── */
const GREENS = [0x6ea84a, 0x8fd04e, 0x3e8a32, 0xb8e060, 0x58b840];
const DIRT = [0x9a7a4e, 0x7a5a38, 0xb89a68, 0x6a5a48, 0x8a8478];
/**
 * One small piece of the element at (x, y, z) with a velocity: a flame, a bubble, a leaf, a spark, a rock. `s` scales its size.
 */
export function bit(V, el, x, y, z, vx = 0, vy = 0, vz = 0, s = 1, delay = 0) {
  switch (el) {
    case 'hoa':
      V.emit(Math.random() < 0.5 ? 'flameA' : 'flameB', { x, y, z, vx, vy, vz, s0: 0.45 * s, s1: 1.05 * s, life: rnd(0.45, 0.7), swirl: 4, col: [0xfff0b0, 0xff7a20, 0x601808], rot: rnd(-0.3, 0.3), fi: 0.1, hold: 0.2, delay, drag: 0.6 });
      if (Math.random() < 0.5) V.emit('spark', { x, y, z, vx: vx * 0.8 + rnd(-1, 1), vy: vy * 0.8 + rnd(0, 2), vz: vz * 0.8 + rnd(-1, 1), grav: 3, s0: 0.1 * s, s1: 0.04, stretch: 1.1, life: 0.8, col: [0xffe090, 0xff4a10], hold: 0.4, delay });
      break;
    case 'thuy':
      V.emit('bubble', { x, y, z, vx, vy: vy + 0.6, vz, swirl: 2, sf: 4, s0: rnd(0.12, 0.26) * s, s1: rnd(0.2, 0.36) * s, life: rnd(0.6, 1), col: 0xbfeaff, hold: 0.5, delay, drag: 0.8 });
      if (Math.random() < 0.6) V.emit('spark', { x, y, z, vx: vx + rnd(-1, 1), vy: vy + rnd(0, 2), vz: vz + rnd(-1, 1), grav: 9, s0: rnd(0.08, 0.15) * s, s1: 0.04, stretch: 1, life: rnd(0.5, 0.8), col: [0xffffff, 0x7fd0ff], hold: 0.4, delay });
      break;
    case 'moc':
      V.emit('leaf', { x, y, z, vx, vy, vz, drag: 0.9, grav: 2, swirl: 4, sf: 7, s0: rnd(0.18, 0.32) * s, s1: rnd(0.16, 0.28) * s, life: rnd(0.8, 1.3), rot: rnd(0, 6), spin: rnd(-8, 8), col: pick(GREENS), hold: 0.6, delay });
      if (Math.random() < 0.4) V.emit('glow', { x, y, z, vx: vx * 0.5, vy: vy * 0.5, vz: vz * 0.5, s0: 0.14 * s, s1: 0.06, life: 1, col: [0xfff4a0, 0xa8e860], gain: 0.8, hold: 0.4, delay });
      break;
    case 'kim':
      V.emit('spark', { x, y, z, vx, vy, vz, grav: 4, s0: rnd(0.09, 0.16) * s, s1: 0.04, stretch: 1.7, life: rnd(0.35, 0.65), col: [0xffffff, pick([0xbfe0ff, 0xffd86a])], hold: 0.45, delay });
      if (Math.random() < 0.15) V.emit('rays', { x, y, z, s0: 0.05, s1: 0.5 * s, rot: rnd(0, 6), spin: rnd(-3, 3), life: 0.25, col: [0xffffff, 0xbfe4ff], hold: 0.3, delay });
      break;
    default:
      V.emit('rock', { x, y, z, vx, vy: vy + 1.5, vz, grav: 12, floor: true, bounce: 0.3, s0: rnd(0.12, 0.26) * s, s1: rnd(0.1, 0.22) * s, life: rnd(0.7, 1.1), spin: rnd(-8, 8), rot: rnd(0, 6), col: pick(DIRT), hold: 0.6, delay });
      if (Math.random() < 0.5) V.emit('smoke', { x, y, z, vx: vx * 0.5, vy: vy * 0.3, vz: vz * 0.5, drag: 1.5, s0: 0.3 * s, s1: 1 * s, life: 0.7, col: [0xc8a878, 0x9a8466], spin: rnd(-1, 1), hold: 0.3, delay });
  }
}
/** One bit of the skill's own prop (feather, coin, snow...) or nothing when it has none. */
export function propBit(V, L, x, y, z, vx = 0, vy = 0, vz = 0, s = 1, delay = 0) {
  const P = L.prop;
  if (!P) return;
  if (L.acc.prop === 'bolt') { V.bolt(V3(x, y, z), V3(x + rnd(-0.8, 0.8), y + rnd(-0.3, 0.9), z + rnd(-0.8, 0.8)), { n: 5, jag: 0.4, w: 0.22, col: 0xcfe8ff, life: 0.25, delay }); return; }
  const cols = (P.col || ['#ffffff']).map(hex), up = rnd(P.up[0], P.up[1]);
  V.emit(P.spr, {
    x, y, z, vx: vx + rnd(-0.6, 0.6), vy: vy + up, vz: vz + rnd(-0.6, 0.6), drag: P.drag, grav: P.grav, swirl: P.swirl, sf: 6,
    s0: rnd(P.s[0], P.s[1]) * s, s1: rnd(P.s[0], P.s[1]) * s * (P.spr === 'smoke' || P.spr === 'glow' ? 2 : 1), life: rnd(P.life[0], P.life[1]), rot: rnd(0, 6), spin: rnd(-P.spin, P.spin),
    col: cols.length > 1 && P.spr !== 'leaf' ? cols : [pick(cols)], hold: 0.5, gain: P.gain ?? 1, stretch: P.stretch || 0, floor: !!P.solid, bounce: P.solid ? 0.3 : 0, delay,
  });
}
/** A handful of prop bits round a spot. */
export function propPuff(V, L, x, y, z, n, spread = 1, s = 1) {
  if (!L.prop) return;
  for (let i = 0, m = V.n(Math.round(n * L.T.n)); i < m; i++) {
    const a = rnd(0, TAU), r = rnd(0.1, spread);
    propBit(V, L, x + Math.cos(a) * r * 0.3, y, z + Math.sin(a) * r * 0.3, Math.cos(a) * r, rnd(0, 1), Math.sin(a) * r, s, rnd(0, 0.15));
  }
}

/* ── pieces of a skill ────────────────────────────────── */
const pos = c => c.A.root.position;
/** The beast's mouth, a little before its head. */
export const mouth = c => { const P = pos(c); return V3(P.x + 0.85, P.y + 0.75, P.z); };

/** Winding up: the element's gather, the accent's bits circling in, a tier ring. */
export const gatherFx = L => (V, c) => {
  FX[GATHER[L.el]](V, c, {});
  const P = pos(c);
  if (L.T.rings > 1) V.emit('ring', { x: P.x, y: 0.07, z: P.z, flat: true, s0: 3.2, s1: 0.5, life: 0.5, col: [L.acc.col, L.pal.mid], fi: 0.2, hold: 0.5, delay: 0.1 });
  propPuff(V, L, P.x, 0.4, P.z, 7, 1.6, 0.9);
  V.flash(L.acc.col, 1.2 * L.T.light, 0.6, P.x, 1, P.z);
};
/** A ribbon after the beast while it moves (`ms`): hot at the head, cool at the tail, in the accent colour. */
export const trailFx = (L, ms, o = {}) => (V, c) => {
  const w = (o.w ?? 0.9) * L.T.k, life = (ms + 480) / 1000;
  trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + (o.y ?? 0.5), c.A.root.position.z + (o.z ?? 0)), { life, follow: ms / 1000, n: 24, w, hot: o.hot ?? L.acc.col, cool: o.cool ?? L.pal.mid, wob: o.wob ?? L.el !== 'kim' });
  if (o.twin) trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.25, c.A.root.position.z + o.twin), { life: life - 0.05, follow: ms / 1000, n: 18, w: w * 0.5, hot: L.pal.core, cool: L.pal.hot });
  c.loop(ms, () => {
    const P = c.A.root.position, n = V.n(o.rate ?? 3);
    for (let i = 0; i < n; i++) bit(V, L.el, P.x - 0.4 + rnd(-0.3, 0.3), P.y + rnd(0.1, 0.9), P.z + rnd(-0.4, 0.4), rnd(-3, -0.5), rnd(-0.3, 1), rnd(-0.8, 0.8), 0.85 * L.T.k);
    if (L.prop && Math.random() < 0.5) propBit(V, L, P.x - 0.4, P.y + 0.4, P.z + rnd(-0.4, 0.4), rnd(-2, 0), 0, 0, 0.9);
  });
};
/** The shape each template's landing takes (one of the five shapes of `shapeFx`). */
const SHAPE = { dive: 'column', beam: 'column', charge: 'ground', wave: 'ground', slash: 'shards', whip: 'shards', breath: 'spiral', summon: 'spiral', stomp: 'ring', powerup: 'ring', basic: 'ring' };
/** A small steady number from a skill's id: the same beast always lands the same way, another beast a little differently. */
const seedOf = id => { let h = 7; for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
/**
 * What the white core of a landing is made of: the colour it leans to (the beast's accent mixed with its element) and the most light it may give
 * (a legendary and a Thần Thú keep a brighter core, the others stay lower so the centre never blows out).
 */
const coreOf = L => ({ tint: new THREE.Color(L.acc.col).lerp(new THREE.Color(L.pal.mid), 0.45).getHex(), gain: L.tier === 'divine' ? 1 : L.tier === 'legendary' ? 0.75 : L.tier === 'epic' ? 0.55 : 0.45 });
/** The landing's own shape, in the beast's accent colours (never white): ring burst, column, shards, spiral or ground wave. */
function shapeFx(L, shape, V, c, k) {
  const F = c.F, h = seedOf(L.id), a0 = (h % 628) / 100, dir = h & 1 ? 1 : -1, more = 1 + (h % 3) * 0.15, hot = L.acc.col, mid = L.pal.mid;
  const radial = (n, y, sp, spr, o) => { for (let i = 0, m = V.n(Math.round(n * L.T.n), true); i < m; i++) { const q = a0 + (i / m) * TAU; V.emit(spr, { x: F.x, y, z: F.z, vx: Math.cos(q) * sp * rnd(0.8, 1.2), vz: Math.sin(q) * sp * rnd(0.8, 1.2), ...o }); } };
  if (shape === 'column') {
    const H = 4.8 * k * more, up = (u, age, out) => out.set(F.x, u * H * Math.min(1, age / 0.1 + 0.05), F.z), hc = new THREE.Color(hot), mc = new THREE.Color(mid);
    V.ribbon({ life: 0.5, seg: 8, solid: false, path: up, width: (u, age) => (1.9 - 1.1 * u) * k * Math.max(0, 1 - age / 0.5), col: (u, age, out) => out.copy(hc).lerp(mc, u).multiplyScalar(1.3 * Math.max(0, 1 - age / 0.5)) });
    V.ribbon({ life: 0.4, seg: 8, solid: false, path: up, width: (u, age) => 0.4 * k * Math.max(0, 1 - age / 0.4), col: (u, age, out) => out.copy(hc).lerp(WHITE_C, 0.25).multiplyScalar(0.8 * Math.max(0, 1 - age / 0.4)) });
    for (let i = 0; i < 4; i++) V.emit('glow', { x: F.x, y: 0.4, z: F.z, vy: 5 + i, s0: 0.9 * k, s1: 0.3 * k, life: 0.45, col: [hot, mid], gain: 0.6, fi: 0.1, hold: 0.2, delay: i * 0.05 });
  } else if (shape === 'ground') {
    V.emit('ring', { x: F.x, y: 0.06, z: F.z, flat: true, s0: 0.5, s1: 8.2 * k, life: 0.6, col: [hot, mid], fi: 0.02, hold: 0.1, gain: 1.1 });
    V.emit('ring', { x: F.x, y: 0.06, z: F.z, flat: true, s0: 0.3, s1: 5.8 * k * more, life: 0.75, col: [hot, mid], fi: 0.04, hold: 0.1, delay: 0.08, gain: 1 });
    radial(14, 0.15, 5.5 * k, 'smoke', { vy: 0.4, drag: 1.8, s0: 0.5, s1: 1.7 * k, life: 0.7, col: [L.pal.hot, mid], fi: 0.1, hold: 0.2, spin: 1 });
    V.decal('blot', F.x, F.z, 4.4 * k, L.pal.decal, 2.4, { max: 0.5 });
  } else if (shape === 'shards') {
    const n = Math.round((6 + (h % 3)) * L.T.n * 1.2);
    for (let i = 0, m = V.n(n); i < m; i++) V.emit('slash', { x: F.x, y: 0.8, z: F.z, s0: 0.3 * k, s1: rnd(3.4, 4.8) * k, rot: a0 + (i / m) * TAU * 0.5 + rnd(-0.15, 0.15), life: 0.3, col: [hot, mid], fi: 0.03, hold: 0.2, delay: i * 0.012, gain: 1.3 });
    radial(16, 0.8, 6.5 * k, 'spark', { vy: 1.5, grav: 5, drag: 0.5, s0: 0.14, s1: 0.04, stretch: 3, life: 0.6, col: [hot, mid], hold: 0.5, floor: true });
  } else if (shape === 'spiral') {
    const hc = new THREE.Color(hot), mc = new THREE.Color(mid);
    for (let i = 0; i < 3; i++) {
      const d = i % 2 ? -dir : dir, ph = a0 + i * 2.1, H = 3.8 * k * more;
      V.ribbon({
        life: 0.7, seg: 22, delay: i * 0.05, solid: false,
        path(u, age, out) { const rise = clamp(age / 0.3), r = (0.5 + 1.5 * k * u) * (0.6 + 0.4 * rise), q = ph + d * (u * 7 + age * 9); out.set(F.x + Math.cos(q) * r, 0.05 + u * H * rise, F.z + Math.sin(q) * r); },
        width: (u, age) => 0.7 * k * Math.sin(Math.min(1, u * 1.1 + 0.05) * Math.PI) * Math.min(1, (0.7 - age) / 0.25),
        col: (u, age, out) => out.copy(mc).lerp(hc, 1 - u).multiplyScalar(1.5 * Math.min(1, (0.7 - age) / 0.25)),
      });
    }
    V.emit('ring', { x: F.x, y: 0.07, z: F.z, flat: true, s0: 0.3, s1: 3.4 * k, life: 0.6, col: [hot, mid], fi: 0.04, hold: 0.1, gain: 0.7 });
  } else { // ring burst
    V.emit('ring', { x: F.x, y: 0.9, z: F.z, s0: 0.3, s1: 6.4 * k, life: 0.5, col: [hot, mid], fi: 0.03, hold: 0.1, gain: 1.1 });
    V.emit('ring', { x: F.x, y: 0.07, z: F.z, flat: true, s0: 0.3, s1: 6.2 * k, life: 0.55, col: [mid, hot], fi: 0.03, hold: 0.1, delay: 0.06, gain: 0.8 });
    radial(18, 0.9, 5 * k, 'spark', { vy: 0.8, grav: 3, s0: 0.16, s1: 0.04, stretch: 2, life: 0.7, col: [hot, mid], hold: 0.5 });
  }
}
const WHITE_C = new THREE.Color(1, 1, 1);
/** The landing: the element's own burst (its white core tinted by the beast's accent and capped), the accent flash and bits, then the template's own shape. */
export const impactFx = (L, k2 = 1, o = {}) => (V, c) => {
  const k = L.T.k * k2, F = c.F, soft = L.el === 'kim' || L.el === 'thuy' ? 0.8 : L.el === 'tho' && L.template !== 'stomp' ? 0.65 : 1; // (white blooms: metal and water burst a little smaller, the accent shows; the cracked ground belongs to the stomp)
  const core = coreOf(L);
  FX[BURST[L.el]](V, c, { k: k * soft * 0.62, ...core, ...(L.el === 'tho' ? { xk: 1 } : {}) });
  V.flash(L.acc.col, 1.3 * L.T.light * k2 * core.gain, 0.7, F.x, 1.2, F.z);
  propPuff(V, L, F.x, 0.5, F.z, o.props ?? 12, 2.2 * k, 1.1);
  for (let i = 0; i < L.T.rays; i++) V.emit('rays', { x: F.x, y: 0.9, z: F.z, s0: 0.4, s1: (3.4 + i * 1.4) * k, rot: rnd(0, 6), spin: i % 2 ? -1.4 : 1.4, life: 0.26 + i * 0.05, col: [L.acc.col, L.pal.hot], fi: 0.05, hold: 0.1, delay: i * 0.04, gain: 0.7 });
  for (let i = 1; i < L.T.rings; i++) V.emit('ring', { x: F.x, y: 0.07, z: F.z, flat: true, s0: 0.3, s1: (3.6 + i * 1.8) * k, life: 0.55 + i * 0.1, col: [L.acc.col, L.pal.mid], fi: 0.03, hold: 0.1, delay: i * 0.07, gain: 0.8 });
  shapeFx(L, o.shape || SHAPE[L.template] || 'ring', V, c, k);
};
/**
 * The tier's own landing on top of the template's: a bloom, upright shock rings, sparks and rays in the beast's accent colours
 * (`T.finish`: rare a bloom + two rings, epic more + a ray, legendary the most; Medium one ring). `pop` > 0 is an aftershock: a smaller bang a beat later.
 * Only the kit's own sprites (glow / ring / spark / rays): no new draw call. Counts of the landing pass `V.n(n, true)`.
 */
export const finishFx = (L, pop = 0) => (V, c) => {
  const D = L.T.finish;
  if (!D) return;
  const F = c.F, k = L.T.k * (pop ? 0.7 - 0.12 * pop : 1), hot = L.acc.col, mid = L.pal.mid, a0 = (seedOf(L.id) % 628) / 100;
  V.emit('glow', { x: F.x, y: 1, z: F.z, s0: 0.7, s1: D.glow * k, life: pop ? 0.26 : 0.34, col: [L.pal.core, hot], gain: pop ? 0.6 : 0.8, fi: 0.04, hold: 0.15 });
  for (let i = 0, m = pop || !V.hi ? 1 : D.rings; i < m; i++) V.emit('ring', { x: F.x, y: 0.9, z: F.z, s0: 0.4, s1: (3.2 + i * 1.5) * k, life: 0.4 + i * 0.07, col: [hot, mid], fi: 0.03, hold: 0.1, delay: i * 0.05, gain: 0.9 });
  for (let i = 0, m = V.n(Math.round((pop ? D.sparks * 0.3 : D.sparks) * L.T.n), true); i < m; i++) {
    const q = a0 + (i / m) * TAU + rnd(-0.1, 0.1), sp = rnd(4, 7.5) * k;
    V.emit('spark', { x: F.x, y: 0.9, z: F.z, vx: Math.cos(q) * sp, vy: rnd(0.5, 3), vz: Math.sin(q) * sp, grav: 5, drag: 0.4, s0: 0.15, s1: 0.04, stretch: 2.4, life: rnd(0.4, 0.7), col: [0xffffff, hot, mid], hold: 0.5 });
  }
  if (!pop) for (let i = 0; i < D.rays; i++) V.emit('rays', { x: F.x, y: 0.9, z: F.z, s0: 0.5, s1: (4.2 + i * 1.6) * k, rot: rnd(0, 6), spin: i % 2 ? -1.6 : 1.6, life: 0.3 + i * 0.05, col: [hot, L.pal.hot], fi: 0.05, hold: 0.1, delay: i * 0.04, gain: 0.8 });
};
/** A flying bit stream along the way from `a()` to the foe for `ms`, a glowing head riding in front. */
export const streamFx = (L, ms, o = {}) => (V, c) => {
  let t = 0;
  c.loop(ms, dt => {
    t += dt;
    const a = o.from ? o.from(c) : mouth(c), F = c.F, u = clamp(t / Math.min(0.32, ms / 1000)), dx = F.x - 0.5 - a.x;
    const n = V.n(Math.round((o.rate ?? 4) * L.T.n));
    for (let i = 0; i < n; i++) {
      const w = rnd(0, 1) * u, spread = (o.spread ?? 0.25) * L.T.k;
      bit(V, L.el, a.x + dx * w, a.y + (F.y + 0.6 - a.y) * w + rnd(-spread, spread), a.z + rnd(-spread, spread), dx * 1.4 + rnd(-1, 1), rnd(-0.4, 0.5), rnd(-0.7, 0.7), (o.s ?? 1) * L.T.k);
    }
    V.emit('glow', { x: a.x + dx * u, y: a.y + (0.6 - a.y + F.y) * u * 0.9, z: a.z, s0: 0.9 * L.T.k, s1: 1.5 * L.T.k, life: 0.12, col: [L.pal.core, L.acc.col], gain: 0.9, fi: 0.2, hold: 0.3 });
    if (L.prop && Math.random() < 0.4) propBit(V, L, a.x + dx * u * 0.8, a.y, a.z, dx, 0, 0, 0.8);
  });
};
/** A thin blade of light with a crescent in the element colours: one stroke across the foe. */
export function blade(V, L, F, ang, k, delay) {
  V.emit('slash', { x: F.x, y: 0.75, z: F.z, s0: 0.5 * k, s1: 3.1 * k, rot: ang, life: 0.34, col: [L.pal.core, L.acc.col, L.pal.mid], fi: 0.04, hold: 0.25, delay, gain: 0.95 });
  V.emit('slash', { x: F.x, y: 0.75, z: F.z, s0: 0.3 * k, s1: 2.5 * k, rot: ang + 0.08, life: 0.26, col: [0xffffff, L.pal.hot], fi: 0.04, hold: 0.2, delay: delay + 0.02, gain: 0.7 });
  const dx = Math.cos(ang + 1.2), dy = Math.sin(ang + 1.2);
  V.ribbon({
    life: 0.3, seg: 14, delay, solid: false,
    path(u, age, out) { const q = (u - 0.5) * 2 * 2.6 * k; out.set(F.x + q * dx * 0.25, 0.75 + q * dy * 0.9, F.z + q * 0.55); },
    width: (u, age) => 0.2 * k * Math.sin(u * Math.PI) * Math.max(0, 1 - age / 0.3),
    col: (u, age, out) => out.setRGB(1, 1, 1).multiplyScalar(Math.max(0, 1 - age / 0.28)),
  });
  for (let i = 0, n = V.n(6); i < n; i++) bit(V, L.el, F.x + rnd(-0.8, 0.8), rnd(0.3, 1.2), F.z + rnd(-0.4, 0.4), rnd(-1, 2), rnd(0, 2), rnd(-1, 1), 0.7 * k, delay);
}
/** A tendril (vine, water arm, flame whip, chain, stone root): out of the attacker, whipping to the foe, wound round it. */
export function lash(V, c, L, o) {
  const A = c.A.root.position, F = c.F, side = o.side, sx = A.x + 0.5, sz = A.z + side * 0.7;
  const base = new THREE.Color(o.base), tip = new THREE.Color(o.tip);
  V.ribbon({
    life: o.life, seg: 28, solid: o.solid, delay: o.delay,
    path(u, age, out) {
      const rev = clamp(age / 0.34), s = u * rev;
      let x, y, z;
      if (s < 0.62) {
        const q = s / 0.62, lat = Math.sin(q * Math.PI * 2.4 - age * 16) * 0.55 * (1 - q) * (0.3 + q) * side;
        x = lerp(sx, F.x - 0.9, q); z = lerp(sz, F.z + side * 0.5, q) + lat;
        y = 0.15 + Math.sin(q * Math.PI) * (o.arc + 0.4) + Math.sin(q * 9 + age * 20) * 0.1 * q;
      } else {
        const q = (s - 0.62) / 0.38, a = q * Math.PI * 2.6 * side + 2.4, r = lerp(0.9, 0.55, q);
        x = F.x + Math.cos(a) * r; z = F.z + Math.sin(a) * r; y = 0.2 + q * 1.3 * o.climb;
      }
      out.set(x, y, z);
    },
    width: (u, age) => (o.w * (1 - u * 0.7)) * Math.min(1, age / 0.1) * Math.min(1, (o.life - age) / 0.25),
    col: (u, age, out) => out.copy(base).lerp(tip, Math.pow(u, 1.5)).multiplyScalar(o.solid ? 1 : Math.min(1, (o.life - age) / 0.25)),
  });
}
/** Things dropped from the sky onto the foe, each landing at its own time. Returns the landing fx entries. */
export function rain(V, c, L, n, startMs, spanMs) {
  const F = c.F, k = L.T.k;
  for (let i = 0; i < V.n(n); i++) {
    const a = rnd(0, TAU), r = rnd(0, 1.4) * k, x = F.x + Math.cos(a) * r, z = F.z + Math.sin(a) * r, d = rnd(0, spanMs / 1000), fall = 0.42;
    const col = L.el === 'hoa' ? [0xfff0b0, 0xff7a20] : L.el === 'thuy' ? [0xffffff, 0x7fd0ff] : L.el === 'moc' ? [0xb8e060, 0x3e8a32] : L.el === 'kim' ? [0xffffff, 0xbfe0ff] : [0xc8a878, 0x7a5a38];
    const spr = L.el === 'hoa' ? 'flameB' : L.el === 'moc' ? 'leaf' : L.el === 'tho' ? 'rock' : 'spark';
    V.emit(spr, { x: x - 0.9, y: 6.5, z, vx: 0.9 / fall, vy: -6.5 / fall, vz: 0, s0: (spr === 'spark' ? 0.2 : 0.6) * k, s1: (spr === 'spark' ? 0.12 : 0.8) * k, stretch: spr === 'spark' ? 3.5 : 0, life: fall, col, delay: d, hold: 1, fi: 0.05, spin: 6, rot: rnd(0, 6), gain: 1 });
    V.emit('glow', { x, y: 0.06, z, flat: true, s0: 0.2, s1: 1.1 * k, life: fall, col: [L.pal.hot, L.pal.mid], fi: 0.5, hold: 0.5, gain: 0.6, delay: Math.max(0, d - 0.1) });
    // landing (a little after its fall)
    V.later(d + fall, () => {
      for (let j = 0, m = V.n(7); j < m; j++) { const b = rnd(0, TAU); bit(V, L.el, x, 0.2, z, Math.cos(b) * rnd(1, 3), rnd(2, 5), Math.sin(b) * rnd(1, 3), 0.8 * k); }
      V.emit('ring', { x, y: 0.07, z, flat: true, s0: 0.2, s1: 1.7 * k, life: 0.4, col: [L.acc.col, L.pal.mid], fi: 0.04, hold: 0.1 });
    });
  }
}
export { trail, helix, FX, BURST, V3, clamp, lerp, TAU };
