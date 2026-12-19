/**
 * The feel of the duel's blows, gags and cards: every squash, hold and kick of "juice" in one table, and the few pure curves that read it
 * (fight.js, replay.js, wow.js, perk-show.js, combo-show.js). Feel only: what a blow does is the engine's and game-data `duel`.
 * Squashes are the beast's `m.sx` / `m.sy` (1 = untouched; sx wide, sy tall); a card's `p.sq` (> 0 flatter and wider, < 0 taller).
 */
import gameData from '@shared/game-data';
import { E } from './clock.js';

export const JUICE = {
  /** Drawn back before the leap. */
  wind: { sy: 0.78, sx: 1.14 },
  /** The one hit: the beast hit is pressed flat and wide, held for the stop (game-data duel.show.stop), then springs back (fight.js knocked / faint). */
  hit: { sy: 0.62, sx: 1.28, spark: { count: 6, speed: 2, up: 2.4, glow: 0.6, dur: 0.45, size: 0.8 } },
  /** The deciding blow of a replay (replay.js): played at the real speed, its stop this many times longer. */
  replay: { stopMul: 2 },
  /** The root gag: stretched in the air for the first `airShare` of its flight, flat for `landMs` where it lands, then springs back in `springMs`. */
  moc: { airShare: 0.7, airSy: 1.18, airSx: 0.9, landMs: 90, landSy: 0.62, landSx: 1.35, springMs: 160, kick: 0.06 },
  /** The peel gag at the table's edge: flat and wide for the stop (the old 260 ms), then the old hop. */
  banana: { stopMs: 260, sy: 0.45, sx: 1.55 },
  /** A card pressed or stretched: `sq` as p.sq, `inMs` to get there, `outMs` to spring back. */
  combo: { hurt: { sq: 0.2, inMs: 80, outMs: 120 }, heal: { film: 'heart-pickup', scale: 0.55, y: 0.3, sound: 'duel_egg' } },
  perk: { ring: { from: 0.5, to: 1.8, dur: 0.28, width: 0.35, y: 0.2 }, sq: -0.16, inMs: 160, outMs: 120, sound: 'success' },
  /** The six first-time cards: how hard the table kicks, the burst of blocks at the middle of the table, the way out. */
  wow: {
    kick: { caught: 0.04, star2: 0.07, star3: 0.1, summon: 0.1, boss: 0.12, legend: 0.16 },
    burst: { count: 14, life: 0.5, y: 0.4, speed: 2.4, up: 3 },
    colors: { caught: [0xffd23f, 0xfff2d0], star2: [0xffd23f, 0xfff2d0], star3: [0xffd23f, 0xff9440, 0xfff2d0], summon: [0xc8322f, 0xffd23f], boss: [0xc8322f, 0xffd23f], legend: [0xffffff, 0xffd23f, 0x7fc8ff] },
    outMs: 240,
  },
};

/** The scale a pressed beast has `k` (0..1) into its spring back: starts at `s0`, passes 1 a little and settles. */
export const springBack = (s0, k) => 1 + (s0 - 1) * (1 - E.spring(k));

/** How long a blow's hit holds the two beasts (ms): a counter's own stop, else the stop (longer for a replay's last blow), at the fight's speed. */
export function holdMs(T, { first = false, final = false, rate = 1 } = {}) {
  return first ? T.counterStop : Math.min(T.stop, gameData.duelFeel.stop.hit) * (final ? JUICE.replay.stopMul : 1) / rate; // (an ordinary hit only just holds: the tiers are duelFeel.stop)
}

/** What a replayed fight does for blow `i` of `n`: only the last one leaves the rush (speed ×1, the longer stop). */
export const replayBlow = (i, n, on) => ({ final: !!on && i === n - 1 });

/** The root gag's stretch in the air at `k` (0..1 of the flight): a bell over the first `airShare`, nothing after. */
export function mocAir(k, J = JUICE.moc) {
  const u = Math.min(1, Math.max(0, k / J.airShare)), b = Math.sin(u * Math.PI);
  return { sy: 1 + (J.airSy - 1) * b, sx: 1 + (J.airSx - 1) * b };
}

/** A card squashed (`sq`) and sprung back, on the show's clock (not through the card's move: that would stop a move in flight). */
export function squashCard(clock, card, sq, inMs, outMs) {
  return clock.run(inMs, k => { card.p.sq = sq * k; }, E.out).then(() => clock.run(outMs, k => { card.p.sq = sq * (1 - E.back(k)); }, E.line));
}
