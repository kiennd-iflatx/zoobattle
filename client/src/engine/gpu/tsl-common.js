/**
 * TSL pieces of the classic look, shared by the WebGPU materials (node-materials.js, looks.js, gpu-renderer.js).
 * Each repeats one GLSL piece of the classic path: keep them in step with it.
 */
import { Fn, float, max, min, smoothstep, mix, exp, select, pow, saturate } from 'three/tsl';
import { TAME, SHOULDER } from '../kit.js';

/** kit.js tameWhite(): bright colours with little hue pressed towards ~0.72 (whites keep their steps). */
export const tameWhite = Fn(([c]) => {
  const hi = max(max(c.r, c.g), c.b), lo = min(min(c.r, c.g), c.b);
  const safe = max(hi, 1e-5);
  const sat = hi.sub(lo).div(safe);
  const k = float(TAME.knee).add(hi.sub(TAME.knee).mul(TAME.slope)).div(safe);
  const f = mix(k, float(1), smoothstep(TAME.satFrom, TAME.satTo, sat));
  return select(hi.greaterThan(TAME.knee), c.mul(f), c);
});

/** kit.js shoulderLight(): the lit colour rolls off above the knee, the hue kept. */
export const shoulderLight = Fn(([c]) => {
  const K = SHOULDER.knee, hi = max(max(c.r, c.g), c.b);
  const to = float(K).add(float(1 - K).mul(float(1).sub(exp(hi.sub(K).div(1 - K).negate()))));
  return select(hi.greaterThan(K), c.mul(to.div(max(hi, 1e-5))), c);
});

/** look.js's old point-light falloff: pow(saturate(1 - d / distance), decay), 1 when distance or decay is 0. */
export function r128Falloff(d, cutoff, decay) {
  return select(cutoff.greaterThan(0).and(decay.greaterThan(0)), pow(saturate(d.div(cutoff).negate().add(1)), decay), float(1));
}
