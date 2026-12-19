/**
 * Pixel effects as voxel blocks, the pure half (no three.js, no DOM; unit tested in
 * __tests__/pixel-fx.test.js). The effects themselves are the vendored pixelfx library
 * (vendor/pixelfx, MIT, © Patch and Hugo Duprez; first wrapped for three.js in the v2 branch):
 * each draws 2D pixel frames. Here a frame is baked ONCE into a short "film" of lit cells, every
 * cell a toon block, so playing it back is only a copy into the shared instanced mesh
 * (game/pixel-fx.js) with no painter running per frame.
 *
 * Scale: the library draws its stand-in character 38 px tall (actor k=2) with the effect's
 * origin at the character's feet, so 1 px = a person's height / 38 ≈ 0.05 m keeps every
 * effect the size its artist meant next to a person. `cell` merges cell × cell pixels into one
 * block: chunkier, fewer blocks (the quality budget raises it).
 */
import { core } from '../vendor/pixelfx/entry.js';

/** The library's stand-in character height in px (actor k=2): its feet are the effect's origin. */
export const ACTOR_PX = 38;
/** A v1 person's height in metres: 1 px of an effect next to a person. */
export const PERSON_M = 1.9;
export const DEFAULT_MPP = PERSON_M / ACTOR_PX;
/** One-shots in the world last at most this long (art-style §5): longer ones play faster. */
export const ONE_SHOT_MAX_SEC = 1.5;

/** Opaque pixel-art ink: always a block. */
export const HARD_ALPHA = 200;
/** Soft gas / dust: a block unless the frame is a wide wash (sky, meadow). */
export const SOFT_ALPHA = 48;
/** Light this bright becomes a block even with no colour under it. */
export const LIGHT_CORE = 72;
/** Soft pixels covering more than this share of the frame are a backdrop sheet, not the effect. */
export const WASH_FRACTION = 0.35;
/** Floats per baked block: x, y (pixels from the origin, y up), r, g, b (0..255), light (0..255). */
export const STRIDE = 6;

/** The library's own id ('category/name', vendor/pixelfx/catalog.js) of each effect the game calls by a bare id. */
const BARE_OF = {
  'status/stunned': 'stunned', 'status/burning': 'burning', 'status/haste': 'haste', 'status/charmed': 'charmed',
  'explosions/cartoon-pow': 'cartoon-pow', 'impacts/blunt-hit': 'blunt-hit', 'impacts/shield-block': 'shield-block',
  'spawn/poof': 'poof', 'spawn/respawn-beam': 'respawn-beam', 'ui/level-up': 'level-up', 'ui/coin-collect': 'coin-collect',
  'ui/quest-complete': 'quest-complete', 'pickups/collect-burst': 'collect-burst', 'pickups/heart-pickup': 'heart-pickup',
  'ui/exclamation': 'exclamation', 'nature/poison-cloud': 'poison-cloud', 'water/drip': 'drip', 'water/rain-splash': 'rain-splash',
  'weather/fireflies': 'fireflies', 'explosions/small-explosion': 'small-explosion', 'explosions/smoke-bomb': 'smoke-bomb',
  'impacts/impact-frame': 'impact-frame', 'impacts/hit-spark': 'hit-spark', 'impacts/hit-flash': 'hit-flash',
  'impacts/crit-hit': 'crit-hit', 'impacts/heavy-landing': 'heavy-landing', 'ice/ice-shatter': 'ice-shatter',
  'ice/freeze': 'freeze', 'lightning/electrified': 'electrified',
};

/**
 * The rest of the library (vendor/pixelfx/catalog.js, 'category/name' ids) is loaded on demand: game/pixel-fx.js
 * `loadPixelFx` imports a module and hands it here. A loaded effect is played by either id.
 */
const LOADED = new Map();
const CATALOG_OF = {};
for (const [lib, bare] of Object.entries(BARE_OF)) CATALOG_OF[bare] = lib;
/** The bare ids (stunned, level-up, hit-spark…): the effects the game plays by a short name; loaded at idle after the home shows (loadPixelFx). */
export const PIXEL_FX_IDS = Object.keys(CATALOG_OF);
/** The catalog id of an effect named by either id. */
export const libIdOf = id => CATALOG_OF[id] || id;
export function registerPixelFx(id, mod) {
  if (!mod || !mod.meta) throw new Error(`pixel fx module ${id}`);
  LOADED.set(libIdOf(id), { mod });
}
/** The effect's library module is here (by either id). */
export function hasPixelFx(id) { return LOADED.has(libIdOf(id)); }
function entryOf(id) { return LOADED.get(libIdOf(id)) || null; }

/** Size, origin, length and loop of an effect, from the library's meta. */
export function metaOf(id) {
  const e = entryOf(id);
  if (!e) throw new Error(`pixel fx ${id}`);
  const m = e.mod.meta || {};
  const [w, h] = m.size || [];
  if (!(w > 0 && h > 0) || !(m.duration > 0)) throw new Error(`pixel fx meta ${id}`);
  const [ox, oy] = m.origin || [w / 2, h / 2];
  return { w, h, ox, oy, duration: m.duration, loop: !!m.loop };
}

/** Playback rate so a one-shot lasts at most ONE_SHOT_MAX_SEC; loops keep their own pace. */
export function speedFor(duration, loop, max = ONE_SHOT_MAX_SEC) {
  if (loop || !(duration > max)) return 1;
  return duration / max;
}

/** Frames per second the film is baked at: long loops step slower, hits stay smooth. */
export function bakeFps(duration) { return duration >= 8 ? 12 : 24; }

/** The effect's clock: a loop wraps, a one-shot holds its last instant. */
export function effectTime(time, duration, loop) {
  if (!(duration > 0) || time <= 0) return 0;
  if (time < duration) return time;
  if (!loop) return duration - 1e-4;
  const w = time % duration;
  return w <= 1e-6 || duration - w <= 1e-6 ? 0 : w;
}

/** Which baked frame shows at `time` (already wrapped). */
export function frameIndex(time, step, frames) {
  if (frames <= 1 || !(step > 0)) return 0;
  const i = Math.floor(time / step);
  return i <= 0 ? 0 : i >= frames ? frames - 1 : i;
}

/** True when the soft pixels are a sheet over the whole frame (backdrop), so they are left out. */
export function washFrame(soft, pixels) { return pixels > 0 && soft > pixels * WASH_FRACTION; }

/** Does a pixel become (part of) a block? */
export function keepPixel(alpha, lightMax, wash) {
  if (alpha >= HARD_ALPHA || lightMax >= LIGHT_CORE) return true;
  return !wash && alpha >= SOFT_ALPHA;
}

/** Brightest channel of a light value (0xBBGGRR). */
export function lightMaxOf(light) {
  if (!light) return 0;
  return Math.max(light & 255, (light >>> 8) & 255, (light >>> 16) & 255);
}

/** A pixel's colour with its light added (the library's own composite over nothing), as [r, g, b]. */
export function pixelRgb(color, light, out = [0, 0, 0]) {
  const ca = color >>> 24;
  let r = color & 255, g = (color >>> 8) & 255, b = (color >>> 16) & 255;
  if (light) {
    const lr = light & 255, lg = (light >>> 8) & 255, lb = (light >>> 16) & 255;
    if (ca < 255) {
      const pa = ca / 255, na = Math.min(1, Math.max(pa, Math.max(lr, lg, lb) / 255));
      if (na > 0) { r = Math.min(255, (r * pa + lr) / na); g = Math.min(255, (g * pa + lg) / na); b = Math.min(255, (b * pa + lb) / na); }
    } else { r = Math.min(255, r + lr); g = Math.min(255, g + lg); b = Math.min(255, b + lb); }
  }
  out[0] = r; out[1] = g; out[2] = b;
  return out;
}

/**
 * One frame (library frame: color + light Uint32Arrays) to blocks of cell × cell pixels. A block is
 * there when any of its pixels is kept; it takes the colour of its strongest pixel (hard ink first,
 * then the brightest light), never an average (pixel art stays crisp, no muddy mixes), and the
 * block's brightest light. Positions are the block's centre in pixels from the origin, y up.
 * Returns a Float32Array of STRIDE floats a block.
 */
export function blocksOf(frame, ox, oy, cell = 1) {
  const { w, h, color, light } = frame, n = w * h;
  let soft = 0;
  for (let i = 0; i < n; i++) {
    const a = color[i] >>> 24;
    if (a < HARD_ALPHA && a >= SOFT_ALPHA && lightMaxOf(light[i]) < LIGHT_CORE) soft++;
  }
  const wash = washFrame(soft, n);
  const c = Math.max(1, cell | 0), bw = Math.ceil(w / c), bh = Math.ceil(h / c);
  const out = [], rgb = [0, 0, 0];
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let best = -1, score = -1, lm = 0;
    for (let y = by * c; y < Math.min(h, by * c + c); y++) for (let x = bx * c; x < Math.min(w, bx * c + c); x++) {
      const i = y * w + x, a = color[i] >>> 24, l = lightMaxOf(light[i]);
      if (!keepPixel(a, l, wash)) continue;
      const s = (a >= HARD_ALPHA ? 512 : 0) + Math.max(a, l);
      if (s > score) { score = s; best = i; }
      if (l > lm) lm = l;
    }
    if (best < 0) continue;
    pixelRgb(color[best], light[best], rgb);
    out.push((bx + 0.5) * c - ox, oy - (by + 0.5) * c, rgb[0], rgb[1], rgb[2], lm);
  }
  return Float32Array.from(out);
}

/** The cell size that keeps a film's biggest frame under `cap` blocks (blocks shrink ~ 1/cell²). */
export function cellFor(blocksAtCell, cell, cap) {
  if (!(cap > 0) || blocksAtCell <= cap) return cell;
  return Math.ceil(cell * Math.sqrt(blocksAtCell / cap));
}

/** The library call options: frame origin plus the caller's options (palette, seed, text…). */
export function callOf(ox, oy, fx) {
  const o = { x: ox, y: oy };
  if (fx) for (const k of Object.keys(fx)) if (k !== 'x' && k !== 'y' && fx[k] !== undefined) o[k] = fx[k];
  return o;
}

/**
 * The part of an effect's clock a film keeps: `span` [t0, t1] in the effect's seconds (a skill takes only the
 * moment it needs out of a longer effect: the bolt and not the charge before it), clamped to the effect.
 * → { t0, len } (len > 0).
 */
export function spanOf(duration, span) {
  if (!span) return { t0: 0, len: duration };
  const t0 = Math.max(0, Math.min(duration - 0.05, +span[0] || 0));
  const t1 = Math.max(t0 + 0.05, Math.min(duration, span[1] === undefined ? duration : +span[1]));
  return { t0, len: t1 - t0 };
}

/**
 * The frame a film is drawn in. A turned effect (fx.angle, a flying ball aimed along its path on screen) gets a
 * square frame round its origin, as big as the farthest corner of the effect's own frame from that origin, so no
 * part of it is cut off whatever the angle. → { w, h, ox, oy }.
 */
export function frameOf(meta, fx) {
  const { w, h, ox, oy } = meta;
  if (!fx || !fx.angle) return { w, h, ox, oy };
  const r = Math.ceil(Math.max(Math.hypot(ox, oy), Math.hypot(w - ox, oy), Math.hypot(ox, h - oy), Math.hypot(w - ox, h - oy)));
  return { w: r * 2, h: r * 2, ox: r, oy: r };
}

/**
 * Run the effect once and keep each frame's blocks: { frames: [Float32Array], step, duration, loop,
 * maxBlocks, cell }. With `cap`, a film whose biggest frame passes it is baked again with bigger cells.
 * `span` keeps a window of the effect's clock (spanOf; the film is then a one-shot of that length).
 */
export function bakeFilm(id, opts = {}) {
  const it = bakeFilmSteps(id, opts);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}

/** A capped film keeps its drawn frames up to this many bytes for its second cut (bakeFilmSteps). */
export const KEEP_FRAMES_BYTES = 16 * 1024 * 1024;

/**
 * bakeFilm one frame at a time: a generator that yields after each frame drawn and returns the film. A big film
 * (a blast drawn at full size, then again with bigger cells) takes hundreds of ms in one go; baked ahead of its
 * first play a slice at a time (pixel-fx.js warmPixelFxSoon) it never holds a frame up.
 */
export function* bakeFilmSteps(id, { cell = 1, fx = null, cap = 0, span = null, keepBytes = KEEP_FRAMES_BYTES } = {}) {
  const meta = metaOf(id);
  const loop = span ? false : meta.loop;
  const { t0, len } = spanOf(meta.duration, span);
  const duration = len;
  const { w, h, ox, oy } = frameOf(meta, fx);
  const mod = entryOf(id).mod, step = 1 / bakeFps(duration);
  const count = Math.max(1, Math.ceil(duration / step - 1e-6));
  const frame = core.createFrame(w, h), args = callOf(ox, oy, fx);
  // A capped film is cut into blocks again with bigger cells: from the frames kept on the first run when they
  // fit keepBytes (a blast's setup alone can take 150 ms: not run twice), else by running it again
  const keep = cap > 0 && w * h * 8 * count <= keepBytes ? [] : null;
  const run = function* (c) {
    const sim = core.createFx(mod, args), frames = [];
    let max = 0;
    for (let s = 0; s < t0 - 1e-6; s += step) sim.update(Math.min(step, t0 - s));
    for (let f = 0; f < count; f++) {
      if (f > 0) sim.update(step);
      core.clearFrame(frame);
      sim.draw(frame);
      if (keep && c === cell) keep.push({ w, h, color: frame.color.slice(), light: frame.light.slice() });
      const b = blocksOf(frame, ox, oy, c);
      frames.push(b);
      if (b.length / STRIDE > max) max = b.length / STRIDE;
      yield;
    }
    return { frames, max };
  };
  const again = function* (c) {
    const frames = [];
    let max = 0;
    for (const fr of keep) {
      const b = blocksOf(fr, ox, oy, c);
      frames.push(b);
      if (b.length / STRIDE > max) max = b.length / STRIDE;
      yield;
    }
    return { frames, max };
  };
  let film = yield* run(cell), used = cell;
  const better = cellFor(film.max, cell, cap);
  if (better !== cell) { used = better; film = yield* (keep ? again(better) : run(better)); }
  return { frames: film.frames, step, duration, loop, maxBlocks: film.max, cell: used };
}

/** Yaw that turns an effect's front (+z) towards a camera dx, dz away. */
export function billboardYaw(dx, dz) { return Math.atan2(dx, dz); }

/** How much a block lights itself (0..1): bright light pixels glow at night with no lamp. */
export function blockHeat(lightMax) { return lightMax <= 0 ? 0 : Math.min(1, 0.25 + (lightMax / 255) * 0.75); }

/**
 * Write one block's instance matrix (column-major, three.js layout) into `out` at `index`: a cube of
 * edge `size` at local (lx, ly, lz) of an effect at (ax, ay, az) turned `yaw` about y, and leaned back by
 * `pitch` (radians, about its own x through the origin: the top towards the camera, see leanOf).
 */
export function writeBlock(out, index, ax, ay, az, yaw, lx, ly, lz, size, pitch = 0) {
  putBlock(out, index, ax, ay, az, turnOf(yaw, pitch), lx, ly, lz, size);
}
/** The turn every block of one effect shares in a frame (its sines, worked out once). */
export function turnOf(yaw, pitch = 0) { return { cs: Math.cos(yaw), sn: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch) }; }
/** writeBlock with that turn. */
export function putBlock(out, index, ax, ay, az, { cs, sn, cp, sp }, lx, ly, lz, size) {
  const o = index * 16;
  out[o] = cs * size; out[o + 1] = 0; out[o + 2] = -sn * size; out[o + 3] = 0;
  out[o + 4] = sn * sp * size; out[o + 5] = cp * size; out[o + 6] = cs * sp * size; out[o + 7] = 0;
  out[o + 8] = sn * cp * size; out[o + 9] = -sp * size; out[o + 10] = cs * cp * size; out[o + 11] = 0;
  out[o + 12] = ax + cs * lx + sn * (sp * ly + cp * lz);
  out[o + 13] = ay + cp * ly - sp * lz;
  out[o + 14] = az - sn * lx + cs * (sp * ly + cp * lz);
  out[o + 15] = 1;
}

/**
 * How far a film leans back towards a camera (dx, dy, dz) away: `k` of the camera's height angle (0 = upright,
 * the default; 1 = the sheet faces a camera looking down at it, so it is not squashed under a steep camera).
 */
export function leanOf(dx, dy, dz, k = 0) {
  if (!k) return 0;
  return Math.max(0, Math.min(1, k)) * Math.atan2(dy, Math.hypot(dx, dz) || 1e-6);
}

/**
 * How to turn a film whose effect flies right (+x: a fireball, an ice lance) so it flies along (u, v) on screen
 * (u right, v up). Leftward it is mirrored instead of turned upside down (its flames still rise). The angle is
 * cut to `steps` turns a circle, so a few films cover every direction. → { angle (painter radians), flip }.
 */
export function aimFrame(u, v, steps = 16) {
  const flip = u < 0;
  let a = flip ? Math.atan2(v, -u) : Math.atan2(-v, u);
  const q = (Math.PI * 2) / steps;
  a = Math.round(a / q) * q;
  if (Math.abs(a) < 1e-9) a = 0;
  return { angle: a, flip };
}
