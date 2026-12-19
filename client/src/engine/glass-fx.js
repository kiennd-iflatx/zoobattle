/**
 * Cheap glass refraction (classic WebGLRenderer). three's transmission (MeshPhysicalMaterial.transmission) draws
 * every opaque object again, into a multisampled, mipmapped render target, on every frame a transmissive mesh is in
 * view: the aquarium glass cost ~55 more draw calls a frame, too many for a 2015 iPad.
 *
 * `refractGlass(m)` keeps three's own transmission shading (same chunk, same numbers) but feeds it a copy of the
 * frame instead: when the first such glass is drawn in a render, the opaque scene is already on screen, so the
 * drawing buffer is copied once into a texture (copyTexSubImage2D, no draw call) and every refract glass samples it.
 * The glass is drawn first among the see-through things, as three draws transmissive ones before them, so the copy
 * holds what three's pass held (the opaque scene and the background). The mip level three blends for the glass's
 * roughness is read from the copy's own texels with linear filtering (level 1 of a box-filtered mip chain is a
 * linear tap on level 0 at twice the spacing), so the picture matches without building mips.
 *
 * `?glassfx=0`: three's transmission, as before. Low quality keeps its plain see-through glass (aquarium.js).
 */
import * as THREE from 'three';
import { reportIssue } from '../report-issue.js';

export const GLASS_FX_ON = (() => {
  try { return !/[?&]glassfx=0\b/.test(location.search); } catch (_) { return true; }
})();

const states = new WeakMap(); // renderer -> { tex, map, size, frame }
/** engine.js installed it: only then is glass turned into refract glass (a lab with its own renderer keeps three's). */
let installed = false;
const glassMats = new Set(); // every refract glass made, for setGlassFx

// three's reversePainterSortStable (WebGLRenderLists.js), for everything but the glass
function reversePainter(a, b) {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  if (a.z !== b.z) return b.z - a.z;
  return a.id - b.id;
}
// three's painterSortStable: how it orders transmissive objects among themselves
function painter(a, b) {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  if (a.material.id !== b.material.id) return a.material.id - b.material.id;
  if (a.z !== b.z) return a.z - b.z;
  return a.id - b.id;
}
const isGlass = item => !!(item.material && item.material.userData.refractGlass);
/** Refract glass before every other see-through thing (three draws transmissive objects before transparent ones). */
function transparentSort(a, b) {
  const ga = isGlass(a), gb = isGlass(b);
  if (ga !== gb) return ga ? -1 : 1;
  return ga ? painter(a, b) : reversePainter(a, b);
}

/** Set the renderer up for refract glass: the draw order above and the shared frame copy. Safe to call twice. */
export function installGlassFx(renderer) {
  if (!GLASS_FX_ON || !renderer || states.has(renderer)) return states.get(renderer) || null;
  renderer.setTransparentSort(transparentSort);
  installed = true;
  const tex = new THREE.FramebufferTexture(1, 1);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  const st = { tex, map: { value: tex }, size: { value: new THREE.Vector2(1, 1) }, frame: -1, copies: 0 };
  states.set(renderer, st);
  return st;
}

// RGBA (three has no sized RGB8 storage for a FramebufferTexture): the game's canvas has an alpha channel, so the copy is legal
const _size = new THREE.Vector2();
/** Copy what is drawn so far, once per render call (renderer.info.render.frame counts render calls). */
function grabFrame(renderer) {
  const st = installGlassFx(renderer);
  if (!st) return;
  const frame = renderer.info.render.frame;
  if (st.frame === frame) return;
  st.frame = frame;
  const target = renderer.getRenderTarget();
  if (target) {
    if (target.samples > 0) return; // a multisampled target cannot be copied from: keep the last copy
    _size.set(target.width, target.height);
  } else renderer.getDrawingBufferSize(_size);
  if (st.tex.image.width !== _size.x || st.tex.image.height !== _size.y) {
    st.tex.dispose();
    const tex = new THREE.FramebufferTexture(_size.x, _size.y);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    st.tex = tex; st.map.value = tex;
  }
  st.size.value.copy(_size);
  // The first copy is checked once (getError waits for the GPU): a browser that refuses to copy from its multisampled
  // canvas would leave the glass sampling nothing, so the glass goes back to three's transmission and says so
  const gl = st.copies ? null : renderer.getContext();
  if (gl) gl.getError();
  renderer.copyFramebufferToTexture(st.tex);
  st.copies++;
  if (gl) {
    const err = gl.getError();
    if (err) { setGlassFx(false); reportIssue('glass-fx', 'frame copy failed, back to transmission', String(err)); }
  }
}

// The mip level three asks for (from the roughness) read from level 0: level k is a linear tap at 2^k texel spacing
// (exact for the box-filtered level 1, close above it)
const BICUBIC_FROM = 'vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {';
const BICUBIC_TO = 'vec3 getVolumeTransmissionRay(';
const BICUBIC_LEVEL0 = `vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 size = vec2( textureSize( sampler, 0 ) );
		vec2 fLodSize = size / exp2( floor( lod ) );
		vec2 cLodSize = size / exp2( ceil( lod ) );
		vec4 fSample = bicubic( sampler, uv, vec4( 1.0 / fLodSize, fLodSize ), 0.0 );
		vec4 cSample = bicubic( sampler, uv, vec4( 1.0 / cLodSize, cLodSize ), 0.0 );
		return mix( fSample, cSample, fract( lod ) );
	}

	`;
let parsChunk = null;
function transmissionPars() {
  if (parsChunk) return parsChunk;
  const src = THREE.ShaderChunk.transmission_pars_fragment;
  const a = src.indexOf(BICUBIC_FROM), b = src.indexOf(BICUBIC_TO);
  parsChunk = a >= 0 && b > a ? src.slice(0, a) + BICUBIC_LEVEL0 + src.slice(b) : src;
  return parsChunk;
}

/**
 * Turn a MeshPhysicalMaterial with transmission into refract glass, in place (returned). Without the effect
 * (?glassfx=0), before engine.js installed it (pages with their own renderer) or without transmission it is
 * returned untouched.
 * @param {THREE.MeshPhysicalMaterial} m
 */
export function refractGlass(m) {
  if (!GLASS_FX_ON || !installed || !m || !m.isMeshPhysicalMaterial || !(m.transmission > 0)) return m;
  const amount = m.transmission;
  m.transmission = 0;        // out of three's transmissive list: no transmission pass
  m.userData.refractGlass = true;
  m.userData.transmission = amount;
  m.transparent = true;      // drawn after the opaque scene (the copy holds it), first of the see-through things
  m.defines = Object.assign({}, m.defines, { USE_TRANSMISSION: '' });
  m.onBeforeRender = (renderer) => { if (m.userData.refractGlass) grabFrame(renderer); };
  m.onBeforeCompile = (shader, renderer) => {
    if (!m.userData.refractGlass) return; // switched back to three's transmission (setGlassFx)
    const st = installGlassFx(renderer);
    const u = shader.uniforms;
    // three fills these only for transmission > 0 (WebGLMaterials refreshUniformsPhysical): here they read the material
    u.transmission = { get value() { return m.userData.transmission; } };
    u.thickness = { get value() { return m.thickness; } };
    u.attenuationDistance = { get value() { return m.attenuationDistance; } };
    u.attenuationColor = { get value() { return m.attenuationColor; } };
    u.transmissionSamplerMap = st.map;
    u.transmissionSamplerSize = st.size;
    shader.fragmentShader = shader.fragmentShader.replace('#include <transmission_pars_fragment>', transmissionPars());
  };
  m.customProgramCacheKey = () => (m.userData.refractGlass ? 'refractGlass' : 'transmission');
  m.needsUpdate = true;
  glassMats.add(m);
  return m;
}

/**
 * Switch every refract glass back to three's transmission (false) or to the frame copy (true), live: to compare
 * both on the same frame (console / checks; engine.glassFx).
 */
export function setGlassFx(on) {
  for (const m of glassMats) {
    if (on === !!m.userData.refractGlass) continue;
    m.userData.refractGlass = on;
    m.transmission = on ? 0 : m.userData.transmission;
    if (on) m.defines = Object.assign({}, m.defines, { USE_TRANSMISSION: '' });
    else { const d = Object.assign({}, m.defines); delete d.USE_TRANSMISSION; m.defines = d; }
    m.needsUpdate = true;
  }
}

/** For checks: frame copies made so far (0 when the effect is off). */
export function glassFxStats(renderer) {
  const st = states.get(renderer);
  return st ? { copies: st.copies, w: st.tex.image.width, h: st.tex.image.height } : null;
}
