/**
 * An animal's plain boxes folded into ONE mesh per rigid part, built once per species (cached), at no cost per frame.
 *
 * The voxel animals are tens of tiny boxes (cow 49 meshes, elephant 62, cheetah 57) while the rig moves only a handful
 * of parts (head, 4 legs, tail…). Every mesh is an Object3D three walks each frame (updateMatrixWorld, projectObject,
 * frustum test) and one more bone of the skin and slot of the animal batch, so a crowd paid for the boxes, not for the
 * parts. Here the plain-colour meshes that hang together under one kept part (a handle the game moves, the model's root,
 * a group that has to stay) become ONE mesh in the shared vertex-colour material: the same faces, colours and places,
 * their own transforms baked in. Static groups (a horn group nobody turns) are folded into their parent the same way.
 *
 * What stays its own mesh (and so whatever uses it keeps working): anything the model hands out (a handle: head, legs,
 * tail, ears, jaw, tongue, eyes…, one level into arrays and plain objects), a mesh in a material the model hands out
 * (`a.skin`), a mesh with a name, `userData`, children, an own transform that is not auto, hidden, an effect (`userData.fx`,
 * an aura), a material that is not a shared plain colour (own clone, textured, glowing, see-through), custom depth or
 * render callbacks. Meshes are folded only with those of the same shadow flags and render order.
 *
 * The merged geometry keeps its parts' ranges (`geometry.userData.parts`): the far level (far-lod.js) still works from
 * the small boxes (`splitParts`), so a far animal looks as before. `?merge=0` turns it off (measuring, comparing).
 */
import * as THREE from 'three';
import { vertexColorMat, foldColor } from '../engine/kit.js';

const MERGE_ON = !(typeof location !== 'undefined' && /[?&]merge=0\b/.test(location.search || ''));

/** Fields assigned to a model by the game, never parts of its rig (the walk through a model's fields skips them). */
const NOT_RIG = new Set(['sp', 'owner', 'def', 'follow', 'held', 'ignore', 'water', 'squad', 'careQueue', 'ride', 'rider', 'target', 'foe', 'room', 'world']);
const baseBefore = THREE.Object3D.prototype.onBeforeRender, baseAfter = THREE.Object3D.prototype.onAfterRender;

/** Every Object3D and Material the model hands out (its handles), looked for one level into arrays and plain objects. */
function handlesOf(model) {
  const objs = new Set(), mats = new Set();
  const take = (v, depth) => {
    if (!v || typeof v !== 'object') return;
    if (v.isObject3D) { objs.add(v); return; }
    if (v.isMaterial) { mats.add(v); return; }
    if (depth >= 3 || v.isBufferGeometry || v.isTexture || v.isColor || v.isVector3) return;
    if (Array.isArray(v)) { if (v.length <= 96) for (const x of v) take(x, depth + 1); return; }
    const proto = Object.getPrototypeOf(v);
    if ((proto === Object.prototype || proto === null) && depth < 2) for (const k in v) take(v[k], depth + 1);
  };
  for (const k of Object.keys(model)) if (k !== 'g' && !NOT_RIG.has(k)) take(model[k], 0);
  return { objs, mats };
}

const hasData = o => { for (const _ in o.userData) return true; return false; };

/** A mesh that may be folded: a plain shared colour, nothing else on it (see the top). Returns its colour or null. */
function plainColor(o, h) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || Array.isArray(o.material) || o.children.length) return null;
  if (h.objs.has(o) || !o.visible || o.name || hasData(o) || !o.matrixAutoUpdate || !o.frustumCulled) return null;
  if (o.boundingSphere !== undefined || o.customDepthMaterial || o.customDistanceMaterial || o.onBeforeRender !== baseBefore || o.onAfterRender !== baseAfter) return null;
  if (h.mats.has(o.material)) return null;
  const g = o.geometry, a = g && g.attributes;
  if (!a || !a.position || !a.normal || a.position.itemSize !== 3 || a.normal.itemSize !== 3 || a.position.isInterleavedBufferAttribute || a.normal.isInterleavedBufferAttribute) return null;
  if (Object.keys(g.morphAttributes).length || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return null;
  return foldColor(o.material);
}

/** A group that may be folded into its parent: nothing but a place for its children (no name, data, hide, handle). */
const isStatic = (o, h) => o.type === 'Group' && !h.objs.has(o) && o.visible && !o.name && !hasData(o) && o.matrixAutoUpdate && !o.userData.fx
  && o.onBeforeRender === baseBefore && o.onAfterRender === baseAfter && o.layers.mask === 1;

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3();

/**
 * Fold `items` ([{ o (mesh), m (its matrix in the target's space), col }]) into one geometry: positions and normals
 * through `m`, colours in the vertices, triangles turned back for a mirrored matrix. `userData.parts` keeps each
 * part's vertex and index range.
 */
export function foldGeometry(items) {
  let nv = 0, ni = 0;
  for (const { o } of items) { const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), parts = [];
  let v0 = 0, i0 = 0;
  for (const { o, m, col: c } of items) {
    const g = o.geometry, a = g.attributes, n = a.position.count, k = g.index ? g.index.count : n;
    _n.getNormalMatrix(m);
    for (let i = 0; i < n; i++) {
      const v = v0 + i;
      _v.fromBufferAttribute(a.position, i).applyMatrix4(m).toArray(pos, v * 3);
      _v.fromBufferAttribute(a.normal, i).applyMatrix3(_n).normalize().toArray(nor, v * 3);
      col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b;
    }
    const flip = m.determinant() < 0;
    for (let t = 0; t < k; t++) {
      const j = flip && t % 3 ? t + (t % 3 === 1 ? 1 : -1) : t; // (a mirrored part: the 2nd and 3rd corner swapped, it still faces out)
      idx[i0 + t] = v0 + (g.index ? g.index.getX(j) : j);
    }
    parts.push({ v: v0, nv: n, i: i0, ni: k });
    v0 += n; i0 += k;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.userData.parts = parts;
  out.userData.shared = true; // (many models draw it: disposeGeometries leaves it; the cache frees the oldest)
  return out;
}

const subs = new WeakMap(); // folded geometry → its parts as geometries of their own
/**
 * The small parts a folded geometry was made of, each its own geometry (position, normal, colour, index), in the folded
 * space (cached); null for a geometry that is not folded. The far level (far-lod.js) works from these.
 */
export function splitParts(geo) {
  const parts = geo.userData && geo.userData.parts;
  if (!parts) return null;
  let list = subs.get(geo);
  if (list) return list;
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, C = geo.attributes.color.array, I = geo.index.array;
  list = parts.map(({ v, nv, i, ni }) => {
    const g = new THREE.BufferGeometry(), ix = new Uint16Array(ni);
    for (let k = 0; k < ni; k++) ix[k] = I[i + k] - v;
    g.setAttribute('position', new THREE.BufferAttribute(P.slice(v * 3, (v + nv) * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N.slice(v * 3, (v + nv) * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(C.slice(v * 3, (v + nv) * 3), 3));
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    return g;
  });
  subs.set(geo, list);
  return list;
}

const folded = new Map(); // signature of the parts → the folded geometry (a species, whatever its size, is made once)
const KEEP = 600;
const sig = items => items.map(({ o, m, col }) => `${o.geometry.id}:${col.getHexString()}:${m.elements.map(x => Math.round(x * 1e5)).join(',')}`).join('|');

/** Collect the foldable meshes under `p` (through static groups) with their matrix in `p`'s space, into `out` by flags. */
function gather(p, acc, h, out, groups) {
  for (const c of p.children.slice()) {
    const col = plainColor(c, h);
    if (col) {
      c.updateMatrix();
      const key = `${c.castShadow ? 1 : 0}${c.receiveShadow ? 1 : 0}|${c.renderOrder}`;
      let list = out.get(key);
      if (!list) out.set(key, list = { cast: c.castShadow, recv: c.receiveShadow, order: c.renderOrder, items: [] });
      list.items.push({ o: c, m: new THREE.Matrix4().multiplyMatrices(acc, c.matrix), col });
    } else if (isStatic(c, h)) {
      c.updateMatrix();
      groups.push(c);
      gather(c, new THREE.Matrix4().multiplyMatrices(acc, c.matrix), h, out, groups);
    }
  }
}

/** Fold the parts under every kept object of the tree of `p` (recursively). Returns how many meshes went. */
function fold(p, h) {
  const out = new Map(), groups = [];
  gather(p, new THREE.Matrix4(), h, out, groups);
  let gone = 0;
  for (const { cast, recv, order, items } of out.values()) {
    if (items.length < 2) continue;
    const key = sig(items);
    let g = folded.get(key);
    if (g) { folded.delete(key); folded.set(key, g); } else {
      g = foldGeometry(items);
      folded.set(key, g);
      if (folded.size > KEEP) { const old = folded.keys().next().value; folded.get(old).dispose(); folded.delete(old); }
    }
    for (const { o } of items) o.parent.remove(o);
    const mesh = new THREE.Mesh(g, vertexColorMat());
    mesh.castShadow = cast; mesh.receiveShadow = recv; mesh.renderOrder = order;
    mesh.matrixAutoUpdate = false; mesh.matrixWorldNeedsUpdate = true; // (identity: the parts' own places are in the vertices; its world matrix follows its parent's)
    p.add(mesh);
    gone += items.length - 1;
  }
  for (const gr of groups) if (!gr.children.length && gr.parent) gr.parent.remove(gr); // (a static group left empty)
  for (const c of p.children.slice()) if (c.children.length) gone += fold(c, h);
  return gone;
}

/**
 * Fold the plain meshes of an animal model into one mesh per rigid part (see the top). Call before `rigidSkin(model)`.
 * Returns how many meshes went away (0: nothing to do or off).
 */
export function mergeAnimalParts(model) {
  if (!MERGE_ON || !model || !model.g) return 0;
  const h = handlesOf(model);
  h.objs.add(model.g);
  return fold(model.g, h);
}
