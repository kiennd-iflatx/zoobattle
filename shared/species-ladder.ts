/**
 * Species ladder (game-data `ladder`): the rungs of one species and the rule that opens owning it.
 *
 *   met (Gặp) → friend (Kết thân) → own (Sở hữu) → quy (Quý: a precious animal in the Chuồng Quý)
 *
 * Owning a species in the Làng market needs friendship (zoo) OR the species' Dấu ấn (its box card) to reach
 * `ladder.own.need[rarity]`. Both sides read the same functions, so the Hồ sơ loài always agrees with the
 * server's gate. `view` is a plain snapshot of one player:
 *   { met: string[], ownable: string[], bestfriend: string[], friendship: {id: n}, cards: {id: {stars}},
 *     owned: {id: { world: n, pen: number[] }} }   (pen = the stars of each animal in the Chuồng Quý)
 * `ownable` is the sticky mark (a species once allowed stays allowed even after friendship decays) and also
 * carries what an older account could buy before the ladder existed (profile.js grandfather).
 * `data` is the whole game-data object.
 */
import { tx } from './text.ts';

export interface LadderNeed { friendship: number; marks: number }
export interface LadderView {
  met?: string[]; ownable?: string[]; bestfriend?: string[];
  friendship?: Record<string, number>;
  cards?: Record<string, { stars: number }>;
  owned?: Record<string, { world: number; pen: number[] }>;
}
export interface LadderData {
  species: Record<string, { name: string; rarity: string; zone?: string }>;
  ladder: { own: { need: Record<string, LadderNeed> } };
  exhibits?: Array<{ species?: string[] }>;
  zones?: Array<{ id: string; name: string }>;
  raid?: { species?: Record<string, unknown> };
  playerZoo?: { animalMarket?: Record<string, number> };
}
export interface OwnWhy { text: string; short?: string; need: LadderNeed | null; have: LadderNeed | null }
export interface Rungs { met: boolean; friend: boolean; own: boolean; quy: boolean; of: number; count: number }
export interface NextStep { rung: string; kind: 'walk' | 'feed' | 'box' | 'buy' | 'hatch' | 'info'; text: string; need?: LadderNeed; have?: LadderNeed; price?: number }

/** The species' friendship / marks needed to own it, or null for an unknown species. */
export function needOf(data: LadderData, id: string): LadderNeed | null {
  const sp = data.species[id];
  const need = sp && data.ladder.own.need[sp.rarity];
  return need ? { friendship: need.friendship, marks: need.marks } : null;
}

/** Whether the species has a pen in the public zoo (friendship can grow there). */
export function inZoo(data: LadderData, id: string): boolean {
  return (data.exhibits || []).some(e => (e.species || []).includes(id));
}

/** Whether the species is a world Red List one (a precious animal in the Chuồng Quý). */
export function isPrecious(data: LadderData, id: string): boolean {
  return !!(data.raid && data.raid.species && data.raid.species[id]);
}

const has = (list: string[] | undefined, id: string): boolean => Array.isArray(list) && list.includes(id);
const starsOf = (view: LadderView, id: string): number => Math.max(0, Math.floor((view.cards && view.cards[id] && view.cards[id].stars) || 0));
const friendOf = (view: LadderView, id: string): number => Math.max(0, Math.floor((view.friendship && view.friendship[id]) || 0));
const ownedOf = (view: LadderView, id: string): { world: number; pen: number[] } => (view.owned && view.owned[id]) || { world: 0, pen: [] };

/**
 * Why a species cannot be owned yet: null when it can, else { text, need, have } with the line to show.
 * "Kết thân 30 ở sở thú hoặc có Dấu ấn ★1".
 */
export function ownWhy(view: LadderView, id: string, data: LadderData): OwnWhy | null {
  const need = needOf(data, id);
  if (!need) return { text: tx('ladderNone'), need: null, have: null };
  const owned = ownedOf(view, id);
  const have = { friendship: friendOf(view, id), marks: starsOf(view, id) };
  if (has(view.ownable, id) || owned.world > 0 || owned.pen.length > 0) return null;
  if (have.friendship >= need.friendship || have.marks >= need.marks) return null;
  const name = data.species[id].name;
  const where = inZoo(data, id) ? tx('ladderInZoo') : tx('ladderOtherWorld');
  return {
    text: tx('ladderWhy', { friend: need.friendship, name, where, haveFriend: have.friendship, marks: need.marks, haveMarks: have.marks }),
    short: tx('ladderShort', { friend: need.friendship, where, marks: need.marks }),
    need, have,
  };
}

/** The rungs a species has reached (booleans), `count` of them and `of` how many this species has. */
export function rungsOf(view: LadderView, id: string, data: LadderData): Rungs {
  const owned = ownedOf(view, id);
  const ownedAny = owned.world > 0 || owned.pen.length > 0;
  const precious = isPrecious(data, id);
  const met = has(view.met, id) || starsOf(view, id) > 0 || has(view.bestfriend, id) || ownedAny;
  const friend = ownedAny || ownWhy(view, id, data) === null || has(view.bestfriend, id);
  const quy = precious && owned.pen.length > 0;
  const r = { met, friend: met && friend, own: ownedAny, quy, of: precious ? 4 : 3, count: 0 };
  r.count = (r.met ? 1 : 0) + (r.friend ? 1 : 0) + (r.own ? 1 : 0) + (r.quy ? 1 : 0);
  return r;
}

/**
 * The one next thing to do for a species, or null when every rung is reached.
 * kind: 'walk' (go to its pen) | 'feed' (befriend it at the pen) | 'box' (open boxes for its Dấu ấn) |
 *       'buy' (the Chợ thú) | 'hatch' (Chợ Trứng / Chuồng Quý) | 'info' (a line only, no button).
 */
export function nextStep(view: LadderView, id: string, data: LadderData): NextStep | null {
  const sp = data.species[id];
  if (!sp) return null;
  const rungs = rungsOf(view, id, data);
  const zone = (data.zones || []).find(z => z.id === sp.zone);
  const zoo = inZoo(data, id);
  const market = !!(data.playerZoo && data.playerZoo.animalMarket && id in data.playerZoo.animalMarket);
  const precious = isPrecious(data, id);
  if (!rungs.met) {
    return zoo
      ? { rung: 'met', kind: 'walk', text: tx('nextWalk', { name: sp.name, zone: zone ? zone.name : sp.zone }) }
      : { rung: 'met', kind: 'box', text: tx('nextMeetBox', { name: sp.name }) };
  }
  if (!rungs.friend) {
    const why = ownWhy(view, id, data) as OwnWhy & { need: LadderNeed; have: LadderNeed };
    return zoo
      ? { rung: 'friend', kind: 'feed', text: tx('nextFeed', { name: sp.name, have: why.have.friendship, need: why.need.friendship }), need: why.need, have: why.have }
      : { rung: 'friend', kind: 'box', text: tx('nextMarks', { marks: why.need.marks, name: sp.name, have: why.have.marks }), need: why.need, have: why.have };
  }
  if (!rungs.own) {
    if (market) return { rung: 'own', kind: 'buy', text: tx('nextBuy', { name: sp.name }), price: (data.playerZoo as { animalMarket: Record<string, number> }).animalMarket[id] };
    if (precious) return { rung: 'own', kind: 'hatch', text: tx('nextHatch', { name: sp.name }) };
    return { rung: 'own', kind: 'info', text: tx('nextInfo', { name: sp.name }) };
  }
  if (precious && !rungs.quy) return { rung: 'quy', kind: 'hatch', text: tx('nextQuy', { name: sp.name }) };
  return null;
}

/** Startup check of game-data `ladder` (server only): a string per problem, none when the data is fine. */
export function checkLadder(data: any): string[] {
  const out: string[] = [];
  const L = data.ladder;
  if (!L || !L.own || !L.own.need) return ['ladder.own.need is missing'];
  for (const sp of Object.values<any>(data.species)) {
    const n = L.own.need[sp.rarity];
    if (!n) out.push(`ladder.own.need.${sp.rarity} is missing`);
  }
  const max = data.friendship && data.friendship.max;
  for (const [r, n] of Object.entries<any>(L.own.need)) {
    if (!Number.isInteger(n.friendship) || n.friendship < 1 || (max && n.friendship > max)) out.push(`ladder.own.need.${r}.friendship must be 1..${max}`);
    if (!Number.isInteger(n.marks) || n.marks < 1 || n.marks > 5) out.push(`ladder.own.need.${r}.marks must be 1..5`);
  }
  const cap = L.friendship && L.friendship.dailyPerSpecies;
  if (cap != null && (!Number.isInteger(cap) || cap < 1)) out.push('ladder.friendship.dailyPerSpecies must be a whole number >= 1 (or absent)');
  return [...new Set(out)];
}

/** Every rung of every species: { done, total } for the "Sổ Loài n/m" count. */
export function ladderTotals(view: LadderView, data: LadderData): { done: number; total: number } {
  let done = 0, total = 0;
  for (const id of Object.keys(data.species)) {
    const r = rungsOf(view, id, data);
    done += r.count; total += r.of;
  }
  return { done, total };
}
