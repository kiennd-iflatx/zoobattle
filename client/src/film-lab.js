/**
 * Phòng thử "chất phim" của màn live (dev, built but not linked; game/live-view/film): a small homestead (the real
 * cabin with its interior, a lamp, a well, a bench, flowers, a vegetable bed, trees) with Nana on the porch path, the
 * game's own light pinned to an hour (ambience holdLook), the film look on top. The panel: each effect on/off, the bars'
 * shape, an hour slider, the shot types (a camera for each: GAME = the live view's flat camera), ms per frame and draw
 * calls. The page's one frame runs the frame hooks (game/frame-hooks.js) as the other labs do: the film's own hook
 * runs there exactly as in the game.
 *
 *   ?hour=17&shot=CLOSE&aspect=2.39&fx=grade,vignette (only these on; fx=none: all off)&film=0&hud=0&gpu=0
 *
 * window.__filmlab: .film, .engine, .hour(h), .shot(type), .set(fx, on), .only(list), .all(on), .aspect(a),
 * .shoot({ hour, shot, fx, aspect, film }) (paused, drawn twice: a still for a script), .perf(frames) → { ms, calls,
 * tris, postMs, passes } (each frame waited for on the GPU on the classic renderer), .resume(), .stats().
 */
import './engine/look.js'; // three draws as r128 did (colours, lights): before anything makes a colour
import * as THREE from 'three';
import './styles/tokens.css';
import { createEngine, createGameEngine } from './engine/engine.js';
import { gpuWanted, pageGpuFacts } from './engine/renderer-choice.js';
import { kit } from './engine/kit.js';
import { setEngine, setWorld } from './game/state.js';
import { World, personModel } from './game/world.js';
import { updateAmbience, holdLook } from './game/ambience.js';
import { runFrameHooks } from './game/frame-hooks.js';
import { homestead } from '@shared/homestead';
import { flags, group, rng, vary, pick, bx, PAL, WARM } from './game/homestead/paint.js';
import * as P from './game/homestead/pieces.js';
import { buildCabin } from './game/homestead/cabin.js';
import { buildInterior } from './game/homestead/interior.js';
import { characterLook } from './game/characters/character-model.js';
import { createFilmLook, mountFilmPanel, dayTOfHour, EFFECTS, SHOTS } from './game/live-view/film/index.js';
import { registerPack, setLang } from './i18n.js';

const viPacks = import.meta.glob('../../shared/i18n/vi/*.json', { eager: true, import: 'default' });
registerPack('vi', Object.fromEntries(Object.entries(viPacks).map(([f, v]) => [f.split('/').pop().replace(/\.json$/, ''), v])));
setLang('vi');

const Q = new URLSearchParams(location.search);
const engine = gpuWanted(pageGpuFacts()).want ? await createGameEngine(document.getElementById('stage')) : createEngine(document.getElementById('stage'));
if (!engine) throw new Error('WebGL không chạy được');
setEngine(engine);
const world = new World('film-lab');
world.lamps = [];
kit.setRoot(world.staticRoot);
const D2R = Math.PI / 180;

/* ── The homestead: ground, cabin, yard pieces (fixed seeds) ── */
const data = homestead(), cabinData = data.buildings.cabin;
{
  const r = rng(11);
  flags.cast = false;
  for (let x = -34; x <= 26; x += 2) for (let z = -24; z <= 24; z += 2) bx(world.staticRoot, vary(pick(PAL.grass, r), r, 0.03), x, -0.3, z, 2.02, 0.3, 2.02);
  for (let x = -6; x <= 8; x += 1.2) bx(world.staticRoot, pick(PAL.dirt, r), x, -0.02, -0.2, 1.22, 0.04, 1.4); // the path from the porch
  flags.cast = true;
}
const root = new THREE.Group(); root.name = 'film-lab'; world.staticRoot.add(root); // (baked with the ground by world.finalize, as the game bakes a yard)
function piece(fn, p, seed) {
  const g = group(root, p.x, 0, p.z, (p.rot || 0) * D2R);
  return { g, out: fn(g, { ...p, x: 0, z: 0 }, rng(seed), { H: root, density: 1, fruits: [] }) };
}
{
  const cabin = buildCabin(cabinData);
  root.add(cabin.root);
  const inner = group(root), interior = buildInterior(inner, cabinData);
  for (const gl of interior.glows) {
    const m = new THREE.Mesh(kit.G.box(...gl.size), gl.lantern ? WARM() : kit.customMat('glow|fire', () => { const x = kit.mat(0xff9a3a).clone(); x.emissive.setHex(0xff7a1a); x.emissiveIntensity = 1.3; return x; }));
    m.position.set(gl.x, gl.y + gl.size[1] / 2, gl.z); root.add(m);
  }
  world.lamps.push({ x: cabin.lantern.x, z: cabin.lantern.z, y: 2, ground: 0, kind: 'street' });
  const lampAt = { x: -3, z: 4.2 }, lp = piece(P.lamp, lampAt, 3);
  const lg = lp.out.glow, lm = new THREE.Mesh(kit.G.box(...lg.size), WARM());
  lm.position.set(lg.x, lg.y + lg.size[1] / 2, lg.z); lp.g.add(lm);
  world.lamps.push({ x: lampAt.x, z: lampAt.z, y: 2, ground: 0, kind: 'street' });
  piece(P.bench, { x: -4.6, z: -4.4, rot: 0 }, 5);
  piece(P.flowers, { x: -5.6, z: 2.8, variant: 'tulip' }, 6);
  piece(P.flowers, { x: -4.2, z: 3.0 }, 7);
  piece(P.flowerBox, { x: -6.6, z: -2.6 }, 8);
  piece(P.vegBed, { x: 1.2, z: -6.2, w: 2.4, d: 2.8 }, 9);
  piece(P.well, { x: 3.4, z: 5.2 }, 10);
  piece(P.woodpile, { x: -7.2, z: 4.6 }, 12);
  piece(P.mailbox, { x: 1.4, z: 1.6 }, 13);
  piece(P.tree, { x: 6.5, z: -4.5 }, 14);
  piece(P.tree, { x: -2, z: 11 }, 15);
  piece(P.tree, { x: 9, z: 7.5 }, 16);
  piece(P.coop, { x: 4, z: 12, w: 2.6, d: 2.4 }, 17);
}
world.finalize();
world.mount(engine.scene);
setWorld(world);

/* ── Nana on the path in front of the porch ── */
const nana = personModel(characterLook('nana'));
const NANA = new THREE.Vector3(-4.2, 0, 0.4), NANA_YAW = Q.get('yaw') !== null ? +Q.get('yaw') : -31;
nana.g.position.copy(NANA);
nana.g.rotation.y = NANA_YAW * D2R;
world.dynamicRoot.add(nana.g);
const HEAD = NANA.clone().setY(1.55);

/* ── The film look ── */
const film = createFilmLook(engine, { hook: true });
const fxList = Q.get('fx');
if (fxList) for (const e of EFFECTS) film.set(e, fxList !== 'none' && fxList.split(',').includes(e));
if (Q.get('aspect') !== null) film.set('aspect', +Q.get('aspect'));
if (Q.get('film') === '0') film.setEnabled(false);
let hour = Q.get('hour') !== null ? +Q.get('hour') : 9;
let release = null;
function setHour(h) {
  hour = h === null ? null : ((+h % 24) + 24) % 24;
  if (release) release();
  release = hour === null ? null : holdLook('film-lab', dayTOfHour(hour));
  film.setHour(hour);
}
setHour(hour);

/* ── Cameras: one per shot type (GAME = the live view's flat camera) ── */
const SHOT_CAMS = {
  GAME: { kind: 'ortho', yaw: 49, pitch: 35, zoom: 1.35, target: NANA.clone().setY(0.8), shot: 'WIDE' },
  EST: { pos: [15, 12, 1.5], target: [-5, 1.2, 0.5], fov: 46 },
  WIDE: { pos: [6, 3.2, -1.5], target: [-5.5, 1.3, 0.8], fov: 40 },
  MED: { pos: [0.4, 1.75, 3.6], target: [-4.2, 1.15, 0.3], fov: 31 },
  CLOSE: { pos: [-0.95, 1.68, 2.38], target: HEAD.toArray(), fov: 22 },
  INSERT: { pos: [-0.2, 1.8, 6.1], target: [-2.22, 2.2, 4.2], fov: 18 },
  OTS: { pos: [-6.2, 1.85, -1.2], target: [0.5, 1.3, 3], fov: 28 },
  FOLLOW: { pos: [-0.6, 2.2, 3.4], target: [-4.6, 1.0, 0], fov: 34 },
};
let shotCam = SHOT_CAMS[(Q.get('shot') || 'GAME').toUpperCase()] ? (Q.get('shot') || 'GAME').toUpperCase() : 'GAME';
function setShot(id) {
  shotCam = SHOT_CAMS[id] ? id : 'GAME';
  const s = SHOT_CAMS[shotCam];
  film.setShot(s.shot || shotCam);
  const cam = () => engine.camera;
  if (s.kind === 'ortho') {
    engine.setCameraType('ortho');
    const y = s.yaw * D2R, p = s.pitch * D2R, d = 50, t = s.target;
    engine.setView({ pos: t.clone().add(new THREE.Vector3(Math.cos(p) * Math.cos(y) * d, Math.sin(p) * d, Math.cos(p) * Math.sin(y) * d)), target: t });
    engine.setZoom(engine.baseZoom * s.zoom);
  } else {
    engine.setCameraType('perspective');
    const c = cam();
    engine.controls.target.fromArray(s.target);
    c.position.fromArray(s.pos);
    c.zoom = 1; c.fov = s.fov; c.near = 0.3;
    c.lookAt(engine.controls.target);
    c.updateProjectionMatrix();
  }
  engine.camera.updateMatrixWorld();
  syncPanel();
}

/* ── Panel ── */
const panel = document.getElementById('panel');
panel.innerHTML = `<b class="title">Chất phim cho màn live</b>
  <h3>Góc máy (đặt camera + báo cỡ cảnh)</h3><div class="btns" id="cams">${Object.keys(SHOT_CAMS).map(k => `<button type="button" data-cam="${k}">${k}</button>`).join('')}</div>
  <div id="filmbox"></div>`;
const meter = { ms: 0, calls: 0 };
const filmPanel = mountFilmPanel(document.getElementById('filmbox'), film, { measure: () => meter, onHour: h => setHour(h) });
function syncPanel() { panel.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('on', b.dataset.cam === shotCam)); filmPanel.update(); }
panel.addEventListener('click', e => { const b = e.target.closest('[data-cam]'); if (b) setShot(b.dataset.cam); });
if (Q.get('hud') === '0') panel.style.display = 'none';

/* ── Frame: the page's one loop runs the frame hooks, as the other labs ── */
let paused = false, last = 0;
const gl = engine.backend === 'webgl' ? engine.renderer.getContext() : null, px = new Uint8Array(4);
const sync = () => { if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; // wait for the GPU (SwiftShader: the raster's CPU time)
function step(dt, now) {
  updateAmbience(dt, true, null); // (the game's light at the held hour; the day clock has no element here: none drawn)
  runFrameHooks(now); // (the film's own hook: last, order 1000)
  const t = engine.controls.target;
  engine.followSun(t.x, t.z);
  engine.render();
}
function frame(now) {
  requestAnimationFrame(frame);
  if (paused) return;
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  const t0 = performance.now();
  step(dt, now);
  meter.ms = meter.ms * 0.9 + (performance.now() - t0) * 0.1;
  meter.calls = engine.drawStats().calls;
}

setShot(shotCam);
window.__filmlab = {
  ready: true, engine, film, backend: engine.backend, effects: EFFECTS, shots: Object.keys(SHOT_CAMS), filmShots: SHOTS,
  hour: setHour, shot: setShot,
  set(fx, v) { film.set(fx, v); syncPanel(); },
  only(list) { film.setEnabled(true); for (const e of EFFECTS) film.set(e, list.includes(e)); syncPanel(); },
  all(v) { film.setEnabled(!!v); if (v) for (const e of EFFECTS) film.set(e, true); syncPanel(); },
  aspect(a) { film.set('aspect', a); syncPanel(); },
  stats: () => ({ ...film.stats(), frame: { ...meter } }),
  /** Pause, set what is given, draw twice (the shadows and the glow settled): a still for a script. */
  shoot(o = {}) {
    paused = true;
    if (o.hour !== undefined) setHour(o.hour);
    if (o.shot) setShot(o.shot);
    if (o.film !== undefined) film.setEnabled(!!o.film);
    if (o.fx) { film.setEnabled(true); for (const e of EFFECTS) film.set(e, o.fx === 'all' || (o.fx !== 'none' && o.fx.includes(e))); }
    if (o.aspect !== undefined) film.set('aspect', o.aspect);
    const now = performance.now();
    for (let i = 0; i < 3; i++) step(1 / 60, now + i * 16);
    sync();
    syncPanel();
    return { ...film.stats(), calls: engine.drawStats().calls };
  },
  /** `n` frames back to back (paused), each waited for on the GPU (classic): ms per frame, draw calls, the film's own cost. */
  perf(n = 60) {
    paused = true;
    let post = 0, now = performance.now();
    const list = [];
    step(1 / 60, now); sync();
    for (let i = 0; i < n; i++) {
      now += 1000 / 60;
      const t0 = performance.now();
      step(1 / 60, now); sync();
      list.push(performance.now() - t0); post += film.stats().postMs;
    }
    const s = film.stats(), d = engine.drawStats(), sorted = list.slice().sort((a, b) => a - b);
    return { ms: list.reduce((a, b) => a + b, 0) / n, median: sorted[n >> 1], list, postMs: post / n, calls: d.calls, tris: d.triangles, passes: s.passes, mode: s.mode, band: s.band };
  },
  /** shoot(o), the finished picture read back from a target (headless WebGPU screenshots of the canvas come out blank):
   *  a PNG data URL, half size. */
  async probe(o = {}) {
    const r = engine.renderer, size = r.getDrawingBufferSize(new THREE.Vector2()), w = size.x, h = size.y;
    const rt = new (engine.backend === 'webgpu' ? THREE.RenderTarget : THREE.WebGLRenderTarget)(w, h);
    film.probeInto(rt);
    const st = this.shoot(o);
    film.probeInto(null);
    if (st.mode !== 'post') { r.setRenderTarget(rt); r.render(engine.scene, engine.camera); r.setRenderTarget(null); }
    let buf;
    if (engine.backend === 'webgpu') buf = await r.readRenderTargetPixelsAsync(rt, 0, 0, w, h);
    else { buf = new Uint8Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, buf); }
    rt.dispose();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'), img = g.createImageData(w, h), flip = engine.backend !== 'webgpu';
    for (let y = 0; y < h; y++) img.data.set(buf.subarray((flip ? h - 1 - y : y) * w * 4, ((flip ? h - 1 - y : y) + 1) * w * 4), y * w * 4);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
    g.putImageData(img, 0, 0);
    const out = document.createElement('canvas'); out.width = w >> 1; out.height = h >> 1;
    out.getContext('2d').drawImage(cv, 0, 0, out.width, out.height);
    return { ...st, png: out.toDataURL('image/png') };
  },
  resume() { paused = false; },
};
requestAnimationFrame(frame);
