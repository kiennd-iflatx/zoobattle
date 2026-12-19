/**
 * Far players of a crowd as impostors (crowd-lod.js tier `far`): instead of not being drawn at all, a player past
 * the plain (`lite`) ones is a flat upright picture of their own look that turns to face the camera.
 *  - Each distinct look (world.js lookKey + worn outfit + held item + size) is baked once from the player's own model:
 *    DIRS views round it × FRAMES walk frames, toon lit as at noon from the game camera's tilt, into a small target
 *    with depth, then copied into one atlas (crowd-impostor-rules.js IMPOSTOR by quality, nearest filtering, no
 *    mipmaps: the orthographic camera never shrinks a far player). Looks live in an LRU table; at most `bakes` looks
 *    are baked a frame (the nearest first), and a player whose look is not baked yet stays as it was.
 *  - Every far player is one instance of ONE InstancedMesh (one draw call): the vertex shader stands the quad up
 *    facing the camera (turned about Y only) and slides it towards the camera so its feet do not sink into the ground
 *    it stands on (game/ground-under.js); the view cell comes from the camera against the player's heading, the
 *    frame from its walking speed. Night dims and tints it like the lights (sun + sky) dim the real models.
 *  - Coming and going (hidden ↔ far) fades in a dither over FADE_S; lite ↔ far swaps in place (same size and pose).
 * A rider is drawn as the person alone, standing (the mount is hidden). No Linh Thú, pet, name tag or Phong cách.
 * Removable: this file + crowd-impostor-rules.js and the hooks in crowd-lod.js, multiplayer.js and app.js.
 */
import * as THREE from 'three';
import { getEngine, getWorld } from './state.js';
import { lookKey } from './world.js';
import { groundUnder } from './ground-under.js';
import { Settings } from './settings.js';
import { Ambience } from './ambience.js';
import { IMPOSTOR, DIRS, FRAMES, atlasSize, cellAt, viewIndex, walkFrame, LookCache } from './crowd-impostor-rules.js';

const MAX = 400;          // instances (the far cap of the highest quality, crowd-lod.js CROWD)
const FADE_S = 0.35;      // fade in / out of a far player who comes or goes
const ELEV = Math.PI / 2 - 0.97; // the game camera's tilt above the ground (engine.js POLAR.ortho)
const FRAME_H = 2.7, ASPECT = 0.5; // metres of the bake view a cell covers (screen plane), width = height × ASPECT
const TARGET_Y = 1.0, BELOW = 1.15; // the bake camera looks at 1 m over the feet; the cell reaches BELOW m under that
const LIFT = 1.2;         // metres the quad slides towards the camera (along the view: same place on screen)
const STRIDE = 0.5, SWING = 0.4; // mid-stride leg and arm angles (ai.js pose: amp 0.55, arms × 0.8)
const DAY = { hemi: 0.62, sun: 0.95 }; // the bake's light = ambience LOOK.day (engine.js defaults)
const LAMP = { r: 0.82, g: 0.75, b: 0.64 }; // at night every player walks in its own lantern light (player-light.js): warm, a little dimmer

let q = null, cfg = null, cache = null, atlas = null, lookRT = null, mesh = null, cellAttr = null;
let bakeScene = null, bakeCam = null, bakeSun = null, bakeHemi = null;
const shown = new Map();   // model → { fade, dir: +1 | -1, ph }
const queue = new Map();   // key → { m: model to bake it from, ready: false | compiling (promise) | true } (nearest first)
let busy = new Set();      // keys drawn last frame (never evicted)
const wanted = new Map();  // key → when a far player last asked for it (crowd-lod.js, 4× a second): not evicted either
const WANT_MS = 800;
const keep = { has: k => busy.has(k) || performance.now() - (wanted.get(k) || -1e9) < WANT_MS };
const stats = { baked: 0, bakeMs: 0, bakeMax: 0, drawn: 0, dropped: 0, frames: 0, frameMs: 0 };
const _t = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color(), _clear = new THREE.Color();
/** What lights a person (sky and ground of the hemisphere, part of the sun): the impostor's colour is now ÷ at the bake. */
const lightOf = (out, hemiSky, hemiGround, hemiI, sun, sunI) => out.copy(hemiSky).multiplyScalar(0.7 * hemiI)
  .add(_c2.copy(hemiGround).multiplyScalar(0.3 * hemiI)).add(_c2.copy(sun).multiplyScalar(0.6 * sunI));
const DAY_LIGHT = lightOf(new THREE.Color(), new THREE.Color(0xffffff), new THREE.Color(0x9fae94), DAY.hemi, new THREE.Color(0xfff6e6), DAY.sun);

/** The key of a model's look as drawn now (what changes the picture). */
export function impostorKey(m) {
  if (!m || !m.look) return null;
  return lookKey(m.look, m.skin) + '#' + (m._outfitKey || '') + '#' + (m.heldId || '') + '#' + (m.g ? m.g.scale.y.toFixed(2) : 1);
}

function setup() {
  const quality = Settings.get('quality');
  const want = IMPOSTOR[quality] ? quality : 'medium';
  if (q === want && mesh) return true;
  const eng = getEngine();
  if (!eng || !eng.renderer) return false;
  dispose();
  q = want; cfg = IMPOSTOR[q];
  cache = new LookCache(cfg.cols * cfg.rows);
  const { w, h } = atlasSize(cfg);
  const tex = { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false };
  atlas = new THREE.WebGLRenderTarget(w, h, { ...tex, depthBuffer: false });
  lookRT = new THREE.WebGLRenderTarget(DIRS * cfg.cw, FRAMES * cfg.ch, { ...tex, depthBuffer: true });
  eng.renderer.initRenderTarget(atlas);
  // The quad: the bake view's frame stood upright (÷ cos: the camera's tilt shortens it back), feet at y = 0
  const cos = Math.cos(ELEV), W = FRAME_H * ASPECT;
  const y0 = (TARGET_Y * cos - BELOW) / cos, y1 = (TARGET_Y * cos - BELOW + FRAME_H) / cos;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-W / 2, y0, 0, W / 2, y0, 0, W / 2, y1, 0, -W / 2, y1, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  cellAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  cellAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aCell', cellAttr);
  const mat = new THREE.MeshBasicMaterial({ map: atlas.texture, alphaTest: 0.5, side: THREE.DoubleSide });
  const uCell = { value: new THREE.Vector2(cfg.cw / w, cfg.ch / h) };
  // The same picture stood up in the sun's shadow pass (its camera is orthographic: the quad turns to the sun) casts
  // the person's shadow, as the real models do near the player (one more call in the shadow pass)
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas.texture, alphaTest: 0.5, side: THREE.DoubleSide });
  const patch = sh => {
    sh.uniforms.uCell = uCell;
    sh.vertexShader = 'attribute vec4 aCell;\nuniform vec2 uCell;\nvarying float vFade;\n' + sh.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = aCell.xy + uv * uCell;\n  vFade = aCell.z;')
      .replace('#include <project_vertex>', `
  vec3 cAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  // towards the camera: an orthographic camera's backward axis, else the camera itself
  vec3 toCam = projectionMatrix[3][3] > 0.5 ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : cameraPosition - cAt;
  vec3 hz = normalize(vec3(toCam.x, 0.0, toCam.z) + vec3(1e-4, 0.0, 0.0));
  vec3 wp = cAt + normalize(toCam) * ${LIFT.toFixed(2)} + vec3(hz.z, 0.0, -hz.x) * position.x + vec3(0.0, position.y, 0.0);
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
  if (vFade < 0.999 && vFade < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`);
  };
  mat.onBeforeCompile = depth.onBeforeCompile = patch;
  mat.customProgramCacheKey = depth.customProgramCacheKey = () => 'crowd-impostor';
  mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.customDepthMaterial = depth;
  mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = false;
  mesh.name = 'crowd-impostors';
  eng.scene.add(mesh);
  // The bake: noon light coming from the camera's upper left, no fog, no shadows
  bakeScene = new THREE.Scene();
  bakeHemi = new THREE.HemisphereLight(0xffffff, 0x9fae94, DAY.hemi);
  bakeSun = new THREE.DirectionalLight(0xfff6e6, DAY.sun);
  bakeScene.add(bakeHemi, bakeSun, bakeSun.target);
  const top = FRAME_H - BELOW;
  bakeCam = new THREE.OrthographicCamera(-W / 2, W / 2, top, -BELOW, 0.1, 30);
  return true;
}

function dispose() {
  if (mesh) { mesh.parent && mesh.parent.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh.customDepthMaterial.dispose(); mesh.dispose(); }
  if (atlas) atlas.dispose();
  if (lookRT) lookRT.dispose();
  mesh = atlas = lookRT = cellAttr = null; cache = null; q = null;
  shown.clear(); queue.clear(); busy = new Set(); wanted.clear();
}

/** True when this model's look is baked; if not, it is queued (call nearest first). */
export function impostorReady(m) {
  if (!setup()) return false;
  const key = impostorKey(m);
  if (!key) return false;
  wanted.set(key, performance.now());
  if (cache.has(key)) { m._impKey = key; return true; }
  if (!queue.has(key)) queue.set(key, { m, ready: false });
  return false;
}

/** Draw this model as an impostor (`fade`: fade it in, it was not drawn), or stop (`fade`: fade it out). */
export function showImpostor(m, on, fade) {
  const s = shown.get(m);
  if (on) {
    if (!s) shown.set(m, { fade: fade ? 0 : 1, dir: 1, ph: 0 });
    else s.dir = 1;
  } else if (s) {
    if (fade) s.dir = -1; else shown.delete(m);
  }
}

/** The model posed for a cell: standing, or mid-stride (only if it has the usual limbs). */
function pose(m, frame) {
  const k = frame ? 1 : 0;
  if (m.legs && m.legs.length === 2) { m.legs[0].rotation.set(0, 0, STRIDE * k); m.legs[1].rotation.set(0, 0, -STRIDE * k); }
  if (m.arms && m.arms.length === 2 && !m.map) { m.arms[0].rotation.set(0, 0, -SWING * k); m.arms[1].rotation.set(0, 0, SWING * k); }
}

/** Compile what the bake of this model will use, without waiting for it (KHR_parallel_shader_compile where there is one). */
function precompile(R, m) {
  const g = m.g, parent = g.parent, vis = g.visible, prevRT = R.getRenderTarget();
  bakeScene.add(g); g.visible = true;
  R.setRenderTarget(lookRT); // programs are told apart by their target (colour space): compile for the bake's
  let p;
  try { p = R.compileAsync(bakeScene, bakeCam); } finally {
    R.setRenderTarget(prevRT);
    if (parent) parent.add(g); else bakeScene.remove(g);
    g.visible = !!vis;
  }
  return p;
}

const _box = [];
function bake(eng, key, m, slot) {
  const R = eng.renderer, g = m.g;
  const t0 = performance.now();
  // Keep everything this changes, put it back after
  const parent = g.parent, vis = g.visible, auto = g.matrixWorldAutoUpdate;
  const pos = g.position.clone(), rot = g.rotation.clone();
  const limbs = [...(m.legs || []), ...(m.arms || []), m.headG].filter(Boolean);
  _box.length = 0; for (const l of limbs) _box.push(l.rotation.clone());
  const prevRT = R.getRenderTarget(), prevAuto = R.autoClear, prevAlpha = R.getClearAlpha();
  R.getClearColor(_clear);
  bakeScene.add(g);
  g.visible = true; g.matrixWorldAutoUpdate = true;
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  if (m.headG) m.headG.rotation.set(0, 0, 0);
  R.setClearColor(0x000000, 0); R.autoClear = true;
  const cos = Math.cos(ELEV), sin = Math.sin(ELEV), Y = TARGET_Y * g.scale.y;
  for (let f = 0; f < FRAMES; f++) {
    pose(m, f);
    g.updateMatrixWorld(true);
    for (let d = 0; d < DIRS; d++) {
      const az = d * Math.PI * 2 / DIRS;
      bakeCam.position.set(cos * Math.cos(az) * 10, Y + sin * 10, cos * Math.sin(az) * 10);
      bakeCam.up.set(0, 1, 0); bakeCam.lookAt(0, Y, 0); bakeCam.updateMatrixWorld();
      // the sun from over the camera's left shoulder: the front lit, one side in shade
      const la = az + 0.75;
      bakeSun.position.set(Math.cos(la) * 6, 14, Math.sin(la) * 6); bakeSun.target.position.set(0, Y, 0); bakeSun.target.updateMatrixWorld();
      lookRT.viewport.set(d * cfg.cw, f * cfg.ch, cfg.cw, cfg.ch);
      lookRT.scissor.copy(lookRT.viewport); lookRT.scissorTest = true;
      R.setRenderTarget(lookRT);
      R.render(bakeScene, bakeCam);
    }
  }
  const at = cellAt(slot, 0, 0, cfg);
  // (WebGPURenderer: textures run top-down, and a target is sampled upside down to match: the block goes mirrored)
  const dy = R.isWebGPURenderer ? atlas.height - at.y - lookRT.height : at.y;
  R.copyTextureToTexture(lookRT.texture, atlas.texture, null, _t.set(at.x, dy, 0));
  R.setRenderTarget(prevRT); R.autoClear = prevAuto; R.setClearColor(_clear, prevAlpha);
  // put the model back as it was
  if (parent) parent.add(g); else bakeScene.remove(g);
  g.position.copy(pos); g.rotation.copy(rot); g.visible = !!vis; g.matrixWorldAutoUpdate = auto;
  limbs.forEach((l, i) => l.rotation.copy(_box[i]));
  g.updateMatrixWorld(true);
  const ms = performance.now() - t0;
  stats.baked++; stats.bakeMs += ms; stats.bakeMax = Math.max(stats.bakeMax, ms);
}

/** Bake what waits (nearest first, `bakes` looks at most), then lay out the far players. multiplayer.js, every frame. */
export function updateImpostors(dt) {
  if (!mesh) return;
  const eng = getEngine();
  if (!eng) return;
  const t0 = performance.now();
  let n = 0, compiling = 0;
  for (const [key, e] of queue) {
    if (n >= cfg.bakes) break;
    const m = e.m;
    if (cache.has(key) || !m.g || !m.look || impostorKey(m) !== key) { queue.delete(key); continue; } // gone or changed meanwhile
    // Its shaders for the bake's lights first, in the background (a compile in the bake stalled a frame 20–250 ms)
    if (e.ready !== true) {
      if (!e.ready && compiling < 2) e.ready = precompile(eng.renderer, m).then(() => { e.ready = true; }, () => { e.ready = true; });
      if (e.ready !== true) { compiling++; continue; }
    }
    queue.delete(key);
    const slot = cache.claim(key, keep); // the atlas full of looks in use: this one waits (its player stays hidden)
    if (slot < 0) { stats.dropped++; continue; }
    bake(eng, key, m, slot);
    n++;
  }
  const world = getWorld(), cam = eng.camera, ortho = !!cam.isOrthographicCamera;
  // towards the camera: an orthographic camera's backward axis, else from each player to the camera
  const bx = cam.matrixWorld.elements[8], bz = cam.matrixWorld.elements[10];
  const now = new Set(), arr = mesh.instanceMatrix.array, cell = cellAttr.array, { w, h } = atlasSize(cfg);
  let i = 0;
  for (const [m, s] of shown) {
    s.fade = Math.max(0, Math.min(1, s.fade + s.dir * dt / FADE_S));
    if (s.dir < 0 && s.fade <= 0) { shown.delete(m); continue; }
    if (!m.g || m.concealed || !m.g.parent) { if (!m.g || !m.g.parent) shown.delete(m); continue; }
    // a new look (clothes changed while far) takes over once baked; until then the old picture stays
    const want = impostorKey(m);
    if (want !== m._impKey) { if (cache.has(want)) m._impKey = want; else if (!queue.has(want)) queue.set(want, { m, ready: false }); }
    const key = m._impKey;
    const slot = key ? cache.get(key) : undefined;
    if (slot === undefined || i >= MAX) continue;
    now.add(key);
    s.ph += (m.vel || 0) * dt * (Math.PI * 2 / 1.2);
    const p = m.g.position;
    const tx = ortho ? bx : cam.position.x - p.x, tz = ortho ? bz : cam.position.z - p.z;
    const at = cellAt(slot, viewIndex(m.heading || 0, tx, tz), walkFrame(s.ph, m.vel || 0), cfg);
    const o = i * 16;
    arr[o] = 1; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
    arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = 0; arr[o + 7] = 0;
    arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = 1; arr[o + 11] = 0;
    const gy = groundUnder(world, m);
    p.y = gy; // not posed while far (app.js poseAll): a talking one's bubble still sits over its head
    arr[o + 12] = p.x; arr[o + 13] = gy; arr[o + 14] = p.z; arr[o + 15] = 1;
    cell[i * 4] = at.x / w; cell[i * 4 + 1] = at.y / h; cell[i * 4 + 2] = s.fade; cell[i * 4 + 3] = 0;
    if (m._mount && m._mount.g) m._mount.g.visible = false; // a rider: the person alone (spirit-ride.js shows it again for a model)
    i++;
  }
  busy = now;
  if (wanted.size > 4 * cache.size) for (const [k, t] of wanted) if (performance.now() - t > WANT_MS) wanted.delete(k);
  mesh.count = i; mesh.visible = i > 0; stats.drawn = i; // (none: no call, not even in the shadow pass)
  mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, i * 16); mesh.instanceMatrix.needsUpdate = true;
  cellAttr.clearUpdateRanges(); cellAttr.addUpdateRange(0, i * 4); cellAttr.needsUpdate = true;
  // Dusk and night: dimmed and tinted as the lights dim the real models (baked at noon), then lit by their lantern
  // from dusk on, as ambience.js lights the players (the same ramp)
  if (i) {
    const { hemi, sun } = eng;
    lightOf(_c, hemi.color, hemi.groundColor, hemi.intensity, sun.color, sun.intensity);
    const lamp = Math.min(1, Math.max(0, (Ambience.night || 0) - 0.25) / 0.6);
    const ch = (v, d, l) => Math.min(1.1, v / d + (l - v / d) * Math.max(0, lamp));
    mesh.material.color.setRGB(ch(_c.r, DAY_LIGHT.r, LAMP.r), ch(_c.g, DAY_LIGHT.g, LAMP.g), ch(_c.b, DAY_LIGHT.b, LAMP.b));
  }
  stats.frames++; stats.frameMs += performance.now() - t0;
}

/** Leaving the room: nobody is drawn far; the baked looks stay (they are the same in the next room). */
export function resetImpostors() {
  shown.clear(); queue.clear(); busy = new Set(); wanted.clear();
  if (mesh) { mesh.count = 0; mesh.visible = false; }
}

/** Numbers for measuring (dev console: import this module). */
export function impostorStats() {
  return { quality: q, looks: cache ? cache.count : 0, queued: queue.size, ...stats, bakeAvg: stats.baked ? +(stats.bakeMs / stats.baked).toFixed(2) : 0,
    frameAvg: stats.frames ? +(stats.frameMs / stats.frames).toFixed(3) : 0 };
}
if (import.meta.env && import.meta.env.DEV && typeof window !== 'undefined') window.__zooImpostor = { stats: impostorStats, atlas: () => atlas }; // measuring (dev only)
