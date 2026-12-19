import './look.js'; // three draws as r128 did (colours, lights)
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from '../game/config.js';
import { staticShadowCaster } from './shadow-cache.js';
import { drain, runSliced } from './build-queue.js';

const mats = new Map(), geos = new Map(), cache = new Map();
let root = null;
const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

/**
 * Toon shading: the sun lights a surface in three bands (shadow / mid / lit) instead of a smooth
 * gradient. The hemisphere light is not banded, so it fills the shadow side with soft colour.
 */
const TOON_STEPS = [0.45, 0.78, 1];
const gradientMap = (() => {
  const t = new THREE.DataTexture(new Uint8Array(TOON_STEPS.map(v => Math.round(v * 255))), TOON_STEPS.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();
/**
 * Whites keep their shape. By day a face facing the sun and the sky gets ~1.6× its colour (sun 0.95 + sky 0.62,
 * ambience.js), so any colour brighter than ~0.6 clips to pure white on every lit face and a white thing (snow, ice,
 * clouds, white cloth, feathers) reads as one flat block. Bright colours with little hue are pressed down towards
 * ~0.72 here, so the top still reaches white and the sides keep their grey-blue steps; colourful bright tones
 * (sun yellow, skin, sand) are left alone. It is done in the toon shader itself, after the vertex colours and the
 * texture, so merged models, ground tiles and material copies (night, the player lamp) all get it.
 */
const TAME = { knee: 0.55, slope: 0.38, satFrom: 0.12, satTo: 0.38 };
/**
 * Lit colours past 1 no longer clip channel by channel. The press above changes the colour a face is painted;
 * the light still multiplies it by up to ~1.6, so a lit top, a lit side and a painted detail of a bright thing
 * all came out as the same clipped value (white blocks with no detail, gold turned flat lemon). Here the lit
 * result itself rolls off: under `knee` nothing changes; above it the brightest channel eases towards 1 on a
 * soft curve and the other channels follow by the same factor, so the hue stays and a brighter face stays
 * brighter. Self-lit glows (emissive) roll off the same way.
 */
const SHOULDER = { knee: 0.7 };
/** The same roll-off in JS (tests): a lit [r, g, b] (may pass 1) → what the screen shows. */
export function shoulderLight(c) {
  const hi = Math.max(...c), K = SHOULDER.knee;
  if (hi <= K) return c.slice();
  const to = K + (1 - K) * (1 - Math.exp(-(hi - K) / (1 - K)));
  return c.map(v => v * to / hi);
}
const glsl = v => v.toFixed(3);
THREE.ShaderLib.toon.fragmentShader = THREE.ShaderLib.toon.fragmentShader
  .replace('void main() {', `vec3 tameWhite( vec3 c ) {
	float hi = max( max( c.r, c.g ), c.b );
	if ( hi <= ${glsl(TAME.knee)} ) return c;
	float sat = ( hi - min( min( c.r, c.g ), c.b ) ) / hi;
	float k = ( ${glsl(TAME.knee)} + ( hi - ${glsl(TAME.knee)} ) * ${glsl(TAME.slope)} ) / hi;
	return c * mix( k, 1.0, smoothstep( ${glsl(TAME.satFrom)}, ${glsl(TAME.satTo)}, sat ) );
}
void main() {`)
  .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb = tameWhite( diffuseColor.rgb );')
  .replace('void main() {', `vec3 shoulderLight( vec3 c ) {
	float hi = max( max( c.r, c.g ), c.b );
	if ( hi <= ${glsl(SHOULDER.knee)} ) return c;
	float to = ${glsl(SHOULDER.knee)} + ${glsl(1 - SHOULDER.knee)} * ( 1.0 - exp( - ( hi - ${glsl(SHOULDER.knee)} ) / ${glsl(1 - SHOULDER.knee)} ) );
	return c * ( to / hi );
}
void main() {`)
  .replace('#include <opaque_fragment>', 'outgoingLight = shoulderLight( outgoingLight );\n\t#include <opaque_fragment>');
/**
 * Vật liệu toon dùng chung. Nhận tham số như MeshStandardMaterial (roughness/metalness bị bỏ qua);
 * mặc định flat shading để khối đa giác giữ cạnh sắc, truyền flatShading: false cho mặt phẳng có texture.
 */
function toonMat(props = {}) {
  const { roughness, metalness, flatShading = true, ...rest } = props;
  const m = new THREE.MeshToonMaterial({ gradientMap, ...rest });
  m.flatShading = flatShading;
  return m;
}
/** The shared plain-colour toon material `mat(c)` handed out (not a copy of it): rigid-skin.js folds those into vertex colours. */
const isSharedMat = m => !!(m && m.color && mats.get(m.color.getHex()) === m);
function mat(c) {
  if (typeof c !== 'number') return c;
  let m = mats.get(c);
  if (!m) { m = toonMat({ color: c }); mats.set(c, m); }
  return m;
}
function geo(key, make) { let g = geos.get(key); if (!g) { g = make(); g.userData.shared = true; geos.set(key, g); } return g; } // (shared: many models draw it, disposeGeometries leaves it)
const G = {
  box:    (w, h, d)      => geo(`box|${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)),
  cone:   (r, h, s)      => geo(`cone|${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s)),
  cyl:    (rt, rb, h, s) => geo(`cyl|${rt}|${rb}|${h}|${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)),
  ico:    r              => geo(`ico|${r}`, () => new THREE.IcosahedronGeometry(r, 0)),
  dodeca: r              => geo(`dod|${r}`, () => new THREE.DodecahedronGeometry(r, 0)),
  /** A flat polygon [[x, z], …] pushed up h, its bottom at y = 0 (stands, odd-shaped floors); low poly. */
  prism:  (pts, h)       => geo(`prism|${h}|${pts.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(';')}`, () => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    return g;
  }),
};
/** parent: undefined → root hiện tại, null → không gắn. */
/**
 * A sign box: [side ×4, front, back] where five faces are one material is two draws (a face group each), not six (three draws one
 * material group at a time). The box's index is reordered once per geometry: the five side faces first, the front last.
 */
const signGeos = new WeakMap();
function twoGroups(g) {
  let t = signGeos.get(g);
  if (!t) {
    const ix = g.index.array, faces = [0, 1, 2, 3, 5, 4], out = new ix.constructor(ix.length);
    faces.forEach((f, i) => out.set(ix.subarray(f * 6, f * 6 + 6), i * 6));
    t = g.clone(); t.setIndex(new THREE.BufferAttribute(out, 1)); t.clearGroups(); t.addGroup(0, 30, 0); t.addGroup(30, 6, 1);
    signGeos.set(g, t);
  }
  return t;
}
function mesh(g, c, x, y, z, parent) {
  if (Array.isArray(c) && c.length === 6 && g.index && g.groups.length === 6 && g.index.count === 36 && c[0] === c[1] && c[1] === c[2] && c[2] === c[3] && c[3] === c[5] && c[4] !== c[0]) { g = twoGroups(g); c = [c[0], c[4]]; }
  const m = new THREE.Mesh(g, Array.isArray(c) ? c : mat(c));
  m.position.set(x, y, z); m.castShadow = !(m.material.userData && m.material.userData.noShadow); m.receiveShadow = true;
  const p = parent === undefined ? root : parent;
  if (p) p.add(m);
  return m;
}
/** Hộp có đáy tại y. */
const box = (w, h, d, c, x, y, z, parent) => mesh(G.box(w, h, d), c, x, y + h / 2, z, parent);
function group(x, y, z, ry, s, parent) {
  const g = new THREE.Group();
  g.position.set(x, y, z); g.rotation.y = ry || 0; g.scale.setScalar(s || 1);
  const p = parent === undefined ? root : parent;
  if (p) p.add(g);
  return g;
}
function limb(parent, x, z, w, h, m) { const p = group(x, h, z, 0, 1, parent); box(w, h, w, m, 0, -h, 0, p); return p; }

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.anisotropy = 4;
  return t;
}
const texMat = t => toonMat({ map: t });
/** Texture vẽ tay, cache theo key. */
const patternMat = (key, w, h, draw) => memo('pat|' + key, () => texMat(canvasTex(w, h, draw)));
/** Vải sọc cho mái hiên quầy hàng. */
const stripeMat = (c1, c2) => patternMat(`stripe|${c1}|${c2}`, 64, 16, (g, w, h) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(i * 8, 0, 8, h); }
});
const cloudMat = toonMat({ color: 0xffffff, emissive: 0x9aa6b8, emissiveIntensity: 0.12 });

/** Bảng gỗ có chữ (mặt trước = chữ). */
function signMats(text, opts) {
  const o = Object.assign({ w: 256, h: 96, bg: '#efe3c4', fg: '#4a2e17', size: 46, border: '#8a5530', face: C.WOOD }, opts);
  return memo('sign|' + text + '|' + JSON.stringify(o), () => {
    const t = canvasTex(o.w, o.h, (g, w, h) => {
      g.fillStyle = o.border; g.fillRect(0, 0, w, h);
      g.fillStyle = o.bg; g.fillRect(8, 8, w - 16, h - 16);
      g.fillStyle = o.fg; g.font = `800 ${o.size}px Nunito, 'Segoe UI', sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      // Fit any language: try the whole text and every two-line split, give each the biggest size
      // (up to o.size) that fits inside the border, and draw the one that reads biggest (ties: fewer lines, more even)
      const room = w - 28, font = s => `800 ${s}px Nunito, 'Segoe UI', sans-serif`;
      g.font = font(100);
      const wide = l => g.measureText(l).width / 100; // width per px of font size
      const opts = [[text]];
      [...text.matchAll(/ /g)].forEach(m => opts.push([text.slice(0, m.index), text.slice(m.index + 1)]));
      let best = null;
      for (const lines of opts) {
        const size = Math.min(o.size, Math.floor(room / Math.max(...lines.map(wide))), Math.floor((h - 16) / (lines.length * 1.1)));
        const even = lines.length > 1 ? Math.abs(wide(lines[0]) - wide(lines[1])) : 0;
        if (!best || size > best.size || (size === best.size && lines.length === best.lines.length && even < best.even)) best = { lines, size: Math.max(10, size), even };
        else if (size === best.size && lines.length < best.lines.length) best = { lines, size: Math.max(10, size), even };
      }
      g.font = font(best.size);
      const lh = best.size * 1.1, y0 = h / 2 + 2 - (best.lines.length - 1) * lh / 2;
      best.lines.forEach((l, i) => g.fillText(l, w / 2, y0 + i * lh));
    });
    t.magFilter = THREE.LinearFilter;
    const side = mat(o.face), front = toonMat({ map: t, flatShading: false });
    return [side, side, side, side, front, side];
  });
}
/** Vật liệu tự tạo, cache theo key (vd. kính trong suốt, lưới thép có alpha). */
const customMat = (key, make) => memo('mat|' + key, make);

const kit = { setRoot: r => { root = r; }, getRoot: () => root, mat, toonMat, G, mesh, box, group, limb, canvasTex, patternMat, stripeMat, customMat, cloudMat, signMats };

const B = box;
const grp = group;
const add = mesh;

let shadowMat = null;
const shadowOnlyMat = () => shadowMat || (shadowMat = new THREE.ShaderMaterial({
  vertexShader: 'void main() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
  fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
  userData: { nodeLook: 'shadowOnly' }, // its WebGPU twin (engine/gpu/shader-looks.js)
}));

/** Unindexed copies of shared geometries, so merging reads plain triangle lists. */
const flatGeos = new Map();
function flatOf(g) {
  let f = flatGeos.get(g.id);
  if (!f) {
    const ng = g.index ? g.toNonIndexed() : g;
    const a = ng.attributes;
    f = { pos: a.position.array, nor: a.normal ? a.normal.array : null, uv: a.uv ? a.uv.array : null, count: a.position.count,
      col: a.color && a.color.itemSize === 3 && !a.color.normalized ? a.color.array : null };
    flatGeos.set(g.id, f);
  }
  return f;
}
const hasTexture = m => !!(m.map || m.emissiveMap || m.alphaMap || m.normalMap || m.bumpMap || m.specularMap);
const isVisible = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };

/**
 * Bake the static part of a world for drawing. Nothing under `root` may move afterwards.
 *
 * 1. Every opaque single-material mesh is merged, per material, into one geometry in root space:
 *    one draw call per material instead of one per object. (InstancedMesh would also cut the
 *    count, but three r128 re-binds every vertex attribute on each instanced draw, and a few
 *    hundred of those per frame cost more than the triangles.)
 * 2. Transparent meshes keep their own objects (they are sorted by depth); identical ones are
 *    still instanced when there are `minCount` or more.
 * 3. Groups left empty are removed and what remains stops recomputing its matrices, so the
 *    renderer no longer walks ~1500 objects a frame for things that never change.
 */
/**
 * The merge is also cut by BAKE_TILE × BAKE_TILE m cells of the ground (by where each object stands): one mesh per
 * material per cell, each culled by the camera (and by the sun's shadow box). Merged over the whole map, every mesh
 * touched the view, so the GPU drew all ~320k static triangles of the zoo every frame (twice with shadows) while the
 * camera sees a corner: a 2015 iPad ran 10 fps with nobody near. `?bake=0` merges the whole map (the old way, to
 * compare on a device); `?bake=<m>` another cell size.
 */
export const BAKE_TILE = (() => {
  try { const m = /[?&]bake=(\d+)/.exec(location.search); return m ? +m[1] : 32; } catch (_) { return 32; }
})();
/**
 * A shared plain-colour toon material (`mat(c)`, nothing else on it) merges into ONE material for every colour,
 * its colour moving into the vertices (vertexColorMat: the toon shader tames whites after the vertex colours, so the
 * picture is the same). Merged per material, a cell of the zoo or of a home was a few dozen draw calls (one per
 * colour of fence, leaf, stone…), and a 2015 iPad's Safari spends ~0.08 ms on each: 310 calls in an empty home were
 * 24 ms a frame. Returns the colour to fold, or null (the material stays its own: textured, glowing, see-through…).
 */
function foldColor(m) {
  if (!isSharedMat(m) || m.map || m.emissiveMap || m.alphaMap || m.transparent || !m.visible || m.side !== THREE.FrontSide) return null;
  if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || (m.emissive && m.emissive.getHex() !== 0)) return null;
  return m.color;
}
/** Vertex colours for `count` vertices of colour `c` into `arr` from vertex `at`. */
function fillColor(arr, at, count, c) {
  for (let i = at; i < at + count; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
}
/** Inside a part that moves after the build (a swing's ropes): `userData.live` on it or on a parent. */
const inLivePart = (o, root) => { for (let x = o; x && x !== root; x = x.parent) if (x.userData.live) return true; return false; };

/**
 * runSliced (build-queue.js) for a builder that uses the kit: the root where B() adds things is the builder's own across
 * its pauses, and the rest of the game gets its own back in between.
 */
function runKitSliced(gen, opts = {}) {
  let outer = null, mine = root;
  return runSliced(gen, { ...opts, enter: () => { outer = root; root = mine; }, leave: () => { mine = root; root = outer; } });
}

/** bakeStatic in one go (the menu scenes, the labs). */
function bakeStatic(root, minCount = 3) { drain(bakeStaticSteps(root, minCount)); }

/**
 * bakeStatic as a generator: it yields between the parts of the work (a top-level child, a group of merged meshes,
 * every ~24 meshes of a big group), so build-queue.js can spread the bake over frames. The result is the same.
 */
function* bakeStaticSteps(root, minCount = 3) {
  root.updateWorldMatrix(true, false); // the root's own matrix; each child below is updated as it is visited
  const inv = root.matrixWorld.clone().invert();
  const m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3();
  const solid = new Map(), clear = new Map(), casters = new Map(); // casters: cell → position arrays
  const collect = o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || o.userData.baked || !isVisible(o) || inLivePart(o, root)) return;
    const m = o.material, a = o.geometry.attributes;
    const mergeable = !m.transparent && !(m.transmission > 0) && !m.vertexColors && !m.morphTargets && !m.skinning
      && a.position && a.normal && (!hasTexture(m) || a.uv) && !o.userData.noMerge;
    const map = mergeable ? solid : clear;
    let cell = '';
    if (mergeable && BAKE_TILE) { v.setFromMatrixPosition(o.matrixWorld); cell = `|${Math.floor(v.x / BAKE_TILE)},${Math.floor(v.z / BAKE_TILE)}`; }
    const mk = mergeable && foldColor(m) ? 'vc' : m.id; // every plain colour: one vertex-coloured material
    const key = mergeable ? `${mk}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}${cell}` : `${o.geometry.id}:${m.id}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(o);
  };
  collect(root);
  for (const c of root.children.slice()) { c.updateMatrixWorld(true); c.traverse(collect); yield; }

  for (const [key, list] of solid) {
    const vc = key.startsWith('vc|');
    const mat = vc ? vertexColorMat() : list[0].material, withUv = !vc && hasTexture(mat), cell = BAKE_TILE ? key.slice(key.indexOf('|', key.indexOf('|') + 1) + 1) : '';
    let total = 0;
    for (const o of list) total += flatOf(o.geometry).count;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = withUv ? new Float32Array(total * 2) : null;
    const col = vc ? new Float32Array(total * 3) : null;
    let at = 0;
    let nth = 0;
    for (const o of list) {
      if (++nth % 24 === 0) yield;
      const f = flatOf(o.geometry);
      m4.multiplyMatrices(inv, o.matrixWorld);
      n3.getNormalMatrix(m4);
      const flip = m4.determinant() < 0; // a mirrored object: keep the triangles facing out
      for (let i = 0; i < f.count; i++) {
        // within each triangle, swap the 2nd and 3rd vertex when mirrored
        const src = flip && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i;
        v.fromArray(f.pos, src * 3).applyMatrix4(m4).toArray(pos, (at + i) * 3);
        v.fromArray(f.nor, src * 3).applyMatrix3(n3).normalize().toArray(nor, (at + i) * 3);
        if (uv) { uv[(at + i) * 2] = f.uv[src * 2]; uv[(at + i) * 2 + 1] = f.uv[src * 2 + 1]; }
      }
      if (col) fillColor(col, at, f.count, foldColor(o.material));
      at += f.count;
      o.parent.remove(o);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const merged = new THREE.Mesh(g, mat);
    // Front-faced shadow casters go into the single shadow-only mesh below
    const shared = list[0].castShadow && mat.side === THREE.FrontSide && !mat.alphaTest;
    if (shared) { if (!casters.has(cell)) casters.set(cell, []); casters.get(cell).push(pos); }
    merged.castShadow = list[0].castShadow && !shared; merged.receiveShadow = list[0].receiveShadow;
    if (BAKE_TILE) g.computeBoundingSphere();
    merged.frustumCulled = !!BAKE_TILE; // one cell: culled; the whole map (bake=0): always drawn
    merged.userData.baked = true;
    root.add(merged);
    yield;
  }

  // The shadow pass ignores materials, so all static casters can be one draw call there. In the
  // main pass this mesh puts every vertex outside the view: nothing is rasterised.
  // (one per cell: the sun's shadow box takes only the cells round the player)
  for (const list of casters.values()) {
    let n = 0;
    for (const p of list) n += p.length;
    const all = new Float32Array(n);
    let off = 0;
    for (const p of list) { all.set(p, off); off += p.length; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(all, 3));
    if (BAKE_TILE) g.computeBoundingSphere();
    const shadow = new THREE.Mesh(g, shadowOnlyMat());
    shadow.castShadow = true; shadow.receiveShadow = false; shadow.frustumCulled = !!BAKE_TILE;
    shadow.userData.baked = shadow.userData.shadowOnly = true;
    root.add(staticShadowCaster(shadow)); // drawn into the shadow map only when the still shadows change (shadow-cache.js)
    yield;
  }

  for (const list of clear.values()) {
    if (list.length < minCount) continue;
    const im = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length);
    list.forEach((m, i) => { im.setMatrixAt(i, m4.multiplyMatrices(inv, m.matrixWorld)); m.parent.remove(m); });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = !list[0].castShadow ? false : true; im.receiveShadow = true;
    // three 0.187 culls an InstancedMesh by the sphere round all its copies (r128 could not): the aquarium's glass
    // panes no longer draw (nor copy the frame for their refraction, glass-fx.js) from the far side of the zoo
    im.computeBoundingSphere();
    im.frustumCulled = !!BAKE_TILE;
    root.add(im);
    yield;
  }

  // Drop the groups that held only merged meshes, deepest first
  const prune = o => {
    for (const c of o.children.slice()) prune(c);
    if (o !== root && !o.isMesh && !o.isLight && !o.isSprite && !o.isLine && !o.isPoints && !o.children.length && !o.userData.keep) {
      // Anything still holding this group as an anchor keeps reading the right world position
      o.matrixWorld.decompose(o.position, o.quaternion, o.scale);
      o.parent.remove(o);
    }
  };
  const fix = o => { if (o !== root && !inLivePart(o, root)) o.matrixAutoUpdate = false; };
  // The still meshes that cast but could not join the shadow-only mesh (double-sided, cut-out, see-through):
  // their shadows are drawn with the still world's, only when it changes (shadow-cache.js)
  const still = o => {
    if (o.isMesh && !o.isSkinnedMesh && o.castShadow && !o.userData.shadowOnly && !o.customDepthMaterial && !inLivePart(o, root)) staticShadowCaster(o, true);
  };
  for (const c of root.children.slice()) {
    prune(c);
    if (!c.parent) { yield; continue; }
    // What is left never moves (but a live part): fix its matrices once
    c.updateMatrixWorld(true);
    c.traverse(fix);
    c.traverse(still);
    yield;
  }
}

/**
 * A model hidden while off camera still had every joint's matrix recomputed each frame
 * (three walks the whole graph whatever `visible` says). With this, a hidden model costs one call.
 * Showing it again recomputes everything: updateMatrix marks the world matrix stale.
 */
function skipHiddenMatrices(g) {
  const base = g.updateMatrixWorld;
  g.updateMatrixWorld = function (force) { if (this.visible) base.call(this, force); };
  return g;
}

/** Free what bakeStatic built for `root` (merged geometries are not shared). */
function disposeBaked(root) {
  root.traverse(o => {
    if (o.isInstancedMesh && o.dispose) o.dispose();
    else if (o.isMesh && o.userData.baked) o.geometry.dispose();
  });
}

/**
 * Free the GPU copies of the geometries a model owns (a person who left, a world's dynamic root): three.js keeps a
 * geometry's buffers until dispose() whatever happens to the mesh. Merged geometries (userData.baked, shared by look key)
 * and instanced meshes (owned by their crowd / batch) are left alone; a geometry another model still draws is simply
 * uploaded again on its next frame.
 */
function disposeGeometries(root) {
  root.traverse(o => {
    if (o.geometry && !o.isInstancedMesh && !o.userData.baked && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.isSkinnedMesh && o.skeleton) o.skeleton.dispose(); // (rigid-skin.js: its bone texture)
  });
}

/**
 * One toon material for every merged model: the colour lives in the vertices. Self-lit copies
 * (ambience.js) multiply their emissive by the vertex colour, see litCopy there.
 */
let vcMat = null;
const vertexColorMat = () => vcMat || (vcMat = toonMat({ color: 0xffffff, vertexColors: true }));
const mergedGeos = new Map();
const MERGED_KEEP = 400; // merged looks kept for reuse
const _col = new THREE.Color();
/**
 * Merge the plain coloured meshes directly under `parent` into one mesh with vertex colours:
 * one draw call (and one shadow call) instead of one per box. Child groups (limbs, a hand that
 * holds items) stay as they are. Textured or multi-material meshes are left alone.
 * `key` names the result for reuse: models built from the same look share the geometry.
 * `only(mesh)` (optional): false leaves that mesh as it is (one a model animates or recolours itself).
 */
function mergeParts(parent, key, only = null) {
  // Opaque toon parts only: the merged mesh is opaque, so a see-through child (the golden friendship
  // ring under a player, glass) stays its own mesh. Merged in, it would turn solid and stick to the
  // body (a person re-merged for riding bent forward with the ring round their waist), and the
  // geometry cached under `key` would carry it to every later model of that look
  const parts = parent.children.filter(o => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.map && o.material.color && !o.material.transparent && (!only || only(o)));
  if (parts.length < 2) return null;
  // Pixel-skinned parts (game/person-skin.js mark them): keep UVs into its atlas, use its one material
  const skinned = parts.find(m => m.userData.skin), skin = skinned && skinned.userData.skin;
  if (skin) key = key && 'skin|' + key;
  let g = key && mergedGeos.get(key);
  if (g) { mergedGeos.delete(key); mergedGeos.set(key, g); } // (most recently used last)
  if (!g) {
    const list = parts.map(m => {
      m.updateMatrix();
      const c = m.geometry.clone().applyMatrix4(m.matrix);
      if (skin) skin.uv(c, m.userData.cells);
      else if (c.attributes.uv) c.deleteAttribute('uv');
      _col.copy(m.material.color);
      const n = c.attributes.position.count, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = _col.r; arr[i * 3 + 1] = _col.g; arr[i * 3 + 2] = _col.b; }
      c.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return c;
    });
    const allIndexed = list.every(c => c.index), noneIndexed = list.every(c => !c.index);
    g = BufferGeometryUtils.mergeGeometries(allIndexed || noneIndexed ? list : list.map(c => (c.index ? c.toNonIndexed() : c)));
    list.forEach(c => c.dispose());
    if (!g) return null;
    if (key) {
      mergedGeos.set(key, g);
      // Sở Thú's walkers bring a new look every minute: the oldest looks go (a model still wearing one keeps its geometry, the GPU copy is sent again if drawn)
      if (mergedGeos.size > MERGED_KEEP) { const old = mergedGeos.keys().next().value; mergedGeos.get(old).dispose(); mergedGeos.delete(old); }
    }
  }
  const shadow = parts.some(m => m.castShadow);
  parts.forEach(m => parent.remove(m));
  const merged = new THREE.Mesh(g, skin ? skin.material : vertexColorMat());
  if (skin) merged.customDepthMaterial = skin.depthMaterial;
  merged.castShadow = !!shadow; merged.receiveShadow = true;
  parent.add(merged);
  return merged;
}

/**
 * A model mergeParts already folded (the shared vertex-colour material, its colours in a plain colour attribute):
 * it can join a merge with its own vertex colours.
 */
const ownColors = o => !!vcMat && o.material === vcMat && !!flatOf(o.geometry).col;
/**
 * A mesh that can be folded into a merged geometry: opaque, one material, plain attributes (bakeStatic's rule).
 * `withVc`: a mergeParts model (vertex colours on the shared material) can too (mergeCopies keeps its colours).
 */
function canMerge(o, withVc = false) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || o.userData.noMerge || inLivePart(o, null)) return false;
  const m = o.material, a = o.geometry.attributes;
  return !m.transparent && !(m.transmission > 0) && (!m.vertexColors || (withVc && ownColors(o))) && !m.morphTargets && !m.skinning
    && !!a.position && !!a.normal && (!hasTexture(m) || !!a.uv);
}

/**
 * Merged copies of `meshes` (all canMerge) in the space of `relTo`: one mesh per material and shadow
 * flags, and the front-faced casters together in one shadow-only mesh — what bakeStatic builds, except
 * that the originals are left alone (the caller hides them and may rebuild later, see world-chunks.js).
 * Each copy has a bounding sphere, so it is frustum culled. `noCast(mesh)` true: that mesh casts no shadow.
 * @returns {THREE.Mesh[]} the new meshes (not added anywhere)
 */
function mergeCopies(meshes, relTo, noCast) {
  relTo.updateMatrixWorld(true);
  const inv = relTo.matrixWorld.clone().invert();
  const m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3();
  const byKey = new Map(), casters = [], out = [];
  for (const o of meshes) {
    const cast = o.castShadow && !(noCast && noCast(o));
    const vc = ownColors(o) || !!foldColor(o.material); // every plain colour: one vertex-coloured material (see foldColor)
    const key = `${vc ? 'vc' : o.material.id}|${cast ? 1 : 0}${o.receiveShadow ? 1 : 0}`;
    let e = byKey.get(key);
    if (!e) byKey.set(key, e = { list: [], cast, vc });
    e.list.push(o);
  }
  for (const { list, cast, vc } of byKey.values()) {
    const mat = vc ? vertexColorMat() : list[0].material, withUv = !vc && hasTexture(mat);
    let total = 0;
    for (const o of list) total += flatOf(o.geometry).count;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = withUv ? new Float32Array(total * 2) : null;
    const col = vc ? new Float32Array(total * 3) : null;
    let at = 0;
    for (const o of list) {
      const f = flatOf(o.geometry);
      m4.multiplyMatrices(inv, o.matrixWorld);
      n3.getNormalMatrix(m4);
      const flip = m4.determinant() < 0;
      const own = col && ownColors(o) ? f.col : null; // a mergeParts model brings its colours per vertex
      for (let i = 0; i < f.count; i++) {
        const src = flip && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i;
        v.fromArray(f.pos, src * 3).applyMatrix4(m4).toArray(pos, (at + i) * 3);
        v.fromArray(f.nor, src * 3).applyMatrix3(n3).normalize().toArray(nor, (at + i) * 3);
        if (uv) { uv[(at + i) * 2] = f.uv[src * 2]; uv[(at + i) * 2 + 1] = f.uv[src * 2 + 1]; }
        if (own) { const k = (at + i) * 3; col[k] = own[src * 3]; col[k + 1] = own[src * 3 + 1]; col[k + 2] = own[src * 3 + 2]; }
      }
      if (col && !own) fillColor(col, at, f.count, foldColor(o.material));
      at += f.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere();
    const merged = new THREE.Mesh(g, mat);
    const shared = cast && mat.side === THREE.FrontSide && !mat.alphaTest;
    if (shared) casters.push(pos);
    merged.castShadow = !!(cast && !shared); merged.receiveShadow = list[0].receiveShadow;
    merged.userData.merged = true;
    out.push(merged);
  }
  if (casters.length) {
    let n = 0;
    for (const p of casters) n += p.length;
    const all = new Float32Array(n);
    let off = 0;
    for (const p of casters) { all.set(p, off); off += p.length; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(all, 3));
    g.computeBoundingSphere();
    const shadow = new THREE.Mesh(g, shadowOnlyMat());
    shadow.castShadow = true; shadow.receiveShadow = false;
    shadow.userData.merged = shadow.userData.shadowOnly = true; // a caller whose copies never move passes it to staticShadowCaster
    out.push(shadow);
  }
  return out;
}

export { kit, B, grp, add, limb, G, bakeStatic, bakeStaticSteps, runKitSliced, disposeBaked, disposeGeometries, mergeParts, skipHiddenMatrices, canMerge, mergeCopies, vertexColorMat, isSharedMat, foldColor };
/** The toon numbers, for the WebGPU twin of this shading (engine/gpu/node-materials.js). */
export { TOON_STEPS, TAME, SHOULDER };
