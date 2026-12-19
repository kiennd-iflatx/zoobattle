/**
 * The yard's crops (game-data `homestead.crops`): the plants of every vegetable bed and field, and the fruit of every
 * fruit tree, drawn as one InstancedMesh per kind (about ten draw calls for the whole island, thinned on low quality).
 * Each plant is its own instance, so a pick can take it away and let it grow back: `pick` hides the few ripe plants
 * (or fruits) nearest to a spot, they sink away, stay gone, and grow back in `growSec` seconds.
 * A plot is one bed, field or tree: { id, item, rect (local metres), reachM (how far outside it counts as "at it"), refs }. The Space
 * interaction on them is made by actions.js (`crops: true`); what a plot gives is `crops.<piece kind>.items[<piece key>]`.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vertexColorMat } from '../../engine/kit.js';
import { onFrame } from '../frame-hooks.js';
import { hash2, rng } from './paint.js';
import { Network } from '../../network.js';

const ease = k => k * k * (3 - 2 * k);
const SHRINK_MS = 350;

const geos = {};
/** One plant of each kind as a vertex-coloured geometry (so a whole field is one instanced draw). */
function plantGeo(kind) {
  if (geos[kind]) return geos[kind];
  const parts = [], col = new THREE.Color();
  const box = (c, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y + h / 2 * Math.cos(rx) * Math.cos(rz), z);
    const n = g.attributes.position.count, a = new Float32Array(n * 3); col.setHex(c);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g);
  };
  const leaves = (n, c1, c2, len, tilt, r, w, y) => { for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n + 0.4; box(i % 2 ? c1 : c2, w, len, 0.03, Math.cos(a) * r, y, Math.sin(a) * r, Math.sin(a) * tilt, 0, -Math.cos(a) * tilt); } };
  if (kind === 'wheat') {
    box(0xc8b24c, 0.05, 0.85, 0.05, 0, 0, 0); box(0xe6b83a, 0.1, 0.32, 0.1, 0, 0.82, 0); box(0xf2d060, 0.04, 0.16, 0.04, 0, 1.12, 0);
    box(0xb4a040, 0.16, 0.03, 0.05, 0.07, 0.45, 0, 0, 0, 0.5); box(0xb4a040, 0.16, 0.03, 0.05, -0.07, 0.6, 0, 0, 0, -0.5);
  } else if (kind === 'maize') {
    box(0x6aa63a, 0.1, 1.7, 0.1, 0, 0, 0); box(0x5a9a34, 0.5, 0.04, 0.14, 0.25, 0.9, 0, 0, 0, 0.5); box(0x5a9a34, 0.5, 0.04, 0.14, -0.25, 1.2, 0, 0, 0, -0.5);
    box(0x78b040, 0.5, 0.04, 0.14, 0, 0.6, 0.25, 0, 1.57, 0.5); box(0xf0c93a, 0.13, 0.32, 0.13, 0.12, 0.95, 0); box(0x7aaa44, 0.17, 0.2, 0.17, 0.12, 1.2, 0);
    box(0xd9c46a, 0.05, 0.25, 0.05, 0, 1.65, 0); box(0xd9c46a, 0.16, 0.04, 0.05, 0, 1.85, 0);
  } else if (kind === 'sunflower') {
    box(0x4f8f38, 0.08, 1.3, 0.08, 0, 0, 0); box(0x5a9e40, 0.4, 0.04, 0.2, 0.25, 0.55, 0, 0, 0, 0.5); box(0x5a9e40, 0.4, 0.04, 0.2, -0.25, 0.8, 0, 0, 0, -0.5);
    box(0xf5c21b, 0.1, 0.7, 0.7, 0.1, 1.0, 0); box(0xf5c21b, 0.1, 0.5, 0.5, 0.12, 1.1, 0, 0, 0, 0); box(0xf8d040, 0.1, 0.7, 0.3, 0.11, 1.0, 0, 0.78, 0, 0); box(0x6b3c1c, 0.1, 0.32, 0.32, 0.17, 1.17, 0);
  } else if (kind === 'carrot') {
    box(0xf08a2a, 0.16, 0.14, 0.16, 0, 0.02, 0); box(0xe8761c, 0.1, 0.1, 0.1, 0, 0, 0);
    leaves(4, 0x5fa836, 0x4d9e3a, 0.5, 0.45, 0.1, 0.07, 0.15);
  } else if (kind === 'cabbage') {
    box(0x7fc055, 0.5, 0.36, 0.5, 0, 0.02, 0); box(0x93d06a, 0.34, 0.14, 0.34, 0, 0.3, 0);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) box(0x66a044, dx ? 0.14 : 0.5, 0.3, dz ? 0.14 : 0.5, dx * 0.3, 0.02, dz * 0.3);
    for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) box(0x598d3b, 0.16, 0.18, 0.16, dx * 0.32, 0.02, dz * 0.32);
  } else if (kind === 'beet') {
    box(0x8c2a52, 0.26, 0.2, 0.26, 0, 0, 0); box(0x6e1f40, 0.14, 0.1, 0.14, 0, 0, 0);
    leaves(5, 0x3d8c3a, 0x4c9a3c, 0.55, 0.4, 0.12, 0.14, 0.2);
  } else if (kind === 'pumpkin') {
    box(0xf08c2a, 0.7, 0.5, 0.7, 0, 0.02, 0);
    for (const s of [-1, 1]) { box(0xd9761c, 0.2, 0.46, 0.62, s * 0.3, 0.04, 0); box(0xd9761c, 0.62, 0.46, 0.2, 0, 0.04, s * 0.3); }
    box(0xf5a24a, 0.36, 0.08, 0.36, 0, 0.5, 0); box(0x4c7a2c, 0.12, 0.2, 0.12, 0, 0.55, 0);
  } else { // a fruit of a tree: apple, orange, lemon
    const c = { apple: 0xd8362e, orange: 0xf0962c, lemon: 0xf4d03a }[kind];
    box(c, 0.34, 0.34, 0.34, 0, 0, 0); box(0xffffff, 0.1, 0.1, 0.02, 0.07, 0.2, 0.18);
  }
  return (geos[kind] = mergeGeometries(parts));
}
/* The picked plants the server says are still growing back (crop:state at the join of one's own home): kept until the garden is drawn, then
 * applied; the server owns the timers, so a reload never refills a half-picked garden. */
let saved = null, applyNow = null;
Network.on('onCropState', d => { saved = d && d.left ? { at: performance.now(), left: d.left } : null; if (applyNow) applyNow(saved); });

/** Free the plant geometries (kept per attach: detach disposes them). */
export function dropCrops() { for (const k of Object.keys(geos)) { geos[k].dispose(); delete geos[k]; } }

const rectOfPiece = p => (p.rect ? p.rect : [p.x - p.w / 2, p.z - p.d / 2, p.x + p.w / 2, p.z + p.d / 2]);

/**
 * Draw the crops of the pieces and return what the yard needs to pick them.
 * @param fruits [{ piece, variant, x, y, z }] fruit spots the trees reported while they were drawn (pieces.js tree)
 * @returns {{ plots, ripe(plot, x, z), pick(plot, x, z), reachM, growSec, stop() }}  x, z in local metres
 */
export function buildCrops({ data, H, density, fruits }) {
  const cfg = data.crops, growMs = cfg.growSec * 1000, growVis = Math.min(10000, growMs * 0.4), tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3();
  const plots = [], byGeo = new Map();
  const inst = (plot, kind, x, y, z, ry, sy = 1) => {
    e.set(0, ry, 0); q.setFromEuler(e);
    const ref = { m: new THREE.Matrix4().compose(v.set(x, y, z), q, s.set(1, sy, 1)), x, z, until: 0, at: 0, mesh: null, i: 0 };
    if (!byGeo.has(kind)) byGeo.set(kind, []);
    byGeo.get(kind).push(ref); plot.refs.push(ref);
  };

  for (const p of data.pieces) {
    const k = cfg[p.kind];
    const item = k && k.items[p[k.key]];
    if (!item) continue;
    const rect = p.kind === 'tree' ? [p.x - k.halfM, p.z - k.halfM, p.x + k.halfM, p.z + k.halfM] : rectOfPiece(p);
    const plot = { id: p.id, kind: p.kind, item, rect, reachM: k.reachM, patchM: k.patchM, takes: k.takes, refs: [] };
    const [x1, z1, x2, z2] = rect;
    if (p.kind === 'veg_bed') { // the plants stand in rows in the bed (the soil, boards and furrows are baked, pieces.js vegBed)
      const r = rng(Math.floor(p.x * 31 + p.z * 17) + 7), cols = Math.max(3, Math.floor(p.w / 1.1)), rows = Math.max(3, Math.floor(p.d / 1.1));
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++)
        inst(plot, p.veg, p.x - p.w / 2 + (i + 0.5) * p.w / cols + (r() - 0.5) * 0.15, 0.16, p.z - p.d / 2 + (j + 0.5) * p.d / rows + (r() - 0.5) * 0.15, r() * 6.28);
    } else if (p.kind === 'field') {
      const gap = { wheat: 0.34, maize: 0.8, sunflower: 1.15 }[p.crop], step = gap / Math.sqrt(Math.max(0.3, density));
      for (let z = z1 + 0.5; z < z2 - 0.4; z += p.crop === 'wheat' ? 0.9 : step * (p.crop === 'sunflower' ? 1.3 : 1)) {
        for (let x = x1 + 0.4; x < x2 - 0.3; x += step) {
          const jx = (hash2(x, z, 21) - 0.5) * 0.12, jz = p.crop === 'wheat' ? (hash2(x, z, 22) - 0.5) * 0.3 : (hash2(x, z, 22) - 0.5) * 0.1;
          inst(plot, p.crop, x + jx, 0.14, z + jz, hash2(x, z, 25) * 6.28, 0.88 + hash2(x, z, 23) * 0.3);
        }
      }
    } else if (p.kind === 'tree') {
      for (const f of fruits) if (f.piece === p.id) inst(plot, p.variant, f.x, f.y, f.z, 0);
    }
    if (plot.refs.length) plots.push(plot);
  }

  const meshes = [];
  for (const [kind, refs] of byGeo) {
    const mesh = new THREE.InstancedMesh(plantGeo(kind), vertexColorMat(), refs.length);
    refs.forEach((ref, i) => { ref.mesh = mesh; ref.i = i; mesh.setMatrixAt(i, ref.m); });
    mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = false; mesh.receiveShadow = false; mesh.computeBoundingSphere();
    mesh.name = 'crops:' + kind; mesh.userData.crops = true;
    H.add(mesh); meshes.push(mesh);
  }

  const growing = new Set(), byId = new Map(plots.map(p => [p.id, p]));
  plots.forEach(pl => pl.refs.forEach((r, k) => { r.k = k; }));
  /** Hide the plants the server says are still growing, each for the time it has left. */
  function restore(from) {
    if (!from) return;
    const now = performance.now(), gone = now - from.at; // (what the server said, less the time since)
    for (const [id, list] of Object.entries(from.left)) {
      const plot = byId.get(id);
      if (!plot) continue;
      for (const [k, was] of Object.entries(list)) {
        const ms = was - gone, ref = plot.refs[Number(k)];
        if (!ref || !(ms > 0) || ref.until > now) continue;
        ref.at = now - SHRINK_MS * 2; ref.until = now + Math.min(ms, growMs); growing.add(ref);
      }
    }
  }
  /** The ripe plants one pick at (x, z) takes: the plot's few nearest within reach (so a next press finds the next ones). */
  function chosen(plot, x, z, now) {
    const [x1, z1, x2, z2] = plot.rect, px = Math.min(x2, Math.max(x1, x)), pz = Math.min(z2, Math.max(z1, z));
    return plot.refs.filter(r => r.until <= now).map(r => ({ r, d: Math.hypot(r.x - px, r.z - pz) })).filter(o => o.d <= plot.patchM)
      .sort((p, q) => p.d - q.d).slice(0, plot.takes).map(o => o.r);
  }
  const scaleOf = (ref, now) => {
    const t = now - ref.at;
    if (t < SHRINK_MS) return 1 - ease(t / SHRINK_MS);
    return now < ref.until - growVis ? 0 : ease(Math.min(1, (now - (ref.until - growVis)) / growVis));
  };
  const stop = onFrame('homesteadCrops', (dt, now) => {
    if (!growing.size) return;
    const touched = new Set();
    for (const ref of growing) {
      const k = scaleOf(ref, now);
      tmp.copy(ref.m); const m = tmp.elements;
      for (const c of [0, 4, 8]) { m[c] *= k; m[c + 1] *= k; m[c + 2] *= k; }
      ref.mesh.setMatrixAt(ref.i, tmp); touched.add(ref.mesh);
      if (now >= ref.until) growing.delete(ref);
    }
    for (const mesh of touched) mesh.instanceMatrix.needsUpdate = true;
  });

  applyNow = restore; restore(saved);
  return {
    plots, growSec: cfg.growSec,
    /** Is there anything ripe to pick for someone standing at (x, z)? */
    ripe: (plot, x, z) => chosen(plot, x, z, performance.now()).length > 0,
    /** Pick: the plants go and grow back; how many came away. */
    pick(plot, x, z) {
      const now = performance.now(), list = chosen(plot, x, z, now);
      for (const ref of list) { ref.at = now; ref.until = now + growMs; growing.add(ref); }
      return list.map(r => r.k); // (the plant indexes: the server keeps their regrowth)
    },
    stop() { stop(); growing.clear(); if (applyNow === restore) applyNow = null; for (const m of meshes) { if (m.parent) m.parent.remove(m); m.dispose(); } dropCrops(); },
  };
}
