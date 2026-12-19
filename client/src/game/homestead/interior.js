/**
 * Inside the cabin: the kitchen corner (brick stove with a pot, counters, a sink, shelves of jars and mugs, a map
 * board), a table with stools and a bowl of soup, a bed, a cupboard, a rug, a window plant and a lantern hanging
 * from a beam. Positions come from game-data `homestead.buildings.cabin.furniture` plus the walls' inner faces.
 * All still: built into the baked group. Glowing parts (lanterns, the stove's fire) are returned so the caller
 * can give them the shared lamp material.
 */
import { bx, cb, rng, vary, tint, pick, PAL } from './paint.js';
import { buildingInner } from '@shared/homestead';

const F = (b, id) => b.furniture.find(f => f.id === id);

export function buildInterior(g, b) {
  const r = rng(321);
  const [ix1, iz1, ix2, iz2] = buildingInner(b);
  const glows = [];
  const wood = () => vary(pick(PAL.wood, r), r, 0.06);

  // rug (kilim) under the table
  {
    const x = -11.4, z = 1.2, w = 2.9, d = 2.1;
    bx(g, 0xeadfc4, x, 0.07, z, w, 0.025, d);
    const cols = [0xc8553d, 0x2f7f86, 0xe0a63a, 0xf3e6c9, 0x8a4a2a];
    for (let i = 0; i < 7; i++) bx(g, cols[i % 5], x - w / 2 + 0.12 + i * (w - 0.24) / 7 + 0.17, 0.09, z, (w - 0.24) / 7 - 0.02, 0.02, d - 0.3);
    bx(g, 0xc8553d, x, 0.1, z, w - 0.5, 0.02, d - 0.6); bx(g, 0xf3e6c9, x, 0.115, z, w - 1.1, 0.02, d - 1.2); bx(g, 0x2f7f86, x, 0.13, z, 0.6, 0.02, 0.6);
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) bx(g, 0xf3e6c9, x + s * (w / 2 + 0.06), 0.075, z - d / 2 + 0.1 + i * (d - 0.2) / 11, 0.1, 0.02, 0.05);
  }
  // stove: brick base, iron top, burner grate, pot of soup, fire opening with logs
  {
    const f = F(b, 'stove'), x = f.x, z = f.z, w = f.w, d = f.d;
    for (let y = 0.07, i = 0; y < 0.85; y += 0.17, i++) for (let k = 0; k < 4; k++) {
      const bw = (w - 0.02) / 2; // two bricks across, offset every other row
      bx(g, vary(pick(PAL.brick, r), r, 0.07), x - w / 2 + 0.01 + (k % 2) * bw + bw / 2 + (i % 2 ? bw * 0.0 : 0), y, z + (k < 2 ? d / 2 - 0.02 : -d / 2 + 0.02), bw - 0.03, 0.15, 0.05);
    }
    bx(g, PAL.brick[1], x, 0.07, z, w - 0.08, 0.78, d - 0.08);
    bx(g, 0x3a2a20, x + w / 2 - 0.03, 0.2, z, 0.08, 0.4, 0.62); // fire opening (faces +x)
    glows.push({ x: x + w / 2 - 0.06, y: 0.22, z, size: [0.06, 0.2, 0.4], color: 0xff9a3a });
    for (let i = 0; i < 3; i++) bx(g, vary(0x7a4a26, r, 0.1), x + w / 2 - 0.12, 0.08 + (i % 2) * 0.14, z - 0.15 + i * 0.15, 0.1, 0.12, 0.12);
    bx(g, PAL.iron, x, 0.85, z, w + 0.06, 0.1, d + 0.06);
    bx(g, 0x3a4048, x, 0.95, z, 0.78, 0.04, 0.78);
    for (const dz of [-0.3, 0, 0.3]) bx(g, 0x2a2e34, x, 0.99, z + dz, 0.8, 0.04, 0.05);
  }
  // counter along the west wall
  for (const id of ['counter', 'sink']) {
    const f = F(b, id), x = f.x, z = f.z;
    bx(g, wood(), x, 0.07, z, f.w - 0.02, 0.8, f.d - 0.02);
    for (let i = 0; i < Math.round(f.d / 0.62); i++) {
      const dz = -f.d / 2 + (i + 0.5) * f.d / Math.round(f.d / 0.62);
      bx(g, tint(PAL.wood[2], 1.05), x + f.w / 2 - 0.01, 0.12, z + dz, 0.03, 0.62, f.d / Math.round(f.d / 0.62) - 0.1);
      bx(g, 0x5a3a21, x + f.w / 2 + 0.005, 0.44, z + dz, 0.03, 0.14, 0.04);
    }
    bx(g, 0xb9b4aa, x, 0.87, z, f.w + 0.06, 0.07, f.d + 0.04);
  }
  {
    const c = F(b, 'counter'), s = F(b, 'sink');
    // on the counter: bowls, cup of chopsticks, cutting board with carrot and lettuce
    for (let i = 0; i < 3; i++) bx(g, i % 2 ? 0xf2ede0 : 0xe6dfcd, c.x + 0.05, 0.94 + i * 0.1, c.z - 1.05, 0.34 - i * 0.03, 0.1, 0.34 - i * 0.03);
    bx(g, 0xa7c6d8, c.x - 0.2, 0.94, c.z - 0.55, 0.14, 0.26, 0.14);
    for (const dz of [-0.03, 0.01, 0.05]) bx(g, 0xd9a15c, c.x - 0.2, 1.1, c.z - 0.55 + dz, 0.02, 0.22, 0.02);
    bx(g, 0xc89a5a, c.x + 0.05, 0.94, c.z + 0.35, 0.6, 0.05, 0.42);
    bx(g, 0xf08a2a, c.x - 0.05, 0.99, c.z + 0.32, 0.3, 0.09, 0.1); bx(g, 0xe0782a, c.x - 0.18, 0.99, c.z + 0.32, 0.12, 0.08, 0.08);
    bx(g, 0x6fb04a, c.x + 0.15, 0.99, c.z + 0.45, 0.2, 0.14, 0.2); bx(g, 0x8fca5a, c.x + 0.15, 1.1, c.z + 0.45, 0.14, 0.06, 0.14);
    bx(g, 0xf08a2a, c.x + 0.2, 0.99, c.z + 0.2, 0.08, 0.06, 0.08);
    // sink: basin, tap
    bx(g, 0x8ec1da, s.x, 0.9, s.z, 0.8, 0.02, 0.8); bx(g, 0x9aa4ab, s.x, 0.94, s.z - 0.46, 0.8, 0.05, 0.05); bx(g, 0x9aa4ab, s.x, 0.94, s.z + 0.46, 0.8, 0.05, 0.05);
    bx(g, 0x7f8a92, s.x - 0.4, 0.94, s.z, 0.05, 0.05, 0.9);
    bx(g, 0x9aa4ab, s.x - 0.42, 0.9, s.z, 0.08, 0.38, 0.08); bx(g, 0x9aa4ab, s.x - 0.3, 1.2, s.z, 0.3, 0.07, 0.07);
  }
  // shelves on the west wall: jars, kettle, mugs, bowls, plants; hanging pans; a map board
  {
    const wx = ix1 + 0.05, z0 = F(b, 'counter').z;
    for (const [y, items] of [[1.55, 'top'], [2.05, 'high']]) {
      bx(g, PAL.woodD, wx + 0.15, y, z0 + 0.4, 0.34, 0.08, 3.6);
      for (const dz of [-1.2, 1.0, 2.0]) bx(g, PAL.woodD, wx + 0.06, y - 0.28, z0 + 0.4 + dz, 0.06, 0.28, 0.1);
    }
    // jars
    for (let i = 0; i < 3; i++) { const z = z0 - 0.9 + i * 0.4; bx(g, 0xd9efe6, wx + 0.15, 1.63, z, 0.24, 0.38, 0.24); bx(g, [0x8a3a22, 0xc89a3a, 0x6b4a2a][i], wx + 0.15, 1.65, z, 0.2, 0.2, 0.2); bx(g, 0x6b4a2a, wx + 0.15, 2.0, z, 0.26, 0.07, 0.26); }
    // kettle
    bx(g, 0x9aa4ab, wx + 0.15, 1.63, z0 + 0.5, 0.34, 0.32, 0.34); bx(g, 0x7f8a92, wx + 0.15, 1.95, z0 + 0.5, 0.2, 0.1, 0.2); bx(g, 0x555d66, wx + 0.15, 1.88, z0 + 0.5, 0.05, 0.22, 0.3);
    // mugs
    for (let i = 0; i < 4; i++) bx(g, [0xe0b79a, 0xa7c6d8, 0xe6d9b8, 0xb5c2a0][i], wx + 0.15, 2.13, z0 - 0.6 + i * 0.32, 0.2, 0.2, 0.2);
    for (let i = 0; i < 3; i++) bx(g, 0xf2ede0, wx + 0.15, 2.13 + i * 0.09, z0 + 1.1, 0.34 - i * 0.03, 0.09, 0.34 - i * 0.03);
    // pots with plants on the high shelf
    for (const dz of [1.5, 2.1]) { bx(g, 0xb85c38, wx + 0.15, 2.13, z0 + 0.4 + dz, 0.26, 0.22, 0.26); for (let k = 0; k < 4; k++) cb(g, 0x4c9a3c, wx + 0.15 + (k - 1.5) * 0.04, 2.55, z0 + 0.4 + dz + (k % 2 - 0.5) * 0.1, 0.07, 0.45, 0.03, 0, 0, (k - 1.5) * 0.25); }
    // rail with hanging pans
    bx(g, PAL.iron, wx + 0.1, 1.2, z0 - 1.55, 0.05, 0.05, 1.4);
    bx(g, 0x3a4048, wx + 0.1, 0.86, z0 - 1.2, 0.04, 0.34, 0.34); bx(g, 0x3a4048, wx + 0.1, 0.98, z0 - 1.0, 0.04, 0.16, 0.05);
    bx(g, 0xc89a5a, wx + 0.1, 0.84, z0 - 1.75, 0.04, 0.4, 0.1); bx(g, 0xa9b3bb, wx + 0.1, 0.84, z0 - 1.55, 0.04, 0.4, 0.14);
    // framed map on the wall
    bx(g, PAL.woodD, wx + 0.02, 1.05, z0 + 1.95, 0.05, 0.8, 0.95); bx(g, 0xe6d9b8, wx + 0.05, 1.12, z0 + 1.95, 0.03, 0.66, 0.8);
    bx(g, 0x7fb8a0, wx + 0.075, 1.25, z0 + 1.8, 0.02, 0.3, 0.4); bx(g, 0xe6b84a, wx + 0.075, 1.2, z0 + 2.15, 0.02, 0.2, 0.2); bx(g, 0xc8553d, wx + 0.075, 1.4, z0 + 2.2, 0.02, 0.08, 0.08);
  }
  // table + stools
  {
    const t = F(b, 'table'), x = t.x, z = t.z;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(g, PAL.woodD, x + dx * (t.w / 2 - 0.12), 0.07, z + dz * (t.d / 2 - 0.12), 0.14, 0.66, 0.14);
    bx(g, PAL.wood[1], x, 0.7, z, t.w - 0.1, 0.1, t.d - 0.1);
    for (let i = 0; i < 4; i++) bx(g, vary(PAL.plank[i % 4], r, 0.04), x, 0.8, z - t.d / 2 + 0.17 + i * (t.d - 0.34) / 3, t.w, 0.05, (t.d - 0.34) / 3 - 0.02);
    bx(g, PAL.woodD, x, 0.62, z, t.w - 0.3, 0.06, 0.08);
    // laid for two: soup bowl with a spoon, a plate with bread, cups, a jug of flowers
    bx(g, 0xf2ede0, x + 0.3, 0.85, z - 0.1, 0.36, 0.14, 0.36); bx(g, 0xd9892f, x + 0.3, 0.97, z - 0.1, 0.3, 0.03, 0.3); bx(g, 0xc9d9c0, x + 0.3, 0.995, z - 0.1, 0.06, 0.02, 0.06);
    bx(g, 0xa9b3bb, x + 0.32, 0.97, z - 0.05, 0.05, 0.22, 0.04);
    bx(g, 0xf2ede0, x - 0.45, 0.85, z + 0.3, 0.4, 0.04, 0.4); bx(g, 0xd9a15c, x - 0.45, 0.89, z + 0.3, 0.24, 0.1, 0.16); bx(g, 0xe8c27a, x - 0.45, 0.99, z + 0.3, 0.2, 0.03, 0.12);
    bx(g, 0xa7c6d8, x + 0.55, 0.85, z + 0.35, 0.16, 0.16, 0.16); bx(g, 0xe0b79a, x - 0.1, 0.85, z - 0.35, 0.16, 0.16, 0.16);
    bx(g, 0x8fb8c8, x - 0.05, 0.85, z + 0.05, 0.2, 0.3, 0.2); for (const [dx, dz, c2] of [[-0.05, 0, 0xe8604a], [0.03, 0.05, 0xf5c21b], [-0.1, 0.06, 0xfaf6ea]]) { bx(g, 0x4c8a36, x + dx, 1.15, z + dz, 0.03, 0.22, 0.03); bx(g, c2, x + dx, 1.35, z + dz, 0.12, 0.1, 0.12); }
    for (const id of ['stool_a', 'stool_b']) {
      const s = F(b, id);
      bx(g, vary(PAL.wood[2], r, 0.05), s.x, 0.4, s.z, 0.46, 0.09, 0.46);
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(g, PAL.woodD, s.x + dx * 0.16, 0.07, s.z + dz * 0.16, 0.08, 0.36, 0.08);
    }
  }
  // bed along the south wall
  {
    const f = F(b, 'bed'), x = f.x, z = f.z;
    bx(g, PAL.woodD, x, 0.07, z, f.w, 0.3, f.d);
    bx(g, 0xe6dcc6, x, 0.37, z, f.w - 0.12, 0.2, f.d - 0.1);
    bx(g, 0x4f8f94, x + 0.25, 0.55, z, f.w - 0.6, 0.1, f.d - 0.06); bx(g, 0x3f7a80, x + 0.25, 0.6, z, f.w - 0.6, 0.04, 0.2);
    bx(g, 0xf7f0e0, x - f.w / 2 + 0.3, 0.57, z, 0.5, 0.14, f.d - 0.3);
    bx(g, PAL.woodD, x - f.w / 2 - 0.02, 0.07, z, 0.1, 0.9, f.d + 0.04);
    bx(g, PAL.woodD, x + f.w / 2 + 0.02, 0.07, z, 0.1, 0.55, f.d + 0.04);
  }
  // cupboard under the north window wall
  {
    const f = F(b, 'cupboard'), x = f.x, z = f.z;
    bx(g, wood(), x, 0.07, z, f.w, 1.5, f.d);
    for (const s of [-1, 1]) { bx(g, tint(PAL.wood[2], 1.05), x + s * 0.39, 0.2, z + f.d / 2 + 0.005, 0.7, 1.2, 0.03); bx(g, PAL.woodD, x + s * 0.09, 0.85, z + f.d / 2 + 0.03, 0.05, 0.14, 0.04); }
    bx(g, PAL.woodD, x, 1.57, z, f.w + 0.1, 0.08, f.d + 0.08);
    // basket and a plant on top
    bx(g, 0xc89a5a, x - 0.4, 1.65, z, 0.4, 0.26, 0.4); bx(g, 0xb85c38, x + 0.4, 1.65, z, 0.28, 0.24, 0.28);
    for (let k = 0; k < 5; k++) cb(g, 0x4c9a3c, x + 0.4 + (k - 2) * 0.04, 2.05, z + (k % 2 - 0.5) * 0.1, 0.07, 0.5, 0.03, 0, 0, (k - 2) * 0.28);
  }
  // beam stub from the north wall with a hanging lantern
  {
    const bxx = -11.9, bz1 = iz1;
    bx(g, PAL.woodD, bxx, 2.62, bz1 + 1.1, 0.3, 0.26, 2.2);
    bx(g, 0xc89a5a, bxx, 2.62, bz1 + 2.22, 0.2, 0.26, 0.04);
    bx(g, PAL.iron, bxx, 2.2, bz1 + 1.95, 0.04, 0.42, 0.04);
    bx(g, PAL.iron, bxx, 1.88, bz1 + 1.95, 0.28, 0.05, 0.28); bx(g, PAL.iron, bxx, 2.17, bz1 + 1.95, 0.3, 0.06, 0.3);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(g, PAL.iron, bxx + dx * 0.12, 1.88, bz1 + 1.95 + dz * 0.12, 0.04, 0.34, 0.04);
    glows.push({ x: bxx, y: 1.92, z: bz1 + 1.95, size: [0.2, 0.26, 0.2], color: 0xffe8a0, lantern: true });
  }
  // window sill plant on the north wall + a wall shelf plate
  {
    bx(g, 0xb85c38, -13.1, 1.0, iz1 + 0.18, 0.22, 0.2, 0.22);
    for (let k = 0; k < 5; k++) cb(g, 0x5aab43, -13.1 + (k - 2) * 0.05, 1.42, iz1 + 0.18, 0.08, 0.45, 0.03, 0, 0, (k - 2) * 0.3);
  }
  return { glows };
}
