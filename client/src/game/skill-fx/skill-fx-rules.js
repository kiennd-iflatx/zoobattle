/**
 * Skill effects, the pure half (no three.js, no DOM; unit tested in __tests__/skill-fx-rules.test.js).
 *
 * A skill's look is a recipe (the shape of what happens: a ball that flies, a strike from the sky, a ring…) drawn
 * in an element. The rule of use: what has a place and a shape in the world is real 3D toon pieces (skill-fx/world3d.js:
 * travelling bodies, bolts and strikes, cones, rings and fronts, ground patches, walls, orbits, the wave, the
 * tornado; PLAN names them in `w3d`); the pixelfx library (vendor/pixelfx, toon-block films played by
 * game/pixel-fx.js, upright sheets turned to the camera) only for impacts, sparks, poofs and statuses over a body
 * (`films`, and the element's hit: impactPlan). PLAN says which, where, which part of a film's clock, how big and
 * in which colours.
 *
 * Elements: kim (metal, lightning: gold), moc (wood), thuy (water, ice), hoa (fire), tho (earth), wind (neutral).
 */

export const ELEMENTS = ['kim', 'moc', 'thuy', 'hoa', 'tho', 'wind'];
export const RECIPES = ['projectile', 'strike', 'cone', 'ring', 'zone', 'orbit', 'dash', 'wall', 'snare', 'surf', 'flash', 'tornado', 'summon', 'slash'];

/** An element id as the game writes it (also gio / phong for wind); anything else is wind. */
export function elementOf(el) {
  if (ELEMENTS.includes(el)) return el;
  return 'wind';
}

/**
 * Colour ramps, dark to bright, that recolour a library effect into an element (the library resamples a ramp to
 * the length its effect wants). Fire and ice effects keep their own colours (null).
 */
export const RAMP = {
  kim:  ['#2a1a06', '#5a3a0c', '#8a5e12', '#c7950f', '#ffd23f', '#ffe98a', '#fff6cc', '#ffffff'],
  moc:  ['#0c1a10', '#173a1a', '#24582a', '#357a34', '#5fa836', '#86c84e', '#c6e87a', '#f4ffd0'],
  thuy: ['#151a3d', '#212f6b', '#2c58aa', '#3a8bd8', '#62c8f4', '#a6ecff', '#dcfbff', '#ffffff'],
  hoa:  ['#4a1712', '#8a1f17', '#c9281f', '#f2561d', '#ff8a2a', '#ffc23d', '#ffe26b', '#fff3a6'],
  tho:  ['#1e140c', '#3a2616', '#5e3e22', '#8c5a2e', '#b8834c', '#d9a85a', '#ffe0a8', '#fff4dc'],
  wind: ['#3a4252', '#566072', '#7a8496', '#a2acba', '#c8d0da', '#e2e8ee', '#f4f8fa', '#ffffff'],
  // daylight earth: the library's rock and dust ramps start near black (tuned for dark backgrounds), which reads as
  // dirty black blocks on the game's grass
  thoLight: ['#5e3e22', '#7a5230', '#966a3e', '#b0834e', '#c99c62', '#dfb77c', '#efd3a0', '#fbecd0'],
};

/** 3D colours of an element (world3d.js): main, dark, light, glow. */
export const TONE = {
  kim:  { main: 0xe2b23a, dark: 0x9a6a14, light: 0xfff0b0, glow: 0xffd23f },
  moc:  { main: 0x5fa836, dark: 0x3f7420, light: 0xc6e87a, glow: 0xa8e05a },
  thuy: { main: 0x6cc4ee, dark: 0x2f6f9f, light: 0xdcf6ff, glow: 0x9ee4ff },
  hoa:  { main: 0xf2561d, dark: 0xa83a22, light: 0xffd25a, glow: 0xffa02a },
  tho:  { main: 0xb8834c, dark: 0x6e4826, light: 0xe8c48c, glow: 0xffc070 },
  wind: { main: 0xdfe6ee, dark: 0x9aa6b4, light: 0xffffff, glow: 0xe8f0f8 },
};

/** Tier 1..3: size of everything and how many pieces. */
export function tierOf(tier) { return Math.max(1, Math.min(3, Math.round(+tier || 1))); }
export function tierScale(tier) { return [0.8, 1, 1.28][tierOf(tier) - 1]; }
export function tierCount(base, tier, quality = 'high', reduceMotion = false) {
  const share = reduceMotion ? 0.35 : quality === 'low' ? 0.5 : quality === 'medium' ? 0.75 : 1;
  return Math.max(1, Math.round(base * [0.65, 1, 1.45][tierOf(tier) - 1] * share));
}
/** 3D pieces every skill effect on screen may hold at once (skill-fx's share of the stage), by graphics level. */
export function skillBudget(quality = 'high') {
  return quality === 'low' ? 160 : quality === 'medium' ? 320 : 480;
}

/** One-shots last at most this long; lasting recipes (zone, orbit, snare, tornado, dash) run their `sec`. */
export const ONE_SHOT_SEC = 1.5;
export const LASTING = new Set(['zone', 'orbit', 'snare', 'tornado', 'dash', 'surf', 'wall']);
/** How long a lasting recipe runs when the caller gives no `sec`. */
export const DEFAULT_SEC = { zone: 1.5, orbit: 1.5, snare: 1.4, tornado: 1.5, dash: 0.6, surf: 1.1, wall: 2 };
/** Real seconds the effect runs: one-shots ≤ ONE_SHOT_SEC, lasting ones their sec (≤ 12 s, a status at most). */
export function recipeSec(recipe, sec) {
  if (LASTING.has(recipe)) return Math.max(0.2, Math.min(12, +sec || DEFAULT_SEC[recipe]));
  return ONE_SHOT_SEC;
}

/** A thrown thing's flight time: by distance, never a crawl nor a blink. */
export function flightSec(dist, speed = 16) {
  return Math.max(0.22, Math.min(0.85, (dist || 0) / speed));
}
/** Point along a throw at k (0..1), with an arc of `arc` metres at the middle. */
export function throwAt(from, to, k, arc = 0) {
  const u = Math.max(0, Math.min(1, k));
  return {
    x: from.x + (to.x - from.x) * u,
    y: from.y + (to.y - from.y) * u + arc * 4 * u * (1 - u),
    z: from.z + (to.z - from.z) * u,
  };
}

/** Spot i of n things orbiting (cx, cz) at radius r, turned by `spin` radians, bobbing a little. */
export function orbitSpot(i, n, r, spin, t = 0) {
  const a = spin + (i / Math.max(1, n)) * Math.PI * 2;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, a, bob: Math.sin(t * 3 + i * 1.7) * 0.12 };
}

/**
 * A screen direction for a world direction: (u right, v up) of the camera. right / up are the camera's unit
 * vectors {x, y, z}; a flat world direction going away from an ortho camera tilted down reads as "up".
 */
export function screenDir(dir, right, up) {
  const u = dir.x * right.x + (dir.y || 0) * right.y + dir.z * right.z;
  const v = dir.x * up.x + (dir.y || 0) * up.y + dir.z * up.z;
  const n = Math.hypot(u, v) || 1;
  return { u: u / n, v: v / n };
}

/* ── What plays: recipe × element ─────────────────────────────────────── */

/*
 * A plan: { films, w3d (3D parts), impact (the hit plays where a throw lands), hit (s: the hit plays at `to` then),
 * late (3D parts started at `hit`), pop (a summoned creature pops in) }.
 * A film layer: { id (library effect), at: 'from'|'to'|'front'|'move'|'follow'|'target', t (start, s), span ([t0, t1] of the
 * effect's clock), speed, scale (× tier), pal (recolour 'palette' with the element ramp; or { option: element }),
 * opts (more library options), aim (true: turned along the path on screen; 'flip': only mirrored, for effects
 * standing on the floor), hold (a loop: how long; 'sec' = the recipe's sec), y (metres up), rpx (the effect's
 * own radius in px: the film is scaled so it matches the skill's r) }.
 */
const IMPACT = {
  hoa:  [{ id: 'explosions/small-explosion', span: [0.15, 1.35], scale: 0.8 }],
  // the splash without its falling stone (a dark dot over the target) and no snowflake burst (an upright sheet leaned
  // back to the camera reads as a pale disc floating over the target): only water and ice read
  thuy: [{ id: 'water/splash', span: [0.12, 1.3], scale: 1.2, opts: { stone: false } }],
  kim:  [{ id: 'hit-spark', scale: 1.3, y: 0.7, pal: true }],
  moc:  [{ id: 'impacts/crit-hit', scale: 1.0, y: 0.6, pal: true }, { id: 'holy/feather-burst', span: [0, 1.3], scale: 0.9, pal: true }],
  tho:  [{ id: 'explosions/dirt-explosion', span: [0, 1.0], scale: 0.55, pal: { palette: 'thoLight' } }],
  wind: [{ id: 'spawn/poof', scale: 1.3 }],
};
const IMPACT_3D = { hoa: ['scorch'], thuy: ['splashRing'], kim: ['crack', 'sparkBurst'], moc: ['leafRing'], tho: ['crack', 'dustRing'], wind: ['dustRing'] };

const CAST = {
  hoa: 'fire/spirit-flame', thuy: 'arcane/spell-charge', kim: 'lightning/electrified', moc: 'holy/heal', tho: 'arcane/spell-charge', wind: 'arcane/spell-charge',
};

/**
 * Seconds from a strike's start to its hit (the element's film, its sound, its caller's blow): the moment the weapon's picture arrives.
 * bolt: the first, thickest flash is at 0 (world3d.js bolt). spikes: the main spike's rise (riseHold 0.16 of 1.2 s, world3d.js spike). vines: the first vine's rise (0.35 of the recipe's sec).
 */
export const HIT = { bolt: 0.02, spikes: 0.19, vines: 0.3 };

/** The sound an element's skill makes at a phase ('cast' | 'travel' | 'impact' | 'loop'): audio/sound.js has all 24. */
export const skillSound = (element, phase = 'impact') => `skill_${elementOf(element)}_${phase}`;

export const PLAN = {
  // a body flying along the throw (3D), the element's hit where it lands (library films: impactPlan)
  projectile: {
    hoa:  { films: [], w3d: ['fireBall'], impact: true },
    thuy: { films: [], w3d: ['iceLance'], impact: true },
    kim:  { films: [], w3d: ['bladeDisc'], impact: true },
    moc:  { films: [], w3d: ['seedPod', 'leafTrail'], impact: true },
    tho:  { films: [], w3d: ['rock'], impact: true },
    wind: { films: [], w3d: ['windBall'], impact: true },
  },
  // from the sky at `to` (3D), the hit when it lands (`hit`: seconds)
  strike: {
    kim:  { films: [], w3d: ['bolt', 'crack', 'scorch'], hit: HIT.bolt },
    hoa:  { films: [], w3d: ['meteor'], hit: 0.48, late: ['scorch'] },
    thuy: { films: [], w3d: ['icicle'], hit: 0.38, late: ['frost'] },
    tho:  { films: [], w3d: ['earthSpikes', 'crack', 'dustRing'], hit: HIT.spikes },
    moc:  { films: [], w3d: ['vines', 'leafRing'], hit: HIT.vines },
    wind: { films: [], w3d: ['downdraft'], hit: 0.3 },
  },
  cone: {
    hoa:  { films: [], w3d: ['coneFlames', 'scorchLine'] },
    thuy: { films: [], w3d: ['coneIce', 'frostLine'] },
    kim:  { films: [], w3d: ['coneBolt', 'crack'] },
    moc:  { films: [], w3d: ['coneLeaves', 'vineLine'] },
    tho:  { films: [], w3d: ['coneRocks', 'spikeLine'] },
    wind: { films: [], w3d: ['coneGust', 'dustLine'] },
  },
  ring: {
    hoa:  { films: [], w3d: ['ring', 'wavefront', 'scorch'] },
    thuy: { films: [], w3d: ['ring', 'wavefront', 'frost'] },
    kim:  { films: [], w3d: ['ring', 'wavefront', 'crack'] },
    tho:  { films: [], w3d: ['ring', 'wavefront', 'crack', 'spikeRing'] },
    moc:  { films: [], w3d: ['ring', 'wavefront', 'sproutRing'] },
    wind: { films: [], w3d: ['ring', 'wavefront', 'puffRing'] },
  },
  zone: {
    hoa:  { films: [], w3d: ['patch', 'flames'] },
    thuy: { films: [], w3d: ['patch', 'iceSpikes'] },
    kim:  { films: [], w3d: ['patch', 'sparkField', 'boltRain'] },
    moc:  { films: [], w3d: ['patch', 'vines', 'sproutRing'] },
    tho:  { films: [], w3d: ['patch', 'crack', 'rocksHop', 'spikeRing'] },
    wind: { films: [], w3d: ['patch', 'windSwirl'] },
  },
  orbit: {
    hoa: { films: [], w3d: ['orbitFlames'] }, thuy: { films: [], w3d: ['orbitIce'] }, kim: { films: [], w3d: ['orbitSwords'] },
    moc: { films: [], w3d: ['orbitLeaves'] }, tho: { films: [], w3d: ['orbitRocks'] }, wind: { films: [], w3d: ['orbitPuffs'] },
  },
  // a status over the dashing body (library) and a wake on the ground (3D)
  dash: {
    hoa:  { films: [{ id: 'burning', at: 'follow', hold: 'sec', scale: 1.2 }], w3d: ['wakeFire'] },
    thuy: { films: [{ id: 'water/drip', at: 'follow', hold: 'sec', scale: 1.2 }], w3d: ['wakeWater'] },
    kim:  { films: [{ id: 'electrified', at: 'follow', hold: 'sec', scale: 1.2, pal: true }], w3d: ['wakeSpark'] },
    moc:  { films: [], w3d: ['wakeLeaf'] },
    tho:  { films: [], w3d: ['wakeDust'] },
    wind: { films: [{ id: 'haste', at: 'follow', hold: 'sec', scale: 1.4, pal: true }], w3d: ['wakeDust'] },
  },
  wall: {
    hoa:  { films: [], w3d: ['wallFire'] },
    thuy: { films: [], w3d: ['wallIce'] },
    kim:  { films: [], w3d: ['wallSwords'] },
    moc:  { films: [], w3d: ['wallVines'] },
    tho:  { films: [], w3d: ['wallRock'] },
    wind: { films: [], w3d: ['wallPuffs'] },
  },
  // a status over the caught body (library) and what holds it (3D)
  snare: {
    moc:  { films: [{ id: 'status/poisoned', at: 'target', hold: 'sec', scale: 1.1, y: 0.4 }], w3d: ['vineWrap'] },
    thuy: { films: [{ id: 'freeze', at: 'target', hold: 'sec', scale: 1.0 }], w3d: ['iceBlock'] },
    kim:  { films: [{ id: 'electrified', at: 'target', hold: 'sec', scale: 1.2, pal: true }], w3d: ['cage'] },
    tho:  { films: [{ id: 'stunned', at: 'target', hold: 'sec', scale: 1.0, y: 0.5 }], w3d: ['jaws'] },
    hoa:  { films: [{ id: 'burning', at: 'target', hold: 'sec', scale: 1.2 }], w3d: ['flameRing'] },
    wind: { films: [{ id: 'status/confused', at: 'target', hold: 'sec', scale: 1.0, y: 0.6 }], w3d: ['puffSwirl'] },
  },
  surf: {
    thuy: { films: [], w3d: ['wave'] },
    hoa:  { films: [{ id: 'burning', at: 'follow', hold: 'sec', scale: 1.2 }], w3d: ['wave'] },
    tho:  { films: [], w3d: ['wave', 'rocksHop'] },
    moc:  { films: [], w3d: ['wave', 'leafTrail'] },
    kim:  { films: [], w3d: ['wave'] },
    wind: { films: [], w3d: ['wave'] },
  },
  // a burst of light round the caster (library sparks) and a ground ring
  flash: {
    hoa:  { films: [{ id: 'crit-hit', at: 'from', scale: 1.15, y: 0.4 }, { id: 'explosions/small-explosion', at: 'from', span: [0.15, 1.35], scale: 0.9, y: 0.3 }], w3d: ['ring'] },
    thuy: { films: [{ id: 'crit-hit', at: 'from', scale: 1.15, y: 0.4, pal: true }, { id: 'ice/snowflake-burst', at: 'from', scale: 0.8, y: 0.4 }], w3d: ['ring', 'frost'] },
    kim:  { films: [{ id: 'crit-hit', at: 'from', scale: 1.2, y: 0.4, pal: true }, { id: 'hit-spark', at: 'from', scale: 1.3, y: 0.7, pal: true }], w3d: ['ring'] },
    moc:  { films: [{ id: 'crit-hit', at: 'from', scale: 1.15, y: 0.4, pal: true }, { id: 'holy/feather-burst', at: 'from', span: [0, 1.3], scale: 0.9, y: 0.6, pal: true }], w3d: ['ring'] },
    tho:  { films: [{ id: 'crit-hit', at: 'from', scale: 1.15, y: 0.4, pal: true }, { id: 'explosions/dirt-explosion', at: 'from', span: [0, 1.0], scale: 0.7, y: 0.2, pal: { palette: 'thoLight' } }], w3d: ['ring'] },
    wind: { films: [{ id: 'crit-hit', at: 'from', scale: 1.15, y: 0.4, pal: true }, { id: 'spawn/poof', at: 'from', scale: 1.3, y: 0.4 }], w3d: ['ring'] },
  },
  tornado: {
    wind: { films: [], w3d: ['funnel', 'swirl'] },
    hoa:  { films: [], w3d: ['funnel', 'swirl', 'scorchLine'] },
    thuy: { films: [], w3d: ['funnel', 'swirl', 'frostLine'] },
    tho:  { films: [], w3d: ['funnel', 'swirl', 'dustLine'] },
    moc:  { films: [], w3d: ['funnel', 'swirl'] },
    kim:  { films: [], w3d: ['funnel', 'swirl'] },
  },
  // the creature pops in out of a library poof, a ground ring
  summon: {
    hoa: { films: [{ id: 'poof', at: 'to', scale: 1.1 }], w3d: ['ring'], pop: true },
    thuy: { films: [{ id: 'poof', at: 'to', scale: 1.1 }], w3d: ['ring'], pop: true },
    kim: { films: [{ id: 'poof', at: 'to', scale: 1.1 }], w3d: ['ring'], pop: true },
    moc: { films: [{ id: 'poof', at: 'to', scale: 1.1 }], w3d: ['ring'], pop: true },
    tho: { films: [{ id: 'poof', at: 'to', scale: 1.1 }], w3d: ['ring'], pop: true },
    wind: { films: [{ id: 'poof', at: 'to', scale: 1.1 }], w3d: ['ring'], pop: true },
  },
  // an arc of pieces swept in front of the caster (3D), a spark where it ends (library)
  slash: {
    kim:  { films: [{ id: 'hit-spark', at: 'front', t: 0.18, scale: 0.9, y: 0.6, pal: true }], w3d: ['arc'] },
    hoa:  { films: [{ id: 'hit-spark', at: 'front', t: 0.18, scale: 0.9, y: 0.6, pal: true }], w3d: ['arc', 'scorch'] },
    thuy: { films: [{ id: 'hit-spark', at: 'front', t: 0.18, scale: 0.9, y: 0.6, pal: true }], w3d: ['arc', 'frost'] },
    moc:  { films: [{ id: 'hit-spark', at: 'front', t: 0.18, scale: 0.9, y: 0.6, pal: true }], w3d: ['arc'] },
    tho:  { films: [{ id: 'hit-spark', at: 'front', t: 0.18, scale: 0.9, y: 0.6, pal: true }], w3d: ['arc', 'crack'] },
    wind: { films: [{ id: 'hit-spark', at: 'front', t: 0.18, scale: 0.9, y: 0.6, pal: true }], w3d: ['arc'] },
  },
};

/** The impact of an element: library films and 3D marks. */
export function impactPlan(element) {
  const el = elementOf(element);
  return { films: IMPACT[el], w3d: IMPACT_3D[el] };
}
/** The cast (a charge at the caster): one library loop recoloured, plus a ground ring. */
export function castPlan(element) {
  const el = elementOf(element);
  return { films: [{ id: CAST[el], hold: 0.42, scale: el === 'hoa' ? 0.9 : 1.1, y: el === 'hoa' ? 0.3 : 0.9, pal: el !== 'hoa' }], w3d: ['ring'] };
}

/** The plan of a recipe in an element (wind when the element is unknown). Throws on an unknown recipe. */
export function planOf(recipe, element) {
  const r = PLAN[recipe];
  if (!r) throw new Error(`skill fx recipe ${recipe}`);
  return r[elementOf(element)] || r.wind;
}

/** Library options of a film layer in an element: its palette(s) recoloured, its own options on top. */
export function filmOptions(layer, element) {
  const el = elementOf(element);
  const o = {};
  if (layer.pal === true) o.palette = RAMP[el];
  else if (layer.pal && typeof layer.pal === 'object') for (const k of Object.keys(layer.pal)) o[k] = RAMP[layer.pal[k]] || RAMP[el];
  if (layer.opts) Object.assign(o, layer.opts);
  return Object.keys(o).length ? o : null;
}

/** Every library effect the recipes play (to preload them when a mode with skills starts). */
export function allFilmIds() {
  const ids = new Set(['poof', 'haste']);
  for (const r of Object.values(PLAN)) for (const p of Object.values(r)) for (const f of p.films) ids.add(f.id);
  for (const list of Object.values(IMPACT)) for (const f of list) ids.add(f.id);
  for (const id of Object.values(CAST)) ids.add(id);
  for (const id of Object.values(STATUS)) ids.add(id);
  return [...ids];
}

/** Library loops for a status shown over a model (statusFx). */
export const STATUS = {
  burn: 'status/burning', singe: 'status/burning', freeze: 'status/frozen', shock: 'lightning/electrified', stun: 'stunned',
  slow: 'status/slowed', blind: 'status/confused', poison: 'status/poisoned', haste: 'haste', shield: 'holy/divine-shield',
  heal: 'holy/heal', sleep: 'status/sleep', rage: 'status/rage', charm: 'charmed',
};

/** Seconds into a layer's own clock at real time t, or null before it starts. */
export function layerClock(layer, t) {
  const t0 = layer.t || 0;
  return t < t0 ? null : t - t0;
}
