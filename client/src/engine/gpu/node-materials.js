/**
 * The classic materials of the game, drawn by WebGPURenderer (WebGPU path only; engine/gpu/gpu-renderer.js).
 *
 * The game keeps building classic materials (kit.js toonMat, MeshBasicMaterial, ShaderMaterial…); WebGPURenderer
 * turns each one into a node material when it first draws it (`renderer.library.fromMaterial`: a fresh node
 * material of the class registered for the classic type, every property copied). Its colours, opacity and maps are
 * read from the classic material every frame (material reference nodes follow the drawn material), so game code
 * that changes a material keeps working. The classes registered here add what the classic path does through GLSL:
 *
 *   - toon (`MeshToonMaterial`): kit.js TAME on the painted colour and SHOULDER on the lit result, as kit.js patches
 *     into ShaderLib.toon;
 *   - every type: the material's own shader hooks (onBeforeCompile), by their TSL twins (looks.js), found from the
 *     names the classic material gives its program (`customProgramCacheKey()`, split on '|') or from
 *     `userData.nodeLook`. A name without a twin is drawn plain (warned once): the look degrades, never breaks;
 *   - `ShaderMaterial`: its twin by `userData.nodeLook` (shader-looks.js); without one it draws nothing.
 *
 * Light units (engine/look.js multiplies lights by π inside the GLSL) are done by the light nodes
 * (gpu-renderer.js), so no material here needs them.
 */
import * as THREE from 'three/webgpu';
import { vec4, float, diffuseColor, materialEmissive, positionLocal } from 'three/tsl';

/**
 * WebGPURenderer refreshes a drawn object's uniforms only when it sees its material change, and it watches the classic
 * material's own properties: not the hook's `{ value }` objects (a clock, `uniforms.fade`). A node on the classic
 * material makes it refresh them every frame (as it does for any node material): set on materials with a twin.
 */
const LIVE = float(0);
const live = m => { if (m._nodeLive !== LIVE) m._nodeLive = LIVE; };
import { tameWhite, shoulderLight } from './tsl-common.js';
import { hookSteps } from './looks.js';
import { shaderTwin } from './shader-looks.js';

const warned = new Set();
function warnOnce(msg) { if (!warned.has(msg)) { warned.add(msg); console.warn('[webgpu] ' + msg); } }

const BASE_HOOK = THREE.Material.prototype.onBeforeCompile;
/** The look names of a classic material (its GLSL hooks): userData.nodeLook, else its own program key, split on '|'. */
export function lookNames(m) {
  if (m.onBeforeCompile === BASE_HOOK) return []; // (a clone: three's clone() leaves the hook out, the look too)
  if (m.userData && typeof m.userData.nodeLook === 'string') return m.userData.nodeLook.split('|').filter(Boolean);
  if (m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey) { warnOnce(`a ${m.type} hook without a name: drawn plain`); return []; }
  return String(m.customProgramCacheKey()).split('|').filter(Boolean);
}

/**
 * Adds the hook twins to a node material class. A step (looks.js) may give:
 *   position(p) → p   the local position (after skinning / instancing), as the GLSL `transformed`
 *   vertex            the clip position, replacing the whole projection
 *   diffuse()         changes diffuseColor in place (after the colour, the map, the vertex colours and TAME)
 *   emissive(e) → e   the self light (GLSL totalEmissiveRadiance after <emissivemap_fragment>)
 *   light(out) → out  light added before the shoulder (another lamp)
 *   output(c) → c     the final vec4 after the shoulder, before the haze (GLSL <opaque_fragment>)
 */
function hooked(Base, toon) {
  return class extends Base {
    setup(builder) {
      const ctx = { builder, material: builder.material, node: this, object: builder.object, toon };
      const { steps, unknown } = hookSteps(lookNames(builder.material), ctx);
      for (const name of unknown) warnOnce(`no WebGPU twin for the shader hook "${name}" (${builder.material.type}): drawn plain`);
      this._steps = steps;
      if (steps.length) live(builder.material);
      for (const s of this._steps) {
        if (s.position) this.positionNode = s.position(this.positionNode || positionLocal);
        if (s.vertex) this.vertexNode = s.vertex;
      }
      return super.setup(builder);
    }
    setupDiffuseColor(builder) {
      super.setupDiffuseColor(builder);
      if (toon) diffuseColor.rgb.assign(tameWhite(diffuseColor.rgb));
      for (const s of this._steps) if (s.diffuse) s.diffuse();
    }
    setupLighting(builder) {
      const em = this._steps.filter(s => s.emissive);
      if (em.length) {
        let e = this.emissiveNode || materialEmissive;
        for (const s of em) e = s.emissive(e);
        this.emissiveNode = e;
      }
      let out = super.setupLighting(builder);
      for (const s of this._steps) if (s.light) out = s.light(out);
      return out;
    }
    setupOutput(builder, outputNode) {
      let o = outputNode;
      if (toon) o = vec4(shoulderLight(o.rgb), o.a);
      for (const s of this._steps) if (s.output) o = s.output(o);
      return super.setupOutput(builder, o);
    }
  };
}

/** The game's toon look (kit.js) as a node material: registered for every classic MeshToonMaterial. */
export class GameToonNodeMaterial extends hooked(THREE.MeshToonNodeMaterial, true) {
  static get type() { return 'GameToonNodeMaterial'; }
}
export class GameBasicNodeMaterial extends hooked(THREE.MeshBasicNodeMaterial, false) {
  static get type() { return 'GameBasicNodeMaterial'; }
}
export class GameLambertNodeMaterial extends hooked(THREE.MeshLambertNodeMaterial, false) {
  static get type() { return 'GameLambertNodeMaterial'; }
}
export class GameStandardNodeMaterial extends hooked(THREE.MeshStandardNodeMaterial, false) {
  static get type() { return 'GameStandardNodeMaterial'; }
}
export class GamePhysicalNodeMaterial extends hooked(THREE.MeshPhysicalNodeMaterial, false) {
  static get type() { return 'GamePhysicalNodeMaterial'; }
}
export class GamePhongNodeMaterial extends hooked(THREE.MeshPhongNodeMaterial, false) {
  static get type() { return 'GamePhongNodeMaterial'; }
}

/**
 * A classic ShaderMaterial (custom GLSL): drawn by its TSL twin (shader-looks.js, by userData.nodeLook), reading the
 * classic material's own `uniforms` every frame. Without a twin it draws nothing (and says so once).
 */
export class GameShaderNodeMaterial extends THREE.NodeMaterial {
  static get type() { return 'GameShaderNodeMaterial'; }
  constructor() { super(); this.lights = false; }
  setup(builder) {
    const m = builder.material, name = m.userData && m.userData.nodeLook;
    const twin = name ? shaderTwin(name, { builder, material: m, node: this, object: builder.object }) : null;
    live(m);
    if (!twin) {
      warnOnce(`no WebGPU twin for a ShaderMaterial${name ? ` "${name}"` : ''}: not drawn`);
      this.vertexNode = vec4(2, 2, 2, 1);
      this.fragmentNode = vec4(0);
    } else {
      if (twin.position) this.positionNode = twin.position;
      if (twin.vertex) this.vertexNode = twin.vertex;
      this.fragmentNode = twin.fragment || vec4(0);
    }
    this.lights = false;
    return super.setup(builder);
  }
}

/** Register the classes on a WebGPURenderer's node library (its own: other renderers are not touched). */
export function installNodeMaterials(renderer) {
  // library.addMaterial() refuses to redefine a type three already maps: set the map itself
  const map = renderer.library.materialNodes;
  if (!(map instanceof Map)) throw new Error('three node library changed: materialNodes');
  map.set('MeshToonMaterial', GameToonNodeMaterial);
  map.set('MeshBasicMaterial', GameBasicNodeMaterial);
  map.set('MeshLambertMaterial', GameLambertNodeMaterial);
  map.set('MeshStandardMaterial', GameStandardNodeMaterial);
  map.set('MeshPhysicalMaterial', GamePhysicalNodeMaterial);
  map.set('MeshPhongMaterial', GamePhongNodeMaterial);
  map.set('ShaderMaterial', GameShaderNodeMaterial);
  map.set('RawShaderMaterial', GameShaderNodeMaterial);
}
