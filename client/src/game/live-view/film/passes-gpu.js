/**
 * The WebGPU twins of ./passes-gl.js (render.md, WebGPU: every shader has its TSL twin; same names, same numbers). Each
 * twin reads the very same `{ value }` uniforms as its GLSL pass (`reference('value', …)`), so ./index.js drives both
 * paths the same way. Loaded only on the WebGPU path (index.js imports it when engine.backend is 'webgpu'): the classic
 * page never downloads three's WebGPU build for it.
 */
import * as THREE from 'three/webgpu';
import {
  Fn, vec2, vec3, vec4, float, uv, texture, reference, mix, smoothstep, max, min, clamp, pow, dot, exp2, length, fract, floor,
  select, perspectiveDepthToViewZ, orthographicDepthToViewZ,
} from 'three/tsl';

const R = (u, type) => reference('value', type, u);
const LUMA = vec3(0.2126, 0.7152, 0.0722);
const hash12 = p => {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031)).toVar();
  p3.addAssign(dot(p3, p3.yzx.add(33.33)));
  return fract(p3.x.add(p3.y).mul(p3.z));
};
const sample = (tex, at) => (tex && tex.isDepthTexture ? texture(tex, at) : texture(tex, at).rgb);

/* passes-gl.js COMPOSITE_FS */
function filmComposite(U) {
  const bandV = R(U.uBandV, 'vec2'), res = R(U.uRes, 'vec2');
  const gain = R(U.uGain, 'vec3'), lift = R(U.uLift, 'vec3'), gamma = R(U.uGamma, 'float'), sat = R(U.uSat, 'float'), contrast = R(U.uContrast, 'float');
  const vignette = R(U.uVignette, 'float'), haze = R(U.uHaze, 'vec3'), hazeMax = R(U.uHazeMax, 'float'), hazeFar = R(U.uHazeFar, 'float');
  const focus = R(U.uFocus, 'float'), near = R(U.uNear, 'float'), far = R(U.uFar, 'float'), ortho = R(U.uOrtho, 'float');
  const glow = R(U.uGlow, 'float'), blur = R(U.uBlur, 'float'), blurFrom = R(U.uBlurFrom, 'float'), blurFull = R(U.uBlurFull, 'float');
  const grain = R(U.uGrain, 'float'), seed = R(U.uGrainSeed, 'float'), cellPx = R(U.uGrainCell, 'float');
  return Fn(() => {
    const vUv = uv();
    const st = vec2(vUv.x, mix(bandV.x, bandV.y, vUv.y));
    const c = sample(U.tScene.value, st).toVar();
    const d = sample(U.tDepth.value, st);
    const vz = select(ortho.greaterThan(0.5), orthographicDepthToViewZ(d, near, far), perspectiveDepthToViewZ(d, near, far));
    const dist = select(d.greaterThanEqual(0.99999), float(1e5), vz.negate());
    const behind = dist.sub(focus);
    const coc = blur.mul(smoothstep(blurFrom, blurFull, behind));
    c.assign(mix(c, sample(U.tBlur.value, vUv), coc));
    const room = float(1).sub(min(dot(c, LUMA), float(1)));
    c.addAssign(sample(U.tGlow.value, vUv).mul(glow).mul(room).mul(room));
    const hz = hazeMax.mul(float(1).sub(exp2(max(float(0), behind).negate().div(max(float(1), hazeFar)))));
    c.assign(mix(c, haze, hz));
    c.assign(max(c.mul(gain), vec3(0)));
    c.addAssign(lift.mul(vec3(1).sub(min(c, vec3(1)))));
    c.assign(pow(max(c, vec3(0)), vec3(float(1).div(gamma))));
    const l = dot(c, LUMA);
    c.assign(clamp(vec3(l).add(c.sub(vec3(l)).mul(sat)), 0, 1));
    c.addAssign(c.mul(c).mul(vec3(3).sub(c.mul(2))).sub(c).mul(contrast));
    const q = vUv.sub(0.5).mul(2);
    const r = length(q).mul(0.70710678);
    const v = smoothstep(0.42, 1.05, r);
    c.mulAssign(float(1).sub(vignette.mul(v).mul(v)));
    const cell = floor(vUv.mul(res).div(cellPx));
    const n = hash12(cell.add(vec2(seed.mul(17.13), seed.mul(31.71)))).sub(0.5);
    const lm = dot(c, LUMA);
    c.addAssign(n.mul(grain).mul(2).mul(float(0.35).add(lm.mul(float(1).sub(lm)).mul(2.6))));
    return vec4(clamp(c, 0, 1), 1);
  })();
}

/* passes-gl.js BRIGHT_FS */
function filmBright(U) {
  const bandV = R(U.uBandV, 'vec2'), thresh = R(U.uThresh, 'float'), knee = R(U.uKnee, 'float'), texel = R(U.uTexel, 'vec2');
  return Fn(() => {
    const vUv = uv();
    const st = vec2(vUv.x, mix(bandV.x, bandV.y, vUv.y));
    const t = U.tScene.value;
    const c = sample(t, st.add(vec2(texel.x.negate(), texel.y.negate()))).add(sample(t, st.add(vec2(texel.x, texel.y.negate()))))
      .add(sample(t, st.add(vec2(texel.x.negate(), texel.y)))).add(sample(t, st.add(texel))).mul(0.25).toVar();
    const m = max(c.r, max(c.g, c.b));
    return vec4(c.mul(smoothstep(thresh, thresh.add(knee), m)), 1);
  })();
}

/* passes-gl.js BLUR_FS */
function filmBlur(U) {
  const dir = R(U.uDir, 'vec2');
  return Fn(() => {
    const vUv = uv(), t = U.tSrc.value;
    const a = dir.mul(1.3846154), b = dir.mul(3.2307692);
    const c = sample(t, vUv).mul(0.2270270)
      .add(sample(t, vUv.add(a)).add(sample(t, vUv.sub(a))).mul(0.3162162))
      .add(sample(t, vUv.add(b)).add(sample(t, vUv.sub(b))).mul(0.0702703));
    return vec4(c, 1);
  })();
}

/** The twins by the GLSL passes' names (passes-gl.js PASSES). */
export const TWINS = { filmComposite, filmBright, filmBlur };

function mat(name, U) {
  const m = new THREE.NodeMaterial();
  m.name = name;
  m.fragmentNode = TWINS[name](U);
  m.depthTest = false; m.depthWrite = false;
  m.lights = false; m.fog = false;
  return m;
}

/**
 * The WebGPU passes, the same interface as passes-gl.js createGlPasses: `draw(renderer, key, target)` (a QuadMesh into
 * `target`, null = the canvas in the viewport set by the caller). The materials are made at the first draw (the
 * textures they read must exist: index.js makes the targets first).
 */
export function createGpuPasses(U) {
  const SPEC = { composite: ['filmComposite', U.composite], bright: ['filmBright', U.bright], copy: ['filmBright', U.copy],
    glowX: ['filmBlur', U.glowX], glowY: ['filmBlur', U.glowY], blurX: ['filmBlur', U.blurX], blurY: ['filmBlur', U.blurY] };
  const quads = {};
  return {
    draw(renderer, key, target) {
      let q = quads[key];
      if (!q) q = quads[key] = new THREE.QuadMesh(mat(SPEC[key][0], SPEC[key][1]));
      renderer.setRenderTarget(target);
      q.render(renderer);
    },
    dispose() { for (const q of Object.values(quads)) q.material.dispose(); },
  };
}
