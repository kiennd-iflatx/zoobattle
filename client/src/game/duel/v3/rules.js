/**
 * Card rules v3, as pure rules for the show (game-data `duelStage`, read by v3/*.js): which events are the new ones, how long a
 * scene may run (the budget), the climb of the chain's multiplier, what the preview says, what a graphics level draws.
 * No drawing here: the tests read it.
 */

/** @returns {string} the clip name of an event: its `e`, else its `t` (the contract's spelling); `draw` with no card is the match's draw ('tie'; `draw` is also the card drawn) */
export function kindOf(ev) {
  const k = ev.e || ev.t;
  return k === 'draw' && !ev.card ? 'tie' : k;
}
/** Every event with its `e` set (the show plays by `e`), in place. */
export function named(events) {
  for (const ev of events) if (ev && (ev.e || ev.t)) ev.e = kindOf(ev);
  return events;
}

/* ── The budget of the scenes ──────────────────────── */
/**
 * One match's scenes: in a turn at most one lasts the "long" time or more (`sceneMs`), one seen before in this match plays at
 * `again` of its length, and all of them together stay near `matchMs` (past it, a scene shrinks to `quick`).
 */
export class Budget {
  constructor(B) { this.B = B; this.reset(); }
  reset() { this.seen = new Set(); this.turn = -1; this.long = 0; this.total = 0; }
  /** A new turn begins. */
  newTurn(turn) { if (turn !== this.turn) { this.turn = turn; this.long = 0; } }
  /** What a scene of `key` that would run `ms` runs. Call once per scene. */
  ask(key, ms) {
    const B = this.B;
    let out = ms * (this.seen.has(key) ? B.again : 1);
    if (this.total + out > B.matchMs) out *= B.quick;
    if (out >= B.sceneMs) {
      if (this.long >= 1) out = Math.min(out, B.sceneMs * 0.9) * (ms >= B.sceneMs * 1.5 ? 0.75 : 1);
      else this.long++;
    }
    this.seen.add(key);
    this.total += out;
    return Math.round(out);
  }
  /** Time a scene of another kind (a fight's shows) took, so that the whole counts. */
  add(ms) { this.total += ms; }
}

/* ── The chain's multiplier ────────────────────────── */
/** The steps ×1 → … → `mult` along `ladder` (the multiplier at each hop), at most one per hop: [1, 1.5, 2] for ×2 with 3 hops. */
export function climb(ladder, mult, hops) {
  const top = Math.min(mult, ladder[ladder.length - 1]), rungs = ladder.filter(x => x <= top + 1e-9);
  if (!rungs.length) return Array.from({ length: hops }, () => 1);
  return Array.from({ length: hops }, (_, i) => rungs[Math.min(rungs.length - 1, hops <= 1 ? rungs.length - 1 : Math.round(i * (rungs.length - 1) / Math.max(1, hops - 1)))]);
}
/** The note of a step in semitones above the first (a major scale up: each step higher). */
export const noteOf = n => [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, Math.max(0, n))];
/** How hot the digits burn at a multiplier: 0 none, 1 flame, 2 big flame (the cap). */
export const fireOf = (D, mult) => (mult >= D.ladder[D.ladder.length - 1] ? 2 : mult >= D.fireFrom ? 1 : 0);
/** The multiplier as the text shows it, in the language's own marks: ×1, ×1.5 (×1,5), ×2. */
export const multText = (mult, locale = 'en') => `×${mult.toLocaleString(locale, { maximumFractionDigits: 1 })}`;
/** The shake of hop `i` of `n`: it grows along the list. */
export const shakeAt = (list, i, n) => list[Math.min(list.length - 1, Math.floor(i * list.length / Math.max(1, n)))];

/* ── The preview ───────────────────────────────────── */
/**
 * What the small panel near a target says. `p` = previewHunt's answer ({ result, hpLeftPct, chain: { possible, overkill, mult }, grit }) or null (face down).
 * @returns {{ head: { key: string, params?: object, tone: string }, lines: Array<{ key: string, params?: object }> }}
 */
export function previewWords(p) {
  if (!p || p.result === 'unknown') return { head: { key: 'duel.pvUnknown', tone: 'hid' }, lines: [] };
  const head = p.result === 'win' ? { key: 'duel.pvWin', params: { pct: Math.round(p.hpLeftPct || 0) }, tone: 'win' } : p.result === 'close' ? { key: 'duel.pvClose', tone: 'close' } : { key: 'duel.pvLose', tone: 'lose' };
  const lines = [];
  if (p.chain && p.chain.possible) lines.push({ key: 'duel.pvChainMult', params: { mult: p.chain.mult } });
  if (p.grit) lines.push({ key: 'duel.pvGrit' });
  return { head, lines };
}

/* ── What a graphics level draws ───────────────────── */
/**
 * High: everything. Medium: fewer particles, the camera still follows, a smaller shake. Low: text + numbers + sound only (no
 * particles, no camera work, no moving light); `calm` (the reduce-motion setting): no shake, no slow flicker, no camera work.
 * @param {'low'|'medium'|'high'} level
 */
export function planOf(level, calm = false) {
  const low = level === 'low', mid = level === 'medium';
  return {
    fx: low ? 0 : mid ? 0.55 : 1,
    camera: !low && !calm,
    shake: low || calm ? 0 : mid ? 0.7 : 1,
    tween: !low && !calm,       // the light changes over time (else at once)
    vignette: !low,
    pulse: !low && !calm,       // the heartbeat's pulse, flames that flicker
    confetti: low || calm ? 0 : mid ? 0.5 : 1,
  };
}

/** The pattern for navigator.vibrate (ms), or null when this kind does not buzz. */
export const vibeOf = (V, kind) => (V[kind] === undefined ? null : V[kind]);
