/**
 * Stroke petting rules both sides share (game-data rewards.petStroke): the value of one stroke, which strokes
 * are golden, the animal's mood from how many strokes it has had. Pure; the server judges with it
 * (server/src/pet-strokes.js), the client only shows what it says (client/src/game/pet-strokes.js).
 */
export interface PetCfg { goldenChance: number; fade: number; fadeFloor: number; comboAt: number[]; comboMult: number[]; uneasyFrac: number; grumbleBefore: number; grumbleFloor: number; uneasyFloor: number; }

/** A number in [0, 1) from (seed, i): the same on both sides (an integer hash, no Math.random). */
export function hash01(seed: number, i: number): number {
  let h = ((seed | 0) ^ Math.imul((i | 0) + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Is the i-th stroke (0-based) of the session with this seed golden? */
export const goldenAt = (seed: number, i: number, cfg: PetCfg): boolean => hash01(seed, i) < cfg.goldenChance;

/** What the i-th stroke is worth before combo and gold: the animal tires, down to fadeFloor. */
export const fadeOf = (i: number, cfg: PetCfg): number => Math.max(cfg.fadeFloor, 1 - Math.max(0, i) * cfg.fade);

/** The combo multiplier of a run of `run` strokes each within flowMs of the one before. */
export function flowMult(run: number, cfg: PetCfg): number {
  let m = 1;
  cfg.comboAt.forEach((at, k) => { if (run >= at) m = cfg.comboMult[k]; });
  return m;
}

/** The mood marks of an animal that can take `patience` strokes: { uneasyAt, grumbleAt } (stroke counts). */
export function moodMarks(patience: number, cfg: PetCfg): { uneasyAt: number; grumbleAt: number } {
  const grumbleAt = Math.max(cfg.grumbleFloor, patience - cfg.grumbleBefore);
  const uneasyAt = Math.max(cfg.uneasyFloor, Math.min(grumbleAt - 1, Math.ceil(patience * cfg.uneasyFrac)));
  return { uneasyAt, grumbleAt };
}

/** 0 happy, 1 uneasy, 2 annoyed after `strokes` strokes. */
export const moodOf = (strokes: number, marks: { uneasyAt: number; grumbleAt: number }): number => (strokes >= marks.grumbleAt ? 2 : strokes >= marks.uneasyAt ? 1 : 0);
