/**
 * The Chuồng Linh Thú's one fence: it runs along the plot's segments (homestead piece `plot_rope`, style 'pen': the homestead keeps its
 * solids and draws nothing; the gap in its south side is the gate) and changes its material with the pen's family: wood (Ổ Rơm),
 * bamboo, stone, jade, cloud puffs, crystal. Two lanterns on the two posts of the gate (never more); every still part is one merged mesh.
 *   penFence(h, y, form) → group at the home's origin (the caller adds it to the world and disposes it)
 */
import * as THREE from 'three';
import { G } from '../../engine/kit.js';
import { designKit, disposeDesign, PAL as P } from '../raid/pen-kit.js';

const STEP = 1.9; // posts about every 1.9 m
const LAMP_Y = { straw: 1.1, bamboo: 1.3, stone: 1.14, jade: 1.3, cloud: 1.1, crystal: 1.05 }; // (the top of a gate post)

/** One family's fence: post(k, x, z, i, h) and rail(k, x1, z1, x2, z2, i) draw it; `lenWall` draws a continuous wall instead of rails. */
const STYLES = {
  straw: {
    post: (k, x, z) => { k.B(0.2, 1.0, 0.2, P.WOOD, x, 0, z); k.B(0.28, 0.08, 0.28, P.WOOD_L, x, 1.0, z); },
    rail: (k, x, z, len, alongX) => { for (const y of [0.3, 0.66]) k.B(alongX ? len : 0.07, 0.12, alongX ? 0.07 : len, P.WOOD_L, x, y, z); },
  },
  bamboo: {
    post: (k, x, z, i) => {
      k.A(G.cyl(0.08, 0.09, 1.15, 6), P.BAMBOO, x, 0.575, z);
      for (const y of [0.3, 0.75]) k.A(G.cyl(0.11, 0.11, 0.05, 6), P.BAMBOO_D, x, y, z);
      k.A(G.cone(0.1, 0.14, 6), P.BAMBOO_D, x, 1.22, z);
      if (i % 2) k.A(G.cyl(0.06, 0.06, 0.4, 6), P.BAMBOO, x + 0.12, 1.0, z + 0.05);
    },
    rail: (k, x, z, len, alongX) => { for (const y of [0.28, 0.62, 0.92]) k.B(alongX ? len : 0.07, 0.07, alongX ? 0.07 : len, y === 0.62 ? P.BAMBOO : P.BAMBOO_D, x, y, z); },
  },
  stone: {
    post: (k, x, z) => { k.B(0.42, 0.9, 0.42, P.STONE_L, x, 0, z); k.B(0.5, 0.1, 0.5, P.STONE, x, 0.9, z); k.B(0.3, 0.12, 0.3, P.STONE_L, x, 1.0, z); },
    rail: (k, x, z, len, alongX, i) => { // a low wall of two courses, a capstone
      k.B(alongX ? len : 0.3, 0.3, alongX ? 0.3 : len, i % 2 ? P.STONE : P.STONE_L, x, 0, z);
      k.B(alongX ? len : 0.3, 0.22, alongX ? 0.3 : len, i % 2 ? P.STONE_L : P.STONE, x, 0.3, z);
      k.B(alongX ? len : 0.38, 0.07, alongX ? 0.38 : len, P.STONE_D, x, 0.52, z);
    },
  },
  jade: {
    post: (k, x, z) => { k.B(0.34, 0.12, 0.34, P.JADE_D, x, 0, z); k.B(0.22, 0.95, 0.22, P.JADE_P, x, 0.12, z); k.B(0.32, 0.1, 0.32, P.GOLD, x, 1.07, z); k.B(0.14, 0.14, 0.14, P.JADE, x, 1.17, z); },
    rail: (k, x, z, len, alongX) => { k.B(alongX ? len : 0.08, 0.1, alongX ? 0.08 : len, P.JADE, x, 0.34, z); k.B(alongX ? len : 0.1, 0.07, alongX ? 0.1 : len, P.GOLD_D, x, 0.82, z); k.B(alongX ? len : 0.05, 0.28, alongX ? 0.05 : len, P.JADE_L, x, 0.44, z); },
  },
  cloud: { // a white picket fence capped with one soft puff each
    post: (k, x, z, i) => { k.A(G.cyl(0.06, 0.07, 0.85, 6), 0xe6f0fa, x, 0.42, z); k.glowA(G.ico(0.24 + (i % 3) * 0.02), 0xe4f0fc, x, 0.98, z); },
    rail: (k, x, z, len, alongX) => { for (const y of [0.34, 0.66]) k.B(alongX ? len : 0.05, 0.07, alongX ? 0.05 : len, 0xdcebf8, x, y, z); },
  },
  crystal: { // a low violet rock post with one short lit crystal, a thin rail
    post: (k, x, z, i) => { k.B(0.3, 0.4, 0.3, i % 2 ? 0x6f6599 : 0x8b7fb8, x, 0, z); k.glowA(G.cone(0.13, 0.6 + (i % 2) * 0.12, 5), i % 3 ? P.ICE : P.AMETHYST, x, 0.7 + (i % 2) * 0.06, z); },
    rail: (k, x, z, len, alongX) => { k.B(alongX ? len : 0.05, 0.05, alongX ? 0.05 : len, 0xa59ccc, x, 0.3, z); },
  },
};
export const FENCE_FORMS = Object.keys(STYLES);

export function penFence(h, y, form) {
  const st = STYLES[form] || STYLES.straw;
  const segs = h.data.pieces.find(p => p.id === 'plot_rope').segs;
  const root = new THREE.Group(); root.name = 'penFence';
  root.position.set(h.origin.x, y, h.origin.z);
  const k = designKit(root, `penFence|${form}`);
  const ends = new Map(); // endpoint → how many segments meet there (a gate post meets one)
  const keyOf = (x, z) => `${x},${z}`;
  for (const [x1, z1, x2, z2] of segs) for (const e of [keyOf(x1, z1), keyOf(x2, z2)]) ends.set(e, (ends.get(e) || 0) + 1);
  let i = 0;
  for (const [x1, z1, x2, z2] of segs) {
    const alongX = Math.abs(x2 - x1) >= Math.abs(z2 - z1), len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.round(len / STEP));
    for (let j = 0; j < n; j++) {
      const a = j / n, b = (j + 1) / n, mx = x1 + (x2 - x1) * (a + b) / 2, mz = z1 + (z2 - z1) * (a + b) / 2;
      st.rail(k, mx, mz, len / n - 0.2, alongX, i + j);
    }
    for (let j = 0; j <= n; j++) {
      const x = x1 + (x2 - x1) * j / n, z = z1 + (z2 - z1) * j / n, free = ends.get(keyOf(x, z)) === 1;
      if (j === n && !free) continue; // (a corner is drawn by the next segment)
      st.post(k, x, z, i++);
      if (free && (j === 0 || j === n)) k.lantern(x, LAMP_Y[form] || 1.1, z, P.LAMP, 0.9); // the gate's two posts carry a lantern each
    }
  }
  k.finish();
  root.traverse(o => { if (o.isMesh && o.parent !== root) o.castShadow = false; });
  return root;
}
export const disposeFence = root => { disposeDesign(root); root.removeFromParent(); };
