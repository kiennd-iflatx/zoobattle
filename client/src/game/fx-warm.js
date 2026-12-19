/**
 * The effects' shaders made at world load (app.js enterGame), not on the frame an effect first shows: each new kind of
 * material compiles there, a stall of tens of milliseconds on an old tablet (the first ring, the first cast, the first
 * Linh Thú aura). Stand-ins of every shared effect material (fx.js rings / puffs / sparks / impacts, the Linh Thú auras'
 * stage, the skill pieces' stage, the pixel blocks) are compiled with the scene's lights: classic renderer at once
 * (`compile`), WebGPU in the background (`compileAsync`, with the world's own precompile). The stand-ins share the
 * effects' geometry and materials; the few instance buffers made for them are freed after.
 */
import * as THREE from 'three';
import { getEngine, getWorld } from './state.js';
import { gpuParticleWarmers } from './gpu-particles.js';
import { impactWarmers } from './fx.js';
import { auraWarmers } from './spirit-aura.js';
import { stageWarmers } from './skill-fx/stage.js';
import { pixelFxWarmer } from './pixel-fx.js';

/** A mesh drawn with `m`'s material and instancing (not `m` itself: it may be in the scene already). */
function like(m, temp) {
  if (!m.isInstancedMesh) { const c = new THREE.Mesh(m.geometry, m.material); return c; }
  const c = new THREE.InstancedMesh(m.geometry, m.material, 1);
  if (m.instanceColor) c.setColorAt(0, new THREE.Color(0xffffff));
  temp.push(c);
  return c;
}

export function warmEffects() {
  const eng = getEngine(), w = getWorld();
  if (!eng || !w || !w.dynamicRoot) return;
  const g = new THREE.Group(), temp = [], geos = new Set();
  g.name = 'fx-warm';
  try {
    for (const m of gpuParticleWarmers()) g.add(m);
    for (const m of auraWarmers()) g.add(like(m, temp));
    for (const m of stageWarmers()) { g.add(m); temp.push(m); geos.add(m.geometry); }
    const px = pixelFxWarmer(); g.add(px); temp.push(px); geos.add(px.geometry);
    for (const m of impactWarmers()) g.add(m);
  } catch (e) { console.error(e); return; }
  g.position.set(0, -50, 0); // compiled, never drawn
  for (const o of g.children) o.frustumCulled = false;
  w.dynamicRoot.add(g);
  g.updateMatrixWorld(true);
  const done = () => { if (g.parent) g.parent.remove(g); for (const o of temp) o.dispose(); for (const x of geos) x.dispose(); };
  try {
    const r = eng.renderer.compile(g, eng.camera, eng.scene);
    if (r && typeof r.then === 'function') r.then(done, done); else done();
  } catch (e) { console.error(e); done(); }
}
