/**
 * Walking that slides along what it bumps into (the player's step, player.js).
 *
 * A blocked step keeps the part of it that runs along the blocker: the step is projected on the
 * blocker's surface (its normal at the contact), then tried again, at most SLIDE_ITERS times so a
 * corner between two blockers is handled. Round blockers (trees, rocks, lamps) are walked round
 * even when met head on: the step turns to the side the player was already slipping to, at no less
 * than ROUND_MIN of its length. A flat wall met head on still stops the player.
 *
 * No imports: the module is pure so it can be tried outside the browser.
 */

const SLIDE_ITERS = 3;
const ROUND_MIN = 0.6;    // head on against a round blocker: walk round it at least this part of the step
const HEAD_ON = 0.35;     // projected step shorter than this part of the step = met head on
const EPS = 1e-6;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/**
 * The outward normal of what blocks a body of radius `r` at (x, z), or null when nothing does.
 * The blockers are those hit at (x, z); their normal is measured from (fx, fz), where the body
 * stands before the step (a normal taken inside a tree points the slide back into it).
 * Mirrors the hit test of Player.okAt: `obst` circles `{x, z, r}` and rects `{rect:[x1,z1,x2,z2]}`
 * grown by `r`, water rects skipped when `wade`; and the walk rects shrunk by `walkM`, outside of
 * which one may not stand.
 * @returns {{ nx: number, nz: number, round: {x:number,z:number,r:number}|null } | null}
 */
export function contactNormal(walk, obst, x, z, r, wade, walkM, fx = x, fz = z) {
  let nx = 0, nz = 0, n = 0, round = null, flat = false;
  for (const o of obst) {
    if (wade && o.water) continue;
    if (o.rect) {
      const [x1, z1, x2, z2] = o.rect;
      if (!(x > x1 - r && x < x2 + r && z > z1 - r && z < z2 + r)) continue;
      const cx = clamp(fx, x1, x2), cz = clamp(fz, z1, z2), dx = fx - cx, dz = fz - cz, d = Math.hypot(dx, dz);
      if (d > EPS) { nx += dx / d; nz += dz / d; }
      else { // centre inside the rect: out through the nearest side
        const sides = [[fx - x1, -1, 0], [x2 - fx, 1, 0], [fz - z1, 0, -1], [z2 - fz, 0, 1]].sort((u, v) => u[0] - v[0]);
        nx += sides[0][1]; nz += sides[0][2];
      }
      n++; flat = true;
    } else {
      if (Math.hypot(x - o.x, z - o.z) >= o.r + r) continue;
      const dx = fx - o.x, dz = fz - o.z, d = Math.hypot(dx, dz);
      if (d > EPS) { nx += dx / d; nz += dz / d; }
      n++; round = o;
    }
  }
  // Off the walkable ground: pushed back towards the nearest walk rect
  let inside = false, best = null;
  for (const w of walk) {
    const ax = w.x1 + walkM, az = w.z1 + walkM, bx = w.x2 - walkM, bz = w.z2 - walkM;
    if (x > ax && x < bx && z > az && z < bz) { inside = true; break; }
    if (ax >= bx || az >= bz) continue;
    const cx = clamp(x, ax, bx), cz = clamp(z, az, bz), d = Math.hypot(cx - x, cz - z);
    if (!best || d < best.d) best = { cx, cz, d };
  }
  if (!inside && best && best.d > EPS) { nx += (best.cx - x) / best.d; nz += (best.cz - z) / best.d; n++; flat = true; }
  const len = Math.hypot(nx, nz);
  if (!n || len < EPS) return null;
  return { nx: nx / len, nz: nz / len, round: flat || n > 1 ? null : round };
}

/**
 * One walking step from (x, z) by (dx, dz) that slides along blockers.
 * `ok(x, z)`: may one stand there; `normalAt(x, z, fx, fz)`: contactNormal of a step from (fx, fz) to there.
 * `side` (+1 / −1 / 0): the way the last head-on round blocker was walked round, kept by the caller
 * so the player does not flip between both sides frame after frame.
 * @returns {{ x: number, z: number, side: number }}
 */
export function slideStep(ok, normalAt, x, z, dx, dz, side = 0) {
  const full = Math.hypot(dx, dz);
  if (full < EPS) return { x, z, side };
  let mx = dx, mz = dz;
  for (let i = 0; i < SLIDE_ITERS; i++) {
    if (ok(x + mx, z + mz)) return { x: x + mx, z: z + mz, side: i === 0 ? 0 : side };
    const c = normalAt(x + mx, z + mz, x, z);
    if (!c) break;
    const into = mx * c.nx + mz * c.nz;
    if (into >= 0) break; // blocked while moving away from it: nothing sensible to slide on
    let tx = mx - into * c.nx, tz = mz - into * c.nz;
    const tl = Math.hypot(tx, tz), ml = Math.hypot(mx, mz);
    if (c.round && tl < HEAD_ON * ml) {
      // Head on into a tree: pick a side (the one already slipping to, else the remembered one)
      const px = -c.nz, pz = c.nx;
      let s = tl > EPS ? Math.sign(tx * px + tz * pz) : 0;
      if (!s) s = side || 1;
      side = s;
      const k = ROUND_MIN * ml;
      tx = px * s * k; tz = pz * s * k;
    } else if (tl < EPS) break;
    mx = tx; mz = tz;
  }
  // Last resort, the old axis slide (a tight spot the projection could not solve)
  if (ok(x + dx, z)) return { x: x + dx, z, side };
  if (ok(x, z + dz)) return { x, z: z + dz, side };
  return { x, z, side };
}
