/**
 * The yard's pieces, each a small model of boxes: fences, vegetable beds, shed, coop, well, bridge, rabbit hutch,
 * trees, bushes, flowers, lamp, bench. A builder gets `(g, p, r)`: the group already placed (and turned)
 * at the piece, the data entry, a seeded random. Heights start at 0 = the top of the slab.
 */
import { bx, cb, rng, vary, tint, pick, PAL, flags } from './paint.js';
import { waterBox } from '../water.js';
import { pine } from './areas.js';


/** Posts and two rails along each segment of a fence. */
export function fence(g, p, r) {
  if (p.style === 'pen') return; // (the Linh Thú pen draws its own fence, by its level: linh-pen/pen-fence.js; the solids stay)
  for (const [x1, z1, x2, z2] of p.segs) {
    const alongX = Math.abs(x2 - x1) >= Math.abs(z2 - z1), L = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.round(L / 2.05)), step = L / n;
    const at = t => alongX ? [x1 + (x2 - x1) * t, z1] : [x1, z1 + (z2 - z1) * t];
    for (let i = 0; i <= n; i++) {
      const [x, z] = at(i / n), tone = vary(pick(PAL.wood, r), r, 0.06), h = 1.12 + r() * 0.08;
      bx(g, tone, x, 0, z, 0.22, h, 0.22);
      bx(g, tint(tone, 1.18), x, h, z, 0.28, 0.06, 0.28);
      if (i < n) {
        const [mx, mz] = at((i + 0.5) / n);
        for (const [y, hh] of [[0.36, 0.17], [0.76, 0.17]]) {
          const c = vary(pick(PAL.wood, r), r, 0.07);
          if (alongX) bx(g, c, mx, y, mz, step - 0.2, hh, 0.08); else bx(g, c, mx, y, mz, 0.08, hh, step - 0.2);
        }
      }
    }
  }
}

const leaf = (g, c, x, y, z, len, tiltX, tiltZ, w = 0.07) => cb(g, c, x, y, z, w, len, 0.03, tiltX, 0, tiltZ);

export function vegBed(g, p, r) {
  const w = p.w, d = p.d;
  bx(g, PAL.soil[0], p.x, 0.0, p.z, w, 0.16, d);
  // border boards
  for (const [bw, bd, ox, oz] of [[w + 0.2, 0.14, 0, -d / 2], [w + 0.2, 0.14, 0, d / 2], [0.14, d, -w / 2, 0], [0.14, d, w / 2, 0]])
    bx(g, vary(PAL.wood[1], r, 0.08), p.x + ox, 0, p.z + oz, bw, 0.28, bd);
  // furrows
  const cols = Math.max(3, Math.floor(w / 1.1)), rows = Math.max(3, Math.floor(d / 1.1));
  for (let i = 0; i < cols; i++) bx(g, vary(PAL.soilL, r, 0.08), p.x - w / 2 + (i + 0.5) * w / cols, 0.16, p.z, 0.12, 0.02, d - 0.3);
}

/** A shingled gable roof on a box of w × d (x × z), ridge along z, base at y. */
export function gableRoof(g, r, x, y, z, w, d, rise, tones, over = 0.3) {
  const a = Math.atan2(rise, w / 2 + over), L = Math.hypot(w / 2 + over, rise);
  for (const s of [-1, 1]) {
    cb(g, PAL.roofD, x + s * (w / 2 + over) / 2, y + rise / 2 - 0.05, z, L, 0.1, d + over, 0, 0, -s * a);
    const n = Math.ceil(L / 0.4);
    for (let i = 0; i < n; i++) {
      const sd = 0.2 + i * 0.4;
      let zz = z - (d + over) / 2;
      while (zz < z + (d + over) / 2 - 0.01) {
        const ww = Math.min(z + (d + over) / 2 - zz, 0.4 + r() * 0.35);
        cb(g, vary(pick(tones, r), r, 0.06), x + s * ((w / 2 + over) - Math.cos(a) * sd), y + Math.sin(a) * sd + 0.02, zz + ww / 2, 0.4, 0.1, ww - 0.03, 0, 0, -s * a);
        zz += ww;
      }
    }
  }
  cb(g, PAL.roofD, x, y + rise + 0.03, z, 0.28, 0.14, d + over + 0.05);
}

export function shed(g, p, r) {
  const w = p.w, d = p.d, h = 2.0;
  bx(g, PAL.stone[1], p.x, 0, p.z, w + 0.1, 0.2, d + 0.1);
  for (const [bw, bd, ox, oz] of [[w, 0.14, 0, -d / 2], [w, 0.14, 0, d / 2], [0.14, d, -w / 2, 0], [0.14, d, w / 2, 0]]) {
    bx(g, PAL.core, p.x + ox, 0.2, p.z + oz, bw, h, bd);
    const alongX = bd < bw;
    for (let i = 0; i < Math.round((alongX ? w : d) / 0.3); i++) {
      const u = -(alongX ? w : d) / 2 + (i + 0.5) * 0.3;
      const c = vary(pick(PAL.wood, r), r, 0.06);
      if (alongX) bx(g, c, p.x + u, 0.2, p.z + oz + Math.sign(oz) * 0.05, 0.27, h - (r() * 0.1), 0.06); else bx(g, c, p.x + ox + Math.sign(ox) * 0.05, 0.2, p.z + u, 0.06, h - r() * 0.1, 0.27);
    }
  }
  bx(g, 0x1b120c, p.x, 0.2, p.z + d / 2 + 0.06, 0.9, 1.55, 0.05); // the doorway (the door itself is the part `shed_door`)
  gableRoof(g, r, p.x, 2.2, p.z, w, d, 0.9, PAL.roof, 0.28);
}

export function crates(g, p, r) {
  bx(g, vary(PAL.wood[2], r, 0.05), p.x, 0, p.z, 0.95, 0.7, 0.8);
  for (let i = 0; i < 3; i++) bx(g, tint(PAL.woodD, 1.1), p.x, 0.08 + i * 0.2, p.z + 0.4, 0.97, 0.05, 0.03);
  bx(g, PAL.woodD, p.x - 0.46, 0, p.z + 0.4, 0.06, 0.7, 0.04);
  // watering can on top
  bx(g, 0x8fa0a8, p.x - 0.1, 0.7, p.z, 0.4, 0.3, 0.3); bx(g, 0x7a8a92, p.x + 0.17, 0.78, p.z, 0.3, 0.06, 0.06);
  cb(g, 0x7a8a92, p.x + 0.35, 0.95, p.z, 0.34, 0.05, 0.05, 0, 0, 0.6);
  bx(g, 0x7a8a92, p.x - 0.1, 1.0, p.z, 0.3, 0.05, 0.05);
  // shovel leaning on the shed side
  bx(g, PAL.woodD, p.x + 0.7, 0, p.z - 0.3, 0.06, 1.4, 0.06); bx(g, PAL.ironL, p.x + 0.7, 0, p.z - 0.3, 0.22, 0.26, 0.04);
}

export function coop(g, p, r) {
  const w = p.w, d = p.d, lift = 0.55;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(g, PAL.woodD, p.x + dx * (w / 2 - 0.15), 0, p.z + dz * (d / 2 - 0.15), 0.2, lift, 0.2);
  bx(g, PAL.wood[3], p.x, lift, p.z, w, 0.12, d);
  // body
  for (const [bw, bd, ox, oz] of [[w - 0.1, 0.12, 0, -d / 2 + 0.06], [w - 0.1, 0.12, 0, d / 2 - 0.06], [0.12, d - 0.1, -w / 2 + 0.06, 0], [0.12, d - 0.1, w / 2 - 0.06, 0]]) {
    bx(g, PAL.core, p.x + ox, lift + 0.12, p.z + oz, bw, 1.3, bd);
    const alongX = bd < bw;
    for (let i = 0; i < Math.round((alongX ? w : d) / 0.28); i++) {
      const u = -(alongX ? w : d) / 2 + 0.1 + (i + 0.5) * 0.28, c = vary(pick(PAL.plank, r), r, 0.06);
      if (alongX) bx(g, c, p.x + u, lift + 0.12, p.z + oz + Math.sign(oz) * 0.04, 0.25, 1.3, 0.05); else bx(g, c, p.x + ox + Math.sign(ox) * 0.04, lift + 0.12, p.z + u, 0.05, 1.3, 0.25);
    }
  }
  // hatch on the +x side (facing the player's path) with ramp, nest box on the -x side
  bx(g, 0x2a1c12, p.x + w / 2 + 0.01, lift + 0.2, p.z, 0.03, 0.6, 0.55);
  bx(g, PAL.woodD, p.x + w / 2 + 0.03, lift + 0.2, p.z - 0.31, 0.05, 0.64, 0.07); bx(g, PAL.woodD, p.x + w / 2 + 0.03, lift + 0.2, p.z + 0.31, 0.05, 0.64, 0.07);
  cb(g, PAL.wood[2], p.x + w / 2 + 0.7, lift / 2 - 0.02, p.z, 1.3, 0.07, 0.5, 0, 0, 0.42);
  for (let i = 0; i < 4; i++) cb(g, PAL.woodD, p.x + w / 2 + 0.25 + i * 0.28, lift - 0.12 - i * 0.12, p.z, 0.05, 0.05, 0.5, 0, 0, 0.42);
  bx(g, PAL.wood[0], p.x - w / 2 - 0.3, lift + 0.15, p.z, 0.4, 0.45, 0.8);
  bx(g, 0xe8c95a, p.x - w / 2 - 0.3, lift + 0.55, p.z, 0.36, 0.05, 0.7);
  // roof
  gableRoof(g, r, p.x, lift + 1.42, p.z, w, d, 0.85, [0xb06a34, 0xa65f2c, 0xbd7a42], 0.32);
  bx(g, 0xe8d6a0, p.x + w / 2 + 0.01, lift + 1.1, p.z, 0.03, 0.18, 0.45);
}

export function hay(g, p, r) {
  for (const [dx, dz, y] of [[0, 0, 0], [0.55, 0.1, 0], [0.25, 0.05, 0.38]]) {
    bx(g, vary(0xe4c45a, r, 0.07), p.x + dx, y, p.z + dz, 0.5, 0.38, 0.8);
    bx(g, PAL.woodD, p.x + dx, y + 0.05, p.z + dz, 0.52, 0.03, 0.04); bx(g, PAL.woodD, p.x + dx, y + 0.28, p.z + dz, 0.52, 0.03, 0.04);
  }
}

export function bench(g, p, r) {
  // faces +x after rot 0: back at -x
  bx(g, vary(PAL.wood[0], r, 0.05), 0, 0.46, 0, 0.62, 0.1, 2.0);
  for (const y of [0.74, 0.96]) bx(g, vary(PAL.wood[2], r, 0.05), -0.28, y, 0, 0.08, 0.18, 2.0);
  for (const z of [-0.85, 0.85]) { bx(g, PAL.woodD, 0, 0, z, 0.5, 0.46, 0.12); bx(g, PAL.woodD, -0.28, 0.46, z, 0.1, 0.7, 0.12); }
  for (let i = 0; i < 4; i++) bx(g, tint(PAL.wood[1], 0.9), 0.05, 0.56, -0.75 + i * 0.5, 0.52, 0.02, 0.02);
}

export function birdhouse(g, p, r) {
  bx(g, PAL.woodD, p.x, 0, p.z, 0.12, 1.5, 0.12);
  bx(g, 0xd9a15c, p.x, 1.5, p.z, 0.42, 0.4, 0.42);
  bx(g, 0x2a1c12, p.x + 0.215, 1.62, p.z, 0.03, 0.14, 0.14);
  gableRoof(g, r, p.x, 1.9, p.z, 0.42, 0.42, 0.26, [0xc9453a, 0xb83c32], 0.1);
}

/** Blocky fruit tree: a stepped trunk with root flare, a crown of leaf cubes with lighter tops and fruit. */
export function tree(g, p, r, ctx = { fruits: [] }) {
  if (p.variant === 'pine') return pine(g, p, r);
  const v = p.variant, fruit = v === 'apple' || v === 'lemon' || v === 'orange';
  const rr = rng(Math.floor(p.x * 13 + p.z * 7) + 41), T = PAL.trunk, dn = ctx.density || 1;
  // a thick trunk with a root flare, clear of the crown
  bx(g, tint(T, 0.9), p.x, 0, p.z, 1.5, 0.4, 1.5);
  bx(g, T, p.x, 0.35, p.z, 1.15, 1.6, 1.15);
  bx(g, tint(T, 1.1), p.x, 1.9, p.z, 0.95, 1.5, 0.95);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) bx(g, tint(T, 0.85), p.x + dx * 0.68, 0, p.z + dz * 0.68, dx ? 0.4 : 0.7, 0.7, dz ? 0.4 : 0.7);
  // the crown: one big stepped block, a smaller one on top and smaller blocks stuck to its sides (darker olive)
  const base = v === 'orange' ? [0x5f9a3c, 0x588f38, 0x69a443] : v === 'plain' ? [0x5a9438, 0x538c35, 0x649e40] : [0x5f9b3d, 0x568f37, 0x6aa544];
  const blocks = [[0, 4.75, 0, 3.6, 2.7], [0.1, 6.55, 0, 2.5, 1.3], [-2.2, 4.4, 0.3, 1.5, 1.4], [2.2, 4.9, -0.3, 1.5, 1.5], [0.3, 4.2, 2.2, 1.4, 1.3], [-0.2, 5.0, -2.2, 1.4, 1.4], [-1.2, 6.2, 1.5, 1.0, 1.0], [1.3, 6.1, -1.3, 1.0, 1.0]];
  for (const [dx, y, dz, w, h] of blocks) {
    const c = vary(pick(base, rr), rr, 0.06);
    bx(g, c, p.x + dx, y - h / 2, p.z + dz, w, h, w);
    bx(g, tint(c, 1.14), p.x + dx, y + h / 2 - 0.03, p.z + dz, w - 0.05, 0.04, w - 0.05);   // lit top
    bx(g, tint(c, 0.88), p.x + dx, y - h / 2, p.z + dz, w + 0.02, 0.1, w + 0.02);          // shade under
    const cast0 = flags.cast; flags.cast = false;
    for (let i = 0, n = Math.round(3 * dn); i < n; i++) {
      const s = rr() < 0.5 ? -1 : 1, a = rr() * (w - 0.5) - (w - 0.5) / 2, b = (rr() - 0.5) * (h - 0.3), pc = rr() < 0.5 ? tint(c, 0.84) : tint(c, 1.18), ps = 0.35 + rr() * 0.3;
      if (rr() < 0.5) bx(g, pc, p.x + dx + s * (w / 2 + 0.005), y + b - ps / 2, p.z + dz + a, 0.03, ps, ps); else bx(g, pc, p.x + dx + a, y + b - ps / 2, p.z + dz + s * (w / 2 + 0.005), ps, ps, 0.03);
    }
    if (fruit && w > 1.2) for (let i = 0; i < 3; i++) { // the fruit is picked, so it is not baked: crops.js draws it where the tree says
      const s = rr() < 0.5 ? -1 : 1, a = rr() * (w - 0.6) - (w - 0.6) / 2, b = (rr() - 0.5) * (h - 0.5), fs = 0.34;
      if (rr() < 0.5) ctx.fruits.push({ piece: p.id, x: p.x + dx + s * (w / 2 + 0.12), y: y + b - fs / 2, z: p.z + dz + a });
      else ctx.fruits.push({ piece: p.id, x: p.x + dx + a, y: y + b - fs / 2, z: p.z + dz + s * (w / 2 + 0.12) });
    }
    flags.cast = cast0;
  }
}

export function bush(g, p, r) {
  const rr = rng(Math.floor(p.x * 17 + p.z * 5) + 3);
  const berry = rr() < 0.5 ? 0xb32d5c : 0xc9304a;
  for (const [dx, dz, s, y] of [[0, 0, 1.3, 0], [0.7, 0.2, 0.9, 0], [-0.6, 0.3, 1.0, 0], [0.1, -0.5, 0.8, 0.5]]) {
    const c = vary(pick([0x3f8a3a, 0x357d33, 0x4a9a42], rr), rr, 0.07);
    bx(g, c, p.x + dx, y, p.z + dz, s, s * 0.8, s);
    bx(g, tint(c, 1.15), p.x + dx, y + s * 0.8 - 0.02, p.z + dz, s - 0.05, 0.04, s - 0.05);
    for (let i = 0; i < 4; i++) { const a = rr() * 6.28; bx(g, berry, p.x + dx + Math.cos(a) * (s / 2 + 0.02), y + 0.1 + rr() * s * 0.5, p.z + dz + Math.sin(a) * (s / 2 + 0.02), 0.13, 0.13, 0.13); }
  }
}

export function sunflowers(g, p, r) {
  bx(g, PAL.soil[0], p.x, 0, p.z, 2.4, 0.08, 0.9);
  for (const [dx, h] of [[-0.6, 1.3], [0.2, 1.5], [0.9, 1.2]]) {
    const x = p.x + dx, z = p.z + (dx * 0.2);
    bx(g, 0x4c8a36, x, 0.05, z, 0.07, h, 0.07);
    bx(g, 0x4c8a36, x + 0.15, 0.4, z, 0.3, 0.05, 0.14); bx(g, 0x5c9a42, x - 0.15, 0.6, z, 0.3, 0.05, 0.14);
    bx(g, 0xf5c21b, x + 0.06, h - 0.2, z, 0.04, 0.5, 0.5); bx(g, 0xf5c21b, x + 0.06, h - 0.1, z, 0.04, 0.7, 0.3); bx(g, 0xf5c21b, x + 0.06, h - 0.3, z, 0.04, 0.3, 0.7);
    bx(g, 0x6b3c1c, x + 0.1, h - 0.14, z, 0.05, 0.28, 0.28);
  }
}

export function flowers(g, p, r) {
  const rr = rng(Math.floor(p.x * 5 + p.z * 11) + 8);
  for (let i = 0; i < 5; i++) {
    const x = p.x + (rr() - 0.5) * 1.4, z = p.z + (rr() - 0.5) * 1.0;
    if (p.variant === 'tulip') {
      const c = pick([0xd8362e, 0xf2b81c, 0xe86e8f, 0xe8502e], rr), h = 0.45 + rr() * 0.15;
      bx(g, 0x4c8a36, x, 0, z, 0.05, h, 0.05); bx(g, 0x5c9a42, x + 0.07, 0, z, 0.1, 0.3, 0.03);
      bx(g, c, x, h - 0.02, z, 0.17, 0.2, 0.17); bx(g, tint(c, 1.2), x, h + 0.16, z, 0.1, 0.06, 0.1);
    } else {
      const h = 0.3 + rr() * 0.12;
      bx(g, 0x4c8a36, x, 0, z, 0.04, h, 0.04);
      bx(g, 0xfaf6ea, x, h, z, 0.22, 0.04, 0.07); bx(g, 0xfaf6ea, x, h, z, 0.07, 0.04, 0.22); bx(g, 0xf5c21b, x, h + 0.01, z, 0.1, 0.05, 0.1);
    }
  }
}

export function logs(g, p, r) {
  const c = vary(0x8a5a30, r, 0.05);
  for (const [dx, y, dz] of [[0, 0, -0.3], [0, 0, 0.1], [0, 0, 0.5], [0, 0.32, -0.1], [0, 0.32, 0.3], [0, 0.62, 0.1]]) {
    bx(g, vary(pick(PAL.wood, r), r, 0.08), p.x + dx, y, p.z + dz, 0.55, 0.3, 0.36);
    bx(g, 0xe2b778, p.x + dx + 0.28, y + 0.03, p.z + dz, 0.02, 0.24, 0.3);
  }
  bx(g, PAL.woodD, p.x - 0.3, 0, p.z - 0.55, 0.08, 0.7, 0.08); bx(g, PAL.woodD, p.x - 0.3, 0, p.z + 0.85, 0.08, 0.7, 0.08);
}

export function lamp(g, p, r, wl) {
  bx(g, PAL.woodD, p.x, 0, p.z, 0.22, 2.7, 0.22);
  bx(g, PAL.stone[1], p.x, 0, p.z, 0.5, 0.25, 0.5);
  bx(g, PAL.woodD, p.x + 0.4, 2.55, p.z, 0.9, 0.12, 0.12); cb(g, PAL.woodD, p.x + 0.2, 2.35, p.z, 0.7, 0.08, 0.08, 0, 0, 0.7);
  const lx = p.x + 0.78;
  bx(g, PAL.iron, lx, 2.5, p.z, 0.04, 0.16, 0.04);
  bx(g, PAL.iron, lx, 2.0, p.z, 0.3, 0.06, 0.3); bx(g, PAL.iron, lx, 2.38, p.z, 0.32, 0.07, 0.32);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(g, PAL.iron, lx + dx * 0.13, 2.0, p.z + dz * 0.13, 0.04, 0.42, 0.04);
  return { glow: { x: lx, y: 2.04, z: p.z, size: [0.2, 0.34, 0.2] } };
}

/** A stone well: ring of blocks, a post frame with a small shingled roof, a crank, a rope and a bucket. */
export function well(g, p, r) {
  const R = 1.0;
  const n = 12;
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < n; i++) {
    const a = (i + (layer % 2) * 0.5) / n * Math.PI * 2;
    const c = vary(pick(PAL.stone, r), r, 0.07);
    const m = bx(g, c, p.x + Math.cos(a) * R * 0.85, layer * 0.3, p.z + Math.sin(a) * R * 0.85, 0.62, 0.29, 0.5, -a + Math.PI / 2);
  }
  bx(g, 0x1c3550, p.x, 0.05, p.z, 1.1, 0.5, 1.1);
  waterBox(1.0, 0.05, 1.0, p.x, 0.55, p.z, g);
  for (const s of [-1, 1]) { bx(g, PAL.woodD, p.x + s * 0.85, 0.85, p.z, 0.16, 1.6, 0.16); }
  bx(g, PAL.wood[1], p.x, 1.95, p.z, 2.0, 0.14, 0.2);
  // roof: two shingled slopes along x meeting in a ridge; every slab tilted about x so its slant runs eave -> ridge
  {
    const eaveZ = 1.2, eaveY = 2.0, rise = 0.95, a = Math.atan2(rise, eaveZ), L = Math.hypot(eaveZ, rise);
    for (const s2 of [-1, 1]) {
      const at = d => ({ z: p.z + s2 * (eaveZ - Math.cos(a) * d), y: eaveY + Math.sin(a) * d });
      const m = at(L / 2);
      cb(g, PAL.roofD, p.x, m.y - 0.04, m.z, 2.4, 0.09, L + 0.05, s2 * a, 0, 0);
      for (let i = 0; i < 4; i++) { const q = at(0.12 + i * (L - 0.15) / 3); cb(g, vary(pick(PAL.roof, r), r, 0.06), p.x, q.y + 0.02, q.z, 2.4, 0.07, 0.42, s2 * a, 0, 0); }
    }
    bx(g, PAL.roofD, p.x, eaveY + rise - 0.02, p.z, 2.5, 0.12, 0.26);
    for (const s2 of [-1, 1]) bx(g, PAL.woodD, p.x + s2 * 1.05, 1.9, p.z, 0.12, 0.1, 2.3);
  }
}

export function bridge(g, p, r) {
  const L = p.len, W = p.w, arch = 0.55;
  const ys = x => arch * (1 - (x / (L / 2)) ** 2);
  const n = Math.round(L / 0.45);
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (i + 0.5) * L / n, y = ys(x);
    bx(g, vary(pick(PAL.plank, r), r, 0.06), p.x + x, y - 0.02, p.z, L / n - 0.04, 0.12, W);
  }
  // beams under, side rails with arched top
  for (const s of [-1, 1]) {
    const z = p.z + s * (W / 2 - 0.08);
    for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * L / n; bx(g, PAL.woodD, p.x + x, ys(x) - 0.2, z, L / n + 0.02, 0.2, 0.14); }
    for (let i = 0; i <= 8; i++) {
      const x = -L / 2 + 0.3 + (L - 0.6) * i / 8, y = ys(x);
      bx(g, PAL.woodD, p.x + x, y + 0.08, z, 0.14, 0.95, 0.14);
    }
    for (let i = 0; i < 16; i++) {
      const x0 = -L / 2 + 0.3 + (L - 0.6) * i / 16, x1 = -L / 2 + 0.3 + (L - 0.6) * (i + 1) / 16, y0 = ys(x0) + 0.95, y1 = ys(x1) + 0.95;
      cb(g, vary(PAL.wood[2], r, 0.06), p.x + (x0 + x1) / 2, (y0 + y1) / 2 + 0.07, z, Math.hypot(x1 - x0, y1 - y0) + 0.04, 0.12, 0.16, 0, 0, Math.atan2(y1 - y0, x1 - x0));
      cb(g, vary(PAL.wood[1], r, 0.06), p.x + (x0 + x1) / 2, (y0 + y1) / 2 - 0.34, z, Math.hypot(x1 - x0, y1 - y0) + 0.04, 0.09, 0.1, 0, 0, Math.atan2(y1 - y0, x1 - x0));
    }
  }
  // abutments
  for (const s of [-1, 1]) bx(g, PAL.stone[1], p.x + s * (L / 2 - 0.05), -0.12, p.z, 0.5, 0.2, W + 0.2);
}

/** Flat stepping stones in the ford and a few flagstones on the bank. */
export function stones(g, p, r) {
  for (const [x, z] of p.list) {
    const w = 0.9 + r() * 0.5, d = 0.8 + r() * 0.4, c = vary(pick(PAL.stone, r), r, 0.06);
    bx(g, c, x, -0.02, z, w, 0.06 + r() * 0.03, d);
    bx(g, tint(c, 1.1), x, 0.05, z, w - 0.1, 0.01, d - 0.1);
  }
}

/** A rabbit hutch on legs: a plank house with a dark doorway, a wire-mesh front, a shingled roof and a ramp. Faces +z. */
export function hutch(g, p, r) {
  const w = p.w, d = p.d, leg = 0.55, h = 0.95, fz = p.z + d / 2 - 0.06;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, PAL.woodD, p.x + sx * (w / 2 - 0.1), 0, p.z + sz * (d / 2 - 0.1), 0.16, leg, 0.16);
  bx(g, PAL.wood[1], p.x, leg - 0.1, p.z, w, 0.12, d);
  for (const [bw, bd, ox, oz] of [[w, 0.12, 0, -d / 2 + 0.06], [0.12, d, -w / 2 + 0.06, 0], [0.12, d, w / 2 - 0.06, 0]]) {
    const alongX = bd < bw, n = Math.round((alongX ? w : d) / 0.3);
    for (let i = 0; i < n; i++) { const u = -(alongX ? w : d) / 2 + (i + 0.5) * (alongX ? w : d) / n; bx(g, vary(PAL.plank[i % 4], r, 0.04), p.x + ox + (alongX ? u : 0), leg + 0.02, p.z + oz + (alongX ? 0 : u), alongX ? (w / n) - 0.02 : bw, h, alongX ? bd : (d / n) - 0.02); }
  }
  // front: planks and a doorway on the left, wire mesh on the right
  for (let i = 0; i < 3; i++) bx(g, vary(PAL.plank[(i + 1) % 4], r, 0.04), p.x - w / 2 + 0.13 + i * 0.27, leg + 0.02, fz, 0.25, h, 0.07);
  bx(g, 0x2c1d14, p.x - w / 2 + 0.55, leg + 0.02, fz + 0.02, 0.4, 0.55, 0.07);
  for (let i = 0; i < 7; i++) bx(g, PAL.iron, p.x + 0.12 + i * (w / 2 - 0.3) / 6, leg + 0.04, fz + 0.01, 0.025, h - 0.04, 0.04);
  for (const y of [0.3, 0.62]) bx(g, PAL.iron, p.x + w / 4 - 0.03, leg + y, fz + 0.01, w / 2 - 0.2, 0.025, 0.04);
  bx(g, PAL.woodD, p.x + 0.04, leg + 0.02, fz, 0.06, h, 0.08);
  gableRoof(g, r, p.x, leg + h, p.z, w, d, 0.6, PAL.roof, 0.2);
  // a ramp down from the doorway, a heap of hay and a carrot on the roof's sign
  cb(g, PAL.wood[2], p.x - w / 2 + 0.55, leg / 2 + 0.1, fz + 0.5, 0.4, 0.05, 0.9, -0.55, 0, 0);
  for (let i = 0; i < 4; i++) bx(g, vary(0xe6c85a, r, 0.06), p.x + w / 2 - 0.5 + (r() - 0.5) * 0.4, 0, fz + 0.45 + (r() - 0.5) * 0.3, 0.28, 0.1 + i * 0.03, 0.2, r() * 3);
  bx(g, 0xf3ead2, p.x, leg + h * 0.72, fz + 0.06, 0.3, 0.2, 0.03); bx(g, 0xf08a2a, p.x, leg + h * 0.72 + 0.03, fz + 0.08, 0.08, 0.14, 0.02);
}

/** A rocking chair facing +x: seat, back, arms and two curved runners. */
export function rocker(g, p, r) {
  const x = p.x, z = p.z, w = vary(PAL.wood[2], r, 0.04);
  for (const s of [-1, 1]) {
    const zz = z + s * 0.32;
    bx(g, tint(PAL.wood[1], 0.9), x, 0.0, zz, 0.9, 0.05, 0.06);
    cb(g, tint(PAL.wood[1], 0.9), x - 0.45, 0.1, zz, 0.2, 0.05, 0.06, 0, 0, -0.5); cb(g, tint(PAL.wood[1], 0.9), x + 0.45, 0.1, zz, 0.2, 0.05, 0.06, 0, 0, 0.5);
    bx(g, PAL.woodD, x + 0.25, 0.05, zz, 0.06, 0.4, 0.06); bx(g, PAL.woodD, x - 0.25, 0.05, zz, 0.06, 0.4, 0.06);
    bx(g, w, x + 0.1, 0.62, zz, 0.5, 0.05, 0.06); bx(g, PAL.woodD, x + 0.28, 0.45, zz, 0.06, 0.2, 0.06);
    bx(g, PAL.woodD, x - 0.27, 0.45, zz, 0.06, 0.9, 0.06);
  }
  bx(g, w, x, 0.44, z, 0.62, 0.07, 0.66);
  cb(g, vary(PAL.plank[2], r, 0.04), x - 0.34, 0.95, z, 0.06, 0.62, 0.6, 0, 0, 0.18);
  for (const dz of [-0.2, 0, 0.2]) cb(g, PAL.woodD, x - 0.3, 0.9, z + dz, 0.05, 0.5, 0.04, 0, 0, 0.18);
  bx(g, 0xc8553d, x, 0.5, z, 0.5, 0.05, 0.54); // a red cushion
}

/** A few grey pebbles and a flat rock. */
export function pebbles(g, p, r) {
  for (let i = 0; i < 4; i++) { const s = 0.18 + r() * 0.22; bx(g, vary(pick(PAL.stone, r), r, 0.08), p.x + (r() - 0.5) * 0.9, 0, p.z + (r() - 0.5) * 0.7, s, s * 0.6, s * 0.8, r() * 3); }
}

/** A clump of tall grass: leaning blades in two greens. */
export function clump(g, p, r) {
  const n = 4 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = r() * 0.28, h = 0.4 + r() * 0.45;
    cb(g, vary(pick([0x6fa63e, 0x7db548, 0x5e9a38], r), r, 0.06), p.x + Math.cos(a) * d, h / 2, p.z + Math.sin(a) * d, 0.06, h, 0.05, Math.cos(a) * 0.25, a, Math.sin(a) * 0.25);
  }
  if (r() < 0.35) for (let k = 0; k < 2; k++) { const a = r() * 6.28, h = 0.7 + r() * 0.2; bx(g, 0xe8d8a0, p.x + Math.cos(a) * 0.15, h, p.z + Math.sin(a) * 0.15, 0.06, 0.16, 0.06); }
}
/** A cluster of wildflowers of one colour. */
export function bouquet(g, p, r) {
  const c = pick([0xf5c21b, 0xe86e8f, 0xfaf6ea, 0xb48ad8, 0xe8604a, 0x6aa6e0], r);
  for (let i = 0; i < 4; i++) {
    const x = p.x + (r() - 0.5) * 0.7, z = p.z + (r() - 0.5) * 0.7, h = 0.2 + r() * 0.2;
    bx(g, 0x4c8a36, x, 0, z, 0.03, h, 0.03); bx(g, c, x, h, z, 0.13, 0.04, 0.05); bx(g, c, x, h, z, 0.05, 0.04, 0.13); bx(g, 0xf5c21b, x, h + 0.02, z, 0.05, 0.03, 0.05);
  }
}
export function barrel(g, p, r) {
  const c = vary(PAL.wood[1], r, 0.06);
  bx(g, c, p.x, 0, p.z, 0.62, 0.78, 0.62); bx(g, tint(c, 1.1), p.x, 0.0, p.z, 0.66, 0.74, 0.5); bx(g, tint(c, 1.1), p.x, 0.0, p.z, 0.5, 0.74, 0.66);
  for (const y of [0.12, 0.55]) bx(g, PAL.iron, p.x, y, p.z, 0.68, 0.07, 0.68);
  bx(g, tint(c, 0.8), p.x, 0.78, p.z, 0.5, 0.03, 0.5);
}
export function bucket(g, p, r) {
  bx(g, 0x8d6a3c, p.x, 0, p.z, 0.36, 0.34, 0.36); bx(g, PAL.iron, p.x, 0.08, p.z, 0.38, 0.05, 0.38); bx(g, PAL.iron, p.x, 0.26, p.z, 0.38, 0.05, 0.38);
  bx(g, 0x5a8cb8, p.x, 0.33, p.z, 0.28, 0.02, 0.28); cb(g, PAL.iron, p.x, 0.5, p.z, 0.04, 0.04, 0.34, 0, 0, 0);
}
export function can(g, p, r) {
  bx(g, 0x8fa0a8, p.x, 0, p.z, 0.4, 0.3, 0.3); bx(g, 0x7a8a92, p.x + 0.26, 0.1, p.z, 0.3, 0.06, 0.06); cb(g, 0x7a8a92, p.x + 0.4, 0.28, p.z, 0.3, 0.05, 0.05, 0, 0, 0.6); bx(g, 0x7a8a92, p.x, 0.3, p.z, 0.3, 0.05, 0.05);
}
export function crateSmall(g, p, r) {
  const c = vary(PAL.wood[2], r, 0.06);
  bx(g, c, p.x, 0, p.z, 0.7, 0.55, 0.6); for (const y of [0.05, 0.25, 0.42]) bx(g, tint(PAL.woodD, 1.1), p.x, y, p.z + 0.31, 0.72, 0.05, 0.03);
  if (r() < 0.6) { bx(g, 0xd8362e, p.x - 0.12, 0.55, p.z, 0.2, 0.2, 0.2); bx(g, 0xe0902f, p.x + 0.14, 0.55, p.z + 0.05, 0.2, 0.2, 0.2); }
}


/* ── Pieces for the animals' corner and the yard's everyday things (doghouse, cat bed, trough, water bowl, mailbox,
 *    woodpile, flower box). Sized to the game's people (1.8 m) and the old pieces next to them; static, so baked. ── */

const SHINGLE_RED = [0xc9453a, 0xb83c32, 0xc24a3c]; // the birdhouse's red roof

/** A dog's kennel facing +z (as the hutch does): plank walls on a low skirt, a red shingled gable over the door end, a dark doorway and a bone over it. */
export function doghouse(g, p, r) {
  const x = p.x, z = p.z, w = 1.1, d = 1.3, h = 0.8, y0 = 0.1, rise = 0.55, over = 0.16;
  bx(g, PAL.woodD, x, 0, z, w + 0.12, y0, d + 0.12);
  bx(g, PAL.core, x, y0, z, w - 0.08, h, d - 0.08);
  // planks: four across the front and back, three along each side
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) bx(g, vary(PAL.plank[i % 4], r, 0.04), x - w / 2 + (i + 0.5) * w / 4, y0, z + s * (d / 2 - 0.03), w / 4 - 0.02, h, 0.06);
    for (let i = 0; i < 3; i++) bx(g, vary(PAL.plank[(i + 2) % 4], r, 0.04), x + s * (w / 2 - 0.03), y0, z - d / 2 + 0.06 + (i + 0.5) * (d - 0.12) / 3, 0.06, h, (d - 0.12) / 3 - 0.02);
    // the gable triangle at each end, three stepped boards under the roof
    for (let k = 0; k < 3; k++) bx(g, vary(PAL.plank[k % 4], r, 0.04), x, y0 + h + k * rise / 3, z + s * (d / 2 - 0.03), Math.min(w, 2 * (w / 2 + over) * (1 - (k + 0.75) / 3)), rise / 3, 0.06);
  }
  // doorway with a frame, a little arch on top
  const fz = z + d / 2 + 0.01;
  bx(g, 0x2a1c12, x, y0, fz, 0.46, 0.5, 0.04); bx(g, 0x2a1c12, x, y0 + 0.5, fz, 0.3, 0.08, 0.04);
  for (const s of [-1, 1]) bx(g, PAL.woodD, x + s * 0.27, y0, fz + 0.01, 0.07, 0.56, 0.05);
  bx(g, PAL.woodD, x, y0 + 0.56, fz + 0.01, 0.4, 0.07, 0.05);
  // a bone on the gable
  bx(g, PAL.cream, x, y0 + h + 0.12, fz, 0.22, 0.05, 0.03);
  for (const s of [-1, 1]) bx(g, PAL.cream, x + s * 0.12, y0 + h + 0.1, fz, 0.06, 0.09, 0.03);
  gableRoof(g, r, x, y0 + h, z, w, d, rise, SHINGLE_RED, over);
}

/** A wicker cat bed with a red checked cushion and a handle at each end (long side along z). */
export function catBed(g, p, r) {
  const x = p.x, z = p.z, w = 0.62, d = 0.82, h = 0.22, wick = vary(0xc89a5a, r, 0.04);
  bx(g, tint(wick, 0.85), x, 0, z, w - 0.04, 0.05, d - 0.04);
  for (const s of [-1, 1]) {
    bx(g, wick, x + s * (w / 2 - 0.035), 0.02, z, 0.07, h, d);
    bx(g, tint(wick, 1.06), x, 0.02, z + s * (d / 2 - 0.035), w - 0.14, h, 0.07);
    // handle: two posts and a bar over the end
    for (const k of [-1, 1]) bx(g, wick, x + k * 0.14, 0.02 + h, z + s * (d / 2 - 0.035), 0.05, 0.1, 0.05);
    bx(g, tint(wick, 1.1), x, 0.12 + h, z + s * (d / 2 - 0.035), 0.33, 0.05, 0.06);
  }
  bx(g, tint(wick, 0.78), x, 0.1, z, w + 0.012, 0.05, d + 0.012); // the woven band round it
  bx(g, 0xc8553d, x, 0.05, z, w - 0.14, 0.15, d - 0.14);
  for (const s of [-1, 1]) {
    bx(g, PAL.cream, x + s * 0.1, 0.2, z, 0.05, 0.012, d - 0.15);
    bx(g, PAL.cream, x, 0.202, z + s * 0.14, w - 0.15, 0.012, 0.05);
  }
}

/** A feeding trough for the hens and the pigs: a slanted plank box of grain on splayed legs, long side along z. */
export function trough(g, p, r) {
  const x = p.x, z = p.z, L = 1.7, W = 0.6, y0 = 0.3, h = 0.3;
  for (const s of [-1, 1]) {
    const zz = z + s * (L / 2 - 0.18);
    for (const k of [-1, 1]) cb(g, PAL.woodD, x + k * 0.14, y0 / 2, zz, 0.09, y0 + 0.08, 0.09, 0, 0, k * 0.4);
  }
  bx(g, PAL.woodD, x, 0.12, z, 0.06, 0.07, L - 0.3); // the stretcher between the legs
  bx(g, vary(PAL.wood[1], r, 0.05), x, y0, z, W * 0.6, 0.07, L - 0.08);
  for (const s of [-1, 1]) cb(g, vary(PAL.wood[s > 0 ? 2 : 0], r, 0.05), x + s * W * 0.38, y0 + h / 2 + 0.03, z, 0.07, h + 0.08, L, 0, 0, -s * 0.38);
  for (const s of [-1, 1]) bx(g, PAL.woodD, x, y0, z + s * (L / 2 - 0.02), W + 0.04, h + 0.06, 0.07);
  // grain heaped in it
  bx(g, vary(0xe4c45a, r, 0.04), x, y0 + 0.06, z, W * 0.72, h - 0.08, L - 0.14);
  for (let i = 0; i < 3; i++) bx(g, vary(0xe8cc66, r, 0.06), x + (r() - 0.5) * 0.12, y0 + h - 0.04, z - 0.5 + i * 0.5, 0.26, 0.05, 0.34, r() * 0.6);
}

/** A blue tin water bowl for the pets: four walls with a lighter lip round a pool of water. */
export function waterBowl(g, p, r) {
  const x = p.x, z = p.z, w = 0.6, d = 0.44, h = 0.2, c = 0x4f7ea6;
  bx(g, tint(c, 0.85), x, 0, z, w - 0.06, 0.04, d - 0.06);
  for (const s of [-1, 1]) {
    bx(g, c, x + s * (w / 2 - 0.025), 0.03, z, 0.05, h, d);
    bx(g, tint(c, 1.06), x, 0.03, z + s * (d / 2 - 0.025), w - 0.1, h, 0.05);
    bx(g, tint(c, 1.22), x + s * (w / 2 - 0.025), 0.03 + h, z, 0.08, 0.03, d + 0.02);
    bx(g, tint(c, 1.22), x, 0.03 + h, z + s * (d / 2 - 0.025), w - 0.06, 0.03, 0.08);
  }
  bx(g, PAL.water, x, 0.03, z, w - 0.1, h - 0.05, d - 0.1);
  bx(g, 0x7fb8d8, x + 0.08, 0.03 + h - 0.05, z - 0.05, 0.14, 0.006, 0.05);
}

/** A wooden mailbox on a post, its door facing +x and a red flag on its +z side. */
export function mailbox(g, p, r) {
  const x = p.x, z = p.z, c = vary(PAL.wood[2], r, 0.04), y = 1.0;
  bx(g, PAL.stone[1], x, 0, z, 0.34, 0.12, 0.34);
  bx(g, PAL.woodD, x, 0, z, 0.12, y, 0.12);
  cb(g, PAL.woodD, x - 0.12, y - 0.12, z, 0.05, 0.3, 0.05, 0, 0, 0.75);
  bx(g, PAL.wood[1], x, y - 0.03, z, 0.6, 0.04, 0.22);
  // the box, its top stepped like a rounded roof
  bx(g, c, x, y, z, 0.56, 0.24, 0.32); bx(g, tint(c, 1.07), x, y + 0.24, z, 0.56, 0.06, 0.25); bx(g, tint(c, 1.13), x, y + 0.3, z, 0.56, 0.035, 0.14);
  bx(g, tint(c, 0.86), x + 0.285, y + 0.02, z, 0.03, 0.27, 0.27); bx(g, PAL.iron, x + 0.305, y + 0.15, z, 0.03, 0.05, 0.05);
  bx(g, PAL.iron, x - 0.06, y + 0.06, z + 0.175, 0.03, 0.36, 0.03); bx(g, 0xd8362e, x + 0.04, y + 0.3, z + 0.175, 0.17, 0.11, 0.025);
}

/** Split firewood stacked in a low rack (cut ends toward +x), a chopping stump with an axe in it beside. */
export function woodpile(g, p, r, ctx = {}) {
  const x = p.x, z = p.z, dn = ctx.density || 1;
  for (const s of [-1, 1]) bx(g, PAL.woodD, x + s * 0.24, 0, z, 0.09, 0.08, 1.4);
  for (const s of [-1, 1]) for (const k of [-1, 1]) bx(g, PAL.woodD, x + k * 0.24, 0, z + s * 0.64, 0.08, 0.92, 0.08);
  [4, 3, 2].forEach((n, row) => {
    for (let i = 0; i < n; i++) {
      const zz = z + (i - (n - 1) / 2) * 0.29, y = 0.08 + row * 0.26, len = 0.66 + r() * 0.08;
      bx(g, vary(pick(PAL.wood, r), r, 0.08), x, y, zz, len, 0.25, 0.26);
      bx(g, vary(0xe2b778, r, 0.05), x + len / 2, y + 0.03, zz, 0.02, 0.19, 0.2);
    }
  });
  // the stump and its axe (the handle leans toward +x, the head sunk in the top)
  const sx = x + 0.15, sz = z + 1.08;
  bx(g, PAL.trunk, sx, 0, sz, 0.46, 0.38, 0.46); bx(g, 0xe2b778, sx, 0.38, sz, 0.4, 0.02, 0.4);
  cb(g, PAL.wood[2], sx + 0.12, 0.64, sz, 0.05, 0.5, 0.05, 0, 0, -0.5); cb(g, PAL.ironL, sx, 0.44, sz, 0.2, 0.1, 0.04, 0, 0, -0.5);
  if (dn > 0.6) for (const [dx, dz, ry] of [[0.55, 0.9, 0.5], [0.5, 1.4, -0.3]]) { // two split pieces left on the ground
    bx(g, vary(pick(PAL.wood, r), r, 0.08), x + dx, 0, z + dz, 0.5, 0.18, 0.2, ry);
  }
}

/** A raised plank planter of tulips and daisies (the flower pieces' own shapes), long side along z. */
export function flowerBox(g, p, r, ctx = {}) {
  const x = p.x, z = p.z, w = 0.52, d = 1.5, h = 0.42, top = 0.08 + h, dn = ctx.density || 1;
  for (const s of [-1, 1]) bx(g, PAL.woodD, x, 0, z + s * (d / 2 - 0.16), w + 0.08, 0.08, 0.12);
  for (const s of [-1, 1]) {
    bx(g, vary(PAL.wood[0], r, 0.05), x + s * (w / 2 - 0.03), 0.08, z, 0.06, h, d);
    bx(g, vary(PAL.wood[1], r, 0.05), x, 0.08, z + s * (d / 2 - 0.03), w - 0.12, h, 0.06);
    bx(g, tint(PAL.wood[2], 1.08), x + s * (w / 2 - 0.03), top, z, 0.09, 0.04, d + 0.04);
  }
  bx(g, PAL.soil[0], x, 0.1, z, w - 0.1, h - 0.03, d - 0.1);
  const n = dn > 0.6 ? 6 : 4;
  for (let i = 0; i < n; i++) {
    const zz = z - d / 2 + 0.2 + i * (d - 0.4) / (n - 1), xx = x + (i % 2 ? 0.08 : -0.08), y = top - 0.02;
    if (i % 2 === 0) {
      const c = [0xd8362e, 0xf2b81c, 0xe86e8f][(i / 2) % 3], hh = 0.42 + r() * 0.08;
      bx(g, 0x4c8a36, xx, y, zz, 0.04, hh, 0.04); bx(g, 0x5c9a42, xx + 0.06, y, zz, 0.09, 0.2, 0.03);
      bx(g, c, xx, y + hh - 0.02, zz, 0.14, 0.16, 0.14);
    } else {
      const hh = 0.3 + r() * 0.06;
      bx(g, 0x4c8a36, xx, y, zz, 0.04, hh, 0.04);
      bx(g, 0xfaf6ea, xx, y + hh, zz, 0.2, 0.04, 0.07); bx(g, 0xfaf6ea, xx, y + hh, zz, 0.07, 0.04, 0.2); bx(g, 0xf5c21b, xx, y + hh + 0.01, zz, 0.09, 0.05, 0.09);
    }
  }
}
