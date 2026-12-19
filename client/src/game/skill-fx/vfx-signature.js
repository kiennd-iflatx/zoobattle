/**
 * The signature skills (premium): whole skills with an anticipation, a main beat and an aftermath, layered (core,
 * secondary particles, ground decal, debris, light accents), each ≤ 1.5 s. Pure: layer lists only, drawn by
 * skill-fx/vfx-play.js; their names, tags and lines are in skill-fx/vfx-names.js (the one list). `L` is the element's
 * LOOK (vfx-names.js).
 *
 * Layers used here besides vfx-names.js's: stakes (standing shapes: blade, spike, crystal, pillar, petal),
 * bolt (a zigzag stroke between two points), chain (bolts hopping over the targets), slash (an arc on the screen
 * plane), cracks (dark lines on the ground), fly (a formation of pieces flying a path, with its trail), each (layers
 * played at every target / spot), beat (the moment the game shakes the camera, stops the frame or deals the hit:
 * playVfx's onShake / onHitStop / onHit).
 * Timings follow the usual VFX beats: a readable wind-up (0.25–0.45 s), a hard, short main hit (a hit-stop of
 * 50–100 ms, a shake), then a softer tail that clears the screen before 1.5 s.
 */

const TAU = Math.PI * 2;
const DARK = 0x3a2a24;

/* ── Kim ──────────────────────────────────────────────────────── */

/** Lôi Xích: lightning gathers, then jumps target to target, each hit a crackle, a scorch and a beat. */
function kimChain(L) {
  const hit = [
    { k: 'sparks', t: 0, dur: 0.5, n: 10, colors: [L.light, L.main], speed: 2.6, up: 2.4, size: 0.8, glow: 0.6, y: 0.9 },
    { k: 'streaks', t: 0, dur: 0.24, n: 7, colors: [L.light, L.main], mode: 'out', width: 0.06, len: 0.8, reach: 1.8, y: 0.9 },
    { k: 'ring', t: 0, dur: 0.45, from: 0.3, to: 1.5, width: 0.16, color: L.main },
    { k: 'ring', t: 0, dur: 0.85, from: 0.75, to: 0.85, width: 1, color: L.dark },
    { k: 'splash', t: 0, size: 0.6, y: 0.9, lite: true },
    { k: 'streaks', t: 0.18, dur: 0.16, n: 4, colors: [L.light], mode: 'out', width: 0.04, len: 0.45, reach: 0.9, y: 1.0 },
    { k: 'streaks', t: 0.36, dur: 0.16, n: 3, colors: [L.light], mode: 'out', width: 0.04, len: 0.4, reach: 0.8, y: 0.8 },
  ];
  return [
    { k: 'swirl', at: 'caster', t: 0, dur: 0.4, n: 14, colors: [L.light, L.main, L.dark], r0: 1.5, r1: 0.3, turn: 9, rise: 1.2, size: 0.14, y: 0.2, stagger: 0.1 },
    { k: 'streaks', at: 'caster', t: 0, dur: 0.3, n: 12, colors: [L.light, L.main], mode: 'in', width: 0.05, len: 0.7, reach: 2.2, y: 1.0, stagger: 0.12 },
    { k: 'ring', at: 'caster', t: 0, dur: 0.42, from: 1.8, to: 0.4, width: 0.18, color: L.main },
    { k: 'sparks', at: 'caster', t: 0.12, dur: 0.3, n: 6, colors: [L.light], speed: 1.4, up: 1.2, size: 0.6, glow: 0.6, y: 1.1 },
    { k: 'chain', t: 0.36, hop: 0.1, dur: 0.34, segs: 7, jitter: 0.45, width: 0.17, colors: [L.light, L.main], flick: 16, hit, shake: 0.28, stop: 0.06 },
  ];
}

/** Vạn Kiếm: a gold circle flares on the ground, swords rain down into it, the great sword lands in the middle. */
function kimSwords(L) {
  const blades = [0xe2b23a, 0xc7950f, 0xf2d16b];
  return [
    { k: 'ring', at: 'target', t: 0, dur: 0.5, from: 3.4, to: 2.4, width: 0.12, color: L.main },
    { k: 'ring', at: 'target', t: 0.08, dur: 0.6, from: 2.1, to: 2.2, width: 0.06, color: L.light },
    { k: 'streaks', at: 'target', t: 0, dur: 0.45, n: 14, colors: [L.light, L.main], mode: 'up', width: 0.06, len: 0.9, reach: 2.2, y: 0, stagger: 0.25 },
    { k: 'swirl', at: 'target', t: 0, dur: 0.6, n: 12, colors: [L.light, L.main], r0: 2.4, r1: 2.0, turn: 3, rise: 1.8, size: 0.1, y: 0.1, stagger: 0.2 },
    { k: 'stakes', shape: 'blade', at: 'target', place: 'ring', t: 0.3, n: 8, radius: 2.0, size: 1.25, stretch: 1, from: 7, inT: 0.2, outT: 0.8, dur: 0.9, tilt0: 0.28, tilt1: 0.28, face: 'in', stagger: 0.035, colors: blades,
      land: [
        { k: 'sparks', t: 0, dur: 0.4, n: 5, colors: [L.light, L.main], speed: 1.8, up: 2.2, size: 0.6, glow: 0.4, y: 0.1 },
        { k: 'puffs', t: 0, dur: 0.5, n: 3, colors: [0xd9c3a0], spread: 0.5, rise: 0.3, size: 0.3, mode: 'out', y: 0 },
      ] },
    { k: 'stakes', shape: 'blade', at: 'target', place: 'center', t: 0.62, n: 1, size: 2.3, stretch: 1, from: 10, inT: 0.2, outT: 0.8, dur: 0.85, tilt0: 0, tilt1: 0, colors: [0xf2d16b],
      land: [
        { k: 'beat', t: 0, shake: 0.7, stop: 0.09, hit: 0 },
        { k: 'splash', t: 0, size: 1.0, big: true, y: 0.6 },
        { k: 'ring', t: 0, dur: 0.55, from: 0.4, to: 3.6, width: 0.16, color: L.light },
        { k: 'ring', t: 0.06, dur: 0.5, from: 0.3, to: 2.6, width: 0.1, color: L.main },
        { k: 'cracks', t: 0, dur: 0.65, n: 8, len: 2.2, segs: 4, width: 0.09, color: L.dark },
        { k: 'streaks', t: 0, dur: 0.3, n: 14, colors: [L.light, L.main], mode: 'out', width: 0.07, len: 1.0, reach: 3, y: 0.5 },
        { k: 'sparks', t: 0, dur: 0.6, n: 14, colors: [L.light, L.main], speed: 3, up: 3.4, size: 0.8, glow: 0.5, y: 0.4 },
        { k: 'chips', t: 0, dur: 0.6, n: 8, colors: [0x8c5a2e, 0xb8834c], speed: 2.4, up: 3.6, size: 0.14, grav: 14, sway: 0, y: 0.1 },
      ] },
    { k: 'swirl', at: 'target', t: 0.85, dur: 0.5, n: 10, colors: [L.light, L.main], r0: 1.2, r1: 1.6, turn: 2, rise: 2.2, size: 0.09, y: 0.2, stagger: 0.1 },
  ];
}

/* ── Mộc ──────────────────────────────────────────────────────── */

/** Trói Gai Leo: green glows under every target, thorned vines burst up and close over them. */
function mocVines(L) {
  const thorns = [0x3f7420, 0x5fa836, 0x357a34];
  return [
    { k: 'each', t: 0, layers: [
      { k: 'ring', t: 0, dur: 0.4, from: 1.5, to: 0.8, width: 0.22, color: L.main },
      { k: 'ring', t: 0.25, dur: 1.0, from: 1.05, to: 1.15, width: 1, color: 0x2c4a1c },
      { k: 'chips', t: 0, dur: 0.4, n: 4, colors: [L.light], speed: 0.6, up: 1.4, size: 0.1, grav: 6, sway: 1, y: 0.1 },
      { k: 'stakes', shape: 'spike', place: 'ring', t: 0.22, n: 7, radius: 0.95, size: 0.3, stretch: 4.2, from: -1.6, inT: 0.2, outT: 0.78, dur: 1.1, tilt0: -0.25, tilt1: 0.62, face: 'in', stagger: 0.025, colors: thorns },
      { k: 'stakes', shape: 'spike', place: 'ring', t: 0.3, n: 5, radius: 0.55, size: 0.2, stretch: 3, from: -1, inT: 0.2, outT: 0.75, dur: 1.0, tilt0: 0, tilt1: 0.4, face: 'in', stagger: 0.03, colors: [L.main, L.light] },
      { k: 'chips', t: 0.3, dur: 1.0, n: 10, colors: [L.main, L.light, L.dark], speed: 2, up: 3, size: 0.16, grav: 3, sway: 2.4, y: 0.4 },
      { k: 'sparks', t: 0.35, dur: 0.6, n: 6, colors: [L.extra], speed: 1.2, up: 2.4, size: 0.5, glow: 0, y: 0.8 },
      { k: 'puffs', t: 0.22, dur: 0.6, n: 4, colors: [0x8c5a2e, 0xb8834c], spread: 0.8, rise: 0.4, size: 0.35, mode: 'out', y: 0 },
    ] },
    { k: 'beat', t: 0.42, shake: 0.35, stop: 0.05, hit: 0 },
    { k: 'swirl', at: 'caster', t: 0, dur: 0.4, n: 8, colors: [L.main, L.light], r0: 0.9, r1: 0.4, turn: 6, rise: 1, size: 0.12, y: 0.1 },
  ];
}

/** Hoa Nở Phấn Bay: a bud rises and opens into a great flower, then bursts in a cloud of pollen. */
function mocBloom(L) {
  const pink = [0xf2a8c6, 0xe86e8f, 0xf7c6d8], cream = [0xf7e3c0, 0xf2c6d8];
  return [
    { k: 'swirl', at: 'target', t: 0, dur: 0.55, n: 12, colors: [L.main, L.light], r0: 1.3, r1: 0.5, turn: 6, rise: 1.4, size: 0.13, y: 0.1, stagger: 0.15 },
    { k: 'ring', at: 'target', t: 0, dur: 0.5, from: 1.6, to: 0.6, width: 0.2, color: L.main },
    { k: 'stakes', shape: 'crystal', at: 'target', place: 'center', t: 0, n: 1, size: 0.55, stretch: 1, from: -1.4, inT: 0.3, outT: 0.6, dur: 0.75, tilt0: 0, tilt1: 0, colors: [0xe86e8f] },
    { k: 'stakes', shape: 'petal', at: 'target', place: 'ring', t: 0.28, n: 8, radius: 0.2, size: 1.55, stretch: 1.25, from: 0, inT: 0.32, outT: 0.72, dur: 1.05, tilt0: 0.15, tilt1: 1.1, face: 'out', stagger: 0.012, colors: pink },
    { k: 'stakes', shape: 'petal', at: 'target', place: 'ring', t: 0.34, n: 8, radius: 0.12, size: 1.05, stretch: 1.2, from: 0, inT: 0.32, outT: 0.7, dur: 0.95, tilt0: 0.1, tilt1: 0.75, face: 'out', spinOff: 0.39, stagger: 0.012, colors: cream },
    { k: 'sparks', at: 'target', t: 0.45, dur: 0.4, n: 6, colors: [L.extra, 0xffc23d], speed: 0.6, up: 2.2, size: 0.55, glow: 0.4, y: 0.6 },
    { k: 'beat', t: 0.76, shake: 0.45, stop: 0.06, hit: 0 },
    { k: 'puffs', at: 'target', t: 0.76, dur: 0.7, n: 14, colors: [0xf2d16b, 0xf7e3a0, 0xe8c45a], spread: 1.9, rise: 0.8, size: 0.5, mode: 'out', y: 0.7 },
    { k: 'sparks', at: 'target', t: 0.76, dur: 0.6, n: 14, colors: [0xf2d16b, L.light], speed: 3, up: 3, size: 0.7, glow: 0.3, y: 0.8 },
    { k: 'ring', at: 'target', t: 0.76, dur: 0.55, from: 0.4, to: 3.0, width: 0.14, color: 0xf2d16b },
    { k: 'streaks', at: 'target', t: 0.76, dur: 0.3, n: 10, colors: [L.light, 0xf7e3a0], mode: 'out', width: 0.06, len: 0.7, reach: 2.4, y: 0.8 },
    { k: 'chips', at: 'target', t: 0.78, dur: 0.7, n: 12, colors: pink, speed: 2.2, up: 3.2, size: 0.15, grav: 2.5, sway: 2.6, y: 0.9 },
  ];
}

/* ── Thủy ─────────────────────────────────────────────────────── */

/** Thủy Long: water spirals up round the caster, a dragon of water weaves to the target and bursts into a geyser. */
function thuyDragon(L) {
  const fly = 0.55, at = 0.28 + fly;
  return [
    { k: 'swirl', at: 'caster', t: 0, dur: 0.45, n: 16, colors: [L.light, L.main, L.dark], r0: 1.1, r1: 0.6, turn: 8, rise: 2.2, size: 0.14, y: 0.1, stagger: 0.12 },
    { k: 'ring', at: 'caster', t: 0, dur: 0.45, from: 0.4, to: 1.5, width: 0.12, color: L.light },
    { k: 'ring', at: 'caster', t: 0.15, dur: 0.45, from: 0.3, to: 1.2, width: 0.1, color: L.main },
    { k: 'fly', t: 0.28, time: fly, wave: { amp: 0.7, freq: 9 }, y: 1.0, pieces: dragonBody(L),
      trail: [{ piece: 'puff', n: 10, colors: [L.smoke, L.light], size: 0.3, life: 0.45 }, { piece: 'spark', n: 10, colors: [L.light, L.main], size: 0.6, life: 0.4 }] },
    { k: 'beat', t: at, shake: 0.6, stop: 0.08, hit: 0 },
    { k: 'splash', at: 'target', t: at, size: 1.0, big: true, y: 0.7 },
    { k: 'stakes', shape: 'pillar', at: 'target', place: 'center', t: at, n: 1, size: 0.85, stretch: 3, from: -3, inT: 0.22, outT: 0.5, dur: 0.6, tilt0: 0, tilt1: 0, colors: [0x6cc4ee] },
    { k: 'stakes', shape: 'pillar', at: 'target', place: 'ring', t: at + 0.04, n: 6, radius: 0.85, size: 0.4, stretch: 3.2, from: -1.8, inT: 0.22, outT: 0.5, dur: 0.55, tilt0: 0.2, tilt1: 0.35, face: 'out', stagger: 0.012, colors: [L.light, L.main] },
    { k: 'sparks', at: 'target', t: at, dur: 0.62, n: 18, colors: [L.light, L.main], speed: 2.2, up: 6, size: 0.8, glow: 0, y: 0.6 },
    { k: 'ring', at: 'target', t: at, dur: 0.5, from: 0.5, to: 2.8, width: 0.12, color: L.light },
    { k: 'ring', at: 'target', t: at + 0.12, dur: 0.5, from: 0.5, to: 2.2, width: 0.1, color: L.main },
    { k: 'ring', at: 'target', t: at + 0.24, dur: 0.4, from: 0.5, to: 1.6, width: 0.08, color: L.light },
    { k: 'puffs', at: 'target', t: at + 0.05, dur: 0.6, n: 10, colors: [L.smoke, L.light], spread: 1.6, rise: 0.6, size: 0.45, mode: 'out', y: 0.3 },
  ];
}
/** The dragon: a big head, a body tapering to the tail, each part a time behind the head on the same weaving path. */
function dragonBody(L) {
  const out = [];
  for (let i = 0; i < 16; i++) {
    const k = i / 15, head = i < 3;
    out.push({ lag: i * 0.022, width: head ? 0.44 : 0.38 - 0.26 * k, len: head ? 0.7 : 0.55, color: head ? (i === 1 ? L.light : L.main) : i % 3 === 0 ? L.light : i % 3 === 1 ? L.main : L.dark });
  }
  return out;
}

/** Băng Lao: frost spreads, ice crystals spring up round the target into a cage, hold, then shatter. */
function thuyCage(L) {
  const ice = [0x9ee4ff, 0xbfeaff, 0x6cc4ee];
  return [
    { k: 'ring', at: 'target', t: 0, dur: 1.4, from: 0.4, to: 1.9, width: 1, color: 0xcfeefa },
    { k: 'swirl', at: 'target', t: 0, dur: 0.45, n: 12, colors: ice, r0: 1.8, r1: 0.5, turn: 5, rise: 0.8, size: 0.11, y: 0.2, stagger: 0.1 },
    { k: 'stakes', shape: 'crystal', at: 'target', place: 'ring', t: 0.14, n: 7, radius: 1.1, size: 0.85, stretch: 1, from: -1.6, inT: 0.17, outT: 0.66, dur: 1.15, tilt0: -0.1, tilt1: 0.4, face: 'in', stagger: 0.02, colors: ice },
    { k: 'stakes', shape: 'crystal', at: 'target', place: 'ring', t: 0.2, n: 5, radius: 0.6, size: 0.55, stretch: 0.8, from: -1, inT: 0.17, outT: 0.66, dur: 1.05, tilt0: 0, tilt1: 0.25, face: 'out', stagger: 0.02, colors: [0xbfeaff, 0xdcf6ff] },
    { k: 'chips', at: 'target', t: 0.2, dur: 0.5, n: 8, colors: ice, speed: 1.4, up: 2.2, size: 0.1, grav: 12, sway: 0, y: 0.1 },
    { k: 'beat', t: 0.33, shake: 0.25, stop: 0.05, hit: 0 },
    { k: 'swirl', at: 'target', t: 0.4, dur: 0.6, n: 6, colors: [0xdcf6ff], r0: 0.8, r1: 0.9, turn: 2, rise: 0.5, size: 0.08, y: 0.4 },
    { k: 'beat', t: 0.93, shake: 0.5, stop: 0.07, hit: 1 },
    { k: 'chips', at: 'target', t: 0.93, dur: 0.55, n: 20, colors: ice, speed: 3, up: 3.6, size: 0.15, grav: 13, sway: 0, y: 0.8 },
    { k: 'streaks', at: 'target', t: 0.93, dur: 0.3, n: 12, colors: ice, mode: 'out', width: 0.07, len: 0.8, reach: 2.6, y: 0.8 },
    { k: 'ring', at: 'target', t: 0.93, dur: 0.5, from: 0.5, to: 2.6, width: 0.14, color: 0x9ee4ff },
    { k: 'splash', at: 'target', t: 0.93, size: 0.8, y: 0.8, lite: true },
    { k: 'sparks', at: 'target', t: 0.93, dur: 0.5, n: 10, colors: [0xdcf6ff, 0x9ee4ff], speed: 2.4, up: 3, size: 0.6, glow: 0, y: 0.8 },
  ];
}

/* ── Hỏa ──────────────────────────────────────────────────────── */

/** Thiên Hỏa: marks glow on the ground, block meteors with fire tails slam in one after another, the last on the target. */
function hoaMeteor(L) {
  const lands = [0.42, 0.54, 0.66, 0.8];
  const meteor = [
    { lag: 0, width: 0.6, len: 0.65, color: 0x8a3a22 },
    { lag: 0.004, width: 0.42, len: 1.2, color: L.main },
    { lag: 0.008, width: 0.26, len: 2.0, color: L.light },
    { lag: 0.014, width: 0.34, len: 1.3, color: L.extra },
  ];
  const land = big => [
    { k: 'beat', t: 0, shake: big ? 0.7 : 0.3, stop: big ? 0.08 : 0, hit: big ? 0 : -1 },
    { k: 'splash', t: 0, size: big ? 1.05 : 0.65, big, y: 0.5, lite: !big },
    { k: 'ring', t: 0, dur: 0.6, from: big ? 1.0 : 0.6, to: big ? 1.1 : 0.7, width: 1, color: DARK },
    { k: 'ring', t: 0, dur: 0.5, from: 0.3, to: big ? 2.8 : 1.6, width: 0.16, color: L.main },
    { k: 'sparks', t: 0, dur: 0.6, n: big ? 14 : 7, colors: [L.light, L.extra], speed: 2.6, up: 3.4, size: 0.8, glow: 0.6, y: 0.3 },
    { k: 'chips', t: 0, dur: 0.6, n: big ? 8 : 4, colors: [0x6a5a52, 0x8a3a22], speed: 2.2, up: 3.4, size: 0.14, grav: 14, sway: 0, y: 0.1 },
    { k: 'puffs', t: 0.05, dur: 0.6, n: big ? 6 : 3, colors: [0x6a5a52, 0x8a7a70], spread: 0.9, rise: 1.2, size: 0.4, mode: 'up', y: 0.3 },
  ];
  return [
    { k: 'spots', n: 4, radius: 1.9, t: 0, layers: (i, n) => {
      const big = i === n - 1, T = lands[i] - 0.38;
      return [
        { k: 'ring', t: 0.02 * i, dur: lands[i] - 0.02 * i, from: big ? 1.5 : 1.0, to: 0.3, width: 0.14, color: L.main },
        { k: 'fly', t: T, time: 0.38, sky: { x: -3.5, y: 9, z: -3 }, pieces: meteor, scale: big ? 1.3 : 1,
          trail: [{ piece: 'puff', n: 7, colors: [0x6a5a52, L.main], size: 0.4, life: 0.45 }, { piece: 'sparkGlow', n: 6, colors: [L.light, L.extra], size: 0.7, life: 0.35 }] },
        ...land(big).map(l => ({ ...l, t: lands[i] + l.t })),
      ];
    } },
  ];
}

/** Phượng Hoàng: flames spiral up the caster, a fire bird dives from above onto the target, a ring of fire erupts. */
function hoaPhoenix(L) {
  const fly = 0.5, at = 0.25 + fly;
  const bird = [
    { lag: 0, width: 0.3, len: 0.45, color: L.light },
    { lag: 0.012, width: 0.34, len: 1.0, color: 0xffd25a },
    ...[1, 2, 3].flatMap(k => [-1, 1].map(s => ({ lag: 0.018 * k, side: s * 0.42 * k, up: 0.08 * k, width: 0.2 - 0.03 * k, len: 0.9, color: k === 1 ? L.extra : k === 2 ? L.main : L.dark }))),
    { lag: 0.07, width: 0.14, len: 1.5, color: L.main },
    { lag: 0.1, width: 0.1, len: 1.3, color: L.dark },
  ];
  return [
    { k: 'swirl', at: 'caster', t: 0, dur: 0.45, n: 18, colors: [L.light, L.extra, L.main], r0: 1.0, r1: 0.45, turn: 8, rise: 3.2, size: 0.14, y: 0.1, stagger: 0.12 },
    { k: 'sparks', at: 'caster', t: 0, dur: 0.5, n: 8, colors: [L.light, L.extra], speed: 0.6, up: 4, size: 0.7, glow: 0.6, y: 0.4 },
    { k: 'ring', at: 'caster', t: 0, dur: 0.45, from: 0.4, to: 1.6, width: 0.16, color: L.main },
    { k: 'fly', t: 0.25, time: fly, from: 'caster', lift: { up: 4, back: 1.6 }, grav: 12, y: 0.9, pieces: bird,
      trail: [{ piece: 'puff', n: 10, colors: [L.extra, L.main, 0x6a5a52], size: 0.38, life: 0.45 }, { piece: 'sparkGlow', n: 12, colors: [L.light, L.extra], size: 0.7, life: 0.4 }] },
    { k: 'beat', t: at, shake: 0.75, stop: 0.09, hit: 0 },
    { k: 'splash', at: 'target', t: at, size: 1.05, big: true, y: 0.7 },
    { k: 'ring', at: 'target', t: at, dur: 0.7, from: 1.3, to: 1.45, width: 1, color: DARK },
    { k: 'ring', at: 'target', t: at, dur: 0.6, from: 0.4, to: 2.7, width: 0.3, color: L.main },
    { k: 'stakes', shape: 'spike', at: 'target', place: 'ring', t: at + 0.02, n: 9, radius: 1.4, size: 0.4, stretch: 2.3, from: -1.1, inT: 0.2, outT: 0.5, dur: 0.62, tilt0: 0.45, tilt1: 0.2, face: 'out', stagger: 0.012, colors: [L.extra, L.main, L.light] },
    { k: 'swirl', at: 'target', t: at, dur: 0.6, n: 14, colors: [L.light, L.extra, L.main], r0: 0.35, r1: 0.7, turn: 9, rise: 4, size: 0.15, y: 0.2, stagger: 0.12 },
    { k: 'sparks', at: 'target', t: at, dur: 0.65, n: 18, colors: [L.light, L.extra], speed: 2.8, up: 4, size: 0.8, glow: 0.6, y: 0.4 },
  ];
}

/* ── Thổ ──────────────────────────────────────────────────────── */

/** Địa Thích: a stomp, then rock spikes burst from the ground in a running line to the target, a great cluster there. */
function thoSpikes(L) {
  const rock = [0xb8834c, 0x8c5a2e, 0x938c7c];
  return [
    { k: 'ring', at: 'caster', t: 0, dur: 0.4, from: 0.3, to: 1.6, width: 0.2, color: 0xd9c3a0 },
    { k: 'puffs', at: 'caster', t: 0, dur: 0.5, n: 6, colors: [0xd9c3a0], spread: 1, rise: 0.4, size: 0.4, mode: 'out', y: 0 },
    { k: 'cracks', at: 'caster', t: 0, dur: 0.6, n: 5, len: 1.1, segs: 3, width: 0.07, color: L.dark },
    { k: 'beat', t: 0.08, shake: 0.2, stop: 0 },
    { k: 'stakes', shape: 'spike', place: 'line', t: 0.14, n: 10, ahead: 1.4, rows: 0.42, size: 0.42, grow: 2.2, stretch: 2.4, from: -1.8, inT: 0.16, outT: 0.66, dur: 0.85, tilt0: 0.4, tilt1: 0.25, face: 'line', stagger: 0.042, colors: rock,
      land: [
        { k: 'puffs', t: 0, dur: 0.45, n: 2, colors: [0xd9c3a0], spread: 0.5, rise: 0.4, size: 0.3, mode: 'out', y: 0 },
        { k: 'chips', t: 0, dur: 0.5, n: 2, colors: rock, speed: 1.2, up: 3, size: 0.1, grav: 14, sway: 0, y: 0.1 },
      ] },
    { k: 'beat', t: 0.5, shake: 0.6, stop: 0.07, hit: 0 },
    { k: 'stakes', shape: 'spike', at: 'target', place: 'ring', t: 0.48, n: 3, radius: 0.35, size: 0.85, stretch: 2.5, from: -2.4, inT: 0.16, outT: 0.66, dur: 0.9, tilt0: 0.45, tilt1: 0.3, face: 'out', stagger: 0.02, colors: rock },
    { k: 'splash', at: 'target', t: 0.5, size: 0.9, big: true, y: 0.4 },
    { k: 'cracks', at: 'target', t: 0.5, dur: 0.8, n: 7, len: 1.8, segs: 4, width: 0.09, color: L.dark },
    { k: 'ring', at: 'target', t: 0.5, dur: 0.5, from: 0.4, to: 2.6, width: 0.2, color: 0xd9c3a0 },
    { k: 'chips', at: 'target', t: 0.5, dur: 0.7, n: 12, colors: rock, speed: 2.6, up: 4.4, size: 0.18, grav: 14, sway: 0, y: 0.2 },
    { k: 'puffs', at: 'target', t: 0.52, dur: 0.8, n: 10, colors: [0xd9c3a0, 0xc8b08a], spread: 1.6, rise: 0.5, size: 0.5, mode: 'out', y: 0.1 },
  ];
}

/** Địa Chấn: rocks lift and dust is drawn in, then a slam: the ground cracks, a ring of pillars bursts out, dust rolls. */
function thoQuake(L) {
  const rock = [0xb8834c, 0x8c5a2e, 0x938c7c], at = 0.45;
  return [
    { k: 'swirl', at: 'target', t: 0, dur: 0.5, n: 12, colors: rock, r0: 2.2, r1: 1.3, turn: 2.5, rise: 0.9, size: 0.2, y: 0.05, stagger: 0.1 },
    { k: 'puffs', at: 'target', t: 0, dur: 0.45, n: 8, colors: [0xd9c3a0], spread: 1.6, rise: 0.2, size: 0.35, mode: 'in', y: 0.1 },
    { k: 'ring', at: 'target', t: 0, dur: at, from: 3.2, to: 0.6, width: 0.12, color: L.main },
    { k: 'beat', t: 0.2, shake: 0.12, stop: 0 },
    { k: 'beat', t: at, shake: 1.0, stop: 0.1, hit: 0 },
    { k: 'splash', at: 'target', t: at, size: 1.1, big: true, y: 0.3 },
    { k: 'ring', at: 'target', t: at, dur: 0.55, from: 0.4, to: 4.2, width: 0.18, color: 0xd9c3a0 },
    { k: 'ring', at: 'target', t: at + 0.08, dur: 0.6, from: 0.4, to: 5.4, width: 0.1, color: L.light },
    { k: 'ring', at: 'target', t: at, dur: 1.0, from: 1.6, to: 1.7, width: 1, color: 0x4a3420 },
    { k: 'cracks', at: 'target', t: at, dur: 0.95, n: 9, len: 3.2, segs: 5, width: 0.11, color: L.dark },
    { k: 'stakes', shape: 'pillar', at: 'target', place: 'ring', t: at + 0.03, n: 8, radius: 2.5, size: 0.55, stretch: 1.7, from: -1.6, inT: 0.15, outT: 0.66, dur: 0.95, tilt0: 0.5, tilt1: 0.32, face: 'out', stagger: 0.01, colors: rock },
    { k: 'chips', at: 'target', t: at, dur: 0.8, n: 20, colors: rock, speed: 3.2, up: 5, size: 0.2, grav: 14, sway: 0, y: 0.2 },
    { k: 'puffs', at: 'target', t: at + 0.04, dur: 0.85, n: 16, colors: [0xd9c3a0, 0xc8b08a], spread: 2.6, rise: 0.4, size: 0.6, mode: 'out', y: 0.1 },
  ];
}

/* ── Gió ──────────────────────────────────────────────────────── */

/** Cuồng Phong: a funnel of wind grows over the target, pulls in leaves and dust, then flings everything out. */
function gioTornado(L) {
  return [
    { k: 'swirl', at: 'target', t: 0, dur: 0.9, n: 30, colors: [L.light, L.main, L.dark], r0: 0.25, r1: 1.8, turn: 11, rise: 3.4, size: 0.19, y: 0.05, stagger: 0.55 },
    { k: 'swirl', at: 'target', t: 0.05, dur: 0.85, n: 22, colors: [L.smoke, L.main], r0: 0.35, r1: 1.5, turn: 9, rise: 2.6, size: 0.15, y: 0.05, stagger: 0.55 },
    { k: 'streaks', at: 'target', t: 0.1, dur: 0.5, n: 10, colors: [L.light, L.main], mode: 'side', width: 0.07, len: 1.0, reach: 2.4, y: 1.2, stagger: 0.5 },
    { k: 'swirl', at: 'target', t: 0.1, dur: 0.8, n: 10, colors: [L.extra, 0x8c5a2e], r0: 0.5, r1: 1.2, turn: 7, rise: 2.2, size: 0.13, y: 0.1, stagger: 0.5 },
    { k: 'streaks', at: 'target', t: 0, dur: 0.4, n: 16, colors: [L.light, L.main], mode: 'in', width: 0.05, len: 0.8, reach: 3.2, y: 0.4, stagger: 0.5 },
    { k: 'puffs', at: 'target', t: 0, dur: 0.8, n: 8, colors: [L.smoke], spread: 1.2, rise: 0.3, size: 0.4, mode: 'in', y: 0.05 },
    { k: 'ring', at: 'target', t: 0, dur: 1.0, from: 1.2, to: 1.3, width: 1, color: 0xb8d8cc },
    { k: 'beat', t: 0.3, shake: 0.2, stop: 0, hit: 0 },
    { k: 'beat', t: 0.62, shake: 0.2, stop: 0 },
    { k: 'beat', t: 0.98, shake: 0.55, stop: 0.06, hit: 1 },
    { k: 'streaks', at: 'target', t: 0.98, dur: 0.35, n: 18, colors: [L.light, L.main], mode: 'out', width: 0.07, len: 1.1, reach: 3.6, y: 0.9 },
    { k: 'puffs', at: 'target', t: 0.98, dur: 0.5, n: 12, colors: [L.smoke, L.light], spread: 2.2, rise: 0.4, size: 0.5, mode: 'out', y: 0.5 },
    { k: 'ring', at: 'target', t: 0.98, dur: 0.45, from: 0.6, to: 3.6, width: 0.14, color: L.main },
    { k: 'chips', at: 'target', t: 0.98, dur: 0.5, n: 10, colors: [L.extra, 0x8c5a2e], speed: 3.4, up: 3, size: 0.14, grav: 6, sway: 2, y: 1.5 },
  ];
}

/** Phong Nhận Thập Tự: wind gathers at the caster, two great crescents cut an X across the target, a burst of air. */
function gioXslash(L) {
  const arc = (t, angle, radius) => ({ k: 'slash', at: 'target', t, angle, radius, span: 1.25, segs: 13, sweep: 0.075, width: 0.3, dur: 0.38, colors: [L.main, L.dark], y: 1.0 });
  return [
    { k: 'streaks', at: 'caster', t: 0, dur: 0.25, n: 10, colors: [L.light, L.main], mode: 'in', width: 0.05, len: 0.7, reach: 2, y: 0.9, stagger: 0.08 },
    { k: 'swirl', at: 'caster', t: 0, dur: 0.35, n: 10, colors: [L.light, L.main], r0: 1.2, r1: 0.5, turn: 10, rise: 1.5, size: 0.1, y: 0.1 },
    arc(0.3, -0.85, 2.6),
    { ...arc(0.32, -0.85, 2.35), width: 0.08, colors: [L.light], fine: true },
    { k: 'beat', t: 0.33, shake: 0.25, stop: 0.04, hit: 0 },
    arc(0.44, 0.85, 2.6),
    { ...arc(0.46, 0.85, 2.35), width: 0.08, colors: [L.light], fine: true },
    { k: 'beat', t: 0.5, shake: 0.55, stop: 0.08, hit: 1 },
    { k: 'splash', at: 'target', t: 0.5, size: 0.9, big: true, y: 1.0 },
    { k: 'puffs', at: 'target', t: 0.5, dur: 0.6, n: 12, colors: [L.smoke, L.light], spread: 1.8, rise: 0.5, size: 0.45, mode: 'out', y: 0.7 },
    { k: 'ring', at: 'target', t: 0.5, dur: 0.5, from: 0.4, to: 3.0, width: 0.14, color: L.main },
    { k: 'streaks', at: 'target', t: 0.5, dur: 0.35, n: 10, colors: [L.light], mode: 'side', width: 0.06, len: 0.9, reach: 2.6, y: 0.8 },
    { k: 'swirl', at: 'target', t: 0.55, dur: 0.6, n: 10, colors: [L.light, L.main], r0: 0.6, r1: 2.2, turn: 6, rise: 0.8, size: 0.09, y: 0.3 },
  ];
}

/** Every signature skill: its builder. */
export const SIGNATURE_BUILD = {
  'kim.sig.chain': kimChain, 'kim.sig.swords': kimSwords,
  'moc.sig.vines': mocVines, 'moc.sig.bloom': mocBloom,
  'thuy.sig.dragon': thuyDragon, 'thuy.sig.icecage': thuyCage,
  'hoa.sig.meteor': hoaMeteor, 'hoa.sig.phoenix': hoaPhoenix,
  'tho.sig.spikes': thoSpikes, 'tho.sig.quake': thoQuake,
  'gio.sig.tornado': gioTornado, 'gio.sig.xslash': gioXslash,
};
export { TAU };
