/**
 * Tapered block for the voxel animals: sharp edges, flat faces, the kit's toon colour material (so the
 * per-part merge folds it in like a plain B box).
 *
 * T(w, h, d, color, x, y, z, parent, o) — like kit B (bottom at y, centred on x/z), but one end shrinks:
 *   o.ax = 'x'  (default) the +x end (muzzle, nose) shrinks: height h*o.th, depth d*o.td, shifted o.dy / o.dz
 *   o.ax = '-x' the -x end shrinks (fish tail, narrow rump)
 *   o.ax = 'y'  the top shrinks: width w*o.tw, depth d*o.td, shifted o.dx / o.dz (necks, legs, trapezoid bodies)
 *   o.ax = '-y' the bottom shrinks (deep chest, slim belly)
 *   o.top = true keeps the top edge straight (horse head: straight nose line, chin sloping up); o.bot = true the bottom edge
 *   o.rx / o.ry / o.rz turn it about its centre.
 */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { kit } from '../../engine/kit.js';

const geos = new Map();
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function taperGeo(w, h, d, ax, a, b, da, db, top, bot) {
  const key = [w, h, d, ax, a, b, da, db, top ? 1 : 0, bot ? 1 : 0].map(v => typeof v === 'number' ? v.toFixed(4) : v).join('|');
  let g = geos.get(key);
  if (g) return g;
  const pts = [], hw = w / 2, hh = h / 2, hd = d / 2;
  const rectX = (x, cy, cz, sy, sz) => { for (const i of [-1, 1]) for (const k of [-1, 1]) pts.push(V(x, cy + i * sy, cz + k * sz)); };
  const rectY = (y, cx, cz, sx, sz) => { for (const i of [-1, 1]) for (const k of [-1, 1]) pts.push(V(cx + i * sx, y, cz + k * sz)); };
  if (ax === 'x' || ax === '-x') {
    const sy = hh * a, sz = hd * b;
    let cy = da;
    if (top) cy = hh - sy; else if (bot) cy = -hh + sy;
    const far = ax === 'x' ? hw : -hw;
    rectX(-far, 0, 0, hh, hd);
    rectX(far, cy, db, Math.max(sy, 0.002), Math.max(sz, 0.002));
  } else {
    const sx = hw * a, sz = hd * b, far = ax === 'y' ? hh : -hh;
    rectY(-far, 0, 0, hw, hd);
    rectY(far, da, db, Math.max(sx, 0.002), Math.max(sz, 0.002));
  }
  // a plain BufferGeometry: three 0.187 clones with `new this.constructor()`, and a ConvexGeometry made with
  // no points throws, so merging these parts into one mesh (kit.js mergeParts, bakeStatic) crashed the page
  g = new THREE.BufferGeometry().copy(new ConvexGeometry(pts));
  geos.set(key, g);
  return g;
}

export function T(w, h, d, color, x, y, z, parent, o = {}) {
  const ax = o.ax || 'x', side = ax === 'x' || ax === '-x';
  const a = side ? (o.th ?? 1) : (o.tw ?? 1), b = o.td ?? 1;
  const da = side ? (o.dy || 0) : (o.dx || 0), db = o.dz || 0;
  const m = kit.mesh(taperGeo(w, h, d, ax, a, b, da, db, o.top, o.bot), color, x, y + h / 2, z, parent);
  if (o.rx || o.ry || o.rz) m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
  return m;
}
