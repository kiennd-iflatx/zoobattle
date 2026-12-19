/**
 * The end screen's replay (game-data duel.replay), pure: which moment of a match's event log decided it, if any.
 *   flip     the side that won was `behind` carried beasts or more behind at the worst: the moment is the fight of its last carry ("LẬT KÈO!"; a match I lost
 *            after leading by that much is "BỊ LẬT KÈO!")
 *   last     the match went to the showdown (win.why 'showdown'): the fight of the last carry ("PHA CHỐT!")
 * Nothing special, or a log that does not begin at the start (a reload), or a last carry no fight led to: null.
 * `side` 0 is always mine (a live match's events come turned round).
 * @returns {{ kind: 'flip'|'last', mine: boolean, at: number, upto: number, from: number[], to: number[] } | null} `at` the fight's index, `upto` the carry's; from / to: the score [mine, foe's] at the worst point and at the end
 */
export function pickMoment(events, R) {
  if (!events.length || events[0].e !== 'start') return null;
  const win = events[events.length - 1];
  if (win.e !== 'win' || !win.count || win.side == null) return null; // (a draw has no moment)
  const score = [0, 0];
  let worst = null, lastCarry = -1;
  events.forEach((e, i) => {
    if (e.e === 'carry' || e.e === 'saved') {
      if (e.e === 'carry') { score[e.side] = e.count; if (e.side === win.side) lastCarry = i; } else score[1 - e.side] = e.count;
      const gap = score[1 - win.side] - score[win.side];
      if (!worst || gap > worst.gap) worst = { gap, score: [...score] };
    }
  });
  const flip = worst && worst.gap >= R.behind, last = !flip && R.showdown && win.why === 'showdown';
  if (!(flip || last) || lastCarry < 0) return null;
  const at = lastCarry > 0 && events[lastCarry - 1].e === 'fight' ? lastCarry - 1 : -1; // (a raid's carry has no fight)
  if (at < 0) return null;
  return { kind: flip ? 'flip' : 'last', mine: win.side === 0, at, upto: lastCarry, from: flip ? worst.score : [...win.count], to: [...win.count] };
}
