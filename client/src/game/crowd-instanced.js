/**
 * Players of a crowd drawn as ONE batched mesh (crowd-lod.js tier `inst`): every player of the tier is its own real
 * geometry (the parts of its model: body, head, hair, face, clothes, held item, all in the pixel-skin atlas and vertex
 * colours) copied once into a shared vertex pool, and the whole tier is one draw call (+ one in the shadow pass).
 *  - Each frame the CPU writes one row per player into a float data texture: the model's matrix, and the quaternion
 *    and pivot of each limb as PersonAI.pose (and any game, gag or posture) left them; the vertex shader
 *    (crowd-instanced-shader.js) turns each part about its pivot and places it. So the instanced person walks, idles,
 *    waves and bobs exactly as its model would, and switching between the model and the batch never pops.
 *  - The material is the pixel skin's own (kit.js toon ramp, TAME / SHOULDER, the skin's press on its vertices only),
 *    receives and casts shadows, and is lit at night by its own lantern (player-light.js lanternHook at each player).
 *  - Pools are cut in chunks (crowd-instanced-rules.js): a player takes whole chunks anywhere, the index buffer of a
 *    player who leaves is zeroed (degenerate triangles), the draw range ends at the highest chunk in use. Sizes per
 *    quality (INST): past them the next players are impostors.
 *  - A player's look is re-copied when its parts change (another material, geometry or a part shown / hidden:
 *    clothes, held item, the raid's paint), checked 4 times a second by crowd-lod.js.
 * Riders (the mount is its own model) are not batched. `?inst=0` (crowd-lod.js) turns the tier off.
 * Removable: this file + crowd-instanced-rules.js + crowd-instanced-shader.js and the hooks in crowd-lod.js and
 * multiplayer.js (the `_crowdInst` checks in app.js, conceal.js, nav.js, ambience.js, player-icons.js go with them).
 */
import * as THREE from 'three';
import { getEngine } from './state.js';
import { Settings } from './settings.js';
import { kit } from '../engine/kit.js';
import { personMat, SKIN_PRESS_GLSL, WHITE } from './person-skin.js';
import { origin, lanternHook } from './player-light.js';
import { INST, rowsFor, VCHUNK, ICHUNK, TEXELS, PARTS, ChunkPool, Rows, chunksFor, poolIndex, packPart, quatTexel, pivotTexel } from './crowd-instanced-rules.js';
import { crowdVertexHook, crowdFadeHook, crowdPressHook } from './crowd-instanced-shader.js';

const FADE_S = 0.35;     // a player coming from / going to nothing fades in a dither (as the impostors)
const BAKES = 12;        // players copied into the pool per crowd update (4 a second): a room's crowd comes in over ~2 s
const UNUSED_MS = 1000;  // a copied player not shown for this long gives its place back
const CULL_R = 1.6;      // metres round a player's middle for the camera test (× its size)
const KEEP_R = 4.5;      // its triangles stay in the index buffer this far round it (off screen: zeroed, no vertex work)

let q = null, cfg = null, mesh = null, geo = null, data = null, tex = null, vpool = null, ipool = null, rows = null;
let A = null;            // { pos, nor, col, uv, crowd, idx } attributes
let compiled = false, atlas = null, budget = 0;
const uniforms = { uCrowd: { value: null } };
const slots = new Map(); // model → { row, v: [chunks], i: [chunks], sig: [], on, fade, dir, at }
const stats = { copied: 0, copyMs: 0, copyMax: 0, drawn: 0, tris: 0, full: 0, frames: 0, frameMs: 0 };
const _M = new THREE.Matrix4(), _N = new THREE.Matrix3(), _v = new THREE.Vector3(), _c = new THREE.Color(), _one = new THREE.Color(1, 1, 1);
const _frustum = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sphere = new THREE.Sphere();

/** Can this model be drawn in the batch at all (a person with the usual limbs, not riding, not an object)? */
export function canInst(m) {
  return !!(m && m.g && m.look && m.legs && m.legs.length === 2 && m.arms && m.arms.length === 2 && !m._mount && !m.disguise);
}

function setup() {
  const quality = Settings.get('quality');
  const want = INST[quality] ? quality : 'medium';
  if (q === want && mesh) return compiled;
  const eng = getEngine();
  if (!eng || !eng.renderer) return false;
  dispose();
  q = want; cfg = INST[q];
  const nv = chunksFor(cfg.verts, VCHUNK), ni = chunksFor(cfg.idx, ICHUNK), R = rowsFor(cfg);
  vpool = new ChunkPool(nv); ipool = new ChunkPool(ni); rows = new Rows(R);
  data = new Float32Array(TEXELS * 4 * R);
  tex = new THREE.DataTexture(data, TEXELS, R, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  uniforms.uCrowd.value = tex;
  const V = nv * VCHUNK, dyn = a => { a.setUsage(THREE.DynamicDrawUsage); return a; };
  A = {
    pos: dyn(new THREE.BufferAttribute(new Float32Array(V * 3), 3)),
    nor: dyn(new THREE.BufferAttribute(new Int8Array(V * 4), 4, true)),
    col: dyn(new THREE.BufferAttribute(new Uint8Array(V * 4), 4, true)),
    uv: dyn(new THREE.BufferAttribute(new Uint16Array(V * 2), 2, true)),
    crowd: dyn(new THREE.BufferAttribute(new Uint16Array(V * 2), 2)),
    idx: dyn(new THREE.BufferAttribute(new Uint32Array(ni * ICHUNK), 1)),
  };
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', A.pos); geo.setAttribute('normal', A.nor); geo.setAttribute('color', A.col);
  geo.setAttribute('uv', A.uv); geo.setAttribute('aCrowd', A.crowd); geo.setIndex(A.idx);
  geo.setDrawRange(0, 0);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const skin = personMat();
  atlas = skin.map;
  const mat = kit.toonMat({ color: 0xffffff, vertexColors: true, map: atlas, alphaTest: 0.5 });
  mat.onBeforeCompile = sh => { crowdVertexHook(sh, uniforms); crowdFadeHook(sh); crowdPressHook(sh, SKIN_PRESS_GLSL); lanternHook(sh, 'crowdAt'); };
  mat.customProgramCacheKey = () => 'crowdInst';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas, alphaTest: 0.5 });
  depth.onBeforeCompile = sh => { crowdVertexHook(sh, uniforms); crowdFadeHook(sh); };
  depth.customProgramCacheKey = () => 'crowdInstDepth';
  mesh = new THREE.Mesh(geo, mat);
  mesh.customDepthMaterial = depth;
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.name = 'crowd-inst';
  mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false; // at the origin: the vertices are placed in the world
  eng.scene.add(mesh);
  // Its shaders in the background before the first player is drawn with it (a compile in a frame stalls it)
  compiled = false;
  const mine = mesh;
  const done = () => { if (mesh === mine) compiled = true; };
  try { eng.renderer.compileAsync(mesh, eng.camera, eng.scene).then(done, done); } catch (e) { done(); }
  return false;
}

function dispose() {
  if (mesh) { mesh.parent && mesh.parent.remove(mesh); geo.dispose(); mesh.material.dispose(); mesh.customDepthMaterial.dispose(); tex.dispose(); }
  mesh = geo = tex = data = A = null; vpool = ipool = rows = null; q = null; compiled = false;
  slots.clear();
}

/* ── A player's look into the pool ────────────────────────────── */
/** The part roots of a model, by part number (0 = the model itself). */
const rootsOf = m => [m.g, m.legs[0], m.legs[1], m.arms[0], m.arms[1], m.headG || null];
const usable = o => {
  if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.userData.fx) return null;
  const m0 = Array.isArray(o.material) ? o.material[0] : o.material, m = m0 && origin(m0);
  if (!m || m.transparent || m.visible === false || m.colorWrite === false) return null;
  const a = o.geometry && o.geometry.attributes;
  return a && a.position && a.position.itemSize === 3 && !a.position.isInterleavedBufferAttribute ? m : null;
};

/** What is drawn of a model now: [mesh, material, geometry, …] (the signature a copy is checked against). */
function signature(m, out) {
  out.length = 0;
  const roots = rootsOf(m);
  const walk = node => {
    for (const c of node.children) {
      if (!c.visible || c.userData.fx) continue;
      if (roots.indexOf(c) < 0 && c.isMesh) { const mat = usable(c); if (mat) out.push(c, mat, c.geometry); }
      if (c.children.length) walk(c);
    }
  };
  walk(m.g);
  return out;
}
const sameSig = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

/** The meshes drawn and where they sit in their part's space: [{ o, mat, part, M }]. */
function collect(m) {
  const roots = rootsOf(m), out = [];
  const walk = (node, part, M) => {
    for (const c of node.children) {
      if (!c.visible || c.userData.fx) continue;
      const k = roots.indexOf(c);
      let p = part, cm;
      // a part root: its own place and turn come from the data texture each frame, its scale goes into the vertices
      if (k > 0) { p = k; cm = new THREE.Matrix4().makeScale(c.scale.x, c.scale.y, c.scale.z); }
      else { c.updateMatrix(); cm = M.clone().multiply(c.matrix); }
      if (k < 0 && c.isMesh) { const mat = usable(c); if (mat) out.push({ o: c, mat, part: p, M: cm }); }
      if (c.children.length) walk(c, p, cm);
    }
  };
  walk(m.g, 0, new THREE.Matrix4());
  return out;
}

/** Add update ranges for these chunks (runs of neighbours merged). */
function touch(attr, chunks, size) {
  const s = chunks.slice().sort((a, b) => a - b), k = attr.itemSize;
  for (let i = 0; i < s.length;) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    attr.addUpdateRange(s[i] * size * k, (j - i + 1) * size * k);
    i = j + 1;
  }
  attr.needsUpdate = true;
}

/** Copy the model's look into the pool at `s.row`; false (nothing taken) when the pool is full. */
function copy(m, s) {
  const t0 = performance.now();
  const list = collect(m);
  let nv = 0, ni = 0;
  for (const e of list) { const g = e.o.geometry; e.n = g.attributes.position.count; e.ni = g.index ? g.index.count : e.n; nv += e.n; ni += e.ni; }
  if (!nv) return false;
  const vc = vpool.alloc(chunksFor(nv, VCHUNK));
  if (!vc) return false;
  const ic = ipool.alloc(chunksFor(ni, ICHUNK));
  if (!ic) { vpool.free(vc); return false; }
  const P = A.pos.array, Nn = A.nor.array, C = A.col.array, U = A.uv.array, W = A.crowd.array, I = A.idx.array;
  const white = WHITE(), wu = Math.round((white.u0 + white.u1) / 2 * 65535), wv = Math.round((white.v0 + white.v1) / 2 * 65535);
  let v0 = 0, i0 = 0;
  for (const e of list) {
    const g = e.o.geometry, a = g.attributes, mat = e.mat;
    const fromSkin = !!(atlas && mat.map === atlas && a.uv), vcol = mat.vertexColors && a.color ? a.color : null;
    const base = mat.color || _one, pp = packPart(e.part, fromSkin);
    _N.getNormalMatrix(e.M);
    const flip = e.M.determinant() < 0;
    for (let i = 0; i < e.n; i++) {
      const k = poolIndex(vc, v0 + i, VCHUNK);
      _v.fromBufferAttribute(a.position, i).applyMatrix4(e.M);
      P[k * 3] = _v.x; P[k * 3 + 1] = _v.y; P[k * 3 + 2] = _v.z;
      if (a.normal) _v.fromBufferAttribute(a.normal, i).applyMatrix3(_N).normalize(); else _v.set(0, 1, 0);
      Nn[k * 4] = Math.round(_v.x * 127); Nn[k * 4 + 1] = Math.round(_v.y * 127); Nn[k * 4 + 2] = Math.round(_v.z * 127); Nn[k * 4 + 3] = 0;
      _c.copy(base);
      if (vcol) { _c.r *= vcol.getX(i); _c.g *= vcol.getY(i); _c.b *= vcol.getZ(i); }
      C[k * 4] = Math.min(255, Math.round(_c.r * 255)); C[k * 4 + 1] = Math.min(255, Math.round(_c.g * 255)); C[k * 4 + 2] = Math.min(255, Math.round(_c.b * 255)); C[k * 4 + 3] = 255;
      if (fromSkin) { U[k * 2] = Math.round(a.uv.getX(i) * 65535); U[k * 2 + 1] = Math.round(a.uv.getY(i) * 65535); } else { U[k * 2] = wu; U[k * 2 + 1] = wv; }
      W[k * 2] = s.row; W[k * 2 + 1] = pp;
    }
    for (let k = 0; k < e.ni; k++) {
      // a mirrored part: the 2nd and 3rd corner of each triangle swapped, so it still faces out (rigid-skin.js)
      const j = flip && k % 3 ? k + (k % 3 === 1 ? 1 : -1) : k;
      I[poolIndex(ic, i0 + k, ICHUNK)] = poolIndex(vc, v0 + (g.index ? g.index.getX(j) : j), VCHUNK);
    }
    v0 += e.n; i0 += e.ni;
  }
  for (let k = i0; k < ic.length * ICHUNK; k++) I[poolIndex(ic, k, ICHUNK)] = 0; // the rest of the last chunk: nothing
  // its triangles kept aside: a player off screen has them zeroed in the buffer (no vertex work) until it comes back
  const own = new Uint32Array(i0);
  for (let k = 0; k < i0; k++) own[k] = I[poolIndex(ic, k, ICHUNK)];
  s.idx = own; s.idxOn = true;
  for (const at of [A.pos, A.nor, A.col, A.uv, A.crowd]) touch(at, vc, VCHUNK);
  touch(A.idx, ic, ICHUNK);
  s.v = vc; s.i = ic;
  geo.setDrawRange(0, ipool.top * ICHUNK);
  const ms = performance.now() - t0;
  stats.copied++; stats.copyMs += ms; stats.copyMax = Math.max(stats.copyMax, ms);
  return true;
}

/** Its triangles in the index buffer (`on`) or zeroed (off screen, not shown). */
function setIdx(s, on) {
  if (!s.i || s.idxOn === on) return;
  const I = A.idx.array;
  if (on) for (let k = 0; k < s.idx.length; k++) I[poolIndex(s.i, k, ICHUNK)] = s.idx[k];
  else for (const c of s.i) I.fill(0, c * ICHUNK, (c + 1) * ICHUNK);
  touch(A.idx, s.i, ICHUNK);
  s.idxOn = on;
}

/** Give the chunks back (its triangles zeroed). */
function uncopy(s) {
  if (s.i) {
    const I = A.idx.array;
    for (const c of s.i) I.fill(0, c * ICHUNK, (c + 1) * ICHUNK);
    touch(A.idx, s.i, ICHUNK);
    ipool.free(s.i);
  }
  if (s.v) vpool.free(s.v);
  s.v = s.i = s.idx = null; s.idxOn = false;
  geo.setDrawRange(0, ipool.top * ICHUNK);
}

function release(m) {
  const s = slots.get(m);
  if (!s) return;
  slots.delete(m);
  if (!A) return;
  uncopy(s);
  data.fill(0, s.row * TEXELS * 4, (s.row + 1) * TEXELS * 4);
  rows.give(s.row);
}

/** Start of a crowd update (crowd-lod.js): this many copies may be made in it. */
export function instTick() { budget = BAKES; }

/**
 * True when this model is in the pool (ready to be shown with showInst); if not, it is copied now when the update's
 * budget and the pool allow (call nearest first). A copy whose model changed its parts is made again.
 */
export function instReady(m) {
  if (!setup() || !canInst(m)) return false;
  let s = slots.get(m);
  if (s) {
    s.at = performance.now();
    if (!sameSig(s.sig, signature(m, s.tmp))) {
      if (budget <= 0) return true; // the old look a little longer
      budget--;
      uncopy(s);
      if (!copy(m, s)) { stats.full++; release(m); return false; }
      const t = s.sig; s.sig = s.tmp; s.tmp = t;
    }
    return true;
  }
  if (budget <= 0) return false;
  const row = rows.take();
  if (row < 0) { stats.full++; return false; }
  budget--;
  s = { row, v: null, i: null, sig: signature(m, []), tmp: [], on: false, fade: 0, dir: 1, at: performance.now() };
  slots.set(m, s);
  if (!copy(m, s)) { stats.full++; release(m); return false; }
  return true;
}

/** Draw this model in the batch (`fade`: fade it in, it was not drawn), or stop (`fade`: fade it out first). */
export function showInst(m, on, fade) {
  const s = slots.get(m);
  if (!s) return;
  if (on) {
    if (!s.on) { s.on = true; s.fade = fade ? 0 : 1; }
    else if (!fade) s.fade = 1;
    s.dir = 1;
  } else if (s.on) {
    if (fade) s.dir = -1; else release(m);
  }
}

/** Write every drawn player's row (multiplayer.js, every frame, after anything that poses or moves them). */
export function updateInst(dt) {
  if (!mesh) return;
  const t0 = performance.now(), eng = getEngine(), cam = eng && eng.camera;
  if (!cam) return;
  cam.updateMatrixWorld();
  _frustum.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const D = data, now = performance.now();
  let drawn = 0, tris = 0;
  for (const [m, s] of slots) {
    const o = s.row * TEXELS * 4;
    if (!s.on) { if (now - s.at > UNUSED_MS) release(m); else { D.fill(0, o, o + 16); setIdx(s, false); } continue; }
    s.fade = Math.max(0, Math.min(1, s.fade + s.dir * dt / FADE_S));
    if (s.dir < 0 && s.fade <= 0) { release(m); continue; }
    const g = m.g;
    if (!g || !g.parent) { release(m); continue; }
    const sc = Math.max(g.scale.x, g.scale.y);
    _sphere.center.set(g.position.x, g.position.y + sc, g.position.z); _sphere.radius = KEEP_R * sc;
    const near = !m.concealed && _frustum.intersectsSphere(_sphere);
    setIdx(s, near);
    if (near) tris += s.idx.length / 3;
    _sphere.radius = CULL_R * sc;
    if (!near || !_frustum.intersectsSphere(_sphere)) { D.fill(0, o, o + 16); continue; }
    g.updateMatrix();
    _M.multiplyMatrices(g.parent.matrixWorld, g.matrix);
    const e = _M.elements;
    D[o] = e[0]; D[o + 1] = e[4]; D[o + 2] = e[8]; D[o + 3] = e[12];
    D[o + 4] = e[1]; D[o + 5] = e[5]; D[o + 6] = e[9]; D[o + 7] = e[13];
    D[o + 8] = e[2]; D[o + 9] = e[6]; D[o + 10] = e[10]; D[o + 11] = e[14];
    D[o + 12] = s.fade; D[o + 13] = 0; D[o + 14] = 0; D[o + 15] = 0;
    const roots = rootsOf(m);
    for (let p = 1; p < PARTS; p++) {
      const r = roots[p], a = o + quatTexel(p) * 4, b = o + pivotTexel(p) * 4;
      if (r) {
        D[a] = r.quaternion.x; D[a + 1] = r.quaternion.y; D[a + 2] = r.quaternion.z; D[a + 3] = r.quaternion.w;
        D[b] = r.position.x; D[b + 1] = r.position.y; D[b + 2] = r.position.z;
      } else { D[a] = D[a + 1] = D[a + 2] = 0; D[a + 3] = 1; D[b] = D[b + 1] = D[b + 2] = 0; }
    }
    drawn++;
  }
  tex.needsUpdate = true;
  mesh.visible = slots.size > 0;
  stats.drawn = drawn; stats.tris = tris;
  stats.frames++; stats.frameMs += performance.now() - t0;
}

/** Leaving the room: nobody in the batch (the pools stay). */
export function resetInst() { for (const m of [...slots.keys()]) release(m); }

/** Numbers for measuring (dev console). */
export function instStats() {
  return { quality: q, compiled, players: slots.size, ...stats, vertsUsed: vpool ? vpool.count * VCHUNK : 0, vertsCap: vpool ? vpool.size * VCHUNK : 0,
    indices: geo ? geo.drawRange.count : 0, copyAvg: stats.copied ? +(stats.copyMs / stats.copied).toFixed(3) : 0,
    frameAvg: stats.frames ? +(stats.frameMs / stats.frames).toFixed(3) : 0 };
}
if (import.meta.env && import.meta.env.DEV && typeof window !== 'undefined') window.__zooInst = { stats: instStats, mesh: () => mesh }; // measuring (dev only)
