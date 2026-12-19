/**
 * Pixel effects drawn as toon blocks (the vendored pixelfx library, vendor/pixelfx, MIT; pure half in
 * pixel-fx-rules.js). Each effect is baked once into a film of blocks (cached by id and options) and
 * played back into ONE shared InstancedMesh on world.dynamicRoot: one draw call for every pixel effect
 * on screen, its size the quality budget (Settings.qualityProfile().pixelFx blocks). An effect stands
 * upright and turns about y to face the camera (with `lean` it also tips back towards a camera looking
 * down: 0 = upright, the default; 1 = square to the camera's height). No lights: bright pixels of the effect light
 * themselves (their `heat`), and at night every block glows a little (the Xa Xỉ night uniform,
 * set by ambience.js), so they read in the dark like fx.js's unlit stars.
 *
 *   pixelFx(id, x, y, z, opts)          a one-shot (≤ 1.5 s: longer films play faster) with its origin
 *                                       (the stand-in character's feet) at (x, y, z); opts { mpp, cell, fx,
 *                                       follow (an Object3D it rides with), scale, span [t0, t1] (a cut of
 *                                       the clock), speed, loop, lean }
 *   pixelFxOn(model, id, sec, height)   a looping status over a model (fx.js fxStars: the stars of a stun) for
 *                                       `sec`, the stand-in's head at `height` m over its feet; asked again
 *                                       it lasts longer; opts as above
 *   updatePixelFx(dt)                   every frame: fx.js updateFx calls it (fxBusy() counts these too)
 *   clearPixelFx()                      leaving the room (multiplayer.js) or a game (fx.js clearFx): all go
 *   warmPixelFx(ids)                    bake the films and compile the shader before the first one shows
 *   warmPixelFxSoon(ids)                the same off the main thread (film-worker.js; else in slices): no stall
 *   patientPixelFx(on)                  while on, a film that is not baked yet is left out (and baked ahead for its next
 *                                       play) instead of holding the frame up: the card duel
 *   loadPixelFx(ids) / pixelFxReady(id) the rest of the library (vendor/pixelfx/catalog.js, 44 effects) loads
 *                                       lazily by its catalog id ('fire/fireball'); the PIXEL_FX_IDS short names load at idle (multiplayer.js)
 *
 * Reduce motion: a looping status holds one still frame. A new effect = an entry in pixel-fx-rules.js
 * PIXEL_FX (the library module) and a call here; never a mesh of its own.
 */
import * as THREE from 'three';
import { kit } from '../engine/kit.js';
import { getWorld, getEngine } from './state.js';
import { Settings } from './settings.js';
import { LUXE_U } from './flair/luxe-metal.js';
import {
  ACTOR_PX, DEFAULT_MPP, STRIDE, speedFor, effectTime, frameIndex, bakeFilm, bakeFilmSteps, billboardYaw, blockHeat, turnOf, putBlock,
  hasPixelFx, registerPixelFx, leanOf, libIdOf,
} from './pixel-fx-rules.js';
import { CATALOG } from '../vendor/pixelfx/catalog.js';

const calm = () => !!Settings.get('reduceMotion');
const budget = () => (Settings.qualityProfile() || {}).pixelFx || 3500;
/** Share of the budget one film may take: past it the film is baked with bigger cells. */
const FILM_SHARE = 0.5;
/** Night self-light of every block (×its colour), so an effect still reads with no lamp near. */
export const NIGHT_GLOW = 0.45;

const films = new Map(); // key → film (bakeFilm)
const live = [];         // playing effects, oldest first (drawn newest first)
const onModel = new Map(); // `${id}` → Map(model → entry)
let mesh = null, heatAttr = null, colorAttr = null, cap = 0, used = 0, material = null;

const filmKey = (id, cell, limit, fx, span) => `${id}|${cell}|${limit}|${fx ? JSON.stringify(fx) : ''}|${span ? span.join(',') : ''}`;
const baking = new Map(); // key → bakeFilmSteps generator, baked a slice at a time (warmPixelFxSoon)

let patient = false;
export function patientPixelFx(on) { patient = !!on; }
/** The film is there (or may be baked now). */
function filmReady(id, cell, fx, span) {
  if (!patient || films.has(filmKey(id, cell, Math.round(budget() * FILM_SHARE), fx, span))) return true;
  warmPixelFxSoon([{ id, cell, fx, span }]);
  return false;
}

function filmOf(id, cell, fx, span = null) {
  const limit = Math.round(budget() * FILM_SHARE);
  const key = filmKey(id, cell, limit, fx, span);
  let f = films.get(key);
  if (f) return f;
  const it = baking.get(key);
  if (it) { // wanted before its slices were done: finish it now (only what is left)
    baking.delete(key);
    for (let r = it.next(); ; r = it.next()) if (r.done) { f = r.value; break; }
  } else f = bakeFilm(id, { cell, fx, cap: limit, span });
  films.set(key, f);
  return f;
}

/* ── Baking ahead: in a worker, else a slice at a time ─────────── */
/**
 * `?bakeslice=0`: bake ahead all at once on the page as before; `?filmworker=0`: in slices between frames on the
 * page instead of the worker (to compare, or a browser where the worker fails: it falls back by itself).
 */
const SLICED = (() => { try { return !/[?&]bakeslice=0\b/.test(location.search); } catch (_) { return true; } })();
const WORKER_OK = (() => { try { return typeof Worker === 'function' && !/[?&]filmworker=0\b/.test(location.search); } catch (_) { return false; } })();
/** ms of baking per slice: a slice runs between two frames, well under one frame. */
export const BAKE_SLICE_MS = 6;
let bakeTimer = 0, compileAfter = false;
// The browser's idle time between frames where there is one (not old Safari: a short timer there)
const idle = typeof requestIdleCallback === 'function'
  ? fn => requestIdleCallback(fn, { timeout: 300 })
  : fn => setTimeout(fn, 16);
function bakeSlice(deadline) {
  bakeTimer = 0;
  const free = deadline && !deadline.didTimeout ? Math.min(BAKE_SLICE_MS, deadline.timeRemaining()) : BAKE_SLICE_MS;
  const end = performance.now() + Math.max(1, free);
  while (baking.size && performance.now() < end) {
    const [key, it] = baking.entries().next().value;
    const r = it.next();
    if (r.done) { baking.delete(key); films.set(key, r.value); }
  }
  if (baking.size) { bakeTimer = idle(bakeSlice); return; }
  bakedAhead();
}
function sliceLater(key, job) {
  if (films.has(key) || baking.has(key)) return;
  baking.set(key, bakeFilmSteps(job.id, job.opts));
  if (!bakeTimer) bakeTimer = idle(bakeSlice);
}
/** Everything asked is baked: the blocks' shader, once. */
function bakedAhead() {
  if (baking.size || sent.size || !compileAfter) return;
  compileAfter = false;
  compileBlocks();
}

// The worker (film-worker.js) bakes with the same rules off the main thread: a slow phone baked a lobby's films for
// seconds between its frames. A film wanted before the worker sends it is baked on the page at once (filmOf); the
// late copy is dropped.
const sent = new Map(); // key → job sent to the worker, not back yet
let worker = null, workerBroken = !WORKER_OK;
function filmWorker() {
  if (worker || workerBroken) return worker;
  try {
    worker = new Worker(new URL('./film-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { key, film, error } = e.data || {};
      const job = sent.get(key);
      sent.delete(key);
      if (film) { if (!films.has(key)) films.set(key, film); } else if (job) sliceLater(key, job); // it failed there: on the page
      if (error) console.error('film worker', error);
      bakedAhead();
    };
    worker.onerror = (e) => { // no module workers here, or the script failed: the page bakes what was sent
      if (e && e.preventDefault) e.preventDefault();
      workerBroken = true;
      try { worker.terminate(); } catch (_) { /* gone */ }
      worker = null;
      const jobs = [...sent];
      sent.clear();
      for (const [key, job] of jobs) sliceLater(key, job);
    };
  } catch (_) { workerBroken = true; worker = null; }
  return worker;
}

/**
 * Bake these films ahead of their first play without holding a frame up: in the film worker, else a few ms at a
 * time between frames; then compile the blocks' shader. Same entries as warmPixelFx. A film played before it is
 * ready is baked at once (filmOf), as before.
 */
export function warmPixelFxSoon(ids = [], { cell = 1 } = {}) {
  if (!SLICED) { warmPixelFx(ids, { cell }); return; }
  const limit = Math.round(budget() * FILM_SHARE);
  let added = 0;
  for (const o of ids) {
    const w = typeof o === 'string' ? { id: o } : o;
    if (!hasPixelFx(w.id)) continue;
    const c = w.cell || cell, fx = w.fx || null, span = w.span || null, key = filmKey(w.id, c, limit, fx, span);
    if (films.has(key) || baking.has(key) || sent.has(key)) continue;
    const job = { id: w.id, opts: { cell: c, fx, cap: limit, span } };
    const wk = filmWorker();
    if (wk) { sent.set(key, job); wk.postMessage({ key, ...job }); } else sliceLater(key, job);
    added++;
  }
  if (added) compileAfter = true; // none new: all baked or on the way (a lobby sends its state again and again)
}

/* ── The rest of the library, on demand ─────────────────────────── */
const loading = new Map(); // id → Promise
/**
 * Load library effects by id ('fire/fireball': vendor/pixelfx/catalog.js) so they can play. One already loaded
 * resolves at once. A module comes as its own chunk; a feature preloads its effects when it starts.
 */
export function loadPixelFx(ids = []) {
  return Promise.all(ids.map(id => {
    if (hasPixelFx(id)) return true;
    if (loading.has(id)) return loading.get(id);
    const load = CATALOG[libIdOf(id)];
    if (!load) return Promise.reject(new Error(`pixel fx ${id}`));
    const p = load().then(mod => { registerPixelFx(id, mod); return true; }, e => { loading.delete(id); throw e; });
    loading.set(id, p);
    return p;
  }));
}
/** The effect can play now (loaded). */
export function pixelFxReady(id) { return hasPixelFx(id); }

function blockMaterial() {
  if (material) return material;
  material = kit.toonMat({ color: 0xffffff });
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uLuxNight = LUXE_U.uLuxNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float heat;\nvarying float vHeat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvHeat = heat;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vHeat;\nuniform float uLuxNight;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * max( vHeat, uLuxNight * ${NIGHT_GLOW.toFixed(2)} );`);
  };
  material.customProgramCacheKey = () => 'pixel-fx-block';
  return material;
}

/** The one instanced mesh, rebuilt when the quality budget changes, put on the current world. */
function ensureMesh() {
  const w = getWorld();
  if (!w) return null;
  const want = budget();
  if (mesh && cap !== want) dropMesh();
  if (!mesh) {
    cap = want;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    heatAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    heatAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('heat', heatAttr);
    mesh = new THREE.InstancedMesh(geo, blockMaterial(), cap);
    mesh.name = 'pixel-fx';
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    colorAttr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    colorAttr.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = colorAttr;
    mesh.count = 0;
  }
  if (mesh.parent !== w.dynamicRoot) { if (mesh.parent) mesh.parent.remove(mesh); w.dynamicRoot.add(mesh); }
  return mesh;
}
function dropMesh() {
  if (!mesh) return;
  if (mesh.parent) mesh.parent.remove(mesh);
  mesh.geometry.dispose();
  mesh.dispose();
  mesh = heatAttr = colorAttr = null;
  cap = 0;
}

/**
 * A one-shot (or a loop until stopped) with its origin at (x, y, z). Returns the entry ({ stop() }), or null when
 * the effect is not loaded yet (it starts loading: call loadPixelFx ahead of time).
 * span [t0, t1]: play only that part of the effect's clock; speed: playback rate (default: a one-shot fits 1.5 s).
 */
export function pixelFx(id, x, y, z, { mpp = DEFAULT_MPP, cell = 1, fx = null, follow = null, scale = 1, loop = null, span = null, speed = null, lean = 0 } = {}) {
  if (!getWorld()) return null;
  if (!hasPixelFx(id)) { loadPixelFx([id]).catch(e => console.error(e)); return null; }
  if (!filmReady(id, cell, fx, span)) return null;
  const film = filmOf(id, cell, fx, span);
  const looping = loop === null ? film.loop : !!loop;
  const e = {
    id, film, t: 0, speed: speed || speedFor(film.duration, looping), loop: looping, mpp: mpp * scale, lean,
    at: new THREE.Vector3(x, y, z), follow, off: null, until: Infinity, model: null, stopped: false,
    stop() { this.stopped = true; },
  };
  if (follow) e.off = e.at.clone().sub(follow.position);
  live.push(e);
  return e;
}

/** A looping status over `model` for `sec` seconds, the stand-in character's head at `height` m. */
export function pixelFxOn(model, id, sec, height = 1.9, { mpp = DEFAULT_MPP, cell = 1, fx = null, scale = 1, lean = 0 } = {}) {
  if (!getWorld() || !model || !model.g) return null;
  let byModel = onModel.get(id);
  if (!byModel) onModel.set(id, byModel = new Map());
  let e = byModel.get(model);
  if (!e || e.stopped) {
    e = pixelFx(id, 0, 0, 0, { mpp, cell, fx, scale, loop: true, lean });
    if (!e) return null;
    e.model = model;
    byModel.set(model, e);
  }
  e.until = Math.max(e.until === Infinity ? 0 : e.until, performance.now() + sec * 1000);
  e.height = height;
  return e;
}

export function pixelFxBusy() { return live.length > 0 || used > 0; }

export function updatePixelFx(dt) {
  const m = ensureMesh();
  if (!m) return;
  const eng = getEngine(), now = performance.now(), still = calm();
  const mats = m.instanceMatrix.array, cols = colorAttr.array, heats = heatAttr.array;
  let n = 0;
  // newest first: past the budget, the oldest (a long status) loses blocks, never a fresh one-shot
  for (let i = live.length - 1; i >= 0; i--) {
    const e = live[i];
    e.t += dt * e.speed;
    const f = e.film, model = e.model;
    const gone = e.stopped || (model && (now >= e.until || !model.g || !model.g.parent)) || (!e.loop && e.t >= f.duration);
    if (gone) {
      if (model) { const by = onModel.get(e.id); if (by && by.get(model) === e) by.delete(model); }
      live.splice(i, 1);
      continue;
    }
    if (model) {
      const p = model.g.position;
      e.at.set(p.x, p.y + e.height - ACTOR_PX * e.mpp, p.z);
    } else if (e.follow && e.off) e.at.copy(e.follow.position).add(e.off);
    const time = still && e.loop ? f.duration * 0.25 : effectTime(e.t, f.duration, e.loop);
    const blocks = f.frames[frameIndex(time, f.step, f.frames.length)];
    const count = blocks.length / STRIDE;
    if (!count) continue;
    const cx = eng ? eng.camera.position.x - e.at.x : 0, cz = eng ? eng.camera.position.z - e.at.z : 1;
    const yaw = billboardYaw(cx, cz);
    const pitch = e.lean && eng ? leanOf(cx, eng.camera.position.y - e.at.y, cz, e.lean) : 0;
    const size = e.mpp * f.cell, turn = turnOf(yaw, pitch);
    for (let b = 0; b < count && n < cap; b++, n++) {
      const o = b * STRIDE, lm = blocks[o + 5], heat = blockHeat(lm);
      // bright light pushes its block towards the camera and up a little: the effect gets depth
      const push = heat * size * 0.8;
      putBlock(mats, n, e.at.x, e.at.y, e.at.z, turn, blocks[o] * e.mpp, blocks[o + 1] * e.mpp + push * 0.5, push, size);
      cols[n * 3] = blocks[o + 2] / 255; cols[n * 3 + 1] = blocks[o + 3] / 255; cols[n * 3 + 2] = blocks[o + 4] / 255;
      heats[n] = heat;
    }
  }
  m.count = n;
  if (n > 0) {
    for (const [a, k] of [[m.instanceMatrix, 16], [colorAttr, 3], [heatAttr, 1]]) {
      a.clearUpdateRanges(); a.addUpdateRange(0, n * k); a.needsUpdate = true;
    }
  }
  used = n;
}

/** Bake these effects' films and compile the block shader now (a game's quiet moment), not on the first blow. */
export function warmPixelFx(ids = [], { cell = 1 } = {}) {
  // an id, or { id, fx, span, cell } for a film played with options (a recoloured, turned or cut effect)
  for (const o of ids) {
    const w = typeof o === 'string' ? { id: o } : o;
    if (hasPixelFx(w.id)) filmOf(w.id, w.cell || cell, w.fx || null, w.span || null);
  }
  compileBlocks();
}
function compileBlocks() {
  const m = ensureMesh(), eng = getEngine();
  if (!m || !eng) return;
  try { eng.renderer.compile(m, eng.camera, eng.scene); } catch (e) { console.error(e); } // (the blocks alone, under the scene's lights: not every material of the world)
}

/** Leaving the room: every effect goes at once (the films stay cached). */
export function clearPixelFx() {
  live.length = 0;
  onModel.clear();
  used = 0;
  if (mesh) mesh.count = 0;
  dropMesh();
}

/** A stand-in drawn with the blocks' material (fx-warm.js compiles it at world load). */
export function pixelFxWarmer() {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.setAttribute('heat', new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); // as the real mesh
  const m = new THREE.InstancedMesh(geo, blockMaterial(), 1);
  m.setColorAt(0, new THREE.Color(0xffffff));
  return m;
}
