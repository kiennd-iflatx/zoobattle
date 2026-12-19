/**
 * Pure timing, paths and counts for the Linh Thú effect library (spirit-fx/).
 * No THREE, no DOM: the modules that draw call these, and jest tests them.
 * Colours match shared/game-data/spirits.json `elements` (the test keeps them in step).
 *
 * quality: 'low' | 'medium' | 'high' (Settings.get('quality')).
 * reduceMotion: Settings.get('reduceMotion') — fewer pieces, shorter wobble.
 */

export const ELEMENTS = ['kim', 'moc', 'tho', 'thuy', 'hoa'];

/** Shell / dark / a light tint safe for additive glow (night still reads, day does not blow out). */
export const ELEMENT_LOOK = {
  kim:  { color: 0xd8d2c2, dark: 0x9a9384, hot: 0xfff3c4, word: 'play-b-fx.loe',  tone: 'sun' },
  moc:  { color: 0x5fa836, dark: 0x3f7420, hot: 0xc6e87a, word: 'play-b-fx.xao',  tone: 'leaf' },
  tho:  { color: 0xd9a85a, dark: 0x8c5a2e, hot: 0xffe0a8, word: 'play-b-fx.bump',  tone: 'sun' },
  thuy: { color: 0x4fa9df, dark: 0x2f6f9f, hot: 0xc8ecff, word: 'play-b-fx.oc',   tone: 'water' },
  hoa:  { color: 0xe8603c, dark: 0xa83a22, hot: 0xffb15a, word: 'play-b-fx.phung', tone: 'roof' },
};

export const TAU = Math.PI * 2;

export function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
/** 0 at the ends, 1 through the middle, smooth. */
export function smoothstep(k) { const x = clamp01(k); return x * x * (3 - 2 * x); }
/** A hop: 0 at k=0 and k=1, peak `h` at k=0.5. */
export function bounceY(k, h) { const u = clamp01(k); return h * 4 * u * (1 - u); }

/** Share of a full particle burst. Reduce-motion wins over the graphics level. */
export function qualityShare(quality = 'high', reduceMotion = false) {
  if (reduceMotion) return 0.35;
  if (quality === 'low') return 0.5;
  if (quality === 'medium') return 0.75;
  return 1;
}

/** At least one, so a burst never vanishes on a weak device. */
export function particleCount(base, quality = 'high', reduceMotion = false) {
  return Math.max(1, Math.round(base * qualityShare(quality, reduceMotion)));
}

export function elementLook(element) {
  return ELEMENT_LOOK[element] || ELEMENT_LOOK.kim;
}

/* ── 1. Ride trail ────────────────────────────────────────────── */

/**
 * The wake behind a ridden Linh Thú (spirit-fx/ride-trail.js draws it). Speeds are real metres per
 * second (a rider at full pace covers about 8.8 m/s: 1.7 × SIM_SPEED 4 × spirits.ride.byRarity 1.6–1.7).
 *   movingAt  below this the beast stands: nothing comes off
 *   fullAt    at and past this the wake is at its thickest
 *   tailGap   the wake starts this share of the body length behind the middle (the tail)
 *   fullM     pieces closer than this behind the tail keep their full size …
 *   maxM      … and are gone this far behind it: a short, dense wake, never a 10 m smear
 *   beatM     a beast that does not walk (wings, fins, a serpent's wave) beats once per this many metres,
 *             at least `beatLen` of its body length
 */
export const TRAIL = { movingAt: 0.6, fullAt: 7.5, tailGap: 0.42, fullM: 1.4, maxM: 3.6, beatM: 1.5, beatLen: 0.55 };

/** 0 standing … 1 at full pace. */
export function trailPace(speed, T = TRAIL) {
  if (!(speed >= T.movingAt)) return 0;
  return Math.min(1, 0.18 + 0.82 * (speed - T.movingAt) / (T.fullAt - T.movingAt));
}

/**
 * Beats crossed between two phases. A walker's phase is its stride (one footfall each π), any other
 * beast's is the distance it went over its beat length × π (the wing beat or the wave).
 */
export function beatsCrossed(prev, phase) {
  if (!(phase > prev)) return 0;
  return Math.min(3, Math.floor(phase / Math.PI) - Math.floor(prev / Math.PI));
}

/** Metres of travel per beat for a beast that does not walk. */
export function beatLength(bodyLen, T = TRAIL) {
  return Math.max(T.beatM, (bodyLen || 0) * T.beatLen);
}

/** Pieces in one beat: more at pace, fewer on a weak device, at least one while moving. */
export function beatPieces(base, pace, quality = 'high', reduceMotion = false) {
  if (!(pace > 0)) return 0;
  return Math.max(1, Math.round(base * (0.4 + 0.6 * pace) * qualityShare(quality, reduceMotion)));
}

/**
 * A steady stream (pollen, embers, the Kim streak) between beats: whole pieces this frame, the
 * fraction kept. Returns { emit, acc }.
 */
export function streamStep(perSec, pace, dt, acc = 0, quality = 'high', reduceMotion = false) {
  if (!(pace > 0) || !(dt > 0)) return { emit: 0, acc: 0 };
  const a = acc + perSec * pace * qualityShare(quality, reduceMotion) * Math.min(dt, 0.1);
  const emit = Math.min(4, Math.floor(a));
  return { emit, acc: a - Math.floor(a) };
}

/** Live pieces one rider's wake may hold (several riders share the pools). */
export function trailCap(quality = 'high', reduceMotion = false) {
  if (reduceMotion) return 30;
  return quality === 'low' ? 45 : quality === 'medium' ? 75 : 110;
}

/** Size share by distance behind the tail (m): full near, gone at `maxM`. */
export function trailReach(behind, T = TRAIL) {
  if (behind <= T.fullM) return 1;
  return 1 - smoothstep((behind - T.fullM) / (T.maxM - T.fullM));
}

/** Size share by age: pops in over the first 12 %, shrinks over the last `tail` share of its life. */
export function trailLife(age, life, tail = 0.35) {
  const u = age / life;
  if (u >= 1) return 0;
  const grow = u < 0.12 ? 0.35 + 0.65 * (u / 0.12) : 1;
  const fade = u > 1 - tail ? (1 - u) / tail : 1;
  return grow * fade;
}

/** A sprout pushing out of the ground and sinking back: its height share at u = age / life. */
export function sproutRise(u) {
  if (u <= 0 || u >= 1) return 0;
  if (u < 0.25) { const k = u / 0.25; return k * (1 + 0.25 * Math.sin(k * Math.PI)); }
  if (u < 0.62) return 1;
  return 1 - smoothstep((u - 0.62) / 0.38);
}

/** A crack opening fast, holding, then healing: its length share at u. */
export function crackOpen(u) {
  if (u <= 0 || u >= 1) return 0;
  if (u < 0.12) return u / 0.12;
  if (u < 0.55) return 1;
  return 1 - smoothstep((u - 0.55) / 0.45);
}

/** Sideways flutter (metres) for a leaf or a bubble at age `t`. */
export function flutter(t, phase, amp = 0.35) {
  return Math.sin(t * 6.5 + phase) * amp;
}

/* ── 2. Egg ───────────────────────────────────────────────────── */

export const EGG_DROP = { sky: 7.2, fall: 0.42, b1: 0.34, b2: 0.26, rest: 0.36, h1: 1.05, h2: 0.38 };

/** Where the falling egg is. squash > 0 is flatter (the BỘP), < 0 is stretched in the air. */
export function eggDropPose(t, D = EGG_DROP) {
  const t1 = D.fall, t2 = t1 + D.b1, t3 = t2 + D.b2, t4 = t3 + D.rest;
  if (t < t1) {
    const k = t / t1;
    return { y: D.sky * (1 - k * k), squash: -0.16 * k, spin: t * 2.2, phase: 'fall', dust: false, word: null, done: false };
  }
  if (t < t2) {
    const k = (t - t1) / D.b1;
    return { y: bounceY(k, D.h1), squash: k < 0.14 ? 0.32 * (1 - k / 0.14) : -0.05, spin: Math.sin(k * 5) * 0.18, phase: 'bounce1', dust: k < 0.1, word: k < 0.12 ? 'play-b-fx.bam' : null, done: false };
  }
  if (t < t3) {
    const k = (t - t2) / D.b2;
    return { y: bounceY(k, D.h2), squash: k < 0.12 ? 0.14 : 0, spin: Math.sin(k * 7) * 0.08, phase: 'bounce2', dust: k < 0.1, word: null, done: false };
  }
  const k = clamp01((t - t3) / D.rest);
  return { y: 0, squash: Math.sin(k * Math.PI) * 0.05 * (1 - k), spin: Math.sin(k * 9) * 0.04 * (1 - k), phase: t >= t4 ? 'done' : 'rest', dust: false, word: null, done: t >= t4 };
}

export function eggDropDur(D = EGG_DROP) {
  return D.fall + D.b1 + D.b2 + D.rest;
}

/** Shake of a crack stage (1..3), in radians. Calm devices shake less. */
export function crackAmp(stage, reduceMotion = false) {
  const s = stage < 1 ? 1 : stage > 3 ? 3 : stage;
  return (0.035 + s * 0.04) * (reduceMotion ? 0.45 : 1);
}

export function crackPose(stage, t, reduceMotion = false) {
  const dur = 0.62 + stage * 0.06;
  const amp = crackAmp(stage, reduceMotion);
  const k = clamp01(t / dur);
  const fade = 1 - k * 0.35;
  return {
    dur, k, done: t >= dur,
    shake: Math.sin(t * (18 + stage * 9)) * amp * fade,
    yaw: Math.sin(t * (22 + stage * 7) + 1.2) * amp * 1.3 * fade,
    cracks: stage / 3,
  };
}

/** How many shell chips fly off a crack stage. */
export function shardCount(stage, quality = 'high', reduceMotion = false) {
  const base = [0, 5, 8, 12][stage] || 5;
  return particleCount(base, quality, reduceMotion);
}

export const FAKE_SEC = 1.45;

/** "Nở hụt": a wobble that gets embarrassed and stops, a little hop, a puff of smoke. */
export function fakeHatchPose(t, reduceMotion = false) {
  const dur = FAKE_SEC;
  const k = clamp01(t / dur);
  const wob = Math.sin(t * (reduceMotion ? 8 : 14)) * 0.2 * (1 - k);
  const hop = t < 0.5 ? Math.abs(Math.sin(t * 20)) * 0.06 * (reduceMotion ? 0.4 : 1) : 0;
  return { dur, k, lean: wob, hop, smoke: t < 0.6, word: t >= 0.1 && t < 0.28 ? 'play-b-fx.hut' : null, done: t >= dur };
}

export const HATCH_SEC = 1.15;

export function hatchBurstPose(t) {
  const dur = HATCH_SEC;
  const k = clamp01(t / dur);
  return { dur, k, done: t >= dur, pop: k < 0.16, word: k < 0.1, ring: 0.25 + k * 2.4, fade: k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88 };
}

/** The breath before the burst: the egg stretches tall and thin for a moment (scale multipliers), then the shell goes. */
export const HATCH_STRETCH = { sec: 0.08, sy: 1.28, sx: 0.86 };
/** The sound of the burst, by element (all are in audio/sound.js; the one egg sound 'spirit_hatch' stays under it). */
export const HATCH_SOUND = { hoa: 'firework', kim: 'clang', thuy: 'splash', moc: 'boing', tho: 'heavy_thud' };

/** @returns {{ k: number, sx: number, sy: number, done: boolean }} the egg's width/height multipliers t seconds into the stretch */
export function hatchStretchPose(t, S = HATCH_STRETCH) {
  const k = clamp01(t / S.sec), e = smoothstep(k);
  return { k, sx: 1 + (S.sx - 1) * e, sy: 1 + (S.sy - 1) * e, done: t >= S.sec };
}

/* ── The hatch show (spirit-fx/hatch-show.js): the egg wobbles harder and cracks, pops, the Linh Thú leaps out ───────── */

/** How strong a tier's pop is (pieces, sparkles, rings): a rarer egg shows more. */
export const HATCH_TIER = { mystery: 1, dawn: 1, rare: 1.3, epic: 1.8, legendary: 2.6 };
export const hatchTierLevel = tier => HATCH_TIER[tier] || 1;
/** Seconds of wobble before the pop (the last HATCH_SHOW.stretch of it is the egg drawn tall), and the longest a pop's pieces live. */
export const HATCH_SHOW = { wobble: 1.15, calmWobble: 0.6, stretch: 0.1, after: 0.95, wait: 2.5 };

/**
 * The egg's pose t seconds in: `rz`/`rx` tilt, `sx`/`sy` scale multipliers, `lift` metres, `glow` 0..1 (halo), `stage` 0..3 (cracks shown),
 * `popped` once the shell goes. Calm (reduced motion): no tilt, no squash, just the glow and the cracks.
 */
export function hatchShowPose(t, calm = false) {
  const W = calm ? HATCH_SHOW.calmWobble : HATCH_SHOW.wobble, S = HATCH_SHOW.stretch, run = W - S;
  const u = clamp01(t / run), popped = t >= W;
  const stage = u >= 0.82 ? 3 : u >= 0.5 ? 2 : u >= 0.2 ? 1 : 0;
  const glow = Math.pow(u, 1.4);
  if (t >= run) { // the breath before the burst: tall and thin
    const e = smoothstep((t - run) / S);
    return { phase: popped ? 'pop' : 'stretch', rz: 0, rx: 0, sx: 1 - 0.16 * e, sy: 1 + 0.3 * e, lift: 0.03 * e, glow: 1, stage: 3, popped };
  }
  if (calm) return { phase: 'wobble', rz: 0, rx: 0, sx: 1, sy: 1, lift: 0, glow, stage, popped };
  const phase = 9 * t + 13 * t * t / run, amp = 0.03 + 0.3 * u * u; // faster and wider as it nears
  const hit = Math.abs(Math.sin(phase * 0.5));
  return { phase: 'wobble', rz: Math.sin(phase) * amp, rx: Math.cos(phase * 0.8) * amp * 0.4, sx: 1 + 0.05 * u * hit, sy: 1 - 0.08 * u * hit, lift: hit * 0.05 * u, glow, stage, popped };
}

/**
 * The Linh Thú coming out, t seconds after the pop: a leap from the egg (small, stretched, growing to full size), a landing squash
 * that rings out, then a happy little hop. `move` 0..1 is how far it is along its way from the egg to where it lands;
 * `gx` multiplies its width and depth, `gy` its height (both include the growing), `lift` metres, `landed` once it touches down.
 */
const BEAST_OUT = { leap: 0.38, land: 0.26, hop: 0.5, height: 0.9, hopHeight: 0.3 };
export const BEAST_OUT_SEC = BEAST_OUT.leap + BEAST_OUT.land + BEAST_OUT.hop;
export function beastOutPose(t, calm = false) {
  const { leap, land, hop } = BEAST_OUT, H = calm ? BEAST_OUT.height * 0.4 : BEAST_OUT.height;
  if (t < leap) {
    const u = t / leap, grow = 0.15 + 0.85 * smoothstep(Math.min(1, u * 1.5)), stretch = 1 + 0.22 * Math.sin(Math.PI * u);
    return { move: smoothstep(u), gx: grow / Math.sqrt(stretch), gy: grow * stretch, lift: H * 4 * u * (1 - u), landed: false, done: false };
  }
  if (t < leap + land) {
    const v = (t - leap) / land, sq = Math.sin(v * Math.PI * 2.2) * Math.exp(-2.4 * v) * 0.3;
    return { move: 1, gx: 1 + sq * 0.7, gy: 1 - sq, lift: 0, landed: true, done: false };
  }
  const w = clamp01((t - leap - land) / hop), j = w < 0.82 ? bounceY(w / 0.82, BEAST_OUT.hopHeight) : 0, tail = w >= 0.82 ? Math.sin(((w - 0.82) / 0.18) * Math.PI) * 0.1 : 0;
  return { move: 1, gx: 1 + tail * 0.7, gy: 1 - tail, lift: j, landed: true, done: w >= 1 };
}

export function hatchCount(element, quality = 'high', reduceMotion = false) {
  const base = element === 'hoa' ? 26 : element === 'moc' ? 22 : 20;
  return particleCount(base, quality, reduceMotion);
}

/* ── 3. Meeting ───────────────────────────────────────────────── */

export const DANCE_SEC = 2.5;

/** index 0 and 1 are the two beasts. `near` is 0 at the ends and 1 in the middle (they step in). */
export function dancePose(t, index = 0, reduceMotion = false) {
  const dur = reduceMotion ? 1.7 : DANCE_SEC;
  const k = clamp01(t / dur);
  const hop = Math.abs(Math.sin(t * (reduceMotion ? 5 : 8.2) + index * Math.PI)) * (reduceMotion ? 0.07 : 0.16);
  const spin = Math.sin(t * 2.1 + index * 1.4) * (reduceMotion ? 0.2 : 0.65);
  const kick = Math.sin(t * 8 + index * 2) * (reduceMotion ? 0.2 : 0.55);
  return { dur, k, hop, spin, kick, near: Math.sin(k * Math.PI), done: t >= dur };
}

/** 1 when this frame crosses a heart beat, else 0. Calm: none. */
export function danceHearts(t, dt, reduceMotion = false) {
  if (reduceMotion || !(dt > 0)) return 0;
  const f = 2.4;
  return Math.floor(t * f) !== Math.floor((t - dt) * f) ? 1 : 0;
}

export const FAINT_SEC = 2.35;

/**
 * Swell and growl, then flop belly-up, then stars. `flop` 0..1, `swell` is a scale multiplier.
 * Words are the roar, then the silly faint.
 */
export function faintPose(t, element = 'tho', reduceMotion = false) {
  const dur = reduceMotion ? 1.55 : FAINT_SEC;
  const u = t / dur;
  const swell = u < 0.28 ? 1 + Math.sin(clamp01(u / 0.28) * Math.PI) * 0.2 : u < 0.4 ? 1.08 : 1;
  const flop = u < 0.42 ? 0 : smoothstep((u - 0.42) / 0.14);
  const stars = u >= 0.58 && u < 0.94;
  const roar = { hoa: 'play-b-fx.gum', thuy: 'play-b-fx.oc', moc: 'play-b-fx.xi', kim: 'play-b-fx.keng', tho: 'play-b-fx.splash' }[element] || 'play-b-fx.splash';
  let word = null;
  if (u >= 0.2 && u < 0.28) word = roar;
  else if (u >= 0.58 && u < 0.66) word = 'play-b-fx.xiu';
  return { dur, swell, flop, stars, roar: u >= 0.16 && u < 0.4, word, done: t >= dur };
}

/* ── 4. Temple gags (Thần Giữ Đền) ────────────────────────────── */

/** Each show is at most 2.5 s. Kim holds the cage for 2 s inside that. */
export const GAG_DUR = { hoa: 2.2, thuy: 2.2, moc: 2.35, kim: 2.5, tho: 2.4 };

export function gagDur(element) { return GAG_DUR[element] || 2.2; }

/**
 * Marks inside a gag. `hit` is when the joke lands. Kim `hold` is how long the cage stays (s).
 */
export function gagMarks(element) {
  const dur = gagDur(element);
  const table = {
    hoa:  { hit: 0.36, word: 'play-b-fx.phung', word2: 'play-b-fx.toQua', word2At: 1.05 },
    thuy: { hit: 0.4, word: 'play-b-fx.ocOc', word2: 'play-b-fx.splat', word2At: 0.85 },
    moc:  { hit: 0.72, word: 'play-b-fx.vuong', word2: 'play-b-fx.plop', word2At: 1.05 },
    kim:  { hit: 0.3, word: 'play-b-fx.keng', hold: 2, word2: 'play-b-fx.lac', word2At: 0.7 },
    tho:  { hit: 0.42, word: 'play-b-fx.lun', word2: 'play-b-fx.vung', word2At: 1.15 },
  };
  return { dur, ...(table[element] || table.hoa) };
}

/* ── 5. Arena element skills ──────────────────────────────────── */

export const SKILL = {
  kim:  { tell: 0.3, hit: 0.58, arc: 1.65, reach: 2.55, lift: 1.05, word: 'play-b-fx.chem' },
  moc:  { tell: 0.26, hit: 1.0, radius: 1.75, word: 'play-b-fx.aoLa' },
  tho:  { tell: 0.32, hit: 0.78, width: 2.5, height: 1.4, n: 6, word: 'play-b-fx.troi' },
  thuy: { tell: 0.28, hit: 0.9, radius: 1.5, word: 'play-b-fx.tieUp' },
  hoa:  { tell: 0.26, hit: 0.72, arc: 1.85, reach: 3.15, word: 'play-b-fx.phung' },
};

export function skillOf(element) { return SKILL[element] || SKILL.kim; }

/** phase: 'tell' (ground warning) → 'hit' → 'out'. */
export function skillClock(element, t) {
  const s = skillOf(element);
  const total = s.tell + s.hit + 0.08;
  let phase = 'out', k = 1;
  if (t < s.tell) { phase = 'tell'; k = t / s.tell; }
  else if (t < s.tell + s.hit) { phase = 'hit'; k = (t - s.tell) / s.hit; }
  return { ...s, phase, k, total, done: t >= total };
}

/** Heading the game uses: 0 looks along +x, positive turns toward -z. */
export function headingOf(from, to) {
  return Math.atan2(-(to.z - from.z), to.x - from.x);
}

/**
 * Points along a slash / fan in front of `from`, opening toward `to`.
 * n samples, arc in radians, reach in metres, lift is the height of the middle.
 */
export function arcPoints(from, to, { n = 9, arc = 1.4, reach = 2.4, lift = 0.9 } = {}) {
  const h = headingOf(from, to);
  const pts = [];
  const count = Math.max(2, n | 0);
  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    const a = h - arc / 2 + u * arc;
    pts.push({
      x: from.x + Math.cos(a) * reach,
      y: (from.y || 0) + lift * Math.sin(u * Math.PI),
      z: from.z - Math.sin(a) * reach,
      a, u,
    });
  }
  return pts;
}

/** A row of wall blocks at `to`, across the line from → to. */
export function wallBlocks(from, to, { n = 6, width = 2.5, height = 1.4 } = {}) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const len = Math.hypot(dx, dz) || 1;
  const fx = dx / len, fz = dz / len;
  const sx = -fz, sz = fx;
  const count = Math.max(1, n | 0);
  const blocks = [];
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0 : i / (count - 1) - 0.5;
    blocks.push({
      x: to.x + sx * u * width,
      z: to.z + sz * u * width,
      h: height * (0.7 + 0.3 * Math.cos(u * Math.PI)),
      delay: Math.abs(u) * 0.12,
      u,
    });
  }
  return blocks;
}

/** Samples on a circle. `spin` rotates the whole ring (radians). */
export function ringPoints(center, radius, n, spin = 0) {
  const count = Math.max(3, n | 0);
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = spin + (i / count) * TAU;
    pts.push({ x: center.x + Math.cos(a) * radius, y: center.y || 0, z: center.z + Math.sin(a) * radius, a });
  }
  return pts;
}

/** A leaf's place in a heal spiral around `at`: u 0..1 climbs and tightens. */
export function leafSpiral(at, u, i, n, radius = 1.6) {
  const a = (i / n) * TAU + u * TAU * 1.4;
  const r = radius * (1 - 0.75 * clamp01(u));
  return {
    x: at.x + Math.cos(a) * r,
    y: (at.y || 0) + 0.15 + u * 1.5,
    z: at.z + Math.sin(a) * r,
    spin: a,
  };
}
