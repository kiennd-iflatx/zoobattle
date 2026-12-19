/**
 * TSL twins of the game's GLSL material hooks (onBeforeCompile), for the WebGPU path (node-materials.js).
 *
 * A classic material names its hooks by its program key (`customProgramCacheKey()`, the same names the classic
 * renderer shares programs by) or by `userData.nodeLook`; `hookSteps(names, ctx)` gives the steps that do the same
 * thing in TSL. The GLSL stays where it is (its owner module) and is what old devices run; a change there needs the
 * same change here (each twin names its owner).
 *
 * Uniforms: a hook puts its uniforms on the shader (`sh.uniforms.x = obj`). The objects are read here by calling the
 * hook once on a stand-in shader (`hookUniforms(material)`, per classic material), so a twin reads the very same
 * `{ value }` objects every frame: shared ones (the clock, the night) and per-material ones (a metal's sweep) alike.
 * `hookU(name, type)` reads them from the classic material being drawn (pipelines are shared by every material with
 * the same program key, as in the classic renderer).
 */
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, Break, Discard, vec2, vec3, vec4, float, int, mat3, select, max, abs, dot, mix, smoothstep, step, mod, pow,
  normalize, cross, clamp, fract, sin, cos, varying, attribute, vertexColor, diffuseColor, materialColor,
  materialReference, referenceBuffer, reference, uniformArray, normalView, positionView, positionWorld, positionLocal, positionGeometry,
  normalLocal, positionViewDirection, modelWorldMatrix, cameraViewMatrix, cameraWorldMatrix, cameraProjectionMatrix, cameraPosition,
  screenCoordinate, texture, uv, ivec2, textureLoad,
} from 'three/tsl';
import { r128Falloff, tameWhite } from './tsl-common.js';
import { TOON_STEPS } from '../kit.js';
import { groundUniforms } from '../../game/player-light.js';
import { NIGHT_GLOW } from '../../game/pixel-fx.js';
const STAGE_SIDE = 0.45; // concert.js STAGE_SIDE (core code names no game module: games-wiring.test.js): keep the two equal
// per-instance heat (the glow of lit pieces): the day and night strength, and the night base
const NIGHT_BASE = 0.38, HEAT_DAY = 0.45, HEAT_NIGHT = 1.0;
import { PRESS as CROWD_PRESS } from '../../game/crowd-instanced-rules.js';
import { SLOTS_ROW as ANIM_ROW, SLOT_TEXELS as ANIM_TEXELS } from '../../game/animal-batch-rules.js';
import { KINDS as GP_KINDS, SPARK_G, CHIP_BOUNCES, CHIP_FLOOR, CHIP_BOUNCE } from '../../game/gpu-particles-rules.js';

const BASE_HOOK = THREE.Material.prototype.onBeforeCompile;

/* ── Uniforms of a hook ────────────────────────────────────────── */
const harvested = new WeakMap();
/** The uniforms a classic material's hook puts on its shader (its own `{ value }` objects), read once. */
export function hookUniforms(m) {
  if (!m) return {};
  if (m.isShaderMaterial) return m.uniforms || {};
  let u = harvested.get(m);
  if (!u) {
    const sh = { uniforms: {}, vertexShader: '', fragmentShader: '', defines: {} };
    try { if (m.onBeforeCompile !== BASE_HOOK) m.onBeforeCompile(sh, null); } catch (e) { console.warn('[webgpu] hook uniforms', e); }
    u = sh.uniforms;
    harvested.set(m, u);
  }
  return u;
}
const blank = { float: 0, int: 0, vec2: () => new THREE.Vector2(), vec3: () => new THREE.Vector3(), vec4: () => new THREE.Vector4(), color: () => new THREE.Color(), texture: null };
/** A uniform of the hook (or of a ShaderMaterial's `uniforms`) read from the classic material being drawn. */
class HookUniformNode extends THREE.MaterialReferenceNode {
  static get type() { return 'HookUniformNode'; }
  constructor(name, type) { super(name, type); this.hookName = name; this.hookType = type; this._blank = null; }
  // (three calls this by itself: a "dead code" pass of 2026-12-13 took it out, and every hook uniform read an undefined property)
  getValueFromReference(object = this.reference) {
    const u = hookUniforms(object)[this.hookName];
    if (u) return u.value;
    if (this._blank === null) { const b = blank[this.hookType]; this._blank = typeof b === 'function' ? b() : b; }
    return this._blank;
  }
}
/** @param {string} name @param {'float'|'int'|'vec2'|'vec3'|'vec4'|'color'|'texture'} type */
export const hookU = (name, type) => new HookUniformNode(name, type);
/** A texture of the drawn classic material (`prop`: 'map'…; or a hook / ShaderMaterial uniform with `hook`) sampled at `uvNode`. */
class RefTextureNode extends THREE.MaterialReferenceNode {
  static get type() { return 'RefTextureNode'; }
  constructor(prop, uvNode, hook) { super(prop, 'texture'); this.uvAt = uvNode; this.hook = hook; }
  // (both called by three itself, not by us: do not cut as dead code)
  getValueFromReference(object = this.reference) {
    if (!this.hook) return super.getValueFromReference(object);
    const u = hookUniforms(object)[this.property];
    return u ? u.value : null;
  }
  setNodeType(t) { super.setNodeType(t); this.node = texture(null, this.uvAt); }
}
/** The classic material's own texture `prop` ('map'), sampled at uvNode. */
export const matTex = (prop, uvNode) => new RefTextureNode(prop, uvNode, false);
/** A texture uniform of the hook / ShaderMaterial, sampled at uvNode. */
export const hookTex = (name, uvNode) => new RefTextureNode(name, uvNode, true);
/** A uniform object shared by every material (the clocks, the night): bound once. */
const shared = (obj, type) => reference('value', type, obj);

/* ── Pieces the twins share ────────────────────────────────────── */
/** The toon gradient of kit.js (3 nearest texels) at dot(N, L). */
const toonStep = Fn(([dotNL]) => {
  const u = dotNL.mul(0.5).add(0.5);
  return select(u.lessThan(1 / 3), float(TOON_STEPS[0]), select(u.lessThan(2 / 3), float(TOON_STEPS[1]), float(TOON_STEPS[2])));
});
const maxc = c => max(max(c.r, c.g), c.b);
/**
 * The vertex relative to its part's own origin, in world axes (luxe-metal.js VERT `vLuxRel`): a rigid skin
 * (rigid-skin.js) uses the bone of the vertex, as the GLSL does under USE_SKINNING.
 */
function partRel(ctx) {
  const o = ctx.object;
  if (o && o.isSkinnedMesh && o.skeleton && o.skeleton.bones.length * 64 <= ctx.builder.getUniformBufferLimit()) {
    const bones = referenceBuffer('skeleton.boneMatrices', 'mat4', o.skeleton.bones.length);
    const bone = bones.element(attribute('skinIndex', 'uvec4').x);
    const m = modelWorldMatrix.mul(reference('bindMatrixInverse', 'mat4')).mul(bone);
    return varying(mat3(m.element(0).xyz, m.element(1).xyz, m.element(2).xyz).mul(positionGeometry));
  }
  return varying(modelWorldMatrix.mul(vec4(positionLocal, 0)).xyz);
}

/* ── luxe-metal.js: the Xa Xỉ metal (FRAG_OUT) and the metal hair of the pixel skin (LUXE_SKIN_GLSL.frag) ── */
function luxeMetal(ctx) {
  const U = hookUniforms(ctx.material), T = shared(U.uLuxTime, 'float'), N = shared(U.uLuxNight, 'float');
  const sweep = hookU('uLuxSweep', 'float'), phase = hookU('uLuxPhase', 'float');
  const rel = partRel(ctx);
  return {
    output: o => {
      const n = normalView, a = vertexColor().rgb;
      const up = n.y;
      const env0 = select(up.greaterThan(0.6), float(1.3), select(up.greaterThan(0.18), float(0.95), select(up.greaterThan(-0.22), float(0.36), float(0.66))));
      const env = env0.mul(mix(float(0.55), float(1), smoothstep(0.12, 0.5, abs(n.z))));
      const refl = a.mul(env);
      let out = o.rgb.mul(mix(float(0.5), float(0.35), N)).add(refl.mul(mix(float(0.62), float(0.55), N))).add(a.mul(N).mul(0.12));
      out = out.div(max(float(1), maxc(out)));
      const key = dot(n, normalize(vec3(-0.42, 0.62, 0.66)));
      out = out.add(step(0.9, key).mul(mix(a, vec3(1, 0.97, 0.9), 0.5)).mul(0.22));
      const p = rel.y.add(rel.x.add(rel.z).mul(0.35));
      const c = mod(T.mul(0.75).add(phase), 3.6).mul(sweep).sub(sweep.mul(0.9));
      const b = float(1).sub(smoothstep(float(0), sweep.mul(0.07), abs(p.sub(c))));
      out = mix(out, mix(a, vec3(1, 0.97, 0.86), 0.6).mul(1.15), b.mul(0.7));
      return vec4(out, o.a);
    },
  };
}
function luxeSkin(ctx) {
  const U = hookUniforms(ctx.material), T = shared(U.uLuxTime, 'float'), N = shared(U.uLuxNight, 'float');
  const rel = partRel(ctx);
  return {
    output: o => {
      // the atlas alpha (the material is opaque: its diffuseColor.a is 1 by now)
      const al = materialReference('map', 'texture').a;
      const metal = smoothstep(0.76, 0.8, al).mul(float(1).sub(smoothstep(0.86, 0.9, al)));
      const p = rel.y.mul(2.2).add(rel.x.add(rel.z).mul(0.9));
      const c = mod(T.mul(1.1), 4.2).sub(0.6);
      const b = float(1).sub(smoothstep(0, 0.16, abs(p.sub(c)))).mul(metal);
      let out = o.rgb.add(diffuseColor.rgb.mul(metal).mul(N.mul(0.22).add(0.1)));
      out = out.div(mix(float(1), max(float(1), maxc(out)), metal));
      out = mix(out, mix(diffuseColor.rgb, vec3(1, 0.97, 0.88), 0.6).mul(1.2), b.mul(0.6));
      return vec4(out, 1);
    },
  };
}
/** person-skin.js personMat(): the brightest skin and cloth pressed a little more than TAME. */
const skinPress = () => ({
  diffuse: () => { diffuseColor.rgb.mulAssign(float(1).sub(smoothstep(0.55, 0.95, maxc(diffuseColor.rgb)).mul(0.18))); },
});

/* ── player-light.js: the lantern's light at another player's lamp ── */
function lantern(ctx, at = null) {
  const U = hookUniforms(ctx.material);
  const lamps = uniformArray(U.playerLamps.value, 'vec4');
  const G = groundUniforms;
  const lampAt = shared(G.lantern, 'vec3'), lampColor = shared(G.lampColor, 'color'), reach = shared(G.lampReach, 'vec2');
  // the lamp nearest to this part of the model (VERT), in view space; w = 1 when there is one
  const near = varying(Fn(() => {
    const best = float(1e9).toVar(), out = vec4(0).toVar();
    const origin = at || modelWorldMatrix.element(3).xyz; // the crowd batch: each vertex's own player
    Loop(lamps.array.length, ({ i }) => {
      const L = lamps.element(i);
      If(L.w.lessThan(0.5), () => { Break(); });
      const d = L.xyz.sub(origin), dd = dot(d, d);
      If(dd.lessThan(best), () => { best.assign(dd); out.assign(vec4(cameraViewMatrix.mul(vec4(L.xyz, 1)).xyz, 1)); });
    });
    return out;
  })());
  // one point light at `at` (view space) on this fragment, r128 units: gradient × colour × falloff (× diffuse / π × π)
  const lit = at => {
    const v = at.sub(positionView);
    return lampColor.mul(toonStep(dot(normalView, normalize(v)))).mul(r128Falloff(v.length(), reach.x, reach.y));
  };
  return {
    light: out => {
      const real = cameraViewMatrix.mul(vec4(lampAt, 1)).xyz;
      const add = max(vec3(0), lit(near.xyz).sub(lit(real))).mul(diffuseColor.rgb);
      return out.add(select(near.w.greaterThan(0.5), add, vec3(0)));
    },
  };
}

/* ── Glows that light themselves (no lights) ───────────────────── */
// ambience.js litCopy, menu-sky.js glow, world-life-npc.js lit: the self light in the vertex colour
const selfLitVC = () => ({ emissive: e => e.mul(vertexColor().rgb) });
// concert.js stageCopy: the stage lights, from above
const stageLit = vc => () => ({
  emissive: e => {
    const up = normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz);
    const k = float(+STAGE_SIDE).add(float(1 - +STAGE_SIDE).mul(max(dot(normalView, up), 0)));
    return (vc ? e.mul(vertexColor().rgb) : e).mul(k);
  },
});
// raid/pen-kit.js glowMat: the vertex colours give their own light, a little by day, fully at night
function raidGlowVC(ctx) {
  const N = shared(hookUniforms(ctx.material).uNight, 'float');
  return { emissive: e => e.add(vertexColor().rgb.mul(N.mul(0.95).add(0.22))) };
}
// raid/altar-glow.js haloMat (basic): the halo's alpha follows the night
function altarHalo(ctx) {
  const N = shared(hookUniforms(ctx.material).uNight, 'float');
  return { output: o => vec4(o.rgb, o.a.mul(N.mul(0.85).add(0.15))) };
}
// raid/altar-glow.js litMat: an egg's shell lights itself in its own colour
function altarEgg(ctx) {
  const N = shared(hookUniforms(ctx.material).uNight, 'float');
  return { emissive: e => e.add(diffuseColor.rgb.mul(N.mul(0.62).add(0.04))) };
}
// pixel-fx.js blockMaterial: each block lit by its pixel's heat, a little more at night
function pixelFxBlock(ctx) {
  const N = shared(hookUniforms(ctx.material).uLuxNight, 'float');
  return { emissive: e => e.add(diffuseColor.rgb.mul(max(attribute('heat', 'float'), N.mul(NIGHT_GLOW)))) };
}
// skill-fx/stage.js pieceMat: per-instance heat and alpha
function spiritTrail(ctx) {
  const N = shared(hookUniforms(ctx.material).uLuxNight, 'float');
  return {
    diffuse: () => { diffuseColor.a.mulAssign(attribute('alpha', 'float')); },
    emissive: e => e.add(diffuseColor.rgb.mul(max(float(0), attribute('heat', 'float').mul(mix(float(HEAT_DAY), float(HEAT_NIGHT), N)).add(N.mul(NIGHT_BASE))))),
  };
}
// game/gpu-particles.js: stateless particles moved from the pool clock (the GLSL gpPose; the math in gpu-particles-rules.js)
const gpEuler = r => {
  const a = cos(r.x), b = sin(r.x), c = cos(r.y), d = sin(r.y), e = cos(r.z), f = sin(r.z);
  return mat3(vec3(c.mul(e), a.mul(f).add(b.mul(e).mul(d)), b.mul(f).sub(a.mul(e).mul(d))),
    vec3(c.mul(f).negate(), a.mul(e).sub(b.mul(f).mul(d)), b.mul(e).add(a.mul(f).mul(d))),
    vec3(d, b.mul(c).negate(), a.mul(c)));
};
const ID3 = () => mat3(vec3(1, 0, 0), vec3(0, 1, 0), vec3(0, 0, 1));
// +y turned along d (gpAlign; a still piece stands up)
const gpAlign = d => {
  const l = d.length(), y = select(l.lessThan(1e-5), vec3(0, 1, 0), d.div(max(l, 1e-5)));
  const x = normalize(cross(select(abs(y.y).lessThan(0.99), vec3(0, 1, 0), vec3(1, 0, 0)), y));
  return mat3(x, y, cross(x, y));
};
// a stake's turn: yaw about y, then tilt about its own x (gpYawTilt)
const gpYawTilt = (y, t) => {
  const cy = cos(y), sy = sin(y), ct = cos(t), st = sin(t);
  return mat3(vec3(cy, 0, sy.negate()), vec3(0, 1, 0), vec3(sy, 0, cy)).mul(mat3(vec3(1, 0, 0), vec3(0, ct, st), vec3(0, st.negate(), ct)));
};
// grows in over the first 15 %, shrinks over the last 30 % (gpPop)
const gpPop = u => max(0.01, u.div(0.15).min(1).mul(select(u.greaterThan(0.7), float(1).sub(u.sub(0.7).div(0.3)), float(1))));
function gpuParticle(kind, glow, ctx) {
  const T = shared(hookUniforms(ctx.material).uGpTime, 'float');
  const A = attribute('gpA', 'vec4'), B = attribute('gpB', 'vec4'), C = attribute('gpC', 'vec4'), D = attribute('gpD', 'vec4'), E = attribute('gpE', 'vec4');
  const age = T.sub(A.w), dur = B.w, u = age.div(dur);
  const alive = age.greaterThanEqual(0).and(age.lessThan(dur));
  const shrink = select(u.greaterThan(0.7), float(1).sub(u.sub(0.7).div(0.3)), float(1));
  let P, R, S, AL, STREAK_L = float(0);
  if (kind === GP_KINDS.ring) {
    P = A.xyz; R = ID3(); S = D.x.add(D.y.sub(D.x).mul(float(1).sub(float(1).sub(u).mul(float(1).sub(u))))); AL = C.w.mul(float(1).sub(u));
  } else if (kind === GP_KINDS.puff) {
    const slow = float(1).sub(u), h = age.sub(age.mul(age).div(dur.mul(2)));
    P = A.xyz.add(vec3(B.x.mul(h), B.y.mul(age), B.z.mul(h)));
    R = gpEuler(vec3(D.w, E.x.add(D.z.mul(age)), 0));
    S = D.x.add(D.y.sub(D.x).mul(float(1).sub(slow.mul(slow)))); AL = C.w.mul(pow(max(slow, 0), 1.4));
  } else if (kind === GP_KINDS.swirl) {
    // going round A (gpu-particles.js swirl), radius eased out, rising
    const ang = E.x.add(D.w.mul(age)), rr = D.y.add(D.z.sub(D.y).mul(float(1).sub(float(1).sub(u).mul(float(1).sub(u)))));
    P = A.xyz.add(vec3(cos(ang).mul(rr), B.y.mul(age), sin(ang).mul(rr)));
    R = gpEuler(vec3(E.y.mul(age), ang.negate(), 0));
    S = D.x.mul(gpPop(u)); AL = C.w;
  } else if (kind === GP_KINDS.streak) {
    // gpu-particles.js streak, by mode: 0 a spark's flight, 1 slowing to a stop, 2 a still segment A → A + B growing in
    // and flickering, 3 weaving round its line; pointing along its way
    const m = E.z, h = age.sub(age.mul(age).div(dur.mul(2)));
    const isWeave = m.greaterThan(2.5), isSeg = m.greaterThan(1.5).and(m.lessThan(2.5)), isEase = m.greaterThan(0.5).and(m.lessThan(1.5));
    const ballistic = vec3(A.x.add(B.x.mul(age)), max(E.y, A.y.add(B.y.mul(age)).sub(E.x.mul(0.5).mul(age).mul(age))), A.z.add(B.z.mul(age)));
    const side = normalize(vec3(B.z.negate(), 0, B.x).add(vec3(1e-5, 0, 0))), ph = D.w.mul(age).add(E.w);
    const weave = A.xyz.add(B.xyz.mul(age)).add(side.mul(sin(ph).mul(D.z))).add(vec3(0, cos(ph).mul(D.z).mul(0.6), 0));
    const weaveDir = B.xyz.add(side.mul(cos(ph).mul(D.z).mul(D.w))).sub(vec3(0, sin(ph).mul(D.z).mul(0.6).mul(D.w), 0));
    const grow = u.div(0.12).min(1);
    P = select(isWeave, weave, select(isSeg, A.xyz.add(B.xyz.mul(grow.mul(0.5))), select(isEase, A.xyz.add(B.xyz.mul(h)), ballistic)));
    R = gpAlign(select(isWeave, weaveDir, select(isSeg.or(isEase), B.xyz, vec3(B.x, B.y.sub(E.x.mul(age)), B.z))));
    const flick = select(E.w.greaterThan(0), float(0.35).add(float(0.65).mul(step(fract(age.mul(E.w)), 0.5))), float(1));
    S = select(isSeg, D.x.mul(max(0.01, shrink)).mul(flick), D.x.mul(gpPop(u))); AL = C.w;
    STREAK_L = select(isSeg, B.xyz.length().mul(grow), select(isEase, D.y.mul(max(0.3, float(1).sub(u))), D.y.mul(gpPop(u))));
  } else if (kind === GP_KINDS.stake) {
    // gpu-particles.js stake: in from above (speeding up) or below (an overshoot), tilt eased, shrinking from outT
    const k = clamp(u.div(max(E.x, 1e-3)), 0, 1), m = k.sub(1);
    const e = select(B.y.greaterThan(0), k.mul(k), float(1).add(m.mul(m).mul(m).mul(2.70158)).add(m.mul(m).mul(1.70158)));
    P = A.xyz.add(vec3(0, B.y.mul(float(1).sub(e)), 0));
    R = gpYawTilt(B.x.add(B.z.mul(age)), D.z.add(D.w.sub(D.z).mul(float(1).sub(float(1).sub(k).mul(float(1).sub(k))))));
    S = D.x.mul(select(u.greaterThan(E.y), max(0.001, float(1).sub(u.sub(E.y).div(max(float(1).sub(E.y), 1e-3)))), float(1))); AL = C.w;
  } else if (kind === GP_KINDS.spark) {
    P = vec3(A.x.add(B.x.mul(age)), max(E.y, A.y.add(B.y.mul(age)).sub(age.mul(age).mul(SPARK_G / 2))), A.z.add(B.z.mul(age)));
    R = gpEuler(vec3(D.z.add(D.y.mul(age)), D.w.add(D.y.mul(age)), 0));
    S = D.x.mul(max(0.01, shrink)); AL = C.w;
  } else {
    // a chip falling and bouncing (CHIP_BOUNCES times) or, without gravity, swaying (confetti)
    const yh = Fn(() => {
      const g = E.x, t = age.toVar(), y = A.y.toVar(), vy = B.y.toVar(), side = float(1).toVar();
      const h = age.toVar(), yy = A.y.add(B.y.mul(age)).toVar();
      If(g.greaterThan(0), () => {
        h.assign(0); yy.assign(CHIP_FLOOR);
        Loop(CHIP_BOUNCES + 1, () => {
          const hit = vy.add(vy.mul(vy).add(g.mul(2).mul(max(0, y.sub(CHIP_FLOOR)))).sqrt()).div(g).toVar();
          If(t.lessThan(hit), () => {
            yy.assign(max(CHIP_FLOOR, y.add(vy.mul(t)).sub(g.mul(0.5).mul(t).mul(t))));
            h.addAssign(t.mul(side));
            Break();
          });
          h.addAssign(hit.mul(side)); t.subAssign(hit);
          vy.assign(abs(vy.sub(g.mul(hit))).mul(CHIP_BOUNCE)); y.assign(CHIP_FLOOR); side.mulAssign(0.6);
        });
      });
      return vec2(yy, h);
    })();
    const sw = select(E.y.notEqual(0), E.y.mul(cos(dur.sub(age).mul(6).add(E.z)).sub(cos(dur.mul(6).add(E.z)))).div(6), float(0));
    P = vec3(A.x.add(B.x.mul(yh.y)).add(sw), yh.x, A.z.add(B.z.mul(yh.y)));
    R = gpEuler(vec3(D.z.add(D.y.mul(age)), D.w.add(D.y.mul(0.7).mul(age)), E.w));
    S = D.x.mul(max(0.001, shrink)); AL = C.w;
  }
  S = select(alive, S, float(0));
  const vAl = varying(select(alive, AL, float(0)));
  const toon = ctx.toon;
  return {
    position: p => Fn(() => {
      normalLocal.assign(R.mul(normalLocal));
      // gpShape: a ring's inner edge (made at 0.5) moved to 1 − its width; a streak S wide and STREAK_L long; a stake
      // stretched D.y along its height
      const q = kind === GP_KINDS.ring ? p.mul(float(1).sub(D.z.mul(float(1).sub(p.xz.length())).mul(2)).div(max(p.xz.length(), 1e-4))).mul(S)
        : kind === GP_KINDS.streak ? vec3(p.x.mul(S), p.y.mul(STREAK_L), p.z.mul(S))
        : kind === GP_KINDS.stake ? vec3(p.x, p.y.mul(D.y), p.z).mul(S)
        : p.mul(S);
      return R.mul(q).add(P);
    })(),
    diffuse: () => {
      const vc = varying(C.xyz);
      if (toon) diffuseColor.rgb.assign(tameWhite(materialColor.rgb.mul(vertexColor().rgb).mul(vc)));
      else diffuseColor.rgb.mulAssign(vc);
      diffuseColor.a.mulAssign(vAl);
    },
    emissive: glow ? (e => e.add(varying(C.xyz.mul(E.x)))) : undefined,
  };
}
// boxes/shine.js shineMat: a fresnel rim and a band of light sweeping over the gift
function bbShine() {
  const rimC = hookU('uRimColor', 'color'), rimK = hookU('uRimK', 'float'), sheenC = hookU('uSheenColor', 'color');
  const sheenPos = hookU('uSheenPos', 'float'), sheenK = hookU('uSheenK', 'float'), at = hookU('uShineAt', 'vec3'), flash = hookU('uFlashK', 'float');
  return {
    emissive: e => {
      const fr = pow(float(1).sub(clamp(abs(dot(normalView, positionViewDirection)), 0, 1)), 2.2);
      const r = positionWorld.sub(at);
      const p = r.y.add(r.x.add(r.z).mul(0.35));
      const b = float(1).sub(smoothstep(0, 0.07, abs(p.sub(sheenPos)))).add(float(1).sub(smoothstep(0, 0.025, abs(p.sub(sheenPos).sub(0.16)))).mul(0.4));
      return e.add(rimC.mul(fr).mul(rimK)).add(sheenC.mul(b).mul(sheenK)).add(rimC.mul(flash));
    },
  };
}
// raid/precious-look.js MODES: the precious animals' bodies
const hue = c => clamp(abs(mod(c.mul(6).add(vec3(0, 4, 2)), 6).sub(3)).sub(1), 0, 1);
function precious(mode, ctx) {
  const U = hookUniforms(ctx.material), T = shared(U.uTime, 'float'), N = shared(U.uNight, 'float'), glow = hookU('uGlow', 'color');
  const W = positionWorld;
  const band = (speed, sharp) => pow(max(float(0), sin(W.x.mul(0.9).add(W.y.mul(1.7)).add(W.z.mul(0.55)).mul(1.25).sub(T.mul(speed)))), sharp);
  let extra = null;
  const step0 = {
    diffuse: () => {
      const pl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)).toVar();
      const on = pl.greaterThan(0.1);
      if (mode === 'shimmer') extra = glow.mul(band(2.2, 18)).mul(0.55).mul(step(0.1, pl));
      else if (mode === 'gold') {
        extra = select(on, vec3(1, 0.82, 0.4).mul(band(2.6, 14)).mul(0.7).add(vec3(0.16, 0.1, 0).mul(N.mul(1.5).add(1))), vec3(0));
        diffuseColor.rgb.assign(select(on, mix(vec3(0.62, 0.36, 0.05), vec3(1, 0.86, 0.32), smoothstep(0.08, 0.8, pl)), diffuseColor.rgb));
      } else if (mode === 'rainbow') {
        const hc = mix(vec3(1, 0.96, 0.9), hue(fract(T.mul(0.12).add(W.y.mul(0.45)).add(W.x.add(W.z).mul(0.15)))), 0.5).toVar();
        extra = select(on, hc.mul(N.mul(0.3).add(0.04)).add(vec3(1, 0.95, 0.85).mul(band(3, 22)).mul(0.3)), vec3(0));
        diffuseColor.rgb.assign(select(on, hc.mul(pl.mul(0.5).add(0.42)), diffuseColor.rgb));
      } else if (mode === 'glow') {
        extra = select(on, glow.mul(N.mul(0.8).add(0.06)).mul(pl.mul(0.4).add(0.6)).mul(sin(T.mul(2).add(W.y.mul(3))).mul(0.15).add(0.85)), vec3(0));
        diffuseColor.rgb.assign(select(on, mix(diffuseColor.rgb, glow, 0.38), diffuseColor.rgb));
      }
      if (extra) extra = extra.toVar();
    },
    emissive: e => (extra ? e.add(extra) : e),
  };
  return step0;
}
// flair/flair-kit.js hullMat: back faces pushed out along the normals
function flairHull() {
  const push = hookU('uPush', 'float');
  return { position: p => p.add(normalLocal.mul(push)) };
}
// crowd-impostor.js: one card per far player, stood up facing the camera, its cell of the atlas, dithered fade
const LIFT = 1.2; // crowd-impostor.js LIFT
function crowdImpostor(ctx) {
  const cellU = hookU('uCell', 'vec2');
  const aCell = attribute('aCell', 'vec4');
  const pos = Fn(() => {
    // the instance matrices are translations: the card's foot = the instanced position less the corner's own
    const cAt = positionLocal.sub(positionGeometry);
    const ortho = cameraProjectionMatrix.element(3).w.greaterThan(0.5);
    const toCam = select(ortho, cameraWorldMatrix.element(2).xyz, cameraPosition.sub(cAt));
    const hz = normalize(vec3(toCam.x, 0, toCam.z).add(vec3(1e-4, 0, 0)));
    return cAt.add(normalize(toCam).mul(LIFT)).add(vec3(hz.z, 0, hz.x.negate()).mul(positionGeometry.x)).add(vec3(0, positionGeometry.y, 0));
  })();
  const cellUv = aCell.xy.add(uv().mul(cellU));
  const fade = aCell.z;
  const hash = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189));
  const keep = fade.greaterThanEqual(0.999).or(fade.greaterThanEqual(hash));
  // the sun's shadow pass draws the classic material's own nodes: the same card, cut by the same alpha
  const m = ctx.material;
  // keyed on the atlas itself (it is disposed and made again: crowd-impostor.js dispose()); texture() of a missing map throws inside the shadow pass
  const map = m.map && m.map.isTexture ? m.map : null;
  if (m._impostorShadow !== map) {
    m._impostorShadow = map;
    m.castShadowPositionNode = map ? pos : null;
    m.maskShadowNode = map ? Fn(() => texture(map, cellUv).a.greaterThan(0.5).and(keep))() : null;
    m.needsUpdate = true; // the shadow nodes are cached per material version
  }
  return {
    position: () => pos,
    diffuse: () => {
      const t = matTex('map', cellUv);
      diffuseColor.assign(vec4(materialColor.rgb.mul(t.rgb), t.a));
      If(diffuseColor.a.lessThanEqual(0.5).or(keep.not()), () => { Discard(); });
    },
  };
}

// crowd-instanced-shader.js: the batched crowd. Every vertex reads its player's row of the data texture (TEXELS
// layout of crowd-instanced-rules.js), turns its part about the pivot, then the model's matrix; the fade in a dither,
// the pixel skin's press on its own vertices, the night lantern at the vertex's own player (crowdAt)
function crowdInst(ctx) {
  const U = hookUniforms(ctx.material);
  const tex = U.uCrowd && U.uCrowd.value;
  if (!tex) return {};
  const aC = attribute('aCrowd', 'vec2');
  const slot = int(aC.x.add(0.5)), pp = int(aC.y.add(0.5));
  const part = pp.sub(pp.div(CROWD_PRESS).mul(CROWD_PRESS));
  const ld = col => textureLoad(tex, ivec2(col, slot));
  const R0 = ld(int(0)), R1 = ld(int(1)), R2 = ld(int(2));
  const on = part.greaterThan(0);
  const Q = select(on, ld(part.mul(2).add(2)), vec4(0, 0, 0, 1)), piv = select(on, ld(part.mul(2).add(3)).xyz, vec3(0));
  const rot = (q, v) => v.add(q.xyz.cross(q.xyz.cross(v).add(v.mul(q.w))).mul(2));
  const place = p => { const h = vec4(select(on, piv.add(rot(Q, p)), p), 1); return vec3(R0.dot(h), R1.dot(h), R2.dot(h)); };
  const turn = n => { const m = select(on, rot(Q, n), n); return vec3(R0.xyz.dot(m), R1.xyz.dot(m), R2.xyz.dot(m)); };
  const at = vec3(R0.w, R1.w, R2.w);
  const fade = varying(ld(int(3)).x), press = varying(select(pp.greaterThanEqual(CROWD_PRESS), float(1), float(0)));
  const hash = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189));
  const keep = fade.greaterThanEqual(0.999).or(fade.greaterThanEqual(hash));
  const pos = Fn(() => { normalLocal.assign(turn(normalLocal)); return place(positionLocal); })();
  // the sun's shadow pass draws the classic material's own nodes: the same placed vertices, cut by the atlas and the fade
  const m = ctx.material;
  const map = m.map && m.map.isTexture ? m.map : null;
  if (m._crowdShadow !== tex || m._crowdShadowMap !== map) {
    m._crowdShadow = tex; m._crowdShadowMap = map;
    m.castShadowPositionNode = Fn(() => place(positionLocal))();
    m.maskShadowNode = map ? Fn(() => texture(map, uv()).a.greaterThan(0.5).and(keep))() : null; // no atlas yet: no cut-out, never a throw in the shadow pass
    m.needsUpdate = true;
  }
  return {
    position: () => pos,
    diffuse: () => {
      If(keep.not(), () => { Discard(); });
      diffuseColor.rgb.mulAssign(select(press.greaterThan(0.5), float(1).sub(smoothstep(0.55, 0.95, maxc(diffuseColor.rgb)).mul(0.18)), float(1)));
    },
    lanternAt: at,
  };
}

// game/fpv-horizon.js: each band of the first-person view's far land takes the horizon's colour by its distance (attribute
// haze), a little more in rain or snow
function fpvHorizon() {
  const haze = varying(attribute('haze', 'float')), to = hookU('uHorizon', 'color'), wet = hookU('uWet', 'float');
  return { output: c => vec4(mix(c.rgb, to, clamp(haze.add(wet.mul(0.25)), 0, 0.92)), c.a) };
}

// animal-batch-shader.js: the batched animals (zoo animals, companions, Linh Thú). The batch mesh sits at the origin;
// every vertex reads its bone's world matrix (3 texels) and its animal's header (night light, tint, shown, receives
// shadows) from the data texture (animal-batch-rules.js layout) and goes through the matrix. `shown` 0 collapses the
// animal to a point. Without this twin the batch drew at the origin: every batched animal was gone on WebGPU.
function animInst(tint) {
  return ctx => {
    const U = hookUniforms(ctx.material);
    const tex = U.uAnim && U.uAnim.value;
    if (!tex) return {};
    const aA = attribute('aAnim', 'vec2');
    const bone = int(aA.x.add(0.5)), head = int(aA.y.add(0.5));
    const at = (slot, k) => ivec2(slot.sub(slot.div(ANIM_ROW).mul(ANIM_ROW)).mul(ANIM_TEXELS).add(k), slot.div(ANIM_ROW));
    const H = textureLoad(tex, at(head, 0));
    const R0 = textureLoad(tex, at(bone, 0)), R1 = textureLoad(tex, at(bone, 1)), R2 = textureLoad(tex, at(bone, 2));
    const place = p => { const h = vec4(p, 1); return vec3(R0.dot(h), R1.dot(h), R2.dot(h)).mul(H.z); };
    const turn = n => vec3(R0.xyz.dot(n), R1.xyz.dot(n), R2.xyz.dot(n));
    const em = varying(H.x), tinted = varying(H.y), flash = clamp(tinted.negate(), 0, 1), recv = varying(H.w.mod(2)); // header .w: bit 0 receives shadows, bit 1 casts them
    const pos = Fn(() => { normalLocal.assign(turn(normalLocal)); return place(positionLocal); })();
    // the sun's shadow pass draws the classic material's own nodes: the same placed vertices; an animal whose own skin
    // receives no shadow (a Linh Thú) is not shaded by them here either
    const m = ctx.material;
    if (m._animShadow !== tex) {
      m._animShadow = tex;
      m.castShadowPositionNode = Fn(() => place(positionLocal).mul(step(1.5, H.w)))(); // (an animal that casts none: a point)
      m.receivedShadowNode = Fn(([shadow]) => mix(float(1), shadow, step(0.5, recv)));
      m.needsUpdate = true;
    }
    return {
      position: () => pos,
      emissive: () => vertexColor().rgb.mul(em).add(flash.mul(0.55)), // GLSL: totalEmissiveRadiance = vAnimEm * vColor.rgb + flash * 0.55
      // header .y below 0 = a white flash (animal-batch-shader.js animFlashHook, a._flash); above 0.5 = the debug tint
      diffuse: () => {
        if (tint) diffuseColor.rgb.assign(select(tinted.greaterThan(0.5), mix(diffuseColor.rgb, vec3(1, 0.15, 0.85), 0.5), diffuseColor.rgb));
        diffuseColor.rgb.assign(mix(diffuseColor.rgb, vec3(1, 1, 1), flash));
      },
    };
  };
}

/* ── The names → steps ─────────────────────────────────────────── */
const SIMPLE = {
  selfLitVertexColor: selfLitVC,
  luxe: luxeSkin, // after selfLitVertexColor: the pixel skin's hair shine on its night copy (ambience.js litCopy)
  luxeMetal,
  'pixel-fx-block': pixelFxBlock,
  stageLit: stageLit(false),
  stageLitVertexColor: stageLit(true),
  raidGlowVC,
  altarHalo,
  altarEgg,
  bbShine,
  flairHull,
  'crowd-impostor': crowdImpostor,
  animInst: animInst(false),
  animInstT: animInst(true),
  fpvHorizon,
};

/**
 * The steps of a list of hook names, in order. Unknown names come back in `unknown` (the caller warns: that part
 * is drawn plain). A segment holding code (a default key: the hook's own source text) is skipped.
 * @returns {{ steps: object[], unknown: string[] }}
 */
export function hookSteps(names, ctx) {
  const steps = [], unknown = [];
  for (let i = 0; i < names.length; i++) {
    const n = names[i];
    if (/[({;]/.test(n)) continue;
    if (n === 'personSkin') { steps.push(skinPress(), luxeSkin(ctx)); continue; }
    if (n === 'playerLantern') {
      // player-light.js lanternCopy: the lamp, after the source's own luxe hook (its key follows), never its skin press
      steps.push(lantern(ctx));
      const own = names[i + 1];
      if (own === 'personSkin') { steps.push(luxeSkin(ctx)); i++; } else if (own === 'luxeMetal') { steps.push(luxeMetal(ctx)); i++; }
      continue;
    }
    if (n === 'crowdInst') { const c = crowdInst(ctx); steps.push(c); if (c.lanternAt) steps.push(lantern(ctx, c.lanternAt)); continue; }
    if (n === 'precious') { steps.push(precious(names[i + 1], ctx)); i++; continue; }
    if (n.startsWith('spirit-trail-')) { steps.push(spiritTrail(ctx)); continue; }
    if (n.startsWith('gpu-particle-')) { const [kind, glow] = n.slice(13).split('-'); steps.push(gpuParticle(GP_KINDS[kind], glow === 'glow', ctx)); continue; }
    const f = SIMPLE[n];
    if (f) steps.push(f(ctx)); else unknown.push(n);
  }
  return { steps, unknown };
}

/**
 * What the WebGPU program key must add for a classic material (gpu-renderer.js): the twin's name and the defines,
 * which three's own key leaves out.
 */
export function hookCacheKey(m) {
  let k = '';
  if (m.userData && m.userData.nodeLook) k += '|nl:' + m.userData.nodeLook;
  if (m.defines && Object.keys(m.defines).length) k += '|df:' + JSON.stringify(m.defines);
  return k;
}
