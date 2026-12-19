/**
 * Shared bits of the Phong cách effects (game/flair): materials, little voxel shapes, the soft textures
 * drawn once on a canvas, instanced particle pools (one draw call per pool, whatever the count), and the
 * body glow hull. No image files: everything is drawn in code.
 */
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export const GOLD = 0xffd23f, GOLD_D = 0xe0a81f, CREAM = 0xfff6d0, PINK = 0xf2668b, WHITE = 0xffffff;

export const glowMat = (color, opacity = 0.6) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
export const softMat = (color, opacity = 0.85) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
export const ease = u => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);
export const back = u => { u = Math.min(1, Math.max(0, u)); const c = 1.7; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };

/** Merge little boxes [x, y, z, w, h, d] into one geometry (a voxel shape). */
export function voxels(list) {
  const parts = list.map(([x, y, z, w, h, d]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  const g = BufferGeometryUtils.mergeGeometries(parts);
  parts.forEach(p => p.dispose());
  return g;
}
/** A flat five-point star standing up, facing +z. */
export function starGeo(r = 0.16, inner = 0.07, depth = 0.05) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? inner : r;
    if (i) shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

/* Shapes made once and shared by every player's effects (never disposed) */
export const DIAMOND = new THREE.OctahedronGeometry(1, 0);
export const QUAD = new THREE.PlaneGeometry(1, 1);
export const HEART = voxels([
  ...[[-2, 2], [-1, 2], [1, 2], [2, 2]].map(([x, y]) => [x * 0.05, y * 0.05, 0, 0.05, 0.05, 0.06]),
  ...[-2, -1, 0, 1, 2].map(x => [x * 0.05, 0.05, 0, 0.05, 0.05, 0.06]),
  ...[-2, -1, 0, 1, 2].map(x => [x * 0.05, 0, 0, 0.05, 0.05, 0.06]),
  ...[-1, 0, 1].map(x => [x * 0.05, -0.05, 0, 0.05, 0.05, 0.06]),
  [0, -0.1, 0, 0.05, 0.05, 0.06],
]);

export const canvasTex = (size, draw) => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.needsUpdate = true;
  return t;
};
/** A soft round glow: white in the middle, gone at the edge. */
export const GLOW_TEX = canvasTex(64, (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
});
/** A lens-flare sparkle: four long soft rays, two short ones, a bright core. */
export const SPARKLE_TEX = canvasTex(128, (g, s) => {
  const c = s / 2;
  const ray = (len, w, rot) => {
    g.save(); g.translate(c, c); g.rotate(rot);
    const gr = g.createLinearGradient(-len, 0, len, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, len, w, 0, 0, TAU); g.fill(); g.restore();
  };
  ray(c, 3.2, 0); ray(c, 3.2, Math.PI / 2); ray(c * 0.45, 2, Math.PI / 4); ray(c * 0.45, 2, -Math.PI / 4);
  const r = g.createRadialGradient(c, c, 0, c, c, c * 0.35);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.beginPath(); g.arc(c, c, c * 0.35, 0, TAU); g.fill();
});
/** Additive textured material for camera-facing particles. */
export const texMat = (tex, color, opacity = 1) => new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

/**
 * A pool of short-lived particles drawn as ONE instanced mesh, in the coordinates of its parent.
 * emit() takes the next slot (the oldest is reused when full); update() moves, spins and shrinks the
 * live ones only, and hides the dead (scale 0). `billboard`: they face the camera; a particle emitted `flat`
 * lies on the ground turned by `ry` (footprints), `upright` stays standing and sways. Optional colour per
 * particle (setColorAt). `scale` multiplies every size.
 */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _z = new THREE.Vector3(0, 0, 1), _c = new THREE.Color();
export class Particles {
  constructor(parent, geo, mat, n, { billboard = false, colors = false, scale = 1 } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.billboard = billboard;
    this.colors = colors;
    this.scale = scale;
    this.list = Array.from({ length: n }, () => ({ alive: false, age: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.05, spin: 0, grav: 0, rx: 0, ry: 0, shape: 'shrink', stretch: 1, color: 0xffffff }));
    this.live = []; // indices of live particles: update() never walks the whole pool
    this.i = 0;
    if (colors) { for (let k = 0; k < n; k++) this.mesh.setColorAt(k, _c.setHex(0xffffff)); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    this.mesh.count = 0; this.mesh.visible = false; // drawn: only the live ones, packed at the front
    parent.add(this.mesh);
  }
  emit(x, y, z, o = {}) {
    this.i = (this.i + 1) % this.list.length;
    const p = this.list[this.i];
    if (!p.alive) this.live.push(this.i);
    Object.assign(p, { alive: true, age: 0, life: o.life || 0.6, x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, s: (o.size || 0.06) * this.scale,
      spin: o.spin || 0, grav: o.grav || 0, shape: o.shape || 'shrink', stretch: o.stretch || 1, rx: o.upright || o.flat ? 0 : Math.random() * 3, ry: o.ry != null ? o.ry : Math.random() * 3,
      sway: o.sway || 0, ph: o.ph != null ? o.ph : Math.random() * 6, onDeath: o.onDeath || null, upright: !!o.upright, flat: !!o.flat, color: o.color != null ? o.color : 0xffffff });
    return p;
  }
  update(dt, camera) {
    const L = this.live, mesh = this.mesh;
    if (!L.length) { if (mesh.visible) { mesh.visible = false; mesh.count = 0; } return; }
    let n = 0;
    for (let q = 0; q < L.length; q++) { // (an onDeath may emit more: they join the end of L and are run this pass)
      const k = L[q], p = this.list[k];
      p.age += dt;
      if (!p.alive || p.age >= p.life) {
        if (p.alive && p.onDeath) p.onDeath(p.x, p.y, p.z);
        p.alive = false;
        continue;
      }
      L[n] = k;
      p.vy -= p.grav * dt; p.x += p.vx * dt + (p.sway ? Math.sin(p.age * 3 + p.ph) * p.sway * dt : 0); p.y += p.vy * dt; p.z += p.vz * dt;
      const u = p.age / p.life;
      const f = p.shape === 'twinkle' ? Math.sin(Math.PI * u) : p.shape === 'pop' ? Math.min(1, u * 6) * (1 - u * u)
        : p.shape === 'hold' ? Math.min(1, (1 - u) / 0.3) // hold: full size, shrinks away in the last 30%
        : p.shape === 'bloom' ? back(Math.min(1, u * 6)) * Math.min(1, (1 - u) / 0.3) // pops open, stays, shrinks away (prints, flowers)
        : p.shape === 'grow' ? (0.35 + 0.9 * ease(u)) * Math.min(1, (1 - u) / 0.25) : 1 - u * u; // grow: a ring spreading out
      const s = Math.max(0.0001, p.s * f);
      if (this.billboard && camera) { _q.copy(camera.quaternion); _q2.setFromAxisAngle(_z, p.rx + p.age * p.spin); _q.multiply(_q2); }
      else if (p.flat) _q.setFromEuler(_e.set(0, p.ry + p.age * p.spin, 0)); // lying on the ground, turned once (prints, rings)
      else if (p.upright) _q.setFromEuler(_e.set(0, p.ry + Math.sin(p.age * 2 + p.ph) * 0.6, 0)); // hearts, bubbles: stay upright, sway
      else _q.setFromEuler(_e.set(p.rx + p.age * p.spin, p.ry + p.age * p.spin * 0.7, 0));
      _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(s, s * p.stretch, s));
      mesh.setMatrixAt(n, _m);
      if (this.colors) mesh.setColorAt(n, _c.setHex(p.color));
      n++;
    }
    L.length = n;
    mesh.count = n; mesh.visible = n > 0;
    if (!n) return;
    const im = mesh.instanceMatrix; im.clearUpdateRanges(); im.addUpdateRange(0, n * 16); im.needsUpdate = true; // upload the used part only
    if (this.colors) { const ic = mesh.instanceColor; ic.clearUpdateRanges(); ic.addUpdateRange(0, n * 3); ic.needsUpdate = true; }
  }
  dispose() { if (this.mesh.parent) this.mesh.parent.remove(this.mesh); this.mesh.dispose(); }
}

/**
 * Where the particles of every character in one scene live: one pool per kind (key), shared by all who
 * wear the look, in the scene's coordinates (a sparkle stays where it was born when its owner walks on).
 * Pools and their materials are made on first use and kept until the scene goes: many wearers, one
 * draw call per kind. update() once a frame for the whole scene.
 */
export class Stage {
  constructor(parent, scale = 1) { this.parent = parent; this.scale = scale; this.pools = new Map(); }
  /** The pool `key`, made with `make() → { geo, mat, n, opts }` the first time. */
  pool(key, make) {
    let p = this.pools.get(key);
    if (!p) { const d = make(); p = new Particles(this.parent, d.geo, d.mat, d.n, { ...d.opts, scale: this.scale }); p.ownMat = d.mat; this.pools.set(key, p); }
    return p;
  }
  update(dt, camera) { for (const p of this.pools.values()) p.update(dt, camera); }
  dispose() { for (const p of this.pools.values()) { p.dispose(); if (p.ownMat) p.ownMat.dispose(); } this.pools.clear(); }
}

/** A sparkle burst into a pool: little diamonds flung round a point. */
export function sparkleBurst(pool, x, y, z, n = 14, speed = 1.6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, e = (Math.random() - 0.3) * 1.2;
    pool.emit(x, y, z, { vx: Math.cos(a) * speed * Math.cos(e), vy: Math.sin(e) * speed + 0.6, vz: Math.sin(a) * speed * Math.cos(e), size: 0.045 + Math.random() * 0.04, life: 0.5 + Math.random() * 0.4, grav: 2.2, spin: 6 });
  }
}

/* ── The body glow hull ───────────────────────────────────────── */
/** The meshes of a person model that make its body (not effects, not see-through pieces). */
export function bodyMeshes(model) {
  const out = [];
  model.g.traverse(o => { if (o.isMesh && !o.userData.fx && o.material && !Array.isArray(o.material) && !o.material.transparent && !o.material.isShaderMaterial && !o.isInstancedMesh) out.push(o); });
  return out;
}
const hullGeos = new WeakMap();
/** A copy of a mesh's shape with merged corners and smooth normals, small pieces (eyes…) left out. */
export function hullGeo(geo) {
  let h = hullGeos.get(geo);
  if (h) return h;
  let g = geo.clone();
  ['normal', 'uv', 'color'].forEach(a => { if (g.attributes[a]) g.deleteAttribute(a); });
  g = BufferGeometryUtils.mergeVertices(g, 1e-3);
  dropSmallParts(g, 0.13);
  g.computeVertexNormals();
  hullGeos.set(geo, g);
  return g;
}
function dropSmallParts(geo, min) {
  if (!geo.index) return;
  const idx = geo.index.array, pos = geo.attributes.position, n = pos.count;
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]), b = find(idx[t + 1]); parent[b] = a; parent[find(idx[t + 2])] = a; }
  const box = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i), b = box.get(r) || [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], x); b[4] = Math.max(b[4], y); b[5] = Math.max(b[5], z);
    box.set(r, b);
  }
  const big = r => { const b = box.get(r); return Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) >= min; };
  const keep = [];
  for (let t = 0; t < idx.length; t += 3) if (big(find(idx[t]))) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  geo.setIndex(keep);
}
/** Additive back faces pushed out along the normals: a glow round the silhouette. */
export function hullMat(color, push, opacity) {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending });
  m.userData.push = { value: push };
  m.userData.nodeLook = 'flairHull'; // the WebGPU twin of the hook (engine/gpu/looks.js)
  m.onBeforeCompile = s => {
    s.uniforms.uPush = m.userData.push;
    s.vertexShader = 'uniform float uPush;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * uPush;');
  };
  return m;
}
