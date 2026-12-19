/**
 * The yard's ground: a raised grass slab (dirt sides, grass lip) cut by the stream's channel, mottled grass,
 * dirt paths with stepped edges, grass tufts. Heights are relative to the slab's top (the root group sits there).
 */
import { bx, rng, vary, tint, pick, PAL, hash2 } from './paint.js';
import * as THREE from 'three';
import { waterBox, waterMat } from '../water.js';

let brightWater = null;
/** The game's water, a little lighter (the yard's stream reads as clear water next to warm grass); shares the texture, so it drifts with the rest. */
const clearWater = () => brightWater || (brightWater = Object.assign(waterMat().clone(), { color: new THREE.Color(1.22, 1.28, 1.2) }));

const LIP = 0.14;            // the grass cap on the dirt body

const union = (rects, z1, z2) => {
  // x-intervals covered by any rect that spans the whole strip [z1, z2]
  const iv = rects.filter(([, a, , b]) => a <= z1 + 1e-6 && b >= z2 - 1e-6).map(([x1, , x2]) => [x1, x2]).sort((p, q) => p[0] - q[0]);
  const out = [];
  for (const [a, b] of iv) { const l = out[out.length - 1]; if (l && a <= l[1] + 1e-6) l[1] = Math.max(l[1], b); else out.push([a, b]); }
  return out;
};
const minus = (A, B) => {
  let out = A.map(a => a.slice());
  for (const [b0, b1] of B) out = out.flatMap(([a0, a1]) => (b1 <= a0 || b0 >= a1) ? [[a0, a1]] : [[a0, Math.min(a1, b0)], [Math.max(a0, b1), a1]].filter(([p, q]) => q - p > 1e-3));
  return out;
};

/** The raised ground: boxes per z-strip, the stream's channel left open; the bed and the water drawn in. */
export function buildSlab(g, data, waterRects) {
  const SLAB = data.slab.height, r = rng(5);
  const slab = data.slab.rects;
  for (const [ax1, az1, ax2, az2] of slab) bx(g, 0x5a4a30, (ax1 + ax2) / 2, -SLAB + 0.05, (az1 + az2) / 2, ax2 - ax1 + 2.4, 0.03, az2 - az1 + 2.4); // the dark foot of the island's earth
  const zs = [...new Set([...slab.flatMap(q => [q[1], q[3]]), ...waterRects.flatMap(q => [q[1], q[3]])])].sort((a, b) => a - b);
  for (let i = 0; i < zs.length - 1; i++) {
    const z1 = zs[i], z2 = zs[i + 1];
    if (z2 - z1 < 1e-3) continue;
    const land = union(slab, z1, z2);
    if (!land.length) continue;
    const wet = union(waterRects, z1, z2);
    for (const [x1, x2] of minus(land, wet)) {
      const cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
      bx(g, 0x9a683c, (x1 + x2) / 2, -SLAB, cz, w, SLAB - LIP, d);
      bx(g, PAL.grass[0], (x1 + x2) / 2, -LIP, cz, w, LIP, d);
    }
    for (const [x1, x2] of wet) { // channel: bed + water
      const cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
      bx(g, 0x3f86b8, (x1 + x2) / 2, -SLAB, cz, w, 0.12, d);
      waterBox(w, 0.06, d, (x1 + x2) / 2, -SLAB + 0.12, cz, g).material = clearWater();
    }
  }
  // dirt skirt: a darker band at the foot of the slab sides is part of the lawn's own colour; nothing to draw
}

/** True when (x, z) is on the raised slab, `m` metres in from its edge. */
export const onSlab = (data, x, z, m = 0) => data.slab.rects.some(([x1, z1, x2, z2]) => x > x1 + m && x < x2 - m && z > z1 + m && z < z2 - m);

/** Mottled grass: 1.2 m cells in a few close greens (laid just over the cap), never past the slab's edge. */
export function buildGrass(g, data, isFree) {
  const [ax1, az1, ax2, az2] = data.area, S = 1.2;
  for (let z = Math.ceil(az1 / S) * S; z < az2; z += S) for (let x = Math.ceil(ax1 / S) * S; x < ax2; x += S) {
    const h = hash2(x, z, 3);
    if (h > 0.32 || !isFree(x, z) || !onSlab(data, x, z, 0.8) || !onSlab(data, x + 2.4, z + 2.4, 0.1)) continue;
    const big = false, w = S;
    const c = h < 0.17 ? PAL.grass[2] : h < 0.3 ? PAL.grassD : PAL.grass[3];
    bx(g, vary(c, rng(Math.floor(x * 7 + z * 13)), 0.012), x + w / 2, 0.004 + (big ? 0.004 : 0), z + w / 2, w - 0.05, 0.02, w - 0.05);
  }
}

/** Dirt paths: one system of straight roads (game-data `paths`: rects on the 1.2 m grid, 2 tiles wide), square corners, whole tiles that touch; a few flecks. */
export function buildPaths(g, data, isFree) {
  const S = 1.2, cells = new Map();
  for (const [x1, z1, x2, z2] of data.paths) {
    for (let z = Math.round(z1 / S) * S; z < z2 - 1e-6; z += S) for (let x = Math.round(x1 / S) * S; x < x2 - 1e-6; x += S) cells.set(`${Math.round(x / S)}|${Math.round(z / S)}`, [x, z]); // (two roads meeting lay one tile, not two on top of each other)
  }
  for (const [x, z] of cells.values()) {
    if (!onSlab(data, x + S / 2, z + S / 2, 0.5)) continue;
    const r = rng(Math.floor(x * 31 + z * 17 + 99)), c = pick(PAL.dirt, r);
    bx(g, vary(c, r, 0.012), x + S / 2, 0.016, z + S / 2, S + 0.01, 0.02, S + 0.01); // a hair over the mottled grass
    if (hash2(x, z, 11) > 0.8 && isFree(x + S / 2, z + S / 2, true)) { const fw = 0.25 + r() * 0.3; bx(g, hash2(x, z, 12) > 0.5 ? tint(c, 1.05) : tint(c, 0.94), x + 0.2 + r() * 0.7, 0.043, z + 0.2 + r() * 0.7, fw, 0.01, fw * (0.6 + r() * 0.5)); }
  }
  return cells;
}

/** A tuft of grass: three leaning blades. */
export function tuft(g, x, z, r, y = 0) {
  const c = pick(PAL.grass, r);
  for (let i = 0; i < 3; i++) {
    const a = r() * 6.28, h = 0.22 + r() * 0.2;
    bx(g, tint(c, 0.85 + r() * 0.3), x + Math.cos(a) * 0.07, y, z + Math.sin(a) * 0.07, 0.05, h, 0.05, a);
  }
}

/** One tiny wildflower: a stem and four petals, white, yellow, pink or lilac. */
export function bloom(g, x, z, r) {
  const c = pick([0xfaf6ea, 0xfaf6ea, 0xf5c21b, 0xe88aa8, 0xb48ad8], r), h = 0.14 + r() * 0.1;
  bx(g, 0x4c8a36, x, 0, z, 0.03, h, 0.03);
  bx(g, c, x, h, z, 0.13, 0.03, 0.05); bx(g, c, x, h, z, 0.05, 0.03, 0.13); bx(g, 0xf5c21b, x, h + 0.01, z, 0.05, 0.03, 0.05);
}
