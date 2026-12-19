/**
 * Help for the one of two friends who keeps losing to the other (game-data homeFriends.help): the whole deck a little
 * stronger for every match lost in a row, then a wiser machine (when it plays the deck), then a legendary beast in place of
 * the weakest. For that one match: nothing of it is kept.
 */
import { beastCard, deckCards, rarityOf, type GameData } from './cards.ts';
import type { Card, DeckList } from './types.ts';

/** game-data homeFriends.help. `from`: matches lost in a row it begins at; `up`: more hp and attack a match, up to `most`; from `wiser`, `legend` matches on: a notch wiser, a legendary beast of `stars`. */
export interface HelpRules { hours: number; from: number; up: number; most: number; wiser: number; legend: number; stars: number }
export interface Help { n: number; up: number; wiser: boolean; stars: number }

export function helpFor(rules: HelpRules, lost: number): Help | null {
  if (!(lost >= rules.from)) return null;
  return { n: lost, up: Math.min(rules.most, Math.round((lost - rules.from + 1) * rules.up * 100) / 100), wiser: lost >= rules.wiser, stars: lost >= rules.legend ? rules.stars : 0 };
}

/** The cards of a deck with that help. */
export function helpedCards(data: GameData, deck: DeckList, help: Help, rnd: () => number): Card[] {
  let list = deck;
  if (help.stars) {
    const idOf = (b: DeckList['beasts'][number]) => (typeof b === 'string' ? b : b.id), has = new Set(deck.beasts.map(idOf));
    const some = Object.keys(data.spirits.species).filter(id => rarityOf(data, id) === 'legendary' && !has.has(id) && beastCard(data, id));
    const worth = deck.beasts.map(b => { const c = typeof b === 'string' ? beastCard(data, b) : beastCard(data, b.id, b.stars); return c ? (c.hp || 0) * (c.atk || 0) : 0; });
    const weakest = worth.indexOf(Math.min(...worth));
    if (some.length && weakest >= 0) list = { ...deck, beasts: deck.beasts.map((b, i) => (i === weakest ? { id: some[Math.floor(rnd() * some.length)], stars: help.stars } : b)) };
  }
  const more = (v: number | undefined) => Math.round((v || 0) * (1 + help.up));
  return deckCards(data, list).map(c => (c.kind === 'beast' ? { ...c, hp: more(c.hp), atk: more(c.atk), helped: true, helpUp: help.up } : c));
}

/** How well a machine plays, a notch better. `all`: how well each of them does, the simplest first (game-data duel.match.wits). */
export function wiser(all: number[], worth: number): number {
  return all.find(w => w > Math.max(worth, all[0])) ?? all[all.length - 1];
}
