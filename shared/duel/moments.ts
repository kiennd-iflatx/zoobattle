/**
 * Xu Trong Trận: the good moments of a hunt (a beast carried, a fight won, a chain hop, a foe in my trap, a combo, the finishing
 * carry) counted from the engine's OWN events, what they pay (game-data rewards.duel.moments), and the match's highlights (1-3
 * feats seen from the same events, each a bonus: rewards.duel.highlights). One pure counter for both sides: the server tallies every
 * event it plays and pays once at the end; the client tallies the events it shows, so the coins that pop and the counter on the plate
 * are the number the server pays (before the soft daily share). The highlights' tests of the hunt map's star goals are `GOALS` (map.ts).
 */
import type { Event, Side } from './types.ts';
import { GOALS } from './map.ts';

export const MOMENT_KINDS = ['carry', 'fight', 'hop', 'trap', 'combo', 'big', 'finisher'] as const;
export type MomentKind = typeof MOMENT_KINDS[number];
export type MomentCounts = Record<MomentKind, number>;
export interface MomentRules { cap: number; pay: Record<MomentKind, number> }
/** One highlight of game-data rewards.duel.highlights.list: `when` = the outcomes it is for; `goal` = a hunt-map star goal reused as its test (with its own numbers here). */
export interface HighlightRow { coins: number; when: 'win' | 'lose' | 'any'; goal?: string; [num: string]: unknown }
export interface HighlightRules { max: number; cap: number; list: Record<string, HighlightRow> }

export const momentsFresh = (): MomentCounts => ({ carry: 0, fight: 0, hop: 0, trap: 0, combo: 0, big: 0, finisher: 0 });

/** The moments one event is for `side` ([] when nothing of this side's). A drawn clinch has no winner, so no fight is won. */
export function momentsOf(e: Event, side: Side): [MomentKind, number][] {
  if (e.e === 'carry') return e.side === side ? [['carry', 1]] : [];
  if (e.e === 'fight') { const won = (e as { loser?: number }).loser === 0 ? 1 - (e.side as number) : e.side; return !(e as { draw?: boolean }).draw && won === side ? [['fight', 1]] : []; }
  if (e.e === 'chain') return e.side === side ? [['hop', ((e as { hops?: unknown[] }).hops || []).length]] : [];
  if (e.e === 'trap') return e.side === side ? [['trap', 1]] : []; // (`side` of a trap event = the one whose trap it was)
  if (e.e === 'combo') return e.side === side ? [[(e as { big?: boolean }).big ? 'big' : 'combo', 1]] : [];
  if (e.e === 'finisher') return e.side === side ? [['finisher', 1]] : [];
  return [];
}

/** What a match has shown so far, for `side`: the moments' counts and what the highlights need to remember. */
export interface MatchTally {
  counts: MomentCounts;
  mine: number; foe: number; trail: number; /** most carried by the foe ahead of me at any time */
  lead: number; /** most carried by me ahead of the foe at any time */
  turn: number; now: number; best: number; /** most carries of mine in one turn */
  hopMax: number; underdog: number; lastCarryChain: boolean;
}
export const tallyFresh = (): MatchTally => ({ counts: momentsFresh(), mine: 0, foe: 0, trail: 0, lead: 0, turn: 0, now: 0, best: 0, hopMax: 0, underdog: 0, lastCarryChain: false });

/** Add `events` (in order) to the tally of `side`. @param gap a beast beating one with this many more eggs is an underdog's win */
export function tallyMatch(events: Event[], side: Side, into: MatchTally = tallyFresh(), gap = 2): MatchTally {
  for (const e of events) {
    for (const [k, n] of momentsOf(e, side)) into.counts[k] += n;
    if (e.e === 'turn') into.now = 0;
    else if (e.e === 'carry') {
      if (e.side === side) { into.mine++; into.now++; into.best = Math.max(into.best, into.now); into.lastCarryChain = !!(e as { chain?: boolean }).chain; } else into.foe++;
      into.trail = Math.max(into.trail, into.foe - into.mine); into.lead = Math.max(into.lead, into.mine - into.foe);
    } else if (e.e === 'chain' && e.side === side) into.hopMax = Math.max(into.hopMax, ((e as { hops?: unknown[] }).hops || []).length);
    else if (e.e === 'fight' && !(e as { draw?: boolean }).draw) {
      const f = e as unknown as { a: { side: Side; card: { eggs?: number } }; b: { card: { eggs?: number } }; loser: number };
      const won = f.loser === 0 ? 1 - (e.side as number) : (e.side as number), mineIs = f.a.side === side ? f.a : f.b, theirs = mineIs === f.a ? f.b : f.a;
      if (won === side && (theirs.card.eggs || 0) - (mineIs.card.eggs || 0) >= gap) into.underdog++;
    }
  }
  return into;
}
/** The tally of a whole event list (tests, the sim). */

/** What the counts pay: `raw` (every moment) and `coins` (at most the match's cap); `by` = raw coins per kind. */
export function momentCoins(counts: MomentCounts, rules: MomentRules): { raw: number; coins: number; by: MomentCounts } {
  const by = momentsFresh();
  let raw = 0;
  for (const k of MOMENT_KINDS) { by[k] = counts[k] * rules.pay[k]; raw += by[k]; }
  return { raw, coins: Math.min(rules.cap, raw), by };
}

/** A part after the day's share, a whole thousand (never below 1K for a positive part: the floor of the soft rule keeps it above zero). */
export const shareWhole = (n: number, mult: number): number => (n > 0 ? Math.max(1000, Math.round((n * mult) / 1000) * 1000) : 0);
/** What the moments of a match have paid so far at the day's share `mult`: the number the plate counts, the server pays, `full` = the match's cap is reached. */
export function momentPaid(counts: MomentCounts, rules: MomentRules, mult: number): { coins: number; full: boolean } {
  const m = momentCoins(counts, rules);
  return { coins: shareWhole(m.coins, mult), full: m.raw >= rules.cap };
}

/** The match as the highlights see it (the hunt-map goals' MapResult, plus what only a highlight asks). */
export interface HighlightFacts { won: boolean; draw?: boolean; turn: number; lost: number; called: string[]; trapped: number; carried: string[] }
const CHECKS: Record<string, (t: MatchTally, f: HighlightFacts, row: HighlightRow) => boolean> = {
  double: (t, _f, r) => t.best >= (r.n as number), // that many of the foe's beasts carried in one turn
  comeback: (t, _f, r) => t.trail >= (r.behind as number), // won after the foe was this many carries ahead
  hops: (t, _f, r) => t.hopMax >= (r.n as number), // one chain of at least that many hops
  chainFinish: t => t.lastCarryChain && t.counts.finisher > 0, // the carry that won came out of a chain
  underdog: t => t.underdog > 0, // a beast with far fewer eggs beat a dearer one
  ledLost: (t, f, r) => !f.won && !f.draw && t.lead > 0 && t.foe - t.mine === (r.short as number), // led at some point, lost by this many carries
};
/** Whether a highlight row has a test (its hunt-map goal, or one of its own by id): the start-up check. */
export const highlightKnown = (id: string, row: HighlightRow): boolean => (row.goal ? !!GOALS[row.goal] : !!CHECKS[id]);
/** Which highlights the match earned, best first (at most `max`), with their coins (before the cap and the day's share). */
export function highlightsOf(t: MatchTally, f: HighlightFacts, rules: HighlightRules): { id: string; coins: number }[] {
  const got: { id: string; coins: number }[] = [];
  for (const [id, row] of Object.entries(rules.list)) {
    if ((row.when === 'win' && !f.won) || (row.when === 'lose' && f.won)) continue;
    const goal = row.goal ? GOALS[row.goal] : null, ok = goal ? goal(f, row, null as never) : CHECKS[id] ? CHECKS[id](t, f, row) : false;
    if (ok) got.push({ id, coins: row.coins });
  }
  return got.sort((a, b) => b.coins - a.coins).slice(0, rules.max);
}
/** The highlights' pay, capped. */
export const highlightCoins = (list: { coins: number }[], rules: HighlightRules): number => Math.min(rules.cap, list.reduce((n, h) => n + h.coins, 0));
