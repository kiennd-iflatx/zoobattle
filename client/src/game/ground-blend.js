/**
 * Ground blend — the pure part of the zone ground (no three.js): the colour of every small ground
 * tile, so that two grounds meet in a ragged band of stepped tiles instead of a straight line.
 *
 *  - Every cell gets a share of each ground: its own, spread SPREAD times to the 8 neighbours (a
 *    soft stain a few cells wide). Path cells take no part: the stain never crosses paving, so a
 *    zone's colour runs right up to the path and never bleeds into the zone on the other side.
 *  - The ground is cut into SUB×SUB tiles per cell (0.6 m). A tile reads the shares at a point moved
 *    by a slow noise (so the band's line wanders), keeps only grounds its own cell has some of, and
 *    takes the two strongest, a and b, with t = share of b (0 … ½).
 *  - Two grounds that may mix (grass, sand, the dark night ground) step through ¼ and ½ of the other
 *    colour; any other pair (snow) never mixes, a tile is one or the other.
 *    Either way the step is picked with a clumpy noise, like dithering in big pixels.
 */
import { hash01 } from '@shared/util';
import { drain } from '../engine/build-queue.js';

export const SUB = 2;        // tiles per cell side
const SPREAD = 4;            // blur passes: the band reaches about this many cells each side
const WARP = 1.6;            // cells: how far the band's line wanders off the zone edge
const WARP_STEP = 4;         // cells between the warp noise's lattice points
const CLUMP_STEP = 2;        // cells: size of the dither clumps
const MIX_STEPS = 4;         // mixing levels: 0, ¼, ½ of the other colour

/** Smooth value noise in [0, 1) on a lattice `step` apart (deterministic, the same on every client). */
function noise(x, z, step, k) {
  const u = x / step, v = z / step;
  const ix = Math.floor(u), iz = Math.floor(v);
  const fx = u - ix, fz = v - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash01(ix, iz, k), b = hash01(ix + 1, iz, k), c = hash01(ix, iz + 1, k), d = hash01(ix + 1, iz + 1, k);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sz;
}

/** `a` → `b` by `t` per 8-bit channel (sRGB hex, like every other colour of the kit). */
export function mixHex(a, b, t) {
  const ch = s => Math.round(((a >> s) & 255) + ((((b >> s) & 255) - ((a >> s) & 255)) * t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * @param {object} o
 * @param {number} o.W grid width in cells
 * @param {number} o.H grid height in cells
 * @param {{ color: number, mix: boolean }[]} o.grounds the grounds, by index
 * @param {(gx: number, gz: number) => number} o.groundAt index into `grounds` of a cell
 * @param {(gx: number, gz: number) => boolean} [o.isPath] paved cells (hard edges)
 * @returns {{ cols: number, rows: number, color: Int32Array }} tile colours, row-major
 */
export function blendGround(o) { return drain(blendGroundSteps(o)); }

/** blendGround as a generator: yields between rows, so the build queue (engine/build-queue.js) can spread it over frames. */
export function* blendGroundSteps({ W, H, grounds, groundAt, isPath = () => false }) {
  const n = grounds.length;
  const id = new Int16Array(W * H), paved = new Uint8Array(W * H);
  for (let gz = 0; gz < H; gz++) for (let gx = 0; gx < W; gx++) {
    id[gz * W + gx] = groundAt(gx, gz);
    paved[gz * W + gx] = isPath(gx, gz) ? 1 : 0;
    if (gx === W - 1 && gz % 16 === 15) yield;
  }
  // One-hot shares, then SPREAD passes of a 3×3 average over the unpaved cells only
  let share = new Float32Array(W * H * n), next = new Float32Array(W * H * n);
  for (let c = 0; c < W * H; c++) if (!paved[c]) share[c * n + id[c]] = 1;
  for (let pass = 0; pass < SPREAD; pass++) {
    next.fill(0);
    for (let gz = 0; gz < H; gz++) for (let gx = 0; gx < W; gx++) {
      const c = gz * W + gx;
      if (paved[c]) continue;
      let count = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const x = gx + dx, z = gz + dz;
        if (x < 0 || z < 0 || x >= W || z >= H || paved[z * W + x]) continue;
        const o = (z * W + x) * n;
        for (let k = 0; k < n; k++) next[c * n + k] += share[o + k];
        count++;
      }
      for (let k = 0; k < n; k++) next[c * n + k] /= count;
    }
    yield;
    [share, next] = [next, share];
  }

  const cols = W * SUB, rows = H * SUB, color = new Int32Array(cols * rows);
  const mix = new Float32Array(n);
  for (let tz = 0; tz < rows; tz++) for (let tx = 0; tx < cols; tx++) {
    if (tx === 0 && tz % 16 === 15) yield;
    // Tile centre in cells, moved by the warp, then read between the four nearest cell centres
    const u0 = (tx + 0.5) / SUB, v0 = (tz + 0.5) / SUB;
    const own = Math.floor(v0) * W + Math.floor(u0);
    // Deep inside one ground (most of the map): nothing to blend, and the warp could only reach
    // grounds this cell has none of, which are dropped below anyway
    if (!paved[own] && share[own * n + id[own]] === 1) { color[tz * cols + tx] = grounds[id[own]].color; continue; }
    const u =u0 + WARP * (noise(u0, v0, WARP_STEP, 11) * 2 - 1) - 0.5;
    const v = v0 + WARP * (noise(u0, v0, WARP_STEP, 12) * 2 - 1) - 0.5;
    const ix = Math.floor(u), iz = Math.floor(v), fx = u - ix, fz = v - iz;
    // Paved corners are left out; then only the grounds this tile's own cell has some of
    mix.fill(0);
    let weight = 0;
    for (const [dx, dz, w] of [[0, 0, (1 - fx) * (1 - fz)], [1, 0, fx * (1 - fz)], [0, 1, (1 - fx) * fz], [1, 1, fx * fz]]) {
      const cx = Math.min(W - 1, Math.max(0, ix + dx)), cz = Math.min(H - 1, Math.max(0, iz + dz));
      if (paved[cz * W + cx]) continue;
      const c = (cz * W + cx) * n;
      for (let k = 0; k < n; k++) mix[k] += share[c + k] * w;
      weight += w;
    }
    if (!paved[own]) {
      let left = 0;
      for (let k = 0; k < n; k++) { if (!share[own * n + k]) mix[k] = 0; left += mix[k]; }
      if (!weight || !left) for (let k = 0; k < n; k++) mix[k] = share[own * n + k];
    } else if (!weight) mix[id[own]] = 1;
    let a = 0, b = -1;
    for (let k = 1; k < n; k++) if (mix[k] > mix[a]) a = k;
    for (let k = 0; k < n; k++) if (k !== a && mix[k] > 0 && (b < 0 || mix[k] > mix[b])) b = k;
    let c = grounds[a].color;
    if (b >= 0) {
      const t = mix[b] / (mix[a] + mix[b]);
      const h = 0.7 * noise(u0, v0, CLUMP_STEP, 13) + 0.3 * hash01(tx, tz, 14);
      if (grounds[a].mix && grounds[b].mix) c = mixHex(c, grounds[b].color, Math.floor(t * MIX_STEPS + h) / MIX_STEPS);
      else if (h < t) c = grounds[b].color;
    }
    color[tz * cols + tx] = c;
  }
  return { cols, rows, color };
}
