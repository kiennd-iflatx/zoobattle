/**
 * Đấu Linh Thú: the combos (game-data duel.combos, docs/nana/luat-bai.md "Gọi Thần Thú"): cards that belong together,
 * face up on one side, do something big, each once a match a side. Big ones (three beasts: element, group, ring) are charged
 * first and called by hand a turn later; small ones (pair, trick) fire at once (engine.ts). What makes one and what is near one: read by the engine,
 * the machines and the screen. What it does: engine.ts (`work`).
 */
import { beastCard, type GameData } from './cards.ts';
import type { Combo, DuelData } from './types.ts';

/** `slot`: where it lies (left to right); a card not laid yet has none. */
export type Beast = { id: string; el?: string; slot?: number };
const all = (data: DuelData) => (data.comboRules.on ? Object.entries(data.combos) : []);
const ids = (c: Combo): string[] => (Array.isArray(c.of) ? (c.of as (string | string[])[]).flat() : []);

export const isBig = (c: Combo): boolean => c.kind !== 'pair' && c.kind !== 'trick';
/** How many beasts make it. */
export const sizeOf = (c: Combo): number => (c.kind === 'trick' ? 1 : c.kind === 'pair' ? (c.of as string[][]).length : c.need || 3);
/** May this beast be one of them? */
export const counts = (c: Combo, b: Beast): boolean => (c.kind === 'element' ? b.el === c.of : c.kind === 'ring' ? (c.of as string[]).includes(b.el || '') : ids(c).includes(b.id));
/** Of these beasts the ones that go together in it, as many as there are (never more than it takes). A ring's lie left to right in the ring's order. */
export function partOf<T extends Beast>(c: Combo, beasts: T[]): T[] {
  const n = sizeOf(c);
  // one beast a place: a pair has its lists, a ring its runs of elements
  const places = c.kind === 'pair' ? [(c.of as string[][]).map(list => (b: Beast) => list.includes(b.id))]
    : c.kind === 'ring' ? (c.of as string[]).filter((_, i, ring) => i === 0 || ring.length > n).map((_, i, _r, ring = c.of as string[]) => Array.from({ length: n }, (_x, k) => (b: Beast) => b.el === ring[(i + k) % ring.length] && (b.slot === undefined || b.slot === k))) : null;
  if (!places) return beasts.filter(b => counts(c, b)).slice(0, n);
  return places.map(run => run.reduce<T[]>((have, fits) => { const b = beasts.find(x => !have.includes(x) && fits(x)); return b ? [...have, b] : have; }, []))
    .reduce((best, have) => (have.length > best.length ? have : best), []);
}
/** Has a side that fired these any of that size left? */
export const mayFire = (data: DuelData, called: string[], big: boolean): boolean =>
  called.filter(id => { const c = data.combos[id]; return !!c && isBig(c) === big; }).length < (big ? data.comboRules.big : data.comboRules.small);
/** The first combo of that size, not `called` yet, that these face-up beasts (and the `traps` lying by them) make, or null. */
export function comboOf<T extends Beast>(data: DuelData, beasts: T[], big: boolean, called: string[] = [], traps: string[] = []): { id: string; have: T[] } | null {
  if (!mayFire(data, called, big)) return null;
  for (const [id, c] of all(data)) {
    if ((c.kind === 'trick' && !traps.includes(c.trick || '')) || isBig(c) !== big || called.includes(id)) continue;
    const have = partOf(c, beasts);
    if (have.length >= sizeOf(c)) return { id, have };
  }
  return null;
}
/** The combos not `called` yet that `beast` next to these (and the `traps` lying there) would make. */
export const madeBy = (data: DuelData, beasts: Beast[], beast: Beast, called: string[] = [], traps: string[] = []): string[] => all(data).filter(([id, c]) => {
  if ((c.kind === 'trick' && !traps.includes(c.trick || '')) || called.includes(id) || !mayFire(data, called, isBig(c))) return false;
  const have = partOf(c, [beast, ...beasts]);
  return have.includes(beast) && have.length >= sizeOf(c);
}).map(([id]) => id);
/** The combos not `called` yet that this trick makes with one of these face-up beasts. */
export const trickCombos = (data: DuelData, trick: string, beasts: Beast[], called: string[] = []): string[] =>
  !mayFire(data, called, false) ? [] : all(data).filter(([id, c]) => c.kind === 'trick' && c.trick === trick && !called.includes(id) && beasts.some(b => counts(c, b))).map(([id]) => id);
/** The combos a card is in: a beast's, or (a trick) those it makes. */
export const combosWith = (data: DuelData, card: Beast & { kind?: string }): string[] =>
  all(data).filter(([, c]) => (card.kind === 'trick' ? c.kind === 'trick' && c.trick === card.id : counts(c, card))).map(([id]) => id);
/** How much of each combo a deck holds: [{ id, have, need }], the most complete first (a whole one before the others, then in their order); the ones it cannot make are left out. */
export function combosIn(data: DuelData, beasts: Beast[], tricks: string[]): { id: string; have: Beast[]; need: number }[] {
  return all(data).filter(([, c]) => c.kind !== 'trick' || tricks.includes(c.trick || ''))
    .map(([id, c]) => ({ id, have: partOf(c, beasts), need: sizeOf(c) })).filter(x => x.have.length >= x.need);
}

const FX: Record<string, (e: any) => boolean> = {
  hurt: e => e.share > 0 && e.share < 1 && !!e.who, heal: e => e.share > 0 && e.share <= 1 && !!e.who, boost: e => e.mult > 1 && e.mult <= 4 && !!e.who,
  tire: e => e.turns >= 1 && !!e.who, grow: e => e.hp >= 0 && e.atk >= 0 && e.hp + e.atk > 0 && !!e.who, safe: e => e.turns >= 1,
  egg: e => e.n >= 1, draw: e => e.n >= 1, hunts: e => e.n >= 1, save: e => e.n >= 1, steal: e => e.n >= 1, reveal: () => true,
};
/** How a combo looks (luat.md): a film of a sacred beast | two pictures clash | a herd runs over | one grows | the sky changes | the screen breaks | the cards join | a joke. */
export const STYLES = ['film', 'clash', 'herd', 'grow', 'sky', 'shatter', 'fuse', 'gag'];
const WHO = ['own', 'set', 'first', 'foes', 'foeBest', 'foeAny'];
export function checkCombos(data: GameData): string[] {
  const D = data.duel, bad: string[] = [];
  const X = D.comboRules;
  if (!X || typeof X.on !== 'boolean' || typeof X.charge !== 'boolean' || ![X.big, X.small].every(n => Number.isInteger(n) && n >= 0) || ![1, 2, 3].includes(X.breaks) || !X.films || !(X.films.bigPerTurn >= 1) || !['short', 'whole'].includes(X.films.again)) bad.push('duel.comboRules: { on, big, small, charge, breaks: 1..3, films: { bigPerTurn, again } }');
  for (const [id, c] of Object.entries(D.combos)) {
    const at = `duel.combos.${id}`, els = data.spirits.elements;
    if (!(sizeOf(c) >= 1 && sizeOf(c) <= D.slots)) bad.push(`${at}: 1..${D.slots} beasts`);
    if (c.kind === 'element' ? !els[c.of as string] : c.kind === 'ring' ? !Array.isArray(c.of) || c.of.length < 3 || (c.of as string[]).some(x => !els[x]) : !ids(c).length) bad.push(`${at}.of is not right for a ${c.kind}`);
    if (c.kind === 'group' || c.kind === 'pair' || c.kind === 'trick') for (const b of ids(c)) if (!beastCard(data, b)) bad.push(`${at}.of: unknown creature ${b}`);
    if (c.kind === 'group' && ids(c).length < sizeOf(c)) bad.push(`${at}.of: at least ${sizeOf(c)}`);
    if (c.kind === 'trick' && !D.tricks[c.trick || '']) bad.push(`${at}.trick: unknown trick ${c.trick}`);
    if (!Array.isArray(c.pic) || !c.pic.length || c.pic.some(p => !beastCard(data, p) && !D.tricks[p])) bad.push(`${at}.pic: cards`);
    if (!c.show || !STYLES.includes(c.show.style)) bad.push(`${at}.show: { style: ${STYLES.join(' | ')} }`);
    if (!Array.isArray(c.fx) || !c.fx.length) bad.push(`${at}.fx is empty`);
    for (const e of c.fx || []) if (!FX[e.op] || !FX[e.op](e) || (e.who && !WHO.includes(e.who))) bad.push(`${at}.fx: ${JSON.stringify(e)} is not right`);
  }
  return bad;
}
