/**
 * WebGPU twin of look.js's steady shadow edges: three's PCFShadowFilter (5 Vogel-disk taps, each a hardware 2×2
 * compare) without the per-pixel noise turn, so a face half in its own shadow does not become crawling dots.
 * Set on the sun only (`light.shadow.filterNode`); every other light keeps three's own filter.
 */
import { Fn, texture, vec2, add, reference, renderGroup } from 'three/tsl';

const SAMPLES = 5, GOLDEN = 2.399963229728653;
/** three's vogelDiskSample(i, 5, phi = 0): fixed offsets in texels. */
export const STEADY_TAPS = Array.from({ length: SAMPLES }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / SAMPLES), t = i * GOLDEN;
  return [Math.cos(t) * r, Math.sin(t) * r];
});

const steadyPcf = Fn(({ depthTexture, shadowCoord, shadow, depthLayer }) => {
  const mapSize = reference('mapSize', 'vec2', shadow).setGroup(renderGroup);
  const radius = reference('radius', 'float', shadow).setGroup(renderGroup);
  const step = vec2(1).div(mapSize).mul(radius);
  const tap = ([x, y]) => {
    let d = texture(depthTexture, shadowCoord.xy.add(vec2(x, y).mul(step)));
    if (depthTexture.isArrayTexture) d = d.depth(depthLayer);
    return d.compare(shadowCoord.z);
  };
  return add(...STEADY_TAPS.map(tap)).mul(1 / SAMPLES);
});

/** The sun's shadow filtered without screen noise (WebGPURenderer reads `shadow.filterNode`). */
export function steadyShadow(light) {
  light.shadow.filterNode = steadyPcf;
}
