/**
 * Outfits & companions — What a player wears and who follows them. Works on any person
 * model, so remote players show the same as the local one.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { B, grp, kit, mergeParts, add, G } from '../engine/kit.js';
import { PALETTE as LP, metalPart, luxeHooks } from './flair/luxe-metal.js';
import { getWorld } from './state.js';
import { Registry } from '../engine/registry.js';
import { reskinPerson, rigidPerson, lookKey } from './world.js';
import { dressLook } from './wear.js';

export const PIECES = {
  hat_safari(g) {
    B(0.78, 0.05, 0.78, 0xc9a86a, -0.02, 1.76, 0, g);
    B(0.52, 0.2, 0.52, 0xc9a86a, -0.02, 1.8, 0, g);
    B(0.54, 0.05, 0.54, 0x6b4a2f, -0.02, 1.83, 0, g);
  },
  hat_golden(g) {
    B(0.56, 0.12, 0.56, 0xf2c335, -0.02, 1.76, 0, g);
    [[-0.22, -0.22], [0.18, -0.22], [-0.22, 0.22], [0.18, 0.22]].forEach(([x, z]) => B(0.1, 0.14, 0.1, 0xf2c335, x, 1.88, z, g));
  },
  shirt_ranger(g) {
    B(0.4, 0.46, 0.66, 0x5f6e3a, 0, 0.78, 0, g);
    B(0.42, 0.05, 0.68, 0x3f4a26, 0, 0.72, 0, g);
    B(0.03, 0.12, 0.12, 0xf2c335, 0.2, 1.02, 0.18, g);
  },
  diving_mask(g) {
    B(0.08, 0.2, 0.42, 0x4fb0e6, 0.28, 1.4, 0, g);
    B(0.05, 0.3, 0.04, 0xf2c335, 0.05, 1.5, 0.3, g);
  },
  // Long-term shop goals (1500-3500 coins)
  glasses_star(g) {
    B(0.05, 0.14, 0.14, 0xffd23f, 0.28, 1.4, -0.12, g);
    B(0.05, 0.14, 0.14, 0xffd23f, 0.28, 1.4, 0.12, g);
    B(0.06, 0.08, 0.08, 0xe86e8f, 0.29, 1.43, -0.12, g);
    B(0.06, 0.08, 0.08, 0xe86e8f, 0.29, 1.43, 0.12, g);
    B(0.04, 0.04, 0.12, 0xffd23f, 0.28, 1.47, 0, g);
  },
  hat_panda(g) {
    B(0.58, 0.16, 0.58, 0xf4f1ea, -0.02, 1.76, 0, g);
    B(0.16, 0.16, 0.16, 0x24262b, -0.06, 1.88, -0.2, g);
    B(0.16, 0.16, 0.16, 0x24262b, -0.06, 1.88, 0.2, g);
    B(0.05, 0.06, 0.12, 0x24262b, 0.27, 1.8, -0.12, g);
    B(0.05, 0.06, 0.12, 0x24262b, 0.27, 1.8, 0.12, g);
  },
  cape_royal(g) {
    B(0.4, 0.46, 0.66, 0xc8322f, 0, 0.78, 0, g);
    B(0.06, 0.62, 0.72, 0x9c2a24, -0.23, 0.62, 0, g);
    B(0.44, 0.06, 0.7, 0xf2c335, 0, 1.18, 0, g);
    B(0.03, 0.1, 0.1, 0xf2c335, 0.2, 0.98, 0, g);
  },
  // Xa Xỉ (game-data items with `gate`: bought from a Chuồng Quý level up). Metal and gems go in the piece's `lux`
  // group, drawn in the luxe metal (flair/luxe-metal.js: reflection, dark edges, a shine sweep); cloth stays plain
  hat_gold_top(g) { // a tall gold top hat: curled brim, a velvet band with a diamond buckle, rubies, a bright crown rim
    const L = lux(g), x = -0.02, o = m => { m.rotation.y = Math.PI / 8; return m; };
    o(add(G.cyl(0.4, 0.38, 0.04, 8), LP.gold.lo, x, 1.78, 0, L));
    o(add(G.cyl(0.36, 0.36, 0.03, 8), LP.gold.mid, x, 1.805, 0, L));
    for (const z of [-0.36, 0.36]) { const m = B(0.46, 0.05, 0.07, LP.gold.mid, x, 1.79, z, L); m.rotation.x = z > 0 ? -0.35 : 0.35; }
    o(add(G.cyl(0.25, 0.225, 0.44, 8), LP.gold.mid, x, 2.02, 0, L));
    o(add(G.cyl(0.26, 0.26, 0.03, 8), LP.gold.deep, x, 2.225, 0, L));
    o(add(G.cyl(0.25, 0.25, 0.035, 8), LP.gold.hi, x, 2.255, 0, L));
    o(add(G.cyl(0.235, 0.235, 0.07, 8), 0x6a0e1e, x, 1.86, 0, g)); // the velvet band (cloth)
    B(0.03, 0.12, 0.12, LP.gold.hi, x + 0.235, 1.805, 0, L); // the buckle
    gemBox(L, 0.055, LP.diamond.mid, x + 0.265, 1.865, 0);
    for (const z of [-0.16, 0.16]) gemBox(L, 0.03, LP.ruby.mid, x + 0.2, 1.865, z);
  },
  glasses_diamond(g) { // two big cut diamonds in square gold frames wider than the eyes, a gold bridge with a ruby, gold arms and a gold chain to the ears
    const L = lux(g);
    for (const z of [-0.15, 0.15]) {
      B(0.05, 0.035, 0.25, LP.gold.mid, 0.28, 1.63, z, L); B(0.05, 0.035, 0.25, LP.gold.lo, 0.28, 1.37, z, L);
      B(0.05, 0.26, 0.035, LP.gold.mid, 0.28, 1.37, z - 0.108, L); B(0.05, 0.26, 0.035, LP.gold.mid, 0.28, 1.37, z + 0.108, L);
      gemBox(L, 0.125, LP.diamond.mid, 0.3, 1.5, z, 0.42, 1.0, 0.92).rotation.x = Math.PI / 4;
      gemBox(L, 0.026, LP.diamond.hi, 0.31, 1.66, z + (z > 0 ? 0.12 : -0.12));
    }
    B(0.05, 0.04, 0.08, LP.gold.hi, 0.28, 1.53, 0, L);
    gemBox(L, 0.028, LP.ruby.mid, 0.31, 1.55, 0);
    for (const z of [-0.3, 0.3]) {
      B(0.3, 0.035, 0.035, LP.gold.mid, 0.13, 1.58, z, L);
      for (let i = 0; i < 5; i++) B(0.03, 0.03, 0.03, LP.gold.hi, 0.2 - i * 0.07, 1.5 - Math.sin(i / 4 * Math.PI) * 0.08, z * 1.02, L); // the chain
    }
  },
  suit_platinum(g) { // a platinum waistcoat: a deep hem, lapels round a white shirt front, gold buttons and chain, a ruby bow tie and pocket square
    const L = lux(g);
    B(0.42, 0.43, 0.68, LP.plat.mid, 0, 0.8, 0, L);
    B(0.43, 0.05, 0.69, LP.plat.deep, 0, 0.77, 0, L);
    B(0.43, 0.04, 0.69, LP.plat.hi, 0, 1.2, 0, L);
    for (const z of [-0.345, 0.345]) B(0.36, 0.36, 0.012, LP.plat.lo, -0.02, 0.83, z, L); // darker side panels
    for (const z of [-0.2, 0.2]) B(0.012, 0.34, 0.03, LP.plat.lo, 0.212, 0.82, z, L); // seams
    for (const z of [-0.1, 0.1]) { const m = B(0.03, 0.28, 0.07, LP.plat.hi, 0.215, 0.96, z, L); m.rotation.x = z > 0 ? -0.32 : 0.32; }
    B(0.02, 0.2, 0.12, 0xf4f1ea, 0.212, 1.02, 0, g); // the shirt front (cloth)
    B(0.035, 0.08, 0.1, 0xb01e32, 0.22, 1.14, -0.07, g); B(0.035, 0.08, 0.1, 0xb01e32, 0.22, 1.14, 0.07, g); B(0.04, 0.05, 0.05, 0x7a0e1e, 0.225, 1.155, 0, g);
    B(0.025, 0.07, 0.1, 0xb01e32, 0.214, 1.04, -0.22, g); // pocket square
    [0.98, 0.9, 0.82].forEach(y => gemBox(L, 0.026, LP.gold.hi, 0.225, y, 0.0, 1, 1, 1, 'ico'));
    for (let i = 0; i < 6; i++) { const u = i / 5; B(0.025, 0.025, 0.035, LP.gold.mid, 0.222, 0.9 - Math.sin(u * Math.PI) * 0.06, -u * 0.2, L); }
  },
  // Wardrobe pieces: the base colour comes from the item's `wear` (wear.js), these add details
  beanie(g) { // knitted hat with a pompom, sits on the hair so long hair still shows
    B(0.58, 0.16, 0.58, 0xc8322f, -0.02, 1.76, 0, g);
    B(0.6, 0.06, 0.6, 0x9c2a24, -0.02, 1.74, 0, g);
    B(0.14, 0.14, 0.14, 0xf4f1ea, -0.02, 1.92, 0, g);
  },
  shirt_sailor(g) { // navy stripes and a red tie on a white shirt
    [0.7, 0.86, 1.02].forEach(y => B(0.38, 0.05, 0.64, 0x2f5ea8, 0, y, 0, g));
    B(0.38, 0.07, 0.64, 0x2f5ea8, 0, 1.19, 0, g);
    B(0.03, 0.14, 0.08, 0xd8483c, 0.19, 1.02, 0, g);
  },
  hoodie_bear(g) { // brown hoodie: belly pocket, hood with round ears hanging on the back
    B(0.03, 0.16, 0.36, 0x6b4423, 0.18, 0.66, 0, g);
    B(0.12, 0.26, 0.46, 0x8a5530, -0.22, 0.98, 0, g);
    B(0.08, 0.08, 0.08, 0x6b4423, -0.24, 1.24, -0.15, g);
    B(0.08, 0.08, 0.08, 0x6b4423, -0.24, 1.24, 0.15, g);
  },
  overalls(g) { // denim bib with two straps and yellow buttons over the shirt
    B(0.04, 0.34, 0.36, 0x4a74b5, 0.18, 0.58, 0, g);
    [-0.12, 0.12].forEach(z => {
      B(0.03, 0.34, 0.06, 0x4a74b5, 0.19, 0.92, z, g);
      B(0.03, 0.68, 0.06, 0x4a74b5, -0.19, 0.58, z, g);
      B(0.03, 0.05, 0.05, 0xffd23f, 0.2, 0.86, z, g);
    });
  },
  sunglasses(g) {
    B(0.05, 0.12, 0.16, 0x24262b, 0.28, 1.42, -0.12, g);
    B(0.05, 0.12, 0.16, 0x24262b, 0.28, 1.42, 0.12, g);
    B(0.04, 0.03, 0.1, 0x24262b, 0.28, 1.49, 0, g);
    B(0.3, 0.03, 0.03, 0x24262b, 0.13, 1.5, -0.27, g);
    B(0.3, 0.03, 0.03, 0x24262b, 0.13, 1.5, 0.27, g);
  },
  bag_bear(g) { // the brown backpack (wear) gets bear ears and a face
    B(0.1, 0.1, 0.1, 0x6b4423, -0.3, 1.16, -0.16, g);
    B(0.1, 0.1, 0.1, 0x6b4423, -0.3, 1.16, 0.16, g);
    B(0.03, 0.14, 0.2, 0xf3e2c4, -0.41, 0.8, 0, g);
    B(0.03, 0.05, 0.07, 0x24262b, -0.42, 0.88, 0, g);
    B(0.03, 0.05, 0.05, 0x24262b, -0.41, 1.0, -0.1, g);
    B(0.03, 0.05, 0.05, 0x24262b, -0.41, 1.0, 0.1, g);
  },
  wings_butterfly(g) {
    [-1, 1].forEach(side => {
      B(0.04, 0.42, 0.4, 0xf28a2e, -0.24, 0.84, side * 0.34, g).rotation.x = side * 0.35;
      B(0.04, 0.26, 0.28, 0xffd23f, -0.24, 0.58, side * 0.26, g).rotation.x = -side * 0.3;
      B(0.05, 0.1, 0.1, 0x33261a, -0.25, 1.02, side * 0.42, g);
    });
  },
  // Wardrobe, second wave (cheap to mid): costumes, funny faces, hats with a story
  hat_papercrown(g) { // a folded paper crown with a wonky zig-zag edge and a sticker gem
    B(0.58, 0.1, 0.58, 0xf4d86a, -0.02, 1.78, 0, g);
    [-0.2, 0, 0.2].forEach((z, i) => B(0.12, 0.14 + (i === 1 ? 0.06 : 0), 0.12, 0xf4d86a, -0.02, 1.9, z, g));
    B(0.04, 0.06, 0.06, 0xd8483c, 0.27, 1.79, 0, g);
  },
  hat_chef(g) { // a tall white toque that puffs out at the top
    B(0.58, 0.1, 0.58, 0xf4f1ea, -0.02, 1.78, 0, g);
    B(0.5, 0.24, 0.5, 0xffffff, -0.02, 1.95, 0, g);
    B(0.62, 0.18, 0.62, 0xffffff, -0.02, 2.14, 0, g);
  },
  hat_cowboy(g) { // a wide brim with turned-up sides, a dark band
    B(0.86, 0.04, 0.86, 0xa9703f, -0.02, 1.76, 0, g);
    B(0.9, 0.08, 0.2, 0xa9703f, -0.02, 1.8, 0.44, g);
    B(0.9, 0.08, 0.2, 0xa9703f, -0.02, 1.8, -0.44, g);
    B(0.5, 0.22, 0.5, 0x8a5a30, -0.02, 1.88, 0, g);
    B(0.52, 0.05, 0.52, 0x33261a, -0.02, 1.81, 0, g);
  },
  hat_witch(g) { // a crooked pointy hat with a buckle and a star
    B(0.82, 0.04, 0.82, 0x3a2a52, -0.02, 1.76, 0, g);
    B(0.5, 0.2, 0.5, 0x3a2a52, -0.02, 1.88, 0, g);
    B(0.34, 0.22, 0.34, 0x3a2a52, -0.04, 2.08, 0.02, g);
    B(0.18, 0.2, 0.18, 0x3a2a52, -0.08, 2.26, 0.06, g);
    B(0.52, 0.05, 0.52, 0xf2c335, -0.02, 1.82, 0, g);
    B(0.04, 0.12, 0.12, 0xffd23f, 0.24, 1.88, 0.1, g);
  },
  hat_pirate(g) { // a black tricorn with a skull badge
    B(0.62, 0.1, 0.62, 0x26262e, -0.02, 1.78, 0, g);
    B(0.5, 0.14, 0.9, 0x26262e, -0.02, 1.88, 0, g);
    B(0.58, 0.05, 0.94, 0xe8b422, -0.02, 1.8, 0, g);
    B(0.04, 0.1, 0.1, 0xf4f1ea, 0.24, 1.9, 0, g);
    B(0.04, 0.04, 0.2, 0xf4f1ea, 0.24, 1.84, 0, g);
  },
  hat_laurel(g) { // a golden leaf wreath on the hair
    B(0.6, 0.05, 0.6, 0x3f8f3a, -0.02, 1.78, 0, g);
    [-0.26, -0.13, 0.13, 0.26].forEach(z => { B(0.08, 0.1, 0.1, 0x6cb33a, 0.2 - Math.abs(z) * 0.2, 1.82, z, g); B(0.08, 0.1, 0.1, 0xe8b422, -0.26, 1.82, z * 0.9, g); });
    B(0.06, 0.1, 0.1, 0xe8b422, 0.26, 1.82, 0, g);
  },
  face_mustache(g) { // a big curly moustache
    B(0.05, 0.05, 0.26, 0x33261a, 0.29, 1.3, 0, g);
    B(0.05, 0.08, 0.06, 0x33261a, 0.29, 1.34, -0.15, g);
    B(0.05, 0.08, 0.06, 0x33261a, 0.29, 1.34, 0.15, g);
    B(0.04, 0.04, 0.06, 0x33261a, 0.29, 1.38, -0.19, g);
    B(0.04, 0.04, 0.06, 0x33261a, 0.29, 1.38, 0.19, g);
  },
  face_clownnose(g) {
    B(0.1, 0.1, 0.1, 0xe8302f, 0.3, 1.36, 0, g);
    B(0.04, 0.04, 0.04, 0xffb0a8, 0.355, 1.39, -0.02, g);
  },
  eyepatch(g) {
    B(0.05, 0.15, 0.15, 0x26262e, 0.28, 1.45, 0.12, g);
    B(0.03, 0.04, 0.6, 0x26262e, 0.275, 1.56, 0, g).rotation.x = 0.12;
  },
  monocle(g) { // a gold ring over one eye, a chain hanging down
    B(0.05, 0.03, 0.17, 0xe8b422, 0.29, 1.53, -0.12, g);
    B(0.05, 0.03, 0.17, 0xe8b422, 0.29, 1.37, -0.12, g);
    B(0.05, 0.17, 0.03, 0xe8b422, 0.29, 1.45, -0.2, g);
    B(0.05, 0.17, 0.03, 0xe8b422, 0.29, 1.45, -0.04, g);
    B(0.03, 0.03, 0.03, 0xe8b422, 0.29, 1.31, -0.2, g);
    B(0.03, 0.14, 0.03, 0xe8b422, 0.29, 1.22, -0.2, g);
  },
  goggles(g) { // flight goggles pushed on the eyes, leather strap round the head
    for (const z of [-0.12, 0.12]) { B(0.07, 0.17, 0.17, 0x6b4423, 0.28, 1.45, z, g); B(0.05, 0.12, 0.12, 0x7ad0f0, 0.31, 1.45, z, g); }
    B(0.06, 0.05, 0.08, 0x6b4423, 0.28, 1.46, 0, g);
    for (const z of [-0.275, 0.275]) B(0.3, 0.06, 0.03, 0x6b4423, 0.1, 1.5, z, g);
    B(0.03, 0.06, 0.5, 0x6b4423, -0.27, 1.5, 0, g);
  },
  shirt_hawaii(g) { // teal shirt with big hibiscus blobs and a collar
    B(0.42, 0.06, 0.68, 0xf4f1ea, 0, 1.0, 0, g);
    [[0.2, 0.8, -0.18, 0xf0507a], [0.2, 0.68, 0.14, 0xffd23f], [0.2, 0.94, 0.16, 0xf0507a], [0.2, 0.76, 0.0, 0xf4f1ea]].forEach(([x, y, z, c]) => B(0.03, 0.1, 0.1, c, x, y, z, g));
    [-0.12, 0.12].forEach(z => B(0.03, 0.04, 0.08, 0xffd23f, -0.2, 0.9, z, g));
  },
  hoodie_cat(g) { // a grey hoodie with cat ears on the hood, whiskers on the belly pocket
    B(0.03, 0.16, 0.36, 0x6c6c78, 0.18, 0.66, 0, g);
    B(0.12, 0.26, 0.46, 0x7a7a88, -0.22, 0.98, 0, g);
    B(0.08, 0.1, 0.1, 0x6c6c78, -0.24, 1.26, -0.16, g);
    B(0.08, 0.1, 0.1, 0x6c6c78, -0.24, 1.26, 0.16, g);
    B(0.04, 0.05, 0.05, 0xf7a8c4, 0.2, 0.74, 0, g);
    B(0.04, 0.02, 0.3, 0xf4f1ea, 0.2, 0.7, 0, g);
  },
  tuxedo(g) { // black jacket, white shirt front, red bow tie, a flower on the lapel
    B(0.42, 0.46, 0.68, 0x26262e, 0, 0.78, 0, g);
    B(0.02, 0.34, 0.2, 0xf4f1ea, 0.212, 0.86, 0, g);
    B(0.035, 0.06, 0.08, 0xd8304a, 0.22, 1.1, -0.05, g); B(0.035, 0.06, 0.08, 0xd8304a, 0.22, 1.1, 0.05, g);
    B(0.04, 0.05, 0.05, 0x8a1e30, 0.225, 1.1, 0, g);
    B(0.04, 0.05, 0.05, 0xf0507a, 0.22, 0.98, -0.2, g);
  },
  armor_knight(g) { // steel breastplate, rivets, pauldrons and a red tabard stripe
    B(0.44, 0.44, 0.7, 0xa4adb5, 0, 0.8, 0, g);
    B(0.44, 0.06, 0.7, 0x6c767e, 0, 0.6, 0, g);
    B(0.03, 0.4, 0.14, 0xc8322f, 0.225, 0.82, 0, g);
    for (const z of [-0.38, 0.38]) B(0.2, 0.14, 0.14, 0xc3ccd3, 0, 1.0, z, g);
    [0.95, 0.7].forEach(y => { B(0.03, 0.04, 0.04, 0xe8b422, 0.225, y, -0.2, g); B(0.03, 0.04, 0.04, 0xe8b422, 0.225, y, 0.2, g); });
  },
  shirt_champion(g) { // gold shirt with a number-one badge and a red-white sash
    B(0.42, 0.46, 0.68, 0xe0b020, 0, 0.78, 0, g);
    const s = B(0.03, 0.62, 0.1, 0xd8483c, 0.215, 0.84, 0, g); s.rotation.x = 0.7;
    B(0.03, 0.14, 0.12, 0xf4f1ea, 0.22, 0.95, -0.14, g);
  },
  shorts_beach(g) { // flowery belt at the hip
    B(0.42, 0.05, 0.68, 0xf4f1ea, 0, 0.56, 0, g);
    [-0.2, 0, 0.2].forEach(z => B(0.03, 0.08, 0.08, 0xf0507a, 0.215, 0.5, z, g));
  },
  tutu(g) { // a pink ruffled skirt around the hips
    B(0.7, 0.07, 0.96, 0xf8b4d0, 0, 0.5, 0, g);
    B(0.82, 0.05, 1.06, 0xf08fb8, 0, 0.44, 0, g);
    B(0.44, 0.05, 0.7, 0xf4f1ea, 0, 0.56, 0, g);
  },
  pants_cargo(g) { // chunky pockets and a belt
    B(0.42, 0.05, 0.68, 0x4a3a22, 0, 0.56, 0, g);
    for (const z of [-0.34, 0.34]) { B(0.16, 0.14, 0.05, 0x5f6e3a, 0.05, 0.46, z, g); B(0.1, 0.03, 0.06, 0x3f4a26, 0.05, 0.52, z, g); }
    B(0.04, 0.06, 0.06, 0xe8b422, 0.22, 0.56, 0, g);
  },
  bag_duck(g) { // a duck on the back: yellow head, orange beak seen from behind-side
    B(0.18, 0.18, 0.18, 0xf2c335, -0.4, 1.14, 0, g);
    B(0.1, 0.06, 0.12, 0xe8862e, -0.37, 1.1, 0.12, g);
    B(0.04, 0.05, 0.04, 0x24262b, -0.31, 1.18, -0.08, g); B(0.04, 0.05, 0.04, 0x24262b, -0.31, 1.18, 0.08, g);
    B(0.04, 0.14, 0.14, 0xd39a1e, -0.42, 0.86, 0, g);
  },
  bag_ladybug(g) { // red shell, black stripe and dots, two antennae
    B(0.03, 0.5, 0.03, 0x24262b, -0.42, 0.86, 0, g);
    [[-0.12, 0.96], [0.12, 0.8], [-0.12, 0.7]].forEach(([z, y]) => B(0.03, 0.08, 0.08, 0x24262b, -0.42, y, z, g));
    B(0.04, 0.12, 0.04, 0x24262b, -0.3, 1.2, -0.12, g); B(0.04, 0.12, 0.04, 0x24262b, -0.3, 1.2, 0.12, g);
    B(0.08, 0.08, 0.08, 0xd8483c, -0.31, 1.26, -0.12, g); B(0.08, 0.08, 0.08, 0xd8483c, -0.31, 1.26, 0.12, g);
  },
  bag_guitar(g) { // a guitar on a strap, body low, neck sticking up over the shoulder
    B(0.08, 0.34, 0.38, 0xc9822e, -0.28, 0.72, 0, g);
    B(0.1, 0.14, 0.2, 0xc9822e, -0.28, 0.95, 0, g);
    B(0.04, 0.12, 0.12, 0x33261a, -0.34, 0.76, 0, g);
    B(0.06, 0.55, 0.07, 0x6b4423, -0.28, 1.3, 0, g);
    B(0.08, 0.1, 0.1, 0x33261a, -0.28, 1.6, 0, g);
  },
  cape_hero(g) { // a red cape with a gold star clasp and a flick at the bottom
    B(0.06, 0.78, 0.66, 0xd8303a, -0.23, 0.7, 0, g);
    B(0.1, 0.12, 0.7, 0xa8222c, -0.27, 0.28, 0, g);
    B(0.08, 0.1, 0.5, 0xd8303a, -0.23, 1.14, 0, g);
    B(0.08, 0.1, 0.1, 0xf2c335, -0.24, 1.14, -0.22, g); B(0.08, 0.1, 0.1, 0xf2c335, -0.24, 1.14, 0.22, g);
  },
  bag_trophy(g) { // a gold cup riding on the back
    B(0.18, 0.04, 0.18, 0x6b4423, -0.4, 0.62, 0, g);
    B(0.06, 0.12, 0.06, 0xe8b422, -0.4, 0.7, 0, g);
    B(0.2, 0.2, 0.22, 0xf2c335, -0.4, 0.86, 0, g);
    B(0.05, 0.14, 0.05, 0xe8b422, -0.4, 0.9, -0.14, g); B(0.05, 0.14, 0.05, 0xe8b422, -0.4, 0.9, 0.14, g);
    B(0.04, 0.06, 0.06, 0xffffff, -0.51, 0.92, -0.04, g);
  },
  // League rank outfits (tiers 4-7)
  hat_fox(g) {
    B(0.56, 0.1, 0.56, 0xe07a2e, -0.02, 1.76, 0, g);
    B(0.12, 0.2, 0.12, 0xe07a2e, -0.08, 1.85, -0.18, g);
    B(0.12, 0.2, 0.12, 0xe07a2e, -0.08, 1.85, 0.18, g);
    B(0.06, 0.08, 0.06, 0xffffff, -0.08, 2.02, -0.18, g);
    B(0.06, 0.08, 0.06, 0xffffff, -0.08, 2.02, 0.18, g);
  },
  shirt_tiger(g) {
    B(0.4, 0.46, 0.66, 0xf09a2a, 0, 0.78, 0, g);
    [0.62, 0.78, 0.94].forEach(y => B(0.42, 0.05, 0.68, 0x2a2018, 0, y, 0, g));
  },
  mane_lion(g) {
    B(0.62, 0.62, 0.7, 0xc9822e, -0.12, 1.42, 0, g);
    B(0.2, 0.2, 0.2, 0xc9822e, -0.02, 1.8, 0, g);
  },
  horn_unicorn(g) {
    B(0.1, 0.12, 0.1, 0xf2c335, 0.12, 1.8, 0, g);
    B(0.07, 0.14, 0.07, 0xffe58a, 0.14, 1.92, 0, g);
    B(0.04, 0.1, 0.04, 0xffffff, 0.15, 2.03, 0, g);
  },
};

const HEAD_SLOTS = new Set(['hat', 'face']);

/** The group of a piece's precious parts (merged apart and drawn in the luxe metal by applyOutfit). */
function lux(g) { return g.userData.lux || (g.userData.lux = grp(0, 0, 0, 0, 1, g)); }
/** A cut gem (octahedron, or 'ico' for a round bead) scaled (sx, sy, sz), placed in g. */
function gemBox(g, r, c, x, y, z, sx = 1, sy = 1.25, sz = 1, kind = 'oct') {
  const m = new THREE.Mesh(kind === 'oct' ? new THREE.OctahedronGeometry(r, 0) : new THREE.IcosahedronGeometry(r, 0), kit.mat(c));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m);
  return m;
}
const ITEMS = gameData.items;
/** Luxe (Xa Xỉ) ids among these: a new one put on plays the entrance (luxe-moments.js) for everyone near. */
const luxeIds = ids => ids.filter(id => ITEMS[id] && ITEMS[id].luxe).sort().join('|');

/**
 * Wear exactly this outfit. @param {{hat, face, body, legs, back}} outfit
 * Clothes with `wear` in game-data repaint the person (world.js reskinPerson with the character's
 * own `baseLook`); clothes with a PIECES entry add their boxes on top (one item may do both).
 * On a model whose head turns on its own (`model.headG`, world.js `splitHead`) the hat and face
 * pieces ride on the head; pieces are built at standing heights, so their root sits `NECK_Y` down.
 */
export function applyOutfit(model, outfit) {
  const key = JSON.stringify(outfit || {});
  model._outfitData = outfit; model._outfitApply = applyOutfit; // splitHead / reskinPerson re-apply
  if (model._outfitKey === key) return;
  const base = model.baseLook || model.look;
  if (base && model.look && model.skin) {
    const dressed = dressLook(base, outfit, model._hairData);
    // The repaint rebuilds the body, then calls back here with the same outfit (look now matches)
    if (lookKey(dressed, model.skin) !== lookKey(model.look, model.skin)) { reskinPerson(model, base); return; }
  }
  model._outfitKey = key;
  model._nightLook = null; // new pieces in plain materials (ambience.js setNightLook)
  if (model._outfit) { model._outfit.forEach(r => r.parent && r.parent.remove(r)); model._outfit = null; }
  const worn = Object.entries(outfit || {}).filter(([, id]) => id && PIECES[id]);
  if (!worn.length) { model._luxeOutfit = ''; rigidPerson(model); return; }
  // Pieces are built at standing height; the body shape (body-shapes.js anchors) says where that lands:
  // hat / face pieces ride the head (moved by headDy), the rest the torso frame (moved and stretched)
  const head = model.headG, A = model.anchors, shaped = A && A.id !== 'normal';
  const torso = shaped ? A.torso : null, dy = A ? A.headDy : 0;
  const groups = head || shaped
    ? [{ list: worn.filter(([s]) => !HEAD_SLOTS.has(s)), parent: model.g, y: 0, torso },
       { list: worn.filter(([s]) => HEAD_SLOTS.has(s)), parent: head || model.g, y: head ? dy - head.position.y : dy }]
    : [{ list: worn, parent: model.g, y: 0 }];
  const lx = luxeIds(worn.map(([, id]) => id));
  if (lx && lx !== model._luxeOutfit) luxeHooks.entrance(model);
  model._luxeOutfit = lx;
  model._outfit = groups.filter(gr => gr.list.length).map(({ list, parent, y, torso: t }) => {
    const root = grp(0, t ? t.y : y, 0, 0, 1, parent);
    if (t) root.scale.set(t.sx, t.sy, t.sz);
    const ids = list.map(([, id]) => id);
    ids.forEach(id => PIECES[id](root));
    mergeParts(root, 'outfit|' + ids.sort().join('|')); // one draw call per root for all worn pieces
    if (root.userData.lux) metalPart(root.userData.lux, ids.join('|'), 0.6, 1.1); // the precious parts: one more call
    return root;
  });
  rigidPerson(model); // the pieces join the person's skin (rigid-skin.js)
}

/**
 * Wear this hairstyle / colour / face / body shape ({ style, colour, face, shape } ids from the server; null = the character's own). The body is
 * rebuilt in place (world.js reskinPerson) only when the hair really changes the look.
 */
export function applyHair(model, hair) {
  const h = hair && (hair.style || hair.colour || hair.face || hair.shape) ? { style: hair.style || null, colour: hair.colour || null, face: hair.face || null, shape: hair.shape || null } : null;
  const key = JSON.stringify(h);
  if (model._hairKey === key) return;
  model._hairKey = key;
  model._hairData = h;
  const lx = h && h.colour && gameData.hair.colours[h.colour] && gameData.hair.colours[h.colour].luxe ? h.colour : '';
  if (lx && lx !== model._luxeHair) luxeHooks.entrance(model); // a Xa Xỉ hair colour: the entrance for everyone near
  model._luxeHair = lx;
  const base = model.baseLook || model.look;
  if (base && model.look && model.skin && lookKey(dressLook(base, model._outfitData, h), model.skin) !== lookKey(model.look, model.skin)) reskinPerson(model, base);
}

/** Golden ring under a player at maximum friendship. */
export function applyAura(model, on) {
  if (!!model._aura === !!on) return;
  // On a race mount the ring sits under the mount (game/race/index.js auraUnder): take it off wherever it is
  if (!on) { if (model._aura.parent) model._aura.parent.remove(model._aura); model._aura = null; return; }
  const mat = kit.customMat('aura', () => new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.8, 24), mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.18 / (model.g.scale.y || 1); // above the paving stones (see ui/animal-icons.js RING_LIFT)
  model.g.add(ring);
  model._aura = ring;
}

// An adult person (personModel, scale 1) is ~1.8 m to the top of the hair; every companion's
// back stands half that tall, whatever its species: measured from the top of the body down to
// its feet, without the neck and head (so a giraffe or zebra is not shrunk by its neck).
// A companion is never bigger than the species is in its pen (editor.scale: cub, baby elephant
// are smaller there), so small animals keep their own size. Flat or very long species (manta
// ray) would balloon sideways at that height, so their longest side is capped too.
const ADULT_HEIGHT = 1.8;
const PET_BACK_HEIGHT = ADULT_HEIGHT / 2;
const PET_MAX_LENGTH = ADULT_HEIGHT * 1.5;
const petScales = new Map(); // species → scale

/** Height of the back above the lowest point of the model: the body only, not the head group (neck,
 *  head), tail, trunk, limbs, wings or fins, nor thin pieces such as a peacock's tail fan. Falls
 *  back to the whole height when nothing is left (butterfly, firefly). */
function backHeight(m, all) {
  const skip = new Set([m.head, m.tail, m.trunk, m.fin, ...(m.legs || []), ...(m.wings || []),
    ...(m.flippers || []), ...(m.arms || []), ...(m.tentacles || [])].filter(Boolean));
  const part = new THREE.Box3();
  let top = -Infinity;
  m.g.traverse(o => {
    if (!o.isMesh) return;
    for (let p = o; p && p !== m.g; p = p.parent) if (skip.has(p)) return;
    part.setFromObject(o);
    if (Math.min(part.max.x - part.min.x, part.max.z - part.min.z) < 0.1) return;
    top = Math.max(top, part.max.y);
  });
  return (top > all.min.y ? top : all.max.y) - all.min.y;
}

/** Scale that puts the back of `species` PET_BACK_HEIGHT up, measured once from its model at scale 1. */
export function petScale(species) {
  let s = petScales.get(species);
  if (s) return s;
  const def = Registry.animals.get(species);
  const rank = def.sizeK && def.sizeK('pet'); // a Linh Thú walks at its rank's size (game-data spirits.size: the rarer the bigger), whatever its back height
  if (rank) { petScales.set(species, rank); return rank; }
  const m = def.model(1);
  m.g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m.g);
  const h = backHeight(m, box);
  const len = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  const own = (def.editor && def.editor.scale) || 1; // its size in the pen
  s = h > 0.01 ? Math.min(PET_BACK_HEIGHT / h, PET_MAX_LENGTH / Math.max(len, 0.01), own) : Math.min(0.42, own);
  petScales.set(species, s);
  return s;
}

/** A small copy of `species` that follows the model; null removes it. */
export function applyPet(model, species) {
  const world = getWorld();
  const current = model._pet;
  if ((current ? current.type : null) === species) return;
  if (current) removePet(world, current);
  model._pet = null;
  if (!species || !world || !Registry.animals.get(species)) return;
  const home = world.homeFor(model);
  const p = model.g.position;
  const scale = petScale(species);
  const pet = world.spawnAnimal(species, scale, home.sp, p.x + 1, p.z + 1, { isPet: true, owner: model });
  pet.g.scale.setScalar(scale);
  pet.s = scale;
  pet.r *= scale;
  model._pet = pet;
  if (model._petGolden) applyGolden(pet, true);
}

/** League reward: the companion wears a golden ring. Remembered on the owner so it survives a species change. */
export function applyPetGolden(model, on) {
  model._petGolden = !!on;
  if (model._pet) applyGolden(model._pet, on);
}

function applyGolden(pet, on) {
  if (!!pet._golden === !!on) return;
  if (!on) { pet.g.remove(pet._golden); pet._golden = null; return; }
  const mat = kit.customMat('petGold', () => new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 20), mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.18 / (pet.g.scale.y || 1);
  pet.g.add(ring);
  pet._golden = ring;
}

export function removePet(world, pet) {
  if (!world) return;
  world.dynamicRoot.remove(pet.g);
  const i = world.animals.indexOf(pet);
  if (i >= 0) world.animals.splice(i, 1);
  const list = pet.sp && pet.sp.agents;
  if (list && list.includes(pet)) list.splice(list.indexOf(pet), 1);
}

/** A player left: their companion goes with them. */
export function clearCompanion(model) {
  if (model._pet) removePet(getWorld(), model._pet);
  model._pet = null;
}
