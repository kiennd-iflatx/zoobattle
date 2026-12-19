/**
 * Đấu Linh Thú, the rules (docs/nana/luat-bai.md): pure, seeded, no clock and no I/O. Numbers: game-data `duel`.
 *
 *   create(data, decks, seed, first?)   → { state, events }   a new match (decks: two lists of cards, cards.ts)
 *   legal(state, side)                  → Action[]            what that side may do now
 *   apply(state, side, action)          → Event[] | null      do it (null = not allowed); the state changes in place
 *   viewFor(state, side)                what that side may know; eventsFor(events, side) the same for a list of events
 *   duelOf(state, a, b)                 → Fight               a fight of two units worked out (apply and the machines use it)
 *
 * Everything that happens is an event of ONE list; the screen plays events and works nothing out:
 *   start {slots, turns, carry, deck: [n, n]} · turn {turn, left} · eggs {now, got: [{from: 'turn'|'lost'|'trick'|'second'|'full'}, {slot}], why}
 *   draw {card} · play {slot, up, card, now} · turnup {slot, card} · bare {slot, card} (the last turns: a trap shows)
 *   use {on: {side, slot} (slot -1: the foe itself), card, now, fx: [...]} · peek {on, card}
 *   hunt {from, to} · reveal {slot, card, why} · trap {slot, card, foe: {side, slot}, fx: [...], guard?}
 *   (fx of a trick: hurt / heal {was, hp} · boost {mult} · steal {n, now, foe} · shield · reflect {was, hp, shield?: swallowed} · recall: the beast is in its owner's hand again)
 *   rob {from, n, now, foe}: the foe's board is bare and no beast is left to take: `n` eggs are taken (now / foe: what each side has left)
 *   raid {from, card, deck: n|null}: the foe's board is bare, a beast of its hand (or the top of its deck: `deck` = what is left of it) is carried off; a `carry` (slot -1) follows
 *   fight {a: {side, slot, card, hp}, b: {…}, lead: 0 (a) | 1 (b) strikes first, first: 'hunter' | 'ambush' (a face-down prey flips and strikes first) | 'lower' | 'second' (the clinch), blows, loser: 0 (a) | 1 (b), counter: 0|1|null} · carry {card, slot, count} · hurt {slot, hp}
 *   act {act: 1|2|3} (Dạo đầu, Giao tranh, Giờ Định Đoạt: at the start of the match and of each) · mult {value, sources: ['act'|'combo'|'summon'|'drum']} (the blast multiplier of the turn changed)
 *   chain {from: {side, slot}, over, mult, hops: [{side, slot, dmg, result: 'kill'|'scorch'|'blocked'|'trap', blocker?: 'facedown'|'trap'|'shield'|'mirror'|'bell', carried}]} (the surplus of a killing blow spills to the right, duel.chain)
 *   carryCap {side, left: 0, cap} (the side has carried its most for this turn: the beast stays at 1 HP) · oneMore {side} (4 carried) · finisher {side} (the capture that wins) · hatch {side, now} (3 eggs, one card)
 *   clinch {side} (the tie-break duel; side strikes first) · tie {} (the match is a draw: nobody wins; `win` follows with why 'draw')
 *   combo {id, slots, beast, fx: [...]} cards that belong together (duel.combos; fx: {op, on?: {side, slot}, …}; a trick's: slots of its beast, trick; spent: the slot of a trap that made it)
 *   charge {id, slots, ready} a big one is held (ready: it may be called now) · uncharge {id} it broke
 *   perk {side, slot, card, kind, fx: [...]} a Linh Thú's skill blow landed: its one small thing (duel.perks) · grit {side, slot, card} a fed Linh Thú knocked out stays at 1 HP (its `fight` has grit: true: no carry)
 *   saved {card, count} a beast caught comes back to its owner's hand (count: what the foe has left) · showdown {} · win {why: 'carry'|'more'|'showdown'|'left'|'draw', count: [n, n]} (side null: a draw)
 *   swing {kind: 'ambush'|'summon'|'turnaround'|'last', turn, side} a moment the match turned on (data only, for the screen to draw; the side it favours)
 *   overtime {turns, count} the turns were over and the carried counts are level (duel.overtime): each side plays `turns` more
 */
import { comboOf, counts, isBig, trickCombos } from './combos.ts';
import type { Action, Blow, Card, Charge, DuelData, Effect, Event, Hidden, Player, Side, State, Unit } from './types.ts';

const other = (s: Side): Side => (s === 0 ? 1 : 0);

/** A number in [0, 1) from the state's own seed (mulberry32). */
function roll(state: State): number {
  state.rnd = (state.rnd + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rnd ^ (state.rnd >>> 15), 1 | state.rnd);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** The same generator as a function (the machines' dice). */
export function dice(seed: number): () => number {
  const s = { rnd: seed | 0 } as State;
  return () => roll(s);
}
function shuffle<T>(state: State, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(roll(state) * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

/* ── A fight ─────────────────────────────────────────────── */
export interface Fight { blows: Blow[]; loser: 0 | 1; counter: 0 | 1 | null; hp: [number, number]; /** what their shields have left */ shield: number[] }
type Fighter = Pick<Unit, 'atk' | 'el' | 'hp' | 'hpNow' | 'boost' | 'shield'>;
/** `a` hunts `b`: blow for blow, `lead` (0 = a) first, until one is out. No dice in it: what the cards say is what happens. */
export function duelOf(state: Pick<State, 'data' | 'rules'>, a: Fighter, b: Fighter, lead: 0 | 1 = 0): Fight {
  const F = state.data.fight, beats = state.rules.counters, both = [a, b], hp: [number, number] = [a.hpNow, b.hpNow], n = [0, 0], blows: Blow[] = [], shield = [a.shield || 0, b.shield || 0];
  const over = (x: Fighter, y: Fighter) => !!x.el && beats[x.el] === y.el;
  const counter: 0 | 1 | null = over(a, b) ? 0 : over(b, a) ? 1 : null;
  for (let i = 0; i < F.maxBlows && hp[0] > 0 && hp[1] > 0; i++) {
    const by = ((i + lead) % 2) as 0 | 1, foe = (1 - by) as 0 | 1, skill = ++n[by] % F.skillEvery === 0;
    if (shield[foe] > 0) { shield[foe]--; blows.push({ by, dmg: 0, hp: hp[foe], skill, counter: counter === by, shield: true }); continue; }
    const dmg = Math.max(1, Math.round((both[by].atk || 0) * (both[by].boost || 1) * (counter === by ? 1 + F.counter : 1) * (skill ? F.skillPower : 1) * (i === 0 && lead === 1 ? F.ambushBlow : 1))), was = hp[foe]; // (the ambusher's first blow: duel.fight.ambushBlow)
    hp[foe] = Math.max(0, hp[foe] - dmg);
    blows.push({ by, dmg, hp: hp[foe], skill, counter: counter === by, ...(hp[foe] <= 0 ? { over: dmg - was } : {}) });
  }
  const loser: 0 | 1 = hp[0] <= 0 ? 0 : hp[1] <= 0 ? 1 : hp[0] / (a.hp || 1) <= hp[1] / (b.hp || 1) ? 0 : 1;
  return { blows, loser, counter, hp, shield };
}

/* ── A match ─────────────────────────────────────────────── */
export function create(data: DuelData, counters: Record<string, string>, decks: [Card[], Card[]], seed: number, first?: Side): { state: State; events: Event[] } {
  const state: State = { rnd: seed | 0, half: 0, turn: 1, side: 0, start: 0, extra: 0, act: 0, gained: [0, 0], hatched: 0, fired: false, mult: 1, summoned: null, hunts: 0, over: false, winner: null, rules: { counters }, data, players: [] as unknown as [Player, Player] };
  for (const d of decks) state.players.push({ deck: shuffle(state, d.map(c => ({ ...c }))), hand: [], slots: Array.from({ length: data.slots }, () => null), eggs: 0, carried: [], called: [], charge: null, fresh: false, safe: 0, safeBy: '', spare: 0, placed: 0, perks: 0, waste: 0 });
  let uid = 0;
  if (data.handBeasts > 0) for (const p of state.players) fixHand(p.deck, data.hand, data.handBeasts);
  for (const p of state.players) for (const c of p.deck) c.uid = ++uid; // after the shuffle: a uid tells nothing
  state.side = state.start = first === undefined ? (roll(state) < 0.5 ? 0 : 1) : first;
  const out: Event[] = [{ e: 'start', side: state.side, slots: data.slots, turns: data.turns, carry: data.carry, deck: state.players.map(p => p.deck.length) }];
  for (let i = 0; i < data.hand; i++) for (const s of [state.side, other(state.side)]) draw(state, s, out);
  if (data.eggs.second) addEggs(state, other(state.side), [{ from: 'second', n: data.eggs.second }], out);
  startTurn(state, out);
  return { state, events: out };
}

/** The opening hand (the top `hand` cards of the deck) holds at least `min` beasts: a trick up there swaps places with a beast further down (duel.handBeasts). */
function fixHand(deck: Card[], hand: number, min: number) {
  const top = () => deck.slice(0, hand);
  while (top().filter(c => c.kind === 'beast').length < min) {
    const t = top().map(c => c.kind).lastIndexOf('trick'), b = deck.findIndex((c, i) => i >= hand && c.kind === 'beast');
    if (t < 0 || b < 0) return;
    [deck[t], deck[b]] = [deck[b], deck[t]];
  }
}
function draw(state: State, side: Side, out: Event[]) {
  const p = state.players[side];
  if (!p.deck.length || p.hand.length >= state.data.handMax) return;
  const card = p.deck.shift() as Card;
  p.hand.push(card);
  out.push({ e: 'draw', side, card: { ...card }, secret: side, left: p.deck.length });
}
function addEggs(state: State, side: Side, got: { from?: string; slot?: number; n: number }[], out: Event[]) {
  const p = state.players[side], n = got.reduce((a, g) => a + g.n, 0), before = p.eggs;
  p.eggs = Math.max(0, Math.min(state.data.eggs.hold, p.eggs + n));
  p.waste += Math.max(0, before + n - state.data.eggs.hold);
  if (p.eggs !== before) out.push({ e: 'eggs', side, now: p.eggs, got });
}
const turnsLeft = (state: State) => state.data.turns + state.extra - state.turn + 1;
/** The act of the match (1 Dạo đầu, 2 Giao tranh, 3 Giờ Định Đoạt: the last duel.revealTurns turns and the overtime), from the turn alone. */
export const actOf = (state: Pick<State, 'data' | 'turn' | 'extra'>): 1 | 2 | 3 =>
  state.data.turns + state.extra - state.turn + 1 <= state.data.revealTurns ? 3 : state.turn >= state.data.hunt.bareFrom ? 2 : 1;
/** The most beasts a side may carry off in the turn (every source), and what one chain may add. */
const capOf = (state: State) => state.data.acts.carryMax[actOf(state) - 1];
/** The act begins: every trap laid before it lies open (a trap laid in it stays face down). */
function openTraps(state: State, out: Event[]) {
  for (const side of [0, 1] as Side[]) state.players[side].slots.forEach((u, slot) => { if (u && u.kind === 'trick' && !u.up) { u.up = u.seen = true; out.push({ e: 'bare', side, slot, card: { ...u } }); } });
}
/** The blast multiplier of a chain now: it starts at duel.chain.start, a step for each source (a combo fired this turn, a Thần Thú called, a drum on the hunter), the act's bonus; at most duel.chain.max. */
export function multOf(state: State, hunter?: Unit | null): { value: number; sources: string[] } {
  const C = state.data.chain, side = state.side, sources: string[] = [];
  let value = C.start;
  const bonus = state.data.acts.multPlus[actOf(state) - 1];
  if (bonus > 0) { sources.push('act'); value += bonus; }
  if (state.fired) { sources.push('combo'); value += C.step; }
  if (state.summoned === side) { sources.push('summon'); value += C.step; }
  const drum = hunter ? hunter.boostBy === 'drum' && hunter.boost > 1 : state.players[side].slots.some(u => !!u && u.boostBy === 'drum' && u.boost > 1);
  if (drum) { sources.push('drum'); value += C.step; }
  return { value: Math.min(C.max, value), sources };
}
/** Tell the screen the turn's multiplier when it changed. */
function announce(state: State, out: Event[], hunter?: Unit | null): number {
  const m = multOf(state, hunter);
  if (m.value !== state.mult) { state.mult = m.value; out.push({ e: 'mult', side: state.side, value: m.value, sources: m.sources }); }
  return m.value;
}
/** A capture is milestoned: one more to win, or the winning one. */
function milestones(state: State, side: Side, out: Event[]) {
  const n = state.players[side].carried.length;
  if (n === state.data.carry - 1) out.push({ e: 'oneMore', side });
  else if (n >= state.data.carry) out.push({ e: 'finisher', side });
}
function startTurn(state: State, out: Event[]) {
  const { side, data } = state, p = state.players[side], E = data.eggs;
  state.hunts = 0; state.summoned = null; state.hatched = 0; state.fired = false; state.gained = [0, 0]; state.mult = 1;
  out.push({ e: 'turn', side, turn: state.turn, left: turnsLeft(state) });
  const act = actOf(state);
  if (act !== state.act && state.half % 2 === 0) { state.act = act; out.push({ e: 'act', side: null, act }); if (act === 3) openTraps(state, out); }
  const got: { from?: string; slot?: number; n: number }[] = [{ from: 'turn', n: E.perTurn }];
  p.slots.forEach((u, slot) => {
    if (!u || u.kind !== 'beast') return;
    if (u.rest > 0) u.rest--;
    else if (u.up && got.reduce((a, g) => a + g.n, 0) + E.perBeast <= E.layMax) got.push({ slot, n: E.perBeast });
    if (u.dazed > 0) u.dazed--;
  });
  addEggs(state, side, got, out);
  if (state.turn > data.turns) addEggs(state, side, [{ from: 'overtime', n: data.overtime.eggs }], out); // (the extra turns: one more egg)
  draw(state, side, out);
  if (p.charge && !p.charge.ready) { p.charge.ready = true; out.push({ e: 'charge', side, id: p.charge.id, slots: slotsOf(p, p.charge.uids), ready: true }); }
  announce(state, out);
  fireCombos(state, side, out);
}
function endTurn(state: State, out: Event[]) {
  for (const u of state.players[state.side].slots) if (u && u.brief) { u.boost = 1; u.brief = false; }
  const foe = state.players[other(state.side)];
  if (foe.safe > 0) foe.safe--;
  state.half++;
  if (state.half >= (state.data.turns + state.extra) * 2) {
    const O = state.data.overtime, [a, b] = state.players.map(p => p.carried.length);
    if (state.extra || a !== b) { finish(state, out); return; } // (overtime only for a tie, once)
    state.extra = O.turns; // overtime: the match goes on
    out.push({ e: 'overtime', side: state.side, turns: O.turns, count: [a, b] });
  }
  state.turn = Math.floor(state.half / 2) + 1;
  state.side = other(state.side);
  startTurn(state, out);
}
/** A swing moment (data only): the side it favours. */
const swing = (state: State, kind: string, side: Side, out: Event[]) => { out.push({ e: 'swing', kind, turn: state.turn, side }); };
function win(state: State, side: Side | null, why: string, out: Event[]) {
  if (side !== null && (why === 'carry' || why === 'more') && turnsLeft(state) <= 1) swing(state, 'last', side, out); // (the match's last turn)
  state.over = true; state.winner = side;
  if (why === 'draw') out.push({ e: 'tie', side: null }); // ('draw' is a card drawn)
  out.push({ e: 'win', side, why, count: state.players.map(p => p.carried.length) });
}
/**
 * The turns (and the overtime) are over: who carried more; level, the clinch: the beast ON THE BOARD of each side with the most HP x power
 * meet, the one with the lower product strikes first (level: the side that moved second in the match). One side with none there loses;
 * none on either: who laid more beasts in the match; level again, and a clinch that ends level on health share: a draw.
 */
function finish(state: State, out: Event[]) {
  const [a, b] = state.players.map(p => p.carried.length);
  if (a !== b) { win(state, a > b ? 0 : 1, 'more', out); return; }
  const power = (c: Card) => (c.hp || 0) * (c.atk || 0);
  const best = state.players.map(p => p.slots.map((u, slot) => ({ unit: u as Unit, slot })).filter(x => x.unit && x.unit.kind === 'beast').sort((x, y) => power(y.unit) - power(x.unit))[0] || null);
  if (!best[0] || !best[1]) {
    const [x, y] = state.players.map(p => p.placed);
    if (!best[0] && !best[1] && x === y) { win(state, null, 'draw', out); return; }
    win(state, best[0] ? 0 : best[1] ? 1 : x > y ? 0 : 1, 'showdown', out);
    return;
  }
  const weak = (s: Side) => power((best[s] as { unit: Unit }).unit), lower = weak(0) !== weak(1);
  const lead: Side = lower ? (weak(0) < weak(1) ? 0 : 1) : other(state.start);
  for (const s of [0, 1] as Side[]) { const x = best[s] as { unit: Unit }; x.unit.up = x.unit.seen = true; x.unit.hpNow = x.unit.hp || 1; }
  out.push({ e: 'clinch', side: lead }, { e: 'showdown', side: lead });
  fight(state, lead, (best[lead] as { slot: number }).slot, (best[lead] as { unit: Unit }).unit, (best[other(lead)] as { slot: number }).slot, (best[other(lead)] as { unit: Unit }).unit, out, 'showdown', { first: lower ? 'lower' : 'second' });
}

function asUnit(state: State, card: Card, up: boolean): Unit {
  return { ...card, up, hpNow: card.hp || 0, rest: 0, dazed: 0, since: state.turn, boost: 1, seen: up };
}
const cardOf = ({ up, hpNow, rest, dazed, since, boost, seen, brief, shield, gritted, perked, stun, boostBy, ...card }: Unit): Card => card;
/** A caught card of `side` comes back to its hand (a full hand: it stays caught). */
function saved(state: State, side: Side, card: Card, out: Event[]) {
  if (state.players[side].hand.length >= state.data.handMax) return;
  const foe = state.players[other(side)];
  foe.carried = foe.carried.filter(c => c !== card);
  state.players[side].hand.push(card);
  out.push({ e: 'saved', side, card: { ...card }, count: foe.carried.length });
}

/**
 * Two units fight; the loser goes to the winner's side. The hunter strikes first, unless the hunted lay face down (`down`: it flips and strikes
 * first: the ambush) or a Bell called it out (`bell`: it is the hunted, face up, the hunter first). The clinch passes `first`.
 */
function fight(state: State, side: Side, from: number, hunter: Unit, to: number, prey: Unit, out: Event[], why?: string, how: { first?: 'lower' | 'second'; down?: boolean; bell?: boolean } = {}) {
  const foe = other(side), ambush = !!how.down && !how.bell, lead: 0 | 1 = ambush ? 1 : 0, first = how.first || (ambush ? 'ambush' : 'hunter');
  const mult = why === 'showdown' ? 1 : announce(state, out, hunter), f = duelOf(state, hunter, prey, lead);
  const show = (s: Side, slot: number, u: Unit) => ({ side: s, slot, card: { ...u }, hp: u.hpNow });
  const won: Side = f.loser === 0 ? foe : side, lost = other(won), slot = f.loser === 0 ? from : to, gone = f.loser === 0 ? hunter : prey;
  // a well-fed Linh Thú knocked out stays on its feet at 1 HP, once (the server's `mercy` spends the meal)
  const grit = why !== 'showdown' && f.hp[f.loser] <= 0 && !gone.gritted && !!state.mercy && gone.kind === 'beast' && state.mercy(lost, cardOf(gone));
  // a clinch that ends level on health share is no win for anybody: nothing is carried
  const draw = why === 'showdown' && f.hp[0] > 0 && f.hp[1] > 0 && f.hp[0] / (hunter.hp || 1) === f.hp[1] / (prey.hp || 1);
  out.push({ e: 'fight', side, a: show(side, from, hunter), b: show(foe, to, prey), lead, first, blows: f.blows, loser: f.loser, counter: f.counter, ...(grit ? { grit: true } : {}), ...(draw ? { draw: true } : {}) });
  const kill = f.blows.find(b => b.by === (f.loser === 1 ? 0 : 1) && b.hp <= 0 && b.over !== undefined); // (the blow that knocked out)
  if (draw) { hunter.hpNow = f.hp[0]; prey.hpNow = f.hp[1]; win(state, null, 'draw', out); return; }
  hunter.hpNow = f.hp[0]; prey.hpNow = f.hp[1]; hunter.shield = f.shield[0]; prey.shield = f.shield[1]; hunter.boost = prey.boost = 1; hunter.brief = prey.brief = false; hunter.boostBy = prey.boostBy = '';
  if (grit) { gone.hpNow = state.data.grit.hp; gone.gritted = true; }
  if (!grit && why !== 'showdown' && state.gained[won] >= capOf(state)) { // the winner has carried its most this turn: the beaten one is scorched, not carried
    gone.hpNow = 1;
    out.push({ e: 'carryCap', side: won, left: 0, cap: capOf(state), slot, of: lost });
    return;
  }
  const card = cardOf(gone), p = state.players[lost], nth = state.players[won].carried.length + 1;
  const sides: [Side, number, Unit, Card][] = [[side, from, hunter, cardOf(hunter)], [foe, to, prey, cardOf(prey)]];
  if (!grit) {
    if (slot >= 0 && p.slots[slot] === gone) p.slots[slot] = null;
    else p.hand = p.hand.filter(c => c.uid !== gone.uid);
    const was = state.players[won].carried.length, theirs = p.carried.length;
    state.players[won].carried.push(card); state.gained[won]++;
    if (why !== 'showdown') {
      if (theirs >= 2 && (was + 1 === theirs || was === theirs)) swing(state, 'turnaround', won, out); // (a capture that ties the score, or takes the lead, from 2 or more carried a side)
      if (state.summoned === won && won === side) swing(state, 'summon', won, out); // (a Thần Thú called this turn won the hunt)
    }
    out.push({ e: 'carry', side: won, card, slot, count: state.players[won].carried.length });
    if (why !== 'showdown') milestones(state, won, out);
  }
  if (why !== 'showdown' && (grit || nth < state.data.carry)) perks(state, f.blows, sides, out);
  if (why === 'showdown') { win(state, won, 'showdown', out); return; }
  if (grit) { out.push({ e: 'grit', side: lost, slot, card: { ...gone } }); return; }
  if (p.spare > 0 && p.hand.length < state.data.handMax) { p.spare--; saved(state, lost, card, out); }
  if (state.players[won].carried.length >= state.data.carry) { win(state, won, 'carry', out); return; }
  addEggs(state, lost, [{ from: 'lost', n: state.data.eggs.lost }], out);
  if (won === side && kill && kill.over && kill.over > 0 && slot === to) chain(state, side, from, foe, to, kill.over, mult, out);
}
/**
 * The surplus of a killing blow spills to the right on the foe's board (the edge wraps to the left, each place once): it hits what it
 * finds, times the multiplier. A card face down takes it (and is shown), a trap goes off on the hunter, a shield swallows it: that stops
 * it. A beast it knocks out is carried, up to what the turn's cap and the act's chain allow (else scorched at 1 HP); what is left of the
 * blow carries on, times the multiplier again. It is the loser's own: no skill's small thing, nothing when it was a raid.
 */
function chain(state: State, side: Side, from: number, foe: Side, at: number, over: number, mult: number, out: Event[]) {
  const D = state.data, board = state.players[foe], n = D.slots, hops: Record<string, unknown>[] = [], after: Event[] = [], extraMax = D.acts.chainExtra[actOf(state) - 1];
  let dmg = Math.max(1, Math.round(over * mult)), extra = 0;
  const hit = (slot: number, result: string, o: Record<string, unknown> = {}) => hops.push({ side: foe, slot, dmg, result, carried: false, ...o });
  for (let i = 1; i < n && dmg > 0 && !state.over; i++) {
    const slot = (at + i) % n, u = board.slots[slot];
    if (!u) continue;
    if (dmg < Math.max(D.chain.minFlat, Math.ceil(D.chain.minShare * (u.hp || 0)))) break; // a surplus too small to count ends the fight there
    if (u.kind === 'trick') { // it goes off on the hunter, as if hunted
      board.slots[slot] = null;
      const hunter = state.players[side].slots[from] as Unit | null, more: Event[] = [];
      const w = hunter ? work(state, foe, D.tricks[u.id].do, hunter, more, null, u.id) : { fx: [] as Record<string, unknown>[] };
      after.push({ e: 'trap', side: foe, slot, card: cardOf(u), foe: { side, slot: from }, fx: w.fx, guard: null, chain: true }, ...more);
      hit(slot, 'trap', { blocker: u.id === 'mirror' ? 'mirror' : u.id === 'bell' ? 'bell' : 'trap' });
      break;
    }
    const down = !u.up;
    if (down) turnUp(state, foe, slot, u, after, 'reveal');
    if (u.shield) { u.shield--; hit(slot, 'blocked', { dmg: 0, blocker: 'shield' }); break; }
    if (down) { u.hpNow = Math.max(1, u.hpNow - dmg); hit(slot, 'blocked', { blocker: 'facedown' }); break; }
    if (dmg < u.hpNow) { u.hpNow -= dmg; hit(slot, 'blocked'); break; }
    const left = dmg - u.hpNow;
    if (!u.gritted && state.mercy && state.mercy(foe, cardOf(u))) { u.hpNow = D.grit.hp; u.gritted = true; hit(slot, 'scorch', { grit: true }); after.push({ e: 'grit', side: foe, slot, card: { ...u } }); break; }
    if (state.gained[side] >= capOf(state) || extra >= extraMax) { u.hpNow = 1; hit(slot, 'scorch'); after.push({ e: 'carryCap', side, left: 0, cap: capOf(state), slot, of: foe }); break; }
    const card = cardOf(u);
    board.slots[slot] = null; state.players[side].carried.push(card); state.gained[side]++; extra++;
    hit(slot, 'kill', { carried: true });
    after.push({ e: 'carry', side, card, slot, count: state.players[side].carried.length, chain: true });
    milestones(state, side, after);
    if (state.players[side].carried.length >= D.carry) { win(state, side, 'carry', after); break; }
    addEggs(state, foe, [{ from: 'lost', n: D.eggs.lost }], after);
    dmg = Math.round(left * mult);
  }
  if (hops.length) out.push({ e: 'chain', side, from: { side: foe, slot: at }, over, mult, hops }, ...after);
}
/** A Linh Thú that landed its skill blow (duelOf: every `skillEvery`th) does its one small thing (game-data duel.perks), once a match. */
function perks(state: State, blows: Blow[], sides: [Side, number, Unit, Card][], out: Event[]) {
  const P = state.data.perks;
  sides.forEach(([s, slot, unit, card], i) => {
    const kind = P.of[unit.id], me = state.players[s];
    if (!kind || unit.perked || me.perks >= P.most || !blows.some(b => b.by === i && b.skill && !b.shield)) return;
    const after: Event[] = [], on = me.slots[slot] === unit ? [{ side: s, slot, unit }] : [], eggs = me.eggs;
    const w = work(state, s, P.kinds[kind].do, null, after, on, unit.id);
    // (a small thing that changed nothing is not shown, and does not use the skill up)
    const real = after.length > 0 || w.fx.some(f => (f.op === 'steal' && (f.n as number) > 0) || (f.op === 'egg' && me.eggs !== eggs) || ((f.op === 'hurt' || f.op === 'heal') && f.was !== f.hp) || f.op === 'tire' || f.op === 'grow');
    if (!real) return;
    unit.perked = true; me.perks++;
    out.push({ e: 'perk', side: s, slot, card, kind, fx: w.fx }, ...after);
  });
}

type Place = { side: Side; slot: number; unit: Unit };
/** Whom a combo's effect works on. The foe's best: of the ones it shows (none: of them all, unseen). */
function aims(state: State, side: Side, who: Effect['who'], set: Place[]): Place[] {
  if (who === 'set' || who === 'first') return who === 'set' ? set : set.slice(0, 1);
  const s = who === 'own' ? side : other(side), all = beastsOn(state, s);
  if (who === 'own' || who === 'foes' || !all.length) return all;
  if (who === 'foeAny') return [all[Math.floor(roll(state) * all.length)]];
  const shown = all.filter(x => x.unit.up || x.unit.seen), power = (u: Unit) => u.hpNow * (u.atk || 0);
  return (shown.length ? shown : all).sort((x, y) => power(y.unit) - power(x.unit)).slice(0, 1);
}
const beastsOn = (state: State, side: Side): Place[] => state.players[side].slots.map((unit, slot) => ({ side, slot, unit })).filter((x): x is Place => !!x.unit && x.unit.kind === 'beast');
/** The effects of a trick (`unit`: who it works on) or a combo (`set`: the beasts that made it), one after the other; what else happens by them goes to `out`. Returns what the hunt does next. */
function work(state: State, side: Side, list: Effect[], unit: Unit | null, out: Event[] = [], set: Place[] | null = null, src = ''): { stop: boolean; guard: boolean; fx: Record<string, unknown>[] } {
  let stop = false, guard = false;
  const fx: Record<string, unknown>[] = [], me = state.players[side], foe = state.players[other(side)], hold = state.data.eggs.hold, power = (c: Card) => (c.hp || 0) * (c.atk || 0);
  for (const d of list) {
    const n = d.n || 1;
    if (d.op === 'stop') stop = true;
    else if (d.op === 'guard') guard = true;
    else if (d.op === 'egg') { me.eggs = Math.min(hold, me.eggs + n); fx.push({ op: 'egg', n, now: me.eggs }); }
    else if (d.op === 'steal') { const got = Math.min(n, foe.eggs); foe.eggs -= got; me.eggs = Math.min(hold, me.eggs + got); fx.push({ op: 'steal', n: got, now: me.eggs, foe: foe.eggs }); }
    else if (d.op === 'hunts') { state.hunts -= n; fx.push({ op: 'hunts' }); }
    else if (d.op === 'safe') { me.safe = d.turns || 1; me.safeBy = src; fx.push({ op: 'safe' }); }
    else if (d.op === 'draw') { for (let i = 0; i < n; i++) draw(state, side, out); fx.push({ op: 'draw' }); }
    else if (d.op === 'reveal') {
      foe.slots.forEach((u, slot) => { if (u && !u.up && !u.seen) { u.seen = true; out.push({ e: 'peek', side, on: { side: other(side), slot }, card: { ...u }, secret: side }); } });
      fx.push({ op: 'reveal' });
    } else if (d.op === 'save') {
      for (let i = 0; i < n; i++) { const best = foe.carried.slice().sort((x, y) => power(y) - power(x))[0]; if (best) saved(state, side, best, out); else if (!d.only) me.spare++; }
      fx.push({ op: 'save' });
    } else for (const x of d.who ? aims(state, side, d.who, set || []) : unit ? [{ unit } as Place] : []) {
      const u = x.unit, was = u.hpNow, at = d.who ? { on: { side: x.side, slot: x.slot }, ...(u.up || u.seen ? {} : { secret: x.side }) } : {}; // (one lying face down: only its owner hears of it)
      if (d.op === 'tire') { const t = d.turns || 1; u.dazed = Math.max(u.dazed, set ? t + 1 : t); u.rest = Math.max(u.rest, t); u.stun = src; fx.push({ op: 'tire', ...at }); } // (a combo's: its whole next turn)
      else if (d.op === 'hurt') { u.hpNow = Math.max(1, Math.ceil(was * (1 - (d.share || 0)))); fx.push({ op: 'hurt', ...at, was, hp: u.hpNow }); }
      else if (d.op === 'heal') { u.hpNow = Math.min(u.hp || 0, was + Math.ceil((u.hp || 0) * (d.share || 0))); fx.push({ op: 'heal', ...at, was, hp: u.hpNow }); }
      else if (d.op === 'grow') {
        const hp = Math.round((u.hp || 0) * (d.hp || 0)), atk = Math.round((u.atk || 0) * (d.atk || 0));
        u.hp = (u.hp || 0) + hp; u.hpNow += hp; u.atk = (u.atk || 0) + atk;
        fx.push({ op: 'grow', ...at, was, hp: u.hpNow, of: u.hp, atk: u.atk });
      } else if (d.op === 'boost') { u.boost = Math.max(d.who ? u.boost : 0, d.mult || 1); u.brief = !!d.turn; u.boostBy = src; fx.push({ op: 'boost', ...at, mult: u.boost }); }
      else if (d.op === 'peek') fx.push({ op: 'peek' });
      else if (d.op === 'shield') { u.shield = (u.shield || 0) + n; fx.push({ op: 'shield' }); }
      else if (d.op === 'reflect') { // the blow it was about to land, on itself
        const shield = !!u.shield;
        if (u.shield) u.shield--; else u.hpNow = Math.max(1, was - Math.round((u.atk || 0) * (u.boost || 1) * (d.mult || 1)));
        u.boost = 1; u.brief = false;
        fx.push({ op: 'reflect', was, hp: u.hpNow, ...(shield ? { shield } : {}) });
      } else if (d.op === 'recall') { // to its owner's hand, whole again
        me.slots[me.slots.indexOf(u)] = null;
        me.hand.push(cardOf(u));
        fx.push({ op: 'recall' });
      }
    }
  }
  return { stop, guard, fx };
}

/* ── Combos ──────────────────────────────────────────────── */
const slotsOf = (p: Player, uids: number[]): number[] => uids.map(uid => p.slots.findIndex(u => !!u && u.uid === uid)).filter(i => i >= 0);
function fire(state: State, side: Side, id: string, set: Place[], out: Event[], called = false) {
  const p = state.players[side], combo = state.data.combos[id], after: Event[] = [];
  p.called.push(id);
  if (side === state.side && !called) state.fired = true; // (a combo fired: the blast multiplier grows)
  // a trap that made it is spent
  const spent = combo.trick ? p.slots.findIndex(u => !!u && u.kind === 'trick' && u.id === combo.trick) : -1;
  if (spent >= 0) p.slots[spent] = null;
  const w = work(state, side, combo.fx, null, after, set.filter(x => p.slots[x.slot] === x.unit), id);
  out.push({ e: 'combo', side, id, big: isBig(combo), slots: set.map(x => x.slot), ...(combo.trick ? { trick: combo.trick } : {}), ...(spent >= 0 ? { spent } : {}), fx: w.fx }, ...after);
  if (side === state.side) announce(state, out);
}
/** The beasts of a side a combo may be made of: face up, not dizzy. */
const awake = (state: State, side: Side) => beastsOn(state, side).filter(x => x.unit.up && !x.unit.dazed);
/**
 * After everything that happens. A big one that is no longer whole is lost; the side whose turn it is charges the first one
 * it has whole; a beast that turned face up (a trap that was laid) fires the small ones it makes (a side's own turn only; else when that begins).
 */
function fireCombos(state: State, side: Side, out: Event[]) {
  if (state.over) return;
  for (const s of [0, 1] as Side[]) {
    const p = state.players[s], there = awake(state, s);
    if (p.charge && p.charge.uids.filter(uid => !there.some(x => x.unit.uid === uid)).length >= state.data.comboRules.breaks) { out.push({ e: 'uncharge', side: s, id: p.charge.id }); p.charge = null; }
  }
  if (state.side !== side) return;
  const p = state.players[side], find = (big: boolean) => { const there = awake(state, side), traps = p.slots.filter((u): u is Unit => !!u && u.kind === 'trick').map(u => u.id), set = comboOf(state.data, there.map(x => ({ id: x.unit.id, el: x.unit.el, slot: x.slot })), big, p.called, traps); return set && { id: set.id, at: set.have.map(b => there.find(x => x.slot === b.slot) as Place) }; };
  if (p.fresh) {
    p.fresh = false;
    for (let set = find(false); set; set = find(false)) fire(state, side, set.id, set.at, out);
  }
  const big = p.charge ? null : find(true);
  if (big && !state.data.comboRules.charge) fire(state, side, big.id, big.at, out);
  else if (big) { p.charge = { id: big.id, uids: big.at.map(x => x.unit.uid), ready: false }; out.push({ e: 'charge', side, id: big.id, slots: big.at.map(x => x.slot), ready: false }); }
}
/** The combo a bait of this side makes as it works: with the beast it is used on, else with any face-up one; null: none. */
function trickMakes(state: State, side: Side, trick: string, on: Unit | null): ((out: Event[]) => void) | null {
  const open = beastsOn(state, side).filter(x => x.unit.up && (!on || x.unit === on)), p = state.players[side];
  const id = trickCombos(state.data, trick, open.map(x => x.unit), p.called)[0];
  return id === undefined ? null : (out: Event[]) => { if (!state.over) fire(state, side, id, open.filter(x => counts(state.data.combos[id], x.unit)).slice(0, 1), out); };
}

/** The strongest beast of a side on the board (a bell calls it); never the one in `but`. */
function guardOf(state: State, side: Side): { unit: Unit; slot: number } | null {
  let best: { unit: Unit; slot: number } | null = null;
  state.players[side].slots.forEach((u, slot) => { if (u && u.kind === 'beast' && (!best || (u.hpNow * (u.atk || 0)) > best.unit.hpNow * (best.unit.atk || 0))) best = { unit: u, slot }; });
  return best;
}

/* ── Playing ─────────────────────────────────────────────── */
export function legal(state: State, side: Side): Action[] {
  if (state.over || state.side !== side) return [];
  const me = state.players[side], foe = state.players[other(side)], D = state.data, out: Action[] = [];
  const empty = me.slots.map((u, i) => (u ? -1 : i)).filter(i => i >= 0), bare = !foe.slots.some(Boolean) && state.turn >= D.hunt.bareFrom && ((D.hunt.empty > 0 && foe.eggs > 0) || (D.hunt.bare === 'steal' && (foe.hand.some(c => c.kind === 'beast') || foe.deck.some(c => c.kind === 'beast'))));
  for (const c of me.hand) {
    if (c.eggs > me.eggs) continue;
    if (c.kind === 'beast') for (const slot of empty) for (const up of [true, false]) out.push({ do: 'play', uid: c.uid, slot, up });
    else if (D.tricks[c.id].kind === 'trap') for (const slot of empty) out.push({ do: 'play', uid: c.uid, slot, up: false });
    else if (D.tricks[c.id].target === 'own') { if (me.hand.length < D.handMax || !D.tricks[c.id].do.some(d => d.op === 'recall')) me.slots.forEach((u, slot) => { if (u && u.kind === 'beast') out.push({ do: 'use', uid: c.uid, side, slot }); }); }
    else if (D.tricks[c.id].target === 'foe') { if (foe.eggs > 0 || !D.tricks[c.id].do.some(d => d.op === 'steal')) out.push({ do: 'use', uid: c.uid, side: other(side), slot: -1 }); }
    else foe.slots.forEach((u, slot) => { if (u && (D.tricks[c.id].target === 'foeUp' ? u.up && u.kind === 'beast' : !u.up)) out.push({ do: 'use', uid: c.uid, side: other(side), slot }); });
  }
  me.slots.forEach((u, from) => {
    if (!u || u.kind !== 'beast') return;
    if (!u.up) out.push({ do: 'turnup', slot: from });
    if (!foe.safe && state.hunts < D.hunt.perTurn && !u.dazed && state.turn - u.since >= D.hunt.wait) {
      foe.slots.forEach((t, to) => { if (t) out.push({ do: 'hunt', from, to }); });
      if (bare) out.push({ do: 'hunt', from, to: -1 });
    }
  });
  if (me.charge && me.charge.ready) out.push({ do: 'call', combo: me.charge.id });
  if (me.eggs >= D.hatch.eggs && state.hatched < D.hatch.perTurn && me.hand.length < D.handMax && me.deck.length) out.push({ do: 'hatch' });
  out.push({ do: 'end' });
  return out;
}

const same = (a: Action, b: Action) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

export function apply(state: State, side: Side, action: Action): Event[] | null {
  if (!action || !legal(state, side).some(a => same(a, action))) return null;
  const out = act(state, side, action);
  fireCombos(state, side, out);
  return out;
}
/** A unit turns face up, and is seen. */
function turnUp(state: State, side: Side, slot: number, u: Unit, out: Event[], e: 'turnup' | 'reveal') {
  u.up = u.seen = state.players[side].fresh = true;
  out.push({ e, side, slot, card: { ...u } });
}
function act(state: State, side: Side, action: Action): Event[] {
  const out: Event[] = [], me = state.players[side], foe = other(side), D = state.data;
  if (action.do === 'end') { endTurn(state, out); return out; }
  if (action.do === 'hatch') { // rush hatch: eggs for a card
    me.eggs -= D.hatch.eggs; state.hatched++;
    out.push({ e: 'hatch', side, now: me.eggs });
    draw(state, side, out);
    return out;
  }
  if (action.do === 'call') {
    const c = me.charge as Charge;
    me.charge = null; state.summoned = side;
    fire(state, side, c.id, beastsOn(state, side).filter(x => c.uids.includes(x.unit.uid)), out, true);
    return out;
  }
  if (action.do === 'turnup') {
    const u = me.slots[action.slot] as Unit;
    turnUp(state, side, action.slot, u, out, 'turnup');
    return out;
  }
  if (action.do === 'play' || action.do === 'use') {
    const card = me.hand.find(c => c.uid === action.uid) as Card;
    me.hand = me.hand.filter(c => c !== card);
    me.eggs -= card.eggs;
    if (action.do === 'play') {
      const u = asUnit(state, card, action.up);
      if (card.kind === 'beast') me.placed++;
      me.slots[action.slot] = u;
      if (action.up || card.kind === 'trick') me.fresh = true;
      out.push({ e: 'play', side, slot: action.slot, up: action.up, card: { ...u }, now: me.eggs, ...(action.up ? {} : { secret: side }) });
      return out;
    }
    const unit = state.players[action.side].slots[action.slot] || null, more: Event[] = [], w = work(state, side, D.tricks[card.id].do, unit, more, null, card.id);
    out.push({ e: 'use', side, on: { side: action.side, slot: action.slot }, card, now: me.eggs, fx: w.fx }, ...more);
    const makes = trickMakes(state, side, card.id, action.side === side ? unit : null);
    if (unit && w.fx.some(f => f.op === 'peek')) { unit.seen = true; out.push({ e: 'peek', side, on: { side: action.side, slot: action.slot }, card: { ...unit }, secret: side }); }
    if (makes) makes(out);
    announce(state, out); // (a drum on a beast: the blast multiplier)
    return out;
  }
  // a hunt
  const hunter = me.slots[action.from] as Unit, prey = state.players[foe].slots[action.to] as Unit;
  state.hunts++;
  hunter.rest = Math.max(hunter.rest, D.hunt.rest);
  if (action.to >= 0) out.push({ e: 'hunt', side, from: action.from, to: action.to });
  if (!hunter.up) turnUp(state, side, action.from, hunter, out, 'reveal');
  if (action.to < 0) {
    const them = state.players[foe], capped = state.gained[side] >= capOf(state), beasts = D.hunt.bare === 'steal' && !capped ? them.hand.filter(c => c.kind === 'beast') : [];
    let card: Card | undefined = beasts.length ? beasts.slice().sort((a, b) => a.eggs - b.eggs)[0] : undefined, deck: number | null = null; // (the cheapest in hand: the first of those)
    if (capped && D.hunt.bare === 'steal') out.push({ e: 'carryCap', side, left: 0, cap: capOf(state), slot: -1, of: foe });
    if (!card && D.hunt.bare === 'steal' && !capped) { // (no beast in hand: the top beast of the deck)
      const i = them.deck.findIndex(c => c.kind === 'beast');
      if (i >= 0) { card = them.deck.splice(i, 1)[0]; deck = them.deck.length; }
    }
    if (card) { // a raid on the home: carried off exactly as a beaten beast is
      them.hand = them.hand.filter(c => c !== card);
      out.push({ e: 'raid', side, from: action.from, card: { ...card }, deck });
      me.carried.push(card); state.gained[side]++;
      out.push({ e: 'carry', side, card, slot: -1, count: me.carried.length });
      milestones(state, side, out);
      if (them.spare > 0 && them.hand.length < D.handMax) { them.spare--; saved(state, foe, card, out); }
      if (me.carried.length >= D.carry) { win(state, side, 'carry', out); return out; }
      addEggs(state, foe, [{ from: 'lost', n: D.eggs.lost }], out);
      return out;
    }
    const n = Math.min(D.hunt.empty, them.eggs);
    them.eggs -= n; me.eggs = Math.min(D.eggs.hold, me.eggs + n);
    out.push({ e: 'rob', side, from: action.from, n, now: me.eggs, foe: them.eggs });
    return out;
  }
  if (prey.kind === 'trick') {
    state.players[foe].slots[action.to] = null;
    const guard = guardOf(state, foe), more: Event[] = [], w = work(state, foe, D.tricks[prey.id].do, hunter, more, null, prey.id);
    const called = w.guard ? guard : null;
    out.push({ e: 'trap', side: foe, slot: action.to, card: cardOf(prey), foe: { side, slot: action.from }, fx: w.fx, guard: called ? called.slot : w.guard ? -1 : null }, ...more);
    if (w.fx.some(f => (f.op === 'hurt' || f.op === 'reflect') && (f.was as number) > 0 && ((f.was as number) - (f.hp as number)) / (f.was as number) >= 0.4)) swing(state, 'ambush', foe, out); // (a big loss of health to a trap)
    if (called) {
      const down = !called.unit.up;
      if (down) turnUp(state, foe, called.slot, called.unit, out, 'reveal');
      fight(state, side, action.from, hunter, called.slot, called.unit, out, undefined, { down, bell: true });
    }
    return out;
  }
  const down = !prey.up && state.turn - prey.since >= D.fight.ambushAge; // (a card laid just now is no ambush: duel.fight.ambushAge)
  if (!prey.up) turnUp(state, foe, action.to, prey, out, 'reveal');
  fight(state, side, action.from, hunter, action.to, prey, out, undefined, { down });
  return out;
}

/** A side gives the match up. */
export function leave(state: State, side: Side): Event[] {
  const out: Event[] = [];
  if (!state.over) win(state, other(side), 'left', out);
  return out;
}

/* ── What a side may know ────────────────────────────────── */
const back = (c: { uid: number }): Hidden => ({ uid: c.uid, hid: true });
export interface View {
  turn: number; left: number; /** 1 Dạo đầu, 2 Giao tranh, 3 Giờ Định Đoạt */ act: number; /** most captures a side makes this turn, and what each has made */ cap: number; gained: [number, number]; /** the blast multiplier now */ mult: number; hatched: number; side: Side; mine: boolean; over: boolean; winner: Side | null; hunts: number;
  players: { deck: number; eggs: number; hand: (Card | Hidden)[]; slots: (Unit | Hidden | null)[]; carried: Card[]; called: string[]; charge: { id: string; slots: number[]; ready: boolean } | null; safe: number; safeBy: string; spare: number }[];
}
export function viewFor(state: State, side: Side): View {
  return {
    turn: state.turn, left: turnsLeft(state), act: actOf(state), cap: capOf(state), gained: [state.gained[0], state.gained[1]], mult: multOf(state).value, hatched: state.hatched, side: state.side, mine: state.side === side && !state.over, over: state.over, winner: state.winner, hunts: state.hunts,
    players: state.players.map((p, s) => ({
      deck: p.deck.length, eggs: p.eggs, carried: p.carried.slice(), called: p.called.slice(), charge: p.charge && { id: p.charge.id, slots: slotsOf(p, p.charge.uids), ready: p.charge.ready }, safe: p.safe, safeBy: p.safeBy, spare: p.spare,
      hand: p.hand.map(c => (s === side ? { ...c } : back(c))),
      slots: p.slots.map(u => (!u ? null : s === side || u.up || u.seen ? { ...u } : { ...back(u), up: false as const, ...(u.shield ? { shield: u.shield } : {}) })),
    })),
  };
}
/** The events as one side sees them: a card that is the other side's secret comes as its back. */
export function eventsFor(list: Event[], side: Side): Event[] {
  return list.map(ev => {
    const { secret, ...rest } = ev;
    if (ev.e === 'combo' || ev.e === 'perk') rest.fx = (ev.fx as { secret?: Side }[]).filter(f => f.secret === undefined || f.secret === side); // (what it did to a hidden card)
    if (secret === undefined || secret === side) return rest as Event;
    return { ...rest, card: ev.card ? back(ev.card as Card) : undefined } as Event;
  });
}
