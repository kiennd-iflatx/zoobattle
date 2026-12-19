/**
 * Chuồng Linh Thú, the pen itself: ONE nest in the middle of the plot's fence (the fence: ./pen-fence.js; no shed, no deck, no curb,
 * no scattered planks), the Hũ Xèng at the gate and a small trough. One drawing for every level of game-data linhPen.upgrades: a level
 * has a family `form` (straw → bamboo → stone → jade → cloud → crystal) and a `step` 0..3 inside it, the nest drawn after the old Chuồng
 * Quý's Đền Linh Thú forms (raid/shrine-*.js, tag old-zoo-game) but only the nest plus a few accents at the back and sides, never a
 * building over the eggs: step 1 a pair of lamps, 2 a pair of figures, 3 a crown behind the nest. Drawn with the pen kit (game/raid/pen-kit.js
 * designKit: every still part folds into one mesh, lights into one), so a whole pen is a handful of draw calls. Local metres, front = +z.
 *   buildCozyPen(level) → { group, altar, jar, solids, hw, hd, form, step, tick(t, dt), dispose() }
 */
import * as THREE from 'three';
import { G } from '../../engine/kit.js';
import gameData from '@shared/game-data';
import { homestead } from '@shared/homestead';
import { designKit, disposeDesign, PAL as P } from '../raid/pen-kit.js';

/** Half the pen's tap area round the nest (m), the gate's gap (m: the plot's opening, 2.4 m in the world). */
export const HW = 2.5, HD = 2.2, GATE = 1.6;
const S = gameData.linhPen.shrine, ROT = (S.face || 0) * Math.PI / 180, SC = S.scale || 1;
/** A home point (metres from its origin) in pen-local metres. */
const local = (x, z) => { const dx = x - S.x, dz = z - S.z; return { x: (dx * Math.cos(ROT) - dz * Math.sin(ROT)) / SC, z: (dx * Math.sin(ROT) + dz * Math.cos(ROT)) / SC }; };
/** The gate, in pen metres: the plot's opening (game-data linhPen.shrine.gate) seen from the pen; its outward side is the pen's -x. */
export const GATE_AT = local(S.gate[0], S.gate[1]);
/** The plot inside the fence, in pen metres (x1, z1, x2, z2). */
const PLOT = (() => {
  const [a, b, c, d] = homestead().pieces.find(p => p.kind === 'plot').rect, p = local(a, b), q = local(c, d);
  return [Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z)];
})();
/** The nest: its middle (the middle of the fence), the height eggs sit at, its radius; where each egg lies (in nest metres) and how big the eggs are drawn. */
export const NEST = { x: (PLOT[0] + PLOT[2]) / 2, z: (PLOT[1] + PLOT[3]) / 2, y: 0.2, r: 0.7 };
export const NEST_SPOTS = [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * 0.46, Math.sin(i * Math.PI / 4) * 0.46])];
const EGG_SCALE = 0.55; // (the size the straw tufts were drawn for)
/** Where n eggs lie so none touches another and all stay inside the bowl: one egg in the middle; up to 6 on a ring (larger eggs); 7-8 on a
 *  tighter ring; 9 = one in the middle and 8 round it. `scale` = the size of every egg (all tiers alike, nest metres), `k` = scale / EGG_SCALE (the straw follows it). */
export function nestLayout(n) {
  n = Math.max(0, Math.min(NEST_SPOTS.length, n | 0));
  const scale = n <= 1 ? 0.6 : n <= 6 ? 0.52 : 0.46, gap = 0.72 * scale * 1.06;
  let spots;
  if (n <= 1) spots = Array.from({ length: n }, () => [0, 0]);
  else if (n === 9) spots = [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * 0.46, Math.sin(i * Math.PI / 4) * 0.46])];
  else { const r = gap / (2 * Math.sin(Math.PI / n)); spots = Array.from({ length: n }, (_, i) => [Math.cos(i * Math.PI * 2 / n + 0.4) * r, Math.sin(i * Math.PI * 2 / n + 0.4) * r]); }
  return { spots, scale, k: scale / EGG_SCALE };
}
/** Where the loose Linh Thú first stand in the pen (pen-local metres): the open floor round the nest, inside the fence. */
export const LOOSE_SPOTS = [[-1.6, 1.4], [1.7, 1.5], [-1.9, -0.6], [1.9, -1.2], [-0.6, 1.75], [0.9, -1.9]];
/** What the player cannot cross (pen-local rects [x1, z1, x2, z2]): the nest. */
export const SOLIDS = [[NEST.x - 0.85, NEST.z - 0.85, NEST.x + 0.85, NEST.z + 0.85]];

const FORMS = ['straw', 'bamboo', 'stone', 'jade', 'cloud', 'crystal'];
/** A level's family and step: the upgrade's own `form` / `step` when game-data names them, else by order (3 straw steps after the plain one, then four a family; level 20 = crystal). */
export function lookOf(level) {
  const lv = Math.max(0, level | 0), up = gameData.linhPen.upgrades[lv - 1];
  if (up && FORMS.includes(up.form)) return { form: up.form, step: Math.max(0, Math.min(3, up.step | 0)) };
  if (lv <= 3) return { form: 'straw', step: lv };
  return { form: FORMS[Math.min(FORMS.length - 1, 1 + Math.floor((lv - 4) / 4))], step: Math.min(3, (lv - 4) % 4) };
}

const TAU = Math.PI * 2;
/** n blocks round (x, z) at radius r, each turned to the ring: draw(i, px, pz, angle). */
const ring = (n, r, x, z, draw, from = 0) => { for (let i = 0; i < n; i++) { const a = from + i / n * TAU; draw(i, x + Math.cos(a) * r, z + Math.sin(a) * r, a); } };
const BED = 0xb8864a;

/** Each family: trough colour, `nest` (the bowl and its rim), `lamp` (step 1, left and right), `pair` (step 2), `crown` (step 3, behind the nest). */
const FAMILY = {
  straw: {
    trough: P.WOOD_D,
    nest(k, x, z, step) {
      k.A(G.cyl(NEST.r + 0.2, NEST.r + 0.24, 0.07, 16), P.WOOD_D, x, 0.04, z);
      k.A(G.cyl(NEST.r, NEST.r + 0.04, 0.14, 16), P.STRAW_D, x, 0.1, z);
      k.A(G.cyl(NEST.r - 0.16, NEST.r - 0.14, 0.08, 16), BED, x, 0.19, z);
      ring(16, NEST.r - 0.02, x, z, (i, px, pz, a) => { const m = k.B(0.34, 0.2 + (i % 3) * 0.05, 0.22, i % 2 ? 0xf0c25c : P.STRAW, px, 0.1, pz); m.rotation.y = -a + Math.PI / 2; m.rotation.z = (i % 3 - 1) * 0.1; });
      if (step >= 2) ring(6, NEST.r + 0.2, x, z, (i, px, pz) => { k.B(0.07, 0.1, 0.07, P.LEAF, px, 0.04, pz); k.B(0.1, 0.07, 0.1, [P.RED, P.GOLD, P.PINK, P.WHITE][i % 4], px, 0.14, pz); }, 0.3);
    },
    lamp(k, x, z) { k.B(0.07, 0.95, 0.07, P.BAMBOO_D, x, 0, z); k.lantern(x, 0.98, z, 0xffb070, 1.1); },
    pair(k, x, z) { for (let j = 0; j < 3; j++) { k.A(G.cyl(0.1, 0.1, 0.1, 6), P.LEAF_D, x + (j - 1) * 0.16, 0.05, z); k.B(0.13, 0.1, 0.13, [P.PINK, P.GOLD, P.RED][j], x + (j - 1) * 0.16, 0.1, z); } k.B(0.5, 0.18, 0.28, P.WOOD, x, 0, z + 0.2); },
    crown(k, x, z) { // a wind-chime on a little frame
      for (const s of [-1, 1]) k.B(0.1, 1.25, 0.1, P.WOOD_D, x + s * 0.8, 0, z);
      k.B(1.8, 0.1, 0.12, P.WOOD, x, 1.25, z);
      const ch = k.live(x, 1.25, z);
      for (let j = -2; j <= 2; j++) { k.B(0.03, 0.2 + (j + 2) % 3 * 0.05, 0.03, P.GOLD_D, j * 0.28, -0.36, 0, ch); k.B(0.12, 0.4 - Math.abs(j) * 0.04, 0.12, j % 2 ? P.BAMBOO : P.BAMBOO_D, j * 0.28, -0.62, 0, ch); }
      k.tick(t => { ch.rotation.z = Math.sin(t * 1.7) * 0.05; });
    },
  },
  bamboo: {
    trough: P.BAMBOO_D,
    nest(k, x, z) {
      k.A(G.cyl(NEST.r + 0.1, NEST.r + 0.14, 0.18, 10), P.BAMBOO_D, x, 0.09, z);
      for (const y of [0.05, 0.13]) k.A(G.cyl(NEST.r + 0.14, NEST.r + 0.14, 0.03, 10), P.BAMBOO, x, y, z);
      k.A(G.cyl(NEST.r - 0.16, NEST.r - 0.14, 0.08, 10), P.BED, x, 0.17, z);
      ring(10, NEST.r + 0.04, x, z, (i, px, pz, a) => { const m = k.B(0.36, 0.12, 0.12, i % 2 ? P.BAMBOO : 0xb8d46e, px, 0.15, pz); m.rotation.y = -a + Math.PI / 2; });
      ring(7, NEST.r + 0.35, x, z - 0.1, (i, px, pz) => { if (pz < z - 0.2) k.A(G.cyl(0.05, 0.06, 0.55 + (i % 3) * 0.15, 6), i % 2 ? P.BAMBOO : P.BAMBOO_D, px, 0.3 + (i % 3) * 0.07, pz); }, Math.PI);
    },
    lamp(k, x, z) { k.A(G.cyl(0.045, 0.05, 1.1, 6), P.BAMBOO, x, 0.55, z); k.lantern(x, 1.0, z, 0xff8a5a, 1.15); },
    pair(k, x, z, s) { k.B(0.4, 0.14, 0.4, P.BAMBOO_D, x, 0, z); k.flag(x, 0.14, z, s > 0 ? P.RED : P.BLUE, 0.8, 0.9); },
    crown(k, x, z) { // a gallows of bamboo with hanging tubes (they sway)
      for (const s of [-1, 1]) k.A(G.cyl(0.06, 0.07, 1.4, 6), P.BAMBOO, x + s * 0.8, 0.7, z);
      k.B(1.8, 0.09, 0.09, P.BAMBOO_D, x, 1.38, z);
      const ch = k.live(x, 1.38, z);
      for (let j = -3; j <= 3; j++) { k.B(0.02, 0.3, 0.02, P.DARK, j * 0.22, -0.3, 0, ch); k.A(G.cyl(0.04, 0.04, 0.3 + (j + 3) % 3 * 0.1, 6), P.BAMBOO, j * 0.22, -0.55, 0, ch); }
      k.tick(t => { ch.rotation.z = Math.sin(t * 1.9) * 0.06; });
    },
  },
  stone: {
    trough: P.STONE_D,
    nest(k, x, z) { // a carved stone bowl on two round steps, four gold inlays in its rim, a flagstone apron round it
      k.A(G.cyl(1.55, 1.6, 0.04, 12), 0xc4baa0, x, 0.02, z);
      k.A(G.cyl(NEST.r + 0.35, NEST.r + 0.42, 0.1, 12), P.STONE_D, x, 0.07, z);
      k.A(G.cyl(NEST.r + 0.2, NEST.r + 0.26, 0.1, 12), P.STONE_L, x, 0.12, z);
      k.A(G.cyl(NEST.r - 0.14, NEST.r - 0.12, 0.06, 12), BED, x, 0.19, z);
      ring(12, NEST.r + 0.04, x, z, (i, px, pz, a) => { const m = k.B(0.3, 0.2 + (i % 2) * 0.04, 0.22, i % 2 ? P.STONE : P.STONE_L, px, 0.12, pz); m.rotation.y = -a + Math.PI / 2; if (i % 3 === 0) { const g = k.glow(0.12, 0.03, 0.05, P.GOLD_D, px, 0.35 + (i % 2) * 0.04, pz); g.rotation.y = m.rotation.y; } });
    },
    lamp(k, x, z) { k.B(0.3, 0.12, 0.3, P.STONE_D, x, 0, z); k.B(0.14, 0.5, 0.14, P.STONE, x, 0.12, z); k.glow(0.28, 0.26, 0.28, P.LAMP, x, 0.62, z); k.A(G.cone(0.32, 0.2, 4), P.STONE_D, x, 0.98, z).rotation.y = Math.PI / 4; },
    pair(k, x, z) { // a small stone lion on a plinth, facing the front
      k.B(0.5, 0.14, 0.5, P.STONE_D, x, 0, z); k.B(0.34, 0.3, 0.42, P.STONE_L, x, 0.14, z); k.B(0.38, 0.28, 0.26, P.STONE_L, x, 0.42, z + 0.1);
      k.B(0.42, 0.12, 0.16, P.STONE, x, 0.66, z + 0.05); for (const e of [-1, 1]) k.B(0.06, 0.06, 0.02, P.DARK, x + e * 0.09, 0.56, z + 0.24);
    },
    crown(k, x, z) { k.B(0.5, 0.2, 0.5, P.STONE_D, x, 0, z); k.B(0.3, 0.9, 0.3, P.STONE, x, 0.2, z); k.B(0.42, 0.1, 0.42, P.STONE_L, x, 1.1, z); k.gem(x, 1.45, z, P.EMERALD, 0.22); },
  },
  jade: {
    trough: P.JADE_D,
    nest(k, x, z) { // a lotus: two rings of leaning jade petals round the bed, on a pale tile disc with one thin gold ring
      k.glowA(G.cyl(1.6, 1.62, 0.03, 8), P.GOLD_D, x, 0.015, z); // (the gold edge: a slightly wider disc under the pale one)
      k.A(G.cyl(1.5, 1.5, 0.045, 8), P.JADE_P, x, 0.022, z);
      k.A(G.cyl(NEST.r + 0.2, NEST.r + 0.26, 0.1, 8), P.JADE_D, x, 0.09, z);
      k.A(G.cyl(NEST.r - 0.14, NEST.r - 0.12, 0.06, 8), P.BED, x, 0.18, z);
      const petal = (px, pz, a, w, h, c, lean) => { const m = k.B(w, h, 0.07, c, px, 0.12, pz); m.rotation.order = 'YXZ'; m.rotation.y = -a + Math.PI / 2; m.rotation.x = lean; };
      ring(8, NEST.r + 0.1, x, z, (i, px, pz, a) => petal(px, pz, a, 0.5, 0.3, i % 2 ? P.JADE : P.JADE_L, 0.55));
      ring(8, NEST.r - 0.04, x, z, (i, px, pz, a) => petal(px, pz, a, 0.34, 0.34, P.JADE_P, 0.25), Math.PI / 8);
    },
    lamp(k, x, z) { k.B(0.3, 0.1, 0.3, P.JADE_D, x, 0, z); k.B(0.16, 0.8, 0.16, P.JADE_P, x, 0.1, z); k.glow(0.26, 0.28, 0.26, P.JADE_L, x, 0.9, z); k.B(0.34, 0.07, 0.34, P.GOLD, x, 1.18, z); },
    pair(k, x, z) { k.B(0.36, 0.12, 0.36, P.JADE_D, x, 0, z); k.flag(x, 0.12, z, P.GOLD, 0.85, 0.9); },
    crown(k, x, z) { // a jade arch with a golden bell and a gem
      for (const s of [-1, 1]) { k.B(0.2, 1.4, 0.2, P.JADE_P, x + s * 0.8, 0, z); k.B(0.3, 0.1, 0.3, P.GOLD, x + s * 0.8, 1.4, z); }
      k.B(1.9, 0.14, 0.2, P.JADE, x, 1.44, z); k.B(2.0, 0.06, 0.26, P.GOLD, x, 1.58, z);
      const bell = k.live(x, 1.44, z); k.A(G.cone(0.2, 0.3, 8), P.GOLD, 0, -0.2, 0, bell); k.B(0.04, 0.12, 0.04, P.GOLD_DD, 0, -0.06, 0, bell);
      k.tick(t => { bell.rotation.z = Math.sin(t * 2.1) * 0.12; });
      k.gem(x, 1.82, z, P.EMERALD, 0.15);
    },
  },
  cloud: {
    trough: P.WATER_L,
    nest(k, x, z) { // a nest of soft puffs: a low skirt of flat mist, one ring of round puffs, a few lit ones on top
      ring(7, 1.25, x, z, (i, px, pz) => { const m = k.glowA(G.ico(0.34 + (i % 3) * 0.05), 0xdcecfb, px, 0.04, pz); m.scale.y = 0.4; }, 0.2);
      k.glowA(G.cyl(NEST.r + 0.1, NEST.r + 0.14, 0.12, 12), 0xe4f0fc, x, 0.08, z);
      ring(9, NEST.r + 0.3, x, z, (i, px, pz) => { k.glowA(G.ico(0.32 + (i % 3) * 0.05), i % 2 ? 0xe4f0fc : 0xf2f8ff, px, 0.2 + (i % 2) * 0.06, pz); }); // (lit a little by day too: a white puff in toon shade reads grey)
      ring(5, NEST.r + 0.24, x, z, (i, px, pz) => { k.glowA(G.ico(0.15), 0xd6eaff, px, 0.42, pz); }, 0.3);
      k.A(G.cyl(NEST.r - 0.14, NEST.r - 0.12, 0.08, 12), 0xfdf0c8, x, 0.17, z);
    },
    lamp(k, x, z) { k.A(G.ico(0.28), P.CLOUD, x, 0.3, z); k.A(G.ico(0.2), 0xeaf4ff, x + 0.18, 0.2, z); k.gem(x, 0.78, z, P.SKY, 0.14); },
    pair(k, x, z) { for (let j = 0; j < 3; j++) k.A(G.ico(0.14 + j % 2 * 0.04), P.CLOUD, x + (j - 1) * 0.2, 0.14 + j % 2 * 0.1, z + (j % 2) * 0.12); k.gem(x, 0.58, z, P.SAPPHIRE, 0.1); },
    crown(k, x, z) { // a rainbow arch behind the nest
      const cols = [P.RED, P.ORANGE, P.GOLD, P.EMERALD, P.BLUE, P.VIOLET];
      for (let b = 0; b < cols.length; b++) for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI, r = 1.25 - b * 0.07; const m = k.B(0.16, 0.12, 0.07, cols[b], x + Math.cos(a) * r, 0.1 + Math.sin(a) * r, z); m.rotation.z = a + Math.PI / 2; }
      for (const s of [-1, 1]) k.A(G.ico(0.34), P.CLOUD, x + s * 1.2, 0.2, z);
    },
  },
  crystal: {
    trough: P.ICE_D,
    nest(k, x, z) { // a geode: a rim of rough violet rock round a pale amethyst bed, one ring of lit crystals leaning out, three tall ones at the back
      ring(9, NEST.r + 0.14, x, z, (i, px, pz) => { const m = k.A(G.dodeca(0.3 + (i % 3) * 0.04), i % 2 ? 0x8b7fb8 : 0x6f6599, px, 0.14 + (i % 2) * 0.03, pz); m.scale.y = 0.75; m.rotation.y = i; });
      k.A(G.cyl(NEST.r + 0.02, NEST.r + 0.06, 0.1, 9), 0x6f6599, x, 0.05, z);
      k.A(G.cyl(NEST.r - 0.14, NEST.r - 0.12, 0.08, 9), 0xd9c4f5, x, 0.17, z);
      ring(8, NEST.r + 0.02, x, z, (i, px, pz, a) => { const m = k.glowA(G.cone(0.1, 0.5 + (i % 3) * 0.1, 5), i % 3 ? P.ICE : P.AMETHYST, px, 0.42 + (i % 3) * 0.05, pz); m.rotation.z = Math.cos(a) * 0.35; m.rotation.x = -Math.sin(a) * 0.35; }, 0.2);
      for (const [dx, dz, h] of [[-0.55, -0.82, 0.95], [0.05, -0.95, 1.2], [0.6, -0.78, 0.85]]) k.glowA(G.cone(0.17, h, 5), dx > 0.3 ? P.AMETHYST : P.ICE, x + dx, 0.15 + h / 2, z + dz);
    },
    lamp(k, x, z) { k.B(0.26, 0.1, 0.26, P.ICE_D, x, 0, z); k.glowA(G.cone(0.14, 0.9, 5), P.ICE, x, 0.55, z); },
    pair(k, x, z) { k.B(0.36, 0.1, 0.36, P.ICE_D, x, 0, z); k.glowA(G.cone(0.12, 0.5, 5), P.AMETHYST, x, 0.35, z); k.glowA(G.cone(0.08, 0.3, 5), P.ICE, x + 0.15, 0.25, z + 0.05); },
    crown(k, x, z) { k.B(0.6, 0.12, 0.6, P.ICE_D, x, 0, z); k.glowA(G.cone(0.26, 1.7, 5), P.ICE, x, 0.97, z); k.glowA(G.cone(0.16, 1.0, 5), P.AMETHYST, x + 0.34, 0.6, z + 0.06); k.glowA(G.cone(0.14, 0.8, 5), P.ICE, x - 0.32, 0.5, z - 0.05); },
  },
};

export function buildCozyPen(level = 0) {
  const { form, step } = lookOf(level), fam = FAMILY[form];
  const group = new THREE.Group();
  const k = designKit(group, `cozyPen|${form}|${step}`);
  const { x: nx, z: nz } = NEST;
  fam.nest(k, nx, nz, step);
  // accents: only at the back and the sides, never over the eggs, never in the gate's lane
  if (step >= 1) for (const s of [-1, 1]) fam.lamp(k, nx + s * 1.1, nz - 1.05, s);
  if (step >= 2) for (const s of [-1, 1]) fam.pair(k, nx + s * 1.5, nz + 0.35, s);
  if (step >= 3) fam.crown(k, nx, nz - 1.65);
  k.B(0.95, 0.24, 0.34, fam.trough, nx + 2.35, 0, nz - 1.8); k.B(0.8, 0.04, 0.22, P.WATER, nx + 2.35, 0.24, nz - 1.8); // (a small trough, back right)
  // the Hũ Xèng's carrier: a live group at the gate (pen-extras draws the pot and its rising gold in it and hides this body)
  const jar = k.live(GATE_AT.x + 0.5, 0.05, GATE_AT.z + GATE / 2 + 0.75);
  k.B(0.3, 0.3, 0.3, 0xb5583a, 0, 0, 0, jar);
  k.finish();
  group.traverse(o => { if (o.isMesh && o.parent !== group) o.castShadow = false; });
  return {
    group, jar, altar: { x: NEST.x, y: NEST.y, z: NEST.z, r: NEST.r }, solids: SOLIDS, hw: HW, hd: HD, form, step, tick: (t, dt) => { for (const f of k.ticks) f(t, dt); },
    dispose() { disposeDesign(group); if (group.parent) group.parent.remove(group); },
  };
}
