/**
 * Static shadow cache (classic WebGLRenderer). The sun's shadow map was drawn again every frame with every caster,
 * the still world included (the shadow-only meshes kit.js bakeStatic and world-chunks make, one per cell / area):
 * on a 2015 iPad each draw call costs ~0.06 ms of CPU.
 *
 * Here those still casters live on their own layer (STATIC_LAYER, not layer 0: the main pass never draws them
 * either) and are drawn into the shadow map only when their picture changes: the box moved (followSun keeps it
 * still while the player stays within BOX_MARGIN_M, the box being that much larger with as many more texels, so
 * a texel is the same size and the shadows are the same), the sun turned, the map was made again (quality), or a
 * still caster came, went, was shown or hidden (a home build edit, a world loaded). That depth is copied aside
 * (one blit, no draw call); every other frame the shadow pass starts from the copy instead of a clear and draws
 * only the casters that move (people, animals, Linh Thú, effects, unmerged props) on top.
 *
 * `?shadowcache=0`: the old way (every caster every frame).
 */
import { STATIC_LAYER, BOX_MARGIN_M, staticShadowStale, casterSignature } from './shadow-cache-rules.js';
import { reportIssue } from '../report-issue.js';
import { onWorldLeave } from './world-leave.js';

export const SHADOW_CACHE_ON = (() => {
  try { return !/[?&]shadowcache=0\b/.test(location.search); } catch (_) { return true; }
})();

const STATIC_BIT = 1 << STATIC_LAYER;
/** Still shadow casters, in the order they came (their signature depends on it). */
const statics = new Set();
/** Those of them the main pass draws too (a still mesh bakeStatic could not merge): on layers 0 and STATIC_LAYER. */
const visibleStatics = new Set();
/** A renderer of this page draws them through the cache (a page with its own renderer, a lab, leaves them on layer 0). */
let installed = false;
/** Renders a caster may stay out of every scene before it leaves the registry (a world thrown away). */
const DETACHED_RENDERS = 120;

function toStaticLayer(m) {
  if (visibleStatics.has(m)) m.layers.enable(STATIC_LAYER); else m.layers.set(STATIC_LAYER);
}
/** Back to an ordinary caster (layer 0 only), drawn every frame as before. */
function forget(m) {
  statics.delete(m); visibleStatics.delete(m);
  m.layers.set(0);
  // the geometry may outlive the mesh (a cached or merged one other worlds draw): its dispose listener would keep this
  // mesh, and through its parents the whole world it stood in, for as long as the geometry lives
  const gone = m.userData._staticGone;
  if (gone) { m.geometry.removeEventListener('dispose', gone); m.userData._staticGone = null; }
}

/**
 * A world is thrown away (world-leave.js): the still casters standing under `root` leave the registry now, not after
 * DETACHED_RENDERS renders (a renderer without this cache, WebGPU, never renders them through here at all).
 */
export function releaseStaticsUnder(root) {
  if (!root) return 0;
  let n = 0;
  for (const m of [...statics]) {
    for (let o = m; o; o = o.parent) if (o === root) { forget(m); n++; break; }
  }
  return n;
}
onWorldLeave(releaseStaticsUnder);
/** Registered still casters (labs, the QA leak check). */
export const staticCasterCount = () => statics.size;

/**
 * Mark a shadow caster of the still world that never moves. A shadow-only mesh (kit.js bakeStatic, world-chunks)
 * moves to the static layer: only the static shadow pass draws it. A `visible` one (a still mesh the main pass draws)
 * joins the static layer too and is left out of the moving casters' pass. Either leaves the registry when its
 * geometry is disposed or when it has been out of every scene for a while. Nothing changes with ?shadowcache=0.
 */
export function staticShadowCaster(mesh, visible = false) {
  if (!SHADOW_CACHE_ON || statics.has(mesh)) return mesh;
  if (visible) visibleStatics.add(mesh);
  statics.add(mesh);
  if (installed) toStaticLayer(mesh);
  const g = mesh.geometry;
  const gone = () => { g.removeEventListener('dispose', gone); if (statics.has(mesh)) forget(mesh); };
  g.addEventListener('dispose', gone);
  mesh.userData._staticGone = gone;
  return mesh;
}

/** The still casters drawn in `scene` now: attached to it, casting, with every parent visible. */
function* shownIn(scene) {
  for (const m of statics) {
    let o = m, shown = m.castShadow;
    for (; o; o = o.parent) { if (!o.visible) shown = false; if (o === scene) break; }
    if (!o) {
      // out of this scene: a world being built, or thrown away (then it must not be kept alive here)
      const d = (m.userData._shadowOut || 0) + 1;
      m.userData._shadowOut = d;
      if (d > DETACHED_RENDERS) forget(m);
      continue;
    }
    m.userData._shadowOut = 0;
    if (shown) yield m;
  }
}

/**
 * Wrap the renderer's shadow pass for `sun`. Returns null with ?shadowcache=0, else
 * { margin, place(centre, axes), stats() }: engine.js grows the box by `margin` metres and asks `place` each
 * frame where the box goes.
 */
export function installShadowCache(renderer, sun) {
  if (!SHADOW_CACHE_ON) return null;
  installed = true;
  for (const m of statics) toStaticLayer(m);
  const sm = renderer.shadowMap, orig = sm.render, gl = renderer.getContext(), state = renderer.state;
  const realClear = renderer.clear;
  let cached = null;           // StaticShadowState of the depth in `copy`
  let copy = null;             // { fb, rb, w, h }: the still depth, kept aside
  let mode = 'restore';        // what the dynamic pass does instead of clearing: 'save' (keep what is there, copy it aside) | 'restore'
  let shadowFb = null;
  const muted = [];
  let checked = false, broken = false; // the first blit checked; it failed (the cache stays off)
  const counts = { statics: 0, frames: 0, reasons: {} };

  const lost = () => { copy = null; cached = null; };
  renderer.domElement.addEventListener('webglcontextlost', lost);
  renderer.domElement.addEventListener('webglcontextrestored', lost);

  function ensureCopy(w, h) {
    if (copy && copy.w === w && copy.h === h) return copy;
    if (copy) { gl.deleteFramebuffer(copy.fb); gl.deleteRenderbuffer(copy.rb); }
    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); // the shadow map's DepthTexture (UnsignedIntType)
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    const fb = gl.createFramebuffer();
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb);
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, shadowFb);
    return (copy = { fb, rb, w, h });
  }
  function blitDepth(from, to, w, h) {
    state.setScissorTest(false);
    state.buffers.depth.setMask(true);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  }
  // Called by WebGLShadowMap right after it binds the shadow map (in place of renderer.clear)
  function startFromCopy() {
    const map = sun.shadow.map, w = map.width, h = map.height;
    // The first copy is checked once (getError waits for the GPU): a browser that will not blit this depth format
    // turns the cache off for good, and says so, rather than show stale shadows
    if (!checked) gl.getError();
    if (mode === 'save') {
      const c = ensureCopy(w, h);
      blitDepth(shadowFb, c.fb, w, h);
    } else blitDepth(copy.fb, shadowFb, w, h);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, shadowFb);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    if (!checked) {
      checked = true;
      const err = gl.getError();
      if (err) { broken = true; cached = null; reportIssue('shadow-cache', 'depth blit failed, cache off', String(err)); }
    }
  }

  function stateNow(scene) {
    const s = sun.shadow, c = s.camera, l = sun.matrixWorld.elements, t = sun.target.matrixWorld.elements;
    return {
      map: s.map, w: s.mapSize.x, h: s.mapSize.y,
      box: [c.left, c.right, c.top, c.bottom, c.near, c.far],
      light: [l[12], l[13], l[14]], target: [t[12], t[13], t[14]],
      sig: casterSignature(shownIn(scene)),
    };
  }

  const api = {
    margin: BOX_MARGIN_M,
    /** false: every caster every frame (as ?shadowcache=0 draws, the box margin kept), to compare on one frame. */
    enabled: true,
    /** For the perf overlay / checks: static redraws, frames, why the still shadows were drawn again. */
    stats: () => ({ ...counts, reasons: { ...counts.reasons }, casters: statics.size }),
    /** Draw the still shadows again on the next frame. */
    invalidate() { cached = null; },
  };

  sm.render = function (lights, scene, camera) {
    if (!this.enabled || (this.autoUpdate === false && this.needsUpdate === false) || !lights.length) return orig.call(this, lights, scene, camera);
    const shadow = sun.shadow, cam = shadow.camera;
    if (!api.enabled || broken || lights.length !== 1 || lights[0] !== sun || !gl.blitFramebuffer) {
      // Not the case this cache is for: draw everything, still casters included
      const masks = lights.map(l => l.shadow && l.shadow.camera.layers.mask);
      for (const l of lights) if (l.shadow) l.shadow.camera.layers.mask = camera.layers.mask | STATIC_BIT;
      try { return orig.call(this, lights, scene, camera); } finally { lights.forEach((l, i) => { if (l.shadow) l.shadow.camera.layers.mask = masks[i]; }); }
    }
    const again = this.needsUpdate;
    const now = stateNow(scene);
    const why = (copy && shadow.map) ? staticShadowStale(cached, now) : 'first';
    try {
      if (why) {
        // 1. the still casters alone, on a cleared map
        cam.layers.set(STATIC_LAYER);
        orig.call(this, lights, scene, camera);
        cached = stateNow(scene); // the map may have been made just now
        mode = 'save';
        counts.statics++; counts.reasons[why] = (counts.reasons[why] || 0) + 1;
      } else mode = 'restore';
      // 2. the moving casters on top (layer 0: the shadow-only still ones are left out, the visible ones stop casting)
      cam.layers.mask = camera.layers.mask & ~STATIC_BIT || 1;
      for (const m of visibleStatics) if (m.castShadow) { m.castShadow = false; muted.push(m); }
      shadowFb = renderer.properties.get(shadow.map).__webglFramebuffer;
      if (!shadowFb) { mode = 'none'; }
      if (again) this.needsUpdate = true;
      renderer.clear = mode === 'none' ? realClear : startFromCopy;
      orig.call(this, lights, scene, camera);
      counts.frames++;
    } finally {
      renderer.clear = realClear;
      cam.layers.set(0);
      for (const m of muted) m.castShadow = true;
      muted.length = 0;
    }
    if (mode === 'none') cached = null;
  };

  return api;
}
