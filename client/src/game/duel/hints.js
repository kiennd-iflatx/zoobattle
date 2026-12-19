/**
 * What the combos look like right now (pure; glow.js draws it): which one a card of mine would complete, which ones are
 * charged, what the foe is about to have. Read from the server's view and its list of what may be done.
 */
import { comboOf, isBig, madeBy, mayFire, partOf, sizeOf, trickCombos } from '@shared/duel/combos';

const beasts = p => p.slots.map((u, slot) => (u && !u.hid && u.kind === 'beast' && u.up && !u.dazed ? { id: u.id, el: u.el, slot } : null)).filter(Boolean);
const MOST = 2;

/**
 * @returns {{ mine: object[], foe: object | null, mates: object[], charged: object[] }}
 *   mine: the one or two nearest done: { id, big, have: [slots], cards: [uid that would do it], slots: [where], turn: [slots of mine to turn up] }
 *   foe: the big one the foe lacks one beast of: { id, have: [slots] }; mates: a face-up beast whose partner of a pair is not
 *   there yet, one a side: { side, slot, id, mate: beast id }; charged: { side, id, slots, ready }
 */
export function hintsOf(data, view, legal) {
  const out = { mine: [], foe: null, mates: [], charged: [] };
  if (!view || !data.comboRules.on) return out;
  const sides = [0, 1].map(s => view.players[s]), open = sides.map(beasts);
  sides.forEach((p, side) => { if (p.charge) out.charged.push({ side, ...p.charge }); });
  // mine: what each card, where it may go, would make
  const me = sides[0], traps = me.slots.filter(u => u && u.kind === 'trick').map(u => u.id), got = new Map();
  const take = (id, key, v) => {
    const c = data.combos[id], big = isBig(c);
    if (big && me.charge) return;
    if (!got.has(id)) got.set(id, { id, big, have: partOf(c, open[0]).map(b => b.slot), cards: new Set(), slots: new Set(), turn: new Set() });
    got.get(id)[key].add(v);
  };
  for (const a of legal || []) {
    const card = a.uid !== undefined && me.hand.find(c => c.uid === a.uid);
    if (a.do === 'play' && card && card.kind === 'beast' && a.up) for (const id of madeBy(data, open[0], { id: card.id, el: card.el, slot: a.slot }, me.called, traps)) { take(id, 'cards', a.uid); if (got.has(id)) got.get(id).slots.add(a.slot); }
    else if (a.do === 'play' && card && card.kind === 'trick') for (const id of trickCombos(data, card.id, open[0], me.called)) take(id, 'cards', a.uid);
    else if (a.do === 'use' && card) for (const id of trickCombos(data, card.id, a.side === 0 ? open[0].filter(b => b.slot === a.slot) : open[0], me.called)) take(id, 'cards', a.uid);
    else if (a.do === 'turnup') { const u = me.slots[a.slot]; if (u) for (const id of madeBy(data, open[0], { id: u.id, el: u.el, slot: a.slot }, me.called, traps)) take(id, 'turn', a.slot); }
  }
  // none of my cards does: a big one that only lacks one, with a free place for it
  const empty = me.slots.map((u, i) => (u ? -1 : i)).filter(i => i >= 0), near = side => Object.entries(data.combos).find(([id, c]) => isBig(c) && c.kind !== 'ring' && !sides[side].called.includes(id) && mayFire(data, sides[side].called, true) && partOf(c, open[side]).length === sizeOf(c) - 1);
  if (empty.length && !me.charge && ![...got.values()].some(x => x.big)) { const n = near(0); if (n) got.set(n[0], { id: n[0], big: true, have: partOf(n[1], open[0]).map(b => b.slot), cards: new Set(), slots: new Set(empty), turn: new Set() }); }
  const list = [...got.values()].map(x => ({ ...x, cards: [...x.cards], slots: [...x.slots], turn: [...x.turn] }));
  const done = list.filter(x => x.cards.length || x.turn.length), first = big => (done.find(x => x.big === big) || list.find(x => x.big === big));
  out.mine = [first(true), first(false)].filter(Boolean).slice(0, MOST);
  if (!sides[1].charge) { const n = near(1); if (n && !comboOf(data, open[1], true, sides[1].called)) out.foe = { id: n[0], have: partOf(n[1], open[1]).map(b => b.slot) }; }
  // the first of a pair: softly, on both sides
  for (const side of [0, 1]) {
    if (!mayFire(data, sides[side].called, false)) continue;
    for (const b of open[side]) {
      const e = Object.entries(data.combos).find(([id, c]) => c.kind === 'pair' && !sides[side].called.includes(id) && c.of.some(l => l.includes(b.id)) && partOf(c, open[side]).length === 1);
      if (!e) continue;
      out.mates.push({ side, slot: b.slot, id: e[0], mate: e[1].of.find(l => !l.includes(b.id))[0] });
      break;
    }
  }
  return out;
}
