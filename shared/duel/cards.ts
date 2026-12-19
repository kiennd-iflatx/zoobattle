/** Đấu Linh Thú: a duel card out of a creature card (creatures.json) and the numbers of game-data `duel.card`. */
import { buildLibrary } from '../skill-lib.ts';
import type { Card, DeckList, DuelData } from './types.ts';

/** The game-data a duel reads (the whole object: creatures, spirits, skills, arena, duel). */
export interface GameData { duel: DuelData; duelActs: Record<string, any>; comboActs?: Record<string, any>; creatures: Record<string, any>; spirits: any; skills: any; arena: any; species?: any; wildlife?: any; creatureRules?: any }

let lib: { of: unknown; byId: Record<string, { vfx?: string; tier?: number }> } | null = null;
function skillsOf(data: GameData) {
  if (!lib || lib.of !== data.skills) lib = { of: data.skills, byId: buildLibrary(data.skills, data.arena).byId as any };
  return lib.byId;
}

/** The creature's own skill as the skill-effect library draws it: its ult, else its first skill. */
function fxOf(data: GameData, creature: any, rarity: string) {
  const all = skillsOf(data), kit = creature.kit || {};
  const sk = [kit.ult, ...(kit.skills || [])].map(id => (id ? all[id] : null)).find(s => s && s.vfx);
  return { recipe: (sk && sk.vfx) || 'slash', tier: rarity === 'legendary' ? 3 : rarity === 'common' ? Math.min(2, (sk && sk.tier) || 1) : 2 };
}

/** How rare a creature is: its own list says (spirits, the zoo's species, the wild ones by their tier). */
export function rarityOf(data: GameData, id: string): string {
  const of = data.spirits.species[id] || (data.species && data.species[id]), wild = data.wildlife && data.wildlife.species[id];
  return (of && of.rarity) || (wild && data.wildlife.tiers[wild.tier].rarity) || 'common';
}

/** What a beast card is worth in one number (game-data duel.card.atkWorth: a point of attack is worth a little more than a point of health, the chain). */
export const worthOfCard = (data: GameData, c: { hp?: number; atk?: number }): number => (c.hp || 0) * Math.pow(c.atk || 0, data.duel.card.atkWorth);

/**
 * A beast card (uid 0 until it is dealt), or null for an unknown creature. One formula for all (game-data duel.card): what
 * its rarity and its role make of a common beast's two numbers, then a little of its own: how strong and of what build the
 * creature is (its health with the armour counted in, its damage a second), and its stars (creatureRules.grow).
 */
export function beastCard(data: GameData, id: string, stars = 1): Card | null {
  const c = data.creatures[id];
  if (!c || !c.base) return null;
  const R = data.duel.card, b = c.base, rarity = rarityOf(data, id), L = R.limits;
  const grow = (data.creatureRules && data.creatureRules.grow && data.creatureRules.grow[c.role] && data.creatureRules.grow[c.role].star) || {};
  const hp = b.hp / (1 - (b.arm || 0)) / R.mid.hp, atk = b.atk / (b.cd || 1) / R.mid.atk, up = (k: number | undefined) => Math.pow(k || 1, (Math.max(1, stars) - 1) * R.starShare);
  const els = (R.element && R.element[c.element]) || 1, power = R.power[rarity] * Math.pow(hp * atk, R.own / 2) * els, lean = (R.role[c.role] || 1) * Math.pow(hp / atk, R.build / 2);
  const within = (v: number, [lo, hi]: [number, number]) => Math.max(lo, Math.min(hi, Math.round(v)));
  // the attack is a whole number: what the rounding gives or takes is made up in the health, so a card is worth what its band says (worth = hp x atk^atkWorth)
  const atkExact = R.atk * power / lean * up(grow.atk), atkWhole = within(atkExact, L.atk);
  return {
    uid: 0, kind: 'beast', id, hp: within(R.hp * power * lean * up(grow.hp) * Math.pow(atkExact / atkWhole, R.atkWorth), L.hp), atk: atkWhole, stars, rarity,
    el: c.element, way: (c.body && c.body.way) || 'walk', fx: fxOf(data, c, rarity), eggs: R.eggs[rarity],
  };
}
export function trickCard(data: GameData, id: string): Card | null {
  const t = data.duel.tricks[id];
  return t ? { uid: 0, kind: 'trick', id, eggs: t.eggs } : null;
}
const power = (c: Card) => (c.hp || 0) * (c.atk || 0);
const elOf = (data: GameData, id: string): string => (data.creatures[id] && data.creatures[id].element) || '';
/** The ids in order, those past `max` of one element left out (duel.deck.perElement). */
export function limitElements(data: GameData, ids: string[], max = data.duel.deck.perElement): string[] {
  const n: Record<string, number> = {};
  return ids.filter(id => { const el = elOf(data, id); n[el] = (n[el] || 0) + 1; return n[el] <= max; });
}
/** Does a list of beasts keep to duel.deck.perElement? */
export const elementsFit = (data: GameData, ids: string[]): boolean => limitElements(data, ids).length === ids.length;
/** `n` ids: the `first` ones, then the `more`, none twice, keeping to the element limit (if the limit leaves too few, the rest without it). */
export function pickBeasts(data: GameData, first: string[], more: string[], n: number): string[] {
  const all = [...first, ...more].filter((id, i, l) => l.indexOf(id) === i), picked = limitElements(data, all).slice(0, n);
  return picked.length >= n ? picked : [...picked, ...all.filter(id => !picked.includes(id))].slice(0, n);
}

let pool: { of: unknown; cards: { id: string; el: string; p: number }[] } | null = null;
/**
 * A deck list that keeps to duel.deck.perElement: a machine's deck (a home, a bot, a map node) made without the limit gives its weakest
 * beast of an element over it to the unused creature of another element that is nearest in strength (the same stars). Whole decks pass as they are.
 */
export function fitElements(data: GameData, list: DeckList): DeckList {
  const ids = list.beasts.map(b => (typeof b === 'string' ? b : b.id));
  if (elementsFit(data, ids)) return list;
  if (!pool || pool.of !== data.creatures) pool = { of: data.creatures, cards: Object.keys(data.creatures).map(id => beastCard(data, id)).filter((c): c is Card => !!c).map(c => ({ id: c.id, el: c.el || '', p: power(c) })).sort((a, b) => (a.id < b.id ? -1 : 1)) };
  const max = data.duel.deck.perElement, beasts = list.beasts.slice(), count: Record<string, number> = {};
  const card = (b: DeckList['beasts'][number]) => beastCard(data, typeof b === 'string' ? b : b.id, typeof b === 'string' ? 1 : b.stars || 1) as Card;
  for (const b of beasts) { const el = card(b).el || ''; count[el] = (count[el] || 0) + 1; }
  for (const el of Object.keys(count)) {
    while (count[el] > max) {
      const at = beasts.map((b, i) => ({ i, c: card(b) })).filter(x => x.c.el === el).sort((x, y) => power(x.c) - power(y.c))[0], used = new Set(beasts.map(b => (typeof b === 'string' ? b : b.id)));
      const near = pool.cards.filter(c => !used.has(c.id) && (count[c.el] || 0) < max && c.el !== el).sort((x, y) => Math.abs(x.p - power(at.c)) - Math.abs(y.p - power(at.c)))[0];
      if (!near) break;
      const old = beasts[at.i];
      beasts[at.i] = typeof old === 'string' ? near.id : { id: near.id, stars: old.stars };
      count[el]--; count[near.el] = (count[near.el] || 0) + 1;
    }
  }
  return { ...list, beasts };
}

/** Which element is over the limit in a deck (the first), or null: for the message. */
export function elementOver(data: GameData, ids: string[]): string | null {
  const n: Record<string, number> = {};
  for (const id of ids) { const el = elOf(data, id); n[el] = (n[el] || 0) + 1; if (n[el] > data.duel.deck.perElement) return el; }
  return null;
}
/** The cards of a deck list (unknown ids left out). */
export function deckCards(data: GameData, list: DeckList): Card[] {
  const beasts = list.beasts.map(b => (typeof b === 'string' ? beastCard(data, b) : beastCard(data, b.id, b.stars)));
  return [...beasts, ...list.tricks.map(id => trickCard(data, id))].filter((c): c is Card => !!c);
}
/** element → the element it beats (game-data spirits.elements). */
export function countersOf(data: GameData): Record<string, string> {
  return Object.fromEntries(Object.entries(data.spirits.elements).map(([el, e]) => [el, (e as { beats: string }).beats]));
}
