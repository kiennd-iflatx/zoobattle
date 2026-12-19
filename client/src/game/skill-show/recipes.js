/**
 * Skill lab recipes: one family per element. Each recipe is `(V, c, a)`: V the effects kit (vfx.js), c the show (c.A the
 * attacker's beast, c.F the foe's spot, c.loop(ms, fn) a per-frame emitter), a the recipe's own numbers.
 * Fire: curling flames, embers, heat ring. Water: swirling wave, splash, bubbles. Wood: whipping vines, leaf burst, pollen.
 * Metal: bright blade slashes, electric arcs. Earth: cracking ground, rock burst, rolling dust.
 */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const _c0 = new THREE.Color(), _c1 = new THREE.Color();
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/**
 * The core of a burst (the white bloom) as the look wants it: `a.tint` (the accent / element colour the white leans to) and `a.gain` (its cap,
 * under 1 so the centre never blows out; a legendary keeps more). No `a`: the plain white of the divine scenes.
 */
const _m0 = new THREE.Color(), _m1 = new THREE.Color();
const lean = (a, hex, t = 0.6) => (a && a.tint != null ? _m0.setHex(hex).lerp(_m1.setHex(a.tint), t).getHex() : hex);
const cap = a => (a && a.gain != null ? a.gain : 1);

/** A ribbon that follows a moving point (the beast): the last positions, thin at the tail. */
export function trail(V, getPos, o) {
  const hist = [], tmp = new THREE.Vector3(), hot = new THREE.Color(o.hot), cool = new THREE.Color(o.cool);
  let last = -1;
  V.ribbon({
    life: o.life, seg: 26, solid: false,
    path(u, age, out) {
      if (age !== last) { last = age; if (age < o.follow) { getPos(tmp); hist.push(tmp.clone()); } else if (hist.length) hist.push(hist[hist.length - 1].clone()); if (hist.length > o.n) hist.shift(); }
      out.copy(hist[Math.round(u * (hist.length - 1))] || tmp);
    },
    width: (u, age) => o.w * Math.pow(u, 0.7) * Math.min(1, (o.life - age) / 0.2) * (o.wob ? 1 + 0.25 * Math.sin(u * 17 - age * 30) : 1),
    col: (u, age, out) => out.copy(cool).lerp(hot, Math.pow(u, 1.8)).multiplyScalar(Math.pow(u, 1.1) * Math.min(1, (o.life - age) / 0.25)),
  });
}
/** A spiral ribbon round a vertical axis at (x, z). */
export function helix(V, x, z, o) {
  const a0 = rnd(0, TAU), dir = o.dir ?? 1, hot = new THREE.Color(o.hot), cool = new THREE.Color(o.cool);
  V.ribbon({
    life: o.life, seg: 24, delay: o.delay, solid: false,
    path(u, age, out) {
      const rise = clamp(age / (o.life * 0.7)), s = u * clamp(age / (o.life * 0.45) + 0.0001);
      const r = lerp(o.r0, o.r1, rise) * (0.7 + 0.3 * Math.sin(u * 3));
      const a = a0 + dir * (s * o.turns * TAU + age * (o.spin ?? 5));
      out.set(x + Math.cos(a) * r, o.y0 + s * o.h * (0.6 + 0.4 * rise), z + Math.sin(a) * r);
    },
    width: (u, age) => o.w * Math.sin(Math.min(1, u * 1.1 + 0.05) * Math.PI) * Math.min(1, (o.life - age) / 0.3),
    col: (u, age, out) => out.copy(cool).lerp(hot, 1 - u).multiplyScalar(Math.min(1, (o.life - age) / 0.3) * 0.95),
  });
}

/* ───────────────────────── fire ───────────────────────── */
function fireBurst(V, c, a = {}) {
  const F = c.F, X = F.x, Z = F.z, k = (a && a.k) ?? 1, g = cap(a);
  // white-hot flash and star
  V.emit('rays', { x: X, y: 0.9, z: Z, s0: 0.5 * k, s1: 4.6 * k, rot: rnd(0, 6), spin: 1.2, life: 0.26, col: [lean(a, 0xffffff), 0xffc060], fi: 0.05, hold: 0.1, gain: g });
  V.emit('glow', { x: X, y: 0.9, z: Z, s0: 1 * k, s1: 4.2 * k, life: 0.4, col: [lean(a, 0xfff0c0), 0xff7a20], fi: 0.06, hold: 0.1, gain: 0.75 * g });
  // curling flames (billboards, tips up), every one with its own curl and colour ramp white -> yellow -> orange -> ember
  const n = V.n(Math.round(20 * k));
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), sp = rnd(0.3, 1.9) * k, up = rnd(2.2, 4.6) * k;
    V.emit(i % 2 ? 'flameA' : 'flameB', {
      x: X + Math.cos(a) * 0.15, y: rnd(0.1, 0.5), z: Z + Math.sin(a) * 0.15, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: up,
      drag: 1.7, grav: -1.2, swirl: 5.5, sf: rnd(6, 10), life: rnd(0.65, 1.15), s0: rnd(0.7, 1.1) * k, s1: rnd(1.7, 2.7) * k,
      rot: rnd(-0.4, 0.4), spin: rnd(-1.6, 1.6), col: [lean(a, 0xfff2c0, 0.5), 0xffb23a, 0xff5a14, 0x7a1a08], fi: 0.08, hold: 0.28, delay: rnd(0, 0.16), gain: 0.55 + 0.4 * g,
    });
  }
  // embers
  const m = V.n(Math.round(42 * k));
  for (let i = 0; i < m; i++) {
    const a = rnd(0, TAU), sp = rnd(1.2, 5.2) * k;
    V.emit('spark', {
      x: X, y: rnd(0.2, 0.9), z: Z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rnd(3, 8.5) * k, grav: 8, drag: 0.4, floor: true, bounce: 0.3,
      s0: rnd(0.09, 0.2), s1: 0.04, stretch: 1.25, life: rnd(0.9, 1.7), col: [0xfff0b0, 0xff9a2a, 0xe0301a], fi: 0.02, hold: 0.45, delay: rnd(0, 0.1),
    });
  }
  // heat rings: ground, and one standing up round the blast
  V.emit('ring', { x: X, y: 0.07, z: Z, flat: true, s0: 0.4, s1: 5.2 * k, life: 0.6, col: [0xffe08a, 0xff6a1a], fi: 0.03, hold: 0.1 });
  V.emit('ring', { x: X, y: 0.07, z: Z, flat: true, s0: 0.2, s1: 3.2 * k, life: 0.75, col: [0xff9a3a, 0x8a2a10], fi: 0.05, hold: 0.1, delay: 0.1, gain: 0.7 });
  V.emit('ring', { x: X, y: 0.9, z: Z, s0: 0.4, s1: 4.4 * k, life: 0.5, col: [lean(a, 0xffffff), 0xff8a30], fi: 0.03, hold: 0.1, rot: 0, gain: 0.8 * g });
  // smoke
  const s = V.n(Math.round(7 * k));
  for (let i = 0; i < s; i++) V.emit('smoke', { x: X + rnd(-0.5, 0.5), y: rnd(0.3, 1), z: Z + rnd(-0.5, 0.5), vx: rnd(-0.5, 0.5), vz: rnd(-0.5, 0.5), vy: rnd(1, 2.2), drag: 0.8, s0: 0.7, s1: rnd(2, 3.2) * k, life: rnd(1.3, 2), spin: rnd(-1, 1), col: [0x5a4034, 0x2a2420], delay: rnd(0.1, 0.4), fi: 0.15, hold: 0.3 });
  V.decal('blot', X, Z, 3.4 * k, 0x16100c, 3.2);
  V.flash(0xff8a30, 3.6 * k * g, 0.8, X, 1.2, Z);
}
function fireCharge(V, c) {
  const P = c.A.root.position;
  V.emit('glow', { x: P.x, y: 0.8, z: P.z, s0: 0.4, s1: 2.6, life: 0.55, col: [0xffe08a, 0xff6a1a], fi: 0.35, hold: 0.6, gain: 0.8 });
  const n = V.n(22);
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), r = rnd(1.4, 2.4), life = rnd(0.35, 0.55);
    V.emit('spark', { x: P.x + Math.cos(a) * r, y: rnd(0.1, 1.4), z: P.z + Math.sin(a) * r, vx: -Math.cos(a) * r / life, vz: -Math.sin(a) * r / life, vy: rnd(0, 1.2), s0: 0.1, s1: 0.05, stretch: 1.3, life, col: [0xfff0b0, 0xff8a2a], fi: 0.1, hold: 0.7, delay: rnd(0, 0.15) });
  }
  V.emit('ring', { x: P.x, y: 0.07, z: P.z, flat: true, s0: 2.6, s1: 0.5, life: 0.45, col: [0xff8a2a, 0xffd060], fi: 0.2, hold: 0.5 });
  V.flash(0xff7a20, 1.2, 0.6, P.x, 1, P.z);
}
function fireAscend(V, c, a) {
  const tmp = V3(0, 0, 0);
  trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.55, c.A.root.position.z), { life: (a.ms + 500) / 1000, follow: a.ms / 1000, n: 24, w: 0.9, hot: 0xfff0b0, cool: 0xff4a10, wob: true });
  c.loop(a.ms, dt => {
    const P = c.A.root.position;
    for (let i = 0; i < 2; i++) V.emit(i ? 'flameA' : 'flameB', { x: P.x + rnd(-0.3, 0.3), y: P.y + rnd(0.1, 0.6), z: P.z + rnd(-0.3, 0.3), vy: rnd(0.2, 1.2), vx: rnd(-0.4, 0.4), s0: 0.5, s1: 1.1, life: 0.5, swirl: 4, col: [0xfff0b0, 0xff7a20, 0x601808], rot: rnd(-0.3, 0.3), fi: 0.1, hold: 0.2 });
    if (Math.random() < 0.7) V.emit('spark', { x: P.x + rnd(-0.4, 0.4), y: P.y + 0.4, z: P.z + rnd(-0.4, 0.4), vx: rnd(-1, 1), vy: rnd(0.5, 2), vz: rnd(-1, 1), grav: 2, s0: 0.1, s1: 0.04, stretch: 1.1, life: 0.8, col: [0xffe090, 0xff4a10], hold: 0.4 });
  });
  void tmp;
}

/* ───────────────────────── water ───────────────────────── */
function waterGather(V, c) {
  const P = c.A.root.position;
  for (let i = 0; i < 3; i++) helix(V, P.x, P.z, { life: 0.8, delay: i * 0.05, r0: 1.5, r1: 0.7, h: 1.9, y0: 0.05, turns: 1.4, w: 0.38, hot: 0xf4fdff, cool: 0x2a8acf, dir: i % 2 ? -1 : 1 });
  V.emit('ring', { x: P.x, y: 0.07, z: P.z, flat: true, s0: 0.5, s1: 3, life: 0.6, col: [0xcdf2ff, 0x2a8acf], fi: 0.05, hold: 0.1 });
  V.emit('ring', { x: P.x, y: 0.07, z: P.z, flat: true, s0: 0.3, s1: 2, life: 0.7, col: [0xffffff, 0x4aa8e8], fi: 0.05, hold: 0.1, delay: 0.12 });
  const n = V.n(18);
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU);
    V.emit('bubble', { x: P.x + Math.cos(a) * rnd(0.3, 1.3), y: 0.1, z: P.z + Math.sin(a) * rnd(0.3, 1.3), vy: rnd(0.8, 2), swirl: 2, sf: 4, s0: rnd(0.12, 0.3), s1: rnd(0.2, 0.4), life: rnd(0.7, 1.2), col: 0xbfeaff, delay: rnd(0, 0.3), hold: 0.5 });
  }
  V.flash(0x4ab0ff, 1.4, 0.7, P.x, 1, P.z);
}
function waterSurf(V, c, a) {
  trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.45, c.A.root.position.z), { life: (a.ms + 600) / 1000, follow: a.ms / 1000, n: 26, w: 1.5, hot: 0xeafaff, cool: 0x1f78c8, wob: true });
  trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.2, c.A.root.position.z + 0.5), { life: (a.ms + 500) / 1000, follow: a.ms / 1000, n: 20, w: 0.7, hot: 0xffffff, cool: 0x4aa8e8 });
  c.loop(a.ms + 200, () => {
    const P = c.A.root.position;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      V.emit('spark', { x: P.x - 0.4, y: P.y + 0.3, z: P.z + side * 0.4, vx: rnd(-3, 0.5), vy: rnd(1.4, 3.6), vz: side * rnd(1, 3), grav: 9, s0: rnd(0.08, 0.16), s1: 0.04, stretch: 1, life: rnd(0.5, 0.9), col: [0xffffff, 0x7fd0ff], hold: 0.4 });
    }
    V.emit('glow', { x: P.x - 0.2, y: P.y + 0.2, z: P.z, s0: 0.6, s1: 1.4, life: 0.35, col: [0xcdf2ff, 0x2a8acf], gain: 0.5, fi: 0.2, hold: 0.2 });
  });
}
function waterCrash(V, c, a = {}) {
  const k = a.k ?? 1, F = c.F, g = cap(a);
  V.emit('glow', { x: F.x, y: 0.7, z: F.z, s0: 0.8 * k, s1: 4.8 * k, life: 0.4, col: [lean(a, 0xffffff), 0x4aa8e8], fi: 0.05, hold: 0.1, gain: g });
  // splash crown: drops thrown up and out, falling
  const n = V.n(Math.round(44 * k));
  for (let i = 0; i < n; i++) {
    const ang = rnd(0, TAU), sp = rnd(1, 3.4) * k;
    V.emit('spark', { x: F.x, y: 0.3, z: F.z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy: rnd(4.5, 8.5) * k, grav: 14, floor: true, s0: rnd(0.1, 0.22), s1: 0.06, stretch: 1.1, life: rnd(0.7, 1.15), col: [lean(a, 0xffffff), 0x9fe0ff, 0x3a98e0], hold: 0.55, delay: rnd(0, 0.06) });
  }
  // the swirling wave: ribbons spiralling up and out round the foe
  for (let i = 0; i < 4; i++) helix(V, F.x, F.z, { life: 0.9, delay: i * 0.045, r0: 0.4, r1: 1.9 * k, h: 2.3 * k, y0: 0.05, turns: 1.1, w: 0.7 * k, hot: lean(a, 0xffffff, 0.5), cool: 0x2a8acf, dir: i % 2 ? -1 : 1, spin: 7 });
  // foam
  const f = V.n(Math.round(12 * k));
  for (let i = 0; i < f; i++) {
    const ang = rnd(0, TAU), sp = rnd(1.5, 3.2);
    V.emit('glow', { x: F.x, y: 0.2, z: F.z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy: rnd(0.4, 1.4), drag: 2.2, s0: 0.4, s1: rnd(1, 1.8), life: rnd(0.5, 0.9), col: [lean(a, 0xffffff), 0x8fd0ff], gain: 0.55 * g, fi: 0.1, hold: 0.2 });
  }
  // bubbles
  const b = V.n(Math.round(24 * k));
  for (let i = 0; i < b; i++) {
    const ang = rnd(0, TAU), r = rnd(0, 1.4);
    V.emit('bubble', { x: F.x + Math.cos(ang) * r, y: rnd(0.1, 0.6), z: F.z + Math.sin(ang) * r, vx: rnd(-0.4, 0.4), vy: rnd(1.2, 3), swirl: 3, sf: 5, s0: rnd(0.14, 0.34), s1: rnd(0.2, 0.46), life: rnd(1, 1.7), col: 0xcdf0ff, delay: rnd(0, 0.35), hold: 0.55 });
  }
  V.emit('ring', { x: F.x, y: 0.07, z: F.z, flat: true, s0: 0.4, s1: 5 * k, life: 0.6, col: [lean(a, 0xffffff), 0x4aa8e8], fi: 0.03, hold: 0.1, gain: g });
  V.emit('ring', { x: F.x, y: 0.07, z: F.z, flat: true, s0: 0.2, s1: 3.2 * k, life: 0.75, col: [0xbfeaff, 0x2a78c8], fi: 0.05, hold: 0.1, delay: 0.1, gain: 0.8 });
  V.decal('blot', F.x, F.z, 3.6 * k, 0x1e4a78, 3, { max: 0.6 });
  V.flash(0x4ab0ff, 3 * k * g, 0.8, F.x, 1.3, F.z);
}

/* ───────────────────────── wood ───────────────────────── */
function woodGather(V, c) {
  const P = c.A.root.position;
  const n = V.n(20);
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), r = rnd(1.5, 2.6), life = rnd(0.5, 0.8);
    V.emit('leaf', { x: P.x + Math.cos(a) * r, y: rnd(0.2, 1.6), z: P.z + Math.sin(a) * r, vx: -Math.cos(a) * r / life, vz: -Math.sin(a) * r / life, swirl: 3, sf: 7, s0: rnd(0.16, 0.3), s1: rnd(0.16, 0.3), life, rot: rnd(0, 6), spin: rnd(-6, 6), col: pick([0x6ea84a, 0x8fd04e, 0x4a8a3a, 0xb8e060]), delay: rnd(0, 0.25), hold: 0.7 });
  }
  const m = V.n(22);
  for (let i = 0; i < m; i++) {
    const a = rnd(0, TAU), r = rnd(0.2, 1.4);
    V.emit('glow', { x: P.x + Math.cos(a) * r, y: 0.1, z: P.z + Math.sin(a) * r, vy: rnd(0.5, 1.6), swirl: 1.5, sf: 3, s0: rnd(0.12, 0.22), s1: 0.08, life: rnd(0.9, 1.5), col: [0xfff4a0, 0xa8e860], delay: rnd(0, 0.4), hold: 0.5, gain: 0.8 });
  }
  V.emit('ring', { x: P.x, y: 0.07, z: P.z, flat: true, s0: 0.4, s1: 3, life: 0.6, col: [0xd8ff9a, 0x4a9a2a], fi: 0.05, hold: 0.1 });
  V.flash(0x7ad84a, 1.3, 0.7, P.x, 1, P.z);
}
/** One vine: out of the ground at the attacker, whipping to the foe, then wound up round it. */
function vine(V, c, o) {
  const A = c.A.root.position, F = c.F;
  const sx = A.x + 0.5, sz = A.z + o.side * 0.7, side = o.side;
  const base = new THREE.Color(0x2c6a22), tip = new THREE.Color(0x9ae04e);
  V.ribbon({
    life: o.life, seg: 28, solid: true, delay: o.delay,
    path(u, age, out) {
      const rev = clamp(age / 0.34) , s = u * rev;
      let x, y, z;
      if (s < 0.62) { // out along the whip
        const q = s / 0.62, lat = Math.sin(q * Math.PI * 2.4 - age * 16) * 0.55 * (1 - q) * (0.3 + q) * side;
        x = lerp(sx, F.x - 0.9, q); z = lerp(sz, F.z + side * 0.5, q) + lat;
        y = 0.15 + Math.sin(q * Math.PI) * (o.arc + 0.4) + Math.sin(q * 9 + age * 20) * 0.1 * q;
      } else { // wound up round the foe
        const q = (s - 0.62) / 0.38, a = q * Math.PI * 2.6 * (side) + 2.4;
        const r = lerp(0.9, 0.55, q);
        x = F.x + Math.cos(a) * r; z = F.z + Math.sin(a) * r; y = 0.2 + q * 1.3 * o.climb;
      }
      out.set(x, y, z);
    },
    width: (u, age) => (0.36 * (1 - u * 0.72)) * Math.min(1, age / 0.1) * Math.min(1, (o.life - age) / 0.25),
    col: (u, age, out) => out.copy(base).lerp(tip, Math.pow(u, 1.5)),
  });
}
function woodVines(V, c) {
  const n = V.hi ? 4 : 3;
  for (let i = 0; i < n; i++) vine(V, c, { side: i % 2 ? 1 : -1, delay: i * 0.07, life: 1.1, arc: rnd(0.6, 1.3), climb: rnd(0.8, 1.2) });
  const P = c.A.root.position;
  const m = V.n(14);
  for (let i = 0; i < m; i++) V.emit('rock', { x: P.x + 0.5 + rnd(-0.6, 0.6), y: 0.1, z: P.z + rnd(-1, 1), vx: rnd(-0.6, 0.6), vy: rnd(2, 4), vz: rnd(-0.6, 0.6), grav: 12, floor: true, bounce: 0.2, s0: rnd(0.08, 0.16), s1: 0.1, life: 0.8, spin: rnd(-8, 8), rot: rnd(0, 6), col: 0x6a4a28, hold: 0.7 });
}
function woodBurst(V, c, a = {}) {
  const k = a.k ?? 1, F = c.F, g = cap(a);
  V.emit('glow', { x: F.x, y: 0.9, z: F.z, s0: 0.8 * k, s1: 4.4 * k, life: 0.4, col: [lean(a, 0xf4ffd0), 0x5ac83a], fi: 0.05, hold: 0.1, gain: g });
  V.emit('rays', { x: F.x, y: 0.9, z: F.z, s0: 0.4, s1: 3.6 * k, rot: rnd(0, 6), spin: -1, life: 0.24, col: [lean(a, 0xffffff), 0x9ae04e], fi: 0.05, hold: 0.1, gain: g });
  const n = V.n(Math.round(44 * k));
  for (let i = 0; i < n; i++) {
    const ang = rnd(0, TAU), sp = rnd(1.2, 5.5) * k;
    V.emit('leaf', {
      x: F.x, y: rnd(0.3, 1.2), z: F.z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy: rnd(2, 6.5) * k, drag: 1.4, grav: 3.2, swirl: 5, sf: rnd(5, 9),
      s0: rnd(0.22, 0.4), s1: rnd(0.2, 0.34), life: rnd(1.1, 1.9), rot: rnd(0, 6), spin: rnd(-9, 9), col: pick([0x6ea84a, 0x8fd04e, 0x3e8a32, 0xb8e060, 0x58b840]), hold: 0.65, floor: true, delay: rnd(0, 0.08),
    });
  }
  const m = V.n(Math.round(40 * k));
  for (let i = 0; i < m; i++) {
    const ang = rnd(0, TAU), sp = rnd(0.4, 2.2);
    V.emit('glow', { x: F.x, y: rnd(0.2, 1), z: F.z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy: rnd(0.8, 2.4), drag: 1.1, swirl: 2.2, sf: 3, s0: rnd(0.14, 0.3), s1: 0.06, life: rnd(1.3, 2.3), col: [0xfffab0, 0xd8f060, 0x7ac840], delay: rnd(0, 0.2), hold: 0.4, gain: 0.85 });
  }
  V.emit('ring', { x: F.x, y: 0.07, z: F.z, flat: true, s0: 0.4, s1: 4.6 * k, life: 0.55, col: [0xe8ffb0, 0x58b840], fi: 0.03, hold: 0.1 });
  V.emit('ring', { x: F.x, y: 0.07, z: F.z, flat: true, s0: 0.2, s1: 3 * k, life: 0.7, col: [0xbfef7a, 0x2a7a2a], fi: 0.05, hold: 0.1, delay: 0.1, gain: 0.8 });
  V.decal('blot', F.x, F.z, 3.4 * k, 0x2e5a1c, 3.2, { max: 0.65 });
  V.flash(0x7ad84a, 3 * k * g, 0.8, F.x, 1.3, F.z);
}

/* ───────────────────────── metal ───────────────────────── */
function metalGather(V, c) {
  const P = c.A.root.position;
  const n = V.n(7);
  for (let i = 0; i < n; i++) {
    V.emit('rays', { x: P.x + rnd(-0.8, 0.8), y: rnd(0.3, 1.4), z: P.z + rnd(-0.6, 0.6), s0: 0.05, s1: rnd(0.5, 0.9), rot: rnd(0, 6), spin: rnd(-2, 2), life: rnd(0.25, 0.4), col: [0xffffff, 0xbfe4ff], delay: i * 0.05, fi: 0.2, hold: 0.3 });
  }
  const m = V.n(18);
  for (let i = 0; i < m; i++) {
    const a = rnd(0, TAU), r = rnd(1.2, 2.2), life = rnd(0.3, 0.5);
    V.emit('spark', { x: P.x + Math.cos(a) * r, y: rnd(0.2, 1.2), z: P.z + Math.sin(a) * r, vx: -Math.cos(a) * r / life, vz: -Math.sin(a) * r / life, s0: 0.08, s1: 0.04, stretch: 1.4, life, col: [0xffffff, 0xbfe0ff], hold: 0.7, delay: rnd(0, 0.12) });
  }
  V.emit('ring', { x: P.x, y: 0.07, z: P.z, flat: true, s0: 2.4, s1: 0.5, life: 0.4, col: [0xffffff, 0x7ab0e8], fi: 0.2, hold: 0.5 });
  V.flash(0xcfe8ff, 1.6, 0.5, P.x, 1, P.z);
}
function metalDash(V, c, a) {
  trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.5, c.A.root.position.z), { life: (a.ms + 450) / 1000, follow: a.ms / 1000, n: 22, w: 0.9, hot: 0xffffff, cool: 0x7ab0ff });
  trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.25, c.A.root.position.z + 0.45), { life: (a.ms + 400) / 1000, follow: a.ms / 1000, n: 18, w: 0.36, hot: 0xffe9a8, cool: 0xffffff });
  c.loop(a.ms, () => {
    const P = c.A.root.position;
    V.emit('spark', { x: P.x - 0.5, y: P.y + rnd(0.1, 0.9), z: P.z + rnd(-0.5, 0.5), vx: rnd(-9, -4), vy: rnd(-0.2, 0.6), s0: 0.1, s1: 0.04, stretch: 2.2, life: 0.35, col: [0xffffff, 0x8fc4ff], hold: 0.3, fi: 0.05 });
  });
}
function slashAt(V, F, ang, big, delay) {
  const k = big;
  V.emit('slash', { x: F.x, y: 0.75, z: F.z, s0: 0.5 * k, s1: 3.1 * k, rot: ang, life: 0.34, col: [0xf0f8ff, 0xa8d0ff, 0x5a90e8], fi: 0.04, hold: 0.25, delay, gain: 0.95 });
  V.emit('slash', { x: F.x, y: 0.75, z: F.z, s0: 0.3 * k, s1: 2.6 * k, rot: ang + 0.08, life: 0.26, col: [0xffffff, 0xffe8a0], fi: 0.04, hold: 0.2, delay: delay + 0.02, gain: 0.7 });
  // a thin bright blade of light across it
  const dx = Math.cos(ang + 1.2), dy = Math.sin(ang + 1.2);
  V.ribbon({
    life: 0.3, seg: 14, delay, solid: false,
    path(u, age, out) { const q = (u - 0.5) * 2 * 2.6 * k; out.set(F.x + q * dx * 0.25, 0.75 + q * dy * 0.9, F.z + q * 0.55); },
    width: (u, age) => 0.2 * k * Math.sin(u * Math.PI) * Math.max(0, 1 - age / 0.3),
    col: (u, age, out) => out.setRGB(1, 1, 1).multiplyScalar(Math.max(0, 1 - age / 0.28)),
  });
}
function metalSlashes(V, c, a = {}) {
  const k = a.k ?? 1, F = c.F;
  slashAt(V, F, 0.7, 1.0 * k, 0);
  slashAt(V, F, -0.55, 1.1 * k, 0.07);
  slashAt(V, F, 1.55, 0.95 * k, 0.14);
}
function metalBurst(V, c, a = {}) {
  const k = a.k ?? 1, F = c.F, A = c.A.root.position, g = cap(a);
  V.emit('rays', { x: F.x, y: 0.8, z: F.z, s0: 0.6, s1: 3.4 * k, rot: 0.2, spin: 2, life: 0.3, col: [lean(a, 0xffffff), 0xaad0ff], fi: 0.04, hold: 0.1, gain: g });
  V.emit('glow', { x: F.x, y: 0.8, z: F.z, s0: 1, s1: 3.6 * k, life: 0.34, col: [lean(a, 0xffffff), 0x6aa0ff], fi: 0.05, hold: 0.1, gain: 0.7 * g });
  // electric arcs: round the foe and one back to the attacker
  const bolts = V.hi ? 7 : 4;
  for (let i = 0; i < bolts; i++) {
    const ang = rnd(0, TAU), r = rnd(1.4, 2.6) * k;
    V.bolt(V3(F.x, rnd(0.4, 1), F.z), V3(F.x + Math.cos(ang) * r, rnd(0.1, 1.4), F.z + Math.sin(ang) * r), { n: 8, jag: 0.6, w: 0.42 * k, delay: rnd(0.04, 0.22), col: pick([0x7fc4ff, 0xb8e0ff, lean(a, 0xffffff)]), life: rnd(0.3, 0.45) });
  }
  V.bolt(V3(A.x + 0.3, 0.8, A.z), V3(F.x - 0.3, 0.8, F.z), { n: 12, jag: 0.6, w: 0.5, col: 0x9fd0ff, life: 0.38, arc: 0.4, delay: 0.08 });
  V.bolt(V3(F.x, 2.4, F.z), V3(F.x, 0.1, F.z), { n: 8, jag: 0.6, w: 0.55 * k * g, col: lean(a, 0xcfe8ff), life: 0.4, delay: 0.1 });
  // sparks that bounce
  const n = V.n(Math.round(40 * k));
  for (let i = 0; i < n; i++) {
    const ang = rnd(0, TAU), sp = rnd(2, 7.5) * k;
    V.emit('spark', { x: F.x, y: rnd(0.3, 1), z: F.z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy: rnd(2, 7), grav: 12, floor: true, bounce: 0.5, s0: rnd(0.08, 0.17), s1: 0.04, stretch: 1.5, life: rnd(0.6, 1.2), col: [lean(a, 0xffffff), pick([0xffd86a, 0x9fd8ff]), 0xff9a3a], hold: 0.45, delay: rnd(0, 0.1) });
  }
  V.emit('ring', { x: F.x, y: 0.07, z: F.z, flat: true, s0: 0.3, s1: 5 * k, life: 0.45, col: [lean(a, 0xffffff), 0x7ab0ff], fi: 0.03, hold: 0.1, gain: g });
  V.emit('ring', { x: F.x, y: 0.9, z: F.z, s0: 0.3, s1: 4.2 * k, life: 0.4, col: [lean(a, 0xffffff), 0x9fd0ff], fi: 0.03, hold: 0.1, gain: 0.9 * g });
  V.decal('blot', F.x, F.z, 3 * k, 0x1a1c26, 2.6, { max: 0.6 });
  V.flash(0xcfe8ff, 4.2 * k * g, 0.6, F.x, 1.5, F.z);
}

/* ───────────────────────── earth ───────────────────────── */
const DIRT = [0x9a7a4e, 0x7a5a38, 0xb89a68, 0x6a5a48, 0x8a8478];
function earthGather(V, c) {
  const P = c.A.root.position;
  const n = V.n(11);
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), r = rnd(0.6, 1.8);
    V.emit('rock', { x: P.x + Math.cos(a) * r, y: 0.1, z: P.z + Math.sin(a) * r, vy: rnd(1.5, 3.4), vx: 0, vz: 0, drag: 1.2, s0: rnd(0.14, 0.3), s1: rnd(0.14, 0.3), life: rnd(0.9, 1.3), rot: rnd(0, 6), spin: rnd(-3, 3), col: pick(DIRT), hold: 0.8, delay: rnd(0, 0.4), swirl: 1.2 });
  }
  const m = V.n(7);
  for (let i = 0; i < m; i++) {
    const a = rnd(0, TAU);
    V.emit('smoke', { x: P.x + Math.cos(a) * 1.1, y: 0.2, z: P.z + Math.sin(a) * 1.1, vx: Math.cos(a) * 1.2, vz: Math.sin(a) * 1.2, vy: 0.4, drag: 1.6, s0: 0.4, s1: 1.4, life: 0.9, col: [0xc8a878, 0x9a8466], spin: rnd(-1, 1), hold: 0.3 });
  }
  V.emit('ring', { x: P.x, y: 0.07, z: P.z, flat: true, s0: 0.3, s1: 2.6, life: 0.55, col: [0xffd9a0, 0x8a5a2a], fi: 0.05, hold: 0.1 });
  V.flash(0xd89a4a, 1.2, 0.8, P.x, 1, P.z);
}
function earthQuake(V, c, a = {}) {
  const k = a.k ?? 1, X = a.xk != null ? c.F.x * a.xk : c.F.x, Z = c.F.z, g = cap(a);
  V.emit('glow', { x: X, y: 0.4, z: Z, s0: 1, s1: 5 * k, life: 0.35, col: [lean(a, 0xfff0c0), 0xe09030], fi: 0.05, hold: 0.1, gain: g });
  V.decal('cracks', X, Z, 7.4 * k, 0xffa040, 1.5, { grow: 0.28, max: 1 });
  V.decal('blot', X, Z, 3.8 * k, 0x1a120a, 3.6, { max: 0.7 });
  V.decal('cracks', X, Z, 7.4 * k, 0x6a3a14, 3.2, { grow: 0.3, max: 0.5, rot: 0.4 });
  // rocks thrown up, tumbling, bouncing
  const n = V.n(Math.round(34 * k));
  for (let i = 0; i < n; i++) {
    const ang = rnd(0, TAU), sp = rnd(0.8, 4.2) * k;
    V.emit('rock', { x: X + Math.cos(ang) * 0.3, y: 0.15, z: Z + Math.sin(ang) * 0.3, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy: rnd(4, 9.5) * k, grav: 17, floor: true, bounce: 0.38, s0: rnd(0.18, 0.5) * k, s1: rnd(0.15, 0.4) * k, life: rnd(1.2, 1.9), rot: rnd(0, 6), spin: rnd(-9, 9), col: pick(DIRT), hold: 0.7, delay: rnd(0, 0.06) });
  }
  // rolling dust: a ring of big soft puffs rolling out along the ground
  const d = V.n(Math.round(18 * k));
  for (let i = 0; i < d; i++) {
    const ang = i / d * TAU + rnd(-0.2, 0.2), sp = rnd(2.4, 4.2) * k;
    V.emit('smoke', { x: X, y: rnd(0.2, 0.5), z: Z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy: rnd(0.2, 0.7), drag: 2, s0: 0.6, s1: rnd(2.2, 3.4) * k, life: rnd(1.1, 1.7), spin: rnd(-1.4, 1.4), rot: rnd(0, 6), col: [0xcdb088, 0xa89068, 0x8a7656], fi: 0.08, hold: 0.25, delay: rnd(0, 0.07) });
  }
  const u = V.n(Math.round(8 * k));
  for (let i = 0; i < u; i++) V.emit('smoke', { x: X + rnd(-0.7, 0.7), y: 0.3, z: Z + rnd(-0.7, 0.7), vy: rnd(1.2, 2.6), vx: rnd(-0.5, 0.5), vz: rnd(-0.5, 0.5), drag: 0.9, s0: 0.8, s1: rnd(2, 3) * k, life: rnd(1.3, 2), spin: rnd(-1, 1), col: [0xd8c098, 0x9a8466], delay: rnd(0, 0.2), hold: 0.3 });
  V.emit('ring', { x: X, y: 0.07, z: Z, flat: true, s0: 0.3, s1: 6.4 * k, life: 0.6, col: [0xffe0a8, 0x9a6a30], fi: 0.03, hold: 0.1 });
  V.emit('ring', { x: X, y: 0.07, z: Z, flat: true, s0: 0.2, s1: 4.2 * k, life: 0.75, col: [0xffcc88, 0x6a4018], fi: 0.05, hold: 0.1, delay: 0.1, gain: 0.8 });
  V.flash(0xe0a050, 3.2 * k * g, 0.9, X, 1.2, Z);
}
function earthRumble(V, c, a) {
  c.loop(a.ms, () => {
    const F = c.F;
    V.emit('smoke', { x: F.x + rnd(-1.2, 1.2), y: 0.1, z: F.z + rnd(-1, 1), vy: rnd(0.4, 1.4), s0: 0.3, s1: 1.1, life: 0.7, col: [0xc8a878, 0x9a8466], hold: 0.3, spin: 1 });
  });
}

/* ───────────────────────── Thần Thú ───────────────────────── */
function summonCircle(V, c, a) {
  const P = a.at || { x: 0, z: 0 };
  V.emit('glyph', { x: P.x, y: 0.05, z: P.z, flat: true, s0: 2.2, s1: 6.8, rot: 0, spin: 1.1, life: a.ms / 1000, col: [0xffe9a0, 0xff7a2a, 0xff4a1a], fi: 0.2, hold: 0.7, gain: 1.1 });
  V.emit('glyph', { x: P.x, y: 0.06, z: P.z, flat: true, s0: 1.4, s1: 4.4, rot: 1, spin: -1.8, life: a.ms / 1000, col: [0xfff4c0, 0xffa030], fi: 0.25, hold: 0.65, gain: 0.8 });
  V.emit('ring', { x: P.x, y: 0.07, z: P.z, flat: true, s0: 0.5, s1: 7, life: 0.7, col: [0xffe9a0, 0xff6a1a], fi: 0.04, hold: 0.1 });
  c.loop(a.ms, () => { // embers spiralling up out of the circle
    const an = rnd(0, TAU), r = rnd(0.5, 3);
    V.emit('spark', { x: P.x + Math.cos(an) * r, y: 0.1, z: P.z + Math.sin(an) * r, vy: rnd(2.5, 5.5), vx: -Math.sin(an) * 1.2, vz: Math.cos(an) * 1.2, drag: 0.3, s0: rnd(0.1, 0.2), s1: 0.04, stretch: 1.2, life: rnd(0.7, 1.3), col: [0xfff0b0, 0xff8a2a, 0xe0301a], hold: 0.5 });
    if (Math.random() < 0.5) V.emit('flameB', { x: P.x + Math.cos(an) * r, y: 0.05, z: P.z + Math.sin(an) * r, vy: rnd(1, 2.4), s0: 0.5, s1: 1.2, life: 0.7, swirl: 3, col: [0xfff0b0, 0xff7a20, 0x601808], fi: 0.1, hold: 0.25, rot: rnd(-0.3, 0.3) });
  });
  V.flash(0xff8a30, 2.4, 1.2, P.x, 2, P.z);
}
function phoenixSweep(V, c, a) {
  // a great wing of flame carried across the board
  const A = c.A.root.position;
  trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.9, c.A.root.position.z), { life: (a.ms + 600) / 1000, follow: a.ms / 1000, n: 26, w: 2.6, hot: 0xfff2c0, cool: 0xff3a10, wob: true });
  trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.5, c.A.root.position.z - 0.8), { life: (a.ms + 500) / 1000, follow: a.ms / 1000, n: 22, w: 1.3, hot: 0xffd060, cool: 0xc02a10 });
  trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.5, c.A.root.position.z + 0.8), { life: (a.ms + 500) / 1000, follow: a.ms / 1000, n: 22, w: 1.3, hot: 0xffd060, cool: 0xc02a10 });
  c.loop(a.ms, () => {
    const P = c.A.root.position;
    for (let i = 0; i < 3; i++) V.emit(i % 2 ? 'flameA' : 'flameB', { x: P.x + rnd(-0.6, 0.6), y: P.y + rnd(0.2, 1.4), z: P.z + rnd(-1, 1), vy: rnd(0.4, 1.8), vx: rnd(-1.6, -0.2), s0: 0.8, s1: 1.8, life: 0.7, swirl: 4, col: [0xfff2c0, 0xff8a20, 0x701808], rot: rnd(-0.4, 0.4), fi: 0.1, hold: 0.25 });
    V.emit('spark', { x: P.x, y: P.y + rnd(0.2, 1.4), z: P.z + rnd(-1.2, 1.2), vx: rnd(-6, -2), vy: rnd(-0.5, 1.5), grav: 2, s0: 0.12, s1: 0.04, stretch: 1.6, life: 0.8, col: [0xfff0b0, 0xff6a1a], hold: 0.4 });
  });
  void A;
}

export const FX = {
  'fire.charge': fireCharge, 'fire.ascend': fireAscend, 'fire.burst': (V, c, a) => fireBurst(V, c, a),
  'water.gather': waterGather, 'water.surf': waterSurf, 'water.crash': waterCrash,
  'wood.gather': woodGather, 'wood.vines': woodVines, 'wood.burst': woodBurst,
  'metal.gather': metalGather, 'metal.dash': metalDash, 'metal.slashes': metalSlashes, 'metal.burst': metalBurst,
  'earth.gather': earthGather, 'earth.rumble': earthRumble, 'earth.quake': earthQuake,
  'summon.circle': summonCircle, 'summon.sweep': phoenixSweep,
};
