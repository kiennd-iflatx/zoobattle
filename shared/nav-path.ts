/**
 * Nav path — grid path-finding shared by the server (event animals, nav-grid.js) and the
 * client (walking to a spot picked on the map, auto-walk.js, with buildWalkGrid).
 *
 * A grid is { W, H, CELL, ORIGIN_X, ORIGIN_Z, blocked: Uint8Array(W*H), region?: Int32Array }:
 * cell (gx, gz) covers [ORIGIN_X + gx*CELL, +CELL) × [ORIGIN_Z + gz*CELL, +CELL), 1 = blocked.
 * Paths are searched with 8-way A* on a binary heap (no corner cutting), then smoothed by
 * string pulling so walkers go straight where they can.
 *
 * Search scratch buffers are module-level typed arrays grown to the largest grid seen:
 * searches are synchronous, so every caller shares them and a path costs no allocation
 * beyond its result. The one source: nav-path.js only re-exports it for require.
 */

export interface Pt { x: number; z: number }
export interface NavGrid {
  W: number; H: number; CELL: number; ORIGIN_X: number; ORIGIN_Z: number;
  blocked: Uint8Array; region?: Int32Array; mainRegion?: number;
}

/** Grid cell [gx, gz] holding a world point (may be outside the grid). */
export const cellOf = (g: NavGrid, x: number, z: number): [number, number] =>
  [Math.floor((x - g.ORIGIN_X) / g.CELL), Math.floor((z - g.ORIGIN_Z) / g.CELL)];
/** World centre of a grid cell. */
export const cellCentre = (g: NavGrid, gx: number, gz: number): Pt =>
  ({ x: g.ORIGIN_X + (gx + 0.5) * g.CELL, z: g.ORIGIN_Z + (gz + 0.5) * g.CELL });
const inside = (g: NavGrid, gx: number, gz: number) => gx >= 0 && gz >= 0 && gx < g.W && gz < g.H;

/**
 * Connected-region label of every free cell (0 when blocked) and the label of the largest
 * region. Regions are 4-connected, which is exactly what the search can reach: a diagonal
 * step needs both orthogonal cells free.
 */
export function labelRegions(blocked: Uint8Array, W: number, H: number): { region: Int32Array; mainRegion: number } {
  const cells = W * H;
  const region = new Int32Array(cells);
  const stack = new Int32Array(cells);
  let next = 0, mainRegion = 0, mainSize = 0;
  for (let seed = 0; seed < cells; seed++) {
    if (blocked[seed] || region[seed]) continue;
    const label = ++next;
    let top = 0, size = 0;
    stack[top++] = seed; region[seed] = label;
    while (top > 0) {
      const i = stack[--top];
      size++;
      const gx = i % W;
      if (gx > 0 && !blocked[i - 1] && !region[i - 1]) { region[i - 1] = label; stack[top++] = i - 1; }
      if (gx < W - 1 && !blocked[i + 1] && !region[i + 1]) { region[i + 1] = label; stack[top++] = i + 1; }
      if (i >= W && !blocked[i - W] && !region[i - W]) { region[i - W] = label; stack[top++] = i - W; }
      if (i + W < cells && !blocked[i + W] && !region[i + W]) { region[i + W] = label; stack[top++] = i + W; }
    }
    if (size > mainSize) { mainSize = size; mainRegion = label; }
  }
  return { region, mainRegion };
}

/* ── A* ───────────────────────────────────────────────────────── */

let gScore = new Float64Array(0);
let fScore = new Float64Array(0);
let parent = new Int32Array(0);
let seenAt = new Int32Array(0);   // search generation that last touched the cell
let closedAt = new Int32Array(0); // search generation that closed the cell
let generation = 0;
let heapIdx = new Int32Array(1024);
let heapKey = new Float64Array(1024);
let heapSize = 0;

function ensureScratch(cells: number) {
  if (gScore.length >= cells) return;
  gScore = new Float64Array(cells); fScore = new Float64Array(cells);
  parent = new Int32Array(cells); seenAt = new Int32Array(cells); closedAt = new Int32Array(cells);
  generation = 0;
}

function heapPush(i: number, key: number) {
  if (heapSize === heapIdx.length) {
    const ni = new Int32Array(heapIdx.length * 2); ni.set(heapIdx); heapIdx = ni;
    const nk = new Float64Array(heapKey.length * 2); nk.set(heapKey); heapKey = nk;
  }
  let pos = heapSize++;
  while (pos > 0) {
    const up = (pos - 1) >> 1;
    if (heapKey[up] <= key) break;
    heapIdx[pos] = heapIdx[up]; heapKey[pos] = heapKey[up];
    pos = up;
  }
  heapIdx[pos] = i; heapKey[pos] = key;
}

/** Pop the smallest entry; its index is returned, its key left in `poppedKey`. */
let poppedKey = 0;
function heapPop(): number {
  const top = heapIdx[0];
  poppedKey = heapKey[0];
  const last = --heapSize;
  if (last > 0) {
    const i = heapIdx[last], key = heapKey[last];
    let pos = 0;
    for (;;) {
      let child = pos * 2 + 1;
      if (child >= last) break;
      if (child + 1 < last && heapKey[child + 1] < heapKey[child]) child++;
      if (heapKey[child] >= key) break;
      heapIdx[pos] = heapIdx[child]; heapKey[pos] = heapKey[child];
      pos = child;
    }
    heapIdx[pos] = i; heapKey[pos] = key;
  }
  return top;
}

// 8 neighbours: dx, dz, step cost
const DIRS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

/** Octile distance: the exact cost of an unobstructed 8-way walk. */
function heuristic(gx: number, gz: number, tx: number, tz: number) {
  const dx = Math.abs(gx - tx), dz = Math.abs(gz - tz);
  return dx > dz ? dx + (Math.SQRT2 - 1) * dz : dz + (Math.SQRT2 - 1) * dx;
}

/** A* over cell indices; returns the cell chain s..t or null. */
function search(g: NavGrid, s: number, t: number): number[] | null {
  const { W, H, blocked } = g;
  ensureScratch(W * H);
  const tx = t % W, tz = (t - tx) / W;
  const gen = ++generation;
  heapSize = 0;
  gScore[s] = 0; parent[s] = -1; seenAt[s] = gen;
  fScore[s] = heuristic(s % W, Math.floor(s / W), tx, tz);
  heapPush(s, fScore[s]);

  while (heapSize > 0) {
    const i = heapPop();
    if (closedAt[i] === gen || poppedKey > fScore[i]) continue; // stale entry
    if (i === t) break;
    closedAt[i] = gen;
    const gx = i % W, gz = (i - gx) / W;
    const gc = gScore[i];
    for (let d = 0; d < 8; d++) {
      const dx = DIRS[d][0], dz = DIRS[d][1];
      const nx = gx + dx, nz = gz + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const n = nz * W + nx;
      if (blocked[n] || closedAt[n] === gen) continue;
      // No corner cutting: a diagonal step needs both orthogonal neighbours free
      if (dx !== 0 && dz !== 0 && (blocked[gz * W + nx] || blocked[nz * W + gx])) continue;
      const ng = gc + DIRS[d][2];
      if (seenAt[n] === gen && ng >= gScore[n]) continue;
      seenAt[n] = gen;
      gScore[n] = ng;
      parent[n] = i;
      fScore[n] = ng + heuristic(nx, nz, tx, tz);
      heapPush(n, fScore[n]);
    }
  }
  if (seenAt[t] !== gen) return null;
  const chain: number[] = [];
  for (let i = t; i !== -1; i = parent[i]) chain.push(i);
  return chain.reverse();
}

/**
 * A path of world points from `from` to `to` around blocked cells (smoothed), or null when none exists.
 * The first point is `from` and the last `to`; both cells count as free for the search, so
 * a walker that drifted into a blocked cell can still leave it.
 */
export function findPath(g: NavGrid, from: Pt, to: Pt): Pt[] | null {
  const [sx, sz] = cellOf(g, from.x, from.z);
  const [tx, tz] = cellOf(g, to.x, to.z);
  if (!inside(g, sx, sz) || !inside(g, tx, tz)) return null;
  const { W, blocked } = g;
  const s = sz * W + sx, t = tz * W + tx;
  const wasS = blocked[s], wasT = blocked[t];
  blocked[s] = 0; blocked[t] = 0;
  try {
    if (s === t) return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }];
    const cells = search(g, s, t);
    if (!cells) return null;
    const pts = cells.map(i => cellCentre(g, i % W, Math.floor(i / W)));
    pts[0] = { x: from.x, z: from.z };
    pts[pts.length - 1] = { x: to.x, z: to.z };
    return smoothPath(g, pts);
  } finally {
    blocked[s] = wasS; blocked[t] = wasT;
  }
}

/* ── Smoothing ────────────────────────────────────────────────── */

/**
 * True when the straight segment a→b touches no blocked cell. Every cell the segment
 * passes through is visited (grid traversal, not sampling), and where it runs exactly
 * through a cell corner both cells beside the corner must be free too, the same rule as
 * the search's diagonal steps: a corner of a blocked cell is never grazed.
 */
export function lineOfSight(g: NavGrid, a: Pt, b: Pt): boolean {
  const { W, CELL, ORIGIN_X, ORIGIN_Z, blocked } = g;
  let [gx, gz] = cellOf(g, a.x, a.z);
  const [tx, tz] = cellOf(g, b.x, b.z);
  const free = (x: number, z: number) => inside(g, x, z) && !blocked[z * W + x];
  if (!free(gx, gz) || !free(tx, tz)) return false;
  const dx = b.x - a.x, dz = b.z - a.z;
  const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
  // Parametric (0..1) length of one cell along each axis, and of the way to the next cell edge
  const tDeltaX = dx !== 0 ? CELL / Math.abs(dx) : Infinity;
  const tDeltaZ = dz !== 0 ? CELL / Math.abs(dz) : Infinity;
  let tMaxX = dx !== 0 ? (ORIGIN_X + (gx + (stepX > 0 ? 1 : 0)) * CELL - a.x) / dx : Infinity;
  let tMaxZ = dz !== 0 ? (ORIGIN_Z + (gz + (stepZ > 0 ? 1 : 0)) * CELL - a.z) / dz : Infinity;
  const guard = Math.abs(tx - gx) + Math.abs(tz - gz) + 2;
  for (let n = 0; n < guard; n++) {
    // Done once the rest of the segment ends in this cell (or exactly on its edge)
    if ((gx === tx && gz === tz) || Math.min(tMaxX, tMaxZ) >= 1 - 1e-9) return true;
    if (Math.abs(tMaxX - tMaxZ) < 1e-9) {
      if (!free(gx + stepX, gz) || !free(gx, gz + stepZ)) return false;
      gx += stepX; gz += stepZ; tMaxX += tDeltaX; tMaxZ += tDeltaZ;
    } else if (tMaxX < tMaxZ) { gx += stepX; tMaxX += tDeltaX; }
    else { gz += stepZ; tMaxZ += tDeltaZ; }
    if (!free(gx, gz)) return false;
  }
  return false;
}

/** String pulling: keep a waypoint only when the straight run to the next kept one is blocked. */
export function smoothPath(g: NavGrid, pts: Pt[]): Pt[] {
  if (pts.length <= 2) return pts;
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = i + 1;
    while (j + 1 < pts.length && lineOfSight(g, pts[i], pts[j + 1])) j++;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

/* ── Queries ──────────────────────────────────────────────────── */

/** Region label of the free cell holding `p`, 0 when blocked, off the grid or unlabelled. */
export function regionAt(g: NavGrid, p: Pt): number {
  const [gx, gz] = cellOf(g, p.x, p.z);
  return inside(g, gx, gz) && g.region ? g.region[gz * g.W + gx] : 0;
}

/**
 * `p` itself when it stands in a free cell, else the centre of the nearest free cell within
 * `maxRadius` metres, else `p` unchanged. With `region` (a label, e.g. `grid.mainRegion`)
 * only cells of that region count, so the spot is reachable from the rest of it.
 */
export function nearestFreeCell(g: NavGrid, p: Pt, maxRadius = 12, region = 0): Pt {
  const { W, blocked } = g;
  const ok = (i: number) => !blocked[i] && (region === 0 || (!!g.region && g.region[i] === region));
  const [cx, cz] = cellOf(g, p.x, p.z);
  if (inside(g, cx, cz) && ok(cz * W + cx)) return p;
  const maxR = Math.ceil(maxRadius / g.CELL);
  let best = null as Pt | null, bestD = Infinity; // `as`: assigned in a closure, so no narrowing to null
  const consider = (gx: number, gz: number) => {
    if (!inside(g, gx, gz) || !ok(gz * W + gx)) return;
    const c = cellCentre(g, gx, gz);
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    if (d < bestD) { bestD = d; best = c; }
  };
  for (let r = 1; r <= maxR; r++) {
    for (let gx = cx - r; gx <= cx + r; gx++) { consider(gx, cz - r); consider(gx, cz + r); }
    for (let gz = cz - r + 1; gz <= cz + r - 1; gz++) { consider(cx - r, gz); consider(cx + r, gz); }
    // Every cell of the next ring is at least (r + 0.5) cells away: nothing closer is left
    if (best && bestD <= (r + 0.5) * g.CELL) break;
  }
  return best && bestD <= maxRadius ? best : p;
}

/**
 * A route on the grid from `from` to (as near as one can stand to) `to`: { start, target, path }
 * (path from `from`), or { error: 'start' | 'unreachable' }. The start is the free cell next to
 * `from` (one may stand brushing a fence); when its region cannot reach the target but a cell of
 * the main region is within `hop` metres, the walk starts there: a coarse grid cuts off a cell or
 * two of a narrow band a walker fits in (a stand tier between a tree and the railing), and the one
 * standing in it is not shut in.
 */
export function planOnGrid(g: NavGrid, from: Pt, to: Pt, { snapMax = 6, startMax = 3, hop = 1.2 }: { snapMax?: number; startMax?: number; hop?: number } = {}):
  { start: Pt; target: Pt; path: Pt[] } | { error: 'start' | 'unreachable' } {
  let start = nearestFreeCell(g, from, startMax), reg = regionAt(g, start);
  let target: Pt | null = reg ? nearestFreeCell(g, to, snapMax, reg) : null;
  if (!reg || !target || regionAt(g, target) !== reg) {
    const near = nearestFreeCell(g, from, hop, g.mainRegion);
    if (g.mainRegion && regionAt(g, near) === g.mainRegion) {
      start = near; reg = g.mainRegion; target = nearestFreeCell(g, to, snapMax, reg);
    }
  }
  if (!reg) return { error: 'start' };
  if (!target || regionAt(g, target) !== reg) return { error: 'unreachable' };
  const path = findPath(g, start, target);
  if (!path) return { error: 'unreachable' };
  if (start !== from && Math.hypot(start.x - from.x, start.z - from.z) > 1e-6) path.unshift({ x: from.x, z: from.z });
  return { start, target, path };
}


/* ── A walk grid from rects ───────────────────────────────────── */

export interface WalkRect { x1: number; z1: number; x2: number; z2: number }
export type Obstacle = { rect: number[] } | { x: number; z: number; r: number; rect?: undefined };

/**
 * The grid of where a walker of radius `pad` may stand: free inside the `walk` rects (each
 * { x1, z1, x2, z2 }, kept `margin` m from their edges), blocked within `pad` of an obstacle
 * ({ rect: [x1, z1, x2, z2] } tested as a box grown by `pad`, or a circle { x, z, r }).
 * Covers the walk rects' bounding box; region labels included. Null without walk rects.
 */
export function buildWalkGrid({ walk, obstacles = [], cell = 0.6, margin = 0.3, pad = 0.46 }:
  { walk: WalkRect[]; obstacles?: Obstacle[]; cell?: number; margin?: number; pad?: number }): NavGrid | null {
  let x1 = Infinity, z1 = Infinity, x2 = -Infinity, z2 = -Infinity;
  for (const w of walk) { x1 = Math.min(x1, w.x1); z1 = Math.min(z1, w.z1); x2 = Math.max(x2, w.x2); z2 = Math.max(z2, w.z2); }
  if (!isFinite(x1)) return null;
  const W = Math.max(1, Math.ceil((x2 - x1) / cell)), H = Math.max(1, Math.ceil((z2 - z1) / cell));
  const blocked = new Uint8Array(W * H).fill(1);
  const span = (a: number, b: number, origin: number, n: number) =>
    [Math.max(0, Math.ceil((a - origin) / cell - 0.5)), Math.min(n - 1, Math.floor((b - origin) / cell - 0.5))];
  /** Every cell whose centre lies inside [ax, bx] × [az, bz], with its centre. */
  const each = (ax: number, az: number, bx: number, bz: number, fn: (i: number, cx: number, cz: number) => void) => {
    const [gx1, gx2] = span(ax, bx, x1, W), [gz1, gz2] = span(az, bz, z1, H);
    for (let gz = gz1; gz <= gz2; gz++) for (let gx = gx1; gx <= gx2; gx++) fn(gz * W + gx, x1 + (gx + 0.5) * cell, z1 + (gz + 0.5) * cell);
  };
  for (const w of walk) each(w.x1 + margin, w.z1 + margin, w.x2 - margin, w.z2 - margin, i => { blocked[i] = 0; });
  for (const o of obstacles) {
    if (o.rect) each(o.rect[0] - pad, o.rect[1] - pad, o.rect[2] + pad, o.rect[3] + pad, i => { blocked[i] = 1; });
    else if (typeof o.r === 'number') {
      const c = o, R = c.r + pad;
      each(c.x - R, c.z - R, c.x + R, c.z + R, (i, cx, cz) => { if (Math.hypot(cx - c.x, cz - c.z) < R) blocked[i] = 1; });
    }
  }
  const { region, mainRegion } = labelRegions(blocked, W, H);
  return { W, H, CELL: cell, ORIGIN_X: x1, ORIGIN_Z: z1, blocked, region, mainRegion };
}
