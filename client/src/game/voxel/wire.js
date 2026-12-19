/**
 * Zoo animals drawn from the sample/wireframe.html designs (data in wire-data.js, made by the converter).
 * Each model is cut into the handles the old model had (head, legs, tail, ears, trunk, wings, arms…) with the
 * pivots where its pose code expects them, so the game's own animation drives it; size and speed stay the old ones.
 * Every handle's boxes and painted marks are merged into one mesh (one draw call per moving part).
 */
import * as THREE from 'three';
import { kit, grp, mergeParts } from '../../engine/kit.js';
import DATA from './wire-data.js';

// corner i of a part: x = i & 1, y = i & 2, z = i & 4 (the wireframe page's order)
const FACES = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]];
const geos = new Map();

/** Eight corners → a closed six-sided block, each face wound to look outwards. */
function blockGeo(key, c) {
  let g = geos.get(key);
  if (g) return g;
  const P = i => new THREE.Vector3(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
  const mid = new THREE.Vector3();
  for (let i = 0; i < 8; i++) mid.add(P(i));
  mid.multiplyScalar(1 / 8);
  const pos = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), fc = new THREE.Vector3();
  for (const f of FACES) {
    const q = f.map(P);
    n.crossVectors(a.subVectors(q[1], q[0]), b.subVectors(q[2], q[0]));
    fc.copy(q[0]).add(q[1]).add(q[2]).add(q[3]).multiplyScalar(0.25).sub(mid);
    if (n.dot(fc) < 0) q.reverse();
    for (const i of [0, 1, 2, 0, 2, 3]) pos.push(q[i].x, q[i].y, q[i].z);
  }
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  geos.set(key, g);
  return g;
}

/** A painted mark: one quad lying just over a face (corners already counter-clockwise from outside). */
function quadGeo(key, c) {
  let g = geos.get(key);
  if (g) return g;
  const pos = [];
  for (const i of [0, 1, 2, 0, 2, 3]) pos.push(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  geos.set(key, g);
  return g;
}

/** Species whose body colour changes in play (chameleon): the main colour gets its own material, never merged. */
const OWN_SKIN = new Set(['chameleon']);

function build(id, s) {
  const D = DATA[id];
  const g = grp(0, 0, 0, 0, s, null);
  const nodes = [g];
  for (let i = 1; i < D.t.length; i++) {
    const [, parent, x, y, z] = D.t[i];
    nodes.push(grp(x, y, z, 0, 1, nodes[parent]));
  }
  let skin = null, skinCol = -1;
  if (OWN_SKIN.has(id)) {
    const count = new Map();
    D.p.forEach(p => count.set(p[1], (count.get(p[1]) || 0) + 1));
    skinCol = [...count].sort((u, v) => v[1] - u[1])[0][0];
    skin = kit.mat(D.c[skinCol]).clone();
  }
  const matOf = ci => (ci === skinCol ? skin : kit.mat(D.c[ci]));
  D.p.forEach((p, k) => {
    const [ni, ci, kind] = p;
    let m;
    if (kind === 0) {
      const [x0, y0, z0, x1, y1, z1] = p.slice(3);
      m = kit.mesh(kit.G.box(x1 - x0, y1 - y0, z1 - z0), matOf(ci), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, nodes[ni]);
    } else m = kit.mesh(blockGeo(`${id}|${k}`, p.slice(3)), matOf(ci), 0, 0, 0, nodes[ni]);
  });
  D.d.forEach((d, k) => {
    const m = kit.mesh(quadGeo(`${id}|d${k}`, d.slice(2)), matOf(d[1]), 0, 0, 0, nodes[d[0]]);
    m.castShadow = false;
  });
  nodes.forEach((n, i) => mergeParts(n, `wire|${id}|${i}`, skin ? (m => m.material !== skin) : null));
  // the handles, by the old model's names: 'legs.2' → legs[2]
  const out = { g, legs: [], legH: D.legH, s, ...D.n };
  D.t.forEach(([name], i) => {
    if (!i) return;
    const [k, j] = name.split('.');
    if (j === undefined) out[k] = nodes[i];
    else (out[k] || (out[k] = []))[+j] = nodes[i];
  });
  if (skin) { out.skin = skin; out.colorTmp = new THREE.Color(); }
  return out;
}

export default Object.fromEntries(Object.keys(DATA).map(id => [id, s => build(id, s)]));
