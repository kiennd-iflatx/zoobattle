/** Đấu Linh Thú: the startup check of game-data `duel` (server only). @returns what is wrong, one line each. */
import { beastCard, rarityOf, type GameData } from './cards.ts';
import { checkCombos } from './combos.ts';
import { checkHomes } from './homes.ts';
import { checkLesson } from './lesson.ts';
import { checkActs } from './acts.ts';
import { checkProgress } from './progress.ts';

/** What a trick may do: how much of it makes sense. */
const OPS: Record<string, (e: any) => boolean> = {
  stop: () => true, guard: () => true, peek: () => true, recall: () => true, tire: e => e.turns >= 1, hurt: e => e.share > 0 && e.share < 1, heal: e => e.share > 0 && e.share <= 1,
  boost: e => e.mult > 1 && e.mult <= 4, reflect: e => e.mult > 0 && e.mult <= 4, egg: e => e.n >= 1, steal: e => e.n >= 1, draw: e => e.n >= 1, shield: e => e.n >= 1,
};
/** Whom a bait may be used on, and what only works on one of them. */
const TARGETS = ['own', 'foeDown', 'foeUp', 'foe'];
const SHOW = ['intro', 'turn', 'egg', 'draw', 'play', 'aim', 'flip', 'burst', 'roar', 'wind', 'lunge', 'stop', 'back', 'cutin', 'counterStop', 'faint', 'carry', 'trap', 'bait', 'rob', 'raid', 'charge', 'saved', 'perk', 'grit', 'gap'];

export function checkDuel(data: GameData): string[] {
  const D = data.duel, bad: string[] = [];
  if (!D) return ['duel: missing'];
  const num = (path: string, v: unknown, lo: number, hi: number, whole = false) => {
    if (typeof v !== 'number' || !(v >= lo && v <= hi) || (whole && v !== Math.floor(v))) bad.push(`duel.${path} must be a ${whole ? 'whole ' : ''}number ${lo}..${hi}`);
  };
  for (const [k, lo, hi] of [['turns', 2, 30], ['turnSeconds', 5, 300], ['keepSeconds', 0, 600], ['pendingHours', 1, 720], ['revealTurns', 0, 10], ['hand', 1, 6], ['handMax', 1, 10], ['slots', 1, 5], ['carry', 1, 9]] as const) num(k, D[k], lo, hi, true);
  for (const [k, v] of Object.entries(D.eggs || {})) num(`eggs.${k}`, v, 0, 20, true);
  for (const k of ['perTurn', 'perBeast', 'layMax', 'hold', 'lost', 'second'] as const) if (!D.eggs || D.eggs[k] === undefined) bad.push(`duel.eggs.${k} missing`);
  for (const k of ['perTurn', 'rest', 'wait', 'empty'] as const) num(`hunt.${k}`, D.hunt && D.hunt[k], 0, 5, true);
  if (!D.hunt || (D.hunt.bare !== 'steal' && D.hunt.bare !== 'eggs')) bad.push('duel.hunt.bare: steal or eggs');
  num('hunt.bareFrom', D.hunt && D.hunt.bareFrom, 1, 12, true);
  num('fight.counter', D.fight && D.fight.counter, 0, 2); num('fight.skillEvery', D.fight && D.fight.skillEvery, 1, 20, true);
  num('fight.skillPower', D.fight && D.fight.skillPower, 1, 4); num('fight.maxBlows', D.fight && D.fight.maxBlows, 2, 40, true);
  num('handBeasts', D.handBeasts, 0, D.hand, true); num('deck.perElement', D.deck && D.deck.perElement, 1, 9, true);
  if (D.deck && D.deck.perElement * 5 < D.deck.beasts) bad.push('duel.deck.perElement: five elements must be able to fill a deck');
  const A = D.acts;
  for (const k of ['carryMax', 'chainExtra', 'multPlus'] as const) if (!A || !Array.isArray(A[k]) || A[k].length !== 3) bad.push(`duel.acts.${k}: three numbers (one for each act)`);
  else A[k].forEach((v, i) => num(`acts.${k}.${i}`, v, 0, 9, k !== 'multPlus'));
  if (A && A.carryMax && A.carryMax.some(v => v < 1)) bad.push('duel.acts.carryMax: at least 1 in every act');
  const CH = D.chain;
  num('chain.start', CH && CH.start, 1, 4); num('chain.step', CH && CH.step, 0, 2); num('chain.max', CH && CH.max, CH && CH.start, 6);
  num('fight.ambushBlow', D.fight && D.fight.ambushBlow, 0.3, 1.5); num('fight.ambushAge', D.fight && D.fight.ambushAge, 0, 5, true); num('chain.minFlat', CH && CH.minFlat, 0, 50); num('chain.minShare', CH && CH.minShare, 0, 1);
  num('overtime.turns', D.overtime && D.overtime.turns, 1, 10, true); num('overtime.eggs', D.overtime && D.overtime.eggs, 0, 5, true);
  num('hatch.eggs', D.hatch && D.hatch.eggs, 1, 10, true); num('hatch.perTurn', D.hatch && D.hatch.perTurn, 1, 5, true);
  num('preview.close', D.preview && D.preview.close, 0, 1);
  if (D.hunt && A && D.hunt.bareFrom >= D.turns - D.revealTurns + 1) bad.push('duel.hunt.bareFrom: before the last act (turns - revealTurns + 1)');
  const C = D.card || {}, part = (k: 'mid' | 'power' | 'role' | 'eggs' | 'rank', name: string) => C[k] && (C[k] as Record<string, number>)[name];
  for (const [k, lo, hi] of [['hp', 1, 200], ['atk', 1, 100], ['own', 0, 2], ['build', 0, 2], ['starShare', 0, 2]] as const) num(`card.${k}`, C[k], lo, hi);
  for (const k of ['hp', 'atk']) num(`card.mid.${k}`, part('mid', k), 1, 1000);
  for (const r of new Set(['common', ...data.spirits.rarityOrder, ...Object.keys(data.creatures).filter(id => data.creatures[id].base).map(id => rarityOf(data, id))])) {
    num(`card.rank.${r}`, part('rank', r), 0, 10); num(`card.power.${r}`, part('power', r), 0.2, 5); num(`card.eggs.${r}`, part('eggs', r), 0, 10, true);
  }
  num('card.atkWorth', C.atkWorth, 0.5, 2);
  for (const el of Object.keys(data.spirits.elements)) num(`card.element.${el}`, C.element && C.element[el], 0.5, 1.5);
  for (const r of data.creatureRules.roles) num(`card.role.${r}`, part('role', r), 0.2, 5);
  for (const [id, t] of Object.entries(D.tricks || {})) {
    if (t.kind !== 'trap' && t.kind !== 'bait') bad.push(`duel.tricks.${id}.kind: trap or bait`);
    if (t.kind === 'bait' && !TARGETS.includes(t.target || '')) bad.push(`duel.tricks.${id}.target: ${TARGETS.join(' | ')}`);
    num(`tricks.${id}.eggs`, t.eggs, 0, 10, true);
    if (!Array.isArray(t.do) || !t.do.length) bad.push(`duel.tricks.${id}.do is empty`);
    for (const d of t.do || []) {
      if (!Object.prototype.hasOwnProperty.call(OPS, d.op)) bad.push(`duel.tricks.${id}.do: unknown op ${d.op}`);
      else if (!OPS[d.op](d)) bad.push(`duel.tricks.${id}.do: ${JSON.stringify(d)} is not right`);
      if (d.op === 'recall' && t.target !== 'own') bad.push(`duel.tricks.${id}.do: recall works on one's own`);
    }
  }
  const PERK = ['egg', 'steal', 'draw', 'reveal', 'save', 'heal', 'hurt', 'tire', 'grow'], P = D.perks;
  if (!P || !P.kinds || !P.of) bad.push('duel.perks: kinds and of');
  else {
    num('perks.most', P.most, 1, 20, true);
    for (const [k, v] of Object.entries(P.kinds)) for (const d of v.do || []) if (!PERK.includes(d.op) || (OPS[d.op] && !OPS[d.op](d))) bad.push(`duel.perks.kinds.${k}: ${JSON.stringify(d)} is not right`);
    for (const id of Object.keys(data.spirits.species)) if (!P.kinds[P.of[id]]) bad.push(`duel.perks.of.${id}: a kind of duel.perks.kinds`);
    for (const id of Object.keys(P.of)) if (!data.spirits.species[id]) bad.push(`duel.perks.of.${id}: not a Linh Thú`);
  }
  num('grit.hp', D.grit && D.grit.hp, 1, 20, true);
  for (const [id, deck] of Object.entries(D.decks || {})) {
    for (const b of deck.beasts) { const one = typeof b === 'string' ? b : b.id; if (!beastCard(data, one)) bad.push(`duel.decks.${id}: unknown creature ${one}`); }
    for (const tr of deck.tricks) if (!D.tricks[tr]) bad.push(`duel.decks.${id}: unknown trick ${tr}`);
    if (deck.beasts.length !== D.deck.beasts || deck.tricks.length !== D.deck.tricks) bad.push(`duel.decks.${id}: ${D.deck.beasts} beasts and ${D.deck.tricks} tricks`);
  }
  if (Object.keys(D.decks || {}).length < 2) bad.push('duel.decks: at least two');
  for (const [id, m] of Object.entries(D.machines || {})) for (const k of ['blunder', 'bluff', 'nerve', 'sets', 'lazy', 'dare'] as const) num(`machines.${id}.${k}`, m[k], 0, 1);
  for (const [id, m] of Object.entries(D.machines || {})) for (const k of ['hide', 'fear', 'flip', 'traps'] as const) if (m[k] !== undefined) num(`machines.${id}.${k}`, m[k], 0, 1); else if (k === 'hide' && m.holds) bad.push(`duel.machines.${id}.holds needs hide`);
  if (!D.machines || !D.machines[D.watch && D.watch.machine]) bad.push('duel.watch.machine: unknown');
  const T = D.stickers, all = T ? [...T.start, ...T.more] : [];
  if (!all.length || new Set(all).size !== all.length) bad.push('duel.stickers: start and more, each sticker once');
  else {
    num('stickers.cooldown', T.cooldown, 0, 60);
    for (const k of ['fly', 'stay', 'fan'] as const) num(`stickers.show.${k}`, T.show[k], 0, 20000);
    const M = T.machine, known = (path: string, ids: string[]) => { for (const id of ids) if (!all.includes(id)) bad.push(`duel.stickers.machine.${path}: unknown sticker ${id}`); };
    num('stickers.machine.often', M.often, 0, 10); num('stickers.machine.gap', M.gap, 0, 300); num('stickers.machine.idle', M.idle, 1, 300);
    if (!Array.isArray(M.reply) || !(M.reply[0] >= 0 && M.reply[1] >= M.reply[0] && M.reply[1] <= 20000)) bad.push('duel.stickers.machine.reply: [lo, hi] ms');
    for (const [id, m] of Object.entries(M.moments)) { num(`stickers.machine.moments.${id}.chance`, m.chance, 0, 1); known(`moments.${id}`, m.of); if (!m.of.length) bad.push(`duel.stickers.machine.moments.${id}.of is empty`); }
    for (const [id, m] of Object.entries(M.tempers)) { num(`stickers.machine.tempers.${id}.often`, m.often, 0, 10); known(`tempers.${id}`, m.likes); }
    if (!Object.keys(M.tempers).length) bad.push('duel.stickers.machine.tempers: at least one');
  }
  for (const k of SHOW) num(`show.${k}`, D.show && D.show[k], 0, 20000);
  num('show.beast', D.show && D.show.beast, 0.3, 2); num('show.again', D.show && D.show.again, 0.2, 1);
  return bad.concat(checkCombos(data), checkHomes(data), checkLesson(data), checkActs(data), checkProgress(data));
}
