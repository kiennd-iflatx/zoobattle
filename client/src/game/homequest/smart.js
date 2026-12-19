/**
 * The smart rows of the quest line (game-data linhPen.cue): when the day's tasks leave room, the line says what can be done AT ONCE at home, one thing,
 * in this order: the jar is full ("+36k", the real coins in it), an egg ready to hatch, a Linh Thú one copy short of a star whose home is playable on the map,
 * enough coins to upgrade the pen. Nothing that waits (an egg still hatching, how many coins are missing, a milestone far off) is ever said here.
 * With none of these, `huntRow()` (the last thing the line says): "Đi săn thôi!". A pure function of what the pen says (Hooks 'pen.cue'), the server's `goals`
 * (state.goals) and the purse; a tap walks to the pen (game/homequest/go.js `pen`), opens the map or points at the hunt button. Nothing here is a screen element.
 */
import { t } from '../../i18n.js';
import { formatBig } from '../../ui/big-number.js';

const penRow = (icon, text) => ({ what: 'smart', icon, go: 'pen', text, wait: false, two: true, n: 0, need: 0, done: false, claimed: false });
/** What the line says when nothing else is to do: go hunting (the game's own loop). */
export const huntRow = () => ({ what: 'smart', icon: 'paw', go: 'hunt', text: t('homequest.smartHunt'), n: 0, need: 0, done: false, claimed: false });

/**
 * @param {{ jar?: { coins: number, full: boolean }, egg?: { ms: number, ready: boolean }, up?: number } | null} cue  what the pen says (the pen is up only at home)
 * @param {{ near: { id: string, need: number, to: number, node: string } | null } | null} goals
 * @param {number} coins  the purse
 * @param {(id: string) => string} nameOf  a Linh Thú's name
 * @returns the rows in the order they are said
 */
export function smartRows(cue, goals, coins, nameOf) {
  const rows = [];
  if (cue && cue.jar && cue.jar.full && cue.jar.coins > 0) rows.push(penRow('coinChest', t('homequest.smartJar', { coins: formatBig(cue.jar.coins) })));
  if (cue && cue.egg && cue.egg.ready) rows.push(penRow('egg_forest', t('homequest.smartEggReady')));
  if (goals && goals.near && goals.near.node) rows.push({ what: 'smart', icon: 'star', go: 'map', node: goals.near.node, two: true, text: t('homequest.smartStar', { name: nameOf(goals.near.id), to: goals.near.to }), n: 0, need: 0, done: false, claimed: false }); // (one copy short of a star and its home playable now: a tap opens that home)
  if (cue && cue.up > 0 && coins >= cue.up) rows.push(penRow('coin', t('homequest.smartBuyReady')));
  return rows;
}
