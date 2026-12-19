/**
 * The loose, moving or pick-up-able things of the homestead: each a NAMED part (game-data `homestead.parts`: where it
 * stands and its plain traits), drawn as one merged mesh of its own so it can move apart from the baked still world
 * (the well's crank and bucket, doors, the bell, the washing, the rod, the boat, the eggs, the pot).
 * A part at rest costs a culled mesh; idle motion (washing, boat) only runs near the player (actions.js).
 */
import { mergeParts } from '../../engine/kit.js';
import { bx, cb, group, PAL } from './paint.js';
import { boatBody } from './areas.js';

const BUILD = {
  well_crank(g) { bx(g, PAL.wood[2], 0, -0.07, 0, 1.6, 0.14, 0.14); bx(g, PAL.iron, 0.95, -0.03, 0, 0.25, 0.06, 0.06); bx(g, PAL.wood[0], 1.1, -0.22, 0, 0.08, 0.2, 0.08); bx(g, PAL.iron, -0.55, -0.05, 0, 0.04, 0.1, 0.04); },
  well_bucket(g) { bx(g, 0xb8a58a, 0, 0, 0, 0.03, 0.4, 0.03); bx(g, 0x8d6a3c, 0, -0.32, 0, 0.3, 0.32, 0.3); bx(g, PAL.iron, 0, -0.25, 0, 0.32, 0.04, 0.32); bx(g, 0x5aa0d0, 0, -0.03, 0, 0.24, 0.02, 0.24); },
  shed_door(g) {
    for (let i = 0; i < 3; i++) bx(g, i % 2 ? PAL.wood[0] : PAL.wood[2], 0.15 + i * 0.3, 0, 0, 0.29, 1.55, 0.06);
    cb(g, PAL.woodD, 0.45, 0.78, 0.05, 1.0, 0.1, 0.03, 0, 0, 0.7); bx(g, PAL.iron, 0.75, 0.7, 0.05, 0.06, 0.06, 0.04);
  },
  coop_door(g) { bx(g, PAL.wood[2], 0, -0.3, 0, 0.05, 0.6, 0.58); bx(g, PAL.woodD, 0.03, -0.3, -0.27, 0.04, 0.6, 0.05); bx(g, PAL.woodD, 0.03, -0.3, 0.27, 0.04, 0.6, 0.05); bx(g, PAL.iron, 0.04, -0.12, 0, 0.03, 0.06, 0.06); },
  gate_bell(g) { bx(g, PAL.woodD, 0, -0.12, 0, 0.04, 0.12, 0.04); bx(g, 0xc89a3c, 0, -0.26, 0, 0.18, 0.14, 0.18); bx(g, 0xd8aa48, 0, -0.4, 0, 0.3, 0.16, 0.3); bx(g, 0xc89a3c, 0, -0.46, 0, 0.36, 0.07, 0.36); bx(g, 0x3a2a1a, 0, -0.5, 0, 0.08, 0.1, 0.08); },
  laundry_cloths(g) {
    const peg = z => bx(g, PAL.wood[2], 0, -0.02, z, 0.05, 0.12, 0.05);
    bx(g, 0xd8483c, 0, -0.62, -1.7, 0.06, 0.62, 0.55); bx(g, 0xd8483c, 0, -0.34, -2.05, 0.06, 0.22, 0.22); bx(g, 0xd8483c, 0, -0.34, -1.35, 0.06, 0.22, 0.22); peg(-1.7);
    bx(g, 0xf6f1e4, 0, -0.95, -0.4, 0.05, 0.95, 1.0); peg(-0.7); peg(-0.1);
    bx(g, 0x5a8cb8, 0, -0.74, 0.9, 0.06, 0.74, 0.22); bx(g, 0x5a8cb8, 0, -0.74, 1.2, 0.06, 0.74, 0.22); bx(g, 0x4a7ca8, 0, -0.14, 1.05, 0.07, 0.14, 0.56); peg(1.05);
    bx(g, 0xf3c24a, 0, -0.45, 2.0, 0.05, 0.45, 0.4); peg(2.0);
  },
  rod(g) { cb(g, PAL.woodD, -1.0, 0.65, 0, 2.3, 0.06, 0.06, 0, 0, 0.5); bx(g, 0xe8d8a0, -2.0, -0.42, 0, 0.012, 1.55, 0.012); bx(g, 0xd8483c, -2.0, -0.45, 0, 0.1, 0.1, 0.1); },
  boat(g, r) { boatBody(g, r); },
  eggs(g) { for (const [x, z] of [[-0.1, -0.12], [0.1, -0.1], [0, 0.12]]) bx(g, 0xf6ecd8, x, 0, z, 0.14, 0.18, 0.14); bx(g, 0xe8c27a, 0, -0.03, 0, 0.5, 0.04, 0.42); },
  stove_pot(g) {
    bx(g, 0xb4bec6, 0, 0, 0, 0.66, 0.4, 0.66); bx(g, 0x939ea6, 0, 0.37, 0, 0.72, 0.06, 0.72); bx(g, 0xe0902f, 0, 0.39, 0, 0.52, 0.03, 0.52);
    for (const s of [-1, 1]) bx(g, 0x3a4048, 0, 0.19, s * 0.4, 0.14, 0.06, 0.12);
    cb(g, PAL.woodD, 0.12, 0.56, 0.1, 0.05, 0.5, 0.05, 0, 0, 0.5);
  },
};

/** Build every part declared in game-data; returns { id: Group } (each already in `H`, with `userData.base`). */
export function buildParts(data, H, r) {
  const out = {};
  for (const [id, def] of Object.entries(data.parts || {})) {
    if (!def.at || !BUILD[id]) continue;
    const g = group(H, def.at[0], def.at[1], def.at[2], (def.ry || 0) * Math.PI / 180);
    BUILD[id](g, r);
    mergeParts(g, 'home-part-' + id);
    g.name = 'part:' + id; g.userData.base = { pos: g.position.clone(), rot: g.rotation.clone() }; g.userData.def = def;
    out[id] = g;
  }
  return out;
}
