/**
 * The comedy library's effects (art style §5), next to the shared ones in game/fx.js (rings, puffs,
 * sparks, impacts, stars): instanced toon particles (leaves, drips, coins, feathers, wind streaks:
 * one InstancedMesh per kind, one draw call each however many are flying), dizzy birds round a head,
 * a red hand / paw print on a cheek, tomato splats on a face, a bump on a bonked head. Everything is on
 * world.dynamicRoot, short, shrinks out and is freed; counts follow comedy-rules.js budget().
 */
import * as THREE from 'three';
import { kit, B, grp } from '../../engine/kit.js';
import { getWorld } from '../state.js';
import { Settings } from '../settings.js';
import { budget, TAU } from './comedy-rules.js';
import { headOf } from './comedy-rig.js';

/** The effects' own clock (seconds, advanced by updateComedyFx: slow motion slows the effects too). */
let clock = 0;
export const fxBudget = () => budget(Settings.get('quality'), !!Settings.get('reduceMotion'));

/* ── Instanced particles ──────────────────────────────────────── */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const systems = new Map(); // kind → { mesh, list, max }

const KINDS = {
  leaf: () => new THREE.BoxGeometry(0.17, 0.02, 0.11),
  drip: () => new THREE.BoxGeometry(0.06, 0.08, 0.06),
  coin: () => new THREE.CylinderGeometry(0.11, 0.11, 0.035, 8),
  feather: () => new THREE.BoxGeometry(0.22, 0.012, 0.07),
  streak: () => new THREE.BoxGeometry(1, 0.035, 0.035),
  chunk: () => new THREE.BoxGeometry(0.09, 0.07, 0.09),
};
const MAX = { leaf: 120, drip: 60, coin: 60, feather: 40, streak: 60, chunk: 60 };

function system(kind) {
  let s = systems.get(kind);
  if (s && s.mesh.parent) return s;
  const w = getWorld();
  if (!w) return null;
  if (!s) {
    const mat = kit.toonMat({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(KINDS[kind](), mat, MAX[kind]);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, _c.set(0xffffff));
    mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false;
    s = { mesh, list: [], max: MAX[kind] };
    systems.set(kind, s);
  }
  w.dynamicRoot.add(s.mesh);
  return s;
}

/**
 * One particle: p {x,y,z}, v {x,y,z}, rot [x,y,z] + spin [x,y,z] (rad/s), size (number or [x,y,z]),
 * life s, grav (m/s²), drag (per s), flutter (side sway, leaves), floor (y it stops on; null = falls through),
 * bounce (0..1), color.
 */
export function emit(kind, o) {
  const s = system(kind);
  if (!s || s.list.length >= s.max) return;
  const size = Array.isArray(o.size) ? o.size : [o.size || 1, o.size || 1, o.size || 1];
  s.list.push({
    x: o.p.x, y: o.p.y, z: o.p.z, vx: o.v ? o.v.x : 0, vy: o.v ? o.v.y : 0, vz: o.v ? o.v.z : 0,
    rx: o.rot ? o.rot[0] : Math.random() * 3, ry: o.rot ? o.rot[1] : Math.random() * 3, rz: o.rot ? o.rot[2] : 0,
    wx: o.spin ? o.spin[0] : 0, wy: o.spin ? o.spin[1] : 0, wz: o.spin ? o.spin[2] : 0,
    size, age: 0, life: o.life || 1, grav: o.grav ?? 9, drag: o.drag || 0, flutter: o.flutter || 0, ph: Math.random() * TAU,
    floor: o.floor === undefined ? 0.02 : o.floor, bounce: o.bounce || 0, color: o.color ?? 0xffffff, rest: false,
  });
}

function updateSystems(dt) {
  for (const s of systems.values()) {
    const L = s.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i];
      q.age += dt;
      if (q.age >= q.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
      if (!q.rest) {
        q.vy -= q.grav * dt;
        if (q.drag) { const k = Math.exp(-q.drag * dt); q.vx *= k; q.vz *= k; q.vy *= q.grav ? Math.exp(-q.drag * 0.4 * dt) : k; }
        const sway = q.flutter ? Math.sin(q.age * 7 + q.ph) * q.flutter : 0;
        q.x += (q.vx + sway) * dt; q.y += q.vy * dt; q.z += (q.vz + sway * 0.6) * dt;
        q.rx += q.wx * dt; q.ry += q.wy * dt; q.rz += q.wz * dt;
        if (q.floor !== null && q.y < q.floor) {
          q.y = q.floor;
          if (q.bounce && Math.abs(q.vy) > 1) { q.vy = -q.vy * q.bounce; q.vx *= 0.6; q.vz *= 0.6; q.wx *= 0.5; q.wz *= 0.5; }
          else { q.rest = true; q.rx = Math.round(q.rx / Math.PI) * Math.PI; q.rz = Math.round(q.rz / Math.PI) * Math.PI; }
        }
      }
    }
    const m = s.mesh;
    for (let i = 0; i < L.length; i++) {
      const q = L[i], left = 1 - q.age / q.life, k = left < 0.3 ? left / 0.3 : 1; // shrink in the last 30 %
      _p.set(q.x, q.y, q.z); _q.setFromEuler(_e.set(q.rx, q.ry, q.rz)); _s.set(q.size[0] * k, q.size[1] * k, q.size[2] * k);
      m.setMatrixAt(i, _m.compose(_p, _q, _s));
      m.setColorAt(i, _c.set(q.color));
    }
    m.count = L.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}
const systemsBusy = () => { for (const s of systems.values()) if (s.list.length) return true; return false; };

/* ── Bursts built on the particles ────────────────────────────── */
const R = (a, b) => a + Math.random() * (b - a);

/** Coins jumping out of a pocket: arcs, a bounce, they lie a moment, shrink away. */
export function coinSpill(x, y, z, n, dir = null) {
  for (let i = 0; i < n; i++) {
    const a = dir ? Math.atan2(dir.z, dir.x) + R(-0.9, 0.9) : R(0, TAU), sp = R(1.2, 2.8);
    emit('coin', { p: { x, y, z }, v: { x: Math.cos(a) * sp, y: R(3.5, 6), z: Math.sin(a) * sp }, rot: [R(0, 3), 0, R(0, 3)],
      spin: [R(8, 16), 0, R(4, 10)], life: R(1.4, 1.9), grav: 14, bounce: 0.45, color: i % 3 ? 0xffd23f : 0xc7950f });
  }
}
/** A few feathers floating down, swaying. */
export function featherPuff(x, y, z, n, color = 0xf6f1e4) {
  for (let i = 0; i < n; i++) {
    const a = R(0, TAU);
    emit('feather', { p: { x, y, z }, v: { x: Math.cos(a) * R(0.6, 1.6), y: R(0.8, 1.8), z: Math.sin(a) * R(0.6, 1.6) },
      spin: [R(-3, 3), R(-5, 5), R(-3, 3)], life: R(1.1, 1.5), grav: 1.6, drag: 2.2, flutter: 0.9, color: i % 3 ? color : 0xe86e8f });
  }
}
/** Red drips running off a face (tomato). */
export function drips(x, y, z, n, color = 0xd8483c) {
  for (let i = 0; i < n; i++) emit('drip', { p: { x: x + R(-0.12, 0.12), y: y - R(0, 0.15), z: z + R(-0.15, 0.15) }, v: { x: R(-0.2, 0.2), y: R(-0.2, 0.4), z: R(-0.2, 0.2) },
    rot: [0, 0, 0], life: R(0.6, 1.1), grav: 6, color, size: R(0.7, 1.2) });
}
/** Juicy chunks flying off a splat. */
export function chunks(x, y, z, n, color = 0xd8483c, dir = null) {
  for (let i = 0; i < n; i++) {
    const a = dir ? Math.atan2(dir.z, dir.x) + R(-1.2, 1.2) : R(0, TAU), sp = R(1, 2.6);
    emit('chunk', { p: { x, y, z }, v: { x: Math.cos(a) * sp, y: R(1, 3), z: Math.sin(a) * sp }, spin: [R(-9, 9), R(-9, 9), R(-9, 9)], life: R(0.5, 0.8), grav: 11, color: i % 4 ? color : 0xffd23f });
  }
}

/* ── Dizzy birds round a head ─────────────────────────────────── */
const tweets = new Map(); // model → { g, birds, until, t }
const BIRD_COLS = [0x6f8fd8, 0xffd23f, 0xe86e8f];
function bird(parent, color) {
  const g = grp(0, 0, 0, 0, 1, parent);
  B(0.16, 0.11, 0.11, color, 0, 0, 0, g);
  B(0.1, 0.1, 0.1, color, 0.1, 0.06, 0, g);
  B(0.06, 0.03, 0.04, 0xff8a3d, 0.18, 0.08, 0, g);
  B(0.02, 0.025, 0.12, 0x1d1d1d, 0.13, 0.09, 0, g);
  const wings = [1, -1].map(s => { const w = grp(0, 0.08, s * 0.05, 0, 1, g); B(0.1, 0.02, 0.14, color, 0, 0, s * 0.07, w); return w; });
  return { g, wings };
}
/** Little birds circling over `model`'s head for `sec` seconds (plus game/fx.js stars from the caller). */
export function dizzyBirds(model, sec) {
  const w = getWorld();
  if (!w || !model || !model.g) return;
  let e = tweets.get(model);
  if (!e) {
    const g = new THREE.Group();
    w.dynamicRoot.add(g);
    const n = fxBudget().birds;
    e = { g, birds: Array.from({ length: n }, (_, i) => bird(g, BIRD_COLS[i % 3])), until: 0, t: 0 };
    tweets.set(model, e);
  }
  e.until = Math.max(e.until, clock + sec);
}
const _v = new THREE.Vector3();
function updateBirds(dt) {
  const now = clock;
  for (const [model, e] of tweets) {
    if (now > e.until || !model.g.parent) { e.g.parent && e.g.parent.remove(e.g); tweets.delete(model); continue; }
    e.t += dt;
    const h = headOf(model);
    model.g.updateWorldMatrix(true, false);
    _v.set(0, h.top / ((model.g.scale.y) || 1) + 0.18, 0);
    model.g.localToWorld(_v);
    e.g.position.copy(_v);
    const fade = Math.min(1, (e.until - now) / 0.3);
    e.g.scale.setScalar(Math.max(0.01, fade));
    e.birds.forEach((b, i) => {
      const a = e.t * 3.4 + (i / e.birds.length) * TAU;
      b.g.position.set(Math.cos(a) * 0.42, Math.sin(e.t * 6 + i) * 0.05, -Math.sin(a) * 0.42);
      b.g.rotation.y = a + Math.PI; // flying round, beak ahead
      const f = Math.sin(e.t * 26 + i) * 0.8;
      b.wings[0].rotation.x = f; b.wings[1].rotation.x = -f;
    });
  }
}

/* ── Prints, splats and bumps on a face ───────────────────────── */
const GRIDS = {
  hand: ['x.x.x..', 'x.x.x..', 'xxxxx.x', 'xxxxxxx', 'xxxxxx.', '.xxxx..'],
  paw: ['.x.x.', 'x...x', '.xxx.', 'xxxxx', '.xxx.'],
  trunk: ['.xxx.', 'x...x', 'x...x', 'x...x', '.xxx.'],
  flipper: ['..xx.', '.xxxx', 'xxxxx', '.xxx.', '..x..'],
  tail: ['xx....', '.xx...', '..xx..', '...xx.', '....xx'],
};
/** The head's frame: the split head (its own group) or the whole person. Returns { parent, y } (y = face centre). */
function faceFrame(m) {
  if (m.headG) return { parent: m.headG, y: 0.26 };
  return { parent: m.g, y: 1.52 + ((m.anchors && m.anchors.headDy) || 0) };
}
const marks = new Set(); // { g, mat, until, t, grow }
/**
 * A print on `model`'s cheek (side +1 = its left, +z) in pixel cells: 'hand' | 'paw' | 'trunk' |
 * 'flipper' | 'tail'; a 'head' bonk gets a bump on top instead. Fades after `sec`.
 */
export function printOn(model, kind = 'hand', sec = 3, side = 1) {
  if (!model || !model.g) return;
  const { parent, y } = faceFrame(model);
  if (kind === 'head') return bumpOn(model, sec);
  const rows = GRIDS[kind] || GRIDS.hand, cell = 0.055;
  const mat = kit.toonMat({ color: 0xd8483c, transparent: true, opacity: 0.92, depthWrite: false });
  mat.userData.own = true;
  const g = grp(0.02, y + 0.02, side * 0.268, 0, 1, parent);
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch !== 'x') return;
    const m = new THREE.Mesh(kit.G.box(cell, cell, 0.012), mat);
    m.position.set((c - (row.length - 1) / 2) * cell * (side > 0 ? -1 : 1), ((rows.length - 1) / 2 - r) * cell, 0);
    g.add(m);
  }));
  g.rotation.z = side * 0.25;
  marks.add({ g, mat, until: clock + sec, t: 0, pop: true });
}
/** A pink bump growing out of the top of the head (a bonk). */
export function bumpOn(model, sec = 3) {
  const { parent, y } = faceFrame(model);
  const g = grp(-0.02, y + 0.3 + (model.hairLift || 0), 0.06, 0, 1, parent);
  const mat = kit.toonMat({ color: 0xf2a08a });
  mat.userData.own = true;
  g.add(new THREE.Mesh(kit.G.box(0.16, 0.12, 0.16), mat)); g.children[0].position.y = 0.06;
  const top = new THREE.Mesh(kit.G.box(0.1, 0.06, 0.1), mat); top.position.y = 0.14; g.add(top);
  marks.add({ g, mat, until: clock + sec, t: 0, pop: true, grow: true });
}
function updateMarks(dt) {
  const now = clock;
  for (const mk of marks) {
    mk.t += dt;
    const left = mk.until - now;
    if (left <= 0 || !mk.g.parent) {
      mk.g.parent && mk.g.parent.remove(mk.g);
      mk.mat.dispose();
      marks.delete(mk);
      continue;
    }
    // pop in (a little overshoot), then fade in the last 0.6 s
    const pop = mk.t < 0.18 ? 0.4 + (mk.t / 0.18) * 0.8 : mk.t < 0.3 ? 1.2 - ((mk.t - 0.18) / 0.12) * 0.2 : 1;
    mk.g.scale.setScalar(mk.grow ? pop * (1 + Math.min(0.3, mk.t * 0.2)) : pop);
    if (mk.mat.transparent) mk.mat.opacity = Math.min(0.95, left / 0.6);
    if (mk.drip) mk.drip.scale.y = 1 + Math.min(1.8, mk.t * 0.9);
  }
}

/* ── Frame, clear ─────────────────────────────────────────────── */
export const comedyFxBusy = () => systemsBusy() || tweets.size > 0 || marks.size > 0;
export function updateComedyFx(dt) {
  clock += dt;
  updateSystems(dt);
  if (tweets.size) updateBirds(dt);
  if (marks.size) updateMarks(dt);
}
export function clearComedyFx() {
  for (const s of systems.values()) { s.list.length = 0; s.mesh.count = 0; if (s.mesh.parent) s.mesh.parent.remove(s.mesh); }
  for (const e of tweets.values()) e.g.parent && e.g.parent.remove(e.g);
  tweets.clear();
  for (const mk of marks) { mk.g.parent && mk.g.parent.remove(mk.g); mk.mat.dispose(); }
  marks.clear();
}
