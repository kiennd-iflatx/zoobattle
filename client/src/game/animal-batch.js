/**
 * Animals drawn as ONE batched mesh: the zoo's animals in their pens and on the plaza, the animals of a Làng home,
 * other players' companions and Linh Thú. Each is a rigid skin already (rigid-skin.js: one skinned mesh per
 * material, whose bones are the model's own meshes); here the skins' geometry is copied once into a shared vertex
 * pool, and every frame each bone's world matrix (what the model's own tree worked out: AnimalAI.pose, the follow
 * code, a game) goes into a float data texture. The vertex shader (animal-batch-shader.js) puts each vertex through
 * its bone, so the batch draws exactly what the skin would have, in one draw call (+ one in the shadow pass) for all.
 *  - The model is untouched: it stays in the scene, posed, visible, raycast, measured as before. Only its skin is
 *    culled (rigid-skin.js cullSkin: kept updating and checking itself, not drawn) while the batch draws it, so the
 *    swap is in place, never a pop. What the skin did not hold (an aura, a golden ring, a textured or see-through
 *    part, effects, Phong cách) is still drawn by the model.
 *  - A skin dropped (a part recoloured: the raid's paint, a chaos brighten, arena glow) or built again leaves the
 *    batch at once; the model draws its parts as before.
 *  - Not batched (animal-batch-rules.js batchable): a room event's animals, my own companion and team, disguises.
 *    Only skins in the plain vertex-colour toon material go in (batchableMat).
 *  - Hand-over: a copied animal keeps its skin one frame ('wait': the copy's buffers go up with that frame), then the
 *    skin is culled and the batch draws it ('on'). The batch is written in the render itself (onBeforeShadow /
 *    onBeforeRender, once a frame), after three.js worked out this frame's matrices: never a frame behind its model.
 *  - An animal not visible (off camera: app.js activeAnimals; a follower left out by crowd-lod.js) collapses in the
 *    shader (its header); one not seen for UNUSED_MS gives its place back.
 * `?instAnimals=0` turns it off, `?instAnimals=tint` tints every batched animal (debug shots). Quality: pool sizes in
 * animal-batch-rules.js ANIMAL_INST (past them the next animals stay skins).
 * Removable: this file + animal-batch-rules.js + animal-batch-shader.js, the call in app.js and the cullSkin /
 * skinAlive / skinSource exports of rigid-skin.js.
 */
import * as THREE from 'three';
import { getEngine } from './state.js';
import { Settings } from './settings.js';
import { kit, vertexColorMat } from '../engine/kit.js';
import { origin } from './player-light.js';
import { cullSkin, skinAlive, skinSource, rigidGeometry } from './rigid-skin.js';
import { FAR_ON, farPlan } from './far-lod.js';
import {
  ANIMAL_INST, SCHUNK, TEX_W, texRows, slotFloat, instAnimalsMode, batchable, batchableMat, slotsFor, pickCopies,
  nextState, ChunkPool, chunksFor, poolIndex, VCHUNK, ICHUNK, lodWanted, LOD_SWAPS, focalPx, projectedPx, castWanted, poseStride, pxSaveMode, cameraFocal, slowPoseOk,
} from './animal-batch-rules.js';
import { animVertexHook, animEmissiveHook, animRecvHook, animTintHook, animFlashHook } from './animal-batch-shader.js';

const SAVE = pxSaveMode(typeof location !== 'undefined' ? location.search : '');
const MODE = instAnimalsMode(typeof location !== 'undefined' ? location.search : '');
const EVERY_MS = 250;    // the waiting animals are looked at 4 times a second
const BAKES = 16;        // animals copied per look (a pen area comes in over ~1 s)
const UNUSED_MS = 3000;  // a copied animal not seen this long gives its place back

let on = MODE !== 'off';
let q = null, cfg = null, mesh = null, geo = null, data = null, tex = null, vpool = null, ipool = null, spool = null;
// pending: the frame's update ran, the next render writes the bones once (renderer-independent: WebGPU has no
// info.render.frame, so a guard on it wrote the first frame only and every batched animal stayed collapsed)
let A = null, compiled = false, lastAt = 0, pending = false, lastMe = null;
const uniforms = { uAnim: { value: null } };
const recs = new Map();      // animal → { a, skins, bones, v, i, s, state, seen }
const rejected = new WeakMap(); // animal → its _rigidSkins list when it was found to have no batchable skin
const packs = new WeakMap(); // skin geometry → Map(colour hex → packed arrays)
const fars = new WeakMap();  // skin geometry → its far level { geo, bones: indexes of the skin's bones kept } (far-lod.js)
const stats = { copied: 0, copyMs: 0, copyMax: 0, released: 0, full: 0, drawn: 0, bones: 0, frames: 0, frameMs: 0, far: 0, swaps: 0 };
const BASE_HOOK = THREE.Material.prototype.onBeforeCompile;
const _one = new THREE.Color(1, 1, 1);

/** The batch on / off at run time (measuring the same scene both ways; `?instAnimals=0` starts it off). */
export function setAnimalBatchOn(v) { on = !!v; if (!on) releaseAll(); }
export const animalBatchOn = () => on;

function setup() {
  const quality = Settings.get('quality');
  const want = ANIMAL_INST[quality] ? quality : 'medium';
  if (q === want && mesh) return compiled;
  const eng = getEngine();
  if (!eng || !eng.renderer) return false;
  dispose();
  q = want; cfg = ANIMAL_INST[q];
  const nv = chunksFor(cfg.verts, VCHUNK), ni = chunksFor(cfg.idx, ICHUNK), ns = chunksFor(cfg.slots, SCHUNK);
  vpool = new ChunkPool(nv); ipool = new ChunkPool(ni); spool = new ChunkPool(ns);
  const rows = texRows(ns * SCHUNK);
  data = new Float32Array(TEX_W * rows * 4);
  tex = new THREE.DataTexture(data, TEX_W, rows, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  uniforms.uAnim.value = tex;
  const V = nv * VCHUNK, dyn = a => { a.setUsage(THREE.DynamicDrawUsage); return a; };
  A = {
    pos: dyn(new THREE.BufferAttribute(new Float32Array(V * 3), 3)),
    nor: dyn(new THREE.BufferAttribute(new Int8Array(V * 4), 4, true)),
    col: dyn(new THREE.BufferAttribute(new Uint8Array(V * 4), 4, true)),
    anim: dyn(new THREE.BufferAttribute(new Uint16Array(V * 2), 2)),
    idx: dyn(new THREE.BufferAttribute(new Uint32Array(ni * ICHUNK), 1)),
  };
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', A.pos); geo.setAttribute('normal', A.nor); geo.setAttribute('color', A.col);
  geo.setAttribute('aAnim', A.anim); geo.setIndex(A.idx);
  geo.setDrawRange(0, 0);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  // the skins' own look: kit.js toon (ramp, TAME, SHOULDER), vertex colours, smooth normals (a skin's copy of the
  // material has no flatShading: the boxes' own normals, the same picture)
  const mat = kit.toonMat({ color: 0xffffff, vertexColors: true, flatShading: false });
  const tint = MODE === 'tint';
  mat.onBeforeCompile = sh => { animVertexHook(sh, uniforms); animEmissiveHook(sh); animRecvHook(sh); if (tint) animTintHook(sh); animFlashHook(sh); };
  mat.customProgramCacheKey = () => 'animInst' + (tint ? 'T' : '');
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = sh => { animVertexHook(sh, uniforms, true); };
  depth.customProgramCacheKey = () => 'animInstDepth2';
  mesh = new THREE.Mesh(geo, mat);
  mesh.customDepthMaterial = depth;
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.name = 'animal-inst';
  mesh.userData.fx = true; mesh.raycast = () => {};
  mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false; // at the origin: the vertices are placed in the world
  mesh.onBeforeShadow = write;
  mesh.onBeforeRender = write;
  mesh.visible = false;
  eng.scene.add(mesh);
  compiled = false;
  const mine = mesh;
  const done = () => { if (mesh === mine) compiled = true; };
  try { eng.renderer.compileAsync(mesh, eng.camera, eng.scene).then(done, done); } catch (e) { done(); }
  return false;
}

function dispose() {
  releaseAll();
  if (mesh) { mesh.parent && mesh.parent.remove(mesh); geo.dispose(); mesh.material.dispose(); mesh.customDepthMaterial.dispose(); tex.dispose(); }
  mesh = geo = tex = data = A = null; vpool = ipool = spool = null; q = null; compiled = false;
}

/* ── An animal's skins into the pool ───────────────────────────── */
/** The skins of `a` the batch can draw (live, plain vertex-colour toon, no own depth; all casting shadows or none and all
 * receiving them or none, as the first: two flags an animal). */
function skinsOf(a) {
  const list = a.g._rigidSkins;
  if (!list) return null;
  const ramp = vertexColorMat().gradientMap, out = [];
  for (const sm of list) {
    if (!skinAlive(sm) || sm.renderOrder !== 0 || (out.length && (sm.receiveShadow !== out[0].receiveShadow || sm.castShadow !== out[0].castShadow))) continue;
    const src = skinSource(sm);
    if (src.depth || !batchableMat(src.mat, { baseHook: BASE_HOOK, ramp })) continue;
    if (origin(sm.material).map) continue;
    out.push(sm);
  }
  return out.length ? out : null;
}

/** A skin geometry in the pool's formats (cached: every panda shares one), its colour folded into the vertices. */
function packed(g, color) {
  let m = packs.get(g);
  if (!m) packs.set(g, m = new Map());
  const key = color.getHex();
  let p = m.get(key);
  if (p) return p;
  const a = g.attributes, n = a.position.count, ni = g.index ? g.index.count : n;
  p = { n, ni, pos: new Float32Array(n * 3), nor: new Int8Array(n * 4), col: new Uint8Array(n * 4), bone: new Uint16Array(n), idx: new Uint32Array(ni) };
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    p.pos[i * 3] = a.position.getX(i); p.pos[i * 3 + 1] = a.position.getY(i); p.pos[i * 3 + 2] = a.position.getZ(i);
    v.fromBufferAttribute(a.normal, i).normalize();
    p.nor[i * 4] = Math.round(v.x * 127); p.nor[i * 4 + 1] = Math.round(v.y * 127); p.nor[i * 4 + 2] = Math.round(v.z * 127);
    const r = a.color ? a.color.getX(i) : 1, gg = a.color ? a.color.getY(i) : 1, b = a.color ? a.color.getZ(i) : 1;
    p.col[i * 4] = Math.min(255, Math.round(r * color.r * 255)); p.col[i * 4 + 1] = Math.min(255, Math.round(gg * color.g * 255));
    p.col[i * 4 + 2] = Math.min(255, Math.round(b * color.b * 255)); p.col[i * 4 + 3] = 255;
    p.bone[i] = a.skinIndex.getX(i);
  }
  for (let k = 0; k < ni; k++) p.idx[k] = g.index ? g.index.getX(k) : k;
  m.set(key, p);
  return p;
}

/**
 * The far level of a skin (far-lod.js: the same bones, a box a part, the tiny parts gone with their bones), made once per
 * skin geometry as a species shares it. `keep`: the skin's bones the far faces still use, in order (the bone ids of the
 * far geometry count them).
 */
function farOf(sm) {
  let f = fars.get(sm.geometry);
  if (f !== undefined) return f;
  const { list, keep } = farPlan(sm._rigid.parts.map(p => ({ geometry: p.o.geometry, fold: p.fold, flip: p.flip })), Math.max(0.05, (sm._rigid.rest.radius - 0.3) / 1.6));
  f = FAR_ON && list.length ? { geo: rigidGeometry(list, { withColor: true }), keep } : null;
  fars.set(sm.geometry, f);
  return f;
}
const canFar = skins => FAR_ON && skins.every(sm => farOf(sm));

/** Add update ranges for these chunks (runs of neighbours merged). */
function touch(attr, chunks, size) {
  const s = chunks.slice().sort((x, y) => x - y), k = attr.itemSize;
  for (let i = 0; i < s.length;) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    attr.addUpdateRange(s[i] * size * k, (j - i + 1) * size * k);
    i = j + 1;
  }
  attr.needsUpdate = true;
}

/** Copy `a` into the pools; null (nothing taken) when they are full. */
function copy(a, skins, far = false) {
  const t0 = performance.now();
  const bones = [], parts = [];
  let nv = 0, ni = 0;
  for (const sm of skins) {
    const f = far ? farOf(sm) : null;
    const p = packed(f ? f.geo : sm.geometry, origin(sm.material).color || _one);
    parts.push({ p, b0: bones.length });
    if (f) for (const i of f.keep) bones.push(sm.skeleton.bones[i]); else for (const b of sm.skeleton.bones) bones.push(b);
    nv += p.n; ni += p.ni;
  }
  const vc = vpool.alloc(chunksFor(nv, VCHUNK));
  if (!vc) return null;
  const ic = ipool.alloc(chunksFor(ni, ICHUNK));
  if (!ic) { vpool.free(vc); return null; }
  const sc = spool.alloc(chunksFor(slotsFor(bones.length), SCHUNK));
  if (!sc) { vpool.free(vc); ipool.free(ic); return null; }
  const P = A.pos.array, N = A.nor.array, C = A.col.array, W = A.anim.array, I = A.idx.array;
  const head = poolIndex(sc, 0, SCHUNK);
  let v0 = 0, i0 = 0;
  for (const { p, b0 } of parts) {
    for (let i = 0; i < p.n; i++) {
      const k = poolIndex(vc, v0 + i, VCHUNK);
      P[k * 3] = p.pos[i * 3]; P[k * 3 + 1] = p.pos[i * 3 + 1]; P[k * 3 + 2] = p.pos[i * 3 + 2];
      N[k * 4] = p.nor[i * 4]; N[k * 4 + 1] = p.nor[i * 4 + 1]; N[k * 4 + 2] = p.nor[i * 4 + 2]; N[k * 4 + 3] = 0;
      C[k * 4] = p.col[i * 4]; C[k * 4 + 1] = p.col[i * 4 + 1]; C[k * 4 + 2] = p.col[i * 4 + 2]; C[k * 4 + 3] = 255;
      W[k * 2] = poolIndex(sc, 1 + b0 + p.bone[i], SCHUNK); W[k * 2 + 1] = head;
    }
    for (let k = 0; k < p.ni; k++) I[poolIndex(ic, i0 + k, ICHUNK)] = poolIndex(vc, v0 + p.idx[k], VCHUNK);
    v0 += p.n; i0 += p.ni;
  }
  for (let k = i0; k < ic.length * ICHUNK; k++) I[poolIndex(ic, k, ICHUNK)] = 0; // the rest of the last chunk: nothing
  for (const at of [A.pos, A.nor, A.col, A.anim]) touch(at, vc, VCHUNK);
  touch(A.idx, ic, ICHUNK);
  geo.setDrawRange(0, ipool.top * ICHUNK);
  data.fill(0, slotFloat(head), slotFloat(head) + 12); // not shown until it is handed over
  const ms = performance.now() - t0;
  stats.copied++; stats.copyMs += ms; stats.copyMax = Math.max(stats.copyMax, ms);
  if (far) stats.far++;
  return { a, skins, bones, v: vc, i: ic, s: sc, head, state: 'wait', seen: performance.now(), far, farOk: far || canFar(skins) };
}

/** Back to its skins (still live ones drawn again), its places in the pools given back. */
function release(r) {
  if (r.a._poseStride) r.a._poseStride = 1; // posed every frame again (app.js poseAll)
  if (recs.get(r.a) === r && r.far) stats.far--;
  recs.delete(r.a);
  for (const sm of r.skins) cullSkin(sm, false);
  if (!A) return;
  const I = A.idx.array;
  for (const c of r.i) I.fill(0, c * ICHUNK, (c + 1) * ICHUNK);
  touch(A.idx, r.i, ICHUNK);
  ipool.free(r.i); vpool.free(r.v);
  data.fill(0, slotFloat(r.head), slotFloat(r.head) + 12);
  spool.free(r.s);
  geo.setDrawRange(0, ipool.top * ICHUNK);
  stats.released++;
}
function releaseAll() { for (const r of [...recs.values()]) release(r); }

/** Drawn at all: visible up to the scene (a model taken out of the world, or a world taken down, is not). */
function shown(g) {
  let x = g;
  for (; x.parent; x = x.parent) if (!x.visible) return false;
  return x.visible && !!x.isScene;
}
/** Its skins as they were copied, still live, still on this model? */
function intact(r) {
  const g = r.a.g, list = g._rigidSkins;
  if (!list) return false;
  for (const sm of r.skins) if (!skinAlive(sm) || sm.parent !== g || list.indexOf(sm) < 0) return false;
  return true;
}

/**
 * The pixel rule's inputs, read once a look: the camera and the pixels one metre spans at one metre away. An animal is
 * measured from the CAMERA (not the view's target), by its radius (a diameter is its longest side).
 */
let cam = null, focal = 0;
const look = { px: [] }; // the last look's projected heights (CSS px, sorted), for stats
function readView() {
  const eng = getEngine(), c = eng && eng.camera;
  cam = c || null;
  if (!c) return false;
  const h = (eng.renderer && eng.renderer.domElement && eng.renderer.domElement.clientHeight) || window.innerHeight || 800;
  focal = cameraFocal({ ortho: !!c.isOrthographicCamera, fov: c.fov, zoom: c.zoom, top: c.top, bottom: c.bottom }, h);
  return true;
}
const _wp = new THREE.Vector3();
/** How many CSS px high this animal is drawn now. */
function pxOf(a, skins) {
  let rad = 0;
  for (const sm of skins) rad = Math.max(rad, sm._rigid.rest.radius);
  a.g.getWorldPosition(_wp);
  return projectedPx(2 * rad * a.g.matrixWorld.getMaxScaleOnAxis(), cam.isOrthographicCamera ? 1 : cam.position.distanceTo(_wp), focal); // (the radius is the model's own: its scale, rarity size included, is on `g`)
}

/* ── Each frame ──────────────────────────────────────────────────── */
/**
 * The batch's bookkeeping (app.js, every frame before the render): animals that left it, hand-overs, and 4 times a
 * second the animals on screen that could join it (nearest to `at` first). `world` null (the menu, no game): nobody.
 */
export function updateAnimalBatch(world, me, at) {
  if (!on || !world) { if (recs.size) releaseAll(); return; }
  if (!setup()) return;
  pending = true;
  lastMe = me;
  const now = performance.now();
  for (const r of recs.values()) {
    if (!intact(r) || !batchable(r.a, me)) { release(r); continue; }
    if (shown(r.a.g)) r.seen = now;
    if (r.state === 'wait') {
      r.state = nextState(r.state, true);
      for (const sm of r.skins) cullSkin(sm, true);
    }
  }
  mesh.visible = recs.size > 0;
  if (now - lastAt < EVERY_MS) return;
  lastAt = now;
  for (const r of [...recs.values()]) if (now - r.seen > UNUSED_MS) release(r);
  // the far level: a batched animal under FAR_PX pixels high on screen swaps to its far faces (back near over it, with a
  // margin); its skin is drawn for the frame of the swap, as on any copy (never hidden, only simpler)
  let swaps = 0;
  const viewOk = readView(), pxs = [];
  for (const r of [...recs.values()]) {
    if (r.state !== 'on') continue;
    const px = viewOk ? pxOf(r.a, r.skins) : Infinity;
    if (viewOk) {
      pxs.push(px);
      r.noCast = (SAVE === 'both' || SAVE === 'shadow') && !castWanted(!r.noCast, px);           // too small to matter: out of the shadow map (still receives)
      r.a._poseStride = SAVE === 'both' || SAVE === 'pose' ? poseStride(px, q) : 1;
      if (r.a._poseStride > 1 && !slowPoseOk(r.a)) r.a._poseStride = 1;                // too small to see the stride: posed every 2nd / 3rd frame (app.js poseAll)
    }
    if (!r.farOk || swaps >= LOD_SWAPS) continue;
    if (!viewOk || lodWanted(r.far, px) === r.far) continue;
    release(r);
    const n = copy(r.a, r.skins, !r.far);
    swaps++; stats.swaps++;
    if (n) recs.set(r.a, n); else stats.full++;
  }
  look.px = pxs.sort((x, y) => x - y);
  const cands = [];
  for (const a of world.animals) {
    if (recs.has(a) || !a.g || !a.g.visible || !batchable(a, me)) continue;
    const list = a.g._rigidSkins;
    if (!list || rejected.get(a) === list) continue;
    const p = a.g.position;
    cands.push({ a, d: at ? Math.hypot(p.x - at.x, p.z - at.z) : 0 });
  }
  for (const { a } of pickCopies(cands, BAKES)) {
    if (!shown(a.g)) continue;
    const skins = skinsOf(a);
    if (!skins) { rejected.set(a, a.g._rigidSkins); continue; }
    const r = copy(a, skins, viewOk && lodWanted(false, pxOf(a, skins)) && canFar(skins));
    if (!r) { stats.full++; break; }
    recs.set(a, r);
  }
  mesh.visible = recs.size > 0;
}

/** Every batched animal's bones into the data texture, once a frame, from inside the render (matrices are current). */
function write() {
  if (!pending || !data) return;
  pending = false;
  const t0 = performance.now(), D = data, tint = MODE === 'tint' ? 1 : 0;
  let drawn = 0, nb = 0;
  for (const r of recs.values()) {
    const h = slotFloat(r.head), g = r.a.g;
    if (r.state !== 'on' || !shown(g)) { D[h + 2] = 0; continue; }
    const m = r.skins[0].material;
    D[h] = m !== origin(m) && m.emissiveIntensity ? m.emissiveIntensity : 0; D[h + 1] = tint || -Math.min(1, r.a._flash || 0); D[h + 2] = 1; /* a._flash: a white flash (game/brawl-fx) */ D[h + 3] = (r.skins[0].receiveShadow ? 1 : 0) + (r.skins[0].castShadow && !r.noCast ? 2 : 0);
    const bones = r.bones;
    for (let b = 0; b < bones.length; b++) {
      const o = slotFloat(poolIndex(r.s, 1 + b, SCHUNK));
      // as rigid-skin.js updateBones: hidden (it or a group up to the model) or not in the model any more: nothing
      let x = bones[b];
      while (x && x !== g && x.visible) x = x.parent;
      if (x !== g) { D.fill(0, o, o + 12); continue; }
      const e = bones[b].matrixWorld.elements;
      D[o] = e[0]; D[o + 1] = e[4]; D[o + 2] = e[8]; D[o + 3] = e[12];
      D[o + 4] = e[1]; D[o + 5] = e[5]; D[o + 6] = e[9]; D[o + 7] = e[13];
      D[o + 8] = e[2]; D[o + 9] = e[6]; D[o + 10] = e[10]; D[o + 11] = e[14];
    }
    nb += bones.length; drawn++;
  }
  // only the rows in use go up
  tex.updateRanges.length = 0;
  const rows = texRows(spool.top * SCHUNK);
  for (let y = 0; y < rows; y++) tex.addUpdateRange(y * TEX_W * 4, TEX_W * 4);
  if (rows) tex.needsUpdate = true;
  stats.drawn = drawn; stats.bones = nb;
  stats.frames++; stats.frameMs += performance.now() - t0;
}

/** Numbers for measuring (dev console). */
export function animalBatchStats() {
  const px = look.px, at = f => px.length ? +px[Math.min(px.length - 1, Math.floor(f * px.length))].toFixed(1) : 0;
  let noCast = 0, slow = 0;
  for (const r of recs.values()) { if (r.noCast) noCast++; if (r.a._poseStride > 1) slow++; }
  return { mode: MODE, on, quality: q, compiled, animals: recs.size, ...stats, noCast, slowPose: slow, pxP10: at(0.1), pxP50: at(0.5), pxP90: at(0.9),
    vertsUsed: vpool ? vpool.count * VCHUNK : 0, vertsCap: vpool ? vpool.size * VCHUNK : 0,
    slotsUsed: spool ? spool.count * SCHUNK : 0, indices: geo ? geo.drawRange.count : 0,
    copyAvg: stats.copied ? +(stats.copyMs / stats.copied).toFixed(3) : 0,
    frameAvg: stats.frames ? +(stats.frameMs / stats.frames).toFixed(3) : 0 };
}
/** Why an animal is or is not in the batch (dev console). */
function whyNot(a) {
  if (!on) return 'off';
  const r = recs.get(a);
  if (r) return r.state;
  if (!a || !a.g) return 'no model';
  if (!a.g.visible || !shown(a.g)) return 'not visible';
  if (!batchable(a, lastMe)) return 'not batchable (event, mine, disguise)';
  if (!a.g._rigidSkins) return 'no rigid skin';
  if (rejected.get(a) === a.g._rigidSkins || !skinsOf(a)) return 'no skin in the plain vertex-colour material';
  return 'waiting (pool full or copy budget)';
}
/** Is this animal drawn by the batch now (debug, tests in the browser)? */
export const inAnimalBatch = a => { const r = recs.get(a); return !!(r && r.state === 'on'); };
if (import.meta.env && import.meta.env.DEV && typeof window !== 'undefined') {
  window.__zooAnimalInst = { stats: animalBatchStats, set: setAnimalBatchOn, mesh: () => mesh, has: inAnimalBatch, why: whyNot }; // measuring (dev only)
}
