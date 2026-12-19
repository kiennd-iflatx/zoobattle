/**
 * The live view's "film look" (NANA-LIVE-DEV.md Việc 4; docs/nana-live/camera-film-research.md 8): only on the live
 * page, a normal player's view never runs it. In order of importance:
 *   bars      cinematic black bars (2.39 / 2.0 / 1.85 / off); the scene is drawn only inside the band (a scissor), so the
 *             bars cost nothing and the picture costs less than the full canvas
 *   grade     colour by in-game hour: warm morning, clear noon, orange late afternoon, blue night (rules.js GRADE_KEYS)
 *   vignette  the corners a little darker
 *   haze      thin haze behind the subject, by the hour (the depth of the frame)
 *   glow      lamps and lit windows glow at night (bright parts at half resolution, blurred); skipped by day
 *   grain     very light film grain that changes 24 times a second (an encoder keeps it cheaply)
 *   blur      the background blurred, only in CLOSE / INSERT shots (setShot; the director calls it on each cut)
 * Never: camera shake, motion blur, colour fringes.
 *
 * How it draws (no change to engine.js): a frame hook (game/frame-hooks.js, order 1000: the last one before the render)
 * points the renderer at the film's own target (or, bars alone on the classic renderer, at a scissor on the canvas);
 * the engine draws the frame as always; an `engine.afterRender` callback then runs the passes: at night the glow
 * (3 half-resolution passes), in a close shot the blur (3 half-resolution passes), and ONE full pass into the band that
 * does everything else. WebGPU: the same passes as TSL twins (passes-gpu.js), loaded only on that path.
 *
 *   const film = createFilmLook(engine)                 // starts at once (its frame hook)
 *   film.setHour(17)  film.setHour(null)                // a fixed hour / follow the game clock (default)
 *   film.setShot('CLOSE')                               // the shot type now (director/: EST WIDE MED CLOSE INSERT OTS FOLLOW)
 *   film.set('glow', false)  film.set('aspect', 2)      // an effect on/off, the bars' shape (0 = none)
 *   film.setFocus(vec3 | null)                          // what the blur and the haze measure from (null: the camera's target)
 *   film.setEnabled(false)                              // the plain picture (compare)
 *   film.stats()  film.dispose()
 */
import * as THREE from 'three';
import { timeOfDay } from '@shared/world-clock';
import { onFrame } from '../../frame-hooks.js';
import { worldNow } from '../../server-clock.js';
import {
  EFFECTS, DEFAULTS, ASPECTS, NEUTRAL, bandOf, gradeAt, hourOfDayT, blurOfShot, grainStep, grainCell, GRAIN_AMOUNT, BLUR_FROM, BLUR_FULL,
} from './rules.js';
import { makeUniforms, createGlPasses } from './passes-gl.js';

export { EFFECTS, DEFAULTS, ASPECTS, SHOTS, gradeAt, bandOf, hourOfDayT, dayTOfHour, blurOfShot } from './rules.js';
export { mountFilmPanel } from './panel.js';

/** Glow: strength at full night × the hour's glow, threshold (max of r, g, b) and knee, blur reach in half-res texels. */
const GLOW = { gain: 1.25, thresh: 0.72, knee: 0.2, spread: 2.4 };
/** Background blur reach (half-res texels per tap step). */
const BLUR_SPREAD = 1.7;
/** After a frame whose end never ran (the engine drew something else in its place: a duel's own scene, a WebGPU
 *  compile wait), the film stands aside this many frames before trying again. */
const STAND_ASIDE = 120;

/**
 * @param {object} engine the game's engine (engine/engine.js createEngine)
 * @param {{ effects?: object, aspect?: number, hour?: number|null, shot?: string, samples?: number, hook?: boolean }} [opts]
 *   hook: false = no frame hook of its own (the caller calls film.begin(now) before engine.render()).
 */
export function createFilmLook(engine, opts = {}) {
  const renderer = engine.renderer, webgpu = engine.backend === 'webgpu';
  const on = { ...DEFAULTS, ...(opts.effects || {}) };
  if (opts.aspect !== undefined) on.aspect = +opts.aspect || 0;
  let enabled = true, hour = Number.isFinite(opts.hour) ? opts.hour : null, shot = String(opts.shot || 'WIDE').toUpperCase(), focusAt = null;
  const U = makeUniforms();
  let passes = webgpu ? null : createGlPasses(U), failed = false;
  const ready = webgpu
    ? import('./passes-gpu.js').then(m => { passes = m.createGpuPasses(U); }, e => { failed = true; console.error('[film] WebGPU passes', e); })
    : Promise.resolve();

  /* ── Targets ── */
  const samples = opts.samples === undefined ? 4 : opts.samples;
  const RT = webgpu ? THREE.RenderTarget : THREE.WebGLRenderTarget;
  let sceneRT = null, glowA = null, glowB = null, blurA = null, blurB = null;
  const half = (w, h) => {
    const t = new RT(w, h, { depthBuffer: false, samples: 0, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    t.texture.name = 'film-half';
    return t;
  };
  function targets(W, H, band) {
    if (!sceneRT) {
      const depth = new THREE.DepthTexture(W, H);
      depth.type = THREE.UnsignedIntType;
      sceneRT = new RT(W, H, { samples, depthTexture: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      sceneRT.texture.name = 'film-scene';
      const hw = Math.max(1, band.w >> 1), hh = Math.max(1, band.h >> 1);
      glowA = half(hw, hh); glowB = half(hw, hh); blurA = half(hw, hh); blurB = half(hw, hh);
      U.composite.tScene.value = U.bright.tScene.value = U.copy.tScene.value = sceneRT.texture;
      U.composite.tDepth.value = depth;
      U.composite.tGlow.value = glowA.texture; U.glowX.tSrc.value = glowA.texture; U.glowY.tSrc.value = glowB.texture;
      U.composite.tBlur.value = blurA.texture; U.blurX.tSrc.value = blurA.texture; U.blurY.tSrc.value = blurB.texture;
    }
    if (sceneRT.width !== W || sceneRT.height !== H) sceneRT.setSize(W, H);
    const hw = Math.max(1, band.w >> 1), hh = Math.max(1, band.h >> 1);
    for (const t of [glowA, glowB, blurA, blurB]) if (t.width !== hw || t.height !== hh) t.setSize(hw, hh);
    sceneRT.scissor.set(band.x, band.y, band.w, band.h);
    sceneRT.scissorTest = band.bar > 0;
  }
  function freeTargets() {
    for (const t of [sceneRT, glowA, glowB, blurA, blurB]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
    sceneRT = glowA = glowB = blurA = blurB = null;
  }

  /* ── One frame ── */
  const size = new THREE.Vector2(), vp = new THREE.Vector4(), clear = new THREE.Color(), _f = new THREE.Vector3(), _d = new THREE.Vector3();
  const grade = gradeAt(12);
  let pending = 0, token = 0, standAside = 0, mode = 'off', band = bandOf(1, 1, 0), probe = null, warmed = false;
  const st = { mode: 'off', passes: 0, postMs: 0, band: null, hour: 12, glow: 0, blur: 0, missed: 0 };

  const anyPost = () => on.grade || on.vignette || on.haze || on.glow || on.grain || (on.blur && blurOfShot(shot) > 0);
  const hourNow = () => (hour !== null ? hour : hourOfDayT(timeOfDay(worldNow()).t));

  /** Before the engine draws: where the frame goes. */
  function begin(now = performance.now()) {
    if (pending) { // the last frame's end never ran: the engine drew something else in its place
      pending = 0; st.missed++;
      if (renderer.getRenderTarget() === sceneRT) renderer.setRenderTarget(null);
      if (renderer.getScissorTest && renderer.getScissorTest()) renderer.setScissorTest(false);
      standAside = STAND_ASIDE;
    }
    mode = 'off'; st.mode = 'off'; st.passes = 0; st.postMs = 0;
    if (!enabled || failed || engine.contextLost) return;
    if (standAside > 0) { standAside--; return; }
    renderer.getDrawingBufferSize(size);
    const W = Math.round(size.x), H = Math.round(size.y);
    band = bandOf(W, H, on.bars ? on.aspect : 0);
    const post = anyPost() || (webgpu && band.bar > 0);
    if (!post && band.bar === 0) return;
    if (webgpu && !passes) return; // (the twins are still loading)
    gradeAt(hourNow(), grade);
    const pr = renderer.getPixelRatio();
    if (!post) { // bars alone, classic renderer: the canvas itself, black, the scene only inside the band
      renderer.getClearColor(clear); const alpha = renderer.getClearAlpha();
      renderer.setScissorTest(false); renderer.setClearColor(0x000000, 1); renderer.clear(true, false, false);
      renderer.setClearColor(clear, alpha);
      renderer.setScissor(band.x / pr, band.y / pr, band.w / pr, band.h / pr);
      renderer.setScissorTest(true);
      mode = 'bars';
    } else {
      targets(W, H, band);
      renderer.setRenderTarget(sceneRT);
      mode = 'post';
    }
    const my = ++token;
    pending = my;
    engine.afterRender(() => end(my, now));
  }

  /** After the engine drew the frame (its afterRender queue): the passes, into the band. */
  function end(my, now) {
    if (my !== pending) return; // (a stale one: a frame that never finished)
    pending = 0;
    const t0 = performance.now();
    st.passes = 0;
    if (mode === 'bars') { renderer.setScissorTest(false); finishStats(t0); return; }
    if (mode !== 'post') return;
    const W = sceneRT.width, H = sceneRT.height, pr = renderer.getPixelRatio();
    const auto = renderer.info.autoReset;
    renderer.info.autoReset = false; // (the classic renderer resets its counters at each render: keep the frame's)
    try {
      const g = on.grade ? grade : NEUTRAL, c = U.composite;
      c.uBandV.value.set(band.y / H, (band.y + band.h) / H);
      c.uRes.value.set(band.w, band.h);
      c.uGain.value.fromArray(g.gain); c.uLift.value.fromArray(g.lift);
      c.uGamma.value = g.gamma; c.uSat.value = g.sat; c.uContrast.value = g.contrast;
      c.uVignette.value = on.vignette ? grade.vignette : 0;
      c.uHaze.value.fromArray(grade.haze); c.uHazeMax.value = on.haze ? grade.hazeMax : 0; c.uHazeFar.value = grade.hazeFar;
      c.uGrain.value = on.grain ? GRAIN_AMOUNT : 0; c.uGrainSeed.value = grainStep(now / 1000); c.uGrainCell.value = grainCell(H);
      // the camera: depth back to metres, and where the subject is (the blur and the haze start behind it)
      const cam = engine.camera;
      c.uNear.value = cam.near; c.uFar.value = cam.far; c.uOrtho.value = cam.isOrthographicCamera ? 1 : 0;
      const at = focusAt || engine.controls.target;
      cam.getWorldDirection(_f);
      c.uFocus.value = Math.max(0.1, _d.copy(at).sub(cam.position).dot(_f));
      c.uBlurFrom.value = BLUR_FROM; c.uBlurFull.value = BLUR_FULL;
      const hw = glowA.width, hh = glowA.height;
      // lamps' glow (night): bright parts, then blurred across and down
      const glow = on.glow ? grade.glow * GLOW.gain : 0;
      c.uGlow.value = glow > 0.01 ? glow : 0;
      // (the first frame runs every pass once, so the first night or close shot never waits for a shader to be made)
      if (c.uGlow.value || !warmed) {
        U.bright.uBandV.value.copy(c.uBandV.value); U.bright.uTexel.value.set(0.5 / W, 0.5 / H);
        U.bright.uThresh.value = GLOW.thresh; U.bright.uKnee.value = GLOW.knee;
        U.glowX.uDir.value.set(GLOW.spread / hw, 0); U.glowY.uDir.value.set(0, GLOW.spread / hh);
        passes.draw(renderer, 'bright', glowA); passes.draw(renderer, 'glowX', glowB); passes.draw(renderer, 'glowY', glowA);
        st.passes += 3;
      }
      // background blur (close shots): the band copied at half resolution, blurred
      const blur = on.blur ? blurOfShot(shot) : 0;
      c.uBlur.value = blur;
      if (blur > 0 || !warmed) {
        U.copy.uBandV.value.copy(c.uBandV.value); U.copy.uTexel.value.set(0.5 / W, 0.5 / H);
        U.blurX.uDir.value.set(BLUR_SPREAD / hw, 0); U.blurY.uDir.value.set(0, BLUR_SPREAD / hh);
        passes.draw(renderer, 'copy', blurA); passes.draw(renderer, 'blurX', blurB); passes.draw(renderer, 'blurY', blurA);
        st.passes += 3;
      }
      warmed = true;
      // the one full pass, into the band of the canvas; the bars black
      if (probe) { // (a lab's read-back: the picture into a target of the canvas's size instead)
        probe.viewport.set(band.x, band.y, band.w, band.h); probe.scissor.copy(probe.viewport); probe.scissorTest = true;
        passes.draw(renderer, 'composite', probe);
        renderer.setRenderTarget(null);
      } else {
        renderer.setRenderTarget(null);
        renderer.getViewport(vp);
        renderer.getClearColor(clear); const alpha = renderer.getClearAlpha();
        renderer.setClearColor(0x000000, 1);
        if (!webgpu) { renderer.setScissorTest(false); renderer.clear(true, false, false); } // (WebGPU's pass clears the whole canvas itself)
        renderer.setViewport(band.x / pr, band.y / pr, band.w / pr, band.h / pr);
        renderer.setScissor(band.x / pr, band.y / pr, band.w / pr, band.h / pr);
        renderer.setScissorTest(true);
        passes.draw(renderer, 'composite', null);
        renderer.setScissorTest(false);
        renderer.setViewport(vp);
        renderer.setClearColor(clear, alpha);
      }
      st.passes += 1;
      st.glow = c.uGlow.value; st.blur = blur;
    } catch (e) {
      failed = true; console.error('[film] passes', e);
      try { renderer.setRenderTarget(null); renderer.setScissorTest(false); } catch (_) { /* gone */ }
    } finally { renderer.info.autoReset = auto; }
    finishStats(t0);
  }
  function finishStats(t0) {
    st.mode = mode; st.postMs = performance.now() - t0; st.band = { ...band }; st.hour = grade.hour;
  }

  const stopHook = opts.hook === false ? null : onFrame('live.film', (dt, now) => begin(now), { order: 1000 });

  const film = {
    ready,
    begin,
    /** Draw one frame with the film look (a page with its own loop and no frame hooks: begin + engine.render). */
    render(now = performance.now()) { begin(now); engine.render(); },
    /** A fixed in-game hour (0..24), or null to follow the game clock. */
    setHour(h) { hour = h === null || h === undefined || !Number.isFinite(+h) ? null : +h; },
    /** The shot type now (the director's cut): CLOSE and INSERT blur the background. */
    setShot(type) { shot = String(type || 'WIDE').toUpperCase(); },
    /** What the haze and the blur measure from (a THREE.Vector3, read each frame), or null for the camera's target. */
    setFocus(v) { focusAt = v && v.isVector3 ? v : null; },
    /** An effect on/off (rules.js EFFECTS), or 'aspect' (2.39 / 2 / 1.85 / 0). */
    set(name, value) {
      if (name === 'aspect') { on.aspect = +value || 0; return; }
      if (EFFECTS.includes(name)) on[name] = !!value;
    },
    get(name) { return name === 'aspect' ? on.aspect : !!on[name]; },
    /** The whole look on/off (off: the plain picture, the normal draw). */
    setEnabled(v) { enabled = !!v; if (!enabled) { pending = 0; freeTargets(); } }, // (off: its targets freed too)
    get enabled() { return enabled; },
    get shot() { return shot; },
    get hour() { return hourNow(); },
    get following() { return hour === null; },
    /** The bars of the last frame in CSS pixels of the canvas ({ top, bottom, height }): room for a subtitle or a chat line. */
    bars() { const pr = renderer.getPixelRatio(); return { top: band.bar / pr, bottom: band.bar / pr, height: band.h / pr }; },
    /** Last frame: mode (off / bars / post), passes drawn after the scene, ms of CPU they took, the band, hour, glow, blur. */
    stats() { return { ...st, backend: webgpu ? 'webgpu' : 'webgl', effects: { ...on }, shot, enabled }; },
    /** Dev only (labs): draw the finished picture into `target` (a render target of the canvas's size) instead of the
     *  canvas, to read it back where a screenshot of the canvas comes out blank (headless WebGPU); null = the canvas. */
    probeInto(target) { probe = target || null; },
    dispose() {
      if (stopHook) stopHook();
      enabled = false; pending = 0;
      if (renderer.getRenderTarget() === sceneRT && sceneRT) renderer.setRenderTarget(null);
      freeTargets();
      if (passes) passes.dispose();
    },
  };
  return film;
}
