/**
 * World life — the pure part (no three.js, no DOM): how lively a player's world should be and where
 * its make-believe tourists may walk. world-life.js does the drawing and the moving.
 *
 *  - lifeConfig(data): the knobs of game-data playerZoo.life over built-in defaults.
 *  - worldRichness(stamps, animals, buildItems, knobs): a score from what the owner built.
 *  - touristTarget(score, quality, mood, knobs): how many tourists walk round (0 in an empty world).
 *  - lifeBudget(quality, knobs): caps per graphics level (tourists, birds, butterflies, fireflies).
 *  - buildLifeGrid(...): a walk grid on the map cells (1.2 m): blocked where props, walls, pens and
 *    tanks stand, floor where the owner laid floor tiles, `reach` = cells joined to the entrance.
 *  - findLifePath(grid, from, to): weighted A* that prefers floor tiles (paths), smoothed so a
 *    walker cuts across grass freely but keeps to a paved path while on one.
 *
 * Tourists are client-only scenery: they never block players and the server never hears of them.
 */

/* ── Knobs ────────────────────────────────────────────────────── */

const DEFAULTS = {
  richness: { animal: 4, item: 0.5, wall: 0.05, floor: 0.03, shop: 5, seat: 1.5 },
  touristFrom: 3,           // score below this: nobody comes
  pointsPerTourist: 18,     // one more tourist per this many points over touristFrom
  cap: { low: 4, medium: 9, high: 14 },
  nightShare: 0.35,         // share of tourists still about at full night
  rainShare: 0.5,
  wild: { low: [0, 6, 10], medium: [5, 10, 22], high: [9, 16, 36] }, // birds, butterflies, fireflies
  momentEverySec: [35, 80],
  talkEverySec: [16, 34],
  grassCost: 2.4,           // a step on grass costs this many steps on a floor tile
  food: {},
  thieves: ['monkey'],
  trees: [], flowers: [], glow: [],
  lines: {},
};

/** The knobs: game-data playerZoo.life over the defaults (a missing or partial section still works). */
export function lifeConfig(data) {
  const d = data && typeof data === 'object' ? data : {};
  const out = { ...DEFAULTS, ...d };
  out.richness = { ...DEFAULTS.richness, ...(d.richness || {}) };
  out.cap = { ...DEFAULTS.cap, ...(d.cap || {}) };
  out.wild = { ...DEFAULTS.wild, ...(d.wild || {}) };
  out.lines = { ...(d.lines || {}) };
  return out;
}

/* ── How lively ───────────────────────────────────────────────── */

const SEAT_TOOLS = /bench|swing|picnic/;

/**
 * Score of a world from its build: every animal, every placed item (walls and floor tiles count a
 * little), food/drink stalls and seats a lot more — the things tourists come for.
 * @param {{tool:string}[]} stamps the owner's placed items
 * @param {number} animals how many animals live there
 * @param {Object<string, {cat?:string, floor?:boolean, enclose?:boolean, interact?:{fullness?:number}}>} buildItems
 */
export function worldRichness(stamps, animals, buildItems, knobs) {
  const k = (knobs || DEFAULTS).richness || DEFAULTS.richness;
  const out = { score: 0, items: 0, walls: 0, floors: 0, shops: 0, seats: 0, animals: Math.max(0, animals | 0) };
  for (const s of stamps || []) {
    const bi = buildItems && buildItems[s.tool];
    if (!bi) continue;
    if (bi.floor) out.floors++;
    else if (bi.enclose || bi.cat === 'fence' || bi.cat === 'gate') out.walls++;
    else {
      out.items++;
      if (bi.interact && bi.interact.fullness) out.shops++;
      if (SEAT_TOOLS.test(s.tool)) out.seats++;
    }
  }
  out.score = out.animals * k.animal + out.items * k.item + out.walls * k.wall + out.floors * k.floor
    + out.shops * k.shop + out.seats * k.seat;
  return out;
}

/** Caps for a graphics level ('low' | 'medium' | 'high'). */
export function lifeBudget(quality, knobs) {
  const K = knobs || DEFAULTS;
  const q = K.cap[quality] != null ? quality : 'medium';
  const wild = K.wild[q] || DEFAULTS.wild[q] || [0, 0, 0];
  return { tourists: Math.max(0, K.cap[q] | 0), birds: wild[0] | 0, butterflies: wild[1] | 0, fireflies: wild[2] | 0 };
}

/**
 * How many tourists walk round a world of this score: none below `touristFrom`, then one more per
 * `pointsPerTourist`, capped by the graphics level; fewer at night and in the rain.
 * @param {{night?:number, rain?:boolean}} [mood] night 0..1
 */
export function touristTarget(score, quality, mood, knobs) {
  const K = knobs || DEFAULTS;
  if (!(score >= K.touristFrom)) return 0;
  const cap = lifeBudget(quality, K).tourists;
  let n = Math.min(cap, 1 + Math.floor((score - K.touristFrom) / Math.max(1, K.pointsPerTourist)));
  const night = mood && mood.night ? Math.min(1, Math.max(0, mood.night)) : 0;
  let share = 1 - (1 - K.nightShare) * night;
  if (mood && mood.rain) share *= K.rainShare;
  if (n > 0) n = Math.max(1, Math.round(n * share));
  return n;
}

/* ── Walk grid ────────────────────────────────────────────────── */

/** The cells an item covers after a quarter turn (a 2×1 bench laid sideways covers 1×2). */
export function effDims(w, h, yaw) {
  const q = ((Math.round((yaw || 0) / (Math.PI / 2)) % 2) + 2) % 2;
  return q ? [h || 1, w || 1] : [w || 1, h || 1];
}

/** World centre of a stamp's footprint. */
export function stampCentre(s, G) {
  const [ew, eh] = effDims(s.w, s.h, s.yaw);
  return { x: G.ORIGIN_X + (s.gx + ew / 2) * G.CELL, z: G.ORIGIN_Z + (s.gz + eh / 2) * G.CELL };
}

const SHRINK = 0.12; // a cell counts as blocked when a padded blocker reaches this far into it

/**
 * The tourists' walk grid on the map cells, each split `res` × `res` (res 2: 0.6 m cells, fine
 * enough for the aisles of a busy build).
 * @param {object} o
 * @param {{W:number,H:number,CELL:number,ORIGIN_X:number,ORIGIN_Z:number}} o.grid the map grid (GRID)
 * @param {number} [o.res] sub-cells per map cell along each side
 * @param {{x1:number,z1:number,x2:number,z2:number}[]} o.walk walkable rects (world.walk)
 * @param {({rect:number[]}|{x:number,z:number,r:number})[]} o.obstacles player blockers (world.playerObst)
 * @param {{gx:number,gz:number,w:number,h:number,yaw?:number}[]} [o.floors] floor tiles
 * @param {{gx:number,gz:number,w:number,h:number,yaw?:number}[]} [o.solid] footprints that are always
 *   closed to tourists (walls, gates, pens, tanks): they never walk into a pen
 * @param {{x:number,z:number}} [o.entrance] where tourists come in; `reach` is the area joined to it
 * @param {number} [o.pad] walker radius
 */
export function buildLifeGrid({ grid, res = 1, walk, obstacles = [], floors = [], solid = [], entrance = null, pad = 0.3 }) {
  const W = grid.W * res, H = grid.H * res, CELL = grid.CELL / res, OX = grid.ORIGIN_X, OZ = grid.ORIGIN_Z;
  const n = W * H;
  const blocked = new Uint8Array(n).fill(1);
  const floor = new Uint8Array(n);
  const reach = new Uint8Array(n);
  // Free where the cell centre is well inside a walk rect
  const m = pad + 0.1;
  for (const w of walk || []) {
    const gx1 = Math.max(0, Math.ceil((w.x1 + m - OX) / CELL - 0.5)), gx2 = Math.min(W - 1, Math.floor((w.x2 - m - OX) / CELL - 0.5));
    const gz1 = Math.max(0, Math.ceil((w.z1 + m - OZ) / CELL - 0.5)), gz2 = Math.min(H - 1, Math.floor((w.z2 - m - OZ) / CELL - 0.5));
    for (let gz = gz1; gz <= gz2; gz++) for (let gx = gx1; gx <= gx2; gx++) blocked[gz * W + gx] = 0;
  }
  // Blockers, padded by the walker's radius, close every cell they reach into
  const cellRange = (a, b, origin, N) => [
    Math.max(0, Math.floor((a - origin) / CELL)), Math.min(N - 1, Math.floor((b - origin) / CELL)),
  ];
  for (const o of obstacles) {
    if (!o) continue;
    if (o.rect) {
      const x1 = o.rect[0] - pad, z1 = o.rect[1] - pad, x2 = o.rect[2] + pad, z2 = o.rect[3] + pad;
      const [gx1, gx2] = cellRange(x1, x2, OX, W);
      const [gz1, gz2] = cellRange(z1, z2, OZ, H);
      for (let gz = gz1; gz <= gz2; gz++) for (let gx = gx1; gx <= gx2; gx++) {
        const cx1 = OX + gx * CELL + SHRINK, cx2 = OX + (gx + 1) * CELL - SHRINK;
        const cz1 = OZ + gz * CELL + SHRINK, cz2 = OZ + (gz + 1) * CELL - SHRINK;
        if (x2 > cx1 && x1 < cx2 && z2 > cz1 && z1 < cz2) blocked[gz * W + gx] = 1;
      }
    } else if (typeof o.r === 'number') {
      if (o.r <= 0.02) continue; // walk-through ground detail
      const R = o.r + pad;
      const [gx1, gx2] = cellRange(o.x - R, o.x + R, OX, W);
      const [gz1, gz2] = cellRange(o.z - R, o.z + R, OZ, H);
      for (let gz = gz1; gz <= gz2; gz++) for (let gx = gx1; gx <= gx2; gx++) {
        const cx1 = OX + gx * CELL + SHRINK, cx2 = OX + (gx + 1) * CELL - SHRINK;
        const cz1 = OZ + gz * CELL + SHRINK, cz2 = OZ + (gz + 1) * CELL - SHRINK;
        const nx = Math.max(cx1, Math.min(o.x, cx2)), nz = Math.max(cz1, Math.min(o.z, cz2));
        if ((nx - o.x) * (nx - o.x) + (nz - o.z) * (nz - o.z) < R * R) blocked[gz * W + gx] = 1;
      }
    }
  }
  const eachCell = (list, fn) => {
    for (const s of list || []) {
      const [ew, eh] = effDims(s.w, s.h, s.yaw);
      for (let dz = 0; dz < eh * res; dz++) for (let dx = 0; dx < ew * res; dx++) {
        const x = s.gx * res + dx, z = s.gz * res + dz;
        if (x >= 0 && z >= 0 && x < W && z < H) fn(z * W + x);
      }
    }
  };
  eachCell(solid, i => { blocked[i] = 1; });
  eachCell(floors, i => { floor[i] = 1; });
  const g = { W, H, CELL, ORIGIN_X: OX, ORIGIN_Z: OZ, blocked, floor, reach, reachCells: null, floorCells: null, entrance: null };
  // The area joined to the entrance (8-way, no corner cutting, same as the paths)
  let start = -1;
  if (entrance) {
    const e = nearestFree(g, entrance.x, entrance.z, 10, false);
    if (e >= 0) start = e;
  }
  if (start < 0) { // no entrance given or it is walled in: the biggest open area
    start = biggestArea(g);
  }
  const cells = [], floors2 = [];
  if (start >= 0) {
    const stack = [start];
    reach[start] = 1;
    while (stack.length) {
      const i = stack.pop();
      cells.push(i);
      if (floor[i]) floors2.push(i);
      const x = i % W, z = (i - x) / W;
      for (let d = 0; d < 8; d++) {
        const dx = DX[d], dz = DZ[d], nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        const j = nz * W + nx;
        if (blocked[j] || reach[j]) continue;
        if (dx && dz && (blocked[z * W + nx] || blocked[nz * W + x])) continue;
        reach[j] = 1; stack.push(j);
      }
    }
    g.entrance = cellCentre(g, start);
  }
  g.reachCells = Int32Array.from(cells);
  g.floorCells = Int32Array.from(floors2);
  return g;
}

function biggestArea(g) {
  const { W, H, blocked } = g, seen = new Uint8Array(W * H);
  let best = -1, bestN = 0;
  for (let i = 0; i < W * H; i++) {
    if (blocked[i] || seen[i]) continue;
    let count = 0;
    const stack = [i]; seen[i] = 1;
    while (stack.length) {
      const c = stack.pop(); count++;
      const x = c % W;
      if (x > 0 && !blocked[c - 1] && !seen[c - 1]) { seen[c - 1] = 1; stack.push(c - 1); }
      if (x < W - 1 && !blocked[c + 1] && !seen[c + 1]) { seen[c + 1] = 1; stack.push(c + 1); }
      if (c >= W && !blocked[c - W] && !seen[c - W]) { seen[c - W] = 1; stack.push(c - W); }
      if (c + W < W * H && !blocked[c + W] && !seen[c + W]) { seen[c + W] = 1; stack.push(c + W); }
    }
    if (count > bestN) { bestN = count; best = i; }
  }
  return best;
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DZ = [0, 0, 1, -1, 1, -1, 1, -1];
const DC = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

/** Index of the cell holding (x, z), or -1 off the grid. */
export function cellIndex(g, x, z) {
  const gx = Math.floor((x - g.ORIGIN_X) / g.CELL), gz = Math.floor((z - g.ORIGIN_Z) / g.CELL);
  return gx < 0 || gz < 0 || gx >= g.W || gz >= g.H ? -1 : gz * g.W + gx;
}
/** World centre of cell `i`. */
export function cellCentre(g, i) {
  const gx = i % g.W, gz = (i - gx) / g.W;
  return { x: g.ORIGIN_X + (gx + 0.5) * g.CELL, z: g.ORIGIN_Z + (gz + 0.5) * g.CELL };
}
/** True when a tourist may stand at (x, z): a free cell joined to the entrance. */
export function canStand(g, x, z) {
  const i = cellIndex(g, x, z);
  return i >= 0 && !g.blocked[i] && g.reach[i] === 1;
}

/**
 * Index of the nearest free cell to (x, z) within `maxM` metres (only reachable ones when
 * `reachOnly`), closest to the point itself; -1 when none.
 */
export function nearestFree(g, x, z, maxM = 7, reachOnly = true) {
  const W = g.W, H = g.H, maxCells = Math.max(1, Math.ceil(maxM / g.CELL));
  const cx = Math.floor((x - g.ORIGIN_X) / g.CELL), cz = Math.floor((z - g.ORIGIN_Z) / g.CELL);
  const ok = (gx, gz) => gx >= 0 && gz >= 0 && gx < W && gz < H && !g.blocked[gz * W + gx] && (!reachOnly || g.reach[gz * W + gx] === 1);
  if (ok(cx, cz)) return cz * W + cx;
  for (let r = 1; r <= maxCells; r++) {
    let best = -1, bd = Infinity;
    for (let gz = cz - r; gz <= cz + r; gz++) for (let gx = cx - r; gx <= cx + r; gx++) {
      if (Math.max(Math.abs(gx - cx), Math.abs(gz - cz)) !== r || !ok(gx, gz)) continue;
      const px = g.ORIGIN_X + (gx + 0.5) * g.CELL - x, pz = g.ORIGIN_Z + (gz + 0.5) * g.CELL - z;
      const d = px * px + pz * pz;
      if (d < bd) { bd = d; best = gz * W + gx; }
    }
    if (best >= 0) return best;
  }
  return -1;
}

/**
 * A spot to look at something from: a reachable cell `minM`..`maxM` metres round (x, z), on the
 * nearest ring that has any, picked with `rnd()` among them. Null when nothing is in reach.
 */
export function viewSpot(g, x, z, rnd = Math.random, minM = 1.2, maxM = 6) {
  const W = g.W, H = g.H;
  const r1 = Math.max(1, Math.round(minM / g.CELL)), r2 = Math.max(r1, Math.ceil(maxM / g.CELL));
  const cx = Math.floor((x - g.ORIGIN_X) / g.CELL), cz = Math.floor((z - g.ORIGIN_Z) / g.CELL);
  for (let r = r1; r <= r2; r++) {
    let count = 0, chosen = -1;
    for (let gz = cz - r; gz <= cz + r; gz++) for (let gx = cx - r; gx <= cx + r; gx++) {
      if (Math.max(Math.abs(gx - cx), Math.abs(gz - cz)) !== r) continue;
      if (gx < 0 || gz < 0 || gx >= W || gz >= H) continue;
      const i = gz * W + gx;
      if (g.blocked[i] || g.reach[i] !== 1) continue;
      count++;
      if (rnd() * count < 1) chosen = i; // reservoir pick: each candidate equally likely
    }
    if (chosen >= 0) return cellCentre(g, chosen);
  }
  return null;
}

/** A random reachable floor-tile cell (a paved path), or null when the world has none. */
export function floorSpot(g, rnd = Math.random) {
  const list = g.floorCells;
  if (!list || !list.length) return null;
  return cellCentre(g, list[Math.floor(rnd() * list.length) % list.length]);
}

/** A random reachable cell within `radius` m of (x, z) (tries a few times), or null. */
export function spotNear(g, x, z, radius, rnd = Math.random, tries = 12) {
  for (let k = 0; k < tries; k++) {
    const a = rnd() * Math.PI * 2, d = radius * Math.sqrt(rnd());
    const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (canStand(g, px, pz)) return { x: px, z: pz };
  }
  return null;
}

/* ── Paths ────────────────────────────────────────────────────── */

let gS = new Float64Array(0), par = new Int32Array(0), seen = new Int32Array(0), closed = new Int32Array(0), gen = 0;
let hI = new Int32Array(512), hK = new Float64Array(512), hN = 0;
function scratch(n) {
  if (gS.length >= n) return;
  gS = new Float64Array(n); par = new Int32Array(n); seen = new Int32Array(n); closed = new Int32Array(n); gen = 0;
}
function push(i, k) {
  if (hN === hI.length) {
    const a = new Int32Array(hN * 2); a.set(hI); hI = a;
    const b = new Float64Array(hN * 2); b.set(hK); hK = b;
  }
  let p = hN++;
  while (p > 0) { const u = (p - 1) >> 1; if (hK[u] <= k) break; hI[p] = hI[u]; hK[p] = hK[u]; p = u; }
  hI[p] = i; hK[p] = k;
}
function pop() {
  const top = hI[0], last = --hN;
  if (last > 0) {
    const i = hI[last], k = hK[last];
    let p = 0;
    for (;;) {
      let c = p * 2 + 1;
      if (c >= last) break;
      if (c + 1 < last && hK[c + 1] < hK[c]) c++;
      if (hK[c] >= k) break;
      hI[p] = hI[c]; hK[p] = hK[c]; p = c;
    }
    hI[p] = i; hK[p] = k;
  }
  return top;
}

/**
 * A path of world points from `from` to `to` over free cells, preferring floor tiles (a step on
 * grass costs `grassCost`), smoothed. Null when `to` is out of reach or the search gives up after
 * `maxSteps` cells. The start cell may be blocked (a prop was just placed on the walker).
 */
export function findLifePath(g, from, to, { grassCost = DEFAULTS.grassCost, maxSteps = 24000 } = {}) {
  const s = cellIndex(g, from.x, from.z), t = cellIndex(g, to.x, to.z);
  if (s < 0 || t < 0 || g.blocked[t] || g.reach[t] !== 1) return null;
  if (s === t) return [{ x: from.x, z: from.z }, { x: to.x, z: to.z }];
  const { W, H, blocked, floor } = g;
  scratch(W * H);
  const G = ++gen;
  const tx = t % W, tz = (t - tx) / W;
  const hOf = (x, z) => { const dx = Math.abs(x - tx), dz = Math.abs(z - tz); return dx > dz ? dx + (Math.SQRT2 - 1) * dz : dz + (Math.SQRT2 - 1) * dx; };
  hN = 0;
  gS[s] = 0; par[s] = -1; seen[s] = G;
  push(s, hOf(s % W, (s - (s % W)) / W));
  let steps = 0, found = false;
  while (hN > 0) {
    const i = pop();
    if (closed[i] === G) continue;
    if (i === t) { found = true; break; }
    closed[i] = G;
    if (++steps > maxSteps) break;
    const x = i % W, z = (i - x) / W, gi = gS[i];
    for (let d = 0; d < 8; d++) {
      const dx = DX[d], dz = DZ[d], nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const j = nz * W + nx;
      if (blocked[j] || closed[j] === G) continue;
      if (dx && dz && (blocked[z * W + nx] || blocked[nz * W + x])) continue;
      const ng = gi + DC[d] * (floor[j] ? 1 : grassCost);
      if (seen[j] === G && ng >= gS[j]) continue;
      seen[j] = G; gS[j] = ng; par[j] = i;
      push(j, ng + hOf(nx, nz));
    }
  }
  if (!found) return null;
  const chain = [];
  for (let i = t; i !== -1; i = par[i]) chain.push(i);
  chain.reverse();
  const pts = chain.map(i => cellCentre(g, i));
  pts[0] = { x: from.x, z: from.z };
  pts[pts.length - 1] = { x: to.x, z: to.z };
  return smoothLife(g, pts);
}

/**
 * True when a walker may go straight from a to b: every cell on the way is free, and a stretch
 * between two floor tiles stays on floor tiles (keeps to the path instead of cutting the lawn).
 */
export function segmentOk(g, a, b) {
  const ia = cellIndex(g, a.x, a.z), ib = cellIndex(g, b.x, b.z);
  if (ia < 0 || ib < 0) return false;
  const paved = g.floor[ia] && g.floor[ib];
  const len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(len / Math.min(0.3, g.CELL * 0.45)));
  for (let k = 1; k < n; k++) {
    const i = cellIndex(g, a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n);
    if (i < 0 || g.blocked[i] || (paved && !g.floor[i])) return false;
  }
  return !g.blocked[ib];
}

/** String pulling with segmentOk: keep a waypoint only where going straight to the next is not allowed. */
function smoothLife(g, pts) {
  if (pts.length <= 2) return pts;
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = i + 1;
    while (j + 1 < pts.length && segmentOk(g, pts[i], pts[j + 1])) j++;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

/* ── Lines ────────────────────────────────────────────────────── */

/** A line from `list` with {a} (animal name) / {f} (a fact) filled in; '' when the list is empty. */
export function fillLine(list, vars = {}, rnd = Math.random) {
  if (!Array.isArray(list) || !list.length) return '';
  const line = String(list[Math.floor(rnd() * list.length) % list.length]);
  return line.replace(/\{(\w)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : ''));
}
