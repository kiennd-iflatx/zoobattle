/**
 * The film look's passes for the classic renderer (GLSL ShaderMaterials). Each one has its WebGPU twin under the same
 * name in ./passes-gpu.js (`TWINS`), reading the very same `{ value }` uniforms (render.md, WebGPU: "same names, same
 * numbers"); a change here needs the same change there (__tests__/live-film.test.js checks the names match).
 *
 *   filmComposite  the one full pass: background blur mix, lamp glow, haze, grade, vignette, grain, into the bars' band
 *   filmBright     half resolution: the band of the scene, its bright parts only (uThresh; < 0 = everything, the blur's copy)
 *   filmBlur       a 9-tap Gaussian along uDir (two of them, across and down, make one soft blur)
 */
import * as THREE from 'three';

/** The uniforms every pass reads (one object of `{ value }` per name, shared with the WebGPU twins). */
export function makeUniforms() {
  const v3 = (x, y, z) => ({ value: new THREE.Vector3(x, y, z) });
  return {
    composite: {
      tScene: { value: null }, tDepth: { value: null }, tGlow: { value: null }, tBlur: { value: null },
      uBandV: { value: new THREE.Vector2(0, 1) }, uRes: { value: new THREE.Vector2(1, 1) },
      uGain: v3(1, 1, 1), uLift: v3(0, 0, 0), uGamma: { value: 1 }, uSat: { value: 1 }, uContrast: { value: 0 },
      uVignette: { value: 0 },
      uHaze: v3(1, 1, 1), uHazeMax: { value: 0 }, uHazeFar: { value: 30 },
      uFocus: { value: 10 }, uNear: { value: 1 }, uFar: { value: 400 }, uOrtho: { value: 0 },
      uGlow: { value: 0 },
      uBlur: { value: 0 }, uBlurFrom: { value: 1.2 }, uBlurFull: { value: 7 },
      uGrain: { value: 0 }, uGrainSeed: { value: 0 }, uGrainCell: { value: 1 },
    },
    bright: { tScene: { value: null }, uBandV: { value: new THREE.Vector2(0, 1) }, uThresh: { value: 0.8 }, uKnee: { value: 0.15 }, uTexel: { value: new THREE.Vector2(1, 1) } },
    copy: { tScene: { value: null }, uBandV: { value: new THREE.Vector2(0, 1) }, uThresh: { value: -1 }, uKnee: { value: 0.15 }, uTexel: { value: new THREE.Vector2(1, 1) } },
    glowX: { tSrc: { value: null }, uDir: { value: new THREE.Vector2(1, 0) } },
    glowY: { tSrc: { value: null }, uDir: { value: new THREE.Vector2(0, 1) } },
    blurX: { tSrc: { value: null }, uDir: { value: new THREE.Vector2(1, 0) } },
    blurY: { tSrc: { value: null }, uDir: { value: new THREE.Vector2(0, 1) } },
  };
}

const VS = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const COMPOSITE_FS = /* glsl */`
#include <packing>
uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tGlow; uniform sampler2D tBlur;
uniform vec2 uBandV; uniform vec2 uRes;
uniform vec3 uGain; uniform vec3 uLift; uniform float uGamma; uniform float uSat; uniform float uContrast;
uniform float uVignette;
uniform vec3 uHaze; uniform float uHazeMax; uniform float uHazeFar;
uniform float uFocus; uniform float uNear; uniform float uFar; uniform float uOrtho;
uniform float uGlow; uniform float uBlur; uniform float uBlurFrom; uniform float uBlurFull;
uniform float uGrain; uniform float uGrainSeed; uniform float uGrainCell;
varying vec2 vUv;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec2 st = vec2(vUv.x, mix(uBandV.x, uBandV.y, vUv.y));
  vec3 c = texture2D(tScene, st).rgb;
  float d = texture2D(tDepth, st).x;
  float vz = uOrtho > 0.5 ? orthographicDepthToViewZ(d, uNear, uFar) : perspectiveDepthToViewZ(d, uNear, uFar);
  float dist = d >= 0.99999 ? 1e5 : -vz;
  float behind = dist - uFocus;
  // background blur (CLOSE / INSERT): what is behind the subject, from the half-resolution blurred copy
  float coc = uBlur * smoothstep(uBlurFrom, uBlurFull, behind);
  c = mix(c, texture2D(tBlur, vUv).rgb, coc);
  // lamps and windows glowing at night (half-resolution bright parts, blurred), round the light, not on it: the lamp keeps its own colour
  float room = 1.0 - min(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1.0);
  c += texture2D(tGlow, vUv).rgb * uGlow * room * room;
  // thin haze behind the subject, tinted by the hour
  float hz = uHazeMax * (1.0 - exp2(-max(0.0, behind) / max(1.0, uHazeFar)));
  c = mix(c, uHaze, hz);
  // grade: white balance, lift of the shadows, mid-tones, saturation, a gentle S-curve
  c = max(c * uGain, 0.0);
  c += uLift * (1.0 - min(c, 1.0));
  c = pow(max(c, 0.0), vec3(1.0 / uGamma));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = clamp(vec3(l) + (c - vec3(l)) * uSat, 0.0, 1.0);
  c += (c * c * (3.0 - 2.0 * c) - c) * uContrast;
  // vignette: the corners a little darker
  vec2 q = (vUv - 0.5) * 2.0;
  float r = length(q) * 0.70710678;
  c *= 1.0 - uVignette * smoothstep(0.42, 1.05, r) * smoothstep(0.42, 1.05, r);
  // grain: a cell pattern that changes 24 times a second, mostly in the mid-tones, on the brightness only
  vec2 cell = floor(vUv * uRes / uGrainCell);
  float n = hash12(cell + vec2(uGrainSeed * 17.13, uGrainSeed * 31.71)) - 0.5;
  float lm = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += n * uGrain * 2.0 * (0.35 + 2.6 * lm * (1.0 - lm));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

// The band of the scene at half resolution: four taps (a box), the bright part over uThresh with a soft knee
export const BRIGHT_FS = /* glsl */`
uniform sampler2D tScene; uniform vec2 uBandV; uniform float uThresh; uniform float uKnee; uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 st = vec2(vUv.x, mix(uBandV.x, uBandV.y, vUv.y));
  vec3 c = 0.25 * (texture2D(tScene, st + vec2(-uTexel.x, -uTexel.y)).rgb + texture2D(tScene, st + vec2(uTexel.x, -uTexel.y)).rgb
    + texture2D(tScene, st + vec2(-uTexel.x, uTexel.y)).rgb + texture2D(tScene, st + vec2(uTexel.x, uTexel.y)).rgb);
  float m = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(uThresh, uThresh + uKnee, m), 1.0);
}`;

// 9-tap Gaussian in 5 linear taps
export const BLUR_FS = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270;
  c += (texture2D(tSrc, vUv + uDir * 1.3846154).rgb + texture2D(tSrc, vUv - uDir * 1.3846154).rgb) * 0.3162162;
  c += (texture2D(tSrc, vUv + uDir * 3.2307692).rgb + texture2D(tSrc, vUv - uDir * 3.2307692).rgb) * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;

/** The GLSL passes by name (their twins: passes-gpu.js TWINS, same names). */
export const PASSES = { filmComposite: COMPOSITE_FS, filmBright: BRIGHT_FS, filmBlur: BLUR_FS };

function mat(name, uniforms) {
  const m = new THREE.ShaderMaterial({ name, uniforms, vertexShader: VS, fragmentShader: PASSES[name], depthTest: false, depthWrite: false });
  m.userData.nodeLook = name; // (the WebGPU path draws passes-gpu.js's twin of the same name, never this material)
  return m;
}

/**
 * The classic renderer's passes: `draw(name, target)` runs one pass (a full-screen triangle) into `target` (null = the
 * canvas, in the viewport set by the caller). `dispose()` frees the materials and the triangle.
 */
export function createGlPasses(U) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const tri = new THREE.Mesh(geo, null);
  tri.frustumCulled = false;
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(tri);
  const mats = {
    composite: mat('filmComposite', U.composite), bright: mat('filmBright', U.bright), copy: mat('filmBright', U.copy),
    glowX: mat('filmBlur', U.glowX), glowY: mat('filmBlur', U.glowY), blurX: mat('filmBlur', U.blurX), blurY: mat('filmBlur', U.blurY),
  };
  return {
    draw(renderer, key, target) {
      tri.material = mats[key];
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
    },
    dispose() { geo.dispose(); for (const m of Object.values(mats)) m.dispose(); },
  };
}
