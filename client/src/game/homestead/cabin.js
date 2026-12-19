/**
 * The wooden cabin: stone foundation, plank walls with windows and a door, a saltbox-free gable roof of shingle
 * rows with a chimney, a covered porch with steps, a rocking chair and a lantern. Everything is small boxes.
 *
 * It is built in four sets so the dollhouse view can open it (building-view.js):
 *   `still`  — what never moves (far walls, floor, porch deck, furniture is added by interior.js)
 *   `roof`   — roof, gables, chimney, porch roof: lifts away
 *   `near`   — the two walls facing the camera (+x with the door, +z with windows): sink to a low sill
 *   `door`   — the door leaf on its hinge: it swings open, and stays when the walls sink
 * Each of `roof`, `near` and `door` is merged into one mesh (mergeParts), `still` is baked with the world.
 */
import * as THREE from 'three';
import { mergeParts, kit } from '../../engine/kit.js';
import { glowMats } from '../ambience.js';
import { chimneySmoke } from './chimney-smoke.js';
import { bx, cb, group, rng, vary, tint, pick, PAL, WARM } from './paint.js';

const H = 3.0;           // wall height
const ROW = 0.32;        // one plank row
const BASE = 0.45;       // stone foundation course
const A = 4.1;           // half span of the roof (walls + overhang)
const EAVE_Y = 2.75, RISE = 2.7;
export const ROOF_TOP = EAVE_Y + RISE;
/** The roof's shape, m: half its width, its eaves and how much higher its ridge (what stands on it: home-friends/flags.js). */
export const ROOF = { half: A, eave: EAVE_Y, rise: RISE };

/** The openings of each wall (u along the wall's tangent, from the wall's middle). */
function openings(b) {
  return {
    east: [{ u: b.door.at - b.z, w: b.door.w, y0: 0, y1: 2.25, door: true }, { u: 2.2, w: 1.1, y0: 0.95, y1: 2.1, win: true }],
    south: [{ u: 1.7, w: 1.1, y0: 0.95, y1: 2.1, win: true }, { u: -1.5, w: 1.1, y0: 0.95, y1: 2.1, win: true }],
    north: [{ u: -0.6, w: 1.5, y0: 0.9, y1: 2.15, win: true, wide: true, open: true }],
    west: [],
  };
}
// normal n, tangent t of each wall
const WALLS = {
  east: { n: [1, 0], t: [0, 1] }, west: { n: [-1, 0], t: [0, -1] },
  north: { n: [0, -1], t: [1, 0] }, south: { n: [0, 1], t: [-1, 0] },
};

export function buildCabin(b, ox = 0, oz = 0) {
  const r = rng(77);
  const root = new THREE.Group(); root.name = 'cabin';
  const still = group(root), roof = group(root), near = group(root), doorG = group(root);
  const hx = b.w / 2, hz = b.d / 2, t = b.wall, cx = b.x, cz = b.z;
  const half = { east: hx, west: hx, north: hz, south: hz };
  const len = { east: b.d - 2 * t, west: b.d - 2 * t, north: b.w, south: b.w };
  const op = openings(b);
  const holder = new THREE.Group(), panes = [];   // window panes: made apart so they keep a glowing material (night)

  /** A box of a wall: u along the tangent (middle), y bottom, n out from the wall's middle, sizes lu × h × ln. */
  const wbox = (g, name, c, u, y, n, lu, h, ln) => {
    const W = WALLS[name], d = half[name] + n;
    const x = cx + W.n[0] * d + W.t[0] * u, z = cz + W.n[1] * d + W.t[1] * u;
    return W.n[0] ? bx(g, c, x, y, z, ln, h, lu) : bx(g, c, x, y, z, lu, h, ln);
  };

  function wall(name, g) {
    const L = len[name], holes = op[name];
    const cutsFor = (y0, y1) => holes.filter(o => y1 > o.y0 + 1e-3 && y0 < o.y1 - 1e-3).map(o => [o.u - o.w / 2, o.u + o.w / 2]).sort((a, c) => a[0] - c[0]);
    const spans = (y0, y1) => {
      let out = [[-L / 2, L / 2]];
      for (const [c0, c1] of cutsFor(y0, y1)) out = out.flatMap(([s0, s1]) => (c1 <= s0 || c0 >= s1) ? [[s0, s1]] : [[s0, Math.min(s1, c0)], [Math.max(s0, c1), s1]].filter(([p, q]) => q - p > 0.02));
      return out;
    };
    // stone foundation course (outside): irregular blocks
    {
      let u = -L / 2 - 0.15;
      while (u < L / 2 + 0.15) {
        const w = 0.55 + r() * 0.5, e = Math.min(L / 2 + 0.15, u + w), h = BASE * (0.85 + r() * 0.3);
        if (!(name === 'east' && holes.some(o => o.door && u + (e - u) / 2 > o.u - o.w / 2 && u + (e - u) / 2 < o.u + o.w / 2))) wbox(g, name, vary(pick(PAL.stone, r), r, 0.07), (u + e) / 2, 0, 0.04, e - u - 0.04, h, t + 0.1);
        u = e;
      }
    }
    // plank rows
    const rows = Math.round((H - BASE) / ROW);
    for (let i = 0; i < rows; i++) {
      const y0 = BASE + i * ROW, y1 = y0 + ROW;
      for (const [s0, s1] of spans(y0, y1)) {
        wbox(g, name, PAL.core, (s0 + s1) / 2, y0, 0, s1 - s0 - 0.06, ROW - 0.02, t - 0.06); // ends short of the opening: flush with the window's frame the two faces would flicker
        // outer boards, split at random joints
        let u = s0;
        while (u < s1 - 0.01) {
          const w = Math.min(s1 - u, 1.0 + r() * 1.5), tone = pick(PAL.wood, r);
          wbox(g, name, vary(i % 2 ? tint(tone, 0.96) : tone, r, 0.05), u + w / 2, y0, t / 2 - 0.02, w - 0.03, ROW - 0.035, 0.09);
          u += w;
        }
        // inside, lighter boards
        u = s0;
        while (u < s1 - 0.01) {
          const w = Math.min(s1 - u, 1.2 + r() * 1.6);
          wbox(g, name, vary(pick(PAL.plankIn, r), r, 0.045), u + w / 2, y0, -t / 2 + 0.02, w - 0.03, ROW - 0.035, 0.08);
          u += w;
        }
      }
    }
    // corner posts + top plate
    for (const s of [-1, 1]) if (name === 'east' || name === 'south') wbox(g, name, PAL.woodD, s * (L / 2 + (L > 7.1 ? 0 : t / 2 + 0.01)), 0, 0.03, 0.26, H + 0.18, t + 0.12);
    // openings
    for (const o of holes) {
      const u0 = o.u - o.w / 2, u1 = o.u + o.w / 2;
      const trim = PAL.woodL, outer = t / 2 + 0.07, inner = -t / 2 - 0.05;
      if (o.door) {
        wbox(g, name, trim, o.u, o.y1, 0.02, o.w + 0.5, 0.2, t + 0.16); // lintel
        for (const s of [u0 - 0.12, u1 + 0.12]) wbox(g, name, trim, s, 0, 0.02, 0.24, o.y1, t + 0.16);
        wbox(g, name, PAL.stone[0], o.u, 0, 0, o.w, 0.08, t + 0.2); // threshold stone
        continue;
      }
      // window: frame, glass, bars, sill, shutters
      wbox(g, name, trim, o.u, o.y1, 0.02, o.w + 0.34, 0.16, t + 0.14);
      wbox(g, name, trim, o.u, o.y0 - 0.14, 0.02, o.w + 0.3, 0.14, t + 0.3); // sill sticks out
      for (const s of [u0 - 0.09, u1 + 0.09]) wbox(g, name, trim, s, o.y0, 0.02, 0.18, o.y1 - o.y0, t + 0.14);
      if (!o.open) panes.push({ g, m: wbox(holder, name, PAL.glass, o.u, o.y0, -0.04, o.w, o.y1 - o.y0, 0.1) }); // (an open window shows the yard)
      wbox(g, name, trim, o.u, o.y0, outer - 0.08, 0.1, o.y1 - o.y0, 0.07);
      wbox(g, name, trim, o.u, (o.y0 + o.y1) / 2 - 0.04, outer - 0.08, o.w, 0.08, 0.07);
      wbox(g, name, trim, o.u, o.y0, inner + 0.04, 0.1, o.y1 - o.y0, 0.06);
      wbox(g, name, trim, o.u, (o.y0 + o.y1) / 2 - 0.04, inner + 0.04, o.w, 0.08, 0.06);
      if (!o.wide) for (const s of [-1, 1]) { // shutters
        wbox(g, name, tint(PAL.woodD, 1.1), o.u + s * (o.w / 2 + 0.38), o.y0 - 0.04, outer, 0.5, o.y1 - o.y0 + 0.08, 0.06);
        for (let k = 0; k < 4; k++) wbox(g, name, tint(PAL.woodD, 0.85), o.u + s * (o.w / 2 + 0.38), o.y0 + 0.18 + k * 0.3, outer + 0.04, 0.42, 0.05, 0.03);
      }
    }
  }

  // far walls stay, near walls sink
  wall('west', still); wall('north', still); wall('east', near); wall('south', near);
  // wall caps: beam along the top of the far walls
  wbox(still, 'west', PAL.woodD, 0, H, 0, b.d + 0.1, 0.2, t + 0.2);
  wbox(still, 'north', PAL.woodD, 0, H, 0, b.w + 0.1, 0.2, t + 0.2);
  // low sill the near walls leave: a stone footing all round, drawn in `still`
  // floor
  const fx1 = cx - hx + t, fx2 = cx + hx - t, fz1 = cz - hz + t, fz2 = cz + hz - t;
  for (let z = fz1; z < fz2 - 0.01; z += 0.4) {
    let x = fx1;
    while (x < fx2 - 0.01) {
      const w = Math.min(fx2 - x, 1.2 + r() * 1.6);
      bx(still, vary(pick(PAL.floor, r), r, 0.035), x + w / 2, 0, z + 0.2, w - 0.03, 0.07, 0.37);
      x += w;
    }
  }
  // doorway floor + stone threshold step
  bx(still, PAL.stone[1], cx + hx - t / 2, 0, b.door.at, 0.5, 0.1, b.door.w + 0.3);

  // ── porch ──
  const px1 = cx + hx, px2 = px1 + 2.2, pz1 = cz - hz, pz2 = cz + 2.3 + 0;
  for (let z = pz1; z < pz2 - 0.01; z += 0.42) {
    let x = px1;
    while (x < px2 - 0.01) {
      const w = Math.min(px2 - x, 0.9 + r() * 1.1);
      bx(still, vary(pick(PAL.plank, r), r, 0.06), x + w / 2, 0, z + 0.21, w - 0.025, 0.15, 0.4);
      x += w;
    }
  }
  bx(still, PAL.woodD, (px1 + px2) / 2, 0, pz1 + 0.04, px2 - px1 + 0.06, 0.2, 0.12);
  bx(still, PAL.woodD, (px1 + px2) / 2, 0, pz2 - 0.04, px2 - px1 + 0.06, 0.2, 0.12);
  bx(still, PAL.woodD, px2 + 0.02, 0, (pz1 + pz2) / 2, 0.12, 0.2, pz2 - pz1);
  // steps (two treads) at the front of the door
  const sz = b.door.at;
  bx(still, PAL.plank[1], px2 + 0.5, 0, sz, 0.55, 0.09, 1.6); bx(still, PAL.plank[2], px2 + 1.0, 0, sz, 0.5, 0.05, 1.6);
  for (const s of [-0.85, 0.85]) bx(still, PAL.woodD, px2 + 0.7, 0, sz + s, 1.2, 0.05, 0.1);
  // porch posts, rails
  const rail = (z) => {
    bx(still, PAL.wood[1], (px1 + px2) / 2, 0.55, z, px2 - px1, 0.07, 0.09);
    bx(still, PAL.wood[1], (px1 + px2) / 2, 0.22, z, px2 - px1, 0.06, 0.07);
    for (let x = px1 + 0.25; x < px2; x += 0.42) bx(still, PAL.plank[0], x, 0.15, z, 0.07, 0.45, 0.07);
  };
  rail(pz1 + 0.12); rail(pz2 - 0.12);
  bx(still, PAL.wood[1], px2 - 0.08, 0.55, (pz1 + 0.12 + pz2 - 0.12) / 2, 0.08, 0.07, (pz2 - pz1) - 0.5 - 2.0);
  for (const z of [pz1 + 0.15, pz2 - 0.15, sz - 0.95, sz + 0.95]) bx(roof, PAL.woodD, px2 - 0.1, 0.14, z, 0.2, 2.75, 0.2);
  // porch beam + lantern bracket
  bx(roof, PAL.woodD, px2 - 0.1, 2.72, (pz1 + pz2) / 2, 0.24, 0.2, pz2 - pz1 + 0.3);
  bx(roof, PAL.iron, px2 - 0.6, 2.55, sz - 1.25, 0.05, 0.05, 0.2);
  const lanternAt = [px2 - 0.1, sz + 1.2];
  bx(roof, PAL.iron, lanternAt[0], 2.4, lanternAt[1], 0.04, 0.3, 0.04);

  // ── roof ──
  const gl = WARM();
  const ang = Math.atan2(RISE, A), slope = Math.hypot(A, RISE), zlen = b.d + 1.1;
  for (const s of [-1, 1]) {
    // deck under the shingles
    cb(roof, PAL.roofD, cx + s * A / 2, EAVE_Y + RISE / 2 - 0.1, cz, slope + 0.1, 0.16, zlen - 0.05, 0, 0, -s * ang).rotation.order = 'XYZ';
    const rowsN = Math.ceil(slope / 0.62);
    for (let i = 0; i < rowsN; i++) {
      const sdist = 0.31 + i * 0.62; // along the slope from the eave
      const ex = cx + s * A, ey = EAVE_Y;
      const dx = -s * Math.cos(ang) * sdist, dy = Math.sin(ang) * sdist;
      let z = cz - zlen / 2;
      let k = 0;
      while (z < cz + zlen / 2 - 0.01) {
        const w = Math.min(cz + zlen / 2 - z, 0.62 + r() * 0.5);
        const rowTone = pick(PAL.roof, r);
        cb(roof, vary(i % 2 ? tint(rowTone, 0.93) : rowTone, r, 0.06), ex + dx, ey + dy + 0.0, z + w / 2, 0.6, 0.14, w - 0.04, 0, 0, -s * ang);
        z += w; k++;
      }
    }
    // ridge cap + eave fascia
  }
  cb(roof, PAL.roofD, cx, EAVE_Y + RISE + 0.03, cz, 0.4, 0.22, zlen + 0.1);
  for (let z = cz - zlen / 2; z < cz + zlen / 2 - 0.01; z += 0.9) cb(roof, vary(PAL.roof[1], r, 0.06), cx, EAVE_Y + RISE + 0.16, z + 0.45, 0.5, 0.1, 0.85);
  for (const s of [-1, 1]) {
    bx(roof, PAL.woodD, cx + s * (A + 0.02), EAVE_Y - 0.2, cz, 0.14, 0.22, zlen + 0.05);
    for (const z of [cz - zlen / 2 - 0.0, cz + zlen / 2]) // rake boards at the gable ends
      cb(roof, PAL.woodD, cx + s * A / 2, EAVE_Y + RISE / 2 - 0.02, z, slope + 0.3, 0.2, 0.14, 0, 0, -s * ang);
  }
  // gable triangles (boards) at both z ends
  for (const [name, zEnd, zdir] of [['north', cz - hz, -1], ['south', cz + hz, 1]]) {
    for (let y = H + 0.2; y < ROOF_TOP - 0.3; y += ROW) {
      const half_ = Math.min(hx, A * (1 - (y + ROW + 0.18 - EAVE_Y) / RISE)) - 0.05;
      if (half_ < 0.1) break;
      bx(roof, vary(pick(PAL.wood, r), r, 0.05), cx, y, zEnd - zdir * (t / 2 - 0.05), half_ * 2, ROW - 0.03, t - 0.1);
      bx(roof, vary(pick(PAL.plank, r), r, 0.05), cx, y, zEnd + zdir * 0.0 + zdir * (t / 2 - 0.04) * 0, half_ * 2 - 0.1, ROW - 0.035, 0.08).position.z += zdir * 0.06;
    }
  }
  // attic window on the south gable
  const aw = (y, w, h) => { bx(roof, PAL.woodL, cx, y - 0.1, cz + hz + 0.14, w + 0.3, 0.1, 0.12); bx(roof, PAL.woodL, cx, y + h, cz + hz + 0.12, w + 0.3, 0.1, 0.08); bx(roof, PAL.glass, cx, y, cz + hz + 0.09, w, h, 0.06); bx(roof, PAL.woodL, cx, y, cz + hz + 0.14, 0.08, h, 0.06); for (const s of [-1, 1]) bx(roof, PAL.woodL, cx + s * (w / 2 + 0.07), y, cz + hz + 0.12, 0.14, h, 0.08); };
  aw(H + 0.65, 0.5, 0.65);
  // chimney: stepped stone stack through the west slope, with a cap
  {
    const chx = cx - 1.9, chz = cz - 2.3, top = ROOF_TOP + 0.55;
    for (let y = 1.8; y < top; y += 0.22) {
      const col = vary(pick(PAL.brick, r), r, 0.06);
      bx(roof, col, chx, y, chz, 0.95 - ((y > ROOF_TOP - 0.5) ? 0 : 0), 0.2, 0.95);
    }
    bx(roof, PAL.stone[2], chx, top, chz, 1.2, 0.14, 1.2); bx(roof, PAL.stone[0], chx, top + 0.14, chz, 1.0, 0.1, 1.0);
    bx(roof, 0x2d2926, chx, top + 0.2, chz, 0.62, 0.05, 0.62);
  }
  // porch roof: a flatter lean-to on rafters
  {
    const x0 = cx + hx - 0.4, x1 = px2 + 0.35, z0 = pz1 - 0.3, z1 = pz2 + 0.3, y0 = 3.35, y1 = 2.85;
    const a = Math.atan2(y0 - y1, x1 - x0), L = Math.hypot(x1 - x0, y0 - y1);
    cb(roof, PAL.roofD, (x0 + x1) / 2, (y0 + y1) / 2 - 0.05, (z0 + z1) / 2, L, 0.14, z1 - z0, 0, 0, -a);
    const nrows = Math.ceil(L / 0.62);
    for (let i = 0; i < nrows; i++) {
      const sd = 0.31 + i * 0.62;
      let z = z0;
      while (z < z1 - 0.01) {
        const w = Math.min(z1 - z, 0.6 + r() * 0.5), tone = pick(PAL.roof, r);
        cb(roof, vary(i % 2 ? tint(tone, 0.93) : tone, r, 0.06), x1 - Math.cos(a) * sd, y1 + Math.sin(a) * sd + 0.04, z + w / 2, 0.6, 0.13, w - 0.04, 0, 0, -a);
        z += w;
      }
    }
    bx(roof, PAL.woodD, x1 + 0.02, y1 - 0.2, (z0 + z1) / 2, 0.14, 0.22, z1 - z0);
  }

  // ── door leaf (hinged at the north edge of the doorway, swings outward) ──
  const hingeZ = b.door.at - b.door.w / 2 + 0.02, hingeX = cx + hx - t / 2 + 0.06;
  doorG.position.set(hingeX, 0, hingeZ);
  const dw = b.door.w - 0.06;
  for (let i = 0; i < 5; i++) bx(doorG, vary(pick(PAL.wood, r), r, 0.04), 0, 0.05, 0.03 + (i + 0.5) * dw / 5, 0.07, 2.15, dw / 5 - 0.02);
  for (const y of [0.35, 1.7]) bx(doorG, PAL.woodD, 0.05, y, dw / 2, 0.05, 0.14, dw);
  bx(doorG, PAL.iron, 0.07, 1.05, dw - 0.15, 0.06, 0.06, 0.14);
  for (const y of [0.4, 1.75]) bx(doorG, PAL.iron, 0.065, y, 0.08, 0.04, 0.16, 0.16);

  // lantern on the porch beam: an iron cage with a warm core (the core keeps its own glowing material: added after the merge)
  bx(roof, PAL.iron, lanternAt[0], 2.2, lanternAt[1], 0.3, 0.05, 0.3); bx(roof, PAL.iron, lanternAt[0], 2.62 - 0.1, lanternAt[1], 0.3, 0.06, 0.3);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bx(roof, PAL.iron, lanternAt[0] + dx * 0.13, 2.2, lanternAt[1] + dz * 0.13, 0.04, 0.4, 0.04);
  const mergedRoof = mergeParts(roof, 'cabin-roof'), mergedNear = mergeParts(near, 'cabin-near'), mergedDoor = mergeParts(doorG, 'cabin-door');
  const core = bx(roof, 0xffe8a0, lanternAt[0], 2.25, lanternAt[1], 0.2, 0.3, 0.2); core.material = gl; core.castShadow = false;
  for (const m of [mergedRoof, mergedNear, mergedDoor]) if (m) m.userData.live = true;
  // window glass: pale blue by day, warm from inside at night (the shared 'nightlamp' glow brightens with the dark)
  const glass = kit.customMat('glow|nightlamp', () => { const x = kit.mat(0xcde8f2).clone(); x.emissive.setHex(0xffc870); x.emissiveIntensity = 0.0; glowMats.set('nightlamp', x); return x; });
  for (const { g, m } of panes) { m.material = glass; m.castShadow = false; g.add(m); }
  // chimney smoke: soft round puffs (chimney-smoke.js), animated by index.js
  const smoke = chimneySmoke(roof, { x: cx - 1.9, y: ROOF_TOP + 0.85, z: cz - 2.3 });
  return { smoke, root, still, roof, near, door: doorG, lantern: { x: lanternAt[0], y: 2.1, z: lanternAt[1] }, doorHinge: { x: hingeX, z: hingeZ }, gl, porchX: px2, EAVE_Y };
}
