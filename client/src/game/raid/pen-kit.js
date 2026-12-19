/**
 * Đột Nhập Bất Ổn — the toolbox the Chuồng Quý's yard and its Đền Linh Thú are drawn with (pen-yard.js,
 * shrine-a.js / shrine-b.js), so each design is only shapes: boxes and low-poly kit shapes; sub-assemblies may sit in grp() groups (flattened at
 * the end); `live()` groups are the parts that move (marked userData.live, kept apart, animated by the
 * design's ticks); `glow*` parts light up at night (one merged mesh, vertex colours as their own light ×
 * the night: no lights); `glass` parts are one merged see-through mesh. finish() folds every still part
 * into ONE mesh, so a whole house costs a handful of draw calls.
 */
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { kit, B, add, grp, G, mergeParts } from '../../engine/kit.js';
import { hash01 } from '../util.js';
import { PRECIOUS_U } from './precious-u.js';

export const PAL = {
  WOOD: 0x8a5530, WOOD_D: 0x6b3f22, WOOD_L: 0xb07a45, STRAW: 0xd9a85a, STRAW_D: 0xb5834f, GOLD: 0xffd23f, GOLD_D: 0xe0a81f, GOLD_DD: 0xb07a12,
  STONE: 0x938c7c, STONE_L: 0xb9b2a0, STONE_D: 0x6f695c, RED: 0xd8483c, RED_D: 0x9c2f27, CREAM: 0xf6f1e4, WHITE: 0xffffff, DARK: 0x33261a,
  BLUE: 0x4fb0e6, BLUE_D: 0x2f7fb8, TEAL: 0x3fb8a8, LEAF: 0x5fa836, LEAF_D: 0x478f2b, BAMBOO: 0x9cc25a, BAMBOO_D: 0x6f9a3a, SAND: 0xd9b26a, SAND_D: 0xb38a48,
  METAL: 0x9aa3ab, METAL_D: 0x6c757d, STEEL: 0x7d8790, ICE: 0xbfe8f5, ICE_D: 0x8cc9e3, PINK: 0xe86e8f, VIOLET: 0x9a6bd6, ORANGE: 0xf28a2e,
  LAMP: 0xffe08a, WIN: 0xffd98a, EMERALD: 0x3fd08a, RUBY: 0xff5a6a, SAPPHIRE: 0x5a9bff, AMETHYST: 0xc07bff, CLOUD: 0xffffff, SKY: 0x8fd3ff,
  DIRT: 0xa8794a, DIRT_L: 0xc9a062, MOSS: 0x7aa84a, BED: 0xa8c46a, JADE: 0x6cc29a, JADE_L: 0xa6dcbf, JADE_D: 0x3f9474, JADE_P: 0xd9efe2,
  TILE: 0xc8322f, WATER: 0x4fa9df, WATER_L: 0x9fd8f5, PAPER: 0xf6e3b4,
};

let glowVC = null;
/** Vertex colours that also give their own light: a little by day, fully at night (PRECIOUS_U.uNight). */
export function glowMat() {
  if (glowVC) return glowVC;
  glowVC = kit.toonMat({ color: 0xffffff, vertexColors: true });
  glowVC.onBeforeCompile = sh => {
    sh.uniforms.uNight = PRECIOUS_U.uNight;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uNight;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vColor.rgb * ( 0.22 + uNight * 0.95 );');
  };
  glowVC.customProgramCacheKey = () => 'raidGlowVC';
  return glowVC;
}
let glassM = null;
const glassMat = () => glassM || (glassM = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false }));

/** One mesh of `meshes` (their colours in the vertices) in the space of `rel`, with material `m`. */
function mergeInto(meshes, rel, m) {
  if (!meshes.length) return null;
  rel.updateMatrixWorld(true);
  const inv = rel.matrixWorld.clone().invert(), col = new THREE.Color();
  const list = meshes.map(o => {
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (g.attributes.uv) g.deleteAttribute('uv');
    col.copy(o.material.color);
    const n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  });
  const geo = BufferGeometryUtils.mergeGeometries(list);
  list.forEach(g => g.dispose());
  meshes.forEach(o => o.parent && o.parent.remove(o));
  const mesh = new THREE.Mesh(geo, m);
  mesh.userData.ownGeo = true;
  return mesh;
}

/**
 * A drawing kit for one design. `root` = the design's group (centre of the house at 0, front = +z).
 * @returns the kit: B / A (still parts), glow / glowA (night lights), glass, live(), flag(), lantern(),
 *   gem(), roof helpers, r(i, k) deterministic randoms, tick(fn) (fn(t, dt) every frame), finish()
 */
export function designKit(root, key) {
  const glowG = new THREE.Group(), glassG = new THREE.Group();
  glowG.userData.kind = 'glow'; glassG.userData.kind = 'glass';
  root.add(glowG, glassG);
  const ticks = [];
  const k = {
    root, ticks,
    B: (w, h, d, c, x, y, z, p = root) => B(w, h, d, c, x, y, z, p),
    A: (geo, c, x, y, z, p = root) => add(geo, c, x, y, z, p),
    grp: (x, y, z, ry = 0, s = 1, p = root) => grp(x, y, z, ry, s, p),
    glow: (w, h, d, c, x, y, z, p = glowG) => B(w, h, d, c, x, y, z, p),
    glowA: (geo, c, x, y, z, p = glowG) => add(geo, c, x, y, z, p),
    glass: (w, h, d, c, x, y, z) => B(w, h, d, c, x, y, z, glassG),
    /** A moving part: a group kept out of the merge (its own boxes merged inside it). */
    live: (x, y, z, ry = 0, p = root) => { const g = grp(x, y, z, ry, 1, p); g.userData.live = true; return g; },
    tick: fn => ticks.push(fn),
    /** Lights that ride on a live part: a sub-group of it, merged into one glowing mesh at finish(). */
    liveLit: (part) => { const g = new THREE.Group(); g.userData.kind = 'liveglow'; part.add(g); return g; },
    r: (i, j = 0) => hash01(i, j, 911),
    /** A gable roof along x over a w × d box, ridge h above y. */
    gable(w, d, h, c, y, x = 0, z = 0, over = 0.18, t = 0.12, p = root) {
      const half = w / 2 + over, ang = Math.atan2(h, half), L = Math.hypot(half, h) + 0.04;
      for (const s of [-1, 1]) {
        const m = add(G.box(L, t, d + over * 2), c, x + s * half / 2, y + h / 2, z, p);
        m.rotation.z = -s * ang;
      }
      return y + h;
    },
    /** A four-sided pyramid roof over a w-square: the cone of 4 sides turned to the axes. */
    hip(w, h, c, y, x = 0, z = 0, p = root) { const m = add(G.cone(w / Math.SQRT2, h, 4), c, x, y + h / 2, z, p); m.rotation.y = Math.PI / 4; return m; },
    /** Battlements round a w × d top at y. */
    crenels(w, d, y, c, x = 0, z = 0, step = 0.42, p = root) {
      const n = Math.max(2, Math.round(w / step)), m = Math.max(2, Math.round(d / step));
      for (let i = 0; i < n; i += 2) { const px = x - w / 2 + (i + 0.5) * w / n; B(w / n, 0.22, 0.16, c, px, y, z - d / 2 + 0.08, p); B(w / n, 0.22, 0.16, c, px, y, z + d / 2 - 0.08, p); }
      for (let i = 0; i < m; i += 2) { const pz = z - d / 2 + (i + 0.5) * d / m; B(0.16, 0.22, d / m, c, x - w / 2 + 0.08, y, pz, p); B(0.16, 0.22, d / m, c, x + w / 2 - 0.08, y, pz, p); }
    },
    /** A pole with a waving pennant (the cloth is a live part). */
    flag(x, y, z, c, h = 0.9, s = 1, p = root) {
      B(0.05 * s, h, 0.05 * s, PAL.WOOD_D, x, y, z, p); B(0.09 * s, 0.07 * s, 0.09 * s, PAL.GOLD, x, y + h, z, p);
      const f = k.live(x, y + h - 0.32 * s, z, 0, p);
      B(0.4 * s, 0.26 * s, 0.03, c, 0.22 * s, 0, 0, f); B(0.14 * s, 0.18 * s, 0.031, 0xffffff, 0.28 * s, 0.04 * s, 0, f);
      const ph = k.r(Math.round(x * 10), Math.round(z * 10)) * 6;
      ticks.push(t => { f.rotation.y = Math.sin(t * 2.6 + ph) * 0.45; f.rotation.x = Math.sin(t * 4.1 + ph) * 0.06; });
      return f;
    },
    /** A hanging lantern: a dark cap and foot, a glowing body. */
    lantern(x, y, z, c = PAL.LAMP, s = 1, p = root) {
      B(0.2 * s, 0.05 * s, 0.2 * s, PAL.DARK, x, y + 0.26 * s, z, p); B(0.18 * s, 0.04 * s, 0.18 * s, PAL.DARK, x, y - 0.02 * s, z, p);
      k.glow(0.15 * s, 0.24 * s, 0.15 * s, c, x, y + 0.02 * s, z);
    },
    /** A cut gem (an icosahedron) that glows. */
    gem(x, y, z, c, r = 0.14) { return k.glowA(G.ico(r), c, x, y, z); },
    /** Lit windows on a face: n panes across w at height y, on the plane z (front) facing +z. */
    windows(n, w, y, z, h = 0.3, c = PAL.WIN, x = 0) { for (let i = 0; i < n; i++) k.glow(0.22, h, 0.04, c, x - w / 2 + (i + 0.5) * w / n, y, z); },
    /** Fold every still part into one mesh, the lights into one, the glass into one. */
    finish() {
      // sub-assemblies (plain groups) are flattened into root so the merge sees their boxes
      const flat = [];
      root.updateMatrixWorld(true);
      const inv = root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
      root.traverse(o => {
        if (!o.isMesh || o.parent === root) return;
        let p = o.parent, skip = false;
        while (p && p !== root) { if (p.userData.live || p.userData.kind) { skip = true; break; } p = p.parent; }
        if (!skip && o.material && o.material.transparent) skip = true;
        if (!skip) flat.push(o);
      });
      for (const o of flat) {
        m4.multiplyMatrices(inv, o.matrixWorld);
        o.parent.remove(o);
        m4.decompose(o.position, o.quaternion, o.scale);
        root.add(o);
      }
      const empty = [];
      root.traverse(o => { if (o !== root && o.isGroup && !o.userData.live && !o.userData.kind && !o.children.length && o.parent) empty.push(o); });
      for (const o of empty) o.parent.remove(o); // not while walking the tree (it would skip a sibling)
      const still = mergeParts(root, key ? 'raidpen|' + key : null);
      if (still) still.castShadow = true;
      // lights and glass: anywhere in the design except inside live parts (those stay with their part)
      const lit = [], gl = [];
      glowG.traverse(o => { if (o.isMesh) lit.push(o); });
      glassG.traverse(o => { if (o.isMesh) gl.push(o); });
      const gm = mergeInto(lit, root, glowMat()); if (gm) { gm.castShadow = false; root.add(gm); }
      const tm = mergeInto(gl, root, glassMat()); if (tm) { tm.castShadow = false; tm.renderOrder = 1; root.add(tm); }
      root.remove(glowG); root.remove(glassG);
      const lits = [];
      root.traverse(o => { if (o.userData.kind === 'liveglow') lits.push(o); });
      for (const g of lits) { const ms = []; g.traverse(o => { if (o.isMesh) ms.push(o); }); const m = mergeInto(ms, g, glowMat()); if (m) { m.castShadow = false; g.add(m); } }
      root.traverse(o => { if (o.userData.live) mergeParts(o, null, m => !m.userData.ownGeo && !m.userData.solo); });
      return k;
    },
  };
  return k;
}

/** Free what a finished design made itself (merged light / glass geometries; the still mesh is cached). */
export function disposeDesign(root) {
  root.traverse(o => { if (o.isMesh && o.userData.ownGeo) o.geometry.dispose(); });
}
