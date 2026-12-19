/**
 * Rigid skinning: one draw call per material for a whole animated model, nothing else changed.
 *
 * A model is a tree of groups the animation code turns and moves (legs, arms, head, tail, wings…) holding
 * meshes: each mesh is one draw call and one more in the shadow pass. Here the meshes of a model that share a
 * material are drawn by ONE SkinnedMesh whose geometry is their geometries side by side (each vertex weighted
 * 1 to its own mesh) and whose bones are the meshes themselves. Every original mesh stays where it is, with its
 * transform, its material and its children, so every line that animates, hides, raycasts, measures or hangs
 * something on a part keeps working; the originals are only no longer drawn (an own bounding sphere far below
 * the world: every frustum, the shadow camera's too, culls them; raycasts use the geometry's sphere and still hit).
 *
 * - Plain colour parts (kit.js `mat(c)`, shared) are folded into the shared vertex-colour material (their colour
 *   in the vertices, as kit.js mergeParts does); parts already in a vertex-colour material (merged parts, the
 *   pixel skin with `userData.rigidOk`, the Linh Thú voxels) keep it. Anything else (an own material a model
 *   recolours, textures, see-through, emissive, shader hooks) stays its own mesh.
 * - A part hidden (it or a group above it up to the model), or taken out of the model, is drawn at zero size.
 * - The skin keeps an eye on its parts each frame (in its matrix update, before anything is drawn): when one gets
 *   another material (but for a night copy of the same one: ambience.js litCopy, player-light.js lanternCopy),
 *   geometry, shadow flags, draw order or mirroring, the skin is dropped and the originals are drawn again as
 *   before (an effect that recolours a model piece by piece: the raid's pink paint, a chaos brighten, arena glow).
 * - The skin never takes part in raycasts and has an empty bounding box (Box3.setFromObject of a model is the
 *   union of its originals, as before); `userData.fx` keeps it out of flair hulls and hit boxes.
 *
 * rigidSkin(model, roots?) builds (again) the skin of `model.g`; unRigid(model) drops it. `?rigid=0` turns it off
 * (measuring). The geometry builder `rigidGeometry` is pure (tested).
 */
import * as THREE from 'three';
import { vertexColorMat, isSharedMat } from '../engine/kit.js';
import { origin } from './player-light.js';

export const RIGID_ON = !(typeof location !== 'undefined' && /[?&]rigid=0\b/.test(location.search || ''));

/** Never inside any frustum: the original meshes keep their place but are not drawn. */
const AWAY = new THREE.Sphere(new THREE.Vector3(0, -1e9, 0), 0);
const NO_BOX = new THREE.Box3();
const noop = () => {};
const baseHook = THREE.Material.prototype.onBeforeCompile;
const baseBefore = THREE.Object3D.prototype.onBeforeRender, baseAfter = THREE.Object3D.prototype.onAfterRender;

/**
 * Merge part geometries for a rigid skin (pure). parts: [{ geometry, color?: THREE.Color (fold: every vertex this
 * colour), flip?: true (mirrored part: triangles turned back) }], bone = the part's index. `withColor` writes a
 * colour attribute (from the part's own or `color`), `withUv` copies uv. `bone` (optional): the part's bone when it is not its index.
 * @returns {THREE.BufferGeometry} indexed, with position, normal, (color), (uv), skinIndex, skinWeight
 */
export function rigidGeometry(parts, { withColor = true, withUv = false } = {}) {
  let nv = 0, ni = 0;
  for (const p of parts) {
    const g = p.geometry, n = g.attributes.position.count;
    nv += n; ni += g.index ? g.index.count : n;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
  const col = withColor ? new Float32Array(nv * 3) : null, uv = withUv ? new Float32Array(nv * 2) : null;
  const si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v0 = 0, i0 = 0;
  parts.forEach((p, at) => {
    const bone = p.bone === undefined ? at : p.bone; // (a far part of a folded mesh: the bone of the mesh it came from)
    const g = p.geometry, a = g.attributes, n = a.position.count;
    for (let i = 0; i < n; i++) {
      const v = v0 + i;
      pos[v * 3] = a.position.getX(i); pos[v * 3 + 1] = a.position.getY(i); pos[v * 3 + 2] = a.position.getZ(i);
      nor[v * 3] = a.normal.getX(i); nor[v * 3 + 1] = a.normal.getY(i); nor[v * 3 + 2] = a.normal.getZ(i);
      if (col) {
        if (p.color) { col[v * 3] = p.color.r; col[v * 3 + 1] = p.color.g; col[v * 3 + 2] = p.color.b; }
        else if (a.color) { col[v * 3] = a.color.getX(i); col[v * 3 + 1] = a.color.getY(i); col[v * 3 + 2] = a.color.getZ(i); }
        else { col[v * 3] = col[v * 3 + 1] = col[v * 3 + 2] = 1; }
      }
      if (uv) { uv[v * 2] = a.uv.getX(i); uv[v * 2 + 1] = a.uv.getY(i); }
      si[v * 4] = bone; sw[v * 4] = 1;
    }
    const m = g.index ? g.index.count : n;
    for (let k = 0; k < m; k++) {
      // a mirrored part: swap the 2nd and 3rd corner of each triangle, so it still faces out
      const j = p.flip && k % 3 ? k + (k % 3 === 1 ? 1 : -1) : k;
      idx[i0 + k] = v0 + (g.index ? g.index.getX(j) : j);
    }
    v0 += n; i0 += m;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** How a mesh goes into a skin: { mat (the skin's material), fold (colour for its vertices) } or null (stays its own). */
function skinMatOf(o) {
  const m0 = o.material;
  if (!m0 || Array.isArray(m0)) return null;
  const m = origin(m0); // a night copy counts as its source
  if (!m.isMeshToonMaterial || m.transparent || !m.visible || m.alphaMap || m.side !== THREE.FrontSide) return null;
  const a = o.geometry.attributes;
  if (!m.vertexColors) {
    if (m.map || m.emissiveMap || m.onBeforeCompile !== baseHook || !isSharedMat(m)) return null;
    if (m.emissive && m.emissive.getHex() !== 0) return null;
    return { mat: vertexColorMat(), fold: m.color };
  }
  if (m.onBeforeCompile !== baseHook && !m.userData.rigidOk) return null;
  if (!a.color || a.color.itemSize !== 3) return null;
  if (m.map && (!a.uv || a.uv.itemSize !== 2)) return null;
  return { mat: m, fold: null };
}

function canRigid(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || !o.frustumCulled) return false;
  if (o.boundingSphere !== undefined || o.userData.fx || o.userData.noRigid) return false;
  if (o.onBeforeRender !== baseBefore || o.onAfterRender !== baseAfter) return false;
  const g = o.geometry, a = g && g.attributes;
  if (!a || !a.position || !a.normal || a.position.itemSize !== 3 || a.normal.itemSize !== 3) return false;
  if (a.position.isInterleavedBufferAttribute || Object.keys(g.morphAttributes).length) return false;
  if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  return true;
}

/** -1 when the part is mirrored relative to the model (odd number of negative scales on the way up), else 1. */
function mirrorOf(o, root) {
  let s = 1;
  for (let x = o; x && x !== root; x = x.parent) s *= Math.sign(x.scale.x * x.scale.y * x.scale.z) || 1;
  return s;
}

/**
 * A skin draws with its own copy of the material (and of the shadow depth material): three.js picks the shader of a
 * material again (getParameters / getProgram, every time) when one material is drawn by skinned and plain meshes in
 * turn, as it would be shared with the merged meshes left unskinned (mounts, outfits on a preview, the Làng's tourists).
 * The copy keeps the shader hooks and their userData (luxe-metal.js, the night copies read `luxeHook`).
 */
const skinMats = new WeakMap();
function skinnedOf(m) {
  let c = skinMats.get(m);
  if (!c) {
    c = m.clone();
    c.onBeforeCompile = m.onBeforeCompile;
    c.customProgramCacheKey = m.customProgramCacheKey;
    c.userData = { ...m.userData };
    skinMats.set(m, c);
  }
  return c;
}
const skinDepth = new WeakMap();
let plainDepth = null;
function depthOf(d) {
  if (!d) return plainDepth || (plainDepth = new THREE.MeshDepthMaterial());
  let c = skinDepth.get(d);
  if (!c) skinDepth.set(d, c = d.clone());
  return c;
}

/**
 * Shared skin geometries: the same parts in the same materials (every panda, every person of one look). Held weakly:
 * the key names the parts' geometry ids, so every crowd of new looks (Sở Thú's walkers) is a new key; a strong Map kept
 * every skin's vertex arrays for the life of the page (measured: ~13 MB a trip home <-> Sở Thú with 200 walkers).
 */
const WEAK = typeof WeakRef === 'function';
const geos = new Map(); // key -> WeakRef(geometry) (the geometry itself where WeakRef is missing: the refcount below keeps that bounded)
const geoUsers = new WeakMap(); // skin geometry -> { key, n }: live skins drawing it. The last one gone frees its GPU buffers (nothing else disposes it).
const geoGone = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(key => { const r = geos.get(key); if (r && !r.deref()) geos.delete(key); }) : null;

function skinGeometry(mat, parts) {
  const key = (mat.map ? 'uv|' : '') + parts.map(p => p.o.geometry.id + (p.fold ? ':' + p.fold.getHexString() : '') + (p.flip ? 'f' : '')).join(',');
  const ref = geos.get(key);
  let g = ref && (WEAK ? ref.deref() : ref);
  if (!g) {
    g = rigidGeometry(parts.map(p => ({ geometry: p.o.geometry, color: p.fold, flip: p.flip })), { withColor: true, withUv: !!mat.map });
    g.boundingBox = NO_BOX.clone();
    geos.set(key, WEAK ? new WeakRef(g) : g);
    if (geoGone) geoGone.register(g, key);
    geoUsers.set(g, { key, n: 0 });
  }
  return g;
}
/** A skin starts drawing `g` / is gone for good (once per skin): the last one out disposes the geometry and forgets its key. */
function useGeo(g) { const u = geoUsers.get(g); if (u) u.n++; }
function freeGeo(sm) {
  const st = sm._rigid, g = sm.geometry, u = g && geoUsers.get(g);
  if (!st || st.geoFreed) return;
  st.geoFreed = true;
  if (!u || --u.n > 0) return;
  g.dispose();
  const ref = geos.get(u.key);
  if ((WEAK && ref && ref.deref() === g) || ref === g) geos.delete(u.key);
}

const _m = new THREE.Matrix4(), _t = new THREE.Matrix4(), _b = new THREE.Box3(), _all = new THREE.Box3();
/** A sphere round the parts at rest in the model's space, made generous: limbs swing out of the rest pose. */
function restSphere(parts, root) {
  _all.makeEmpty();
  for (const p of parts) {
    _m.identity();
    for (let x = p.o; x && x !== root; x = x.parent) _m.premultiply(x.matrixAutoUpdate ? _t.compose(x.position, x.quaternion, x.scale) : x.matrix);
    const g = p.o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    _all.union(_b.copy(g.boundingBox).applyMatrix4(_m));
  }
  const s = _all.getBoundingSphere(new THREE.Sphere());
  s.radius = s.radius * 1.6 + 0.3;
  return s;
}

let classic = null; // the classic WebGLRenderer, when that is the one drawing (engine.js): its state and texture properties
/** engine.js tells which renderer draws: with the classic one a bone texture is sent up directly (below). */
export function useSkinRenderer(r) { classic = r && r.isWebGLRenderer ? r : null; }

/** A bone texture's new matrices to the GPU: three's own upload re-sets four parameters, the pixel store and the unit each time (nine GL calls a skin a frame, a crowd's worth). */
export function sendBones(tex, data) {
  const R = classic;
  if (R) {
    const pr = R.properties.get(tex), gl = R.getContext();
    if (pr.__webglTexture && pr.__version === tex.version && data.length === tex.image.data.length) {
      R.state.bindTexture(gl.TEXTURE_2D, pr.__webglTexture); // (on the unit three used last: its cache follows)
      // (through three's own cache: a raw gl.pixelStorei left it believing FLIP_Y was still on, so the next card repaint was sent unflipped and the table's cards showed upside down)
      R.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); R.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tex.image.width, tex.image.height, gl.RGBA, gl.FLOAT, data);
      return;
    }
  }
  tex.needsUpdate = true;
}

/** The skeleton's frame: each bone's world matrix, or nothing (zero) for a part hidden or taken out of the model. */
function updateBones() {
  const { bones, boneMatrices } = this, root = this._rigidRoot;
  let prev = this._prevBones;
  if (!prev || prev.length !== boneMatrices.length) prev = this._prevBones = new Float32Array(boneMatrices.length); // (three makes the array larger when it makes the texture)
  let same = this.boneTexture !== null;
  for (let i = 0; i < bones.length; i++) {
    let shown = true;
    for (let x = bones[i]; x !== root; x = x.parent) if (!x || !x.visible) { shown = false; break; }
    if (shown) bones[i].matrixWorld.toArray(boneMatrices, i * 16);
    else boneMatrices.fill(0, i * 16, i * 16 + 16);
  }
  // a texture upload is five GL calls and a copy: only when a bone moved (a person standing, a beast asleep, a skin far away that was not posed again)
  for (let i = 0; i < boneMatrices.length; i++) if (boneMatrices[i] !== prev[i]) { same = false; break; }
  if (same) return;
  prev.set(boneMatrices);
  if (this.boneTexture) sendBones(this.boneTexture, boneMatrices);
}

/** Still drawn as its parts would be? (each frame, from the skin's matrix update) */
function stillSame(sm) {
  const st = sm._rigid;
  if (origin(sm.material) !== st.mat) return false;
  for (const p of st.parts) {
    const o = p.o;
    if (o.geometry !== p.geo || origin(o.material) !== p.base || o.castShadow !== p.cast || o.receiveShadow !== p.recv
      || o.renderOrder !== p.order || o.customDepthMaterial !== p.depth || o.boundingSphere !== AWAY || !o.frustumCulled) return false;
    if (p.o.parent && mirrorOf(o, st.root) !== (p.flip ? -1 : 1)) return false;
  }
  return true;
}

function skinUpdate(force) {
  THREE.SkinnedMesh.prototype.updateMatrixWorld.call(this, force);
  if (this.visible && !stillSame(this)) dropSkin(this, false);
}

/** Back to the original meshes; `now`: take it out of the tree at once (not in the middle of a frame). */
function dropSkin(sm, now) {
  const st = sm._rigid;
  if (st.dead) return;
  st.dead = true;
  sm.visible = false;
  for (const p of st.parts) if (p.o.boundingSphere === AWAY) delete p.o.boundingSphere;
  const list = st.root._rigidSkins;
  if (list) { const i = list.indexOf(sm); if (i >= 0) list.splice(i, 1); if (!list.length) st.root._rigidSkins = null; }
  const out = () => { if (sm.parent) sm.parent.remove(sm); sm.skeleton.dispose(); freeGeo(sm); };
  if (now) out(); else queueMicrotask(out);
}

/**
 * The animal batch (animal-batch.js) draws this skin's parts itself: `off` culls the skin from every pass (its
 * bounding sphere far below the world, as its parts'), so it keeps its matrices and its checks (stillSame) but is
 * not drawn; back on, it is drawn as before. A skin dropped meanwhile stays dropped.
 */
export function cullSkin(sm, off) {
  const st = sm && sm._rigid;
  if (!st || st.dead) return;
  sm.boundingSphere = off ? AWAY : st.rest;
}
/** Still a live skin of its model (not dropped)? */
export const skinAlive = sm => !!(sm && sm._rigid && !sm._rigid.dead);
/** The material its parts were drawn in (before the skin's own copy and any night copy) and their shadow depth material. */
export const skinSource = sm => ({ mat: sm._rigid.parts[0].mat, depth: sm._rigid.parts[0].depth || null });

/** Drop the skin of a model: its meshes are drawn one by one again. */
export function unRigid(model) {
  const g = model && model.g, list = g && g._rigidSkins;
  if (!list) return;
  for (const sm of list.slice()) dropSkin(sm, true);
  g._rigidSkins = null;
}

function freeTextures() { for (const sm of this._rigidSkins || []) { sm.skeleton.dispose(); freeGeo(sm); } }

/**
 * Draw `model.g` as one skinned mesh per material (built again if it had one).
 * `roots` (optional): only the meshes directly under these objects (or these meshes themselves) go in; default
 * every mesh of the tree. Returns how many skinned meshes were made.
 */
export function rigidSkin(model, roots = null) {
  const g = model && model.g;
  if (!g) return 0;
  unRigid(model);
  if (!RIGID_ON) return 0;
  const cand = [];
  if (roots) {
    for (const r of roots) {
      if (!r) continue;
      if (r.isMesh) cand.push(r);
      else for (const c of r.children) if (c.isMesh) cand.push(c);
    }
  } else g.traverse(o => { if (o !== g && o.isMesh) cand.push(o); });
  const groups = new Map();
  let night = false;
  for (const o of cand) {
    if (!canRigid(o)) continue;
    const how = skinMatOf(o);
    if (!how) continue;
    if (o.material !== origin(o.material)) night = true;
    const depth = o.customDepthMaterial;
    const key = `${how.mat.id}|${depth ? depth.id : 0}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${o.renderOrder}`;
    let list = groups.get(key);
    if (!list) groups.set(key, list = []);
    list.push({ o, fold: how.fold, mat: how.mat, base: origin(o.material), geo: o.geometry, cast: o.castShadow, recv: o.receiveShadow,
      order: o.renderOrder, depth, flip: mirrorOf(o, g) < 0 });
  }
  const made = [];
  for (const parts of groups.values()) {
    if (parts.length < 2) continue;
    const p0 = parts[0], mat = skinnedOf(p0.mat);
    const sm = new THREE.SkinnedMesh(skinGeometry(p0.mat, parts), mat);
    useGeo(sm.geometry);
    sm.name = 'rigid';
    sm.castShadow = !!p0.cast; sm.receiveShadow = !!p0.recv; sm.renderOrder = p0.order;
    sm.customDepthMaterial = depthOf(p0.depth);
    const skel = new THREE.Skeleton(parts.map(p => p.o), parts.map(() => new THREE.Matrix4()));
    skel._rigidRoot = g;
    skel.update = updateBones;
    sm.bind(skel, new THREE.Matrix4());
    sm.boundingSphere = restSphere(parts, g);
    sm.boundingBox = NO_BOX.clone();
    sm.computeBoundingSphere = noop; sm.computeBoundingBox = noop; sm.raycast = noop;
    sm.userData.fx = true;
    sm._rigid = { root: g, mat, parts, dead: false, rest: sm.boundingSphere }; // own fields, not userData: clone() copies userData as JSON
    sm.updateMatrixWorld = skinUpdate;
    for (const p of parts) p.o.boundingSphere = AWAY;
    g.add(sm);
    made.push(sm);
  }
  if (!made.length) return 0;
  g._rigidSkins = made;
  if (!g._rigidFree) { g._rigidFree = true; g.addEventListener('removed', freeTextures.bind(g)); }
  if (night) model._nightLook = null; // the skin came in plain materials: ambience.js puts the night look on again
  return made.length;
}

