/**
 * A Linh Thú's skill that did one small thing as well (the engine's `perk`, game-data duel.perks): a ring and a few words over its place,
 * then what it did to the cards and the eggs as a combo's effects show (combo-show.js `happened`). Short: it rides on the fight's own show.
 */
import { happened } from './combo-show.js';
import { colourOf } from './cards.js';
import { snd } from './sounds.js';
import { JUICE, squashCard } from './juice.js';
import { t } from '../../i18n.js';

/** @param {import('./player.js').Show} show @param {object} ev the event `perk` (shared/duel/engine.ts) */
export async function showPerk(show, ev) {
  const { clock, hud, fx, table, stage, T } = show, at = table.slot(ev.side, ev.slot), s = stage.toScreen(at.x, 0.5, at.z, {});
  const R = JUICE.perk.ring, card = show.board[ev.side][ev.slot];
  snd(JUICE.perk.sound); // (not the sound of two cards lighting up: a perk is a small good thing done)
  fx.ring(at.x, at.z, { color: colourOf(ev.card.el), from: R.from, to: R.to, dur: R.dur, y: R.y, width: R.width });
  if (card && card.known) squashCard(clock, card, JUICE.perk.sq, JUICE.perk.inMs, JUICE.perk.outMs); // (its card stretches up a moment)
  hud.pop(s.x, s.y, t(`duel.perk_${ev.kind}`), 'skill');
  happened(show, ev);
  await clock.wait(T.perk);
}
