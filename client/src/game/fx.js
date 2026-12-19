/**
 * Small world effects any game can use (art-style §5): fading ground rings, low-poly dust/smoke
 * puffs, box sparks with gravity, a low-poly burst where a blow lands, and stars circling over a
 * head (the pixelfx "stunned" film drawn in blocks, game/pixel-fx.js). Everything goes on
 * world.dynamicRoot and lasts at most ~1.5 s (stars: as long as asked); rings, puffs and sparks are
 * stateless GPU particles (game/gpu-particles.js: one draw call per kind, nothing made or freed per
 * effect); particle counts drop at low quality and with "reduce motion". Call updateFx(dt) every frame.
 */
import * as THREE from 'three';
import { getWorld, getEngine } from './state.js';
import { Settings } from './settings.js';
import { pixelFxOn, pixelFxBusy, updatePixelFx, clearPixelFx, warmPixelFx } from './pixel-fx.js';
import { spawnParticle, gpBusy, updateGpuParticles, clearGpuParticles, gpuParticleWarmers } from './gpu-particles.js';
import { addImpact, impactBusy, updateImpacts, clearImpacts, impactWarmer } from './impact-pool.js';

const TAU = Math.PI * 2;
const calm = () => !!Settings.get('reduceMotion');
/** Share of particles to draw: fewer on weak devices and with reduce motion. */
const share = () => (calm() ? 0.35 : Settings.get('quality') === 'low' ? 0.6 : 1);

const _col = new THREE.Color();

/*
 * Rings, puffs and sparks are stateless GPU particles (game/gpu-particles.js): each piece is written once when the
 * effect starts and the vertex shader moves it from the pool clock; one draw call per kind for every effect on
 * screen, no mesh or material per effect. The random numbers are drawn in the same order as before (same looks).
 */

/** A ring on the ground at (x, z) growing from `from` to `to` metres and fading over `dur` s. */
// width: the band's share of the radius (0.15 thin; the chaos views' rings 0.25)
export function fxRing(x, z, { color = 0xffffff, from = 0.3, to = 1.6, dur = 0.6, y = 0.15, delay = 0, width = 0.15 } = {}) {
  if (!getWorld()) return;
  _col.set(color);
  spawnParticle('ring', { x, y, z, t0: Math.max(0, delay), dur, r: _col.r, g: _col.g, b: _col.b, a: 0.9, d: [from, to, width] });
}

/* ── Puffs (dust, smoke) ──────────────────────────────────────── */
/**
 * Low-poly puffs bursting from (x, y, z), swelling and fading together.
 * dir {x, z}: they fly mostly that way (dust kicked back); without it, all round.
 */
// base: a height the puffs start from (y is only the random spread over it: puffs under a creature in the air)
// drift: share of the outward speed (0 = smoke that only rises and swells where it is)
export function fxPuffs(x, z, { count = 8, y = 0.3, base = 0, spread = 1, color = 0xd9c3a0, dur = 0.7, dir = null, rise = 0.6, drift = 1 } = {}) {
  if (!getWorld()) return;
  const n = Math.max(2, Math.round(count * share()));
  _col.set(color);
  const { r, g, b } = _col;
  for (let i = 0; i < n; i++) {
    let a = (i / n) * TAU + Math.random() * 0.6;
    if (dir) a = Math.atan2(dir.z, dir.x) + (Math.random() - 0.5) * 1.4;
    const sp = (0.8 + Math.random()) * spread * drift;
    const py = base + y * (0.5 + Math.random());
    const rx = Math.random() * 3, ry = Math.random() * 3;
    const vy = rise * (0.3 + Math.random()), s1 = (0.3 + Math.random() * 0.18) * spread, spin = (Math.random() - 0.5) * 4;
    spawnParticle('puff', {
      x: x + Math.cos(a) * 0.15 * spread, y: py, z: z + Math.sin(a) * 0.15 * spread,
      vx: Math.cos(a) * sp, vy, vz: Math.sin(a) * sp, dur, r, g, b, a: 0.95,
      d: [0.12 * spread, s1, spin, rx], e: [ry],
    });
  }
}

/* ── Sparks (small toon boxes with gravity) ───────────────────── */
/**
 * A few boxes flying out of (x, y, z), falling, spinning, shrinking at the end.
 * `glow` (0..1): a light of their own in their colour, so they still read at night (fireworks).
 */
export function fxSparks(x, y, z, { count = 8, color = 0xffd23f, speed = 3, up = 2.5, dur = 0.6, size = 1, glow = 0, min = 3 } = {}) {
  if (!getWorld()) return;
  const n = Math.max(min, Math.round(count * share()));
  _col.set(color);
  const { r, g, b } = _col;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + Math.random() * 0.5, sp = speed * (0.6 + Math.random() * 0.6);
    const rx = Math.random() * 3, ry = Math.random() * 3;
    const vy = up * (0.5 + Math.random()), spin = (Math.random() - 0.5) * 12;
    spawnParticle(glow ? 'sparkGlow' : 'spark', {
      x, y, z, vx: Math.cos(a) * sp, vy, vz: Math.sin(a) * sp, dur, r, g, b, a: 1,
      d: [size, spin, rx, ry], e: [glow, 0.05],
    });
  }
}

/**
 * Toon boxes of several colours flung up from (x, y, z), falling and shrinking (fxSparks, the colours taking turns);
 * size: a box's edge in metres; life: seconds (the chaos views' bursts: a peel picked up, a stink washed off).
 */
export function fxBurst(x, y, z, { colors = [0xffffff], count = 8, speed = 2, up = 2.5, size = 0.12, life = 0.7 } = {}) {
  // the count is the whole burst's (split among the colours, halved on a weak device like fxSparks): no floor of 3 a colour
  const per = Math.max(1, Math.round(count / colors.length));
  for (const color of colors) fxSparks(x, y, z, { count: per, color, speed, up, dur: life, size: size / 0.12, min: 1 });
}

/* ── Impact (a blow lands) ────────────────────────────────────── */
// A low-poly burst facing the camera, a new uneven one for every blow: one solid splash with blunt
// corners, no two alike, in three layers (orange, amber, white), longer the way the blow goes. It
// pops, holds, then shrinks while blunt lumps fly out of it. Each facet has one flat colour out of
// three tones, lit from the upper left as the camera sees it (the same by day and night, no
// texture). 1 unit = about the longest corner's reach.
const RAMP = { white: [0xfffdf4, 0xf3dfb0, 0xcda468], amber: [0xffe27a, 0xffc02e, 0xd98a1a], orange: [0xff9440, 0xe8622a, 0xa83a1c] };
const FACET_LIGHT = new THREE.Vector3(-0.55, 0.65, 0.52).normalize();
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const between = (lo, hi) => lo + Math.random() * (hi - lo);

/** `geo` as separate facets, each coloured by its tone once turned by `angle` (the way it is shown). */
function facets(geo, ramp, angle = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, cols = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), k = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const n = b.sub(a).cross(c.sub(a)).normalize().applyAxisAngle(Z_AXIS, angle), d = n.dot(FACET_LIGHT);
    k.setHex(ramp[d > 0.62 ? 0 : d > 0.2 ? 1 : 2]);
    for (let v = 0; v < 3; v++) cols.push(k.r, k.g, k.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return g;
}
/** The outline of a splash: `n` blunt corners [angle from the blow's way, reach, half width, valley reach after it]. */
function splashPlan(n) {
  const gaps = Array.from({ length: n }, () => between(0.55, 1.45)), all = gaps.reduce((a, b) => a + b, 0), out = [];
  for (let i = 0, turn = between(-0.3, 0.3); i < n; turn += (gaps[i++] / all) * TAU) {
    const front = (Math.cos(turn) + 1) / 2, reach = (i === 0 ? 1 : between(0.52, 0.88)) * (0.82 + 0.2 * front);
    out.push([turn, reach, between(0.07, 0.15), between(0.38, 0.5)]);
  }
  return out;
}
/** A splash after `plan`, its first corner the way `to`, `k` of the full reach, its middle `h` nearer the camera. */
function splash(plan, to, k, h) {
  const pos = [], at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r, 0], mid = [between(-0.08, 0.08) * k, between(-0.08, 0.08) * k, h];
  const jig = plan.map(([turn, reach, half]) => [to + turn, k * reach * between(0.92, 1.06), half * k, between(0.92, 1.08)]);
  const valley = i => {
    const a = jig[i][0], next = i + 1 < jig.length ? jig[i + 1][0] : jig[0][0] + TAU;
    return at((a + next) / 2, k * plan[i][3]);
  };
  jig.forEach(([a, r, half, skew], i) => {
    const w = half / r, vr = valley((i + jig.length - 1) % jig.length), vl = valley(i), tr = at(a - w, r * skew), tl = at(a + w, r);
    pos.push(...mid, ...vr, ...tr, ...mid, ...tr, ...tl, ...mid, ...tl, ...vl);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
/** A solid with its corners pushed in and out (the same corner the same way in every facet). */
function lumpy(geo, by) {
  const p = geo.attributes.position, moved = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1000)).join();
    if (!moved.has(key)) moved.set(key, between(1 - by, 1 + by));
    const k = moved.get(key);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  return geo;
}
let chipGeo = null; // shared by every blow
/**
 * The shards of a blow: lumps of unit size kept per ramp, way on screen (8 steps: the facets' tones depend on it) and
 * one of SHARD_KINDS shapes, built once and sized per blow (impact-pool `s`): a blow builds no lump of its own (they
 * were most of its cost: a crowded fight starts several blows a second).
 */
const SHARD_KINDS = 4, shardGeos = new Map();
function shardGeo(ramp, angle) {
  const step = ((Math.round(angle / (TAU / 8)) % 8) + 8) % 8, kind = (Math.random() * SHARD_KINDS) | 0;
  const key = ramp.join() + '|' + step + '|' + kind;
  let g = shardGeos.get(key);
  if (!g) { g = facets(lumpy(new THREE.IcosahedronGeometry(1, 0), 0.2).scale(1.5, 0.9, 0.9), ramp, step * TAU / 8); shardGeos.set(key, g); }
  return g;
}
const chipGeos = new Map(); // a recoloured blow's chips (fxImpact `ramps`), one geometry per ramp, kept
const vCam = new THREE.Vector3(), qCam = new THREE.Quaternion();

/** The way `dir` {x, z} on the ground points on the screen, as an angle (a random one without it). */
function screenAngle(dir) {
  const eng = getEngine();
  if (!dir || !eng) return Math.random() * TAU;
  vCam.set(dir.x, 0, dir.z).applyQuaternion(qCam.copy(eng.camera.quaternion).invert());
  return Math.atan2(vCam.y, vCam.x);
}

/**
 * A blow lands at (x, y, z). dir {x, z}: the way it pushes (the longest corner and the chips go that
 * way). size: the reach in metres; big: a little slower, more corners and chips. follow (an
 * Object3D): it rides along with it (a mount knocked away takes it). Its pieces are built here once and played by
 * the GPU in the shared impact pool (game/impact-pool.js: one draw call for every blow, nothing per frame).
 */
// ramps { outer, mid, core } (three tones each, light to dark): the splash in other colours (skill-fx/vfx-play.js: an
// element's hit); default the orange, amber and white of an ordinary blow
export function fxImpact(x, y, z, { dir = null, size = 0.8, big = false, follow = null, ramps = null } = {}) {
  const w = getWorld();
  if (!w) return;
  chipGeo = chipGeo || facets(new THREE.IcosahedronGeometry(0.1, 0), RAMP.orange);
  const R = ramps ? { orange: ramps.outer, amber: ramps.mid, white: ramps.core } : RAMP;
  let chips = chipGeo;
  if (ramps) {
    const key = ramps.outer.join();
    chips = chipGeos.get(key);
    if (!chips) { chips = facets(new THREE.IcosahedronGeometry(0.1, 0), ramps.outer); chipGeos.set(key, chips); }
  }
  const to = screenAngle(dir), still = calm(), parts = [];
  const plan = splashPlan(big ? 8 : 6 + (Math.random() < 0.5 ? 1 : 0));
  for (const [ramp, k, h, z0] of [[R.orange, 1, 0.2, 0], [R.amber, 0.74, 0.24, 0.12], [R.white, 0.48, 0.2, 0.26]]) {
    parts.push({ geo: facets(splash(plan, to, k, h), ramp), p: [0, Math.cos(to) * (1 - k) * 0.12, Math.sin(to) * (1 - k) * 0.12, z0], q: [] });
  }
  // Weak devices (low quality, reduce motion): every other corner throws a shard
  const few = share() < 1;
  plan.filter((_, i) => !few || i % 2 === 0).forEach(([turn, reach]) => {
    const angle = to + turn + between(-0.2, 0.2), front = (Math.cos(turn) + 1) / 2, d = reach * between(0.1, 0.2);
    const tint = Math.random(), ramp = tint < 0.4 ? R.white : tint < 0.75 ? R.amber : R.orange;
    const far = between(0.3, 0.55) + 0.45 * front, late = between(0, 0.25), spin = between(-1.2, 1.2);
    parts.push({ geo: shardGeo(ramp, angle), s: d, p: [1, angle, reach * 0.5, far], q: [late, spin] });
  });
  const nc = still ? 0 : Math.max(2, Math.round((big ? 8 : 5) * share()));
  for (let i = 0; i < nc; i++) {
    const a = to + between(-1.2, 1.2), far = between(0.6, 1.5), spin = between(6, 14), s = between(0.6, 1.35);
    parts.push({ geo: chips, p: [2, a, far, spin], q: [s] });
  }
  addImpact({ at: new THREE.Vector3(x, y, z), size, rate: big ? 1 / 1.15 : 1, still, parts, follow });
}

/* ── Stars over a head (dizzy) ────────────────────────────────── */
/**
 * Stars and two little birds circling over `model` for `sec` seconds, round `height` m above its feet
 * (pixelfx "stunned", game/pixel-fx.js); asked again, they last longer. Smaller creatures get smaller
 * stars (never bigger than over a person: a rider's height counts its mount).
 */
export function fxStars(model, sec, height = 1.9) {
  if (!model || !model.g) return;
  pixelFxOn(model, 'stunned', sec, height, { scale: Math.min(1, Math.max(0.55, height / 1.9)) });
}

/* ── Shader warm-up ───────────────────────────────────────────── */
let keepRing = null; // kept for good: it holds the plain see-through shader the arena's blow warnings share (warmFx)
/**
 * Build the shaders of every effect above before they are first needed: each new kind of material
 * is compiled on the frame it first shows, a stall of tens of milliseconds on an old tablet (the
 * first blows of a match). Called at world load (app.js enterGame, through warmWorldFx) and by a game
 * while nothing happens yet (the arena: on the ring before the start); it compiles everything in the
 * scene, already-built shaders are skipped. The particle pools' materials live for good (gpu-particles.js).
 */
export function warmFx() {
  const w = getWorld(), eng = getEngine();
  if (!w || !eng) return;
  chipGeo = chipGeo || facets(new THREE.IcosahedronGeometry(0.1, 0), RAMP.orange);
  const g = new THREE.Group(), temp = [];
  const add = (mesh, own) => { g.add(mesh); if (own) temp.push(own); };
  keepRing = keepRing || new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  add(new THREE.Mesh(chipGeo, keepRing));
  for (const m of [...gpuParticleWarmers(), ...impactWarmers()]) add(m);
  g.position.set(0, -50, 0); // compiled, never drawn: compile() needs them in the scene, not on screen
  w.dynamicRoot.add(g);
  try { eng.renderer.compile(eng.scene, eng.camera); } catch (e) { console.error(e); }
  w.dynamicRoot.remove(g);
  for (const o of temp) o.dispose();
  warmPixelFx(['stunned', 'poof']); // the blocks' shader and the films the arena shows (stun, a fighter out)
}

/** A stand-in drawn with the impact pool's material (fx-warm.js compiles it at world load; nothing to free). */
export function impactWarmers() {
  const m = impactWarmer();
  return m ? [new THREE.Mesh(m.geometry, m.material)] : [];
}

/* ── Per frame ────────────────────────────────────────────────── */
/**
 * Another effect library that keeps pieces between frames (spirit-fx/trail-stage.js, the Linh Thú ride
 * wakes) hands its `{ busy(), update(dt), clear() }` here once: updateFx steps it, fxBusy asks it, clearFx
 * empties it, so it needs no frame hook of its own.
 */
const tickers = new Set();
export function addFxTicker(t) { if (t) tickers.add(t); }
const tickersBusy = () => { for (const t of tickers) if (t.busy()) return true; return false; };

/*
 * An effect of one's own that moves its pieces itself (a chaos view's sneeze cloud, a peel that flies): addFx(update)
 * runs update(dt) every frame from updateFx until it returns false (it frees what it owns then); clearFxSteps()
 * ends every one at once (update(99)), as clearFx does.
 */
const steps = [];
export function clearFxSteps() { for (const f of steps.splice(0)) f(99); }
addFxTicker({
  busy: () => steps.length > 0,
  update(dt) { for (let i = steps.length - 1; i >= 0; i--) if (!steps[i](Math.min(0.1, dt))) steps.splice(i, 1); },
  clear: clearFxSteps,
});

export function fxBusy() { return gpBusy() || impactBusy() || pixelFxBusy() || tickersBusy(); }

export function updateFx(dt) {
  updateGpuParticles(dt); // rings, puffs, sparks, blows: only the clock moves
  updateImpacts();
  updatePixelFx(dt);
  for (const t of tickers) t.update(dt);
}

/** Leaving the room: every effect goes at once. */
export function clearFx() {
  clearGpuParticles();
  clearImpacts();
  clearPixelFx();
  for (const t of tickers) t.clear();
}
