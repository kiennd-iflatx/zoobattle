/**
 * Voxel look (sample/animals.png) for the birds, fliers, insects and the two reptiles.
 * Sharp boxes only; patterns are thin patches standing P1 proud of a face. Every model returns the
 * same handles as its original in species.js (head, legs, wings, tail, skin, light…), with the same
 * pivots: wings are groups at the body side, flapped about x (flapWings: rotation.x = side * angle,
 * positive folds the wing down), the slab of each wing lying flat and pointing out along ±z.
 */
import * as THREE from 'three';
import { kit, B, grp, vertexColorMat } from '../../engine/kit.js';
import { limb } from '../../engine/kit.js';
import { pairZ } from '../builders.js';
import { C } from '../config.js';

const P1 = 0.01;          // how far a painted patch stands proud of the face it sits on
const EYE = C.EYE;
const K = 0x26272b, W = 0xf4f3ef;


/** Two wing groups at (x, y, ±z) for flapWings; draw(w, side) adds the boxes, side = +1 / -1 along z. */
function wingPair(g, x, y, z, draw) {
  return [z, -z].map((zz, i) => {
    const w = grp(x, y, zz, 0, 1, g), side = i ? -1 : 1;
    w.userData.side = side;
    draw(w, side);
    return w;
  });
}

/** Side eyes on a head: a dark box on the side face at |z| = half (optionally on a coloured ring). */
function sideEyes(h, x, y, half, size, ring, ringSize) {
  pairZ(half + P1, z => {
    const o = Math.sign(z) * P1;
    if (ring) B(ringSize, ringSize, 0.02, ring, x, y - (ringSize - size) / 2, z, h);
    B(size, size, 0.02, EYE, x, y, z + (ring ? o : 0), h);
  });
}

/* The butterfly's wing (the +z one, flat): a pixel picture rasterised once from two outlines (z out, x forward) — a big
 * rounded-triangle forewing over a smaller round hindwing, a notch between them — each with its own black band and
 * veins, white dots in the band, orange inside. */
const BW_T = 0.02, BW_U = 0.016, BW_X0 = 0.2;
// outlines: [z, x, band] = a corner and the width (cells) of the black band along the edge from it to the next
const FOREWING = [[0, 0.07, 1], [0.08, 0.12, 1.2], [0.18, 0.165, 2], [0.27, 0.2, 3.3], [0.33, 0.21, 3.3], [0.37, 0.19, 3.3], [0.385, 0.14, 3.3], [0.37, 0.07, 3.3], [0.34, 0.01, 3], [0.3, -0.035, 1.2], [0.2, -0.045, 1], [0.1, -0.05, 1], [0, -0.045, 0]];
const HINDWING = [[0, -0.01, 0], [0.12, -0.035, 0], [0.2, -0.06, 2], [0.25, -0.1, 3.3], [0.275, -0.15, 3.3], [0.265, -0.205, 3.3], [0.22, -0.25, 3.3], [0.15, -0.28, 3.3], [0.08, -0.28, 3], [0.03, -0.24, 2], [0, -0.18, 0]];
const FORE_VEINS = [[0.06, 0.04, 0.32, 0.17], [0.08, 0.0, 0.35, 0.07]];
const HIND_VEINS = [[0.04, -0.07, 0.23, -0.16], [0.04, -0.1, 0.14, -0.25]];
const BW_COLORS = { K: 0x24262b, O: 0xee7420, Y: 0xf5962e, W: 0xf4f3ef };
function inPoly(p, z, x) {
  let ins = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [zi, xi] = p[i], [zj, xj] = p[j];
    if ((xi > x) !== (xj > x) && z < (zj - zi) * (x - xi) / (xj - xi) + zi) ins = !ins;
  }
  return ins;
}
/** Distance from (z, x) to the segment, and how far along it (m). */
const toSeg = (z, x, z0, x0, z1, x1) => {
  const dz = z1 - z0, dx = x1 - x0, l = Math.hypot(dz, dx), k = Math.max(0, Math.min(1, ((z - z0) * dz + (x - x0) * dx) / (l * l)));
  return [Math.hypot(z - z0 - k * dz, x - x0 - k * dx), k * l];
};
/** The picture: one letter a cell (K black, O / Y orange, W white, '.' none), rows front to back, columns out from the body. */
function butterflyWingCells() {
  const U = BW_U, cols = Math.ceil(0.4 / U), rows = Math.ceil(0.48 / U);
  // the veins: 4-connected lines of cells (a diagonal step fills the corner, so a vein never reads as dashes)
  const veinCells = veins => {
    const set = new Set();
    for (const [z0, x0, z1, x1] of veins) {
      let pi = null, pj = null;
      for (let k = 0; k <= 64; k++) {
        const i = Math.floor((z0 + (z1 - z0) * k / 64) / U), j = Math.floor((BW_X0 - x0 - (x1 - x0) * k / 64) / U);
        if (pi !== null && i !== pi && j !== pj) set.add(i + ',' + pj);
        set.add(i + ',' + j); pi = i; pj = j;
      }
    }
    return set;
  };
  const paint = (poly, veins, fill) => (vs => (i, j) => {
    const z = (i + 0.5) * U, x = BW_X0 - (j + 0.5) * U;
    if (!inPoly(poly, z, x)) return null;
    let along = 0, best = Infinity, d = 0;           // the edge whose band reaches furthest over this cell
    poly.forEach(([z0, x0, w], n) => {
      const [z1, x1] = poly[(n + 1) % poly.length], [dist, m] = toSeg(z, x, z0, x0, z1, x1);
      if (w && dist - w * U < best) { best = dist - w * U; d = dist / U; along = m + n; }
    });
    if (best < 0) return d > 0.9 && d < 2.1 && best < -U * 0.8 && Math.floor(along / (2 * U)) % 2 === 0 ? 'W' : 'K'; // dots in the middle of a wide band
    return vs.has(i + ',' + j) ? 'K' : fill;
  })(veinCells(veins));
  const fore = paint(FOREWING, FORE_VEINS, 'O'), hind = paint(HINDWING, HIND_VEINS, 'Y'), out = [];
  for (let j = 0; j < rows; j++) { let r = ''; for (let i = 0; i < cols; i++) r += fore(i, j) || hind(i, j) || '.'; out.push(r); }
  return out;
}
/**
 * The picture as one thin sheet of faces (pure), only what can be seen: the sheet's top (black, merged into
 * rectangles), the orange and the white dots as rectangles lying P1 / 2·P1 over it, its underside in pale orange,
 * and its edge. `side` −1: mirrored in z (the winding turned).
 * @returns {{ pos: number[], nor: number[], hex: number[], idx: number[] }} hex: one colour a vertex
 */
function wingSheet(side) {
  const cells = butterflyWingCells(), R = cells.length, Cn = cells[0].length, T = BW_T, U = BW_U;
  const cell = (i, j) => (j < 0 || j >= R || i < 0 || i >= Cn ? '.' : cells[j][i]);
  const pos = [], nor = [], hex = [], idx = [];
  // a quad by its four corners (x, y, z in the wing's own frame, z out), wound so its normal n faces out
  const quad = (corners, n, col) => {
    const v = pos.length / 3;
    for (const [x, y, z] of corners) { pos.push(x, y, side * z); nor.push(n[0], n[1], side * n[2]); hex.push(col); }
    const e1 = corners[1].map((c, k) => c - corners[0][k]), e2 = corners[2].map((c, k) => c - corners[0][k]);
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const out = (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] > 0) === (side > 0);
    idx.push(...(out ? [v, v + 1, v + 2, v, v + 2, v + 3] : [v, v + 2, v + 1, v, v + 3, v + 2]));
  };
  const X = j => BW_X0 - j * U, Z = i => i * U;
  // greedy rectangles of the cells `has` takes, lying flat at height y, facing up (1) or down (-1)
  const flat = (has, y, up, col) => {
    const used = cells.map(r => [...r].map(() => false)), ok = (i, j) => !used[j][i] && has(cells[j][i]);
    for (let j = 0; j < R; j++) for (let i = 0; i < Cn; i++) {
      if (!ok(i, j)) continue;
      let i1 = i, j1 = j;
      while (i1 + 1 < Cn && ok(i1 + 1, j)) i1++;
      const full = jj => { for (let k = i; k <= i1; k++) if (!ok(k, jj)) return false; return true; };
      while (j1 + 1 < R && full(j1 + 1)) j1++;
      for (let jj = j; jj <= j1; jj++) for (let k = i; k <= i1; k++) used[jj][k] = true;
      quad([[X(j), y, Z(i)], [X(j1 + 1), y, Z(i)], [X(j1 + 1), y, Z(i1 + 1)], [X(j), y, Z(i1 + 1)]], [0, up, 0], BW_COLORS[col]);
    }
  };
  const any = c => c !== '.';
  flat(any, T, 1, 'K');
  flat(c => c === 'O', T + P1, 1, 'O');
  flat(c => c === 'Y', T + P1, 1, 'Y');
  flat(c => c === 'W', T + 2 * P1, 1, 'W');
  flat(any, 0, -1, 'Y');
  // the edge: a side face wherever a cell has no neighbour, run along the edge line while the colour holds
  const edge = (lines, len, at, face) => {
    for (let l = 0; l < lines; l++) for (let k = 0, k0 = 0, c0 = null; k <= len; k++) {
      const c = k < len ? at(l, k) : null;
      if (c !== c0) { if (c0) face(l, k0, k, c0); k0 = k; c0 = c; }
    }
  };
  const col = c => (c === 'W' ? 'K' : c);
  for (const dir of [1, -1]) {
    edge(Cn, R, (i, j) => (any(cell(i, j)) && !any(cell(i + dir, j)) ? col(cell(i, j)) : null), (i, j0, j1, c) => {
      const z = Z(dir > 0 ? i + 1 : i);
      quad([[X(j0), 0, z], [X(j1), 0, z], [X(j1), T, z], [X(j0), T, z]], [0, 0, dir], BW_COLORS[c]);
    });
    edge(R, Cn, (j, i) => (any(cell(i, j)) && !any(cell(i, j - dir)) ? col(cell(i, j)) : null), (j, i0, i1, c) => {
      const x = X(dir > 0 ? j : j + 1);
      quad([[x, 0, Z(i0)], [x, 0, Z(i1)], [x, T, Z(i1)], [x, T, Z(i0)]], [dir, 0, 0], BW_COLORS[c]);
    });
  }
  return { pos, nor, hex, idx };
}
const wingGeos = {};
/** One wing's mesh: the sheet's geometry (made once a side, shared by every butterfly) in vertex colours. */
function wingMesh(side) {
  let g = wingGeos[side];
  if (!g) {
    const { pos, nor, hex, idx } = wingSheet(side), col = [];
    for (const h of hex) { const c = kit.mat(h).color; col.push(c.r, c.g, c.b); }
    g = wingGeos[side] = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
  }
  const m = new THREE.Mesh(g, vertexColorMat());
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

export default {
  parrot: s => {
    const g = grp(0, 0, 0, 0, s, null), R = 0xd8382f, Y = 0xf2c335, Gn = 0x3f9a4a, Bu = 0x2f6fd0, Bn = 0xece2cc;
    B(0.42, 0.3, 0.24, R, 0, 0, 0, g);                                 // body: front x 0.21, z ±0.12
    B(0.4, 0.05, 0.12, R, -0.4, 0.08, 0, g);                           // long tail
    B(0.16, 0.05 + P1 * 2, 0.12 + P1 * 2, Bu, -0.52, 0.08 - P1, 0, g); // blue tail tip
    B(0.14, 0.02, 0.16, Bu, -0.14, 0.3, 0, g);                         // blue rump
    pairZ(0.06, z => B(0.08, 0.04, 0.05, 0x3a3a40, 0.04, -0.04, z, g)); // tucked feet
    const h = grp(0.2, 0.26, 0, 0, 1, g);
    B(0.22, 0.22, 0.22, R, 0.02, -0.02, 0, h);                         // head: front x 0.13
    pairZ(0.11 + P1, z => B(0.1, 0.1, 0.02, W, 0.07, 0.03, z, h));     // white face patch
    sideEyes(h, 0.07, 0.07, 0.11 + P1, 0.04);
    B(0.08, 0.1, 0.1, Bn, 0.17, 0.04, 0, h);                           // pale upper beak
    B(0.05, 0.08, 0.08, K, 0.225, 0.0, 0, h);                          // dark hooked tip
    B(0.07, 0.05, 0.09, K, 0.165, -0.02, 0, h);                        // dark lower beak
    const wings = wingPair(g, 0, 0.24, 0.12, (w, sd) => {
      B(0.28, 0.05, 0.26, R, 0, 0, sd * 0.13, w);
      B(0.28 + P1 * 2, 0.05 + P1 * 2, 0.07, Y, 0, -P1, sd * 0.105, w); // yellow band
      B(0.28 + P1 * 2, 0.05 + P1 * 2, 0.12, Gn, 0, -P1, sd * 0.2, w);  // green coverts
      B(0.22, 0.05, 0.14, Bu, -0.03, 0, sd * 0.33, w);                 // blue flight feathers
    });
    return { g, head: h, legs: [], wings, legH: 0, s };
  },
  butterfly: s => {
    const g = grp(0, 0, 0, 0, s, null), Bk = 0x24262b;                  // a monarch, read from above by its wing outline
    B(0.12, 0.07, 0.07, Bk, -0.01, 0.02, 0, g);                        // thorax
    B(0.2, 0.05, 0.05, Bk, -0.16, 0.025, 0, g);                        // slim abdomen
    const h = grp(0.07, 0.03, 0, 0, 1, g);
    B(0.07, 0.07, 0.07, Bk, 0.02, -0.005, 0, h);
    pairZ(1, sd => {                                                    // two thin antennae splayed forward, round tips
      const a = grp(0.04, 0.05, sd * 0.02, -sd * 0.38, 1, h);
      B(0.15, 0.012, 0.012, Bk, 0.075, 0, 0, a);
      B(0.03, 0.028, 0.028, Bk, 0.155, -0.008, 0, a);
    });
    pairZ(0.036, z => B(0.02, 0.02, 0.012, W, 0.04, 0.02, z, h));       // eye shine
    // the wings lie almost flat (the pose holds them in a shallow V): a pixel outline, drawn flat out along z
    const wings = wingPair(g, -0.01, 0.045, 0.03, (w, sd) => {
      w.add(wingMesh(sd));
    });
    // (the duel table: a wingspan counts for less than a body; its lifts and blows raise these wings a little only and
    // set them fluttering)
    return { g, head: h, legs: [], wings, legH: 0, s, duelFit: 0.56, wingLift: 0.25, flutter: true };
  },
  bee: s => {
    const g = grp(0, 0, 0, 0, s, null), Y = 0xf2c335, Bk = 0x2b2620, Wg = 0xe8f0f4;
    B(0.22, 0.14, 0.14, Y, 0, 0, 0, g);                                // body
    [-0.05, 0.03].forEach(x => B(0.04, 0.14 + P1 * 2, 0.14 + P1 * 2, Bk, x, -P1, 0, g)); // stripes
    B(0.03, 0.06, 0.06, Bk, -0.125, 0.04, 0, g);                       // stinger end
    const h = grp(0.12, 0, 0, 0, 1, g);
    B(0.1, 0.1, 0.1, Bk, 0.02, 0.02, 0, h);
    pairZ(0.05 + P1, z => B(0.03, 0.03, 0.02, W, 0.05, 0.07, z, h));   // eye shine
    pairZ(0.03, z => B(0.02, 0.06, 0.02, Bk, 0.05, 0.12, z, h));       // antennae
    const wings = wingPair(g, -0.02, 0.14, 0.04, (w, sd) => {
      B(0.12, 0.012, 0.14, Wg, 0, 0, sd * 0.07, w);
      B(0.08, 0.012, 0.05, Wg, -0.01, 0, sd * 0.165, w);               // rounded tip step
    });
    return { g, head: h, legs: [], wings, legH: 0, s };
  },
  flamingo: s => {
    const g = grp(0, 0, 0, 0, s, null), P = 0xf28dae, Pd = 0xe0719a, Lg = 0xe58aa6;
    const legs = [0.09, -0.09].map(z => {
      const l = limb(g, 0, z, 0.06, 0.95, Lg);
      B(0.07, 0.05, 0.07, Pd, 0, -0.5, 0, l);                          // knee
      B(0.14, 0.03, 0.08, Lg, 0.03, -0.95, 0, l);                      // foot
      return l;
    });
    B(0.6, 0.34, 0.32, P, 0, 0.92, 0, g);                              // body: z ±0.16
    pairZ(0.16 + P1, z => B(0.34, 0.2, 0.02, Pd, -0.08, 1.0, z, g));   // folded wings
    B(0.16, 0.2, 0.26, Pd, -0.36, 1.02, 0, g);                         // tail feathers
    B(0.06, 0.08, 0.32 + P1 * 2, 0x3a2e32, -0.22, 0.98, 0, g);         // dark flight feathers at the back
    const h = grp(0.26, 1.2, 0, 0, 1, g);
    B(0.1, 0.62, 0.1, P, 0.02, 0, 0, h);                               // neck
    B(0.2, 0.16, 0.16, P, 0.06, 0.6, 0, h);                            // head: front x 0.16
    B(0.12, 0.08, 0.09, W, 0.21, 0.62, 0, h);                          // pale bill
    B(0.07, 0.12, 0.09, K, 0.3, 0.54, 0, h);                           // black bent tip
    sideEyes(h, 0.1, 0.68, 0.08, 0.035);
    return { g, head: h, legs, legH: 0.95, s };
  },
};
