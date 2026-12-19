/**
 * TSL twins of the game's ShaderMaterials, for the WebGPU path (node-materials.js GameShaderNodeMaterial), by the
 * name the classic material carries in `userData.nodeLook`. Each twin reads the classic material's own `uniforms`
 * every frame (`hookU`), so the game code that drives them stays as it is. The GLSL in the owner module is what the
 * classic renderer runs: a change there needs the same change here (each twin names its owner).
 *
 * A twin gives `fragment` (the vec4 written out) and either `position` (local position, projected as usual) or
 * `vertex` (the clip position itself).
 */
import {
  Fn, If, Loop, Break, Discard, vec2, vec3, vec4, float, select, max, min, abs, mix, smoothstep, step, mod, pow, floor, clamp,
  cos, sin, exp, distance, varying, vertexStage, attribute, uv, texture, uniformArray, instanceIndex, positionWorld,
  positionGeometry, normalViewGeometry, modelViewMatrix, cameraProjectionMatrix, cameraViewMatrix,
} from 'three/tsl';
import { hookU, hookTex } from './looks.js';
import { LIFT as LAMP_LIFT } from '../../game/player-light.js';
import { noiseTexture } from '../noise-texture.js';
import * as IMP from '../../game/impact-pool.js';

const HIDDEN = () => vec4(2, 2, 2, 1); // outside the view: nothing rasterised (the GLSL early-outs)

/* kit.js shadowOnlyMat: casts the static shadow (the shadow pass draws the geometry), nothing in the main pass */
const shadowOnly = () => ({ vertex: HIDDEN(), fragment: vec4(0) });

/* player-light.js groundMesh: the ground round other players, multiplied by the lantern's light at their lamp */
function lampGround(ctx) {
  const lamps = uniformArray(ctx.material.uniforms.playerLamps.value, 'vec4');
  const lantern = hookU('lantern', 'vec3'), lampColor = hookU('lampColor', 'color'), reach = hookU('lampReach', 'vec2'), ambient = hookU('ambient', 'color');
  const mid = varying(lamps.element(instanceIndex).xz); // this disc's lamp (disc i is drawn for lamp i)
  const fragment = Fn(() => {
    const at = positionWorld;
    const best = float(1e9).toVar(), lampAt = vec3(0).toVar(), sum6 = float(0).toVar();
    const fall = l => pow(clamp(float(1).sub(distance(l, at.sub(vec3(0, LAMP_LIFT, 0))).div(reach.x)), 0, 1), reach.y);
    Loop(lamps.array.length, ({ i }) => {
      const L = lamps.element(i);
      If(L.w.lessThan(0.5), () => { Break(); });
      const d = distance(L.xyz, at);
      If(d.lessThan(best), () => { best.assign(d); lampAt.assign(L.xyz); });
      const f2 = fall(L.xyz).toVar(); // a smooth maximum of all the lamps (the GLSL twin): no creases between the cells
      sum6.addAssign(f2.mul(f2).mul(f2).mul(f2).mul(f2).mul(f2));
    });
    If(distance(lampAt.xz, mid).greaterThan(0.02), () => { Discard(); }); // another lamp's ground: its disc draws it
    const real = fall(lantern);
    const gain = lampColor.mul(max(float(0), pow(sum6, 1 / 6).sub(real))).div(ambient.add(lampColor.mul(real)));
    return vec4(min(gain, vec3(1)), 1);
  })();
  return { fragment };
}

/* arena-fx.js: the slash ribbon and the shock ring (blocky noise from the same texture, made the same way: engine/noise-texture.js) */
let NOISE = null;
const noise = at => texture(NOISE || (NOISE = noiseTexture()), at);
function arenaSlash() {
  const arc = hookU('arc', 'float'), r0 = hookU('r0', 'float'), r1 = hookU('r1', 'float'), lift = hookU('lift', 'float'), tilt = hookU('tilt', 'float'), flip = hookU('flip', 'float');
  const head = hookU('head', 'float'), tail = hookU('tail', 'float'), fade = hookU('fade', 'float'), seed = hookU('seed', 'float');
  const colA = hookU('colA', 'color'), colB = hookU('colB', 'color');
  const position = Fn(() => {
    const t = uv();
    const u = select(flip.greaterThan(0.5), float(1).sub(t.x), t.x);
    const a = arc.mul(-0.5).add(u.mul(arc)), r = mix(r0, r1, t.y);
    return vec3(cos(a).mul(r), lift.add(tilt.mul(u.sub(0.5))).add(t.y.mul(0.18)), sin(a).mul(r).negate());
  })();
  const fragment = Fn(() => {
    const t = uv();
    const u = floor(t.x.mul(12)).div(12);
    const behind = head.sub(u);
    const k = clamp(behind.div(tail), 0, 1);
    const on = step(0, behind).mul(step(behind, tail));
    const n = noise(vec2(u.mul(1.7).add(seed), floor(t.y.mul(3)).div(3).mul(0.4))).r;
    const keep = step(k.mul(0.85).add(fade), n.add(0.12));
    const c = mix(colA, colB, k).add(step(0.66, t.y).mul(0.12));
    return vec4(c, on.mul(keep).mul(0.92));
  })();
  return { position, fragment };
}
function arenaShock() {
  const rad = hookU('rad', 'float'), width = hookU('width', 'float'), fade = hookU('fade', 'float'), seed = hookU('seed', 'float');
  const colA = hookU('colA', 'color'), colB = hookU('colB', 'color');
  const position = Fn(() => {
    const t = uv();
    const a = t.x.mul(6.2831853), r = max(float(0), rad.sub(width.mul(float(1).sub(t.y))));
    return vec3(cos(a).mul(r), 0, sin(a).mul(r).negate());
  })();
  const fragment = Fn(() => {
    const t = uv();
    const seg = floor(t.x.mul(28)).div(28);
    const n = noise(vec2(seg.mul(3).add(seed), 0.3)).r;
    const bite = step(n.mul(0.6).add(fade.mul(0.7)), t.y.add(0.25));
    const c = mix(colB, colA, step(0.6, t.y));
    return vec4(c, float(1).sub(fade).mul(0.85).mul(bite));
  })();
  return { position, fragment };
}

/* spirit-fx/element-skill.js makeRibbon: the element skill's arc ribbon */
function skillRibbon() {
  const arc = hookU('arc', 'float'), r0 = hookU('r0', 'float'), r1 = hookU('r1', 'float'), lift = hookU('lift', 'float'), tilt = hookU('tilt', 'float'), bow = hookU('bow', 'float');
  const head = hookU('head', 'float'), tail = hookU('tail', 'float'), fade = hookU('fade', 'float');
  const colA = hookU('colA', 'color'), colB = hookU('colB', 'color');
  const position = Fn(() => {
    const t = uv();
    const a = arc.mul(-0.5).add(t.x.mul(arc)), r = mix(r0, r1, t.y);
    const hump = sin(t.x.mul(3.14159265));
    const y = float(0.22).add(lift.mul(mix(float(1), hump, bow))).add(t.y.mul(0.1)).add(tilt.mul(t.x.sub(0.5)));
    return vec3(cos(a).mul(r), y, sin(a).mul(r).negate());
  })();
  const fragment = Fn(() => {
    const t = uv();
    const u = floor(t.x.mul(12)).div(12);
    const behind = head.sub(u);
    const k = clamp(behind.div(tail), 0, 1);
    const on = step(0, behind).mul(step(behind, tail));
    const c = mix(colA, colB, k).add(step(0.62, t.y).mul(0.14));
    return vec4(c, on.mul(float(1).sub(fade)).mul(0.92));
  })();
  return { position, fragment };
}

/* boxes/pools.js SpritePool: GPU sprites of the box opening (instanced attributes, one clock) */
function bbSprite() {
  const uTime = hookU('uTime', 'float'), uCenter = hookU('uCenter', 'vec3'), uK = hookU('uK', 'float');
  const aP0 = attribute('aP0', 'vec3'), aV = attribute('aV', 'vec3'), aT = attribute('aT', 'vec4'), aM = attribute('aM', 'vec4'), aC = attribute('aC', 'vec3'), aR = attribute('aR', 'vec2');
  const vertex = Fn(() => {
    const age = uTime.sub(aT.x);
    const u = age.div(aT.y), drag = aM.y;
    const e = float(1).sub(exp(drag.negate().mul(age))).div(max(drag, 1e-6)), vty = aM.x.negate().div(max(drag, 1e-6));
    const pDrag = aP0.add(vec3(aV.x.mul(e), vty.mul(age).add(aV.y.sub(vty).mul(e)), aV.z.mul(e)));
    const pFree = aP0.add(aV.mul(age)).add(vec3(0, aM.x.mul(-0.5).mul(age).mul(age), 0));
    const p = select(drag.greaterThan(0.001), pDrag, pFree).toVar();
    If(aM.z.notEqual(0), () => {
      const a = aM.z.mul(age), c = cos(a), s = sin(a);
      const d = p.xz.sub(uCenter.xz);
      p.assign(vec3(uCenter.x.add(c.mul(d.x).sub(s.mul(d.y))), p.y, uCenter.z.add(s.mul(d.x).add(c.mul(d.y)))));
    });
    const sh = aT.w;
    const f0 = select(sh.lessThan(0.5), float(1).sub(u.mul(u)),
      select(sh.lessThan(1.5), sin(u.mul(3.14159)),
        select(sh.lessThan(2.5), min(float(1), u.mul(8)).mul(float(1).sub(u.mul(u))),
          min(float(1), age.mul(4)).mul(min(float(1), aT.y.sub(age).mul(2))))));
    const f = f0.mul(float(1).sub(aM.w.mul(sin(age.mul(19).add(aR.x.mul(7))).mul(0.5).add(0.5))));
    const mv = modelViewMatrix.mul(vec4(p, 1)).toVar();
    const ang = aR.x.add(aR.y.mul(age)), ca = cos(ang), sa = sin(ang);
    const q = positionGeometry;
    mv.xy.addAssign(vec2(ca.mul(q.x).sub(sa.mul(q.y)), sa.mul(q.x).add(ca.mul(q.y))).mul(aT.z).mul(f));
    return select(age.lessThan(0).or(age.greaterThan(aT.y)), HIDDEN(), cameraProjectionMatrix.mul(mv));
  })();
  const fragment = Fn(() => {
    const t = hookTex('uTex', uv());
    return vec4(aC.mul(t.rgb), t.a.mul(uK));
  })();
  return { vertex, fragment };
}
/* boxes/pools.js RingPool: GPU rings on the ground */
function bbRing() {
  const uTime = hookU('uTime', 'float');
  const aR = attribute('aR', 'vec4'), aP = attribute('aP', 'vec3'), aC = attribute('aC', 'vec4');
  const age = uTime.sub(aR.x), p = age.div(aR.y);
  const vertex = Fn(() => {
    const e = float(1).sub(float(1).sub(p).mul(float(1).sub(p)));
    const s = aR.z.add(aR.w.sub(aR.z).mul(e));
    const clip = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(aP.add(positionGeometry.mul(s)), 1));
    return select(age.lessThan(0).or(age.greaterThan(aR.y)), HIDDEN(), clip);
  })();
  const fragment = vec4(aC.rgb, aC.a.mul(float(1).sub(p)));
  return { vertex, fragment };
}
/* boxes/shine.js haloShell: a BackSide additive shell, brightest straight behind the middle */
function bbHalo() {
  const color = hookU('uColor', 'color'), opacity = hookU('uOpacity', 'float');
  const f = varying(vertexStage(abs(normalViewGeometry.z)));
  return { fragment: vec4(color, opacity.mul(pow(f, 1.6))) };
}
/* flair/flair-effects.js SheenEffect: a band of light sweeping up the clothes (CUT: skips the skin's see-through pixels) */
function flairSheen(ctx) {
  const uTime = hookU('uTime', 'float'), uK = hookU('uK', 'float'), uBase = hookU('uBase', 'float'), uColor = hookU('uColor', 'color');
  const cut = !!(ctx.material.defines && ctx.material.defines.CUT);
  const fragment = Fn(() => {
    if (cut) If(hookTex('uMap', uv()).a.lessThan(0.5), () => { Discard(); });
    const w = positionWorld;
    const p = w.y.sub(uBase).add(w.x.add(w.z).mul(0.25));
    const c = mod(uTime.mul(1.25), 3.4).sub(0.7);
    const b = float(1).sub(smoothstep(0, 0.16, abs(p.sub(c)))).add(float(1).sub(smoothstep(0, 0.05, abs(p.sub(c).sub(0.24)))).mul(0.35));
    return vec4(uColor.mul(b).mul(uK), b.mul(uK));
  })();
  return { fragment };
}

/* game/impact-pool.js: every blow of fx.js fxImpact in one pool, played from the particle clock (its GLSL VS) */
function impactPool() {
  const T = hookU('uGpTime', 'float');
  const aBlow = attribute('aBlow', 'vec4'), aSet = attribute('aSet', 'vec4'), aPart = attribute('aPart', 'vec4'), aPart2 = attribute('aPart2', 'vec4');
  const vertex = Fn(() => {
    const P = positionGeometry;
    const t = T.sub(aBlow.w).mul(aSet.y).toVar();
    const pop = select(t.lessThan(IMP.POP_SEC), float(0.45).add(t.div(IMP.POP_SEC).mul(0.65)), max(float(1), float(1.1).sub(t.sub(IMP.POP_SEC).mul(2.5))));
    const b = max(float(0), t.sub(IMP.BREAK_SEC).div(IMP.IMPACT_SEC - IMP.BREAK_SEC)).toVar();
    const still = aSet.z.greaterThan(0.5);
    const p = vec3(0).toVar(), hide = float(0).toVar();
    If(aPart.x.lessThan(0.5), () => {
      const core = max(float(0.001), float(1).sub(b.mul(select(still, float(1), float(2.6)))));
      If(core.lessThanEqual(0.001), () => { hide.assign(1); });
      p.assign(aPart.yzw.add(P.mul(core)));
    }).ElseIf(aPart.x.lessThan(1.5), () => {
      If(b.lessThanEqual(0).or(still), () => { hide.assign(1); });
      const k = max(float(0), b.sub(aPart2.x).div(float(1).sub(aPart2.x)));
      const o = float(1).sub(float(1).sub(k).mul(float(1).sub(k)));
      const r = aPart.z.add(aPart.w.mul(o)), a = aPart.y.add(aPart2.y.mul(o)), c = cos(a), sn = sin(a);
      const q = P.mul(max(float(0.001), float(1).sub(k.mul(k))));
      p.assign(vec3(cos(aPart.y).mul(r), sin(aPart.y).mul(r), 0).add(vec3(c.mul(q.x).sub(sn.mul(q.y)), sn.mul(q.x).add(c.mul(q.y)), q.z)));
    }).Else(() => {
      If(b.lessThanEqual(0), () => { hide.assign(1); });
      const r = float(0.3).add(aPart.z.mul(float(1).sub(float(1).sub(b).mul(float(1).sub(b)))));
      const ang = t.mul(aPart.w), c = cos(ang), sn = sin(ang); // Euler XYZ (ang, ang, 0)
      const q = P.mul(max(float(0.001), aPart2.x.mul(float(1).sub(b.mul(b)))));
      const rq = vec3(c.mul(q.x).add(sn.mul(q.z)), sn.mul(sn).mul(q.x).add(c.mul(q.y)).sub(sn.mul(c).mul(q.z)), c.mul(sn).negate().mul(q.x).add(sn.mul(q.y)).add(c.mul(c).mul(q.z)));
      p.assign(vec3(cos(aPart.y).mul(r), sin(aPart.y).mul(r).sub(b.mul(b).mul(0.3)), 0.1).add(rq));
    });
    const mv = cameraViewMatrix.mul(vec4(aBlow.xyz, 1)).xyz.add(p.mul(aSet.x).mul(pop)).add(vec3(0, 0, IMP.TO_CAMERA_M));
    const dead = hide.greaterThan(0.5).or(t.lessThan(0)).or(t.greaterThanEqual(IMP.IMPACT_SEC));
    return select(dead, HIDDEN(), cameraProjectionMatrix.mul(vec4(mv, 1)));
  })();
  return { vertex, fragment: vec4(attribute('color', 'vec3'), 1) };
}

const TWINS = { impactPool, shadowOnly, lampGround, arenaSlash, arenaShock, skillRibbon, bbSprite, bbRing, bbHalo, flairSheen };
/** The twin of a ShaderMaterial named `name`, or null. */
export function shaderTwin(name, ctx) {
  const f = TWINS[name];
  return f ? f(ctx) : null;
}
