/**
 * The end screen replays the deciding moment (replay-pick.js): the last fight and its carry again on a bare table, rushed to the blow and slowed to
 * the carry, under the big word ("LẬT KÈO!") and the score ("0–2 → 3–2"). A tap hurries it (the show's skip). Lazy: index.js imports it only for a
 * match that has such a moment. Whatever fails, the end goes on as if nothing was shown.
 */
import gameData from '@shared/game-data';
import { el } from '../../ui/dom.js';
import { claimBigWord, releaseBigWord } from '../../ui/big-word.js';
import { fight, carry } from './fight.js';
import { t } from '../../i18n.js';
import './replay.css';

/** The score line: "0–2 → 3–2" (mine first). */
export const scoreLine = m => `${m.from[0]}–${m.from[1]} → ${m.to[0]}–${m.to[1]}`;

/** @returns a Promise: the replay is over (the table is bare again, what the match carried is as it was) */
export async function replay(show, moment, events) {
  const R = gameData.duel.replay, keep = show.carried, { hud } = show, A = events[moment.at], B = events[moment.upto];
  show.reset();
  const tag = el('div', 'dz-replay-tag', t('duel.replay_tag')), word = el('div', 'dz-replay-word', t(`duel.replay_${moment.kind}${moment.kind === 'flip' && !moment.mine ? 'Lost' : ''}`)), score = el('small', '', moment.kind === 'flip' ? scoreLine(moment) : '');
  word.append(score);
  hud.root.append(tag, word);
  claimBigWord('duel-replay', word, () => { word.hidden = true; });
  const cap = setTimeout(() => show.clock.skip(), R.ms + R.wordMs); // (never longer than the data says)
  try {
    show.clock.speedTo(show.speed * (R.rush || 1), 0);
    show.clock.fast = false;
    show.finale = { speed: show.speed }; // (fight.js: the last blow at this speed, the rest rushed)
    await fight(show, A);
    show.clock.speedTo(show.speed * R.slow, 150); // (eased in)
    show.carried[B.side].push(B.card.id);
    await carry(show, B);
    await show.clock.wait(R.wordMs * R.slow);
  } catch (e) { console.error('duel replay', e); }
  clearTimeout(cap);
  show.finale = null;
  releaseBigWord('duel-replay');
  tag.remove(); word.remove();
  show.reset();
  show.carried = keep;
}
