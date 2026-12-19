/**
 * The lesson (game-data duel.lesson): a player's first match, at one home, with two decks that never change and a machine
 * that does as it is told. The rules are the game's own; `rules` only shortens it. What the screen teaches, and when, is the
 * client's (game/duel/lesson-steps.js): nothing here knows it.
 */
import { legal } from './engine.ts';
import { beastCard, deckCards, type GameData } from './cards.ts';
import type { Action, Card, DuelData, Script, Side, State, Unit } from './types.ts';

/** The numbers the lesson is played with: the game's, some of them its own. */
export function lessonRules(data: DuelData, linh: string | null = null): DuelData {
  const out = { ...data } as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(data.lesson.rules)) out[k] = v && typeof v === 'object' ? { ...(out[k] as object), ...v } : v;
  const L = data.lesson.linh;
  if (linh && L) out.perks = { ...data.perks, of: { ...data.perks.of, [linh]: L.perk } }; // (its one small thing, shown once)
  return out as unknown as DuelData;
}
/** The lesson's own deck, with the player's first Linh Thú in it (game-data duel.lesson.linh: its place, the eggs it costs, its stronger body); no Linh Thú: as it is. */
export function lessonMine(data: GameData, linh: string | null = null): Card[] {
  const L = data.duel.lesson, K = L.linh, list = L.mine;
  if (!linh || !K || !beastCard(data, linh)) return deckCards(data, list);
  const beasts = list.beasts.map((b, i) => (i === K.slot ? linh : b));
  return deckCards(data, { ...list, beasts }).map(c => (c.id === linh ? { ...c, eggs: K.eggs, hp: Math.round((c.hp || 0) * K.hp) } : c));
}

/** The told machine's next action ('end' when there is nothing left to do). */
export function scripted(state: State, side: Side, script: Script): Action {
  const acts = legal(state, side), mine = state.players[side].slots, theirs = state.players[side === 0 ? 1 : 0].slots;
  const prey = (u: Unit | null) => !!u && u.kind === 'trick' && state.data.tricks[u.id].kind === script.hunts;
  const hunt = acts.find(a => a.do === 'hunt' && a.to >= 0 && prey(theirs[a.to]));
  if (hunt) return hunt;
  if (mine.filter(Boolean).length < script.keep) { const play = acts.find(a => a.do === 'play' && a.up); if (play) return play; }
  return { do: 'end' };
}

export function checkLesson(data: GameData): string[] {
  const D = data.duel, L = D.lesson, bad: string[] = [];
  if (!L) return ['duel.lesson: missing'];
  if (!D.homes || !D.homes.list[L.home]) bad.push(`duel.lesson.home: unknown home ${L.home}`);
  if (!Number.isInteger(L.seed)) bad.push('duel.lesson.seed: a whole number');
  for (const k of Object.keys(L.rules || {})) if ((D as unknown as Record<string, unknown>)[k] === undefined) bad.push(`duel.lesson.rules: unknown ${k}`);
  for (const k of ['mine', 'foe'] as const) {
    for (const b of L[k].beasts) { const id = typeof b === 'string' ? b : b.id; if (!beastCard(data, id)) bad.push(`duel.lesson.${k}: unknown creature ${id}`); }
    for (const t of L[k].tricks) if (!D.tricks[t]) bad.push(`duel.lesson.${k}: unknown trick ${t}`);
  }
  const T = L.table;
  if (!T || !beastCard(data, T.fallback) || !T.hand.every(id => D.tricks[id] || beastCard(data, id)) || !T.foeHand.every(b => beastCard(data, b.id))) bad.push('duel.lesson.table: { fallback, hand, foeHand } of known cards');
  if (!L.machine || !(L.machine.keep >= 1 && L.machine.keep <= D.slots) || !Object.values(D.tricks).some(t => t.kind === L.machine.hunts)) bad.push('duel.lesson.machine: { keep, hunts }');
  return bad;
}
