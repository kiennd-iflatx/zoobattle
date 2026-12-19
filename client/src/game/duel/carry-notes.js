/**
 * The rising sound of beasts carried home (game-data duel.signing): pure. A run is the beasts carried one after the other (a pause longer than
 * `runMs` ends it); the n-th of a run plays the n-th note of the scale, from `chordAt` a whole chord, and its coins fly along the scale.
 */

import { starProgress } from '@shared/duel/homes';

/** @param {{ n: number, at: number }} run @returns the run's count now (this beast included) */
export function nextInRun(run, now, C) {
  run.n = run.n && now - run.at <= C.runMs ? run.n + 1 : 1;
  run.at = now;
  return run.n;
}

/** The scale's step the n-th beast stands on (the last one holds when the run is longer than the scale). */
const stepOf = (C, n) => Math.min(C.scale.length - 1, Math.max(0, n - 1));

/** The note(s) of the beast number `n` of a run, Hz: one note, or a chord from `chordAt` (always inside the scale, so the top of a long run holds). */
export function carryNotes(C, n) {
  const top = Math.max(...C.chord), at = n >= C.chordAt ? Math.min(stepOf(C, n), C.scale.length - 1 - top) : stepOf(C, n);
  return n >= C.chordAt ? C.chord.map(k => C.scale[at + k]) : [C.scale[at]];
}

/** The lead-in of the struggle: `beats` notes climbing to the beast's own (the last beat is the full one). */
export function beatNotes(C, n) {
  const last = Math.min(...carryNotes(C, n).map(f => C.scale.indexOf(f))), out = [];
  for (let b = 0; b < C.beats - 1; b++) out.push(C.scale[Math.max(0, last - (C.beats - 1 - b))]);
  return out;
}

/** The coins' notes: `coins` of them climbing the scale, from the step of this beast. */
export function coinNotes(C, n) {
  const from = Math.min(stepOf(C, n), Math.max(0, C.scale.length - C.coins));
  return Array.from({ length: C.coins }, (_, j) => C.scale[Math.min(C.scale.length - 1, from + j)]);
}

const turn = { new: 0, star: 0, set: 0 };
/**
 * What the carrying brought, in words: a whole set, a new beast, a new star (the next of three wordings, rotating; "up to ★3!"), one more copy
 * toward the next star ("+1 · 3/4 → ★3", the one wording); null when it brought nothing (a copy past the last star: the spare toast tells).
 * `got`: the server's `prize` (copies, stars); `duel`: game-data duel (the copies each star takes).
 */
export function wordOf(got, full, duel) {
  if (full) return { kind: 'set', key: `duel.carry_set_${turn.set++ % 3}` };
  if (got && got.fresh) return { kind: 'new', key: `duel.carry_new_${turn.new++ % 3}` };
  if (got && got.starUp) return { kind: 'star', key: `duel.carry_star_${turn.star++ % 3}`, args: { stars: got.stars } };
  const p = got && duel && got.copies > 1 ? starProgress(duel, got.copies) : null;
  return p && !p.max ? { kind: 'copy', key: 'duel.carry_copy', args: { have: p.copies, goal: p.goal, star: p.next } } : null;
}

/** When the last `sets` message came (map-entry.js): a beast that completes a set is told by it a moment around the prize. */
export const heard = { sets: 0, spare: null };
/** The spare a beast past its last star turned into (op 'spare', map-entry.js) if it is `beast`'s and fresh: handed over once (the merge show tells it), else null. */
export function takeSpare(beast) {
  const d = heard.spare;
  if (!d || d.beast !== beast || Date.now() - d.at > 4000) return null;
  heard.spare = null;
  return d;
}
