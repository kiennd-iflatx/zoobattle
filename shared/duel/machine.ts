/**
 * Đấu Linh Thú: the machine player. think(state, side, rnd, how) → one action (call it again until it says 'end'). It reads
 * the match only through viewFor: a face-down card is as unknown to it as to a person. `how` = game-data duel.machines.<id>.
 */
import { actOf, duelOf, legal, multOf, viewFor, apply, create, type View } from './engine.ts';
import { isBig, madeBy, mayFire, partOf, sizeOf, trickCombos, type Beast } from './combos.ts';
import type { Action, Card, DuelData, Effect, Event, Machine, Side, State, Unit } from './types.ts';

const known = (u: unknown): u is Unit => !!u && !(u as { hid?: boolean }).hid;
/** How strong a card is: a common beast of the middle (duel.card) is 9. */
const worthIn = (data: DuelData, c: { hp?: number; atk?: number }) => 9 * Math.sqrt((c.hp || 0) * (c.atk || 0) / (data.card.hp * data.card.atk));

/** What a beast on the board is worth, next to one carried (1): a wounded one is soon somebody's. */
const bodyWorth = (data: DuelData, u: Unit, hp: number) => 0.45 * (worthIn(data, u) / 9) * (0.3 + 0.7 * Math.max(0, hp) / (u.hp || 1));

/**
 * What the surplus of a killing blow is worth on the foe's board (the engine's chain, from what is seen): each beast it knocks out (while the turn's cap and the
 * act's chain allow), a little for the health it takes; a card face down, a trap or a shield stops it (what lies there is not known, so it is no gain).
 */
function chainGain(state: State, view: View, side: Side, hunter: Unit, over: number, at: number, winUp: number): number {
  const D = state.data, foe = view.players[1 - side].slots, n = D.slots, act = actOf(state), mult = multOf(state, hunter).value;
  let dmg = Math.max(1, Math.round(over * mult)), value = 0, extra = 0, room = view.cap - view.gained[side] - 1;
  for (let i = 1; i < n && dmg > 0; i++) {
    const u = foe[(at + i) % n];
    if (!u) continue;
    if (!known(u) || u.kind !== 'beast' || !u.up || u.shield) break;
    if (dmg < u.hpNow) return value + 0.3 * dmg / (u.hp || 1);
    if (extra >= D.acts.chainExtra[act - 1] || room <= 0) return value + 0.1;
    value += 0.7 * winUp + bodyWorth(D, u, u.hpNow); extra++; room--;
    dmg = Math.round((dmg - u.hpNow) * mult);
  }
  return value;
}

/** How good a hunt is, about -1..1, from what `side` knows. */
function huntValue(state: State, view: View, side: Side, hunter: Unit, target: unknown, how: Machine): number {
  const D = state.data, goal = D.carry, mine = view.players[side].carried.length, theirs = view.players[1 - side].carried.length;
  const capped = view.gained[side] >= view.cap; // (the turn's most are carried: a win only scorches)
  const winUp = capped ? 0.1 : 0.9 + (mine === goal - 1 ? 1 : 0), loseDown = 0.9 + (theirs === goal - 1 ? 1 : 0);
  const behind = view.left <= 2 && mine <= theirs ? 0.35 : 0; // the end is near: dare
  if (known(target)) {
    if (target.kind === 'trick') return -0.5;
    // whoever strikes first: the hunter; a card face down (one it saw) flips and strikes first when hunted
    const ways: readonly (0 | 1)[] = target.up ? [0] : [1];
    return ways.reduce<number>((sum, lead) => {
      const f = duelOf(state, hunter, target, lead), me = bodyWorth(D, hunter, hunter.hpNow), it = bodyWorth(D, target, target.hpNow);
      const kill = f.blows.find(b => b.by === 0 && b.hp <= 0), slot = view.players[1 - side].slots.indexOf(target as never);
      const spill = f.loser === 1 && !capped && kill && kill.over && slot >= 0 ? chainGain(state, view, side, hunter, kill.over, slot, winUp) : 0;
      return sum + (f.loser === 1 ? winUp + it + spill - (me - bodyWorth(D, hunter, f.hp[0])) : -loseDown - me + it - bodyWorth(D, target, f.hp[1]) + behind);
    }, 0) / ways.length;
  }
  // unknown: some are traps; the rest a beast that will flip and strike first: how the hunter fares against a middling one (stronger and weaker too)
  const trap = 0.34, odds = Math.max(0.05, Math.min(0.9, [0.7, 1, 1.4].reduce((s, k) => s + (duelOf(state, hunter, { hp: D.card.hp * k, hpNow: D.card.hp * k, atk: D.card.atk * k, el: '', boost: 1 } as Unit, 1).loser === 1 ? 1 : 0) / 3, 0)) * (hunter.hpNow / (hunter.hp || 1)));
  if (odds + behind < how.nerve || capped) return -0.3;
  return (1 - trap) * (odds * winUp - (1 - odds) * loseDown) - trap * 0.12 + behind;
}

export function think(state: State, side: Side, rnd: () => number, how: Machine): Action {
  const lazy = rnd() < how.lazy, dare = rnd() < how.dare * (how.style === 'aggro' ? 1 : 0.3), acts = legal(state, side).filter(a => !lazy || a.do !== 'hunt');
  if (acts.length <= 1) return { do: 'end' };
  if (rnd() < how.blunder) { const some = acts.filter(a => a.do !== 'turnup'); return some[Math.floor(rnd() * some.length)]; }
  const view = viewFor(state, side), me = view.players[side], foe = view.players[1 - side];
  const mine = me.slots as (Unit | null)[], D = state.data;
  const hand = new Map((me.hand as Card[]).map(c => [c.uid, c]));
  const myBeasts = mine.filter((u): u is Unit => !!u && u.kind === 'beast').length, downs = mine.filter(u => !!u && u.kind === 'beast' && !u.up).length; // (downs: face down already)
  // the foe's open beasts that would beat this card
  const threats = (c: Card) => (foe.slots.filter(u => known(u) && u.kind === 'beast') as Unit[])
    .filter(u => duelOf(state, u, { ...c, hpNow: (c as Unit).hpNow ?? c.hp ?? 0, boost: 1 } as Unit).loser === 1).length;
  // the combos: what a beast face up (a trick) would fire, how near it brings one, how near the foe's is
  const mates = mine.filter((u): u is Unit => !!u && u.kind === 'beast' && u.up), theirs = foe.slots.filter(u => known(u) && u.kind === 'beast' && u.up) as Unit[];
  const traps = mine.filter((u): u is Unit => !!u && u.kind === 'trick').map(u => u.id), at = (list: Unit[], all: unknown[]): Beast[] => list.map(u => ({ id: u.id, el: u.el, slot: all.indexOf(u) })), lying = at(mates, mine), foes = at(theirs, foe.slots);
  const near = (beasts: Beast[], b: Beast, called: string[]) => D.comboRules.on && Object.entries(D.combos).some(([id, c]) => { const have = partOf(c, [b, ...beasts]); return c.kind !== 'trick' && !called.includes(id) && mayFire(D, called, isBig(c)) && have.includes(b) && have.length >= 2 && have.length >= sizeOf(c) - 1; });
  const turned = (c: Card, slot: number) => { const b = { id: c.id, el: c.el, slot }; return (madeBy(D, lying, b, me.called, traps).length ? 0.6 : near(lying, b, me.called) ? 0.15 : 0) * how.sets; };
  /** Is now a good moment for the big combo it holds? (a hunt it helps is still to come, there is something to heal, to hurt, to catch…) */
  const goodMoment = () => {
    const c = D.combos[(me.charge as { id: string }).id], prey = theirs.length > 0, hunts = state.hunts < D.hunt.perTurn && mine.some(u => u && u.kind === 'beast' && !u.dazed && state.turn - u.since >= D.hunt.wait);
    const hp = mates.reduce((n, u) => n + u.hpNow / (u.hp || 1), 0) / (mates.length || 1), foes = foe.slots.filter(Boolean).length;
    return !c || rnd() < 0.15 || c.fx.every(f => f.op === 'boost' || f.op === 'hunts' ? prey && hunts : f.op === 'heal' ? hp < 0.75 : f.op === 'hurt' || f.op === 'tire' ? foes >= (f.who === 'foes' ? 2 : 1)
      : f.op === 'save' ? foe.carried.length > 0 : f.op === 'steal' ? foe.eggs >= (f.n || 1) : f.op === 'egg' ? me.eggs + (f.n || 1) <= D.eggs.hold : f.op === 'safe' ? foes > 0 : f.op === 'reveal' ? foe.slots.some(u => u && !known(u)) : true);
  };
  const ready = state.hunts < D.hunt.perTurn && !foe.safe ? mine.filter((u): u is Unit => !!u && u.kind === 'beast' && !u.dazed && state.turn - u.since >= D.hunt.wait) : [];
  const its = foe.slots.filter(u => known(u) && u.kind === 'beast') as Unit[], open = its.filter(u => u.up);
  const best2 = (hunters: Unit[], targets: unknown[]) => Math.max(-1, ...hunters.flatMap(h => targets.filter(Boolean).map(t => huntValue(state, view, side, h, t, how))));
  /** How good it is to use that trick on that beast (mine, or a face-up one of the foe's), or (none) on the foe itself. */
  const trickValue = (d: Effect, u: Unit | null): number => {
    if (d.op === 'steal') return foe.eggs >= (d.n || 1) ? 0.75 : view.left <= 3 && foe.eggs ? 0.2 : 0;
    if (!u) return 0;
    if (d.op === 'hurt') { // a hunt it wins; or the one that threatens most, with eggs to spare
      const weak = { ...u, hpNow: Math.max(1, Math.ceil(u.hpNow * (1 - (d.share || 0)))) }, then = best2(ready, [weak]);
      if (then > 0.3 && then > best2(ready, foe.slots) + 0.15) return then + 0.15;
      return me.eggs >= 4 && u.hpNow > 0.5 * (u.hp || 1) ? 0.2 + 0.01 * worthIn(D, u) : 0;
    }
    if (d.op === 'shield') { // a fight it would lose, won; on the one the foe is about to hunt
      const then = ready.includes(u) ? best2([{ ...u, shield: 1 }], its) : -1;
      if (then > 0.3 && then > best2(ready, foe.slots) + 0.15) return then + 0.15;
      if (ready.length && !foe.safe && best2(ready, its) > 0.3) return 0; // (the hunt first)
      const beats = (x: Unit) => open.filter(t => duelOf(state, t, x).loser === 1).length;
      return u.up && beats(u) > beats({ ...u, shield: 1 }) ? 0.5 + 0.02 * worthIn(D, u) : 0;
    }
    if (d.op === 'recall') { // badly hurt, in the way of the foe's hunters, with no good hunt left in it
      const hp = u.hpNow / (u.hp || 1);
      if (hp > 0.55 || (ready.includes(u) && best2([u], foe.slots) > 0.3)) return 0;
      return 0.4 + 0.5 * (0.55 - hp) + (open.length ? 0.2 : 0) + (foe.carried.length === D.carry - 1 ? 0.4 : 0) - (myBeasts < 2 && view.left > 1 ? 0.1 : 0);
    }
    return 0;
  };
  let best: Action = { do: 'end' }, top = 0.05;
  for (const a of acts) {
    let v = 0;
    if (a.do === 'hunt' && a.to < 0) v = D.hunt.bare === 'steal' && (foe.hand.length || foe.deck) && view.gained[side] < view.cap ? 0.95 + (me.carried.length === D.carry - 1 ? 1 : 0) : 0.25 * D.hunt.empty; // a bare board: a raid on the home (a beast carried off, no fight), else its egg
    else if (a.do === 'hunt') v = huntValue(state, view, side, mine[a.from] as Unit, foe.slots[a.to], how) + (dare && !known(foe.slots[a.to]) ? 1 : 0) + (foes.some(b => b.slot === a.to && near(foes.filter(x => x !== b), b, foe.called)) ? 0.15 * how.sets : 0)
      + (foe.charge && foe.charge.slots.includes(a.to) ? (foe.charge.ready ? 0.7 : 0.5) * how.sets : 0) - (me.charge && me.charge.slots.includes(a.from) ? 0.2 * how.sets : 0);
    else if (a.do === 'play') {
      const c = hand.get(a.uid) as Card, behind = mine[(a.slot + D.slots - 1) % D.slots]; // (what lies to the left: a chain that knocks it out goes on into this place)
      const shields = behind && behind.kind === 'beast' && !a.up ? 0.08 : 0; // a card face down there stops it
      if (c.kind === 'trick') v = shields + (myBeasts ? 0.42 + (how.style === 'guard' ? (how.traps ?? 0.1) : 0) +  (view.left <= D.revealTurns ? -0.6 : 0) + rnd() * 0.15 + (trickCombos(D, c.id, mates, me.called).length ? 0.5 * how.sets : 0) : 0.12);
      else {
        const danger = threats(c), bluff = rnd() < how.bluff, aggro = how.style === 'aggro', guard = how.style === 'guard';
        // face down: it flips and strikes first, once. The foe hunters it would beat that way:
        const ambush = (foe.slots.filter(u => known(u) && u.kind === 'beast') as Unit[]).filter(u => duelOf(state, u, { ...c, hpNow: c.hp ?? 0, boost: 1 } as Unit, 1).loser === 0).length;
        v = 0.6 + worthIn(D, c) / 40 + rnd() * 0.1 + (myBeasts ? 0 : 0.3) + shields;
        // open: it lays; face down: safer against something that would beat it, or to puzzle
        if (a.up) v += (view.left > 2 ? 0.14 : 0) - danger * 0.06 + turned(c, a.slot) + (aggro ? 0.12 : 0);
        else v += danger * (how.fear ?? 0.03) + (bluff && !aggro ? 0.35 : -0.05) + (0.08 * ambush + (myBeasts > 0 && view.left > 2 ? (downs < (how.holds ?? 0) ? how.hide ?? 0 : guard ? -0.4 : 0) : 0));
        if (view.left === 1) v -= 0.45; // too late to hunt: only a body to lose
      }
    } else if (a.do === 'turnup') v = Math.max(view.left > 2 && rnd() < (how.flip ?? 0.25) ? 0.2 : 0, turned(mine[a.slot] as Unit, a.slot));
    else if (a.do === 'call') v = goodMoment() ? 1.4 : view.left <= 2 ? 1 : 0;
    else if (a.do === 'hatch') { // eggs that would only be thrown away, or nothing left to lay: a card (the plays come first: they pass 0.6)
      const lay = (me.hand as Card[]).some(c => c.kind === 'beast' && c.eggs <= me.eggs - D.hatch.eggs) && mine.some(u => !u);
      v = me.eggs >= D.eggs.hold - 1 ? 0.5 : !lay && me.hand.length <= 3 && me.eggs >= D.hatch.eggs + 1 ? 0.32 : 0;
    }
    else if (a.do === 'use') {
      const c = hand.get(a.uid) as Card, op = D.tricks[c.id].do[0].op, u = a.side === side ? mine[a.slot] as Unit : null;
      if (op === 'steal' || op === 'hurt' || op === 'shield' || op === 'recall') v = trickValue(D.tricks[c.id].do[0], u || (a.slot >= 0 ? foe.slots[a.slot] as Unit : null));
      if (op === 'heal' && u) v = u.hpNow < (u.hp || 1) * 0.6 ? 0.8 : 0;
      else if (op === 'peek') v = state.hunts < D.hunt.perTurn && mine.some(m => m && m.kind === 'beast' && !m.dazed && state.turn - m.since >= D.hunt.wait) ? 0.9 : 0;
      else if (op === 'boost' && u && state.hunts < D.hunt.perTurn && !u.dazed && state.turn - u.since >= D.hunt.wait) {
        // the drum turns a fight that would be lost into a win
        const mult = D.tricks[c.id].do[0].mult || 1;
        for (const t of foe.slots) if (known(t) && t.kind === 'beast' && duelOf(state, u, t).loser === 0 && duelOf(state, { ...u, boost: mult }, t).loser === 1) v = Math.max(v, 1);
        if (!v && view.left <= 3 && u.hpNow > (u.hp || 1) * 0.6) v = 0.3;
      }
      if (trickCombos(D, c.id, u ? (u.up ? [u] : []) : mates, me.called).length) v = Math.max(v, 0.2) + 0.5 * how.sets;
    }
    // spend the eggs before the hunt, unless the hunt is too good to wait
    if (v > top) { top = v; best = a; }
  }
  return best;
}

/** A whole match, machine against machine. */
export function autoplay(data: DuelData, counters: Record<string, string>, decks: [Card[], Card[]], seed: number, hows: [Machine, Machine], rnd: () => number): { state: State; events: Event[] } {
  const { state, events } = create(data, counters, decks, seed);
  for (let i = 0; i < 2000 && !state.over; i++) {
    const side = state.side, done = apply(state, side, think(state, side, rnd, hows[side])) || apply(state, side, { do: 'end' });
    if (done) events.push(...done);
  }
  return { state, events };
}
