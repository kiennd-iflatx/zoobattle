/**
 * The far level of an animal, made by itself from the model it already has (no species data): each rigid part (a mesh
 * of the model, one bone of its skin) collapses to the oriented box that holds it, in the part's own mean colour
 * (area-weighted, so spots and a belly still tint it), and a part too small to be seen from far goes (its bone with
 * it: animal-batch.js gives the far copy fewer slots). A part that already is a box stays as it is. The bones are the
 * same, so a walk or a bob still reads; the near level is untouched. Pure geometry, cached per part geometry, so a
 * species pays once. animal-batch.js draws it only when an animal is ≤ FAR_PX px high on screen (never hides: a simpler beast); `?far=0` turns it off.
 */
import * as THREE from 'three';
import { splitParts } from './part-merge.js';

export const FAR_ON = !(typeof location !== 'undefined' && /[?&]far=0\b/.test(location.search || ''));
/** A part whose longest side is under this share of the model's radius is left out of the far level. */
const FAR_TINY = 0.12;
/** A part of at most this many triangles (a box) keeps its own faces. */
const KEEP_TRIS = 12;

const boxes = new WeakMap(); // geometry → { keep, c, R (basis, 9 floats), h (half sizes), col, ext } | null (nothing to draw)
const EMPTY = new THREE.BufferGeometry();
EMPTY.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
EMPTY.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(0), 3));
EMPTY.setAttribute('color', new THREE.BufferAttribute(new Float32Array(0), 3));

/** Eigenvectors of a symmetric 3×3 (Jacobi sweeps): the columns of the returned 9-array (row-major) are the axes. */
function eigen(m) {
  const a = m.slice(), v = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (let sweep = 0; sweep < 12; sweep++) {
    let off = 0;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      const apq = a[p * 3 + q];
      off += Math.abs(apq);
      if (Math.abs(apq) < 1e-12) continue;
      const th = (a[q * 3 + q] - a[p * 3 + p]) / (2 * apq), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { // rotate columns p, q
        const akp = a[k * 3 + p], akq = a[k * 3 + q];
        a[k * 3 + p] = c * akp - s * akq; a[k * 3 + q] = s * akp + c * akq;
      }
      for (let k = 0; k < 3; k++) { // rotate rows p, q
        const apk = a[p * 3 + k], aqk = a[q * 3 + k];
        a[p * 3 + k] = c * apk - s * aqk; a[q * 3 + k] = s * apk + c * aqk;
      }
      for (let k = 0; k < 3; k++) {
        const vkp = v[k * 3 + p], vkq = v[k * 3 + q];
        v[k * 3 + p] = c * vkp - s * vkq; v[k * 3 + q] = s * vkp + c * vkq;
      }
    }
    if (off < 1e-12) break;
  }
  return v;
}

/** The box of one part geometry (pure, cached): axis-aligned, or oriented when that is clearly tighter. */
function boxOf(g) {
  let b = boxes.get(g);
  if (b !== undefined) return b;
  const P = g.attributes.position, C = g.attributes.color, n = P.count, I = g.index, nt = I ? I.count / 3 : n / 3;
  if (!n) { boxes.set(g, null); return null; }
  // colour: the mean of the faces, each weighted by its area
  let r = 0, gg = 0, bb = 0, wsum = 0;
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3();
  const ix = k => (I ? I.getX(k) : k);
  for (let t = 0; t < nt; t++) {
    const i = ix(t * 3), j = ix(t * 3 + 1), k = ix(t * 3 + 2);
    pa.fromBufferAttribute(P, i); pb.fromBufferAttribute(P, j); pc.fromBufferAttribute(P, k);
    const w = pb.sub(pa).cross(pc.sub(pa)).length() / 2 + 1e-9;
    wsum += w;
    if (C) { r += w * (C.getX(i) + C.getX(j) + C.getX(k)) / 3; gg += w * (C.getY(i) + C.getY(j) + C.getY(k)) / 3; bb += w * (C.getZ(i) + C.getZ(j) + C.getZ(k)) / 3; }
  }
  const col = C ? [r / wsum, gg / wsum, bb / wsum] : [1, 1, 1];
  // the axis-aligned box and the covariance of the vertices
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], mean = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const x = k === 0 ? P.getX(i) : k === 1 ? P.getY(i) : P.getZ(i);
    if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; mean[k] += x / n;
  }
  const aabb = { c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], R: [1, 0, 0, 0, 1, 0, 0, 0, 1], h: [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2] };
  const vol = h => Math.max(h[0], 1e-4) * Math.max(h[1], 1e-4) * Math.max(h[2], 1e-4);
  let best = aabb;
  if (n > 24) {
    const cov = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const d = [P.getX(i) - mean[0], P.getY(i) - mean[1], P.getZ(i) - mean[2]];
      for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) cov[p * 3 + q] += d[p] * d[q];
    }
    const R = eigen(cov);
    // right-handed (a mirrored basis would turn the faces inside out)
    const det = R[0] * (R[4] * R[8] - R[5] * R[7]) - R[1] * (R[3] * R[8] - R[5] * R[6]) + R[2] * (R[3] * R[7] - R[4] * R[6]);
    if (det < 0) { R[2] = -R[2]; R[5] = -R[5]; R[8] = -R[8]; }
    const l2 = [1e9, 1e9, 1e9], h2 = [-1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const x = P.getX(i) * R[k] + P.getY(i) * R[3 + k] + P.getZ(i) * R[6 + k]; // the vertex on axis k (column k of R)
      if (x < l2[k]) l2[k] = x; if (x > h2[k]) h2[k] = x;
    }
    const m = [(l2[0] + h2[0]) / 2, (l2[1] + h2[1]) / 2, (l2[2] + h2[2]) / 2], h = [(h2[0] - l2[0]) / 2, (h2[1] - l2[1]) / 2, (h2[2] - l2[2]) / 2];
    if (vol(h) < vol(aabb.h) * 0.8) {
      best = { c: [R[0] * m[0] + R[1] * m[1] + R[2] * m[2], R[3] * m[0] + R[4] * m[1] + R[5] * m[2], R[6] * m[0] + R[7] * m[1] + R[8] * m[2]], R, h };
    }
  }
  b = { ...best, col, keep: nt <= KEEP_TRIS, ext: 2 * Math.max(aabb.h[0], aabb.h[1], aabb.h[2]) };
  boxes.set(g, b);
  return b;
}

// the faces of a unit cube: [normal, 4 corners] turned counter-clockwise seen from outside
const FACES = [
  [[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]],
  [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
  [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]],
  [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
  [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
  [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
];

// (no underside: the camera looks down on the beasts, and the box is only drawn from far)
const FARFACES = FACES.filter((f, i) => i !== 3);

/**
 * The far geometry of one part: `geo` itself when it already is a box, nothing (the empty geometry) when the part is
 * under `minExt` long, else its box (five faces) in its mean colour (position, normal, colour, index).
 */
export function farPart(geo, minExt) {
  const b = boxOf(geo);
  if (!b || b.ext < minExt) return EMPTY;
  if (b.keep) return geo;
  const pos = new Float32Array(60), nor = new Float32Array(60), col = new Float32Array(60), idx = new Uint16Array(30);
  const { R, c, h, col: k } = b;
  FARFACES.forEach(([nn, cs], f) => {
    cs.forEach((q, j) => {
      const x = q[0] * h[0], y = q[1] * h[1], z = q[2] * h[2], o = (f * 4 + j) * 3;
      pos[o] = R[0] * x + R[1] * y + R[2] * z + c[0]; pos[o + 1] = R[3] * x + R[4] * y + R[5] * z + c[1]; pos[o + 2] = R[6] * x + R[7] * y + R[8] * z + c[2];
      nor[o] = R[0] * nn[0] + R[1] * nn[1] + R[2] * nn[2]; nor[o + 1] = R[3] * nn[0] + R[4] * nn[1] + R[5] * nn[2]; nor[o + 2] = R[6] * nn[0] + R[7] * nn[1] + R[8] * nn[2];
      col[o] = k[0]; col[o + 1] = k[1]; col[o + 2] = k[2];
    });
    const v = f * 4;
    idx.set([v, v + 1, v + 2, v, v + 2, v + 3], f * 6);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** The longest side (model units) under which a part of a model of this radius is left out of the far level. */
export const farMinExt = radius => FAR_TINY * radius;
/** The most triangles a far animal draws: its biggest parts, a box each. */
const FAR_TRIS = 144;

/**
 * The far level of a whole model (pure): for each part geometry (in the skin's order) its far geometry or the empty one.
 * Parts under FAR_TINY of the model's `radius` go; of the rest the biggest (by the volume of their box) are kept while the
 * animal stays within FAR_TRIS triangles (always the biggest one).
 */
function farParts(geos, radius) {
  const minExt = farMinExt(radius), cand = [];
  geos.forEach((g, i) => {
    const b = boxOf(g);
    if (!b || b.ext < minExt) return;
    const h = b.h; // (ranked by volume: a flat decal, a spot, goes under a leg)
    cand.push({ i, area: h[0] * h[1] * h[2] * 8, tris: b.keep ? trisOfGeo(g) : 10 });
  });
  cand.sort((x, y) => y.area - x.area);
  const out = geos.map(() => EMPTY);
  let tris = 0;
  for (const c of cand) {
    if (tris && tris + c.tris > FAR_TRIS) continue;
    tris += c.tris;
    out[c.i] = farPart(geos[c.i], 0);
  }
  return out;
}
export const isEmptyFar = g => g === EMPTY;
export const emptyFar = EMPTY;

/**
 * The far level of a skin (pure): `parts` = [{ geometry, fold?, flip? }] in the skin's order (bone = index). A part that
 * is a folded mesh (part-merge.js) is judged from the small parts it was made of, as before the fold; its bone stays while
 * any of them does. -> { list: [{ geometry, color, flip, bone }] for rigidGeometry (bone counts `keep`), keep: the skin's
 * bones the far faces use, in order }.
 */
export function farPlan(parts, radius) {
  const flat = [], owner = [];
  parts.forEach((p, i) => {
    const sub = splitParts(p.geometry);
    for (const g of sub || [p.geometry]) { flat.push(g); owner.push(i); }
  });
  const gs = farParts(flat, radius), used = new Set();
  gs.forEach((g, j) => { if (!isEmptyFar(g)) used.add(owner[j]); });
  const keep = [...used].sort((x, y) => x - y), list = [];
  gs.forEach((g, j) => {
    if (isEmptyFar(g)) return;
    const p = parts[owner[j]];
    list.push({ geometry: g, color: p.fold || null, flip: !!p.flip, bone: keep.indexOf(owner[j]) });
  });
  return { list, keep };
}
/** Triangles of a geometry (the sheets' numbers). */
export const trisOfGeo = g => Math.round((g.index ? g.index.count : g.attributes.position.count) / 3);
