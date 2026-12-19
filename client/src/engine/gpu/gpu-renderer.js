/**
 * The WebGPU renderer of the game (loaded on its own, only when renderer-choice.js says to try it: the classic
 * pages never download three's WebGPU build).
 *
 * `createGpuRenderer()` → { renderer, gpuName } once a WebGPU adapter is granted and the device is up, else null
 * (the caller then uses the classic WebGLRenderer). WebGPURenderer's own WebGL2 backend is never accepted.
 *
 * What makes it draw the classic picture:
 *   - colour management stays off (engine/look.js), linear output, no tone mapping (look.js oldLook);
 *   - the r128 light units of look.js: every light ×π in its node (directional, hemisphere, ambient, point, spot),
 *     and a point light fades as r128 did, pow(1 - d / distance, decay) (look.js getDistanceAttenuation);
 *   - the classic materials drawn by the classes of node-materials.js (toon TAME / SHOULDER, the GLSL hooks' twins);
 *   - `renderer.shadowMap.autoUpdate / needsUpdate` (classic API the engine and the minimap use) forwarded to the
 *     sun's own shadow (WebGPURenderer reads them per light): engine.js calls `bindShadowFlags(renderer, sun)`;
 *   - `info.autoReset` off: the engine resets the counters once a frame (the shadow pass is a render of its own).
 */
import * as THREE from 'three/webgpu';
import { oldLook } from '../look.js';
import { reportIssue } from '../../report-issue.js';
import { r128Falloff } from './tsl-common.js';
import { installNodeMaterials } from './node-materials.js';
import { hookCacheKey } from './looks.js';
import { instancedBufferAttribute } from 'three/tsl';
export { steadyShadow } from './steady-shadow.js';

/* ── r128 light units ──────────────────────────────────────────── */
const PI = Math.PI;
class R128DirectionalLightNode extends THREE.DirectionalLightNode {
  static get type() { return 'R128DirectionalLightNode'; }
  update(frame) { super.update(frame); this.color.multiplyScalar(PI); }
}
class R128AmbientLightNode extends THREE.AmbientLightNode {
  static get type() { return 'R128AmbientLightNode'; }
  update(frame) { super.update(frame); this.color.multiplyScalar(PI); }
}
class R128HemisphereLightNode extends THREE.HemisphereLightNode {
  static get type() { return 'R128HemisphereLightNode'; }
  update(frame) { super.update(frame); this.color.multiplyScalar(PI); this.groundColorNode.value.multiplyScalar(PI); }
}
class R128SpotLightNode extends THREE.SpotLightNode {
  static get type() { return 'R128SpotLightNode'; }
  update(frame) { super.update(frame); this.color.multiplyScalar(PI); }
}
// the point light fades as look.js's r128 falloff (tsl-common.js r128Falloff)
class R128PointLightNode extends THREE.PointLightNode {
  static get type() { return 'R128PointLightNode'; }
  update(frame) { super.update(frame); this.color.multiplyScalar(PI); }
  // (called by three itself: the dead-code pass of 2026-12-13 took it out)
  setupDirect(builder) {
    const v = this.getLightVector(builder);
    return { lightDirection: v.normalize(), lightColor: this.colorNode.mul(r128Falloff(v.length(), this.cutoffDistanceNode, this.decayExponentNode)) };
  }
}
let lightsDone = false;
function installLights() {
  if (lightsDone) return;
  lightsDone = true;
  THREE.DirectionalLight.registerNode(R128DirectionalLightNode);
  THREE.AmbientLight.registerNode(R128AmbientLightNode);
  THREE.HemisphereLight.registerNode(R128HemisphereLightNode);
  THREE.SpotLight.registerNode(R128SpotLightNode);
  THREE.PointLight.registerNode(R128PointLightNode);
}

/**
 * Two classic materials that draw differently but give the same program key to WebGPURenderer would share one
 * pipeline: its key leaves out `defines` (the flair sheen's CUT) and userData (the twin's name). Both are added here.
 */
function widenCacheKey(renderer) {
  const nodes = renderer._nodes;
  if (!nodes || typeof nodes.getCustomProgramCacheKey !== 'function') { console.error('[webgpu] three changed: _nodes.getCustomProgramCacheKey'); return; }
  const base = nodes.getCustomProgramCacheKey.bind(nodes);
  nodes.getCustomProgramCacheKey = (material, scene) => base(material, scene) + hookCacheKey(material);
}

/**
 * One compileAsync at a time: two at once break three's precompilation state (`_precompilationState` null). The game
 * warms effects with `renderer.compile()` (an alias of compileAsync here) while a world precompiles: a call made
 * while another runs waits for it. A call made when none runs starts at once (it reads the scene as it is now).
 */
function serialiseCompiles(renderer) {
  const compile = renderer.compileAsync.bind(renderer);
  let tail = null;
  renderer.compileAsync = (...args) => {
    const run = () => compile(...args);
    const p = tail ? tail.then(run, run) : run();
    const t = tail = p.catch(() => {}).then(() => { if (tail === t) tail = null; });
    return p;
  };
}

/** A fallback / CPU adapter (SwiftShader, llvmpipe…): WebGPU through it is far slower than the classic renderer. */
function softwareAdapter(info) {
  if (!info) return false;
  return !!info.isFallbackAdapter || /swiftshader|llvmpipe|softpipe|lavapipe|software/i.test(adapterName(info));
}

/** The adapter's name as the browser tells it ('' if unknown). */
function adapterName(info) {
  if (!info) return '';
  return [info.vendor, info.architecture, info.description || info.device].filter(Boolean).join(' ').slice(0, 80);
}

/**
 * WebGPURenderer uploads every attribute marked DynamicDrawUsage WHOLE at every draw, changed or not (common/
 * Attributes.js: `version < … || usage === DynamicDrawUsage`); on WebGL the mark is only a hint. The batches mark
 * their 1–3 MB vertex pools so, and set `needsUpdate` with update ranges when they change (WebGL needs that anyway):
 * in a crowd WebGPU sent ~15 MB a frame, and `?gpu=1` ran slower than the classic renderer (2026-12-08). On a WebGPU
 * page the mark reads as StaticDrawUsage: an attribute goes up when its owner says so, only the ranges it names.
 */
function calmDynamicUsage() {
  for (const C of [THREE.BufferAttribute, THREE.InterleavedBuffer]) {
    Object.defineProperty(C.prototype, 'usage', {
      configurable: true,
      get() { return this._usage === THREE.DynamicDrawUsage ? THREE.StaticDrawUsage : (this._usage ?? THREE.StaticDrawUsage); },
      set(v) { this._usage = v; },
    });
  }
}

/**
 * A WebGPURenderer on the WebGPU backend, ready to draw, or null.
 * @param {{ onLost?: (why: string) => void, noSoftware?: boolean }} [o] onLost: the device was taken away after the
 *   start; noSoftware: refuse an adapter that draws on the CPU (the default try: the classic renderer draws there)
 */
export async function createGpuRenderer(o = {}) {
  if (typeof navigator === 'undefined' || !navigator.gpu) return null;
  let adapter = null;
  try { adapter = await navigator.gpu.requestAdapter(); } catch (_) { adapter = null; }
  if (!adapter) return null;
  if (o.noSoftware && softwareAdapter(adapter.info)) return null;
  installLights();
  const renderer = new THREE.WebGPURenderer({ antialias: true });
  oldLook(renderer);
  renderer.info.autoReset = false;
  let started = false;
  renderer.onDeviceLost = info => {
    const why = (info && (info.api + ' ' + (info.message || info.reason || ''))) || 'lost';
    if (started && o.onLost) o.onLost(why);
  };
  try { await renderer.init(); } catch (e) { console.error('[webgpu] init failed', e); try { renderer.dispose(); } catch (_) { /* gone */ } return null; }
  // three falls back to its WebGL2 backend by itself where WebGPU fails: never for the game
  if (!renderer.backend || !renderer.backend.isWebGPUBackend) { try { renderer.dispose(); } catch (_) { /* gone */ } return null; }
  installNodeMaterials(renderer);
  calmDynamicUsage();
  widenCacheKey(renderer);
  serialiseCompiles(renderer);
  started = true;
  const dev = renderer.backend.device;
  // what the GPU refuses (validation, out of memory) is silent on the page: one [client-err] line each kind (report-issue.js sends each distinct text once)
  try { dev.addEventListener('uncapturederror', ev => { const er = ev && ev.error; reportIssue('gpu-error', `${(er && er.constructor && er.constructor.name) || 'GPUError'}: ${(er && er.message) || ''}`.slice(0, 280), ''); }); } catch (_) { /* no event target */ }
  try { dev.lost.then(info => reportIssue('gpu-lost', `${(info && info.reason) || ''} ${(info && info.message) || ''}`.slice(0, 280), '')); } catch (_) { /* no lost promise */ }
  const gpuName = adapterName((dev && dev.adapterInfo) || adapter.info);
  return { renderer, gpuName };
}

/** The classic `renderer.shadowMap.autoUpdate / needsUpdate`, forwarded to `light.shadow` (WebGPURenderer reads those). */
export function bindShadowFlags(renderer, light) {
  const sm = renderer.shadowMap;
  Object.defineProperty(sm, 'autoUpdate', { configurable: true, get: () => light.shadow.autoUpdate, set: v => { light.shadow.autoUpdate = v; } });
  Object.defineProperty(sm, 'needsUpdate', { configurable: true, get: () => light.shadow.needsUpdate, set: v => { light.shadow.needsUpdate = v; } });
}

/**
 * A cloud of points as the WebGPU renderer can draw it (engine.points; ambience.js snow): WebGPU draws a point one
 * pixel wide whatever its size, so each point is one instance of a sprite quad, at the size the classic
 * PointsMaterial gives (pixels, × pixel ratio), reading the same position attribute (its needsUpdate as before).
 */
export function pointsTwin(geo, material) {
  // the same array as a per-instance attribute (geo itself is never drawn here: its owner keeps writing the array)
  const pos = new THREE.InstancedBufferAttribute(geo.attributes.position.array, 3);
  pos.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  // a node material of its own (three sizes a sprite-drawn point only for one): the caller keeps setting its opacity
  const m = new THREE.PointsNodeMaterial();
  for (const k of ['size', 'sizeAttenuation', 'map', 'alphaMap', 'transparent', 'opacity', 'depthWrite', 'depthTest', 'blending', 'fog', 'vertexColors']) m[k] = material[k];
  m.color.copy(material.color);
  m.positionNode = instancedBufferAttribute(pos);
  material.dispose();
  const s = new THREE.Sprite(m);
  s.count = pos.count;
  s.frustumCulled = false;
  return s;
}
