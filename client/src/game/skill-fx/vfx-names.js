/**
 * The code names of every light skill / particle effect, in ONE list (pure: no three.js, no DOM; unit tested in
 * __tests__/vfx-names.test.js). A beast's skill or the battle plays an effect by its name only
 * (skill-fx/vfx-play.js `playVfx('hoa.impact.3', { from, to, model })`).
 *
 *   <element>.<phase>.<tier>   element kim | moc | thuy | hoa | tho | gio, phase cast | travel | impact | loop, tier 1..3
 *   <element>.sig.<name>       a signature skill (premium: a whole skill with wind-up, main hit and aftermath, hit-stop
 *                              and shake beats; SIGNATURE says what each is for), built in skill-fx/vfx-signature.js
 *   common.<name>              hit, dust, heal, stun, buff, debuff, freeze, burn, vanish, appear, cheer, win
 *
 * Each name is a list of layers drawn by the libraries the game already has: gpu-particles.js pools (ring, puff,
 * spark, chip, and the swirl / streak kinds added for these), fx.js fxImpact (the shared blow pool, in the
 * element's colours), pixel-fx.js films (the pixelfx library in toon blocks; from medium quality up) and fx.js stars.
 * No layer makes a mesh or a material: every piece goes into a pool that already draws every effect of its kind.
 *
 * Layer: { k, at, t (start, s), dur (life, s), … } — `at` is where it plays: 'caster' (from), 'target' (to),
 * 'model' (the body given, where it is now), 'path' (from → to). Counts (`n`) are the high-quality counts:
 * vfx-play.js scales them by Settings.qualityProfile().vfx. Every name ends within MAX_SEC (VFX.md: ≤ 1.5 s); a
 * `loop` is 1.5 s of an aura on a body, played again by the caller to last longer.
 */

import { SIGNATURE_BUILD } from './vfx-signature.js';

export const VFX_ELEMENTS = ['kim', 'moc', 'thuy', 'hoa', 'tho', 'gio'];
export const VFX_PHASES = ['cast', 'travel', 'impact', 'loop'];
export const VFX_TIERS = [1, 2, 3];
export const COMMON = ['hit', 'dust', 'heal', 'stun', 'buff', 'debuff', 'freeze', 'burn', 'vanish', 'appear', 'cheer', 'win'];
/** No effect runs longer (VFX.md rule 4). */
export const MAX_SEC = 1.5;
/** The game's element names: gió is `wind` in skill-fx (skill-fx-rules.js ELEMENTS). */
export const SKILL_EL = { kim: 'kim', moc: 'moc', thuy: 'thuy', hoa: 'hoa', tho: 'tho', gio: 'wind' };
const ALIAS = { wind: 'gio', phong: 'gio', metal: 'kim', wood: 'moc', water: 'thuy', fire: 'hoa', rock: 'tho', earth: 'tho' };

/**
 * Colours of an element, dark to light, from the game's palette (wild-beast HANH_HEX for the main tone, skill-fx TONE
 * for the rest); nothing paler than the light tone (no white blowing out over a lit spot). `ramps`: the splash of
 * fx.js fxImpact (outer, mid, core: lit, mid, shade tones). `film`: the skill-fx RAMP that recolours a pixel film.
 */
export const LOOK = {
  hoa: {
    decal: 0x5a2a1a,
    main: 0xf26b3a, light: 0xffc23d, dark: 0xa83a22, extra: 0xff8a2a, smoke: 0x6a5a52,
    ramps: { outer: [0xff9440, 0xe8622a, 0xa83a1c], mid: [0xffe27a, 0xffc02e, 0xd98a1a], core: [0xffe9a8, 0xffd25a, 0xe8a23a] },
    film: 'hoa',
  },
  thuy: {
    decal: 0x2f5f80,
    main: 0x4fb3e8, light: 0x9ee4ff, dark: 0x2f6f9f, extra: 0x6cc4ee, smoke: 0xbfe6f6,
    ramps: { outer: [0x6cc4ee, 0x3a8bd8, 0x2c58aa], mid: [0xa6ecff, 0x62c8f4, 0x3a8bd8], core: [0xdcf6ff, 0xa6ecff, 0x62c8f4] },
    film: 'thuy',
  },
  moc: {
    decal: 0x2c4a1c,
    main: 0x6cc24a, light: 0xc6e87a, dark: 0x3f7420, extra: 0xf2d16b, smoke: 0xa8d88a,
    ramps: { outer: [0x86c84e, 0x5fa836, 0x357a34], mid: [0xc6e87a, 0x86c84e, 0x5fa836], core: [0xf4f0b0, 0xc6e87a, 0x86c84e] },
    film: 'moc',
  },
  kim: {
    decal: 0x6a4a12,
    main: 0xf2d16b, light: 0xfff0b0, dark: 0x9a6a14, extra: 0xc7950f, smoke: 0xd8d2bc,
    ramps: { outer: [0xffd23f, 0xc7950f, 0x8a5e12], mid: [0xffe98a, 0xffd23f, 0xc7950f], core: [0xfff6cc, 0xffe98a, 0xffd23f] },
    film: 'kim',
  },
  tho: {
    decal: 0x4a3420,
    main: 0xc99a5b, light: 0xe8c48c, dark: 0x6e4826, extra: 0x938c7c, smoke: 0xd9c3a0,
    ramps: { outer: [0xb8834c, 0x8c5a2e, 0x5e3e22], mid: [0xd9a85a, 0xb8834c, 0x8c5a2e], core: [0xefd3a0, 0xd9a85a, 0xb0834e] },
    film: 'thoLight',
  },
  gio: {
    decal: 0x7fb0a6,
    main: 0xa8dccf, light: 0xe2f4ee, dark: 0x6fa8a0, extra: 0x8fc23a, smoke: 0xd8ece6,
    ramps: { outer: [0xc8ece2, 0x9fd4c6, 0x6fa8a0], mid: [0xe2f4ee, 0xc8ece2, 0x9fd4c6], core: [0xf0f8f4, 0xe2f4ee, 0xc8ece2] },
    film: 'wind',
  },
};
/** Confetti and cheers: the game's shirt colours (shared/config SHIRTS), no white. */
const PARTY = [0xf0b23b, 0xd8483c, 0x6f8fd8, 0x58b05a, 0xe86e8f, 0x8e6bd1, 0x2fa3a6];
const GOLD = [0xf2d16b, 0xffc23d, 0xc7950f];

/** Tier 1..3: size of everything (skill-fx tierScale) and how many pieces. */
export const tierSize = tier => [0.8, 1, 1.28][tier - 1];
const tierN = (base, tier) => Math.max(1, Math.round(base * [0.65, 1, 1.45][tier - 1]));

/* ── Element phases ───────────────────────────────────────────── */

/** cast: gathering at the caster — a ring closing in, lines drawn in, pieces swirling up into the body, a pop. */
function cast(el, T) {
  const L = LOOK[el], k = tierSize(T), cols = [L.main, L.light, L.dark];
  const sec = 0.55 + 0.1 * T, out = [
    { k: 'ring', at: 'caster', t: 0, dur: sec * 0.8, from: 1.9 * k, to: 0.45 * k, width: 0.18, color: L.main },
    { k: 'streaks', at: 'caster', t: 0, dur: 0.5, n: tierN(10, T), colors: cols, mode: 'in', width: 0.05 * k, len: 0.55 * k, reach: 2 * k, y: 0.9, stagger: sec * 0.45 },
    { k: 'swirl', at: 'caster', t: 0, dur: sec, n: tierN(10, T), colors: cols, r0: 1.25 * k, r1: 0.35 * k, turn: 6, rise: 0.9, size: 0.13 * k, y: 0.1, stagger: 0.2 },
  ];
  const pop = sec - 0.12;
  if (el === 'hoa') out.push({ k: 'sparks', at: 'caster', t: 0.1, dur: 0.6, n: tierN(8, T), colors: [L.light, L.extra], speed: 0.8, up: 3.2, size: 0.8 * k, glow: 0.6, y: 0.4 });
  if (el === 'thuy') out.push({ k: 'ring', at: 'caster', t: 0.15, dur: 0.6, from: 0.3 * k, to: 1.3 * k, width: 0.1, color: L.light }, { k: 'puffs', at: 'caster', t: 0, dur: sec, n: tierN(6, T), colors: [L.smoke, L.light], spread: 0.9 * k, rise: 0.4, size: 0.35, mode: 'in', y: 0.5 });
  if (el === 'moc') out.push({ k: 'chips', at: 'caster', t: 0, dur: sec + 0.2, n: tierN(8, T), colors: [L.main, L.light, L.dark], speed: 0.5, up: 1.6, size: 0.16 * k, grav: 0, sway: 2.2, y: 0.2 });
  if (el === 'kim') out.push({ k: 'sparks', at: 'caster', t: pop - 0.1, dur: 0.45, n: tierN(8, T), colors: [L.light, L.main], speed: 2.4, up: 1.6, size: 0.7 * k, glow: 0.5, y: 0.9 });
  if (el === 'tho') out.push({ k: 'chips', at: 'caster', t: 0, dur: 0.9, n: tierN(8, T), colors: [L.main, L.dark, L.extra], speed: 1.2, up: 3.4, size: 0.16 * k, grav: 14, sway: 0, y: 0.1 }, { k: 'puffs', at: 'caster', t: 0.05, dur: 0.7, n: tierN(6, T), colors: [L.smoke], spread: 0.8 * k, rise: 0.5, size: 0.4, mode: 'out', y: 0.1 });
  if (el === 'gio') out.push({ k: 'swirl', at: 'caster', t: 0, dur: sec, n: tierN(8, T), colors: [L.light, L.main], r0: 1.8 * k, r1: 0.8 * k, turn: 10, rise: 1.4, size: 0.1 * k, y: 0.1, stagger: 0.15 }, { k: 'chips', at: 'caster', t: 0, dur: sec, n: tierN(4, T), colors: [L.extra], speed: 1.5, up: 1.2, size: 0.12, grav: 0, sway: 3, y: 0.3 });
  if (T >= 2) out.push({ k: 'sparks', at: 'caster', t: pop, dur: 0.45, n: tierN(6, T), colors: [L.light, L.main], speed: 2.2, up: 2.4, size: 0.8 * k, glow: el === 'hoa' || el === 'kim' ? 0.45 : 0, y: 0.9 });
  // tier 2: a glowing mark under the caster; tier 3: pillars of the element's light round it
  if (T >= 2) out.push({ k: 'ring', at: 'caster', t: 0, dur: sec + 0.2, from: 0.9 * k, to: 1.0 * k, width: 1, color: L.decal });
  if (T >= 3) out.push(
    { k: 'beams', at: 'caster', t: 0.05, dur: sec - 0.05, n: 6, radius: 0.85 * k, h: 2.6 * k, width: 0.07 * k, colors: [L.light, L.main], flick: 12 },
    { k: 'ring', at: 'caster', t: pop, dur: 0.5, from: 0.4 * k, to: 2.2 * k, width: 0.14, color: L.light },
    { k: 'swirl', at: 'caster', t: 0.1, dur: sec - 0.1, n: 8, colors: [L.light, L.main], r0: 0.6 * k, r1: 0.6 * k, turn: -8, rise: 2.4, size: 0.1 * k, y: 0.1, stagger: 0.2 },
    { k: 'streaks', at: 'caster', t: pop, dur: 0.35, n: 8, colors: [L.light, L.main], mode: 'out', width: 0.06 * k, len: 0.6 * k, reach: 1.8 * k, y: 0.9 },
  );
  return out;
}

/** travel: a body flying from the caster to the target (stretched along its flight) and its trail. */
function travel(el, T) {
  const L = LOOK[el], k = tierSize(T), cols = [L.light, L.main, L.dark];
  // tier 1 flies straight, tier 2 weaves, tier 3 adds a second body weaving the other way round it (a double helix)
  const body = { k: 'body', n: tierN(4, T), colors: cols, width: 0.22 * k, len: 0.85 * k, spread: 0.14 * k, y: 0.9, ...(T >= 2 ? { wave: { amp: 0.25 * k, freq: 10, phase: 0 } } : {}) };
  const trail = { k: 'trail', n: tierN(10, T), y: 0.9 };
  const out = [];
  if (el === 'hoa') out.push(body, { ...trail, piece: 'puff', colors: [L.extra, L.main, L.smoke], size: 0.32 * k, life: 0.5 }, { ...trail, piece: 'sparkGlow', colors: [L.light, L.extra], size: 0.7 * k, life: 0.45, n: tierN(8, T) });
  if (el === 'thuy') out.push(body, { ...trail, piece: 'spark', colors: [L.light, L.main], size: 0.65 * k, life: 0.5 }, { ...trail, piece: 'puff', colors: [L.smoke], size: 0.24 * k, life: 0.45, n: tierN(6, T) });
  if (el === 'moc') out.push({ ...body, colors: [L.main, L.dark, L.light] }, { ...trail, piece: 'chip', colors: [L.main, L.light, L.dark], size: 0.14 * k, life: 0.6 }, { ...trail, piece: 'spark', colors: [L.extra], size: 0.45, life: 0.4, n: tierN(5, T) });
  if (el === 'kim') out.push({ ...body, len: 1.3 * k, width: 0.1 * k }, { ...trail, piece: 'streak', colors: [L.light, L.main], size: 0.05 * k, life: 0.25 }, { ...trail, piece: 'sparkGlow', colors: [L.main], size: 0.5, life: 0.35, n: tierN(6, T) });
  if (el === 'tho') out.push({ ...body, rock: true, n: tierN(3, T), colors: [L.main, L.dark, L.extra], width: 0.3 * k }, { ...trail, piece: 'puff', colors: [L.smoke, L.light], size: 0.3 * k, life: 0.5 });
  if (el === 'gio') out.push({ ...body, colors: [L.light, L.main] }, { ...trail, piece: 'swirl', colors: [L.light, L.main], size: 0.1 * k, life: 0.45, n: tierN(12, T) }, { ...trail, piece: 'puff', colors: [L.smoke], size: 0.22 * k, life: 0.4, n: tierN(5, T) });
  out.push({ k: 'ring', at: 'caster', t: 0, dur: 0.4, from: 0.3 * k, to: 1.1 * k, width: 0.15, color: L.main });
  if (T >= 3) out.push({ ...body, rock: false, n: 3, spread: 0, width: 0.12 * k, len: 0.6 * k, colors: [L.light, L.main], wave: { amp: 0.42 * k, freq: 10, phase: Math.PI } });
  return out;
}

/** impact: where it lands — the shared blow splash in the element's colours, a ground ring and the element's burst. */
function impact(el, T) {
  const L = LOOK[el], k = tierSize(T);
  const out = [
    { k: 'splash', at: 'target', t: 0, size: 0.75 * k, big: T >= 3, y: 0.8 },
    { k: 'ring', at: 'target', t: 0, dur: 0.55, from: 0.3 * k, to: 1.9 * k, width: 0.18, color: L.main },
  ];
  // tier 2: a mark left on the ground; tier 3: the element's shapes burst out round the hit (below)
  if (T >= 2) out.push({ k: 'ring', at: 'target', t: 0.1, dur: 0.5, from: 0.2 * k, to: 1.3 * k, width: 0.12, color: L.light }, { k: 'ring', at: 'target', t: 0, dur: 0.9, from: 0.85 * k, to: 0.95 * k, width: 1, color: L.decal });
  if (el === 'hoa') out.push({ k: 'sparks', at: 'target', t: 0, dur: 0.7, n: tierN(10, T), colors: [L.light, L.extra, L.main], speed: 2.6, up: 3.4, size: 0.9 * k, glow: 0.5, y: 0.6 }, { k: 'puffs', at: 'target', t: 0.08, dur: 0.8, n: tierN(5, T), colors: [L.smoke, L.dark], spread: 0.9 * k, rise: 1.2, size: 0.45, mode: 'up', y: 0.5 });
  if (el === 'thuy') out.push({ k: 'sparks', at: 'target', t: 0, dur: 0.65, n: tierN(12, T), colors: [L.light, L.main], speed: 1.8, up: 4, size: 0.75 * k, glow: 0, y: 0.3 }, { k: 'ring', at: 'target', t: 0.22, dur: 0.5, from: 0.5 * k, to: 1.6 * k, width: 0.08, color: L.light }, { k: 'puffs', at: 'target', t: 0, dur: 0.6, n: tierN(6, T), colors: [L.smoke, L.light], spread: 1 * k, rise: 0.4, size: 0.4, mode: 'out', y: 0.3 });
  if (el === 'moc') out.push({ k: 'chips', at: 'target', t: 0, dur: 1.1, n: tierN(12, T), colors: [L.main, L.light, L.dark], speed: 2.4, up: 2.6, size: 0.17 * k, grav: 3.5, sway: 2.4, y: 0.6 }, { k: 'sparks', at: 'target', t: 0.05, dur: 0.5, n: tierN(6, T), colors: [L.extra], speed: 1.6, up: 2, size: 0.5, glow: 0, y: 0.6 });
  if (el === 'kim') out.push({ k: 'streaks', at: 'target', t: 0, dur: 0.32, n: tierN(10, T), colors: [L.light, L.main], mode: 'out', width: 0.06 * k, len: 0.9 * k, reach: 2.4 * k, y: 0.8 }, { k: 'sparks', at: 'target', t: 0, dur: 0.55, n: tierN(8, T), colors: [L.light, L.main], speed: 3, up: 2.6, size: 0.7 * k, glow: 0.5, y: 0.8 });
  if (el === 'tho') out.push({ k: 'chips', at: 'target', t: 0, dur: 1.1, n: tierN(10, T), colors: [L.main, L.dark, L.extra], speed: 2.4, up: 4.6, size: 0.2 * k, grav: 14, sway: 0, y: 0.2 }, { k: 'puffs', at: 'target', t: 0.03, dur: 0.8, n: tierN(8, T), colors: [L.smoke, L.light], spread: 1.3 * k, rise: 0.5, size: 0.5, mode: 'out', y: 0.1 }, { k: 'ring', at: 'target', t: 0, dur: 1.1, from: 1.1 * k, to: 1.3 * k, width: 0.55, color: L.dark });
  if (el === 'gio') out.push({ k: 'swirl', at: 'target', t: 0, dur: 0.6, n: tierN(12, T), colors: [L.light, L.main], r0: 0.3 * k, r1: 2 * k, turn: 9, rise: 0.8, size: 0.11 * k, y: 0.4 }, { k: 'puffs', at: 'target', t: 0, dur: 0.65, n: tierN(8, T), colors: [L.smoke, L.light], spread: 1.4 * k, rise: 0.3, size: 0.4, mode: 'out', y: 0.3 }, { k: 'streaks', at: 'target', t: 0, dur: 0.35, n: tierN(6, T), colors: [L.light], mode: 'side', width: 0.05 * k, len: 0.8 * k, reach: 2.2 * k, y: 0.7 });
  // tier 3: a second, later burst over the blow (particles: `lite`) and a wider ring (the library's leaned films smear
  // sideways at the game camera at this size: none here)
  if (T >= 3) out.push({ k: 'splash', at: 'target', t: 0.09, size: 0.55 * k, big: false, y: 1.2, lite: true }, { k: 'ring', at: 'target', t: 0.18, dur: 0.6, from: 0.6 * k, to: 2.6 * k, width: 0.1, color: L.light }, ...IMPACT_SHAPES[el](L, k));
  return out;
}

/** Tier 3 hits: the element's own shapes round the target (gpu-particles stakes: one draw call per shape). */
const IMPACT_SHAPES = {
  kim: (L, k) => [{ k: 'stakes', shape: 'blade', at: 'target', place: 'ring', t: 0, n: 4, radius: 1.1 * k, size: 0.7 * k, stretch: 1, from: 3, inT: 0.2, outT: 0.75, dur: 0.85, tilt0: 0.35, tilt1: 0.35, face: 'in', stagger: 0.03, colors: [0xe2b23a, 0xc7950f] }],
  tho: (L, k) => [{ k: 'stakes', shape: 'spike', at: 'target', place: 'ring', t: 0, n: 5, radius: 1.0 * k, size: 0.4 * k, stretch: 2.2, from: -1.4, inT: 0.18, outT: 0.65, dur: 0.85, tilt0: 0.5, tilt1: 0.35, face: 'out', stagger: 0.02, colors: [0xb8834c, 0x8c5a2e] }],
  thuy: (L, k) => [{ k: 'stakes', shape: 'crystal', at: 'target', place: 'ring', t: 0, n: 5, radius: 0.9 * k, size: 0.4 * k, stretch: 1, from: -1.1, inT: 0.18, outT: 0.65, dur: 0.85, tilt0: 0.5, tilt1: 0.35, face: 'out', stagger: 0.02, colors: [0x9ee4ff, 0x6cc4ee] }],
  moc: (L, k) => [{ k: 'stakes', shape: 'spike', at: 'target', place: 'ring', t: 0, n: 6, radius: 0.85 * k, size: 0.18 * k, stretch: 4, from: -1.2, inT: 0.2, outT: 0.65, dur: 0.9, tilt0: 0.6, tilt1: 0.3, face: 'out', stagger: 0.02, colors: [L.main, L.dark] }],
  hoa: (L, k) => [{ k: 'stakes', shape: 'spike', at: 'target', place: 'ring', t: 0, n: 6, radius: 0.9 * k, size: 0.3 * k, stretch: 2.4, from: -1, inT: 0.18, outT: 0.5, dur: 0.7, tilt0: 0.45, tilt1: 0.2, face: 'out', stagger: 0.015, colors: [L.extra, L.main, L.light] }],
  gio: (L, k) => [{ k: 'swirl', at: 'target', t: 0.05, dur: 0.7, n: 14, colors: [L.light, L.main], r0: 0.2, r1: 1.3 * k, turn: 11, rise: 2.8, size: 0.1 * k, y: 0.05, stagger: 0.25 }],
};

/** loop: 1.5 s of an aura on a body — bursts every 0.3 s where the body is now (it may move). */
function loop(el, T) {
  const L = LOOK[el], k = tierSize(T), cols = [L.main, L.light, L.dark];
  const each = [{ k: 'swirl', at: 'model', t: 0, dur: 0.7, n: tierN(5, T), colors: cols, r0: 0.8 * k, r1: 0.6 * k, turn: 5, rise: 1.1, size: 0.13 * k, y: 0.15, stagger: 0.2 }];
  if (el === 'hoa') each.push({ k: 'sparks', at: 'model', t: 0, dur: 0.55, n: tierN(3, T), colors: [L.light, L.extra], speed: 0.4, up: 3, size: 0.6 * k, glow: 0.6, y: 0.5 });
  if (el === 'thuy') each.push({ k: 'puffs', at: 'model', t: 0, dur: 0.6, n: tierN(2, T), colors: [L.smoke, L.light], spread: 0.5 * k, rise: 1.4, size: 0.18, mode: 'up', y: 0.6 }, { k: 'sparks', at: 'model', t: 0.1, dur: 0.5, n: tierN(2, T), colors: [L.main], speed: 0.5, up: 0.5, size: 0.5, glow: 0, y: 1.2 });
  if (el === 'moc') each.push({ k: 'chips', at: 'model', t: 0, dur: 0.9, n: tierN(2, T), colors: [L.main, L.light], speed: 0.4, up: 0.8, size: 0.13 * k, grav: 0, sway: 2.4, y: 0.4 });
  if (el === 'kim') each.push({ k: 'streaks', at: 'model', t: 0, dur: 0.2, n: tierN(3, T), colors: [L.light, L.main], mode: 'out', width: 0.04 * k, len: 0.4 * k, reach: 0.9 * k, y: 0.9 }, { k: 'sparks', at: 'model', t: 0.05, dur: 0.4, n: tierN(2, T), colors: [L.light], speed: 1, up: 1.4, size: 0.45, glow: 0.5, y: 1 });
  if (el === 'tho') each.push({ k: 'swirl', at: 'model', t: 0, dur: 0.8, n: tierN(2, T), colors: [L.main, L.extra], r0: 0.9 * k, r1: 0.9 * k, turn: 3.5, rise: 0.25, size: 0.2 * k, y: 0.3 }, { k: 'puffs', at: 'model', t: 0, dur: 0.5, n: tierN(2, T), colors: [L.smoke], spread: 0.6 * k, rise: 0.2, size: 0.3, mode: 'out', y: 0.05 });
  if (el === 'gio') each.push({ k: 'swirl', at: 'model', t: 0, dur: 0.6, n: tierN(4, T), colors: [L.light, L.main], r0: 1 * k, r1: 0.8 * k, turn: 9, rise: 1.6, size: 0.08 * k, y: 0.1 });
  const out = [{ k: 'emit', every: 0.3, sec: 1.5 - 0.9, layers: each }, { k: 'ring', at: 'model', t: 0, dur: 0.8, from: 0.6 * k, to: 1.1 * k, width: 0.12, color: L.main }];
  if (T >= 2) out.push({ k: 'ring', at: 'model', t: 0.7, dur: 0.8, from: 0.6 * k, to: 1.1 * k, width: 0.12, color: L.main });
  // tier 3: the library's status film where it reads in the element's colours (fire, lightning); the others more pieces
  if (T >= 3 && (el === 'hoa' || el === 'kim')) out.push({ k: 'film', at: 'model', t: 0, id: el === 'hoa' ? 'status/burning' : 'lightning/electrified', scale: 1.0 * k, y: 0.4, pal: el === 'kim', hold: 1.4 });
  else if (T >= 3) out.push({ k: 'emit', every: 0.3, sec: 0.6, layers: [{ k: 'swirl', at: 'model', t: 0, dur: 0.8, n: 4, colors: [L.light, L.main], r0: 1.1 * k, r1: 0.9 * k, turn: -6, rise: 0.6, size: 0.12 * k, y: 0.3 }] });
  return out;
}

/* ── The common set ───────────────────────────────────────────── */

const C_LIGHT = 0xffe9a8, C_AMBER = 0xffc23d, C_DUST = 0xd9c3a0, C_SMOKE = 0xb8aea0, C_HEAL = [0x86d86a, 0xc6e87a, 0xf2e8a0];
const C_DOWN = [0x7d4fb0, 0x9a86c4, 0x566072], C_ICE = [0x9ee4ff, 0xbfeaff, 0x6cc4ee], C_UP = [0xf26b3a, 0xffc23d, 0xd8483c];

const COMMON_LAYERS = {
  hit: () => [
    { k: 'splash', at: 'target', t: 0, size: 0.7, big: false, y: 0.8, ordinary: true },
    { k: 'sparks', at: 'target', t: 0, dur: 0.5, n: 6, colors: [C_AMBER, 0xff9440], speed: 2.4, up: 2.4, size: 0.7, glow: 0, y: 0.8 },
    { k: 'ring', at: 'target', t: 0, dur: 0.4, from: 0.3, to: 1.2, width: 0.15, color: C_AMBER },
  ],
  dust: () => [
    { k: 'puffs', at: 'target', t: 0, dur: 0.55, n: 5, colors: [C_DUST, 0xc8b08a], spread: 0.6, rise: 0.4, size: 0.3, mode: 'back', y: 0.05 },
    { k: 'chips', at: 'target', t: 0, dur: 0.5, n: 3, colors: [0x8c5a2e, 0xb8834c], speed: 1, up: 2, size: 0.08, grav: 12, sway: 0, y: 0.05 },
  ],
  heal: () => [
    { k: 'swirl', at: 'model', t: 0, dur: 1.1, n: 18, colors: C_HEAL, r0: 1.0, r1: 0.45, turn: 4, rise: 1.6, size: 0.17, y: 0.1, stagger: 0.35 },
    { k: 'streaks', at: 'model', t: 0.1, dur: 0.7, n: 8, colors: [0x86d86a, 0xc6e87a], mode: 'up', width: 0.08, len: 0.5, reach: 0.7, y: 0.2, stagger: 0.4 },
    { k: 'sparks', at: 'model', t: 0.2, dur: 0.8, n: 6, colors: [0xc6e87a], speed: 0.4, up: 2.4, size: 0.8, glow: 0, y: 0.6 },
    { k: 'ring', at: 'model', t: 0, dur: 0.8, from: 0.4, to: 1.4, width: 0.15, color: 0x86d86a },
  ],
  stun: () => [
    { k: 'stars', at: 'model', t: 0, sec: 1.4 },
    { k: 'ring', at: 'model', t: 0, dur: 0.45, from: 0.2, to: 1.1, width: 0.12, color: C_AMBER },
    { k: 'sparks', at: 'model', t: 0, dur: 0.5, n: 5, colors: [C_AMBER, 0xf2d16b], speed: 1.6, up: 2.4, size: 0.6, glow: 0, y: 1.2 },
  ],
  buff: () => [
    { k: 'streaks', at: 'model', t: 0, dur: 0.6, n: 14, colors: C_UP, mode: 'up', width: 0.1, len: 0.9, reach: 0.9, y: 0.1, stagger: 0.45 },
    { k: 'swirl', at: 'model', t: 0, dur: 0.8, n: 10, colors: C_UP, r0: 1.0, r1: 0.6, turn: 7, rise: 2, size: 0.15, y: 0.1, stagger: 0.2 },
    { k: 'ring', at: 'model', t: 0, dur: 0.55, from: 0.4, to: 1.5, width: 0.16, color: 0xf26b3a },
    { k: 'ring', at: 'model', t: 0.35, dur: 0.55, from: 0.4, to: 1.3, width: 0.12, color: C_AMBER },
  ],
  debuff: () => [
    { k: 'streaks', at: 'model', t: 0, dur: 0.6, n: 10, colors: C_DOWN, mode: 'down', width: 0.06, len: 0.6, reach: 0.8, y: 2.2, stagger: 0.4 },
    { k: 'puffs', at: 'model', t: 0.1, dur: 0.9, n: 6, colors: [0x7d6a94, 0x566072], spread: 0.7, rise: -0.4, size: 0.35, mode: 'sink', y: 1.4 },
    { k: 'ring', at: 'model', t: 0, dur: 0.8, from: 1.5, to: 0.4, width: 0.16, color: 0x7d4fb0 },
  ],
  freeze: () => [
    { k: 'swirl', at: 'model', t: 0, dur: 0.7, n: 10, colors: C_ICE, r0: 1.3, r1: 0.4, turn: 5, rise: 0.6, size: 0.12, y: 0.2, stagger: 0.2 },
    { k: 'chips', at: 'model', t: 0.45, dur: 0.9, n: 8, colors: C_ICE, speed: 1.4, up: 2.2, size: 0.13, grav: 10, sway: 0, y: 0.7 },
    { k: 'streaks', at: 'model', t: 0.45, dur: 0.3, n: 6, colors: C_ICE, mode: 'out', width: 0.06, len: 0.5, reach: 1.2, y: 0.7 },
    { k: 'ring', at: 'model', t: 0, dur: 1, from: 1.2, to: 1.3, width: 0.4, color: 0x9ee4ff },
    { k: 'film', at: 'model', t: 0.2, id: 'status/frozen', scale: 1, y: 0.3, pal: false, hold: 1.2 },
  ],
  burn: () => [
    { k: 'swirl', at: 'model', t: 0, dur: 0.7, n: 14, colors: [0xff8a2a, 0xffc23d, 0xf26b3a], r0: 0.6, r1: 0.3, turn: 6, rise: 2, size: 0.16, y: 0.2, stagger: 0.6 },
    { k: 'sparks', at: 'model', t: 0, dur: 0.6, n: 10, colors: [0xffc23d, 0xff8a2a], speed: 0.6, up: 3.2, size: 0.8, glow: 0.6, y: 0.5 },
    { k: 'puffs', at: 'model', t: 0.2, dur: 0.9, n: 5, colors: [0x6a5a52, 0x8a7a70], spread: 0.6, rise: 1.4, size: 0.35, mode: 'up', y: 1.2 },
  ],
  vanish: () => [
    { k: 'puffs', at: 'target', t: 0, dur: 0.9, n: 14, colors: [C_SMOKE, 0xd8d0c4, 0x9a9088], spread: 1.3, rise: 0.9, size: 0.6, mode: 'out', y: 0.5 },
    { k: 'sparks', at: 'target', t: 0, dur: 0.6, n: 6, colors: [C_LIGHT, 0xd8d0c4], speed: 2.4, up: 2.6, size: 0.6, glow: 0, y: 0.7 },
    { k: 'ring', at: 'target', t: 0, dur: 0.5, from: 0.3, to: 1.7, width: 0.2, color: 0xd8d0c4 },
    { k: 'film', at: 'target', t: 0, id: 'spawn/poof', scale: 1.2, y: 0.2, pal: false },
  ],
  appear: () => [
    { k: 'streaks', at: 'target', t: 0, dur: 0.4, n: 12, colors: GOLD, mode: 'in', width: 0.06, len: 0.7, reach: 2.2, y: 0.8, stagger: 0.12 },
    { k: 'ring', at: 'target', t: 0.35, dur: 0.6, from: 0.3, to: 1.9, width: 0.18, color: 0xf2d16b },
    { k: 'puffs', at: 'target', t: 0.35, dur: 0.7, n: 8, colors: [0xefe2c0, C_DUST], spread: 1.1, rise: 0.6, size: 0.45, mode: 'out', y: 0.3 },
    { k: 'sparks', at: 'target', t: 0.35, dur: 0.6, n: 8, colors: GOLD, speed: 2.4, up: 3, size: 0.7, glow: 0.4, y: 0.6 },
  ],
  cheer: () => [
    { k: 'chips', at: 'model', t: 0, dur: 1.4, n: 18, colors: PARTY, speed: 1.6, up: 5.5, size: 0.12, grav: 4, sway: 2.5, y: 1.4 },
    { k: 'sparks', at: 'model', t: 0, dur: 0.6, n: 6, colors: GOLD, speed: 1.8, up: 3, size: 0.6, glow: 0.3, y: 1.4 },
  ],
  win: () => [
    { k: 'chips', at: 'model', t: 0, dur: 1.45, n: 24, colors: PARTY, speed: 2.2, up: 6.5, size: 0.13, grav: 4, sway: 2.5, y: 1.2 },
    { k: 'chips', at: 'model', t: 0.3, dur: 1.15, n: 16, colors: PARTY, speed: 2.6, up: 5.5, size: 0.12, grav: 4, sway: 2.5, y: 1.2 },
    { k: 'swirl', at: 'model', t: 0, dur: 1.2, n: 16, colors: GOLD, r0: 1.4, r1: 0.6, turn: 5, rise: 2.2, size: 0.13, y: 0.1, stagger: 0.3 },
    { k: 'streaks', at: 'model', t: 0, dur: 0.45, n: 10, colors: GOLD, mode: 'out', width: 0.07, len: 0.9, reach: 2.6, y: 1.2 },
    { k: 'ring', at: 'model', t: 0, dur: 0.6, from: 0.4, to: 2.4, width: 0.18, color: 0xf2d16b },
    { k: 'ring', at: 'model', t: 0.4, dur: 0.6, from: 0.4, to: 1.9, width: 0.14, color: 0xffc23d },
  ],
};

/* ── The one list ─────────────────────────────────────────────── */

const EL_VI = { kim: 'Kim', moc: 'Mộc', thuy: 'Thủy', hoa: 'Hỏa', tho: 'Thổ', gio: 'Gió' };
const PHASE_VI = {
  cast: { kim: 'tia vàng hút vào, vòng thu lại, chớp sao khi gồng xong', moc: 'lá xoáy lên người, vòng xanh thu lại', thuy: 'giọt và hơi nước hút vào, gợn nước tỏa ra', hoa: 'than hồng bay lên, khối lửa xoáy vào thân', tho: 'đá vụn bật lên, bụi tỏa quanh chân', gio: 'gió xoáy rộng cuốn lá bay quanh' },
  travel: { kim: 'vệt vàng dài lao thẳng, tia lửa điện theo sau', moc: 'hạt xanh bay kèm lá rơi lả tả', thuy: 'khối nước bay để lại giọt và hơi', hoa: 'cầu lửa bay, khói và than theo sau', tho: 'đá ném vòng cung, rơi xuống nảy, kéo bụi', gio: 'luồng gió bay kèm xoáy nhỏ dọc đường' },
  impact: { kim: 'nổ vàng, tia sáng bắn tỏa ra', moc: 'nổ xanh, lá văng lả tả', thuy: 'bắn nước, giọt văng và gợn nước', hoa: 'nổ lửa, than văng, khói bốc', tho: 'nổ đất, đá vụn nảy, vết lõm và bụi', gio: 'gió tạt xoáy ra ngoài, khói tung' },
  loop: { kim: 'điện chớp lách tách quanh người', moc: 'lá xoay quanh người', thuy: 'bong bóng và giọt nước quanh người', hoa: 'than hồng bốc quanh người', tho: 'đá nhỏ quay quanh, bụi dưới chân', gio: 'gió xoáy quanh người' },
};
const TIER_VI = ['nhỏ', 'vừa', 'to, thêm lớp'];
const COMMON_VI = {
  hit: 'trúng đòn thường: tia nổ cam, vài tia lửa, vòng nhỏ',
  dust: 'bụi chân: vài cụm bụi và sỏi bắn ngược',
  heal: 'hồi máu: hạt xanh xoáy bay lên, vệt xanh nhẹ, vòng xanh',
  stun: 'choáng: sao và chim quay trên đầu, vòng vàng nhỏ',
  buff: 'tăng sức: vệt cam đỏ bắn lên, hai vòng tỏa',
  debuff: 'giảm sức: vệt tím rơi xuống, khói tím chìm, vòng thu lại',
  freeze: 'đóng băng: băng xoáy vào, vỡ thành mảnh, khối băng phủ',
  burn: 'bỏng: lửa xoáy bốc lên, than và khói',
  vanish: 'biến mất thành khói: đám khói lớn, vòng tỏa',
  appear: 'xuất hiện: tia vàng hút vào rồi bung ra khói và sao',
  cheer: 'ăn mừng: giấy màu bắn lên, sao vàng',
  win: 'thắng: hai đợt giấy màu, vàng xoáy, tia và vòng',
};

const BUILD = { cast, travel, impact, loop };

/**
 * The signature skills (premium): the ones to give a rare beast's ultimate, a boss, or a moment the game wants to
 * land. `vi` the name shown, `line` what it shows, `use` when to pick it, `targets` how many it reaches.
 */
export const SIGNATURE = {
  'kim.sig.chain': { vi: 'Lôi Xích', targets: 'nhiều (nhảy 3 mục tiêu)', line: 'sét gom ở người đánh rồi nhảy từ mục tiêu này sang mục tiêu khác, mỗi lần trúng chớp sáng, cháy sém và rung', use: 'chiêu cuối Linh Thú Kim hiếm; đánh cả nhóm địch đứng gần nhau' },
  'kim.sig.swords': { vi: 'Vạn Kiếm Quy Tông', targets: 'vùng', line: 'vòng vàng sáng dưới đất, 8 thanh kiếm từ trời cắm xuống quanh mục tiêu, thanh kiếm lớn rơi giữa làm nứt đất', use: 'chiêu cuối Linh Thú Kim huyền thoại, boss Kim; đòn kết liễu' },
  'moc.sig.vines': { vi: 'Trói Gai Leo', targets: 'nhiều (mỗi mục tiêu một bụi gai)', line: 'đất dưới mỗi mục tiêu sáng xanh, gai leo trồi lên khép lại trói, lá bay', use: 'chiêu khống chế của Linh Thú Mộc hiếm; trói cả nhóm' },
  'moc.sig.bloom': { vi: 'Hoa Nở Phấn Bay', targets: 'vùng', line: 'nụ hoa trồi lên, nở thành hoa lớn 2 lớp cánh rồi nổ tung phấn vàng và cánh hoa', use: 'chiêu cuối Linh Thú Mộc huyền thoại; hồi máu cả đội hoặc gây choáng vùng' },
  'thuy.sig.dragon': { vi: 'Thủy Long', targets: 'một', line: 'nước xoáy quanh người đánh, rồng nước uốn lượn lao tới rồi bùng thành cột nước, gợn nước 3 vòng', use: 'chiêu cuối Linh Thú Thủy huyền thoại, boss Thủy; đòn đơn mạnh nhất' },
  'thuy.sig.icecage': { vi: 'Băng Lao', targets: 'một', line: 'băng lan dưới chân, pha lê băng mọc lên khép thành lồng, giữ một nhịp rồi vỡ vụn', use: 'chiêu đóng băng của Linh Thú Thủy hiếm; khống chế một mục tiêu' },
  'hoa.sig.meteor': { vi: 'Thiên Hỏa Lưu Tinh', targets: 'vùng (4 điểm)', line: 'dấu đỏ hiện dưới đất, 4 thiên thạch khối kéo đuôi lửa lần lượt rơi, quả cuối to nhất rơi đúng mục tiêu', use: 'chiêu cuối Linh Thú Hỏa huyền thoại, boss Hỏa; dọn cả vùng' },
  'hoa.sig.phoenix': { vi: 'Phượng Hoàng Bổ Nhào', targets: 'một (nổ vùng nhỏ)', line: 'lửa xoáy lên người đánh, chim lửa sải cánh bổ nhào xuống mục tiêu, vòng lửa và lưỡi lửa bùng lên', use: 'chiêu cuối Linh Thú Hỏa hiếm; đòn kết liễu' },
  'tho.sig.spikes': { vi: 'Địa Thích', targets: 'hàng thẳng', line: 'dậm chân nứt đất, gai đá trồi lên thành hàng chạy tới mục tiêu, cụm gai lớn ở cuối', use: 'chiêu Linh Thú Thổ hiếm; đánh cả hàng địch' },
  'tho.sig.quake': { vi: 'Địa Chấn', targets: 'vùng', line: 'đá nhấc lên, bụi bị hút vào, rồi dậm mạnh: đất nứt, vòng cột đá bung ra, bụi cuộn', use: 'chiêu cuối Linh Thú Thổ huyền thoại, boss Thổ; choáng cả vùng' },
  'gio.sig.tornado': { vi: 'Cuồng Phong', targets: 'vùng', line: 'lốc xoáy lớn dần trên mục tiêu, hút lá và bụi vào rồi hất văng tất cả', use: 'chiêu cuối Linh Thú Gió huyền thoại; gom địch rồi hất văng' },
  'gio.sig.xslash': { vi: 'Phong Nhận Thập Tự', targets: 'một', line: 'gió gom ở người đánh, hai lưỡi gió hình trăng khuyết chém chéo thành chữ X qua mục tiêu, nổ gió', use: 'chiêu Linh Thú Gió hiếm; đòn đơn nhanh' },
};
export const VFX_SIGNATURES = Object.keys(SIGNATURE);

/** Every code name, in a fixed order: elements × phases × tiers, the signature skills, then the common set. */
export const VFX_NAMES = [
  ...VFX_ELEMENTS.flatMap(el => VFX_PHASES.flatMap(ph => VFX_TIERS.map(t => `${el}.${ph}.${t}`))),
  ...VFX_SIGNATURES,
  ...COMMON.map(c => `common.${c}`),
];

/** The parts of a code name, or null: { el, phase, tier }, { el, phase: 'sig', sig, premium } or { common }. Accepts the game's aliases (wind, metal…). */
export function parseVfx(name) {
  const p = String(name || '').split('.');
  if (p[0] === 'common') return COMMON.includes(p[1]) && p.length === 2 ? { common: p[1], name: `common.${p[1]}` } : null;
  const el = VFX_ELEMENTS.includes(p[0]) ? p[0] : ALIAS[p[0]];
  if (el && p[1] === 'sig' && p.length === 3 && SIGNATURE[`${el}.sig.${p[2]}`]) return { el, phase: 'sig', sig: p[2], tier: 3, premium: true, name: `${el}.sig.${p[2]}` };
  const tier = +p[2];
  if (!el || !VFX_PHASES.includes(p[1]) || !VFX_TIERS.includes(tier) || p.length !== 3) return null;
  return { el, phase: p[1], tier, name: `${el}.${p[1]}.${tier}` };
}

/** The signature entry of a name (premium), or null for the rest. */
export function vfxPremium(name) {
  const v = parseVfx(name);
  return v && v.premium ? { name: v.name, ...SIGNATURE[v.name] } : null;
}

/** The layers of a code name (a fresh list each call), or null for an unknown name. */
export function vfxLayers(name) {
  const v = parseVfx(name);
  if (!v) return null;
  if (v.premium) return SIGNATURE_BUILD[v.name](LOOK[v.el]);
  return v.common ? COMMON_LAYERS[v.common]() : BUILD[v.phase](v.el, v.tier);
}

/** One line on what a code name shows (the list, the lab). */
export function vfxDescribe(name) {
  const v = parseVfx(name);
  if (!v) return '';
  if (v.common) return COMMON_VI[v.common];
  if (v.premium) { const S = SIGNATURE[v.name]; return `Chiêu xịn, ${EL_VI[v.el]}: ${S.vi}. ${S.line[0].toUpperCase()}${S.line.slice(1)}.`; }
  return `${EL_VI[v.el]}, ${v.phase}, bậc ${v.tier} (${TIER_VI[v.tier - 1]}): ${PHASE_VI[v.phase][v.el]}`;
}

/** Seconds a travel takes over `dist` metres (the body's flight; the target's impact can be played then). */
export function travelSec(dist, tier = 2) {
  return Math.max(0.28, Math.min(0.85, (dist || 0) / (13 + 2 * tier)));
}

/** The targets a chain or a group skill reaches when the caller names fewer (the lab, the tests). */
export const SPARE_TARGETS = 3;

/** When a layer list ends (s), from t0, for a throw `fly` s long. */
function listEnd(list, t0, fly) {
  let end = t0;
  for (const l of list) end = Math.max(end, layerEnd(l, t0 + (l.t || 0), fly));
  return end;
}
function layerEnd(l, t, fly) {
  switch (l.k) {
    case 'emit': return listEnd(l.layers, t + l.sec, fly);
    case 'body': return t + fly * 1.1 + 0.03 * (l.n || 1);
    case 'trail': return t + fly + l.life;
    case 'splash': return t + 0.4;
    case 'stars': return t + l.sec;
    case 'film': return t + (l.hold || 0.8);
    case 'beat': return t + (l.stop || 0);
    case 'stakes': {
      const last = t + (l.stagger || 0) * ((l.n || 1) - 1);
      return Math.max(last + l.dur, l.land ? listEnd(l.land, last + (l.inT || 0) * l.dur, fly) : 0);
    }
    case 'chain': return Math.max(listEnd(l.hit, t + l.hop * (SPARE_TARGETS - 1), fly), t + l.hop * (SPARE_TARGETS - 1) + l.dur);
    case 'slash': return t + l.sweep + l.dur;
    case 'fly': {
      const tail = Math.max(0, ...l.pieces.map(p => p.lag || 0));
      return Math.max(t + l.time + tail, ...(l.trail || []).map(r => t + l.time + r.life));
    }
    case 'each': return listEnd(l.layers, t, fly);
    case 'spots': { let e = t; for (let i = 0; i < l.n; i++) e = Math.max(e, listEnd(l.layers(i, l.n), t, fly)); return e; }
    default: return t + (l.dur || 0) + (l.stagger || 0);
  }
}

/**
 * How long a code name runs (s) over a throw of `dist` m: the latest end of its layers (a film plays its own ≤ 1.5 s;
 * a travel's body takes travelSec).
 */
export function vfxSec(name, dist = 7) {
  const v = parseVfx(name), L = vfxLayers(name);
  if (!L) return 0;
  return listEnd(L, 0, travelSec(dist, v.tier || 2));
}

/** Count of pieces a code name asks for at high quality (the lab, the budget test). */
export function vfxPieces(name) {
  const L = vfxLayers(name);
  if (!L) return 0;
  const one = l => {
    switch (l.k) {
      case 'emit': return count(l.layers) * Math.floor(l.sec / l.every + 1);
      case 'ring': return 1;
      case 'stakes': return (l.n || 1) * (l.rows ? 2 : 1) * (1 + (l.land ? count(l.land) : 0));
      case 'chain': return SPARE_TARGETS * (l.segs * 2 + count(l.hit));
      case 'slash': return l.segs;
      case 'cracks': return l.n * l.segs;
      case 'beams': return l.n;
      case 'fly': return l.pieces.length + (l.trail || []).reduce((a, r) => a + r.n, 0);
      case 'each': return SPARE_TARGETS * count(l.layers);
      case 'spots': { let n = 0; for (let i = 0; i < l.n; i++) n += count(l.layers(i, l.n)); return n; }
      default: return l.n || 0;
    }
  };
  const count = list => list.reduce((a, l) => a + one(l), 0);
  return count(L);
}

/** The list as markdown rows: `| name | premium | description |` (VFX-NOP.md is written from it). */
export function vfxTable() {
  return ['| Tên mã | Chiêu xịn | Mô tả |', '|---|---|---|', ...VFX_NAMES.map(n => `| \`${n}\` | ${vfxPremium(n) ? 'xịn' : ''} | ${vfxDescribe(n)} |`)].join('\n');
}
