/**
 * The rest of the island around the yard: the hill with its pines and tree-house, the pond with jetty, boat, lilies and
 * reeds, the windmill with turning sails, the fields' tilled beds (their plants are crops.js), the beehive, scarecrow,
 * the roped plot, the gate with its sign. Same rules as pieces.js: `(g, p, r, ctx)`, heights from the slab's top; `ctx` = { H, density } (H: the unbaked root, for what moves or is instanced).
 */
import * as THREE from 'three';
import { kit, mergeParts, add, G } from '../../engine/kit.js';
import { t as tt } from '../../i18n.js';
import { bx, cb, rng, vary, tint, pick, PAL } from './paint.js';
import { gableRoof } from './pieces.js';

const WATER_TOP = -0.38;   // the pond's surface, from the slab's top

/**
 * A raised block of ground (the hill's terraces): a thick grass lip hanging over brown earth with darker bands, a jagged
 * outline (lumps of 0.3-0.45 m along every side, never past the solid line), boulders against the face and a sandy path
 * winding over the top (`p.path` = [x, z] points).
 */
export function terrace(g, p, r) {
  const [x1, z1, x2, z2] = p.rect, h = p.h, LIP = 0.2;
  const piece = (ax1, az1, ax2, az2) => {
    const w = ax2 - ax1, d = az2 - az1, cx = (ax1 + ax2) / 2, cz = (az1 + az2) / 2;
    bx(g, 0x9a683c, cx, 0, cz, w, h - LIP, d);
    bx(g, 0x835630, cx, h * 0.28, cz, w + 0.04, 0.12, d + 0.04); bx(g, 0xa8764a, cx, h * 0.6, cz, w + 0.04, 0.1, d + 0.04); // bands
    bx(g, PAL.grass[0], cx, h - LIP, cz, w + 0.16, LIP, d + 0.16); // the lip hangs over the earth
    bx(g, tint(PAL.grass[0], 1.1), cx, h - 0.03, cz, w - 0.2, 0.03, d - 0.2);
  };
  piece(x1 + 0.45, z1 + 0.45, x2 - 0.45, z2 - 0.45);
  for (const [fixed, from, to, horiz, sign] of [[z2, x1, x2, true, 1], [z1, x1, x2, true, -1], [x2, z1, z2, false, 1], [x1, z1, z2, false, -1]]) {
    for (let u = from + 0.45; u < to - 0.45 - 0.01;) {
      const len = Math.min(to - 0.45 - u, 1.4 + r() * 1.6), out = 0.1 + r() * 0.35;
      const a0 = fixed - sign * 0.5, b0 = fixed - sign * (0.45 - out), lo = Math.min(a0, b0), hi = Math.max(a0, b0); // lumps reach out to 0.1 m short of the edge at most
      if (horiz) piece(u, lo, u + len, hi); else piece(lo, u, hi, u + len);
      u += len;
    }
  }
  for (let i = 0; i < Math.round((x2 - x1 + z2 - z1) / 3); i++) {
    const side = r() < 0.5, x = side ? x1 + r() * (x2 - x1) : (r() < 0.5 ? x1 - 0.1 : x2 + 0.1), z = side ? (r() < 0.5 ? z1 - 0.1 : z2 + 0.1) : z1 + r() * (z2 - z1), s = 0.35 + r() * 0.45;
    bx(g, vary(pick(PAL.stone, r), r, 0.08), x, 0, z, s, s * 0.75, s * 0.9, r() * 3);
  }
  // the sandy path winding over the top
  const pts = p.path || [];
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, az] = pts[k], [bx_, bz] = pts[k + 1], n = Math.max(2, Math.ceil(Math.hypot(bx_ - ax, bz - az) / 0.9));
    for (let q = 0; q <= n; q++) {
      const x = ax + (bx_ - ax) * q / n, z = az + (bz - az) * q / n;
      bx(g, vary(pick(PAL.dirt, r), r, 0.02), x, h, z, 1.5, 0.02, 1.5);
    }
  }
}
/** Broad steps of worn earth (or of planks, `look: 'wood'`) up a ramp rect (the walking height is ground-height.js, tread by tread). */
export function stairs(g, p, r) {
  const [x1, z1, x2, z2] = p.rect, n = 6, dz = (z2 - z1) / n, dh = (p.h1 - p.h0) / n;
  for (let i = 0; i < n; i++) {
    const h = p.h0 + dh * (i + 1), z = p.dir < 0 ? z2 - (i + 0.5) * dz : z1 + (i + 0.5) * dz;
    if (p.look === 'wood') { bx(g, PAL.woodD, (x1 + x2) / 2, p.h0, z, x2 - x1 - 0.1, h - p.h0 - 0.08, dz - 0.01); bx(g, vary(pick(PAL.plank, r), r, 0.05), (x1 + x2) / 2, h - 0.08, z, x2 - x1, 0.08, dz + 0.04); continue; }
    bx(g, 0x9a683c, (x1 + x2) / 2, 0, z, x2 - x1, h, dz - 0.01);
    bx(g, vary(pick(PAL.dirt, r), r, 0.03), (x1 + x2) / 2, h - 0.03, z, x2 - x1 + 0.1, 0.05, dz + 0.02);
  }
}

/** A dark conifer: a visible trunk and four broad drooping tiers (a wide body, a darker skirt hanging below it). */
export function pine(g, p, r) {
  const rr = rng(Math.floor(p.x * 17 + p.z * 5) + 9);
  bx(g, PAL.trunk, p.x, 0, p.z, 0.7, 2.0, 0.7); bx(g, tint(PAL.trunk, 0.88), p.x, 0, p.z, 1.0, 0.35, 1.0);
  const tiers = [[4.2, 1.0, 1.7], [3.4, 1.0, 2.7], [2.6, 0.95, 3.6], [1.7, 0.9, 4.45], [0.9, 0.8, 5.25]];
  for (const [w, h, y] of tiers) {
    const c = vary(pick([0x356f40, 0x2f6639, 0x3b7a46], rr), rr, 0.05);
    bx(g, c, p.x, y + 0.25, p.z, w, h - 0.25, w);
    bx(g, tint(c, 0.82), p.x, y, p.z, w + 0.5, 0.3, w + 0.5);      // the drooping skirt
    bx(g, tint(c, 1.16), p.x, y + h - 0.03, p.z, w - 0.1, 0.04, w - 0.1);
  }
}

/**
 * The look-out: a plank deck on a closed timber base (nobody walks under it), railed all round but for the stairs' gap,
 * with a little hut on it. `deck` and `hut` are rects, `gap` the stairs' x-interval on the front edge, `h` the deck's height.
 */
export function treehouse(g, p, r) {
  const [x1, z1, x2, z2] = p.deck, h = p.h, [g1, g2] = p.gap;
  const plank = () => vary(pick(PAL.plank, r), r, 0.05);
  // the base: posts, boards between them, the dark behind
  bx(g, 0x3a2616, (x1 + x2) / 2, 0, (z1 + z2) / 2, x2 - x1 - 0.3, h - 0.1, z2 - z1 - 0.3);
  const nx = 5;
  for (let i = 0; i <= nx; i++) for (const z of [z1 + 0.13, z2 - 0.13]) bx(g, PAL.woodD, x1 + 0.13 + i * (x2 - x1 - 0.26) / nx, 0, z, 0.26, h - 0.06, 0.26);
  for (let k = 0; k < 4; k++) {
    const y = 0.06 + k * (h - 0.2) / 4, bh = (h - 0.2) / 4 - 0.06, c = () => vary(pick(PAL.wood, r), r, 0.06);
    for (const z of [z1 + 0.1, z2 - 0.1]) bx(g, c(), (x1 + x2) / 2, y, z, x2 - x1 - 0.2, bh, 0.1);
    for (const x of [x1 + 0.1, x2 - 0.1]) bx(g, c(), x, y, (z1 + z2) / 2, 0.1, bh, z2 - z1 - 0.2);
  }
  const n = Math.round((x2 - x1) / 0.45);
  for (let i = 0; i < n; i++) bx(g, plank(), x1 + (i + 0.5) * (x2 - x1) / n, h - 0.12, (z1 + z2) / 2, (x2 - x1) / n - 0.03, 0.12, z2 - z1 + 0.2);
  // the railing
  const rail = (ax, az, bx_, bz) => {
    const along = az === bz, len = Math.hypot(bx_ - ax, bz - az), m = Math.max(1, Math.round(len / 0.8));
    for (let i = 0; i <= m; i++) bx(g, PAL.wood[1], ax + (bx_ - ax) * i / m, h, az + (bz - az) * i / m, 0.1, 0.85, 0.1);
    for (const y of [0.4, 0.82]) bx(g, PAL.wood[2], (ax + bx_) / 2, h + y, (az + bz) / 2, along ? len + 0.14 : 0.1, 0.09, along ? 0.1 : len + 0.14);
  };
  const e = 0.06;
  rail(x1 + e, z2 - e, g1, z2 - e); rail(g2, z2 - e, x2 - e, z2 - e); rail(x1 + e, z1 + e, x2 - e, z1 + e); rail(x1 + e, z1 + e, x1 + e, z2 - e); rail(x2 - e, z1 + e, x2 - e, z2 - e);
  // the hut: planks, a doorway towards the deck, a window to the front, a steep shingled roof
  const [hx1, hz1, hx2, hz2] = p.hut, cx = (hx1 + hx2) / 2, cz = (hz1 + hz2) / 2, w = hx2 - hx1, d = hz2 - hz1, H = 1.9;
  for (let i = 0; i < 6; i++) bx(g, plank(), cx, h + i * H / 6, cz, w, H / 6 - 0.02, d);
  for (const sx of [hx1, hx2]) for (const sz of [hz1, hz2]) bx(g, PAL.woodD, sx, h, sz, 0.16, H, 0.16);
  bx(g, 0x2a1c12, hx2 + 0.01, h, cz, 0.04, 1.5, 0.8); bx(g, PAL.woodL, hx2 + 0.03, h + 1.5, cz, 0.06, 0.1, 1);
  bx(g, PAL.glass, cx, h + 0.8, hz2 + 0.02, 0.8, 0.65, 0.04);
  for (const s of [-1, 1]) bx(g, PAL.woodL, cx + s * 0.45, h + 0.75, hz2 + 0.03, 0.1, 0.75, 0.06);
  for (const y of [0.7, 1.45]) bx(g, PAL.woodL, cx, h + y, hz2 + 0.03, 1, 0.09, 0.06);
  gableRoof(g, r, cx, h + H, cz, w, d, 1.3, PAL.roof, 0.4);
}

/** A small brass telescope on a wooden tripod. */
export function telescope(g, p) {
  for (const a of [0, 2.1, 4.2]) cb(g, PAL.woodD, p.x + Math.cos(a) * 0.22, 0.5, p.z + Math.sin(a) * 0.22, 0.07, 1.05, 0.07, Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22);
  cb(g, 0xc89a3c, p.x - 0.1, 1.15, p.z, 0.16, 0.16, 0.95, 0, 0.0, 0).rotation.set(0, 0, 0.0);
  const tube = cb(g, 0xc89a3c, p.x, 1.25, p.z, 0.2, 0.2, 1.0, 0, 0, 0); tube.rotation.set(0.5, 0, 0);
  bx(g, 0x2a2a2a, p.x, 1.5, p.z - 0.45, 0.24, 0.24, 0.06);
}

/** The windmill: a stone footing, a tapering plank tower, a shingled cap, and four lattice sails that turn (ctx.H). */
export function windmill(g, p, r, ctx) {
  const x = p.x, z = p.z;
  const courses = [[4.4, 0.45], [4.2, 0.45], [4.0, 0.45], [3.8, 0.45]];
  let y = 0;
  for (const [w, h] of courses) { bx(g, vary(pick(PAL.stone, r), r, 0.06), x, y, z, w, h, w); y += h; }
  const rows = 13, bodyH = 4.6;
  for (let i = 0; i < rows; i++) {
    const t = i / rows, w = 3.6 - t * 1.3, yy = y + i * bodyH / rows;
    bx(g, vary(pick(PAL.wood, r), r, 0.06), x, yy, z, w, bodyH / rows - 0.02, w);
  }
  for (const s of [-1, 1]) for (const q of [-1, 1]) bx(g, PAL.woodD, x + s * 1.75, y, z + q * 1.75, 0.22, bodyH, 0.22);
  // door and windows on the two faces the camera sees
  bx(g, 0x3a2414, x + 1.82, y, z + 0.3, 0.05, 1.5, 0.95); bx(g, PAL.woodL, x + 1.84, y + 1.5, z + 0.3, 0.06, 0.1, 1.2);
  bx(g, PAL.glass, x + 0.5, y + 2.4, z + 1.8, 0.5, 0.6, 0.05); bx(g, PAL.woodL, x + 0.5, y + 3.0, z + 1.82, 0.7, 0.08, 0.06);
  bx(g, PAL.glass, x + 1.35, y + 3.3, z - 0.3, 0.05, 0.5, 0.45);
  // cap
  const top = y + bodyH;
  for (let i = 0; i < 5; i++) { const w = 2.9 - i * 0.55; bx(g, vary(pick(PAL.roof, r), r, 0.05), x, top + i * 0.32, z, w, 0.34, w); }
  bx(g, PAL.woodD, x + 1.35, top + 0.45, z, 0.7, 0.35, 0.35);
  // sails
  const sails = new THREE.Group(); sails.position.set(x + 2.0, top + 0.6, z);
  const arm = (a) => { // parts sit directly under `sails` (mergeParts takes direct children only), turned about x by hand
    const part = (c, ox, oy, oz, w, h, d) => {
      const m = new THREE.Mesh(kit.G.box(w, h, d), kit.mat(c));
      m.position.set(ox, oy * Math.cos(a) - oz * Math.sin(a), oy * Math.sin(a) + oz * Math.cos(a)); m.rotation.x = a; m.castShadow = true; sails.add(m);
    };
    part(PAL.woodD, 0, 0, 2.25, 0.16, 0.16, 4.5);
    for (let i = 0; i < 8; i++) part(PAL.wood[1], 0.0, 0.45, 0.55 + i * 0.5, 0.1, 0.9, 0.08);
    part(PAL.woodD, 0, 0.9, 2.5, 0.1, 0.1, 4.0);
    part(0xefe2c2, 0.02, 0.45, 2.6, 0.04, 0.78, 3.5);
  };
  for (let i = 0; i < 4; i++) arm(i * Math.PI / 2);
  const hub = new THREE.Mesh(kit.G.box(0.5, 0.5, 0.5), kit.mat(PAL.woodD)); sails.add(hub);
  mergeParts(sails, 'windmill-sails');
  ctx.H.add(sails);
  return { sails };
}

/** A field: its tilled bed (baked). The plants are the crops of crops.js (each one can be picked and grows back). */
export function field(g, p) {
  const [x1, z1, x2, z2] = p.rect, w = x2 - x1, d = z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  bx(g, PAL.soil[0], cx, 0, cz, w, 0.14, d);
  for (let z = z1 + 0.6; z < z2 - 0.2; z += 0.9) bx(g, PAL.soil[2], cx, 0.14, z, w - 0.3, 0.05, 0.4);
}

export function beehive(g, p, r) {
  bx(g, PAL.woodD, p.x, 0, p.z, 0.8, 0.45, 0.8);
  for (let i = 0; i < 3; i++) { bx(g, vary(0xe9b93a, r, 0.05), p.x, 0.45 + i * 0.28, p.z, 0.68, 0.26, 0.68); bx(g, 0xf6e6b0, p.x, 0.45 + i * 0.28, p.z + 0.35, 0.5, 0.05, 0.02); }
  bx(g, 0x2a1c12, p.x, 0.5, p.z + 0.35, 0.2, 0.07, 0.02);
  gableRoof(g, r, p.x, 1.3, p.z, 0.7, 0.7, 0.25, [0xc9453a, 0xb83c32], 0.12);
  bx(g, 0xf0c030, p.x + 0.7, 0.8 + Math.sin(p.x) * 0.2, p.z + 0.2, 0.06, 0.05, 0.06);
}
export function scarecrow(g, p, r) {
  bx(g, PAL.woodD, p.x, 0, p.z, 0.1, 2.1, 0.1); bx(g, PAL.woodD, p.x, 1.4, p.z, 1.5, 0.08, 0.08);
  bx(g, 0x5a8cb8, p.x, 0.9, p.z, 0.5, 0.65, 0.3); bx(g, 0xe0c08a, p.x, 1.55, p.z, 0.36, 0.36, 0.36);
  bx(g, 0xb08a3c, p.x, 1.9, p.z, 0.7, 0.07, 0.7); bx(g, 0xb08a3c, p.x, 1.95, p.z, 0.4, 0.28, 0.4);
  for (const s of [-1, 1]) bx(g, 0xe6c85a, p.x + s * 0.8, 1.25, p.z, 0.12, 0.3, 0.1);
}
export function planks(g, p, r) {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) bx(g, vary(pick(PAL.plank, r), r, 0.05), p.x + (j - 1) * 0.02, i * 0.16, p.z + (j - 1) * 0.3, 2.6 - i * 0.1, 0.15, 0.28);
  for (const s of [-1, 1]) bx(g, PAL.woodD, p.x + s * 0.9, 0, p.z, 0.12, 0.05, 1.1);
}
/** A sandy plot of earth (the roped one): 1.2 m cells in warm browns with a few pebbles. */
export function plot(g, p, r) {
  const [x1, z1, x2, z2] = p.rect;
  for (let z = z1; z < z2 - 0.05; z += 1.2) for (let x = x1; x < x2 - 0.05; x += 1.2) {
    const rr = rng(Math.floor(x * 13 + z * 7));
    bx(g, vary(pick([0xcaa06a, 0xc29862, 0xd0a874], rr), rr, 0.02), x + 0.6, 0.012, z + 0.6, Math.min(1.2, x2 - x) + 0.01, 0.035, Math.min(1.2, z2 - z) + 0.01);
    if (rr() < 0.3) bx(g, tint(0xc29862, 0.9), x + rr() * 1, 0.045, z + rr() * 1, 0.3, 0.01, 0.2);
  }
}
/** A wooden board on two posts with the line of text `p.text` (a text key). */
export function sign(g, p) {
  const key = (Object.entries(p.textOn || {})[0] || [])[1] || p.text; // (textOn: { feature: key } while that feature is on: the plot's pen)
  bx(g, PAL.woodD, p.x - 0.7, 0, p.z - 0.09, 0.14, 1.5, 0.14); bx(g, PAL.woodD, p.x + 0.7, 0, p.z - 0.09, 0.14, 1.5, 0.14); // (posts stand behind the board: a post poking out in front hid the text at both ends)
  const m = add(G.box(1.9, 0.75, 0.1), kit.signMats(tt(key), { w: 256, h: 96, size: 40 }), p.x, 1.45, p.z, g); m.castShadow = true;
}
/** A wooden gate over the road: two posts, a beam, braces and a hanging sign. */
export function gate(g, p, r) {
  const x = p.x, z = p.z, w = p.w;
  for (const s of [-1, 1]) { bx(g, PAL.woodD, x, 0, z + s * w / 2, 0.42, 3.4, 0.42); bx(g, tint(PAL.woodD, 1.2), x, 3.4, z + s * w / 2, 0.52, 0.08, 0.52); cb(g, PAL.wood[1], x, 2.9, z + s * (w / 2 - 0.65), 0.18, 1.2, 0.18, 0, 0, 0).rotation.x = -s * 0.7; }
  bx(g, PAL.wood[2], x, 3.1, z, 0.4, 0.4, w + 1.2); bx(g, tint(PAL.wood[2], 0.85), x - 0.22, 3.1, z, 0.06, 0.4, w + 1.0);
  const m = add(G.box(2.5, 0.8, 0.12), kit.signMats(tt('home.toZoo'), { w: 320, h: 96, size: 40 }), x + 0.05, 2.45, z, g); m.rotation.y = Math.PI / 2; m.castShadow = true; // the sign faces +x, towards the camera
  for (const s of [-1, 1]) bx(g, PAL.iron, x - 0.05, 2.9, z + s * 0.9, 0.05, 0.25, 0.05);
}

export function jetty(g, p, r) {
  const x1 = p.x - p.len / 2, n = Math.round(p.len / 0.4);
  for (let i = 0; i < n; i++) bx(g, vary(pick(PAL.plank, r), r, 0.06), x1 + (i + 0.5) * p.len / n, -0.14, p.z, p.len / n - 0.03, 0.12, p.w);
  for (const s of [-1, 1]) bx(g, PAL.woodD, p.x, -0.2, p.z + s * (p.w / 2 - 0.1), p.len, 0.08, 0.14);
  for (let i = 0; i <= 3; i++) for (const s of [-1, 1]) bx(g, PAL.woodD, x1 + 0.2 + i * (p.len - 0.4) / 3, -0.7, p.z + s * (p.w / 2 - 0.08), 0.18, 0.95, 0.18);
  // a bucket and a coil of rope at the end (the fishing rod is the part `rod`)
  bx(g, 0x8d6a3c, x1 + 1.0, -0.02, p.z - 0.5, 0.34, 0.3, 0.34); bx(g, PAL.stone[1], x1 + 1.6, -0.02, p.z + 0.4, 0.36, 0.1, 0.36);
}
/** The rowing boat's boxes, drawn into `hull` (a group at the waterline): the part `boat` is made from it (parts.js). */
export function boatBody(hull, r) {
  const c = 0xb07a45;
  bx(hull, tint(c, 0.8), 0, -0.04, 0, 2.2, 0.1, 0.8);
  for (const s of [-1, 1]) { bx(hull, c, 0, 0, s * 0.42, 2.5, 0.36, 0.1); bx(hull, tint(c, 1.15), 0, 0.34, s * 0.42, 2.5, 0.05, 0.14); }
  for (const s of [-1, 1]) { bx(hull, c, s * 1.28, 0, 0, 0.12, 0.36, 0.56); bx(hull, c, s * 1.4, 0.1, 0, 0.14, 0.3, 0.3); bx(hull, tint(c, 1.15), s * 1.28, 0.34, 0, 0.14, 0.05, 0.6); }
  for (const x of [-0.5, 0.4]) bx(hull, PAL.plank[2], x, 0.1, 0, 0.3, 0.07, 0.8);
  cb(hull, PAL.woodD, 0.1, 0.5, 0.65, 0.05, 1.6, 0.05, 0, 0, 1.2); bx(hull, tint(c, 1.2), 0.5, 0.06, 0.2, 0.9, 0.04, 0.2);
}
/** A washing line between two posts (the cloths are the part `laundry_cloths`). */
export function laundry(g, p, r) {
  for (const s of [-1, 1]) { bx(g, PAL.woodD, p.x, 0, p.z + s * p.len / 2, 0.16, 2.0, 0.16); bx(g, PAL.wood[2], p.x, 1.85, p.z + s * p.len / 2, 0.5, 0.08, 0.1); }
  bx(g, 0xd8cbb0, p.x, 1.88, p.z, 0.03, 0.03, p.len);
  bx(g, PAL.stone[1], p.x + 0.5, 0, p.z + p.len / 2 + 0.3, 0.5, 0.28, 0.4); bx(g, 0x8d6a3c, p.x + 0.5, 0.28, p.z + p.len / 2 + 0.3, 0.36, 0.2, 0.3);
}
export function lilies(g, p, r) {
  for (const [x, z] of p.list) {
    const s = 0.5 + r() * 0.3;
    bx(g, vary(0x4c9a3c, r, 0.08), x, WATER_TOP + 0.012, z, s, 0.03, s); bx(g, 0x3a7a2e, x + s * 0.3, WATER_TOP + 0.042, z, s * 0.35, 0.01, 0.06);
    if (r() < 0.6) { bx(g, 0xf3a0c0, x, WATER_TOP + 0.04, z, 0.2, 0.08, 0.2); bx(g, 0xfad0e0, x, WATER_TOP + 0.1, z, 0.12, 0.06, 0.12); bx(g, 0xf5c21b, x, WATER_TOP + 0.14, z, 0.05, 0.04, 0.05); }
  }
}
export function reeds(g, p, r) {
  for (let i = 0; i < 9; i++) {
    const x = p.x + (r() - 0.5) * 1.4, z = p.z + (r() - 0.5) * 1.2, h = 1.0 + r() * 0.8, c = vary(pick([0x6aa046, 0x5c9440, 0x78ae4c], r), r, 0.06);
    cb(g, c, x, h / 2 - 0.2, z, 0.05, h, 0.05, (r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12);
    if (r() < 0.4) bx(g, 0x6b4428, x, h - 0.3, z, 0.1, 0.32, 0.1);
    else bx(g, c, x + 0.05, h * 0.5, z, 0.18, 0.04, 0.05);
  }
}
