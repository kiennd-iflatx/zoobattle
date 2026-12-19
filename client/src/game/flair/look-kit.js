/**
 * Helpers shared by the second wave of Phong cách looks (back-looks.js, feet-looks.js, head-looks.js,
 * aura-looks.js): voxel toys merged into one geometry with their colours in the vertices, cached
 * materials, the body glow hung on every body mesh, and StepEffect, the base of the "Dưới chân" looks
 * that answer the wearer's steps.
 */
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { kit, mergeParts } from '../../engine/kit.js';
import { reportIssue } from '../../report-issue.js';
import { FlairEffect } from './flair.js';
import { bodyMeshes, hullGeo, hullMat } from './flair-kit.js';

const GEOS = new Map();
/**
 * Fold every mesh of `tmp` into one vertex-coloured geometry, whatever its material is (the fallback of toyGeo
 * when kit.js mergeParts refuses: it takes opaque plain toon parts only and merges nothing but two or more).
 * Null when nothing can be merged.
 */
export function foldAll(tmp) {
  const list = [];
  tmp.updateMatrixWorld(true);
  tmp.traverse(o => {
    if (!o.isMesh || !o.geometry || Array.isArray(o.material)) return;
    const c = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    c.applyMatrix4(o.matrixWorld);
    for (const name of Object.keys(c.attributes)) if (name !== 'position' && name !== 'normal') c.deleteAttribute(name);
    const col = (o.material && o.material.color) || new THREE.Color(0xffffff), n = c.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
    c.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    list.push(c);
  });
  if (!list.length) return null;
  const g = list.length === 1 ? list[0] : BufferGeometryUtils.mergeGeometries(list);
  if (list.length > 1) list.forEach(c => c.dispose());
  return g;
}
/** One geometry of boxes built by `build(group)` with B() / add(G.*), colours in the vertices (made once). */
export function toyGeo(key, build) {
  let g = GEOS.get(key);
  if (!g) {
    const tmp = new THREE.Group();
    build(tmp);
    const m = mergeParts(tmp, 'flair2|' + key);
    g = m ? m.geometry : null;
    if (!g) {
      // mergeParts said no (a shared material turned see-through, one part only, a failed merge): fold the
      // parts by hand so the look still shows, and say so once
      reportIssue('toyGeo', `merge failed: ${key}`, `${tmp.children.length} parts`);
      g = foldAll(tmp);
    }
    // Never hand back null: an effect builds meshes and shells from this on the spot
    if (!g) { g = new THREE.BoxGeometry(0.01, 0.01, 0.01); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(24 * 3).fill(1), 3)); }
    GEOS.set(key, g);
  }
  return g;
}
const MATS = new Map();
/** A material made once per key and shared by every wearer. */
export const mat = (key, make) => { let m = MATS.get(key); if (!m) { m = make(); MATS.set(key, m); } return m; };
/** Vertex colours (× instance colour) with a little light of their own: the looks still read at night. */
export const toyMat = (key, emissive = 0x161208) => mat('toy.' + key, () => kit.toonMat({ color: 0xffffff, vertexColors: true, emissive }));
/** A flat leaf lying in the XZ plane: a triangle fan from `centre` round the outline `[x, z, y?]` points (y cups it) (white vertex colours, made once). */
export function leafGeo(key, outline, centre = [0, 0]) {
  let g = GEOS.get('leaf.' + key);
  if (!g) {
    const pos = [centre[0], centre[2] || 0, centre[1]], idx = [];
    outline.forEach(([x, z, y = 0], i) => { pos.push(x, y, z); const j = (i + 1) % outline.length; idx.push(0, 1 + i, 1 + j); });
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.length).fill(1), 3));
    g.setIndex(idx); g.computeVertexNormals();
    // the fan winds one way: lighting reads the side facing up, the material draws both
    if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((v, i) => (i % 3 === 1 ? idx[i + 1] : i % 3 === 2 ? idx[i - 1] : v))); g.computeVertexNormals(); }
    GEOS.set('leaf.' + key, g);
  }
  return g;
}
/** The two-sided toon material of a leaf (vertex x instance colour), made once per key. */
export const leafMat = (key, emissive) => mat('leaf.' + key, () => { const m = kit.toonMat({ color: 0xffffff, vertexColors: true, emissive, flatShading: false }); m.side = THREE.DoubleSide; return m; });
/** A glow round a solid part, not over it (back faces of a bigger shell, flair-effects.js haloMat). */
export const haloMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide });
/** A mesh that belongs to an effect, not to the body (no body glow is hung on it). */
export const fxMesh = (geo, m, parent) => { const o = new THREE.Mesh(geo, m); o.userData.fx = true; o.castShadow = false; parent.add(o); return o; };
/** An instanced mesh for an effect: drawn whole, updated every frame. */
export function fxInstanced(geo, m, n, parent) {
  const im = new THREE.InstancedMesh(geo, m, n);
  im.frustumCulled = false; im.userData.fx = true;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(im);
  return im;
}
/**
 * How much further out from the back a look must sit when a backpack is worn: the bag (world.js, 0.22 m
 * deep at the standard size) grows with the torso's depth (body-shapes.js `d`), the back anchor does not.
 */
export const backOut = m => (m.look && m.look.backpack ? 0.22 * ((m.anchors && m.anchors.d) || 1) : 0);

/**
 * Speed of a point over the ground, measured from where it was last frame (works for every character:
 * the player, others drawn from snapshots, make-believe people, riders). A jump > 2.5 m is a teleport.
 */
export class Motion {
  constructor() { this.x = null; this.z = 0; this.speed = 0; this.vx = 0; this.vz = 0; this.d = 0; this.dir = 0; }
  update(p, dt) {
    if (this.x === null) { this.x = p.x; this.z = p.z; }
    let dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
    this.x = p.x; this.z = p.z;
    if (d > 2.5) { dx = dz = d = 0; }
    const v = dt > 0 ? d / dt : 0, f = Math.min(1, dt * 8);
    this.speed += (v - this.speed) * f;
    this.vx += ((dt > 0 ? dx / dt : 0) - this.vx) * f; this.vz += ((dt > 0 ? dz / dt : 0) - this.vz) * f;
    if (d > 1e-4) this.dir = Math.atan2(dz, dx);
    this.d = d;
    return this;
  }
}

/**
 * A "Dưới chân" look that answers steps: step(x, y, z, dir, s, moving) runs at each footfall of the
 * wearer's real movement (one every STRIDE m of ground covered, feet left and right of the path; on a
 * mount the ground under it, strides as long as the mount is big), and now and then while standing
 * still (a little tap, so a still wearer and the bag preview still show the look). `dir` = angle of
 * the walk in the ground plane (x = cos, z = sin), `s` the size of the feet's ground (1 on foot).
 * tick(dt, t, k, camera) for what runs every frame.
 */
const STRIDE = 0.62;
/** Prints lie this far over the feet root, which already clears the paving (feet-place.js FEET_LIFT, LOOK_FLOOR). */
export const LIFT = 0.06;
export class StepEffect extends FlairEffect {
  constructor(ctx) { super(ctx); this.motion = new Motion(); this.acc = 0; this.side = 1; this.idle = 0.4; }
  update(dt, t, k, camera) {
    const p = this.root.position, s = this.root.scale.x || 1, mo = this.motion.update(p, dt);
    this.acc += mo.d;
    if (k > 0.3 && this.acc >= STRIDE * s) {
      this.acc = 0; this.foot(mo.dir, s, true);
    } else if (k > 0.3 && mo.speed < 0.25) {
      this.idle -= dt;
      if (this.idle <= 0) { this.idle = (this.calm ? 2.6 : 1.7) * (this.low ? 1.4 : 1); this.foot(-(this.model.heading || 0), s, false); }
    }
    this.tick(dt, t, k, camera);
  }
  foot(dir, s, moving) {
    this.side = -this.side;
    const p = this.root.position, off = this.side * 0.15 * s;
    this.step(p.x - Math.sin(dir) * off, p.y + LIFT, p.z + Math.cos(dir) * off, dir, s, moving);
  }
  step() {}
  tick() {}
}

/**
 * A look drawn on the body itself (viền): one glow hull per body mesh, rebuilt when the body is (clothes
 * changed). One shell only (the gold viền has two) to keep the draw calls down. Its material is the
 * wearer's own (opacity and colour move per wearer).
 */
export class HullEffect extends FlairEffect {
  constructor(ctx, color, push, opacity) {
    super(ctx);
    this.hull = this.keep(hullMat(color, push * this.S, opacity));
    this.hull.blending = THREE.NormalBlending; // keeps its colour over bright ground (added light washed fire / ice / bolts to white)
    this.base = { push, opacity };
    this.hung = []; this.sig = ''; this.check = 0; this.hang();
  }
  signature() { return bodyMeshes(this.model).map(m => m.id).join(','); }
  hang() {
    this.hung.forEach(x => x.parent && x.parent.remove(x)); this.hung = [];
    this.sig = this.signature();
    for (const m of bodyMeshes(this.model)) { const h = new THREE.Mesh(hullGeo(m.geometry), this.hull); h.userData.fx = true; h.renderOrder = 2; m.add(h); this.hung.push(h); }
  }
  /** Shell strength this frame: b (0..1+) × the base opacity, push × the base push. */
  glow(k, b, push = 1) { this.hull.opacity = this.base.opacity * k * b; this.hull.userData.push.value = this.base.push * push * this.S; }
  /** A point on the wearer's outline (world coordinates), for flames, sparks, crystals. */
  onBody(y0 = 0.15, y1 = 1.85) {
    const a = Math.random() * Math.PI * 2, y = y0 + Math.random() * (y1 - y0), r = (y > 1.3 ? 0.24 : 0.34) * this.wide;
    return this.at(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  update(dt) { this.check -= dt; if (this.check <= 0) { this.check = 0.5; if (this.signature() !== this.sig) this.hang(); } }
  dispose() { this.hung.forEach(x => x.parent && x.parent.remove(x)); this.hung = []; super.dispose(); }
}
