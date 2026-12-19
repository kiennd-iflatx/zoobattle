/**
 * Sân Khấu Bất Ổn — the stage on the map (map object `show_stage`), after sample/arena_ring.png.
 * Going out from the middle: a dirt ring shaped like a square with its corners cut off, a low chunky
 * stone slab in the middle and rocks against the fence; a grey fence right at the edge of the dirt
 * with a gate in the middle of each of the four long sides; a grass walkway; then wooden stands of three tiers all the way
 * round: a hand rail along the front, a long wooden bench at the back of each tier, a tall railing
 * and posts on the outside. Aisles with half steps and hand rails climb the long sides from the
 * walkway, outside stairs with hand rails climb the two front corners, a lane with hand rails
 * goes through the stand at every gate. An umbrella tree grows through the north-west corner, a green parasol
 * stands on the north stand, and the big wooden sign stands on posts behind the north-east corner.
 * Shape: shared/show-stage (the same numbers the arena plays by on the server).
 *
 * People stand on the tiers and sit on the benches (Space, world.standSeats; sitting there the camera
 * shows the whole ring: seat.view, player.js seatView); the height they stand
 * at is world.lifts → stageGroundAt. Fences, rails, stair sides, rocks and lane walls block on this
 * side only (chains of small discs along the slanted sides).
 *
 * Built once with the map (static, baked) except the sign, whose text changes with the stage's
 * state ("SÂN KHẤU BẤT ỔN" free, "ĐẤU TRƯỜNG THÚ" during a match): it stays on world.dynamicRoot
 * and `StageLook.setSign` switches it. Night: the lanterns glow (emissive, glowMats); no lights.
 */
import gameData from '@shared/game-data';
import { STAGE, stageOf, stageGroundAt, faceAt } from '@shared/show-stage';
import { C } from './config.js';
import { hash01 } from './util.js';
import { B, grp, add, G, kit } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { onWorldLeave } from '../engine/world-leave.js';
import { glowMats } from './ambience.js';
import { acacia } from './builders.js';
import { getWorld } from './state.js';
import { Network } from '../network.js';

import { t as tt } from '../i18n.js';
const RING_DIRT = 0xb8834c, GRASS = 0x6f9e3c, WOOD_TOP = 0x96603a, SEAT = 0xc58a4e, RAIL = 0x6b3f22;
const FENCE = 0x8d8c85, ROCK = 0x9a9486, ROCK_TOP = 0xaaa497, SLAB_TOP = 0xb3aa95;
/** Bench seat: top 0.57 m above its tier (a park bench's height, so the sitting pose fits), 0.45 deep. */
const SEAT_H = 0.45, SEAT_T = 0.12, SEAT_D = 0.45, SEAT_GAP = 0.8;
/** A stand-up spot this far behind the front rail's line is clear of its discs (r 0.22) for a walker (r 0.36) */
const RAIL_CLEAR = 0.22 + 0.36 + 0.07;
/** Height of a hand rail above the floor under it. */
const RAIL_H = 0.86;

const lantern = kit.customMat('glow|stage_lantern', () => {
  const m = kit.mat(0xffe08a).clone();
  m.emissive.setHex(0xffe08a);
  m.emissiveIntensity = 1.1;
  glowMats.set('stage_lantern', m);
  return m;
});

/** The sign's text while the stage is free: game-data venue.name. */
const freeText = () => (gameData.venue && gameData.venue.name ? gameData.venue.name : tt('play2.sanKhauBatOn')).toUpperCase();
const signMat = text => kit.signMats(text, { w: 512, h: 112, size: 52, bg: '#efe3c4', fg: '#4a2e17', border: '#8a5530' });

/** The stages built so far: { world, stage, sign mesh, text }; only those of the current world count. */
let built = [];
const current = () => { const w = getWorld(); built = built.filter(b => b.world === w); return built; };
// a world thrown away: its stage (and the world it names) is forgotten now, not at the next look (a held entry kept the whole left world alive)
onWorldLeave(root => { built = built.filter(b => b.world.staticRoot !== root && b.world.dynamicRoot !== root); });

export const StageLook = {
  /** The stage of the current world (first one), or null. */
  stage: () => { const b = current(); return b.length ? b[0].stage : null; },
  /** What the stage holds now (the venue's state: { busy, label, show, next }), or null. */
  venue: () => venue,
  /** A show coming soon puts its time on the sign while the stage is free (game/concert/index.js), or null. */
  hint(text) {
    if ((text || null) === signHint) return;
    signHint = text || null;
    StageLook.setSign(signText());
  },
  /** The sign: a text, or null for the stage's own name. */
  setSign(text) {
    for (const b of current()) {
      const t = text || freeText();
      if (b.text === t) continue;
      b.text = t;
      b.sign.material = signMat(t);
    }
  },
};

/** What the stage holds now (MSG.GAME_STATE { game: 'venue', state: { busy, label, … } }); the sign shows its label. */
let venue = null;
let signHint = null;
const signText = () => (venue && venue.busy && venue.label ? venue.label.toUpperCase() : signHint || freeText());
// The sign follows what is on the stage ("ĐẤU TRƯỜNG THÚ" during a match); a world built later reads signText()
Network.on('onGameState', (d) => {
  if (!d || d.game !== 'venue') return;
  venue = d.state || null;
  StageLook.setSign(signText());
});

/** Posts and `rails` rails across a side at distance z, from x1 to x2, standing at height y. */
function railRun(g, x1, x2, z, y, h, color, rails = 2) {
  const len = x2 - x1;
  if (len < 0.2) return;
  const n = Math.max(1, Math.round(len / 1.4));
  for (let i = 0; i <= n; i++) B(0.12, h, 0.12, color, x1 + len * i / n, y, z, g);
  for (let r = 1; r <= rails; r++) B(len, 0.08, 0.07, color, (x1 + x2) / 2, y + h * (0.9 - (rails - r) * 0.8 / rails), z, g);
}

/** [lo, hi] without the given [a, b] cuts, as a list of intervals at least `min` long. */
function spans(lo, hi, cuts, min = 0.6) {
  let out = [[lo, hi]];
  for (const [a, b] of cuts) out = out.flatMap(([l, h]) => (b <= l || a >= h) ? [[l, h]] : [[l, a], [b, h]]);
  return out.filter(([l, h]) => h - l >= min);
}

/**
 * A sloped hand rail at x from (z1, y1) to (z2, y2) (heights of the rail itself) with posts down to
 * the floor: posts = [[z, floorY]].
 */
function slopeRail(g, x, z1, y1, z2, y2, posts) {
  const len = Math.hypot(z2 - z1, y2 - y1);
  const r = B(0.08, 0.08, len, RAIL, x, (y1 + y2) / 2 - 0.04, (z1 + z2) / 2, g);
  r.rotation.x = Math.atan2(y1 - y2, z2 - z1);
  const railAt = pz => y1 + (y2 - y1) * (pz - z1) / (z2 - z1);
  for (const [pz, py] of posts) B(0.07, Math.max(0.2, railAt(pz) - py), 0.07, RAIL, x, py, pz, g);
}

/** Small discs every `step` m from (x1,z1) to (x2,z2) in world metres: a wall a walker cannot slip through. */
function discLine(ctx, x1, z1, x2, z2, r = 0.22, step = 0.4) {
  const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(len / step));
  for (let i = 0; i <= n; i++) ctx.block({ x: x1 + (x2 - x1) * i / n, z: z1 + (z2 - z1) * i / n, r });
}

/** The cut-corner square of a size, as [x, z] corners going round (shared/show-stage octNorm). */
function outline(size, q) {
  const c = (q - 1) * size;
  return [[c, size], [size, c], [size, -c], [c, -size], [-c, -size], [-size, -c], [-size, c], [-c, size]];
}
/**
 * The band between two sizes in four corner pieces (one polygon each), open between ±gap in the
 * middle of every long side. Quarter turns of one piece: south-east, north-east, north-west, south-west.
 */
function bandCorners(inner, outer, q, gap) {
  const co = (q - 1) * outer, ci = (q - 1) * inner;
  const piece = [[gap, outer], [co, outer], [outer, co], [outer, gap], [inner, gap], [inner, ci], [ci, inner], [gap, inner]];
  return [0, 1, 2, 3].map(n => piece.map(([px, pz]) => {
    for (let i = 0; i < n; i++) [px, pz] = [pz, -px];
    return [px, pz];
  }));
}

Registry.defineProp({
  id: 'show_stage', cat: 'prop', name: tt('play2.sanKhauBatOn'), size: [30, 30], color: '#a8743f',
  hint: tt('play2.nhapDatSanKhau'),
  build(ctx, x, z, yaw, stamp) {
    const s = Object.assign(stageOf(stamp || { gx: 0, gz: 0, w: 30, h: 30 }), { cx: x, cz: z });
    const y = ctx.y, g = grp(x, y, z, 0, 1), w = ctx.world;
    const q = 2 - s.corner;
    const top = s.tiers * s.tierH, depth = (s.standOut - s.standIn) / s.tiers, half = depth / 2;
    // A side's frame: local +z = its outward normal (side k at angle k·45° from +z towards -x), local x = "along"
    const toWorld = (k, lx, lz) => { const p = k * Math.PI / 4; return [x + lx * Math.cos(p) - lz * Math.sin(p), z + lx * Math.sin(p) + lz * Math.cos(p)]; };
    const line = (k, lx1, lx2, lz, r, step) => { const [ax, az] = toWorld(k, lx1, lz), [bx, bz] = toWorld(k, lx2, lz); discLine(ctx, ax, az, bx, bz, r, step); };
    const hasStair = k => s.stairs.includes(k);
    const aislesOf = k => s.aisles.filter(([kk]) => kk === k).map(([, a]) => a);
    const cornerAt = size => size * q / 2; // |x| = |z| at the middle of a cut corner of that size
    const PARASOL = { k: 4, along: 7.6 };  // on the first tier of the north stand, clear of the aisle at along 5

    // ── Ground: grass under everything, the dirt ring, the slab, grass tufts, rocks against the fence
    add(G.prism(outline(s.standIn + 0.1, q), 0.04), GRASS, 0, 0, 0, g);
    add(G.prism(outline(s.ringA, q), 0.06), RING_DIRT, 0, 0.01, 0, g);
    B(s.slabHalfX * 2, s.slabH, s.slabHalfZ * 2, C.STONE, 0, 0, 0, g);
    B(s.slabHalfX * 2 - 0.35, 0.03, s.slabHalfZ * 2 - 0.35, SLAB_TOP, 0, s.slabH, 0, g);
    for (const [cx, cz, cw, cd] of [[-1, -1, 0.7, 0.5], [1, 1, 0.8, 0.45], [1, -1, 0.45, 0.6]]) {
      B(cw, s.slabH * 0.7, cd, C.STONE, cx * (s.slabHalfX + 0.05 - cw / 2), 0, cz * (s.slabHalfZ + 0.12), g); // chunky chips on the edge
    }
    for (let i = 0; i < 18; i++) {
      const k = n => hash01(i, 91, n), tx = (k(1) * 2 - 1) * (s.ringA - 0.6), tz = (k(2) * 2 - 1) * (s.ringA - 0.6);
      if (Math.abs(tx) < s.slabHalfX + 0.4 && Math.abs(tz) < s.slabHalfZ + 0.4) continue;
      add(G.cone(0.1, 0.24, 4), C.LEAF2, tx, 0.19, tz, g);
    }
    s.rocks.forEach(([rx, rz, r], i) => {
      const m = add(G.dodeca(r), ROCK, rx, r * 0.55, rz, g);
      m.rotation.set(i * 1.3, i * 0.7, 0);
      m.scale.set(1.15, 0.85, 1);
      if (r > 0.5) add(G.dodeca(r * 0.45), ROCK_TOP, rx - r * 0.25, r * 1.05, rz + r * 0.1, g);
      ctx.block({ x: x + rx, z: z + rz, r: r * 0.95 });
    });

    // ── The stands: one block per tier going round, open at the lanes, planks on top
    for (let t = 0; t < s.tiers; t++) {
      const a = s.standIn + t * depth, h = (t + 1) * s.tierH;
      for (const pts of bandCorners(a, s.standOut, q, s.laneHalf)) add(G.prism(pts, h), C.WOOD, 0, 0, 0, g);
      for (const pts of bandCorners(a + 0.06, a + depth, q, s.laneHalf)) add(G.prism(pts, 0.05), WOOD_TOP, 0, h, 0, g);
    }

    // What the camera shows to whoever sits here: the ring and its fence, out to the corners
    const view = { x, y, z, r: Math.hypot(...outline(s.fenceA, q)[0]) + 0.3 };
    const seats = w ? (w.standSeats || (w.standSeats = [])) : null;
    for (let k = 0; k < 8; k++) {
      const f = grp(0, 0, 0, -k * Math.PI / 4, 1, g), lane = s.lanes.includes(k), aisles = aislesOf(k);
      const out = faceAt(k, s.standOut), front = faceAt(k, s.standIn), fence = faceAt(k, s.fenceA);
      const laneCut = lane ? [[-s.laneHalf, s.laneHalf]] : [];
      const aisleCuts = pad => aisles.map(a => [a - s.aisleHalf - pad, a + s.aisleHalf + pad]);

      // Grey fence right at the edge of the dirt, open for the gates
      for (const [l, r] of spans(-fence.half, fence.half, laneCut, 0.2)) {
        railRun(f, l, r, fence.dist, 0, 1.05, FENCE, 3);
        line(k, l + (lane && l > 0 ? 0.25 : 0), r - (lane && r < 0 ? 0.25 : 0), fence.dist);
      }

      // Hand rail along the front of the stands, open at the aisles and the lane
      for (const [l, r] of spans(-front.half, front.half, [...laneCut, ...aisleCuts(0)], 0.2)) {
        railRun(f, l, r, front.dist + 0.06, s.tierH, RAIL_H, RAIL);
        line(k, l + 0.2, r - 0.2, front.dist);
      }

      // Wooden benches along the back of every tier, facing the ring; each seat is a sit spot (Space)
      for (let t = 0; t < s.tiers; t++) {
        const h = (t + 1) * s.tierH, row = faceAt(k, s.standIn + (t + 1) * depth - 0.1 - SEAT_D / 2);
        // 0.3 past the lane: the lane wall blocks to laneHalf + 0.3, a seat nearer is a blocked stand-up spot
        const cuts = [...laneCut.map(([l, r]) => [l - 0.3, r + 0.3]), ...aisleCuts(0.15)];
        if (k === 3 && t === 1) cuts.push([-0.9, 0.9]);                                    // the tree trunk
        if (k === PARASOL.k && t === 0) cuts.push([PARASOL.along - 0.6, PARASOL.along + 0.6]);
        if (hasStair(k) && t === s.tiers - 1) cuts.push([-s.stairHalf - 0.3, s.stairHalf + 0.3]); // top of the stairs
        for (const [l, r] of spans(-row.half + 0.25, row.half - 0.25, cuts)) {
          B(r - l, SEAT_T, SEAT_D, SEAT, (l + r) / 2, h + SEAT_H, row.dist, f);
          B(r - l, 0.05, 0.06, C.WOOD_D, (l + r) / 2, h + SEAT_H - 0.05, row.dist - SEAT_D / 2 + 0.03, f);
          const legs = Math.max(1, Math.round((r - l) / 1.6));
          for (let i = 0; i <= legs; i++) B(0.1, SEAT_H, SEAT_D - 0.1, C.WOOD_D, l + 0.1 + (r - l - 0.2) * i / legs, h, row.dist, f);
          if (!seats) continue;
          // Where one stands to sit down and stands up again (and where "Đi xem" puts me): in front of
          // the bench, but never within a walker's reach of the front rail (first tier: that narrow strip
          // is inside the rail's blockers, so the stand-up spot was a blocked one)
          const standAt = Math.max(row.dist - SEAT_D / 2 - 0.3, front.dist + RAIL_CLEAR);
          for (let px = l + SEAT_GAP / 2; px <= r - SEAT_GAP / 2 + 0.01; px += SEAT_GAP) {
            const [sx, sz] = toWorld(k, px, row.dist), [ax, az] = toWorld(k, px, standAt);
            seats.push({ x: sx, z: sz, ax, az, h: -k * Math.PI / 4 + Math.PI / 2, y: y + h, ob: null, occ: null, pair: null, view });
          }
        }
      }

      // Aisles: half steps from the walkway up through the tiers, hand rails on both sides
      for (const a of aisles) {
        const wA = s.aisleHalf * 2;
        B(wA, s.tierH / 2, half, C.WOOD, a, 0, s.standIn - half / 2, f);                  // first step, on the walkway
        B(wA, 0.04, half - 0.06, WOOD_TOP, a, s.tierH / 2, s.standIn - half / 2, f);
        for (let t = 0; t < s.tiers - 1; t++) {                                             // a half step on the back of each tier
          const h = (t + 1) * s.tierH, zc = s.standIn + t * depth + half * 1.5;
          B(wA, s.tierH / 2, half, C.WOOD, a, h, zc, f);
          B(wA, 0.04, half - 0.06, WOOD_TOP, a, h + s.tierH / 2, zc, f);
        }
        const z1 = s.standIn - half, z2 = s.standIn + 2 * (s.tiers - 1) * half + half * 0.5;
        const posts = [];
        for (let i = 0; i < 2 * s.tiers - 1; i++) posts.push([s.standIn - half / 2 + i * half, Math.min(top, (i + 1) * s.tierH / 2)]);
        for (const sx of [-1, 1]) slopeRail(f, a + sx * (s.aisleHalf + 0.04), z1, s.tierH / 2 + RAIL_H, z2, top + RAIL_H, posts);
      }

      // Outside: tall railing on the top tier (open where the stairs arrive and over the lane), posts and a band down the wall
      const outCuts = [...laneCut, ...(hasStair(k) ? [[-s.stairHalf, s.stairHalf]] : [])];
      for (const [l, r] of spans(-out.half, out.half, outCuts, 0.2)) {
        railRun(f, l, r, out.dist - 0.06, top, 0.95, RAIL);
        line(k, l + (l > -out.half ? 0.25 : 0), r - (r < out.half ? 0.25 : 0), out.dist);
      }
      for (const [l, r] of spans(-out.half, out.half, outCuts.map(([l2, r2]) => [l2 - 0.15, r2 + 0.15]), 0.3)) {
        const n = Math.max(1, Math.round((r - l) / 1.5));
        for (let i = 0; i <= n; i++) B(0.14, top, 0.08, C.WOOD_D, l + (r - l) * i / n, 0, out.dist + 0.04, f);
        B(r - l, 0.1, 0.06, C.WOOD_D, (l + r) / 2, top * 0.45, out.dist + 0.04, f);
      }

      // Outside stairs down from the top tier, with hand rails
      if (hasStair(k)) {
        const n = Math.round(top / s.stairRise);
        for (let j = 0; j < n - 1; j++) {
          const sh = top - (j + 1) * s.stairRise;
          B(s.stairHalf * 2, sh, s.stairRun, C.WOOD, 0, 0, out.dist + (j + 0.5) * s.stairRun, f);
          B(s.stairHalf * 2, 0.04, s.stairRun - 0.06, WOOD_TOP, 0, sh, out.dist + (j + 0.5) * s.stairRun, f);
        }
        const len = (n - 1) * s.stairRun;
        for (const sx of [-1, 1]) {
          const rx = sx * (s.stairHalf + 0.05), posts = [];
          for (let j = 0; j < n - 1; j++) posts.push([out.dist + (j + 0.5) * s.stairRun, top - (j + 1) * s.stairRise]);
          B(0.1, top + RAIL_H + 0.1, 0.1, RAIL, rx, 0, out.dist + 0.05, f);                  // newel posts, top and bottom
          B(0.1, RAIL_H + 0.1, 0.1, RAIL, rx, 0, out.dist + len + 0.15, f);
          slopeRail(f, rx, out.dist + 0.05, top + RAIL_H, out.dist + len + 0.15, RAIL_H, posts);
          const [ax, az] = toWorld(k, sx * (s.stairHalf + 0.12), out.dist), [bx, bz] = toWorld(k, sx * (s.stairHalf + 0.12), out.dist + len + 0.2);
          discLine(ctx, ax, az, bx, bz, 0.15, 0.3);
        }
      }

      // A lantern at the outer end on the right of every long side
      if (k % 2 === 0) {
        const lx = out.half, lz = out.dist - 0.06;
        B(0.14, 1.5, 0.14, C.WOOD_D, lx, top, lz, f);
        B(0.32, 0.34, 0.32, lantern, lx, top + 1.5, lz, f);
        B(0.42, 0.08, 0.42, C.ROOF, lx, top + 1.84, lz, f);
        if (w) {
          const [wx, wz] = toWorld(k, lx, lz);
          (w.lamps || (w.lamps = [])).push({ x: wx, z: wz, y: y + top + 1.5, ground: y, kind: 'street' });
        }
      }
    }

    // ── The lanes through the stands: planks, hand rails on both walls, grey gate posts at the fence
    for (const k of s.lanes) {
      const f = grp(0, 0, 0, -k * Math.PI / 4, 1, g);
      B(s.laneHalf * 2, 0.04, s.standOut - s.standIn + 0.2, WOOD_TOP, 0, 0, (s.standIn + s.standOut) / 2 + 0.1, f);
      for (const sx of [-1, 1]) {
        const rx = sx * (s.laneHalf - 0.06), z1 = s.standIn, z2 = s.standOut + 0.2, n = Math.round((z2 - z1) / 1.2);
        B(0.08, 0.08, z2 - z1, RAIL, rx, RAIL_H, (z1 + z2) / 2, f);
        for (let i = 0; i <= n; i++) B(0.07, RAIL_H, 0.07, RAIL, rx, 0, z1 + (z2 - z1) * i / n, f);
        B(0.18, 1.35, 0.18, FENCE, sx * (s.laneHalf + 0.06), 0, s.fenceA, f);
        B(0.26, 0.1, 0.26, 0x76756f, sx * (s.laneHalf + 0.06), 1.35, s.fenceA, f);
        const [ax, az] = toWorld(k, sx * s.laneHalf, s.standIn), [bx, bz] = toWorld(k, sx * (s.laneHalf + 0.3), s.standOut);
        ctx.block({ rect: [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)] });
      }
    }

    // ── Umbrella tree growing through the north-west corner; a green parasol on the north stand
    const tc = cornerAt(s.standIn + depth * 1.5);
    acacia(x - tc, z - tc, 1.3, y);
    ctx.block({ x: x - tc, z: z - tc, r: 0.45 });
    {
      const pr = faceAt(PARASOL.k, s.standIn + depth - 0.1 - SEAT_D / 2);
      const [px, pz] = toWorld(PARASOL.k, PARASOL.along, pr.dist), ph = s.tierH;
      B(0.08, 2.3, 0.08, 0xe8e0cc, px - x, ph, pz - z, g);
      add(G.cone(1.6, 0.65, 8), C.SHOP, px - x, ph + 2.55, pz - z, g);
      B(0.14, 0.1, 0.14, 0xe8e0cc, px - x, ph + 2.85, pz - z, g);
      ctx.block({ x: px, z: pz, r: 0.15 });
    }

    // ── The sign on two posts behind the north-east corner, turned to face the ring
    {
      const k = 5, f = grp(0, 0, 0, -k * Math.PI / 4, 1, g), sd = faceAt(k, s.standOut).dist + 0.35;
      for (const sx of [-2.1, 2.1]) {
        B(0.3, top + 2.75, 0.3, C.WOOD_D, sx, 0, sd, f);
        B(0.4, 0.12, 0.4, C.WOOD, sx, top + 2.75, sd, f);
        const [bx, bz] = toWorld(k, sx, sd);
        ctx.block({ x: bx, z: bz, r: 0.25 });
      }
      B(4.9, 0.2, 0.3, C.WOOD, 0, top + 2.6, sd, f);
      const text = signText(), [sx, sz] = toWorld(k, 0, sd - 0.05);
      const sign = B(4.5, 1.15, 0.16, signMat(text), sx, y + top + 1.4, sz, w ? w.dynamicRoot : null);
      sign.rotation.y = -Math.PI / 4; // its face (+z) turned towards the middle
      built.push({ world: w, stage: s, sign, text });
    }

    // Standing on the slab, the tiers, the aisles or the stairs lifts people (and mounts) to that height
    if (w) w.lifts.push((px2, pz2) => stageGroundAt(s, px2, pz2));
  },
  draw2D(g, w, h) {
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2;
    const poly = (rr, color) => {
      g.fillStyle = color; g.beginPath();
      for (const [px, pz] of outline(rr, 2 - STAGE.corner)) g.lineTo(cx + px, cy + pz);
      g.closePath(); g.fill();
    };
    poly(r * 0.98, '#8a5530'); poly(r * 0.72, '#6f9e3c'); poly(r * 0.58, '#b8834c');
    g.fillStyle = '#fff'; g.font = '800 12px Nunito, sans-serif'; g.textAlign = 'center'; g.fillText(tt('play2.sanKhau'), cx, cy + 4);
  },
});
