/**
 * Work done just before the main scene is drawn (its world matrices final, the camera placed) and right after, shared
 * by the effect batches (spirit-aura.js stage, flair/flair-batch.js): one chain on the scene's onBeforeRender /
 * onAfterRender (both renderers call them), installed once on the engine's scene. A callback checks the camera itself
 * (the main one: other passes, a preview, the minimap, draw what the last main frame left).
 *
 *   onSceneRender(before, after?)   before(renderer, scene, camera), after(renderer, scene, camera)
 *   hookScene()                     put the chain on the current engine scene (true when there is one)
 */
import { getEngine } from './state.js';

const befores = [], afters = [];
let hooked = null;

export function onSceneRender(before, after = null) {
  if (before) befores.push(before);
  if (after) afters.push(after);
  hookScene();
}

export function hookScene() {
  const eng = getEngine(), scene = eng && eng.scene;
  if (!scene) return false;
  if (hooked === scene) return true;
  const prevB = scene.onBeforeRender, prevA = scene.onAfterRender;
  scene.onBeforeRender = function (renderer, sc, camera, target) {
    prevB.call(this, renderer, sc, camera, target);
    for (const f of befores) { try { f(renderer, sc, camera); } catch (e) { console.error(e); } }
  };
  scene.onAfterRender = function (renderer, sc, camera, target) {
    for (const f of afters) { try { f(renderer, sc, camera); } catch (e) { console.error(e); } }
    prevA.call(this, renderer, sc, camera, target);
  };
  hooked = scene;
  return true;
}
