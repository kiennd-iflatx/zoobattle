import { TAU, rand, clamp, dist, headingTo, wrapAngle } from './util.js';

/* ==========================================================================
 * 8. NAV
 * ========================================================================== */
/** `wade`: blockers tagged water (the river) do not count (a racer on a wading mount). */
function hitsObst(obst, x, z, r, ignore, wade) {
  for (const o of obst) {
    if (o === ignore || (wade && o.water)) continue;
    if (o.rect) { if (x > o.rect[0] - r && x < o.rect[2] + r && z > o.rect[1] - r && z < o.rect[3] + r) return true; }
    else if (dist(x, z, o.x, o.z) < o.r + r) return true;
  }
  return false;
}
/**
 * How far (m) the point is inside the margin of a blocker (its shape grown by the walker's radius `r`), 0 outside every one:
 * the move-guard's `depth` (server/src/move-guard.js) for a body with a radius. `wade`: water does not count.
 */
function obstDepth(obst, x, z, r, wade) {
  let d = 0;
  for (const o of obst) {
    if (wade && o.water) continue;
    if (o.rect) {
      const [x1, z1, x2, z2] = o.rect;
      if (x > x1 - r && x < x2 + r && z > z1 - r && z < z2 + r) d = Math.max(d, Math.min(x - (x1 - r), x2 + r - x, z - (z1 - r), z2 + r - z));
    } else { const k = o.r + r - dist(x, z, o.x, o.z); if (k > 0) d = Math.max(d, k); }
  }
  return d;
}
/**
 * A step by (dx, dz) of a walker already inside a blocker's margin (a spot 0.2 m from the pond: the fishing seat): it may
 * leave it or slide along it but never go deeper (as the server's move-guard lets a body out of a bad spot, never further in),
 * so the edge stops it smoothly instead of the server pulling it back out of the water. @returns {{ x: number, z: number }}
 */
function stuckStep(obst, x, z, dx, dz, r, wade) {
  const cur = obstDepth(obst, x, z, r, wade), ok = (sx, sz) => obstDepth(obst, x + sx, z + sz, r, wade) <= cur + 1e-6;
  if (ok(dx, dz)) return { x: x + dx, z: z + dz };
  if (ok(dx, 0)) return { x: x + dx, z };
  if (ok(0, dz)) return { x, z: z + dz };
  return { x, z };
}
/** True when the point is inside the space's own shape, `m` away from its edges; a plain space is its whole rectangle. */
const inParts = (sp, x, z, m = 0) => !sp.parts || sp.parts.some(([x1, z1, x2, z2]) => x >= x1 + m && x <= x2 - m && z >= z1 + m && z <= z2 - m);
function randPoint(sp, r, near, rad, farFrom) {
  for (let i = 0; i < 40; i++) {
    let x, z;
    if (near) { const a = Math.random() * TAU, d = rand(rad * 0.5, rad); x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d; }
    else { x = rand(sp.x1 + r, sp.x2 - r); z = rand(sp.z1 + r, sp.z2 - r); }
    if (x < sp.x1 + r || x > sp.x2 - r || z < sp.z1 + r || z > sp.z2 - r) continue;
    if (!inParts(sp, x, z, r)) continue;
    if (farFrom && dist(x, z, farFrom.x, farFrom.z) < 4) continue;
    if (!hitsObst(sp.obst, x, z, r + 0.2)) return { x, z };
  }
  const [x1, z1, x2, z2] = sp.parts ? sp.parts[0] : [sp.x1, sp.z1, sp.x2, sp.z2];
  return { x: (x1 + x2) / 2, z: (z1 + z2) / 2 };
}
/**
 * The obstacles near a point, from a grid of CELL_M cells built once per obstacle list (rebuilt when the list
 * changes: its length or its last entry). A zoo holds ~1 300 obstacles and pushOut checked every one for every
 * animal on every step (7% of a slow device's CPU in a crowd); a cell lists those whose box, grown by PAD_M, touches
 * it, in list order, so pushOut meets the same obstacles in the same order. PAD_M covers an agent's reach plus the
 * deepest push one obstacle gives (circle r ≤ 2.1 + agent r ≤ 1.7); bigger agents use the whole list.
 */
const CELL_M = 6, PAD_M = 6, NEAR_MAX_R = 2;
const obstGrids = new WeakMap();
function obstGrid(list) {
  let g = obstGrids.get(list);
  const last = list[list.length - 1];
  if (g && g.len === list.length && g.last === last) return g;
  g = { len: list.length, last, cells: new Map() };
  for (const o of list) {
    const [x1, z1, x2, z2] = o.rect ? o.rect : [o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r];
    const cx1 = Math.floor((x1 - PAD_M) / CELL_M), cx2 = Math.floor((x2 + PAD_M) / CELL_M);
    const cz1 = Math.floor((z1 - PAD_M) / CELL_M), cz2 = Math.floor((z2 + PAD_M) / CELL_M);
    for (let cx = cx1; cx <= cx2; cx++) for (let cz = cz1; cz <= cz2; cz++) {
      const k = cx * 65536 + cz;
      let c = g.cells.get(k);
      if (!c) g.cells.set(k, c = []);
      c.push(o);
    }
  }
  obstGrids.set(list, g);
  return g;
}
const NONE = [];
/** The obstacles pushOut must look at for `a` (pure lookup): its cell's, or the whole list. */
export function obstNear(list, p, r) {
  if (list.length < 32 || r > NEAR_MAX_R) return list;
  const near = obstGrid(list).cells.get(Math.floor(p.x / CELL_M) * 65536 + Math.floor(p.z / CELL_M)) || NONE;
  // standing inside a rectangle: pushed out to its nearest side, maybe far: the whole list, as before
  for (const o of near) if (o.rect && p.x > o.rect[0] && p.x < o.rect[2] && p.z > o.rect[1] && p.z < o.rect[3]) return list;
  return near;
}
function pushOut(a) {
  const p = a.g.position, sp = a.sp;
  for (const o of obstNear(sp.obst, p, a.r)) {
    if (o === a.ignore) continue;
    if (o.rect) {
      const cx = clamp(p.x, o.rect[0], o.rect[2]), cz = clamp(p.z, o.rect[1], o.rect[3]);
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d === 0) {
        const [gap, ex, ez] = [[p.x - o.rect[0], -1, 0], [o.rect[2] - p.x, 1, 0], [p.z - o.rect[1], 0, -1], [o.rect[3] - p.z, 0, 1]]
          .sort((u, v) => u[0] - v[0])[0];
        p.x += ex * (gap + a.r); p.z += ez * (gap + a.r);
      } else if (d < a.r) { p.x += dx / d * (a.r - d); p.z += dz / d * (a.r - d); }
    } else {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + a.r;
      if (d < m && d > 1e-4) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); }
    }
  }
  // Keep inside the space: its rectangle, or the nearest of its parts
  const m = a.r * 0.4;
  let best = null;
  for (const [x1, z1, x2, z2] of sp.parts || [[sp.x1, sp.z1, sp.x2, sp.z2]]) {
    const x = clamp(p.x, x1 + m, x2 - m), z = clamp(p.z, z1 + m, z2 - m), d = dist(x, z, p.x, p.z);
    if (!best || d < best.d) best = { x, z, d };
  }
  p.x = best.x; p.z = best.z;
}
const FIXED_STATES = { rest: 1, sit: 1, drinking: 1 };
/** Agent đứng yên không bị đẩy: nằm/ngồi/uống, hoặc đang dùng điểm giữ chỗ. */
const isFixed = a => !!FIXED_STATES[a.state] || !!a.posture || (a.state === 'stand' && !!a.slot);
/** Push one pair apart when they overlap (separate's body). */
function separatePair(a, b) {
  // Two players from the network: the server says where they stand, nothing to push apart here
  if (a.isRemotePlayer && b.isRemotePlayer) return;
  // Two companions: each keeps its formation spot (ai.js squadSpotFor), so they never need pushing apart (a crowd's squads were most of the pairs)
  if (a.isPet && b.isPet) return;
  const pa = a.g.position, pb = b.g.position;
  const dx = pb.x - pa.x, dz = pb.z - pa.z, m = a.r + b.r;
  if (dx > m || dx < -m || dz > m || dz < -m) return;
  const d = Math.hypot(dx, dz);
  if (d >= m || d < 1e-4) return;
  const fa = isFixed(a), fb = isFixed(b);
  if (fa && fb) return;
  // A make-believe walker (zoo-walkers.js) makes way for a player and never pushes one; seated, it is passed through
  const ya = a.walker && (b.controlled || b.isRemotePlayer), yb = b.walker && (a.controlled || a.isRemotePlayer);
  if ((ya && fa) || (yb && fb)) return;
  const wa = ya ? 1 : yb ? 0 : fa ? 0 : fb ? 1 : 0.5, ov = m - d;
  pa.x -= dx / d * ov * wa; pa.z -= dz / d * ov * wa;
  pb.x += dx / d * ov * (1 - wa); pb.z += dz / d * ov * (1 - wa);
}
/**
 * Push overlapping agents of a space apart. A crowd (hundreds of players, each with a Linh Thú team, all agents of
 * one space) made the all-pairs loop the costliest thing of a frame (44% of the CPU at 280 players): past a few dozen
 * agents a spatial grid of cells as wide as the largest pair reach (2 × the largest r) is used, so only agents in the
 * same or a neighbouring cell are compared. Two that overlap are always in neighbouring cells: the same pushes.
 */
const GRID_FROM = 48;
const cellBuckets = new Map();
/**
 * Left out of a crowd's pushes: what this screen does not draw (crowd-lod.js: a follower left out, a far or hidden
 * player; app.js: anything off camera, `g.visible === false`). Off camera they overlap unseen and are pushed apart
 * the moment they come back in view (the camera margin keeps that off screen): 5 ms a frame on a 2015 iPad saved.
 */
const crowdOut = a => a._crowdOff || a._crowdFar || a._crowd || (a.g.visible === false && !a.controlled && !a._crowdInst); // (a batched one is drawn: crowd-instanced.js)
function separate(sp) {
  let L = sp.agents, n = L.length;
  if (n < GRID_FROM) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) separatePair(L[i], L[j]);
    return;
  }
  // a crowd: those not drawn here are not pushed nor push (nothing on screen to keep apart; they are pushed
  // again the moment they are drawn)
  if (L.some(crowdOut)) { L = L.filter(a => !crowdOut(a)); n = L.length; }
  let maxR = 0.1;
  for (let i = 0; i < n; i++) if (L[i].r > maxR) maxR = L[i].r;
  const cell = maxR * 2;
  for (const b of cellBuckets.values()) b.length = 0;
  const cx = new Int32Array(n), cz = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const p = L[i].g.position, x = Math.floor(p.x / cell), z = Math.floor(p.z / cell);
    cx[i] = x; cz[i] = z;
    const k = x * 65536 + z;
    let b = cellBuckets.get(k);
    if (!b) { b = []; cellBuckets.set(k, b); }
    b.push(i);
  }
  for (let i = 0; i < n; i++) {
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      const b = cellBuckets.get((cx[i] + ox) * 65536 + (cz[i] + oz));
      if (!b) continue;
      for (let q = 0; q < b.length; q++) { const j = b[q]; if (j > i) separatePair(L[i], L[j]); }
    }
  }
  if (cellBuckets.size > 4096) cellBuckets.clear(); // a big map visited once: do not keep its empty cells forever
}
function turnTo(a, want, dt) { a.heading += clamp(wrapAngle(want - a.heading), -a.turn * dt, a.turn * dt); }
function steer(a, tx, tz, speed, dt) {
  const p = a.g.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  a._px = p.x; a._pz = p.z; a._want = 0; // for stalled(): where this step started, how far it meant to go
  if (d < 0.05) { a.vel = 0; return d; }
  const want = headingTo(dx, dz);
  turnTo(a, want, dt);
  const diff = Math.abs(wrapAngle(a.heading - want));
  const stepLen = Math.min(speed * Math.max(0, Math.cos(Math.min(diff, 1.57))) * dt, d);
  p.x += Math.cos(a.heading) * stepLen; p.z -= Math.sin(a.heading) * stepLen;
  a.vel = dt > 0 ? stepLen / dt : 0;
  a._want = stepLen;
  return d;
}

/**
 * Seconds an agent has been walking without getting anywhere. steer() reports the step it MEANT to
 * take (a.vel); the collision pass that runs after the AI can push the agent straight back (into a
 * fence, a bench), so judging by a.vel it would walk on the spot until its time ran out. Call it
 * just before steer(): it compares where the agent stands now with where the last step started.
 */
function stalled(a, dt) {
  if (a._want > 1e-3) {
    const p = a.g.position;
    a.stuck = Math.hypot(p.x - a._px, p.z - a._pz) < a._want * 0.3 ? a.stuck + dt : 0;
  }
  return a.stuck;
}

export { inParts, hitsObst, obstDepth, stuckStep, randPoint, pushOut, separate, turnTo, steer, stalled, isFixed, FIXED_STATES };
