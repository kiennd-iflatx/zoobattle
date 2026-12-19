/**
 * The Phong cách parts of every wearer on the main screen drawn in batches: each look builds its parts as plain meshes
 * (shared shapes, materials made once per look: flair-effects.js MATS) and animates them as before; once a frame, just
 * before the main scene is drawn, the visible plain parts are gathered by (shape, material) into ONE InstancedMesh each
 * (their world matrices copied) and the originals stay out of that frame. Twenty wearers of the same halo cost the
 * halo's 4 draw calls, not 80. Only parts a batch draws the same way are taken: a plain mesh, no shader hook of its own
 * (the Xa Xỉ metal, the night lantern copies, the body sheen keep their own draw), no morphs, no per-draw callback,
 * not mirrored (unless both sides draw).
 * Previews in another scene (the bag) are not touched.
 *
 *   batchFlair(group) / unbatchFlair(group)   flair.js FlairEffect: the groups of a worn look
 *   flairBatchStats()                         { parts, batches } of the last frame (labs, meter)
 *   setFlairBatch(on)                         off: every part draws itself again (measuring)
 */
import * as THREE from 'three';
import { getEngine, getWorld } from '../state.js';
import { onSceneRender, hookScene } from '../scene-hooks.js';

const roots = new Set();
let on = true;
export function batchFlair(g) { if (g) { roots.add(g); hookScene(); } }
export function unbatchFlair(g) { roots.delete(g); }

const BASE_HOOK = THREE.Material.prototype.onBeforeCompile, BASE_DRAW = THREE.Object3D.prototype.onBeforeRender;
/** A part the batch draws exactly as the mesh would. */
function plain(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh) return false;
  const m = o.material;
  if (!m || Array.isArray(m) || m.isShaderMaterial || m.onBeforeCompile !== BASE_HOOK || (m.userData && m.userData.luxeHook)) return false;
  if (o.onBeforeRender !== BASE_DRAW || o.customDepthMaterial || o.customDistanceMaterial || o.layers.mask !== 1) return false;
  const g = o.geometry;
  return !!g && !g.isInstancedBufferGeometry && !(g.morphAttributes && Object.keys(g.morphAttributes).length);
}

const IDLE_FRAMES = 600; // ten seconds at 60 fps
const batches = new Map(); // key → { mesh, cap, n }
const buckets = new Map(); // key → [objects] (this frame)
const hidden = [];
const _fr = new THREE.Frustum(), _pv = new THREE.Matrix4();
let stats = { parts: 0, batches: 0 };

function batchOf(key, o, n) {
  let b = batches.get(key);
  if (b && b.cap >= n) return b;
  const cap = Math.max(16, n * 2, b ? b.cap * 2 : 0);
  if (b) { if (b.mesh.parent) b.mesh.parent.remove(b.mesh); b.mesh.dispose(); }
  // its own copy of the material: a material drawn both by a plain mesh (a mirrored part, a preview) and by an
  // InstancedMesh made three pick its shader program again at every switch, every frame (2026-12-08)
  const mat = b ? b.mesh.material : o.material.clone();
  const mesh = new THREE.InstancedMesh(o.geometry, mat, cap);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = o.castShadow; mesh.receiveShadow = o.receiveShadow;
  mesh.renderOrder = o.renderOrder;
  mesh.name = 'flair-batch';
  mesh.userData.fx = true;
  b = { mesh, cap, n: 0, src: o.material, ver: o.material.version };
  batches.set(key, b);
  return b;
}

// What a look may change on its material while worn (a fade, a blink, a swapped map): copied to the batch's copy
const LIVE = ['opacity', 'transparent', 'visible', 'alphaTest', 'side', 'depthWrite', 'depthTest', 'blending', 'map', 'alphaMap', 'emissiveMap', 'emissiveIntensity', 'toneMapped', 'fog'];
function sync(b) {
  const s = b.src, m = b.mesh.material;
  if (m.color && s.color) m.color.copy(s.color);
  if (m.emissive && s.emissive) m.emissive.copy(s.emissive);
  for (const k of LIVE) if (m[k] !== s[k]) m[k] = s[k];
  if (s.version !== b.ver) { b.ver = s.version; m.needsUpdate = true; }
}

function gather(root, scene) {
  // drawn on the main screen: every parent visible, up to the scene
  let top = root;
  for (; top.parent; top = top.parent) if (!top.visible) return;
  if (top !== scene) return;
  root.traverseVisible(o => {
    if (!plain(o)) return;
    if (o.frustumCulled && !_fr.intersectsObject(o)) return;
    // a mirrored part (a wing scaled by −1) turns its faces inside out: an instance cannot say so, it keeps its own draw
    if (o.material.side !== THREE.DoubleSide && o.matrixWorld.determinant() < 0) return;
    const key = o.geometry.id + ':' + o.material.id + ':' + o.renderOrder + ':' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0);
    let list = buckets.get(key);
    if (!list) buckets.set(key, list = []);
    list.push(o);
  });
}

function before(renderer, scene, camera) {
  after(); // (a render that threw last frame left its parts hidden)
  const eng = getEngine(), w = getWorld();
  if (!eng || camera !== eng.camera || !w || !w.dynamicRoot) return;
  if (!on || (!roots.size && !batches.size)) return;
  _fr.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const list of buckets.values()) list.length = 0;
  for (const r of roots) {
    if (!r.parent) { roots.delete(r); continue; }
    gather(r, scene);
  }
  for (const b of batches.values()) b.idle = (b.idle || 0) + 1;
  let parts = 0, used = 0;
  for (const [key, list] of buckets) {
    const n = list.length;
    if (!n) { const b = batches.get(key); if (b) b.mesh.visible = false; buckets.delete(key); continue; }
    const b = batchOf(key, list[0], n); b.idle = 0;
    const arr = b.mesh.instanceMatrix.array;
    sync(b);
    for (let i = 0; i < n; i++) {
      const o = list[i];
      arr.set(o.matrixWorld.elements, i * 16);
      o.visible = false; // out of this frame only (put back after the render)
      hidden.push(o);
    }
    b.mesh.count = n;
    b.mesh.visible = true;
    b.mesh.instanceMatrix.clearUpdateRanges(); b.mesh.instanceMatrix.addUpdateRange(0, n * 16); b.mesh.instanceMatrix.needsUpdate = true;
    if (b.mesh.parent !== w.dynamicRoot) { if (b.mesh.parent) b.mesh.parent.remove(b.mesh); w.dynamicRoot.add(b.mesh); }
    parts += n; used++;
  }
  for (const [key, b] of batches) {
    if (!buckets.has(key)) b.mesh.visible = false;
    // a look nobody wears any more (Sở Thú's walkers come and go): its batch goes after a while, with the geometry and model tree it holds
    if (b.idle > IDLE_FRAMES) { if (b.mesh.parent) b.mesh.parent.remove(b.mesh); b.mesh.dispose(); b.mesh.material.dispose(); batches.delete(key); }
  }
  stats = { parts, batches: used };
}
function after() {
  if (!hidden.length) return;
  for (const o of hidden) o.visible = true;
  hidden.length = 0;
}

onSceneRender(before, after);
