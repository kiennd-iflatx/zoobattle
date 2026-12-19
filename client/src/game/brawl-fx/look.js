/**
 * Every number of the brawl effects, in one place (the host may pass a partial `look` over these defaults).
 * Budgets by graphics level (low = a 2015 tablet): how many pieces of each kind exist at once. Pure data, no THREE.
 */
export const LOOK = {
  dust: { colors: [0xffffff, 0xfff3dc, 0xf2e4c8], puffs: 10, grow: 5, ring: 0.55, base: 0.42, puffColor: 0xeadfc8 },
  cloud: { maxMembers: 7, minR: 1, perMember: 0.22, maxR: 2.2, blowEvery: 0.28, limbLife: [0.3, 0.55], limbLen: [0.6, 1.0], hop: 4, hopOut: 3 },
  // a knock never carries a beast more than 4 m (flight + slide, the heaviest blow on the lightest beast: the weight ratio capped at
  // ratio[1], a fast fall, a short slide); a light one tumbles harder instead (spin) — test brawl-fx "no knock carries … beyond 4 m"
  hit: { flash: 0.11, flashK: 0.9, freeze: 0.05, freezeStrong: 0.08, ratio: [0.35, 1.5], tumbleUp: 1.0, spin: [18, 26], gravity: 32, drag: 10, shake: 0.25, shakeStomp: 0.4 },
  dizzy: { sec: 2.4, stars: 3, radius: 0.55, spin: 4, sway: 0.12 },
  word: { life: 0.75, rise: 0.9, colors: ['#ffd23f', '#ff7a3a', '#ffffff', '#7fe0ff', '#ff5a8a'], size: [2.6, 1.3] },
  spit: { sec: 0.45, arc: 1.2, size: 1 },
  star: 0xffe14a,
  // the sides of a fight (the host picks which pair): mine / the foe (my fight: leaf green vs roof red), a / b (a fight I only watch:
  // blue vs orange: never green or red, so a watcher never takes it for their own); the game's muted toon tones (C.LEAF, C.ROOF, water, sand)
  team: { mine: 0x5fa836, foe: 0xc8322f, a: 0x3f86c8, b: 0xe8863a, plus: 0xfff8e7 },
  // the foot ring of a side: thicker band (in = inner radius of 1), a dark-brown outline just outside (out wide), the fill lightened toward white;
  // my side's ring pulses slowly (pulseSec, between pulseLow and 1 of its brightness)
  ring: { in: 0.68, out: 0.13, outline: 0x3a281a, outlineOpacity: 0.9, lighten: 0.22, pulseSec: 1.2, pulseLow: 0.72 },
  // the new code-named effects (game/skill-fx/vfx-play.js) mixed with the older ones: `mix` = the share of strong blows / stomps that play
  // the new `<element>.impact.<tier>` (tier by the beast's rarity, `tierOf`; none: 1); `sigChance` = the chance a strong blow also plays one of
  // its element's 2 signature skills (any blow of a fight that is drawn, not only the last), at most one per fight each `sigEvery` s and
  // `sigMax` at once in the whole room; none at low quality. `sigSec` = how long one counts as on screen; `stompScale` sizes the stomp's burst.
  vfx: { mix: 0.5, tierOf: { rare: 1, epic: 2, legendary: 3 }, sigChance: 0.12, sigEvery: 5, sigMax: 2, sigSec: 1.5, stompScale: 1.6, extraFoes: 2, extraR: 3.4 },
  gravityAir: 24,
  // the fighters (./fighter.js): the battle demo's moves (battle-dev client/src/battle units.js / config.js TUNE)
  fight: {
    run: 5.5,               // m/s running in at a foe
    step: 2.4,              // m/s stepping round a foe, back to a spot
    turn: 12,               // how fast a heading turns (1/s)
    reach: 0.35,            // m between two bodies when a blow lands (+ both radii); a ranged one spits from rangedReach
    rangedReach: 4.2,
    backOff: 2.6,           // m/s backing off in a ram's / a charge's wind-up
    crash: 14,              // m/s at most when it crashes in
    chargeFrom: 2.2,        // m: a first clash from further than this is a running crash (charge)
    cd: [0.5, 1.0],         // s between a fighter's own blows (card cd × cdK, the battle's "thick and fast")
    cdK: 0.45,
    chainEvery: 0.08,       // the light bites of a chain follow this close; the chainN-th is the heavy one
    chainN: 3,
    orbit: 0.9,             // rad/s stepping round its foe while it waits for its next blow
    hopEvery: [0.9, 2.2],   // s between little hops in (a boxer's bounce)
    hop: 2.4,               // m/s up
    lockAfter: 2.4,         // s two trading blows face to face before they vanish into a dust cloud
    lockSec: [1.4, 2.4],    // s a pair's cloud lasts
    roam: 4.6,              // m from the fight's middle a fighter keeps within
    late: 1.4,              // s a scripted blow waits for its hitter to come in reach, then it lands from where it is
    stompR: 3.4,            // m a stomp reaches (every foe on the ground in it)
    heatHalf: 1.2,          // s the din's blow count halves
    cheerHop: [0.3, 0.6],   // s between a winner's hops
    elementColor: { kim: 0xf2d14a, moc: 0x6cc04a, thuy: 0x4fa9df, hoa: 0xf26b3a, tho: 0xc8913e },
  },
};

/** What each graphics level allows (the pieces of one kind for the whole scene, never per beast). */
export const BUDGET = {
  // spar: the fighters' own blows (× their rate); skill / tier: the element bursts of the big blows (the battle's LEVELS)
  low: { clouds: 1, puffs: 24, limbs: 8, stars: 8, words: 3, shots: 4, sparks: 0.4, wordChance: 0.4, spar: 0.6, skill: 0.5, tier: 1 },
  medium: { clouds: 2, puffs: 48, limbs: 16, stars: 16, words: 5, shots: 8, sparks: 0.7, wordChance: 0.6, spar: 0.85, skill: 0.8, tier: 2 },
  high: { clouds: 4, puffs: 90, limbs: 40, stars: 40, words: 8, shots: 16, sparks: 1, wordChance: 0.8, spar: 1, skill: 1, tier: 3 },
};

/** Defaults merged with a partial override, one level deep (never touches LOOK itself). */
export function mergeLook(over = {}) {
  const out = {};
  for (const k of Object.keys(LOOK)) {
    const d = LOOK[k], o = over[k];
    out[k] = o === undefined ? (d && typeof d === 'object' && !Array.isArray(d) ? { ...d } : d) : (d && typeof d === 'object' && !Array.isArray(d) ? { ...d, ...o } : o);
  }
  return out;
}

export function budgetFor(level) { return BUDGET[level] || BUDGET.medium; }
