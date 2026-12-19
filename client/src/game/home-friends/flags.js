/**
 * The flags on the cabin's roof (server/src/home-friends/flags.js): one for every duel lost to a friend, with that friend's
 * grinning face on it, all waving. All of them are one mesh: one draw call, whatever their number; they get smaller and
 * closer as they grow many: the ridge first, then the slopes, the chimney last; past `flags.shown` a board says "+N". One
 * that goes is pulled out, comically. A tap on one, or on the roof, lists whose they are (./flag-list.js).
 */
import * as THREE from 'three';
import { kit } from '../../engine/kit.js';
import { drawAvatar } from '../../ui/avatar.js';
import { getEngine, getWorld } from '../state.js';
import { app } from '../player.js';
import { Settings } from '../settings.js';
import { onFrame } from '../frame-hooks.js';
import { onGroundTap } from '../ground-tap.js';
import { fxPuffs, fxSparks } from '../fx.js';
import { homesteadState } from '../homestead/index.js';
import { ROOF } from '../homestead/cabin.js';
import { hash2 } from '../homestead/paint.js';
import { Sound } from '../../audio/sound.js';
import { dressed } from './pieces.js';

const POLE = 1.9, WIDE = 1.25, HIGH = 0.95, SMALLEST = 0.45, BIGGEST = 1.5; // m, and how much smaller or bigger they get
const SEG = 4;                                 // the cloth's folds
const CELL = 64, COLS = 8;                     // px of one face in the picture they share
const CLOTH = ['#d8483c', '#2f7fb8', '#3f8a2a', '#e08a1e', '#8e5bc4', '#23908a'];
const GRIN = 'gaptooth';
const NEAR = 15, PATIENCE = 14, PULL = 2.3, PULLS = 8; // m from the cabin to see one pulled; s at most till then; s it takes; shown at once
// as the game's camera sees it (always from +x +z): to the right, towards it
const RIGHT = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2), FACE = new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2), UP = new THREE.Vector3(0, 1, 0);

let live = null;   // { home, root, mesh, flags, data }
let wait = null;   // { data, since }: what to show once it can be seen

/* ── Where they stand ───────────────────────────────────── */
/** The places of `n` flags on the roof of building `b` (local metres): [{ x, y, z, s: size, tilt, lean, ph }]. Pure. */
export function places(n, b) {
  const s = Math.max(SMALLEST, Math.min(BIGGEST, Math.sqrt(12 / Math.max(1, n)))), long = b.d + 0.5, step = 0.95 * s, row = Math.floor(long / step) + 1;
  const top = ROOF.eave + ROOF.rise + 0.2, slope = (side, k) => ({ x: b.x + side * ROOF.half * k, y: top - ROOF.rise * k - 0.06 });
  const rows = [{ x: b.x, y: top }, slope(1, 0.24), slope(1, 0.48), slope(1, 0.72), slope(-1, 0.22), slope(1, 0.36), slope(1, 0.6), slope(-1, 0.44)];
  const out = [];
  for (const r of rows) {
    const k = Math.min(row, n - out.length);
    if (k <= 0) break;
    const gap = k > 1 ? Math.min(1.5, long / (k - 1)) : 0;
    for (let i = 0; i < k; i++) out.push({ x: r.x, y: r.y, z: b.z + (i - (k - 1) / 2) * gap });
  }
  for (let i = 0; out.length < n; i++) { const a = i * 2.4, q = Math.min(0.42, 0.1 * Math.sqrt(i)); out.push({ x: b.x - 1.9 + Math.cos(a) * q, y: ROOF.eave + ROOF.rise + 0.78, z: b.z - 2.3 + Math.sin(a) * q }); } // the chimney
  return out.map((p, i) => ({ ...p, s, tilt: (hash2(i, 3) - 0.5) * 0.34, lean: (hash2(i, 7) - 0.5) * 0.24, ph: hash2(i, 11) * 6.28 }));
}

/* ── The picture they share: cell 0 = the wood (and "+N"), then a face a friend ── */
function picture(data) {
  const n = data.by.length + 1, c = document.createElement('canvas'), rows = Math.ceil(n / COLS);
  c.width = COLS * CELL; c.height = rows * CELL;
  const g = c.getContext('2d'), face = document.createElement('canvas');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#a8703c'; g.fillRect(0, 0, CELL, CELL);
  const more = data.n - data.flags.length;
  if (more > 0) { g.fillStyle = '#5a3416'; g.fillRect(0, 14, CELL, 4); g.fillRect(0, 46, CELL, 4); g.fillStyle = '#fff1cf'; g.fillRect(0, 18, CELL, 28); g.fillStyle = '#b3332a'; g.font = '900 24px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`+${more}`, CELL / 2, 33, CELL - 6); }
  data.by.forEach((f, i) => {
    const x = ((i + 1) % COLS) * CELL, y = Math.floor((i + 1) / COLS) * CELL, col = CLOTH[i % CLOTH.length];
    g.fillStyle = col; g.fillRect(x, y, CELL, CELL);
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x, y + 4, CELL, 4); g.fillRect(x, y + CELL - 8, CELL, 4);
    g.fillStyle = '#fff1cf'; g.beginPath(); g.arc(x + CELL / 2, y + CELL / 2, 25, 0, 7); g.fill();
    try {
      drawAvatar(face, dressed(f.look, GRIN), 6); // the head: the top of it
      const w = face.width, h = face.height * 0.54;
      g.drawImage(face, 0, 0, w, h, x + CELL / 2 - 24, y + CELL / 2 - 25, 48, 48 * h / w);
    } catch (e) { console.error(e); }
    if (f.nemesis) { g.fillStyle = '#ffd23f'; g.fillRect(x + 44, y + 2, 18, 12); for (const k of [44, 51, 58]) g.fillRect(x + k, y - 2, 4, 8); }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace; // (the game's colours are laid in as they are: kit.js canvasTex)
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

/* ── The mesh ───────────────────────────────────────────── */
const _u = new THREE.Vector3(), _r = new THREE.Vector3(), _p = new THREE.Vector3();
/** All of them: `list` = [{ place, cell }], and a board ("+N") when `board`. */
function build(list, rows, map, board = null) {
  const pos = [], uv = [], idx = [], cloths = [];
  const quad = (pts, u0, v0, u1, v1) => { const k = pos.length / 3; for (const p of pts) pos.push(p.x, p.y, p.z); uv.push(u0, v0, u1, v0, u1, v1, u0, v1); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const cellOf = i => { const x = i % COLS, y = Math.floor(i / COLS), e = 1 / CELL; return [(x + e) / COLS, 1 - (y + 1 - e) / rows, (x + 1 - e) / COLS, 1 - (y + e) / rows]; };
  const [wu, wv] = cellOf(0), wood = [wu, 1 - 4 / (CELL * rows), wu + 4 / (CELL * COLS), 1 - 1 / (CELL * rows)];
  for (const { place: p, cell } of list) {
    _u.copy(UP).addScaledVector(RIGHT, p.tilt).addScaledVector(FACE, p.lean).normalize();
    _r.copy(RIGHT).addScaledVector(_u, -RIGHT.dot(_u)).normalize();
    const base = new THREE.Vector3(p.x, p.y - 0.12, p.z), tip = base.clone().addScaledVector(_u, POLE * p.s + 0.12), h = 0.045 * (0.5 + p.s * 0.5);
    const at = (o, a, b) => o.clone().addScaledVector(RIGHT, a).addScaledVector(FACE, b);
    for (const [a1, b1, a2, b2] of [[-h, h, h, h], [h, h, h, -h], [-h, -h, -h, h]]) quad([at(base, a1, b1), at(base, a2, b2), at(tip, a2, b2), at(tip, a1, b1)], ...wood); // (its back is never seen)
    const [u0, v0, u1, v1] = cellOf(cell), first = pos.length / 3, origin = tip.clone().addScaledVector(_u, -0.05 * p.s);
    for (let i = 0; i <= SEG; i++) for (const d of [1, 0]) { pos.push(0, 0, 0); uv.push(u0 + (u1 - u0) * i / SEG, d ? v0 : v1); }
    for (let i = 0; i < SEG; i++) { const k = first + i * 2; idx.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    cloths.push({ first, origin, right: _r.clone(), up: _u.clone(), s: p.s, ph: p.ph });
  }
  if (board) { const o = new THREE.Vector3(board.x, board.y, board.z), at = (a, b) => o.clone().addScaledVector(RIGHT, a).addScaledVector(UP, b); quad([at(-0.65, 0), at(0.65, 0), at(0.65, 0.65), at(-0.65, 0.65)], ...cellOf(0)); }
  const geo = new THREE.BufferGeometry(), n = pos.length / 3, nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { nor[i * 3] = 0.5; nor[i * 3 + 1] = 0.62; nor[i * 3 + 2] = 0.6; } // (lit as one that looks at the sun: a cloth has no dark side)
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(idx);
  const mat = kit.toonMat({ map, side: THREE.FrontSide, flatShading: false }), mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = false;
  wave(mesh, cloths, 0);
  geo.computeBoundingSphere();
  geo.boundingSphere.radius += 0.4;
  return { mesh, cloths };
}
function wave(mesh, cloths, t) {
  const a = mesh.geometry.attributes.position;
  for (const c of cloths) {
    for (let i = 0; i <= SEG; i++) {
      const k = i / SEG, w = Math.sin(t * 5.4 - k * 4.2 + c.ph) * 0.17 * k * c.s, dip = (Math.cos(t * 5.4 - k * 4.2 + c.ph) * 0.06 - 0.05 * k) * k * c.s;
      for (const d of [1, 0]) {
        _p.copy(c.origin).addScaledVector(c.right, WIDE * c.s * k).addScaledVector(c.up, dip - d * HIGH * c.s).addScaledVector(FACE, w + 0.02);
        a.setXYZ(c.first + i * 2 + (d ? 0 : 1), _p.x, _p.y, _p.z);
      }
    }
  }
  a.needsUpdate = true;
}

/* ── On the roof of the home at hand ────────────────────── */
function gone() {
  if (!live) return;
  live.off();
  for (const m of [live.mesh, ...live.pulled]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }
  live.map.dispose();
  live = null;
}
/** The flags that are not there any more, by the friend: the latest of each first. */
function left(old, next) {
  const now = new Map(next.by.map(f => [f.name, f.n])), out = [];
  if (!old) return out;
  const less = new Map(old.data.by.map(f => [f.name, f.n - (now.get(f.name) || 0)]));
  for (let i = old.list.length - 1; i >= 0 && out.length < PULLS; i--) { const name = old.data.by[old.data.flags[i][0]].name; if (less.get(name) > 0) { less.set(name, less.get(name) - 1); out.push(old.list[i]); } }
  return out;
}
function raise(home, data) {
  const was = live && live.home === home ? live : null, pulls = left(was, data), oldMap = was && was.map, more = was && data.n > was.data.n;
  let keep = null;
  if (was && pulls.length) { keep = pulls.map(x => build([x], was.rows, oldMap)); was.map = { dispose() {} }; }
  gone();
  if (!data.n && !keep) return;
  const b = home.data.buildings.cabin, roof = home.cabin.roof, spots = places(data.flags.length, b), rows = Math.ceil((data.by.length + 1) / COLS);
  const map = picture(data), list = data.flags.map(([i], k) => ({ place: spots[k], cell: i + 1 }));
  const { mesh, cloths } = build(list, rows, map, data.n > list.length ? { x: b.x + ROOF.half + 0.2, y: ROOF.eave + 0.3, z: b.z + b.d / 2 } : null);
  roof.add(mesh);
  const here = live = { home, data, mesh, cloths, map, list, rows, pulled: [], off: null };
  let odd = 0, t = 0;
  here.off = onFrame('roofFlags', (dt) => {
    if (live !== here || homesteadState() !== home) { if (live === here) gone(); return; }
    t += Math.min(0.1, dt);
    const low = Settings.get('quality') === 'low';
    if (!roof.visible || app.paused || (low && ++odd % 2)) return; // (every other frame on a weak phone)
    wave(mesh, cloths, t);
  });
  if (more) { const p = spots[spots.length - 1], o = home.origin; if (p) fxPuffs(o.x + p.x, o.z + p.z, { count: 8, base: home.data.slab.height + p.y, y: 0.2, spread: 0.6 }); Sound.play('pop'); }
  if (keep) pull(here, keep, roof, oldMap);
}
/** Out they come: a tug, another, a hard one, and up into the air. */
function pull(here, list, roof, map) {
  let alive = list.length;
  list.forEach(({ mesh, cloths }, i) => {
    const at = cloths[0].origin.clone().addScaledVector(cloths[0].up, -POLE * cloths[0].s);
    mesh.geometry.translate(-at.x, -at.y, -at.z);
    for (const c of cloths) c.origin.sub(at);
    mesh.position.copy(at); mesh.frustumCulled = false;
    roof.add(mesh); here.pulled.push(mesh);
    let t = -i * 0.16, up = false;
    const off = onFrame('roofPull', dt => {
      t += Math.min(0.05, dt);
      if (live !== here || t > PULL) {
        off();
        mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose();
        here.pulled = here.pulled.filter(m => m !== mesh);
        if (--alive === 0) map.dispose();
        return;
      }
      if (t < 0) return;
      wave(mesh, cloths, t * 2);
      if (t < 1.05) { // tugs: it bends, it stretches
        const k = t / 1.05, tug = Math.abs(Math.sin(k * Math.PI * 3));
        mesh.rotation.set(0, 0, Math.sin(t * 34) * 0.14 * k); mesh.scale.set(1 - tug * 0.12 * k, 1 + tug * 0.5 * k, 1 - tug * 0.12 * k);
        return;
      }
      const f = t - 1.05;
      if (!up) {
        up = true;
        const o = here.home.origin, y = here.home.data.slab.height + at.y;
        mesh.scale.setScalar(1);
        fxPuffs(o.x + at.x, o.z + at.z, { count: 9, base: y, y: 0.1, spread: 0.6 });
        if (i === 0) { Sound.at('boing', o.x + at.x, o.z + at.z); setTimeout(() => Sound.at('cheer', o.x + at.x, o.z + at.z), 350); fxSparks(o.x + at.x, y + 1, o.z + at.z, { count: 22, color: 0xffd23f, speed: 3, up: 4 }); if (here.data.mine && app.player) fxSparks(app.player.g.position.x, app.player.g.position.y + 2, app.player.g.position.z, { count: 12, color: 0xe86e8f, speed: 2.4, up: 3 }); }
      }
      mesh.position.copy(at).addScaledVector(RIGHT, f * 2.4).addScaledVector(UP, f * 8.5 - f * f * 7.5).addScaledVector(FACE, f * 5);
      mesh.rotation.set(f * 5, f * 3, -f * 9);
      mesh.scale.setScalar(Math.max(0.01, Math.min(1 + f * 0.6, (PULL - t) / 0.3)));
    });
  });
}

/* ── From the server ────────────────────────────────────── */
/** What the roof has now (MSG.HOME_FRIENDS 'flags'); null: another home. */
export function setFlags(data) {
  if (!data) { wait = null; gone(); return; }
  const first = !wait;
  wait = { data, since: performance.now() };
  if (first) tick();
}
function tick() {
  const off = onFrame('roofWait', () => {
    const w = wait, h = homesteadState();
    if (!w) { off(); return; }
    const duel = document.body.classList.contains('duel-on');
    if (duel) w.since = performance.now();
    if (duel || !h || !app.player || h.world !== getWorld()) return;
    if (live && live.home === h && left(live, w.data).length && performance.now() - w.since < PATIENCE * 1000) { // one to be pulled: seen
      const b = h.data.buildings.cabin, p = app.player.g.position;
      if (Math.hypot(p.x - h.origin.x - b.x, p.z - h.origin.z - b.z) > NEAR) return;
    }
    wait = null; off();
    raise(h, w.data);
  });
}
/** The flags there (as the server told them), or null. */
export const roofFlags = () => (wait ? wait.data : live && live.home === homesteadState() ? live.data : null);

/* ── A tap on one, or on the roof ───────────────────────── */
const ray = new THREE.Raycaster();
/** `fn()` on a tap on the roof while it has flags. */
export function onRoofTap(fn) {
  onGroundTap((x, z) => {
    if (!live || !live.data.n || live.home !== homesteadState() || !live.home.cabin.roof.visible) return false;
    const eye = getEngine().camera.position, w = getWorld(), to = new THREE.Vector3(x, w.lifts.length ? w.liftAt(x, z) : 0, z), dir = to.sub(eye), far = dir.length();
    ray.set(eye, dir.normalize()); ray.far = far; ray.camera = getEngine().camera;
    if (!ray.intersectObject(live.home.cabin.roof, true).length && !nearFlag(eye, dir)) return false;
    fn();
    return true;
  });
}
/** A finger is thick, a flag is thin. */
function nearFlag(eye, dir) {
  const o = live.home.origin, y = live.home.data.slab.height;
  return live.list.some(({ place: p }) => ray.ray.distanceSqToPoint(_p.set(o.x + p.x + 0.35 * p.s, y + p.y + POLE * 0.7 * p.s, o.z + p.z - 0.35 * p.s)) < 0.64 * p.s);
}
