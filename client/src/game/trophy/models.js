/**
 * The yard's trophies and the fence slipper, drawn from boxes in the game's kit (shared toon materials, one merged mesh each:
 * a trophy is one draw call, its geometry shared by every copy). A trophy is built LAZILY (the first time it stands in a
 * home) and never rebuilt. `top` = its height (m). Sparkles are fxSparks from world.js, never meshes that animate every frame.
 *   buildTrophy(id) → { g, top, body }      id of game-data trophy.items
 *   buildSlipper() → Group                  one slipper hung by a nail (≈ 0.5 m)
 *   numberPlate(n) → Sprite                 the board with the slippers' real count (a canvas, redrawn only when the count changes)
 */
import * as THREE from 'three';
import { B, grp, add, mergeParts, kit } from '../../engine/kit.js';

const GOLD = 0xf2c84c, GOLD_D = 0xc9962a, GOLD_L = 0xfff0a8, WOOD = 0x8a5a2b, WOOD_D = 0x6b4423, CREAM = 0xf6efe0, INK = 0x33261a;

/**
 * A cup, one merged mesh: a three-step plinth with its name plaque, a stem with a collar, the bowl in three steps with a pale gleam
 * down its left side, two handles, then `top` (the little figure) and `extra` (what makes this cup its own). `s` = {
 * c, cd (bowl, shade), l1, l2 (plinth), plaque, h (total height), key }. Everything is in plain boxes of the shared colours.
 */
function cup(s, top, extra) {
  const { c, cd, l1, l2, plaque } = s, g = grp(0, 0, 0, 0, 1, null);
  B(0.8, 0.1, 0.8, l1, 0, 0.05, 0, g); B(0.62, 0.1, 0.62, l2, 0, 0.15, 0, g); B(0.5, 0.06, 0.5, l1, 0, 0.23, 0, g);   // the plinth
  B(0.34, 0.12, 0.04, plaque, 0, 0.12, 0.33, g); B(0.26, 0.03, 0.05, INK, 0, 0.14, 0.34, g); B(0.18, 0.03, 0.05, INK, 0, 0.09, 0.34, g); // the plaque and its two lines
  B(0.16, 0.3, 0.16, cd, 0, 0.41, 0, g); B(0.26, 0.05, 0.26, c, 0, 0.3, 0, g);                // the stem and its collar
  B(0.34, 0.1, 0.34, c, 0, 0.62, 0, g); B(0.5, 0.14, 0.5, c, 0, 0.74, 0, g); B(0.58, 0.18, 0.58, c, 0, 0.9, 0, g);
  B(0.58, 0.04, 0.58, cd, 0, 1.0, 0, g);                                                      // the rim
  B(0.12, 0.26, 0.08, cd, 0.37, 0.81, 0, g); B(0.12, 0.26, 0.08, cd, -0.37, 0.81, 0, g);      // handles
  B(0.05, 0.36, 0.03, GOLD_L, -0.2, 0.84, 0.3, g);                                            // the gleam
  top(g); if (extra) extra(g);
  mergeParts(g, 'trophy-' + s.key);
  return { g, top: s.h };
}
// the little figure on each cup (y from the rim up)
const boss = g => { B(0.3, 0.26, 0.26, 0xb32a2a, 0, 1.17, 0, g); B(0.07, 0.16, 0.07, CREAM, 0.14, 1.37, 0, g); B(0.07, 0.16, 0.07, CREAM, -0.14, 1.37, 0, g); B(0.06, 0.06, 0.03, 0xffffff, 0.07, 1.21, 0.14, g); B(0.06, 0.06, 0.03, 0xffffff, -0.07, 1.21, 0.14, g); };
const wild = g => { B(0.3, 0.24, 0.26, 0xd8832c, 0, 1.15, 0, g); B(0.1, 0.1, 0.06, 0xd8832c, 0.12, 1.33, 0, g); B(0.1, 0.1, 0.06, 0xd8832c, -0.12, 1.33, 0, g); B(0.32, 0.05, 0.27, INK, 0, 1.18, 0, g); };
const mask = g => { B(0.32, 0.22, 0.24, 0xf2c9a0, 0, 1.15, 0, g); B(0.34, 0.08, 0.26, INK, 0, 1.19, 0, g); B(0.06, 0.04, 0.03, 0xffffff, 0.07, 1.19, 0.13, g); B(0.06, 0.04, 0.03, 0xffffff, -0.07, 1.19, 0.13, g); B(0.12, 0.05, 0.03, 0xd8483c, 0, 1.08, 0.13, g); };
const paw = g => { B(0.3, 0.12, 0.26, 0x3fae7a, 0, 1.11, 0, g); for (const x of [-0.1, 0, 0.1]) B(0.07, 0.14, 0.07, CREAM, x, 1.25, 0, g); };
// what makes a cup its own
const stars = g => { for (const x of [-0.37, 0.37]) B(0.1, 0.1, 0.1, 0xd8483c, x, 1.02, 0, g); B(0.3, 0.05, 0.05, 0xd8483c, 0, 0.86, 0.3, g); };       // the boss: red studs and a red sash
const laurel = g => { for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) B(0.1, 0.06, 0.06, 0x5fa836, sx * (0.1 + i * 0.05), 0.32 + i * 0.09, 0.2, g); }; // the wild: a laurel up the stem
const bolts = g => { for (const sx of [-1, 1]) { B(0.07, 0.2, 0.05, 0xffd23f, sx * 0.46, 0.5, 0, g); B(0.12, 0.06, 0.05, 0xffd23f, sx * 0.43, 0.38, 0, g); } };   // the nemesis: two bolts
const band = g => { B(0.6, 0.05, 0.6, CREAM, 0, 0.82, 0, g); };                                                                                     // the thirty: a cream band
const crown = g => { B(0.36, 0.06, 0.3, GOLD, 0, 1.37, 0, g); for (const x of [-0.12, 0, 0.12]) B(0.08, 0.14, 0.08, GOLD, x, 1.5, 0, g); B(0.12, 0.12, 0.05, 0xd8483c, 0, 0.88, 0.3, g); }; // the sixty: a crown over the paw and a ruby

const SHAPES = {
  cup_boss: () => cup({ c: GOLD, cd: GOLD_D, l1: WOOD_D, l2: 0x8a2a2a, plaque: GOLD, h: 1.55, key: 'boss' }, boss, stars),
  cup_wild: () => cup({ c: 0xe8a23a, cd: 0xa86a1c, l1: WOOD, l2: WOOD_D, plaque: CREAM, h: 1.5, key: 'wild' }, wild, laurel),
  cup_nemesis: () => cup({ c: 0x9a6bd6, cd: 0x5e3f8f, l1: 0x3a2a55, l2: 0x5e3f8f, plaque: 0xd8c8f0, h: 1.45, key: 'nemesis' }, mask, bolts),
  cup_herd30: () => cup({ c: 0x3fae7a, cd: 0x23704c, l1: WOOD_D, l2: 0x23704c, plaque: CREAM, h: 1.5, key: 'herd30' }, paw, band),
  cup_herd60: () => cup({ c: GOLD, cd: GOLD_D, l1: 0x23704c, l2: GOLD_D, plaque: GOLD_L, h: 1.7, key: 'herd60' }, paw, crown),
};

export function buildTrophy(id) {
  const make = SHAPES[id];
  if (!make) return null;
  const { g, top } = make(), root = new THREE.Group();
  root.add(g);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { g: root, top, body: g };
}

/** One slipper on a nail: a sole, a toe, a red strap and a loop of string, hanging a little tilted. */
export function buildSlipper() {
  const g = grp(0, 0, 0, 0, 1, null);
  B(0.04, 0.06, 0.04, 0x6b4423, 0, 0.3, 0, g);                                                // the nail
  B(0.02, 0.2, 0.02, 0xd9c9a0, 0, 0.19, 0, g);                                                // the string
  B(0.16, 0.34, 0.06, 0xe8c070, 0, 0, 0, g);                                                  // the sole (hangs down)
  B(0.16, 0.1, 0.07, 0xc89346, 0, -0.14, 0, g);                                               // the toe
  B(0.18, 0.07, 0.08, 0xd8483c, 0, 0.04, 0.01, g);                                            // the strap
  mergeParts(g, 'trophy-slipper');
  g.rotation.z = 0.08;
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return g;
}

const plates = new Map();
/** The board with the real count: ×N. One texture per count (the count changes seldom). */
export function numberPlate(n) {
  const key = String(n);
  let tex = plates.get(key);
  if (!tex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#8a5a2b'; x.fillRect(0, 0, 128, 64);
    x.fillStyle = '#f6efe0'; x.fillRect(5, 5, 118, 54);
    x.fillStyle = '#d8483c'; x.fillRect(12, 20, 20, 24); x.fillRect(12, 16, 28, 8);          // a slipper, in boxes
    x.fillStyle = '#33261a'; x.font = '800 34px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('×' + (n > 9999 ? '9999+' : n), 82, 34);
    tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    plates.set(key, tex);
    if (plates.size > 6) { const [first] = plates.keys(); plates.get(first).dispose(); plates.delete(first); }
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(0.9, 0.45, 1);
  return sp;
}
