/**
 * Sổ thú: every beast there is, the Linh Thú first, the rarest first. The page itself is ui/mybeasts-view.js; this file knows which
 * beasts can be a card and what a beast not owned yet would be (its real numbers, shown greyed when it is tapped).
 */
import gameData from '@shared/game-data';
import { nameOf, rankOf, strengthOf } from './pics.js';
import { beastCard } from '@shared/duel/cards';

const RANKS = Object.keys(gameData.duel.card.rank);
const wild = id => { const w = ((gameData.wildlife || {}).species || {})[id]; return w && gameData.wildlife.tiers[w.tier].rarity; };
const rarityOf = id => (gameData.spirits.species[id] || gameData.species[id] || {}).rarity || wild(id) || 'common';
/** Every beast that can be a card: { id, el, rarity, spirit }, the rarest first. */
const ALL = Object.keys(gameData.creatures).filter(id => gameData.creatures[id].base && nameOf(id) !== id)
  .map(id => ({ id, kind: 'beast', el: gameData.creatures[id].element, rarity: rarityOf(id), spirit: !!gameData.spirits.species[id] }))
  .sort((a, b) => RANKS.indexOf(b.rarity) - RANKS.indexOf(a.rarity));

/** What a beast not owned yet would be as a card (its real numbers, shown greyed). */
const unownedCard = c => ({ ...(beastCard(gameData, c.id, 1) || {}), ...c, stars: 1, unknown: true });

/**
 * The rows of the page: { id, name, el, rarity, spirit, dex: true, own: the card or null, strength }, the Linh Thú first.
 * @param {object[]} cards the beast cards the player owns
 */
export function dexRows(cards) {
  const own = new Map(cards.map(c => [c.id, c]));
  return ALL.map(c => ({ id: c.id, name: nameOf(c.id), el: c.el, rarity: c.rarity, spirit: c.spirit, dex: true, own: own.get(c.id) || null, strength: own.has(c.id) ? strengthOf(own.get(c.id)) : 0 }));
}

/** The card a dex row opens big: the owned one, or the real numbers of a beast not owned yet. */
export const dexCard = row => row.own || unownedCard(ALL.find(c => c.id === row.id) || row);

/** The big card's browsing order of a filtered dex: every section the owned first, then the others, as the page shows them. */
export function dexOrder(rows, filter) {
  const shown = rows.filter(r => filter === 'all' || r.el === filter), out = [];
  for (const spirit of [true, false]) {
    const sec = shown.filter(r => r.spirit === spirit);
    out.push(...sec.filter(r => r.own), ...sec.filter(r => !r.own));
  }
  return out.map(dexCard);
}
