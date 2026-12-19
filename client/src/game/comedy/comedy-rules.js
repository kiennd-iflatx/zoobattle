/**
 * Comedy library, pure part (no three.js, no DOM): beat timelines, easing, seeded randomness, which
 * slap a body can give, the gag descriptor (what the server will send so every client plays the same
 * gag) and the particle budget. Unit tested (comedy-rules.test.js).
 *
 * Descriptor (serializable, version 1):
 *   { v: 1, kind: 'slap' | 'punish' | 'gag' | 'release',
 *     type?: punish → 'cage'|'sweep'|'tickle'|'smack'|'tomato'|'dance'; gag → 'drop'|'goose'|'net'|'trampoline'|'fan',
 *     victim: agent id (the player it happens to), by?: agent id of the animal or person doing it,
 *     species?: what the doer is when it is not an agent the client knows (a zoo animal is client-simulated),
 *     x?, z?, h?: where the scene stands and which way it faces (punishments, gags), m and rad,
 *     to?: { x, z } (trampoline: where the victim lands; drop: where the animal runs home),
 *     at?: server ms when it started (a late joiner skips in), seed?: integer (same random beats everywhere),
 *     coins?: coins that fly out of the pocket (slap), sec?: how long a looping punishment runs }
 */

export const TAU = Math.PI * 2;
export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, k) => a + (b - a) * k;

/** Easing curves on 0..1. */
export const ease = {
  in: k => k * k,
  out: k => 1 - (1 - k) * (1 - k),
  inOut: k => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k)),
  /** Overshoots past 1 then settles (a pop). */
  back: (k, s = 1.70158) => { const t = k - 1; return t * t * ((s + 1) * t + s) + 1; },
  /** Springy settle (a net on its rope, a wobble back up). */
  elastic: k => (k <= 0 ? 0 : k >= 1 ? 1 : Math.pow(2, -9 * k) * Math.sin((k * 10 - 0.75) * (TAU / 3)) + 1),
};

/** A pulse on 0..1: up to 1 fast (by `rise`), then back down to 0 at k = 1 (a jump, a flinch). */
export function pulse(k, rise = 0.2) {
  if (k <= 0 || k >= 1) return 0;
  return k < rise ? ease.out(k / rise) : 1 - ease.inOut((k - rise) / (1 - rise));
}

/**
 * A timeline from beats [{ id, sec }]: total length, and where a moment falls.
 * at(t, loop) → { id, i, k (0..1 inside the beat), t0 (beat start), sec, total, cycle (loops done) }.
 * Past the end of a one-shot timeline it answers the last beat at k = 1, with `done: true`.
 */
export function timeline(beats) {
  const list = beats.filter(b => b && b.sec > 0);
  const starts = [];
  let total = 0;
  for (const b of list) { starts.push(total); total += b.sec; }
  const at = (t, loop = false) => {
    if (!list.length) return { id: null, i: -1, k: 1, t0: 0, sec: 0, total: 0, cycle: 0, done: true };
    let cycle = 0, u = t < 0 ? 0 : t;
    if (loop && total > 0) { cycle = Math.floor(u / total); u -= cycle * total; }
    if (!loop && u >= total) {
      const i = list.length - 1;
      return { id: list[i].id, i, k: 1, t0: starts[i], sec: list[i].sec, total, cycle: 0, done: true };
    }
    let i = 0;
    while (i < list.length - 1 && u >= starts[i + 1]) i++;
    return { id: list[i].id, i, k: clamp01((u - starts[i]) / list[i].sec), t0: starts[i], sec: list[i].sec, total, cycle, done: false };
  };
  /** Start time of beat `id` (or -1). */
  const start = id => { const i = list.findIndex(b => b.id === id); return i < 0 ? -1 : starts[i]; };
  return { total, at, start, beats: list };
}

/**
 * Has a beat edge been crossed between t0 and t1 (looping or not)? Used to fire a sound or word once
 * at a moment of a looping scene: crossed(1.2, 0.95, 1.25, 3) is true once per 3-s cycle.
 */
export function crossed(mark, t0, t1, period = 0) {
  if (t1 <= t0) return false;
  if (!period) return t0 < mark && t1 >= mark;
  const c0 = Math.floor((t0 - mark) / period), c1 = Math.floor((t1 - mark) / period);
  return c1 > c0;
}

/** Seeded random (mulberry32): the same seed gives the same beats on every client. */
export function rng(seed = 1) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A slapped spin: `turns` full turns over 0..1, fast at first and slowing (ease out, cubic), so the
 * victim whirls then teeters. Returns the angle (rad).
 */
export function spinAngle(k, turns = 3) {
  const u = clamp01(k);
  return (1 - Math.pow(1 - u, 3)) * turns * TAU;
}

/** A dizzy wobble: the body circles round its feet (roll, lean) with a slowly wandering size. */
export function wobble(t, amp = 0.16, freq = 2.2) {
  const a = amp * (0.75 + 0.25 * Math.sin(t * 0.9));
  return { roll: Math.sin(t * freq * TAU / 2) * a, lean: Math.cos(t * freq * TAU / 2) * a * 0.8 };
}

/** Parabolic flight from 0..1: height of an arc `h` m high. */
export const arc = (k, h) => 4 * h * clamp01(k) * (1 - clamp01(k));
export function slapKindOf(rig = {}) {
  const legs = Array.isArray(rig.legs) ? rig.legs.length : (rig.legs | 0);
  if (rig.person) return 'hand';
  if (rig.trunk) return 'trunk';
  if (rig.flippers || (rig.wings && legs <= 2)) return 'flipper';
  if (legs === 0) return 'tail';
  if (rig.tail && /croc|alligator|kangaroo|shark/.test(rig.type || '')) return 'tail';
  if (legs >= 4) return 'paw';
  return 'head';
}
/** The comic word each slap makes. */
export const SLAP_WORD = { trunk: 'play-b-fx.bop', flipper: 'play-b-fx.chat', tail: 'play-b-fx.quat', paw: 'play-b-fx.bop', head: 'play-b-fx.coc', hand: 'play-b-fx.bop' };

/** The slap's beats (seconds). calm = "reduce motion": a shorter spin, no long dizzy circling. */
export function slapBeats(calm = false) {
  return timeline([
    { id: 'eye', sec: 0.3 },          // the animal turns, a beat of eye contact (the victim freezes)
    { id: 'wind', sec: 0.42 },        // wind-up: pulled back, squashed (anticipation)
    { id: 'hold', sec: 0.12 },        // the held top of the wind-up (comic pause)
    { id: 'strike', sec: 0.07 },      // the slap itself (fast)
    { id: 'stop', sec: 0.1 },         // hit-stop: everything freezes on the contact frame
    { id: 'spin', sec: calm ? 0.6 : 1.15 }, // the victim whirls round
    { id: 'dizzy', sec: calm ? 0.8 : 1.5 }, // teeters with birds round the head
    { id: 'up', sec: 0.55 },          // shakes it off and stands up
  ]);
}

/** Kinds of punishment and gag (descriptor `type`). */
export const PUNISH_TYPES = ['cage', 'sweep', 'tickle', 'smack', 'tomato', 'dance'];
export const GAG_TYPES = ['drop', 'goose', 'net', 'trampoline', 'fan', 'slip', 'victory', 'sob', 'ouch', 'caught'];
/** Seconds a one-shot gag lasts (release and slap included) — the server can wait this long. */
export const GAG_SEC = { drop: 3.4, goose: 4.2, net: 4.4, trampoline: 3.9, fan: 4.2, slip: 2.9, victory: 2.7, sob: 2.6, ouch: 1.3, caught: 2.4, release: 1.8 };
/** One loop of each punishment (seconds): the scene repeats it until stopped. */
export const PUNISH_LOOP = { cage: 3.2, sweep: 4.6, tickle: 2.4, smack: 1.6, tomato: 3.6, dance: 6.4 };

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const id = v => (typeof v === 'string' || typeof v === 'number' ? v : undefined);

/**
 * Check and clean a descriptor (from the network): unknown kind/type → null; numbers must be finite;
 * coins 0..999; sec 1..600. Fields not named in the format are dropped.
 */
export function normalize(d) {
  if (!d || typeof d !== 'object') return null;
  const kind = d.kind;
  if (!['slap', 'punish', 'gag', 'release'].includes(kind)) return null;
  if (kind === 'punish' && !PUNISH_TYPES.includes(d.type)) return null;
  if (kind === 'gag' && !GAG_TYPES.includes(d.type)) return null;
  if (id(d.victim) === undefined) return null;
  const out = { v: 1, kind, victim: d.victim };
  if (kind === 'punish' || kind === 'gag') out.type = d.type;
  if (id(d.by) !== undefined) out.by = d.by;
  if (typeof d.species === 'string' && /^[a-z_]{1,24}$/.test(d.species)) out.species = d.species;
  for (const k of ['x', 'z', 'h', 'at']) if (num(d[k]) !== undefined) out[k] = d[k];
  if (d.to && num(d.to.x) !== undefined && num(d.to.z) !== undefined) out.to = { x: d.to.x, z: d.to.z };
  if (num(d.seed) !== undefined) out.seed = Math.floor(Math.abs(d.seed)) % 2147483647;
  if (num(d.coins) !== undefined) out.coins = Math.max(0, Math.min(999, Math.round(d.coins)));
  if (num(d.sec) !== undefined) out.sec = Math.max(1, Math.min(600, d.sec));
  if (typeof d.hat === 'string' && /^#[0-9a-f]{6}$/i.test(d.hat)) out.hat = d.hat;
  return out;
}

/** Length of a descriptor's show in seconds (Infinity for a punishment without `sec`). */
export function lengthOf(d) {
  if (d.kind === 'slap') return slapBeats().total;
  if (d.kind === 'release') return GAG_SEC.release;
  if (d.kind === 'gag') return GAG_SEC[d.type] || 3;
  return d.sec || Infinity;
}

/**
 * Where a client joining late starts: seconds already gone (from `at`, server ms, against `now`).
 * One-shots that are over answer `skip: true` (nothing to show); a looping punishment joins mid-loop.
 */
export function startOffset(d, now) {
  if (!d || d.at === undefined || now === undefined) return { t: 0, skip: false };
  const t = Math.max(0, (now - d.at) / 1000);
  const len = lengthOf(d);
  return { t, skip: t >= len };
}

/**
 * How many particles the effects may use: fewer on 'low' quality, fewer still and no long motion with
 * reduce motion. Returns { k (share 0..1), leaves, drips, coins, feathers, birds, calm }.
 */
export function budget(quality = 'high', calm = false) {
  const k = calm ? 0.35 : quality === 'low' ? 0.5 : quality === 'medium' ? 0.75 : 1;
  const n = v => Math.max(1, Math.round(v * k));
  return { k, calm, leaves: n(24), drips: n(10), coins: n(14), feathers: n(8), birds: calm ? 2 : 3, lines: n(10) };
}

/** Coins shown flying for an amount lost: a few for little, more for a lot, capped by the budget. */
export function coinCount(amount, cap = 14) {
  if (!(amount > 0)) return 0;
  return Math.max(3, Math.min(cap, Math.round(3 + Math.log2(amount + 1) * 1.6)));
}
