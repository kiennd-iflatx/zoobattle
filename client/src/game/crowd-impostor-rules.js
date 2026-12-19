/**
 * The pure half of crowd-impostor.js (no three, no DOM; unit tested): the atlas layout per quality, which baked
 * view and walk frame a far player shows, and the least-recently-used table of baked looks.
 */

/** Baked views round a look (camera every 45°) and walk frames (standing, mid-stride). */
export const DIRS = 8, FRAMES = 2;
/**
 * Atlas per quality: `cw`×`ch` pixels a cell, a look = DIRS × FRAMES cells (a block), `cols` × `rows` blocks
 * (looks held at once), `bakes` looks baked a frame at most. The game camera is orthographic, so a far player is as
 * big on screen as a near one (~65 px tall at 768 px): the cell is about one texel a screen pixel.
 */
export const IMPOSTOR = {
  low:    { cw: 32, ch: 64, cols: 8, rows: 16, bakes: 1 },  // 2048 × 2048, 128 looks
  medium: { cw: 40, ch: 80, cols: 8, rows: 12, bakes: 1 },  // 2560 × 1920, 96 looks
  high:   { cw: 48, ch: 96, cols: 6, rows: 12, bakes: 2 },  // 2304 × 2304, 72 looks
};
export const atlasSize = c => ({ w: c.cols * DIRS * c.cw, h: c.rows * FRAMES * c.ch });

/** Bottom-left pixel of a cell in the atlas: look `slot`, view `dir`, walk `frame`. */
export function cellAt(slot, dir, frame, c) {
  const bx = slot % c.cols, by = Math.floor(slot / c.cols);
  return { x: (bx * DIRS + dir) * c.cw, y: (by * FRAMES + frame) * c.ch };
}

const TAU = Math.PI * 2;
/**
 * Which baked view shows a person facing `heading` (three rotation.y; the model looks along +x) seen from the
 * horizontal direction (tx, tz) that points from the person towards the camera. View k was baked with the camera
 * at azimuth k·45° in the model's own frame, atan2(z, x): 0 = from the front.
 */
export function viewIndex(heading, tx, tz, dirs = DIRS) {
  const c = Math.cos(heading), s = Math.sin(heading);
  const lx = tx * c - tz * s, lz = tx * s + tz * c; // the camera direction turned into the model's frame
  let a = Math.atan2(lz, lx);
  if (a < 0) a += TAU;
  return Math.round(a / (TAU / dirs)) % dirs;
}

/** Walk frame: standing, or mid-stride while the legs are apart (twice a stride cycle, as the real legs cross). */
export const walkFrame = (phase, vel) => (vel > 0.3 && Math.abs(Math.sin(phase)) > 0.45 ? 1 : 0);

/**
 * Baked looks: key → slot, least recently used first out. `claim` takes a free slot or the oldest one whose key is
 * not `busy` (drawn now); -1 when every slot is busy.
 */
export class LookCache {
  constructor(size) { this.size = size; this.map = new Map(); this.free = []; for (let i = size - 1; i >= 0; i--) this.free.push(i); }
  /** The slot of a baked key, marked as just used; undefined if not baked. */
  get(key) { const s = this.map.get(key); if (s !== undefined) { this.map.delete(key); this.map.set(key, s); } return s; }
  has(key) { return this.map.has(key); }
  claim(key, busy = null) {
    if (this.map.has(key)) return this.get(key);
    let slot;
    if (this.free.length) slot = this.free.pop();
    else {
      for (const [k, s] of this.map) if (!busy || !busy.has(k)) { this.map.delete(k); slot = s; break; }
      if (slot === undefined) return -1;
    }
    this.map.set(key, slot);
    return slot;
  }
  drop(key) { const s = this.map.get(key); if (s === undefined) return; this.map.delete(key); this.free.push(s); }
  clear() { for (const s of this.map.values()) this.free.push(s); this.map.clear(); }
  get count() { return this.map.size; }
}
