/**
 * The beast carried home is a signing moment (game-data duel.signing): its card struggles a few beats to a rising
 * lead-in; the last beat is its own note (a chord from the 3rd of a run). The picture of it (the card growing, the struggle, the coins
 * flying to what was paid) is the duel-end view's (CSS, from the phase); this file keeps the sounds on the same beats, so the ear
 * and the eye stay together. Nothing here can fail: the win decided it. Lazy (prize.js imports it when a beast is chosen).
 */
import gameData from '@shared/game-data';
import { Settings } from '../settings.js';
import { snd } from './sounds.js';
import { nextInRun, beatNotes, carryNotes, coinNotes } from './carry-notes.js';
import './carry-sounds.js';

const C = gameData.duel.signing, run = { n: 0, at: 0 };

/** @param {{ coins: number }} cx `coins`: what was paid (the coin notes play when there is any) */
export async function signing(show, cx) {
  const { clock } = show, calm = Settings.get('reduceMotion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const n = nextInRun(run, performance.now(), C), lead = beatNotes(C, n), beats = calm ? 1 : C.beats;
  for (let b = 0; b < beats; b++) {
    if (b === beats - 1) snd('carry_note', { fs: carryNotes(C, n) }); else snd('carry_beat', { f: lead[b] });
    await clock.wait(C.beatMs);
  }
  if (cx.coins > 0) coinNotes(C, n).forEach((f, i) => clock.wait(i * 90).then(() => snd('carry_coin', { f })));
  await clock.wait(C.open);
}
