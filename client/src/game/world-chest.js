/**
 * Rương Bạn Bè — the free key chest every home has (the only placed item left): a wooden chest with gold bands,
 * built only from the kit, deterministic, bottom at ctx.y, facing +z. What it does is its game-data entry
 * (playerZoo.buildItems.treasure_chest.interact); the lid swings open when someone uses it (playChestLid).
 */
import { C } from './config.js';
import { B, grp, add, G, kit } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { damp } from './util.js';
import { Sound } from '../audio/sound.js';

const SUN = 0xffd23f, SUN_D = 0xe39a1c, RED = 0xd8483c, BLUE = 0x4fb0e6, CREAM = 0xfff8e7, INK = 0x33261a;
const rigs = new Map(); // stamp id -> { root, lid, start, until }

/* ── Rương Bạn Bè — a wooden chest with gold bands; the lid (a rig) swings open on a use ── */
Registry.defineProp({
  id: 'treasure_chest', collide: 'round', collideR: 0.62, cat: 'fun', size: [2, 1], color: '#8a5530',
  build(ctx, x, z, yaw, s) {
    const g = grp(x, ctx.y, z, yaw, 1);
    B(1.2, 0.62, 0.78, C.WOOD, 0, 0, 0, g);                        // body
    [0.2, 0.42].forEach(py => B(1.22, 0.035, 0.8, C.WOOD_D, 0, py, 0, g)); // plank lines
    [-0.45, 0.45].forEach(bx => B(0.1, 0.64, 0.8, SUN, bx, 0, 0, g));      // gold bands
    [[-0.56, -0.35], [0.56, -0.35], [-0.56, 0.35], [0.56, 0.35]].forEach(([fx, fz]) => B(0.14, 0.07, 0.14, SUN_D, fx, 0, fz, g));
    B(0.22, 0.24, 0.05, SUN, 0, 0.34, 0.39, g);                    // lock plate
    B(0.05, 0.09, 0.02, INK, 0, 0.4, 0.42, g);                     // keyhole
    // Treasure inside (seen when the lid is up): coins and two gems
    for (let i = 0; i < 7; i++) add(G.cyl(0.09, 0.09, 0.04, 8), i % 2 ? SUN : SUN_D, -0.42 + i * 0.14, 0.6 + (i % 3) * 0.03, (i % 2 ? 0.1 : -0.12), g);
    add(G.ico(0.08), RED, -0.2, 0.68, 0.02, g); add(G.ico(0.08), BLUE, 0.22, 0.68, -0.04, g);
    // Lid on a hinge at the back top edge (the rig turns lid.rotation.x)
    const lid = grp(0, 0.62, -0.39, 0, 1, g);
    B(1.24, 0.2, 0.8, C.WOOD, 0, 0, 0.4, lid);
    B(1.24, 0.1, 0.56, C.WOOD, 0, 0.2, 0.4, lid);                  // rounded top in two steps
    [-0.45, 0.45].forEach(bx => B(0.1, 0.32, 0.82, SUN, bx, 0, 0.4, lid));
    B(0.22, 0.12, 0.05, SUN, 0, 0.0, 0.81, lid);                   // lock tab
    // Around it: three spilled coins, a sand mound with a toy shovel, a little red flag
    [[-0.95, 0.3], [-0.8, 0.42], [0.85, 0.38]].forEach(([cx, cz]) => add(G.cyl(0.09, 0.09, 0.03, 8), SUN, cx, 0.02, cz, g));
    add(G.dodeca(0.32), C.SAND, 0.92, 0.04, -0.18, g).scale.set(1, 0.4, 0.9);
    const sh = grp(0.95, 0.12, -0.2, 0, 1, g); sh.rotation.z = -0.4;
    B(0.05, 0.62, 0.05, C.WOOD_D, 0, 0, 0, sh); B(0.2, 0.22, 0.04, C.METAL, 0, -0.18, 0, sh);
    B(0.04, 0.95, 0.04, C.WOOD_D, -0.86, 0, -0.3, g);
    B(0.3, 0.2, 0.02, RED, -0.71, 0.7, -0.3, g);
    B(0.07, 0.07, 0.03, CREAM, -0.69, 0.77, -0.29, g);
    if (s && s.id != null) rigs.set(s.id, { root: kit.getRoot(), lid, until: 0, start: 0 });
  }
});


/** The server says someone used stamp `id`: the lid opens for `sec` seconds. */
export function playChestLid(id, sec) {
  const r = rigs.get(id);
  if (!r) return;
  const now = performance.now() / 1000;
  r.start = now; r.until = now + (sec || 2);
  r.root.updateWorldMatrix(true, false);
  const e = r.root.matrixWorld.elements;
  Sound.at('chest', e[12], e[14]);
}

/** Every frame while at home: the lid swings open, stays, and closes before the time is up. */
export function advanceChest(dt = 0.016) {
  const now = performance.now() / 1000;
  for (const [id, r] of rigs) {
    if (!r.root || !r.root.parent) { rigs.delete(id); continue; } // a chest that left the scene
    const on = now < r.until;
    const k = on ? Math.min(1, (now - r.start) / 0.35) * Math.min(1, (r.until - now) / 0.5) : 0;
    r.lid.rotation.x = damp(r.lid.rotation.x, -1.9 * k, 14, dt);
  }
}
