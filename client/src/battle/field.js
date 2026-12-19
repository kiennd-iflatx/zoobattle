/**
 * The battle ground: grass, the four guard posts (blocks, kit.js) with their rings, a little scenery at the edge, and
 * the shared distance map to the house (one per way of moving: walkers; fliers fly straight). Static parts go into
 * world.staticRoot and are baked into a few meshes (world.finalize); the posts stay live (they shake, get painted,
 * their flag changes side).
 */
import * as THREE from 'three';
import { B, kit, mergeParts } from '../engine/kit.js';
import { C } from '../game/config.js';
import { LAYOUT } from './config.js';
import { HOUSE } from './house.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export function buildGround(world) {
  const R = LAYOUT.field;
  for (let x = -R - 4; x <= R + 4; x += 2) for (let z = -R - 4; z <= R + 4; z += 2) {
    const d = Math.hypot(x, z);
    if (d > R + 5) continue;
    const patch = ((x + z) / 2) % 3 === 0, far = d > R - 1;
    const col = far ? 0x6f9a3a : patch ? 0x7fb043 : C.GRASS;
    B(2.02, 0.3, 2.02, col, x, -0.3, z);
  }
  // a beaten dirt yard round the house
  for (let x = -8; x <= 9; x += 1.5) for (let z = -7.5; z <= 7.5; z += 1.5) {
    if (Math.random() < 0.25) continue;
    B(1.45, 0.04, 1.45, Math.random() < 0.5 ? C.DIRT : 0xc9ad78, x + rnd(-0.1, 0.1), 0, z + rnd(-0.1, 0.1));
  }
  // the edge: bushes, rocks, trees (blocks)
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rnd(-0.05, 0.05), r = R + rnd(1.5, 4.5), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const k = i % 4;
    if (k === 0) { B(0.5, 2.0, 0.5, 0x7a4a26, x, 0, z); B(2.2, 1.6, 2.2, 0x4d9e3a, x, 1.8, z); B(1.4, 1.0, 1.4, 0x5aab43, x, 3.2, z); }
    else if (k === 1) B(rnd(0.9, 1.6), rnd(0.6, 1.0), rnd(0.9, 1.4), 0x9a958a, x, 0, z);
    else B(rnd(1.4, 2.2), rnd(0.8, 1.3), rnd(1.2, 2), 0x5aab43, x, 0, z);
  }
  // tufts in the drop field
  for (let i = 0; i < 80; i++) {
    const a = Math.random() * Math.PI * 2, r = rnd(12, R - 1);
    B(0.18, rnd(0.2, 0.4), 0.18, 0x5f9a31, Math.cos(a) * r, 0, Math.sin(a) * r);
  }
}

/** A guard post: a little block watchtower with a flag, on a ring of red stones. */
export function buildPost(world, x, z, i) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const body = new THREE.Group(); g.add(body);
  const WOOD = 0x8a5530, DARK = 0x5b3a21, LIGHT = 0xc28a4a, STONE = 0xa39d90;
  B(2.0, 0.35, 2.0, STONE, 0, 0, 0, body);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B(0.22, 2.3, 0.22, WOOD, sx * 0.72, 0.35, sz * 0.72, body);
  B(1.8, 0.18, 1.8, LIGHT, 0, 2.2, 0, body);
  for (const s of [-1, 1]) { B(1.8, 0.5, 0.12, WOOD, 0, 2.38, s * 0.84, body); B(0.12, 0.5, 1.8, WOOD, s * 0.84, 2.38, 0, body); }
  B(1.2, 0.14, 0.14, DARK, 0, 1.2, 0.72, body); B(1.2, 0.14, 0.14, DARK, 0, 1.2, -0.72, body);
  B(2.1, 0.16, 2.1, 0xb5593b, 0, 2.95, 0, body); B(1.4, 0.3, 1.4, 0xa64e34, 0, 3.1, 0, body); B(0.7, 0.3, 0.7, 0x9a4a30, 0, 3.4, 0, body);
  B(0.08, 1.3, 0.08, DARK, 0, 3.6, 0, body);
  const merged = mergeParts(body, 'battle-post');
  if (merged) { merged.castShadow = true; merged.receiveShadow = true; }
  // the flag: its own material (it changes colour when the post is taken)
  const flagMat = kit.toonMat({ color: 0xd63a2f });
  const flag = new THREE.Mesh(kit.G.box(0.9, 0.5, 0.05), flagMat);
  flag.position.set(0.47, 4.6, 0); flag.castShadow = true;
  body.add(flag);
  // the ring: red pebbles on the ground (baked with the ground) + a soft tint inside
  const R = LAYOUT.postR;
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    B(0.34, 0.12, 0.34, k % 2 ? 0xc84a3a : 0xe06a4a, x + Math.cos(a) * R, 0, z + Math.sin(a) * R);
  }
  const tint = new THREE.Mesh(new THREE.CircleGeometry(R, 40), new THREE.MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0.12, depthWrite: false }));
  tint.rotation.x = -Math.PI / 2; tint.position.set(x, 0.03, z); tint.renderOrder = 1;
  world.dynamicRoot.add(tint);
  world.dynamicRoot.add(g);
  return { i, x, z, g, body, flag, flagMat, tint, hp: 0, hpMax: 0, taken: false, shake: 0, guards: [] };
}

/* ── Where a drop may land ─────────────────────────────────────── */
export function dropOk(x, z, posts) {
  if (Math.hypot(x, z) > LAYOUT.dropMax) return false;
  if (Math.hypot(x, z) < LAYOUT.dropFromHouse) return false;
  for (const p of posts) if (!p.taken && Math.hypot(x - p.x, z - p.z) < LAYOUT.postR + LAYOUT.ringPad) return false;
  return true;
}

/* ── The shared distance map to the house (walkers) ─────────────── */
/**
 * One grid for every walker: each cell holds the path length (m) to the band round the house, round the posts. A beast
 * reads the cell it stands on and its neighbours and goes downhill; nobody searches a path of its own.
 */
export function buildFlow(posts) {
  const R = LAYOUT.field + 2, CELL = 0.5, N = Math.ceil((2 * R) / CELL);
  const dist = new Float32Array(N * N).fill(Infinity), block = new Uint8Array(N * N);
  const blk = HOUSE.block;
  const at = (i, j) => j * N + i, X = i => -R + (i + 0.5) * CELL;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = X(i), z = X(j);
    const inH = x > blk.x1 - 0.4 && x < blk.x2 + 0.4 && z > blk.z1 - 0.4 && z < blk.z2 + 0.4;
    let inP = false;
    for (const p of posts) if (Math.hypot(x - p.x, z - p.z) < 1.5) inP = true;
    if (inH || inP) block[at(i, j)] = 1;
  }
  // the goal: free cells touching the house's block
  const heap = [];
  const push = (d, k) => { heap.push([d, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
    if (block[at(i, j)]) continue;
    const x = X(i), z = X(j);
    const dx = Math.max(blk.x1 - x, 0, x - blk.x2), dz = Math.max(blk.z1 - z, 0, z - blk.z2);
    if (Math.hypot(dx, dz) < 1.0) { dist[at(i, j)] = 0; push(0, at(i, j)); }
  }
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (heap.length) {
    const [d, k] = pop();
    if (d > dist[k]) continue;
    const i = k % N, j = (k / N) | 0;
    for (const [di, dj, w] of NB) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
      const kk = at(ii, jj);
      if (block[kk]) continue;
      if (di && dj && (block[at(i + di, j)] || block[at(i, j + dj)])) continue; // no corner cutting
      const nd = d + w * CELL;
      if (nd < dist[kk]) { dist[kk] = nd; push(nd, kk); }
    }
  }
  const cellAt = (x, z) => {
    const i = Math.max(0, Math.min(N - 1, Math.floor((x + R) / CELL))), j = Math.max(0, Math.min(N - 1, Math.floor((z + R) / CELL)));
    return [i, j];
  };
  return {
    /** Path length (m) from (x, z) to the house band. */
    dist(x, z) { const [i, j] = cellAt(x, z); return dist[at(i, j)]; },
    /** The downhill direction at (x, z) (unit {x, z}), or null at the goal. */
    dir(x, z, out = { x: 0, z: 0 }) {
      const [i, j] = cellAt(x, z), d0 = dist[at(i, j)];
      let best = d0, bi = 0, bj = 0;
      for (const [di, dj] of NB) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const d = dist[at(ii, jj)];
        if (d < best) { best = d; bi = di; bj = dj; }
      }
      if (!bi && !bj) {
        if (!Number.isFinite(d0)) { const l = Math.hypot(x, z) || 1; out.x = -x / l; out.z = -z / l; return out; } // off the map / in a block: head in
        return null;
      }
      const l = Math.hypot(bi, bj); out.x = bi / l; out.z = bj / l; return out;
    },
    blocked(x, z) { const [i, j] = cellAt(x, z); return !!block[at(i, j)]; },
  };
}
