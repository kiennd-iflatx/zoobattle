import { reportIssue } from '../report-issue.js';
import { useSkinRenderer } from '../game/rigid-skin.js';
import * as THREE from 'three';
import { oldLook } from './look.js';
import { OrbitControls } from './orbit-controls.js'; // three's OrbitControls, fixed to ignore fingers outside the canvas
import { Settings } from '../game/settings.js';
import { gpuWanted, pageGpuFacts, classicUrl, drawStats, noteGpuFailure } from './renderer-choice.js';
import { installShadowCache } from './shadow-cache.js';
import { marginTexels, keepShadowBox } from './shadow-cache-rules.js';
import { installGlassFx, setGlassFx, glassFxStats } from './glass-fx.js';

const HAZE_START = 70; // metres past the camera's target where the haze begins
const BOX_HALF = 25;   // the sun's shadow box: metres each way round the player
const ZOOM = 1.85;     // the camera's zoom: players do not zoom (a seat with a view may pull it back, fitZoom)
/**
 * Camera type (Settings.cameraType): 'ortho' is the look of the reference picture; 'perspective'
 * makes near things larger than far ones. Both keep ZOOM, so HUD scaling that reads camera.zoom still works.
 */
const FOV = 60;        // vertical field of view before ZOOM: 60° / 1.85 ≈ 35° on screen
const DIST = 33;       // metres from the perspective camera to its target: matches the orthographic framing
// The camera's fixed tilt, in radians from straight down (steeper in perspective, so wide screens never see the horizon)
/** Where the camera sits on its orbit: `d` m from `target`, `polar` rad from straight down, turned `yaw` about it. */
function orbitPosition(target, yaw, polar, d) {
  return new THREE.Vector3(
    target.x + d * Math.sin(polar) * Math.sin(yaw),
    target.y + d * Math.cos(polar),
    target.z + d * Math.sin(polar) * Math.cos(yaw));
}
const POLAR = { ortho: 0.97, perspective: 0.9 };

/**
 * The game's engine. `gpu` (createGameEngine): a WebGPURenderer already started by engine/gpu/gpu-renderer.js;
 * without it the classic WebGLRenderer, exactly as before.
 * @param {HTMLElement} stage
 * @param {{ renderer: object, gpuName: string }} [gpu]
 */
function createEngine(stage, gpu = null) {
  let renderer;
  const webgpu = !!(gpu && gpu.renderer);
  if (webgpu) renderer = gpu.renderer;
  else {
    // No preserveDrawingBuffer: whoever reads the canvas (album photo, minimap) does it right
    // after a render, through afterRender() or in the same task
    try { renderer = oldLook(new THREE.WebGLRenderer({ antialias: true })); } catch (e) { return null; }
    // A shader that fails on one device's GPU (old iPad Safari) draws nothing and throws nothing: report it once
    renderer.debug.onShaderError = (gl, program, vs, fs) => {
      const log = s => (s && gl.getShaderInfoLog(s)) || '';
      const msg = `${gl.getProgramInfoLog(program) || ''} ${log(vs)} ${log(fs)}`.trim();
      console.error('THREE shader error', msg);
      reportIssue('shader', msg.slice(0, 280), `${gl.getParameter(gl.RENDERER)} | ${gl.getParameter(gl.VERSION)}`);
    };
  }
  useSkinRenderer(renderer); // (rigid-skin.js: bone textures sent up directly on the classic renderer)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // viền bóng sắc hơn, hợp với ánh sáng chia dải kiểu toon
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdce5ef);
  // Haze in the colour of the sky: far ground fades out instead of ending at an edge
  scene.fog = new THREE.Fog(0xdce5ef, 1, 2);
  const hemi = new THREE.HemisphereLight(0xf6f6ff, 0xe0e0d0, 0.69);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffeed8, 0.5);
  sun.position.set(28, 30, 12);
  sun.castShadow = true;
  // 50×50 m around the player: the camera never shows shadows farther out than that
  Object.assign(sun.shadow.camera, { left: -BOX_HALF, right: BOX_HALF, top: BOX_HALF, bottom: -BOX_HALF, near: 1, far: 120 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  // WebGPURenderer reads the shadow refresh flags per light: the classic renderer.shadowMap ones go to the sun's
  if (webgpu) { gpu.bindShadowFlags(renderer, sun); if (gpu.steadyShadow) gpu.steadyShadow(sun); } // + shadow edges without screen noise (look.js)
  // Classic renderer only (WebGL copies): the still world's shadows drawn only when they change (?shadowcache=0:
  // every frame), the aquarium glass refracting a copy of the frame instead of the scene drawn again (?glassfx=0:
  // three's transmission pass). The WebGPU path has its own glass (behind-the-glass sample) and keeps its shadows.
  const shadowCache = webgpu ? null : installShadowCache(renderer, sun);
  if (!webgpu) installGlassFx(renderer);

  const cameras = {
    ortho: new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400),
    perspective: new THREE.PerspectiveCamera(FOV, 1, 1, 400),
  };
  let kind = cameras[Settings.get('cameraType')] ? Settings.get('cameraType') : 'ortho';
  let camera = cameras[kind];
  let zoom = ZOOM; // the framing now (setZoom)
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minPolarAngle: POLAR[kind], maxPolarAngle: POLAR[kind], enableZoom: false, enablePan: false });
  // camera luôn bám nhân vật (frame()): người chơi chỉ xoay ngang quanh nhân vật; góc nghiêng và zoom cố định, không dời tự do

  function resize() {
    const w = stage.clientWidth || window.innerWidth, h = stage.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    // Narrow (portrait) screens: grow the height only part of the way towards keeping the
    // landscape width, so a phone held upright stays close to the player (a 9:16 phone shows
    // about ±7.5 m across instead of ±15 m) while still showing a little more ahead
    const aspect = w / h, grow = aspect < 1.45 ? Math.min(1.45, Math.pow(1.45 / aspect, 0.4)) : 1;
    if (kind === 'perspective') {
      camera.aspect = aspect;
      camera.fov = 2 * Math.atan(Math.tan(FOV / 2 * Math.PI / 180) * grow) * 180 / Math.PI;
    } else {
      const half = 19 * grow;
      camera.left = -half * aspect; camera.right = half * aspect; camera.top = half; camera.bottom = -half;
    }
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250)); // iOS báo kích thước mới hơi trễ
  // A phone may take the GPU away from a tab in the background (many tabs, low memory): the canvas goes blank until
  // the context comes back. Callers read `contextLost` (the menu shows its still picture meanwhile) and both
  // moments become one log line, so a blank screen on a real device is seen in the server log
  let contextLost = false;
  renderer.domElement.addEventListener('webglcontextlost', e => {
    e.preventDefault(); contextLost = true;
    reportIssue('webgl-lost', 'WebGL context lost', typeof document !== 'undefined' ? document.visibilityState : '');
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => { contextLost = false; reportIssue('webgl-restored', 'WebGL context restored', ''); });
  renderer.domElement.addEventListener('contextmenu', e => e.preventDefault()); // giữ lâu trên canvas không bật menu
  resize();

  function setView(v) {
    camera.position.copy(v.pos); controls.target.copy(v.target);
    // Perspective: the view's framing is set by the camera's distance, not its zoom
    if (kind === 'perspective') camera.position.sub(v.target).setLength(DIST).add(v.target);
    zoom = ZOOM;
    camera.zoom = ZOOM; camera.updateProjectionMatrix(); controls.update();
  }
  /** Frame more or less of the world: ZOOM is the usual view, a smaller number shows more. Perspective moves the camera away instead. */
  function setZoom(z) {
    if (z === zoom) return;
    zoom = z;
    if (kind === 'perspective') camera.position.sub(controls.target).setLength(DIST * ZOOM / z).add(controls.target);
    else { camera.zoom = z; camera.updateProjectionMatrix(); }
  }
  /**
   * The zoom (never closer than `most`, the usual ZOOM by default) that shows a whole circle of radius r
   * round the camera's target, from `below` m under the target to `above` m over it, at any angle the view is turned to.
   */
  function fitZoom(r, below = 0, above = 0, most = ZOOM) {
    const sin = Math.sin(POLAR[kind]), cos = Math.cos(POLAR[kind]);
    const tanV = kind === 'perspective' ? Math.tan(camera.fov / 2 * Math.PI / 180) / ZOOM : 0;
    let z = most;
    for (let i = 0; i < 16; i++) {
      const t = i / 16 * Math.PI * 2, right = Math.abs(r * Math.cos(t)), fwd = r * Math.sin(t);
      for (const y of [-below, above]) {
        const up = Math.abs(fwd * cos + y * sin);
        if (kind === 'perspective') {
          const d = Math.max(right / (tanV * camera.aspect), up / tanV) - (fwd * sin - y * cos);
          if (d > 0) z = Math.min(z, DIST * ZOOM / d);
        } else z = Math.min(z, camera.right / Math.max(right, 1e-6), camera.top / Math.max(up, 1e-6));
      }
    }
    return z;
  }
  /**
   * Put the camera back on its fixed orbit round controls.target (usual distance, tilt and zoom), keeping the
   * horizontal angle. Leaving first-person view needs it even when the kind does not change (a perspective camera
   * left at the player's head sits inside the character), and it always rebuilds the projection.
   */
  let tilt = 0; // radians added to the usual tilt (a low-angle shot, app.viewFocus.tilt)
  /** Lower (or raise, negative) the camera's fixed tilt by `d` radians; 0 gives the usual one back. */
  function setTilt(d) {
    tilt = d;
    controls.minPolarAngle = controls.maxPolarAngle = POLAR[kind] + tilt;
  }
  function resetOrbit() {
    const t = controls.target;
    const yaw = Math.atan2(camera.position.x - t.x, camera.position.z - t.z);
    camera.position.copy(orbitPosition(t, yaw, POLAR[kind], DIST));
    camera.zoom = zoom = ZOOM;
    resize(); // aspect / fov / frustum + updateProjectionMatrix for the camera now in use
    controls.update();
  }
  /** Swap camera kind in place, keeping the horizontal angle and the point looked at. */
  function setCameraType(next) {
    if (!cameras[next] || next === kind) return;
    cameras[next].position.copy(camera.position); // its place decides the angle kept
    kind = next; camera = cameras[kind];
    controls.object = camera;
    controls.minPolarAngle = controls.maxPolarAngle = POLAR[kind] + tilt;
    resetOrbit();
  }
  Settings.on(key => { if (key === 'cameraType') setCameraType(Settings.get('cameraType')); });
  /**
   * How far from the camera's target the screen's corners reach on the ground, in metres (capped):
   * the radius inside which things can be on screen. Works for both camera kinds.
   */
  const _o = new THREE.Vector3(), _d = new THREE.Vector3();
  function groundRadius() {
    let r = 0;
    for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      _o.set(nx, ny, -1).unproject(camera); _d.set(nx, ny, 1).unproject(camera).sub(_o).normalize();
      if (_d.y >= -1e-4) { r = 150; break; }                // this corner looks at the sky
      _o.addScaledVector(_d, -_o.y / _d.y);                 // where the corner ray meets the ground
      r = Math.max(r, Math.hypot(_o.x - controls.target.x, _o.z - controls.target.z));
    }
    return Math.min(r, 150);
  }
  /** Where the sun (or moon) sits relative to the point it lights; the day cycle moves it. */
  const sunOffset = new THREE.Vector3(28, 30, 12);
  /**
   * Keep the shadow frustum on a point: the online map is larger than it can cover. The box moves in
   * whole shadow-map texels along the light's own axes: slid by a fraction of a texel, every shadow edge
   * is rasterised a little differently each frame, so shadows (the fine fence lattices most) shimmer
   * while the player walks. Snapped, a shadow stays put on the ground.
   */
  const _lx = new THREE.Vector3(), _ly = new THREE.Vector3(), _lz = new THREE.Vector3(), _c = new THREE.Vector3();
  // With the shadow cache the box stays put while the player walks within its margin (the box is that much larger):
  // the still shadows are drawn again only when it steps (shadow-cache.js)
  const _boxAt = new THREE.Vector3(), _boxSun = new THREE.Vector3(), _axes = [_lx, _ly, _lz];
  let boxKept = false;
  /**
   * The shadow box round a height other than the ground (null = the ground, as usual): a game played high
   * above the zoo (Đua Mây) casts only what is up there, `depth` metres along the sun each way, so the
   * shadow pass does not draw the zoo far below again.
   */
  let shadowY = 0, shadowDepth = 0;
  function setShadowFocus(y, depth) {
    const on = typeof y === 'number' && depth > 0;
    const was = shadowDepth;
    shadowY = on ? y : 0; shadowDepth = on ? depth : 0;
    if (shadowDepth === was) return;
    const box = sun.shadow.camera, d = sunOffset.length();
    if (shadowDepth) { box.near = Math.max(0.5, d - shadowDepth); box.far = d + shadowDepth; } else { box.near = 1; box.far = 120; }
    box.updateProjectionMatrix();
  }
  function followSun(x, z) {
    const box = sun.shadow.camera, texel = (box.right - box.left) / sun.shadow.mapSize.x;
    _lz.copy(sunOffset).normalize();
    _lx.set(0, 1, 0).cross(_lz); // the shadow camera's right axis (its up is world up, as in lookAt)
    _c.set(x, shadowY, z);
    if (_lx.lengthSq() > 1e-8 && texel > 0) {
      _lx.normalize(); _ly.copy(_lz).cross(_lx);
      const u = Math.round(_c.dot(_lx) / texel) * texel, v = Math.round(_c.dot(_ly) / texel) * texel, w = _c.dot(_lz);
      _c.copy(_lx).multiplyScalar(u).addScaledVector(_ly, v).addScaledVector(_lz, w);
      if (shadowCache) {
        if (keepShadowBox(boxKept ? _boxAt : null, _c, _axes, _boxSun.equals(sunOffset), shadowCache.margin)) _c.copy(_boxAt);
        else _boxAt.copy(_c);
        _boxSun.copy(sunOffset); boxKept = true;
      }
    }
    sun.position.copy(_c).add(sunOffset);
    sun.target.position.copy(_c);
  }

  /* Graphics quality (Settings.quality): pixel ratio, shadow map size, shadow refresh rate */
  let shadowEvery = 1, frameNo = 0, qualityFar = null, farLimit = null, fpvView = null;
  function applyQuality() {
    const q = Settings.qualityProfile();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    const size = q.shadows;
    // Thấp: no shadow pass at all; every material picks its program again once (with or without shadows)
    const on = size > 0;
    if (renderer.shadowMap.enabled !== on) {
      renderer.shadowMap.enabled = on; sun.castShadow = !!on;
      scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    }
    qualityFar = q.viewFar || null;
    applyFar();
    // With the shadow cache the box lags the player by up to its margin: as many texels more each side, same texel size
    const extra = on && shadowCache ? marginTexels(size, BOX_HALF, shadowCache.margin) : 0;
    const half = BOX_HALF + extra * (2 * BOX_HALF / (size || 1)), box = sun.shadow.camera;
    if (box.right !== half) {
      Object.assign(box, { left: -half, right: half, top: half, bottom: -half });
      box.updateProjectionMatrix();
    }
    if (on && sun.shadow.mapSize.x !== size + 2 * extra) {
      sun.shadow.mapSize.set(size + 2 * extra, size + 2 * extra);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    shadowEvery = q.shadowEvery;
    renderer.shadowMap.autoUpdate = shadowEvery === 1;
    renderer.shadowMap.needsUpdate = true;
    resize();
  }
  applyQuality();
  Settings.on(key => { if (key === 'quality') applyQuality(); });

  /** Callbacks run once, right after the next render, while the drawing buffer is still valid. */
  const afterRenderQueue = [];
  function afterRender(fn) { afterRenderQueue.push(fn); }
  /**
   * A nearer far plane for the perspective camera (metres, null = the usual 400): a game seen from high up
   * (Đua Mây) on a weak screen draws only what is near, and the haze closes in before the cut.
   */
  // a game's own limit first, else the graphics level's (Thấp: 150 m), else 400
  function farCut() { return fpvView ? fpvView.far : (farLimit || qualityFar); }
  function applyFar() {
    cameras.perspective.near = fpvView ? fpvView.near : 1;
    if (fpvView) cameras.perspective.zoom = fpvView.zoom; // the chase view's own lens (resetOrbit gives ZOOM back on leaving)
    cameras.perspective.far = farCut() || 400;
    cameras.perspective.updateProjectionMatrix();
  }
  /**
   * First-person view's own seeing distance (game/fpv-sky.js fpvView(), game-data fpv): { near, zoom, far, fogNear, fogFar }
   * in metres; the chase view's near plane and lens, a far plane and a haze
   * that close in so a camera that sees far costs no more than the usual one. null gives the usual ones back.
   */
  function setFpvView(v) { fpvView = v || null; applyFar(); }
  function setFarLimit(m) {
    farLimit = m > 0 ? m : null;
    applyFar();
  }
  /**
   * WebGPU only: make every pipeline the scene needs now, in the background (called when a world is built), so
   * nothing stalls the first time it shows. Frames wait for it, 5 s at most (the last frame stays). Classic: nothing.
   */
  let compiling = 0, drawnSize = ''; // drawnSize: the canvas size (px) of the last frame really drawn
  function precompile() {
    if (!webgpu) return Promise.resolve();
    compiling = performance.now() + 5000;
    const done = () => { compiling = 0; };
    return renderer.compileAsync(scene, camera).then(done, e => { console.error('[webgpu] precompile', e); reportIssue('precompile', `${(e && e.message) || e}`.slice(0, 280), (e && e.stack) || ''); done(); });
  }
  /** One line naming the GPU and its API, for issue reports (the classic one as before). */
  function gpuInfo() {
    if (webgpu) return `WebGPU | ${gpu.gpuName || '?'}`;
    const gl = renderer.getContext();
    return `${gl.getParameter(gl.RENDERER)} | ${gl.getParameter(gl.VERSION)}`;
  }
  /**
   * A screen that covers the world (the wardrobe) draws itself on the game's canvas instead of it: `fn(renderer)` runs
   * every frame in place of the world's draw; null gives the canvas back.
   */
  let cover = null;
  function drawInstead(fn) { cover = fn || null; }
  /** A screen that shows the world round it (the wardrobe's figure in its hole): `fn(renderer)` runs after the world's draw, every frame; null stops it. */
  let over = null;
  function drawOver(fn) { over = fn || null; }
  /** The haze starts well behind what the camera looks at and is complete before the far plane. */
  function render() {
    if (cover) {
      if (webgpu) renderer.info.reset();
      try { cover(renderer); } catch (e) { cover = null; console.error(e); }
      return;
    }
    if (scene.fog) {
      const d = camera.position.distanceTo(controls.target);
      if (fpvView && camera === cameras.perspective) { scene.fog.near = fpvView.fogNear; scene.fog.far = fpvView.fogFar; }
      else if (farCut() && camera === cameras.perspective) {
        scene.fog.near = Math.min(d + HAZE_START, farCut() * 0.6); scene.fog.far = farCut() - 4;
      } else { scene.fog.near = d + HAZE_START; scene.fog.far = Math.max(d + HAZE_START + 60, camera.far - 10); }
    }
    if (shadowEvery > 1 && (++frameNo % shadowEvery) === 0) renderer.shadowMap.needsUpdate = true;
    if (webgpu) {
      // pipelines still being made (precompile): the last frame stays on screen rather than stalling on each one,
      // unless the canvas changed size since it (resize, pixel ratio step): that clears the buffer, nothing is left to keep
      const cv = renderer.domElement, sized = cv.width + 'x' + cv.height;
      if (compiling && performance.now() < compiling) { if (sized === drawnSize) return; } // (a resize mid-compile draws this frame, the compile keeps going)
      else compiling = 0;
      drawnSize = sized;
      renderer.info.reset(); // counts every pass of this frame (shadow included), as the classic renderer does
    }
    try { renderer.render(scene, camera); } catch (e) { reportIssue('render-err', `${webgpu ? 'webgpu' : 'webgl'} ${(e && e.message) || e}`.slice(0, 280), (e && e.stack) || ''); throw e; }
    if (over) { try { over(renderer); } catch (e) { over = null; console.error(e); } }
    while (afterRenderQueue.length) {
      const fn = afterRenderQueue.shift();
      try { fn(renderer.domElement); } catch (e) { console.error(e); }
    }
  }
  return {
    renderer, scene, controls, hemi, sun, sunOffset, setView, setZoom, setTilt, fitZoom, groundRadius, followSun, render, drawInstead, drawOver, afterRender,
    /** 'webgpu' (WebGPURenderer on WebGPU) or 'webgl' (the classic renderer). */
    backend: webgpu ? 'webgpu' : 'webgl',
    /** The GPU's name ('' = ask the WebGL context: perf-beacon.js gpuOf). */
    gpuName: webgpu ? gpu.gpuName || '' : '',
    gpuInfo, precompile,
    /** WebGPU only: a cloud of points drawn at its size (gpu-renderer.js pointsTwin); classic: undefined (THREE.Points as always). */
    points: webgpu ? gpu.pointsTwin : undefined,
    /** Draw calls and triangles of the last frame, for either renderer (renderer-choice.js drawStats). */
    drawStats: () => drawStats(renderer),
    /** The active camera: changes with Settings.cameraType, so read it each time instead of keeping it. */
    get camera() { return camera; },
    /** The browser took the WebGL context away (see the listener above) and has not given it back yet. */
    get contextLost() { return contextLost; },
    /** Current camera kind ('ortho'|'perspective') + a way to swap it WITHOUT touching Settings
     *  (first-person view forces 'perspective' temporarily, then restores the player's choice). */
    get cameraKind() { return kind; },
    setCameraType, resetOrbit, setFarLimit, setFpvView, setShadowFocus,
    /** The static shadow cache (null with ?shadowcache=0): stats(), `enabled` to compare on one frame. */
    shadowCache,
    /** The aquarium glass's frame copy (engine/glass-fx.js): set(false) = three's transmission, to compare. */
    glassFx: { set: setGlassFx, stats: () => glassFxStats(renderer) },
    /** The usual zoom, and the one now (setZoom). */
    baseZoom: ZOOM,
    /** The perspective camera's usual distance (m) and angle from straight down (rad), before zoom and tilt:
     *  a game that frames its own shot (Đua Mây's chase camera) turns metres into `closer` and `tilt` with them. */
    orbitBase: { dist: DIST, polar: POLAR.perspective },
    get zoom() { return zoom; },
    get tilt() { return tilt; },
  };
}

/**
 * The game's engine with the renderer this device should use (engine/renderer-choice.js): WebGPU where the browser
 * has it and grants an adapter (three's WebGPU build is downloaded only then), else the classic one at once. A failed WebGPU start, or a
 * WebGPU device lost while playing, never falls to WebGPURenderer's WebGL2 backend: the page comes back on the
 * classic renderer (reloaded with ?gpu=0 when it was already drawing), and the default stays classic on that browser
 * for a while (renderer-choice.js noteGpuFailure).
 */
async function createGameEngine(stage) {
  const choice = gpuWanted(pageGpuFacts());
  if (!choice.want) return createEngine(stage);
  try {
    const mod = await import('./gpu/gpu-renderer.js');
    const made = await mod.createGpuRenderer({
      // the default try refuses an adapter that draws on the CPU (the classic renderer is the known path there)
      noSoftware: choice.why === 'default',
      onLost(why) {
        noteGpuFailure();
        reportIssue('webgpu-lost', `WebGPU device lost: ${why}`.slice(0, 200), typeof document !== 'undefined' ? document.visibilityState : '');
        location.replace(classicUrl(location.href));
      },
    });
    if (made) {
      const engine = createEngine(stage, { ...made, bindShadowFlags: mod.bindShadowFlags, steadyShadow: mod.steadyShadow, pointsTwin: mod.pointsTwin });
      if (engine) return engine;
    }
    noteGpuFailure();
    reportIssue('webgpu-start', 'WebGPU not started: classic renderer', choice.why);
  } catch (e) {
    console.error('[webgpu] start failed', e);
    noteGpuFailure();
    reportIssue('webgpu-start', `WebGPU start failed: ${(e && e.message) || e}`.slice(0, 200), choice.why);
  }
  return createEngine(stage);
}

export { createEngine, createGameEngine, orbitPosition };
