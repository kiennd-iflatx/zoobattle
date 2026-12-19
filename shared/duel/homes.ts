/**
 * Going hunting, what the duel engine does not need: how many stars copies make, the deck made of what one owns, how
 * strong a deck is, and the startup check of game-data `duel.stars / mine / homes / back`.
 */
import { beastCard, elementsFit, limitElements, pickBeasts, type GameData } from './cards.ts';
import type { Card, DeckList, DuelData } from './types.ts';
import { checkYard } from './yard.ts';

/** The stars `copies` of a beast make (duel.stars: the copies ★2, ★3… take, each on top of the ones before). */
export function starsOf(data: DuelData, copies: number): number {
  let stars = 1, left = Math.max(1, copies) - 1;
  for (const need of data.stars) { if (left < need) break; left -= need; stars++; }
  return stars;
}

/** How many copies more the next star takes (0: it has them all). */
export function moreForStar(data: DuelData, copies: number): number {
  let left = Math.max(1, copies) - 1;
  for (const need of data.stars) { if (left < need) return need - left; left -= need; }
  return 0;
}

/** Where `copies` of a beast stand on the way to its next star: the copies it has, the total the next star wants (`goal`, 0 at the last star), and a row of `pips` (at most 8; each worth goal / pips copies) of which `filled` are lit. */
export interface StarProgress { stars: number; copies: number; goal: number; next: number; pips: number; filled: number; max: boolean }
export function starProgress(data: DuelData, copies: number): StarProgress {
  const have = Math.max(1, Math.floor(copies) || 1), stars = starsOf(data, have), more = moreForStar(data, have);
  if (!more) return { stars, copies: have, goal: 0, next: stars, pips: 0, filled: 0, max: true };
  const goal = have + more, pips = Math.min(8, goal);
  return { stars, copies: have, goal, next: stars + 1, pips, filled: Math.min(pips - 1, Math.floor(have * pips / goal)), max: false };
}
/** The copies of a beast whose card says `stars` and `more` (copies its next star still takes): the card has no copy count. */
export function copiesOfCard(data: DuelData, stars: number, more: number): number {
  let goal = 1;
  for (let i = 0; i < Math.max(1, stars) && i < data.stars.length; i++) goal += data.stars[i];
  return more > 0 ? goal - more : goal;
}

const power = (c: Card) => (c.hp || 0) * (c.atk || 0);
/** The strongest first (the same list gives the same order). */
const byPower = (a: Card, b: Card) => power(b) - power(a) || (a.id < b.id ? -1 : 1);

/** The deck of one who owns `copies` (beast id → how many): the strongest different beasts (at most duel.deck.perElement of an element), then the tricks. */
export function deckOfOwned(data: GameData, copies: Record<string, number>, tricks: string[]): DeckList {
  const D = data.duel, cards = cardsOwned(data, copies), ids = pickBeasts(data, cards.map(c => c.id), [], D.deck.beasts);
  return { beasts: ids.map(id => { const c = cards.find(x => x.id === id) as Card; return { id, stars: c.stars }; }), tricks: tricks.slice(0, D.deck.tricks) };
}
/** A deck a player laid may be kept: whole, different beasts all owned, at most duel.deck.perElement of one element, different tricks, all of them `open` to this player. */
export function deckFits(data: GameData, copies: Record<string, number>, deck: { beasts?: unknown; tricks?: unknown } | null, open: string[] = data.duel.mine.open): deck is { beasts: string[]; tricks: string[] } {
  const D = data.duel, own = (id: unknown) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(copies, id) && !!beastCard(data, id);
  const whole = (list: unknown, n: number, ok: (id: unknown) => boolean) => Array.isArray(list) && list.length === n && new Set(list).size === n && list.every(ok);
  return !!deck && whole(deck.beasts, D.deck.beasts, own) && elementsFit(data, deck.beasts as string[]) && whole(deck.tricks, D.deck.tricks, id => open.includes(id as string));
}
/** The deck a player hunts with: the one laid (`laid`, with today's stars; what is gone from it, or over the element limit, filled up with the strongest), none = automatic. */
export function deckLaid(data: GameData, copies: Record<string, number>, laid: { beasts: string[]; tricks: string[] } | null, open: string[] = data.duel.mine.open): DeckList {
  const D = data.duel, best = deckOfOwned(data, copies, D.mine.tricks);
  if (!laid) return best;
  const fill = <T>(kept: T[], more: T[], n: number) => [...kept, ...more].slice(0, n);
  const ids = pickBeasts(data, laid.beasts.filter(id => copies[id] > 0 && !!beastCard(data, id)), (best.beasts as { id: string }[]).map(b => b.id), D.deck.beasts), tricks = laid.tricks.filter(id => open.includes(id));
  return {
    beasts: ids.map(id => ({ id, stars: starsOf(D, copies[id]) })),
    tricks: fill(tricks, [...D.mine.tricks, ...D.mine.open].filter((id, i, all) => all.indexOf(id) === i && !tricks.includes(id)), D.deck.tricks),
  };
}
/** Every beast card one owns, the strongest first. */
export function cardsOwned(data: GameData, copies: Record<string, number>): Card[] {
  return Object.keys(copies).map(id => beastCard(data, id, starsOf(data.duel, copies[id]))).filter((c): c is Card => !!c).sort(byPower);
}
/** The beast a home shows: a Linh Thú before the others, its rarest, then its strongest. */
export function bestOf(data: GameData, deck: DeckList): Card | null {
  const rank = (c: Card) => (data.spirits.species[c.id] ? 10 : 0) + (data.duel.card.rank[c.rarity || 'common'] || 0);
  const cards = deck.beasts.map(b => (typeof b === 'string' ? beastCard(data, b) : beastCard(data, b.id, b.stars))).filter((c): c is Card => !!c);
  return cards.sort((a, b) => rank(b) - rank(a) || byPower(a, b))[0] || null;
}

/** What an account counts, for the tricks that are earned (game-data duel.mine.earn; server duel/tricks.js): hunts won, hunters fallen into its traps, combos fired, Linh Thú owned, legendary ones caught or owned, beasts carried off by others. */
export const EARNS = ['won', 'trapped', 'combos', 'spirits', 'legend', 'lost'];

export function checkHomes(data: GameData): string[] {
  const D = data.duel, bad: string[] = [], whole = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
  const beast = (path: string, id: string) => { if (!beastCard(data, id)) bad.push(`duel.${path}: unknown creature ${id}`); };
  if (!Array.isArray(D.stars) || !D.stars.length || !D.stars.every(n => whole(n, 1, 1000))) bad.push('duel.stars: how many copies each star takes');
  const M = D.mine;
  if (!M || M.beasts.length < D.deck.beasts - 1) bad.push(`duel.mine.beasts: at least ${D.deck.beasts - 1} (with the gift a newcomer has a whole deck)`);
  else M.beasts.forEach(id => beast('mine.beasts', id));
  if (!M || M.tricks.length !== D.deck.tricks || M.tricks.some(t => !D.tricks[t])) bad.push(`duel.mine.tricks: ${D.deck.tricks} known tricks`);
  if (!M || !Array.isArray(M.open) || M.open.length < D.deck.tricks || M.open.some(t => !D.tricks[t])) bad.push('duel.mine.open: known tricks, a deck of them or more');
  const earn = (M && M.earn) || {};
  for (const [id, e] of Object.entries(earn)) if (!D.tricks[id] || M.open.includes(id) || !EARNS.includes(e.count) || !whole(e.need, 1, 10000)) bad.push(`duel.mine.earn.${id}: a trick that is not open, { count: ${EARNS.join(' | ')}, need }`);
  for (const id of Object.keys(D.tricks)) if (!(M && M.open.includes(id)) && !earn[id]) bad.push(`duel.tricks.${id}: in duel.mine.open or duel.mine.earn`);
  if (!whole(D.deck.tabs, 1, 9)) bad.push('duel.deck.tabs: 1..9');
  if (!M || !data.spirits.rarityOrder.includes(M.gift)) bad.push('duel.mine.gift: a rarity of spirits');
  const H = D.homes;
  if (!H || !whole(H.pool, 0, 200)) return [...bad, 'duel.homes.pool: 0..200'];
  if (Object.keys(H.list).length < 3) bad.push('duel.homes.list: at least three');
  for (const [id, h] of Object.entries(H.list)) {
    if (h.beasts.length < D.deck.beasts || h.tricks.length < D.deck.tricks) bad.push(`duel.homes.list.${id}: at least ${D.deck.beasts} beasts and ${D.deck.tricks} tricks`);
    for (const b of h.beasts) beast(`homes.list.${id}`, typeof b === 'string' ? b : b.id);
    for (const t of h.tricks) if (!D.tricks[t]) bad.push(`duel.homes.list.${id}: unknown trick ${t}`);
  }
  const B = D.back;
  if (!B || !whole(B.yard, 0, 20) || !B.roam) bad.push('duel.back: yard 0..20, roam');
  else for (const k of ['hurtSeconds', 'hensSeconds', 'speed'] as const) if (!(B[k] > 0 && B[k] <= 600)) bad.push(`duel.back.${k}: 0..600`);
  bad.push(...checkYard(data));
  return bad;
}
