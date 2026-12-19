/**
 * What a side may SEE of the rules, from the one place that knows them (pure; the screen draws it and works nothing out):
 * which of my beasts may hunt and, when not, WHY; which cards are face down and why; whose turn it is; who strikes first in a fight.
 * Input is `viewFor` (what that side may know) plus the server's own `legal` list: the claw is what the server says may be done,
 * the reason is the first rule (luat-bai.md B15) that holds. Needs nothing a side may not know.
 */
import type { Action, DuelData, Hidden, Side, Unit } from './types.ts';
import type { View } from './engine.ts';

/** Why a beast of mine may not hunt now, the first that holds. `spent`: another beast of mine has hunted (the turn's hunts are used). */
export type Why = 'notYourTurn' | 'stunned' | 'fresh' | 'hunted' | 'spent' | 'shielded' | 'noTargets';
export interface Mine {
  slot: number; beast: boolean; canAttack: boolean; why: Why | null;
  /** nobody may hunt this card of mine now (a combo's cover on my side) */ covered: boolean;
  /** own turns it still sits out (stunned), or turns it waits (fresh) */ turns: number;
  /** what made it dizzy (a trick's or a combo's id), or '' */ by: string;
}
export interface Theirs {
  slot: number; faceDown: boolean;
  /** 'secret': a card the foe has not shown (a beast it hides, or a trap: traps are always laid face down) */ why: 'secret' | null;
  /** nobody may hunt it this turn (a combo's cover), and what gave it */ covered: boolean; by: string;
}
export interface RulesView { turnOf: Side; mine: boolean; over: boolean; turn: number; left: number; /** 1 Dạo đầu, 2 Giao tranh, 3 Giờ Định Đoạt (also after a reload) */ act: number; /** the blast multiplier now, most captures this turn, captures made this turn by me */ mult: number; cap: number; gained: number; /** may I rush-hatch now */ hatch: boolean; units: Mine[]; foes: Theirs[]; huntsLeft: number }

const isHid = (u: Unit | Hidden | null): u is Hidden => !!u && (u as Hidden).hid === true;

/** @param view `viewFor(state, side)` (side 0 on the screen) @param legal what the server says that side may do now */
export function rulesView(data: DuelData, view: View, legal: Action[], side: Side = 0): RulesView {
  const me = view.players[side], foe = view.players[side === 0 ? 1 : 0], D = data.hunt;
  const open = view.mine && !view.over, hasTargets = foe.slots.some(Boolean);
  const may = (slot: number) => legal.some(a => a.do === 'hunt' && a.from === slot);
  const units: Mine[] = me.slots.map((u, slot) => {
    if (!u || isHid(u)) return { slot, beast: false, canAttack: false, why: null, covered: !!u && me.safe > 0, turns: 0, by: '' };
    const beast = u.kind === 'beast', canAttack = beast && may(slot);
    let why: Why | null = null, turns = 0;
    if (beast && !canAttack) {
      const wait = D.wait - (view.turn - u.since);
      if (!open) why = 'notYourTurn';
      else if (u.dazed > 0) { why = 'stunned'; turns = u.dazed; }
      else if (wait > 0) { why = 'fresh'; turns = wait; }
      else if (view.hunts >= D.perTurn) why = u.rest > 0 ? 'hunted' : 'spent'; // (the one that hunted still rests: it laid no egg)
      else if (foe.safe > 0) why = 'shielded';
      else if (!hasTargets) why = 'noTargets';
    }
    return { slot, beast, canAttack, why, covered: me.safe > 0, turns, by: why === 'stunned' ? u.stun || '' : why === 'shielded' ? foe.safeBy || '' : '' };
  });
  const foes: Theirs[] = foe.slots.map((u, slot) => ({ slot, faceDown: !!u && (isHid(u) || !u.up), why: u && (isHid(u) || !u.up) ? 'secret' : null, covered: !!u && foe.safe > 0, by: foe.safe > 0 ? foe.safeBy || '' : '' }));
  return { turnOf: view.side, mine: open && view.side === side, over: view.over, turn: view.turn, left: view.left, act: view.act, mult: view.mult, cap: view.cap, gained: view.gained[side], hatch: legal.some(a => a.do === 'hatch'), units, foes, huntsLeft: Math.max(0, D.perTurn - view.hunts) };
}

/** The `fight` event says who struck first (`lead`: 0 = the hunter, `a`; 1 = the hunted, `b`) and why (`first`: 'hunter' | 'ambush' | 'lower' | 'second'); the side and slot of that card. */
export function firstStriker(ev: { a: { side: Side; slot: number }; b: { side: Side; slot: number }; lead?: 0 | 1; first?: string }): { side: Side; slot: number; index: 0 | 1; why: string } {
  const index = ev.lead === 1 ? 1 : 0, x = index ? ev.b : ev.a;
  return { side: x.side, slot: x.slot, index, why: ev.first || (index ? 'ambush' : 'hunter') };
}
