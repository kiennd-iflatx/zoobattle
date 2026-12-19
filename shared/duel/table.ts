/**
 * A made table on the real engine (D.create, its table then set): the developers' scenes (server/src/duel/scenes.js) and the newcomer's
 * lesson (`lessonTable`, game-data duel.lesson.table). A scene: { turn, extra?, act?, fired?, summoned?, me, foe (three places: null or
 * [id, { hp, atk, up, since, dazed, boost, boostBy, brief }]), hand, foeHand?, eggs, foeEggs?, carried?, empty?, safe? }. Pure: no clock, no server.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { create, actOf } from './engine.ts';
import { beastCard, trickCard, countersOf, type GameData } from './cards.ts';
import type { Card } from './types.ts';

/** A beast of the table: `[id, { hp, atk, up, since, dazed, boost }]`. */
export const B = (id: string, o: Record<string, any> = {}): [string, Record<string, any>] => [id, o];

/** A card of the table: a beast (`o` overrides its numbers) or a trick. */
function cardOf(gameData: GameData, id: string, o: Record<string, any>, uid: number): Card {
  const c = beastCard(gameData, id) || trickCard(gameData, id);
  if (!c) throw new Error(`scene card ${id}`);
  const hp = o.hp !== undefined ? o.hp : c.hp;
  return { ...c, ...(c.kind === 'beast' ? { hp, atk: o.atk !== undefined ? o.atk : c.atk } : {}), uid };
}

/**
 * The newcomer's lesson table (game-data duel.lesson.table), laid on the real engine: her Linh Thú (`linh`, else the table's own) and two of her
 * element at turn 10 with a hunter's body, a face-down beast of the foe's that has lain there for turns (the ambush), a drum in hand; the foe's
 * hand of weak beasts that its script lays in a row. What follows is the engine's: the big one gathers, is called, a drum, the chain, the winner.
 * Not a dev scene: it is the lesson itself, whoever plays it (the caller is ./index.js start for `h.lesson`). `rules`: D.lessonRules.
 */
export function lessonTable(gameData: GameData, rules: any, linh: string | null, seed: number) {
  const T = rules.lesson.table, id = linh && beastCard(gameData, linh) ? linh : T.fallback, el = (beastCard(gameData, id) as Card).el;
  const mates = Object.keys(gameData.creatures).filter(k => { const c = k !== id && beastCard(gameData, k); return !!c && c.el === el && c.rarity === 'common'; }).sort().slice(0, 3); // (two mates and the ambusher: no element of theirs counters hers)
  const foe = (x: any) => B(x.id, { hp: x.hp, atk: x.atk });
  const S = {
    turn: T.turn, eggs: T.eggs, foeEggs: T.foeEggs, hand: T.hand,
    me: [B(id, { hp: T.hunter.hp, atk: T.hunter.atk }), ...mates.slice(0, 2).map(m => B(m, { hp: T.mate.hp, atk: T.mate.atk }))],
    foe: [null, null, B(mates[2], { hp: T.ambush.hp, atk: T.ambush.atk, up: false, since: T.turn - T.ambush.age })],
    foeHand: T.foeHand.map((x: any) => foe(x)),
  };
  return lay(gameData, S, rules, seed);
}

/** The laid scene `S` on the rules `data`: { state, events }. */
export function lay(gameData: GameData, S: any, data: any, seed: number): { state: any; events: any[] } {
  const counters = countersOf(gameData);
  const filler = (['panda', 'lemur', 'kangaroo', 'capybara', 'chicken', 'duck', 'fox', 'hippo'].map(id => beastCard(gameData, id)) as Card[]);
  const { state } = create(data, counters, [filler.map((c: Card) => ({ ...c })), filler.map((c: Card) => ({ ...c }))], seed, 0) as { state: any };
  let uid = 1000;
  const [mine, theirs] = state.players;
  state.turn = S.turn; state.extra = S.extra || 0; state.half = (S.turn - 1) * 2; state.side = 0; state.start = 0; state.hunts = 0;
  state.act = S.act || actOf(state); state.fired = !!S.fired; state.summoned = S.summoned ? 0 : null; state.gained = [0, 0]; state.mult = 1; state.over = false;
  const unit = (id: string, o: any) => ({ ...cardOf(gameData, id, o, ++uid), up: o.up !== false, hpNow: o.hp !== undefined ? o.hp : (beastCard(gameData, id) as Card).hp, rest: 0, dazed: o.dazed || 0, since: o.since !== undefined ? o.since : S.turn - 2, boost: o.boost || 1, seen: true, ...(o.brief ? { brief: true } : {}), ...(o.boostBy ? { boostBy: o.boostBy } : {}), ...(o.helped ? { helped: true, helpUp: o.helped } : {}) });
  S.me.forEach((b: any, i: number) => { mine.slots[i] = b ? unit(b[0], b[1]) : null; });
  S.foe.forEach((b: any, i: number) => { theirs.slots[i] = b ? unit(b[0], b[1]) : null; });
  mine.hand = S.hand.map((id: string) => cardOf(gameData, id, {}, ++uid));
  theirs.hand = S.empty ? [] : S.foeHand ? S.foeHand.map((b: any) => cardOf(gameData, b[0], b[1], ++uid)) : ['duck', 'hippo', 'fox'].map((id: string) => cardOf(gameData, id, {}, ++uid));
  mine.deck = S.empty ? [] : filler.map((c: Card) => ({ ...c, uid: ++uid }));
  theirs.deck = S.empty ? [] : filler.map((c: Card) => ({ ...c, uid: ++uid }));
  mine.eggs = S.eggs; theirs.eggs = S.empty ? 0 : S.foeEggs !== undefined ? S.foeEggs : 2;
  mine.carried = (S.carried ? S.carried[0] : []).map((id: string) => cardOf(gameData, id, {}, ++uid));
  theirs.carried = (S.carried ? S.carried[1] : []).map((id: string) => cardOf(gameData, id, {}, ++uid));
  mine.placed = theirs.placed = 3;
  if (S.safe) mine.safe = 4;
  const events: any[] = [{ e: 'start', side: 0, slots: data.slots, turns: data.turns, carry: data.carry, deck: [mine.deck.length, theirs.deck.length] }];
  state.players.forEach((p: any, side: number) => {
    const draw = (card: any) => events.push({ e: 'draw', side, card: { ...card }, secret: side, left: p.deck.length });
    p.slots.forEach((u: any) => { if (u) draw(u); }); // (the screen lays a card from its hand: so each one is drawn first)
    p.slots.forEach((u: any, slot: number) => { if (u) events.push({ e: 'play', side, slot, up: u.up, card: { ...u }, now: p.eggs, ...(u.up ? {} : { secret: side }) }); });
    p.hand.forEach(draw); // (after the plays: what the hand holds when the turn begins)
    events.push({ e: 'eggs', side, now: p.eggs, got: [] });
    p.carried.forEach((card: any, i: number) => events.push({ e: 'carry', side, card, slot: -1, count: i + 1 }));
  });
  if (state.act > 1) events.push({ e: 'act', side: null, act: state.act });
  events.push({ e: 'turn', side: 0, turn: S.turn, left: data.turns + state.extra - S.turn + 1 });
  return { state, events };
}

