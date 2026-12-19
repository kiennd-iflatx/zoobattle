/**
 * The duel's own scene on the game's canvas (engine.drawInstead: the home is neither drawn nor stepped meanwhile), its
 * camera, its light, and the game's effect libraries borrowed for it: they draw on the world's dynamicRoot and face the
 * engine's camera, so inside `inside()` the world and the engine are stand-ins whose root and camera are this scene's.
 */
import * as THREE from 'three';
import { getEngine, getWorld, setEngine, setWorld } from '../state.js';
import gameData from '@shared/game-data';
import { app } from '../player.js';
import { Settings } from '../settings.js';
import { holdRatio } from '../frame-budget.js';
import { updateFx, clearFx, fxPuffs, fxSparks, fxImpact, fxRing, fxBurst } from '../fx.js';
import { pixelFx, loadPixelFx, patientPixelFx, warmPixelFxSoon } from '../pixel-fx.js';
import { LENS } from './painting.js';
import { drawAuras } from '../spirit-aura.js';
import { playSkillFx, impact, cast, statusFx, preloadSkillFx, warmSkillFx } from '../skill-fx/index.js';

/** How often a still table is drawn, ms. */
const STILL_MS = 250;
const _v = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _at = new THREE.Vector3();

export class Stage {
  constructor(onFrame) {
    const eng = this.engine = getEngine();
    this.onFrame = onFrame;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x4a2c16);
    const sun = new THREE.DirectionalLight(0xfff0dc, 0.6);
    sun.position.set(-3, 7, 4.5);
    const hemi = new THREE.HemisphereLight(0xffffff, 0xd9c7a6, 0.72);
    this.scene.add(hemi, sun);
    this.lights = { sun, hemi }; // (the act's light: v3/mood.js)
    this.fxRoot = new THREE.Group();
    this.scene.add(this.fxRoot);
    this.fov = LENS;
    this.camera = new THREE.PerspectiveCamera(LENS, 1, 0.3, 80);
    this.views = {};            // name → { pos, at }
    this.shot = { pos: new THREE.Vector3(0, 10, 8), at: new THREE.Vector3(), from: null, to: null, k: 1 };
    this.awake = 0; this.drawn = 0; this.pixels = 0;
    // (a skill's show, act.js: `near` the point x, y, z, rolled, and how much of the view 'act', which makes room for a giant)
    this.lens = { near: 0, roll: 0, make: 0, x: 0, y: 0, z: 0 };
    this.punch = 0; this.shakeAmp = 0; this.t = 0; this.size = { w: 1, h: 1 };
    this.world = Object.create(getWorld() || {}, { dynamicRoot: { value: this.fxRoot }, lifts: { value: [] } });
    // the pixel films lean by the camera's height, the wrong way round (pixel-fx-rules writeBlock brings their top towards
    // the camera): seen from above they were edge-on strips. They are shown this camera from below, so they lean back.
    this.filmCamera = Object.create(this.camera, { position: { value: new THREE.Vector3() } });
    this.fakeEngine = Object.create(eng, { scene: { value: this.scene }, camera: { value: this.camera, writable: true }, ownAuras: { value: true } });
    this.scene.onBeforeRender = (r, scene, camera) => this.inside(() => drawAuras(scene, camera));
    this.wasPaused = app.paused;
    this.hold = false; // nothing is drawn (under the first screen, while the shaders are made)
    // the canvas's size on the page, asked for when it changes only (asked every frame the page is laid out every frame)
    this.box = null;
    this.sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { this.box = null; }) : null;
    this.draw = this.draw.bind(this);
    this.last = performance.now();
    this.fxStep = () => updateFx(this.stepFx);
    this.fx = this.library();
  }
  start() {
    app.paused = true; // the home stands still: its people, animals and effects take no time while it is not drawn
    this.inside(clearFx);
    patientPixelFx(true); // a film not baked yet never holds a blow up
    if (this.sizes) this.sizes.observe(this.engine.renderer.domElement);
    this.last = performance.now();
    holdRatio(Settings.get('quality') === 'high' ? 3 : 2.5); // a sharper canvas for the cards while the duel is open: a card is ~300 device pixels wide on a 3x phone, drawn at 2x it was stretched 1.5x (frame-budget.js; capped by the screen's ratio; Low keeps its own); before the duel draws, so the redraw is the world's
    this.engine.drawInstead(this.draw);
  }
  stop() {
    this.engine.drawInstead(null);
    holdRatio(0); // (after the canvas is the world's again: the redraw at the old ratio is the world, not one more duel frame)
    patientPixelFx(false);
    if (this.sizes) this.sizes.disconnect();
    app.paused = this.wasPaused;
    this.inside(clearFx);
    // the effect libraries keep their meshes: they go home before this scene does
    const w = getWorld();
    for (const o of this.fxRoot.children.slice()) { this.fxRoot.remove(o); if (w && w.dynamicRoot) w.dynamicRoot.add(o); }
  }
  /** Run `fn` with the game's world and engine standing for this scene's. */
  inside(fn) {
    const w = getWorld(), e = getEngine();
    setWorld(this.world); setEngine(this.fakeEngine);
    try { return fn(); } catch (err) { console.error(err); return null; } finally { setWorld(w); setEngine(e); }
  }
  library() {
    const of = f => (...a) => { this.awake = performance.now() + 2500; return this.inside(() => f(...a)); }; // (what an effect draws lives less than that)
    return {
      puffs: of(fxPuffs), sparks: of(fxSparks), burst: of(fxBurst), ring: of(fxRing), blow: of(fxImpact),
      film: of((id, x, y, z, o) => pixelFx(id, x, y, z, { loop: false, ...o })), // (played once: some of the library's films loop by themselves)
      skill: of(playSkillFx), impact: of(impact), cast: of(cast), status: of(statusFx),
      load: () => Promise.all([preloadSkillFx(), loadPixelFx(['stunned', 'poof', 'heart-pickup'])]).catch(e => console.error(e)),
      /** Bake (off the page's thread) the films of these skills [{ recipe, element }], their landings, and `films` (pixel-fx). */
      warm: (list, films) => warmSkillFx(list).then(() => warmPixelFxSoon(films)).catch(e => console.error(e)),
    };
  }

  /* ── Camera ─────────────────────────────────────────── */
  /**
   * A view looking down at `pitch` (radians from level), turned `yaw`, framing `points` ([x, y, z]…) between the screen's
   * margins (px: top, right, bottom, left).
   */
  setView(name, { pitch, yaw = 0, points, margin }) {
    const { w, h } = this.size, cam = this.camera;
    cam.aspect = w / h; cam.fov = this.fov; cam.updateProjectionMatrix();
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const at = new THREE.Vector3();
    let d = 10;
    const x0 = -1 + 2 * margin.left / w, x1 = 1 - 2 * margin.right / w, y0 = -1 + 2 * margin.bottom / h, y1 = 1 - 2 * margin.top / h;
    for (let i = 0; i < 24; i++) {
      cam.position.copy(at).addScaledVector(dir, d); cam.lookAt(at); cam.updateMatrixWorld(true);
      let l = Infinity, r = -Infinity, b = Infinity, t = -Infinity;
      for (const p of points) { _v.set(p[0], p[1], p[2]).project(cam); l = Math.min(l, _v.x); r = Math.max(r, _v.x); b = Math.min(b, _v.y); t = Math.max(t, _v.y); }
      const over = Math.max((r - l) / (x1 - x0), (t - b) / (y1 - y0)), half = Math.tan(this.fov * Math.PI / 360) * d;
      _r.setFromMatrixColumn(cam.matrixWorld, 0); _u.setFromMatrixColumn(cam.matrixWorld, 1);
      at.addScaledVector(_r, ((l + r) / 2 - (x0 + x1) / 2) * half * cam.aspect).addScaledVector(_u, ((b + t) / 2 - (y0 + y1) / 2) * half);
      d *= 1 + (over - 1) * 0.8;
    }
    this.views[name] = { pos: at.clone().addScaledVector(dir, d), at, d, pitch };
  }
  /** A view from `height` m above the table: the lens gives instead of the distance (the painted table keeps its perspective). */
  setViewAt(name, height, view) {
    for (let i = 0; i < 10; i++) {
      this.setView(name, view);
      const r = this.views[name].pos.y / height;
      if (Math.abs(r - 1) < 0.002) return;
      this.fov = Math.min(60, Math.max(10, Math.atan(Math.tan(this.fov * Math.PI / 360) * r) * 360 / Math.PI));
    }
    this.setView(name, view);
  }
  /** The table's spot under a screen one, in a view. */
  groundAt(name, px, py) {
    const v = this.views[name], p = this.fromScreen(name, px, py, 1), k = v.pos.y / (v.pos.y - p.y);
    return { x: v.pos.x + (p.x - v.pos.x) * k, z: v.pos.z + (p.z - v.pos.z) * k };
  }
  /** Cut to a view. */
  look(name) { const v = this.views[name]; this.shot.pos.copy(v.pos); this.shot.at.copy(v.at); this.now = name; }
  /** Glide to a view. */
  glide(clock, name, ms, ease) {
    const v = this.views[name], p0 = this.shot.pos.clone(), a0 = this.shot.at.clone();
    this.now = name;
    return clock.run(ms, k => { this.shot.pos.lerpVectors(p0, v.pos, k); this.shot.at.lerpVectors(a0, v.at, k); }, ease);
  }
  /** A short shake (m) and a push in (share of the distance). */
  kick(amp, push = 0) {
    if (Settings.get('reduceMotion')) return;
    if (Settings.get('screenShake')) this.shakeAmp = Math.max(this.shakeAmp, Math.min(amp, gameData.duel.show.caps.shake));
    this.punch = Math.max(this.punch, push);
  }
  /** A world point on the screen, px. */
  toScreen(x, y, z, out = {}) {
    _v.set(x, y, z).project(this.camera);
    out.x = (_v.x + 1) / 2 * this.size.w; out.y = (1 - _v.y) / 2 * this.size.h;
    return out;
  }
  /** The world point of a screen spot, `depth` metres before the camera of a view. */
  fromScreen(name, px, py, depth, out = new THREE.Vector3()) {
    const v = this.views[name], cam = this.camera, p = cam.position.clone(), q = cam.quaternion.clone();
    cam.position.copy(v.pos); cam.lookAt(v.at); cam.updateMatrixWorld(true);
    out.set(px / this.size.w * 2 - 1, 1 - py / this.size.h * 2, 0.5).unproject(cam).sub(v.pos);
    const ahead = _r.copy(v.at).sub(v.pos).normalize();
    out.multiplyScalar(depth / out.dot(ahead)).add(v.pos);
    cam.position.copy(p); cam.quaternion.copy(q); cam.updateMatrixWorld(true);
    return out;
  }
  /** The shaders of `o` are made (side by side, where the browser can) before it is first drawn. @returns a Promise */
  compile(o) {
    const r = this.engine.renderer;
    if (r.isWebGPURenderer) return Promise.resolve(); // (its pipelines are made as it draws)
    return r.compileAsync(o, this.camera, this.scene).catch(e => console.error(e));
  }
  perPx(depth) { return 2 * Math.tan(this.fov * Math.PI / 360) * depth / this.size.h; }

  /* ── Every frame ────────────────────────────────────── */
  draw(renderer) {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000), dom = renderer.domElement;
    this.last = now;
    if (app.paused !== true) app.paused = true;
    if (!this.box || !this.sizes) this.box = { w: dom.clientWidth, h: dom.clientHeight };
    const { w, h } = this.box;
    if (!w || !h) { this.box = null; return; }
    const resized = w !== this.size.w || h !== this.size.h;
    this.size.w = w; this.size.h = h;
    if (resized || this.camera.fov !== this.fov) { this.camera.aspect = w / h; this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    this.t += dt;
    const moves = this.onFrame(dt, resized, renderer), cam = this.camera, s = this.shot;
    this.punch *= Math.exp(-5 * dt); this.shakeAmp *= Math.exp(-9 * dt);
    // nothing moves: the last picture stays on the screen, drawn again a few times a second only
    if (moves || resized || now < this.awake || this.punch > 0.002 || this.shakeAmp > 0.002 || dom.width !== this.pixels) this.drawn = now;
    else if (now - this.drawn < STILL_MS) return;
    else this.drawn = now;
    this.pixels = dom.width;
    const L = this.lens, room = L.make > 0.001 && this.views.act;
    _at.copy(s.at);
    cam.position.copy(s.pos);
    if (room) { cam.position.lerp(room.pos, L.make); _at.lerp(room.at, L.make); }
    if (L.near > 0.001) { _v.set(L.x, L.y, L.z); cam.position.lerp(_v, L.near); _at.lerp(_v, L.near); }
    cam.position.lerp(_at, this.punch);
    if (this.shakeAmp > 0.002) { cam.position.x += Math.sin(now * 0.09) * this.shakeAmp; cam.position.y += Math.sin(now * 0.12 + 1) * this.shakeAmp; }
    cam.lookAt(_at);
    if (L.roll) cam.rotateZ(L.roll);
    cam.updateMatrixWorld(true);
    if (this.late) this.late(cam);
    this.filmCamera.position.set(cam.position.x, -cam.position.y, cam.position.z);
    this.fakeEngine.camera = this.filmCamera;
    this.stepFx = dt * this.rate;
    this.inside(this.fxStep);
    this.fakeEngine.camera = cam;
    if (this.hold) return;
    renderer.render(this.scene, cam);
    if (this.after) this.after();
  }
  rate = 1;
}
