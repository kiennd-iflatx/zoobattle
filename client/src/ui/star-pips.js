/**
 * The pips of a Linh Thú's way to its next star (shared/duel/homes.ts starProgress: the stars stack from copies, duel.stars): a small row of blocks,
 * lit for the copies it has, "▰▰▰▱" for 3 of 4; at its last star a star and 5. Used by the pen's cards, the card detail, the pick screen and the
 * merge show (game/spirit-fx/merge-show.js). The row is pure DOM + CSS (no image, no emoji).
 */
import './star-pips.css';
import gameData from '@shared/game-data';
import { starProgress } from '@shared/duel/homes';
import { el } from './dom.js';
import { pixelIcon } from './icons.js';
import { t } from '../i18n.js';

/** @param {number} copies copies owned (≥ 1) @returns the shared starProgress of them */
export const progressOf = copies => starProgress(gameData.duel, copies);

/** The row for `p` (a starProgress); `lit` overrides how many pips are lit (the merge show lights them one by one). */
export function pipsRow(p, cls = '', lit = p.filled) {
  const row = el('span', `spips ${cls}`.trim());
  if (p.max) {
    row.classList.add('spips-max');
    row.append(pixelIcon('star'), el('b', '', String(p.stars)));
    return row;
  }
  for (let i = 0; i < p.pips; i++) row.append(el('i', i < lit ? 'on' : ''));
  return row;
}

/** "3/4 → ★3" */
export const toward = p => t('pen.mergeToward', { have: p.copies, goal: p.goal, star: p.next });
