/** Packet tran-bai-dien: the end screen's replay pick (#5), the rising notes of a carry (#3 #4). Pure parts only. */
import { pickMoment } from '../game/duel/replay-pick.js';
import { carryNotes, beatNotes, coinNotes, nextInRun, wordOf } from '../game/duel/carry-notes.js';

const gameData = require('../../../shared/game-data');
const D = require('../../../shared/duel');
const R = gameData.duel.replay, C = gameData.duel.signing;

const fight = side => ({ e: 'fight', side });
const carry = (side, count) => ({ e: 'carry', side, count });
/** A log: the carries in order, each after its fight, then the win. */
const log = (steps, why = 'carry') => {
  const out = [{ e: 'start' }], n = [0, 0];
  for (const s of steps) { out.push(fight(s)); n[s]++; out.push(carry(s, n[s])); }
  out.push({ e: 'win', side: n[0] > n[1] ? 0 : 1, why, count: [...n] });
  return out;
};

describe('#5 which moment decides', () => {
  test('0-2 to 3-2: a comeback, the moment is the last carry and its fight', () => {
    const e = log([1, 1, 0, 0, 0]), m = pickMoment(e, R);
    expect(m).toMatchObject({ kind: 'flip', mine: true, from: [0, 2], to: [3, 2] });
    expect(e[m.at].e).toBe('fight'); expect(m.upto).toBe(m.at + 1); expect(e[m.upto]).toMatchObject({ e: 'carry', side: 0, count: 3 });
  });
  test('a loss after leading by two is a comeback of the foe (not mine)', () => {
    const m = pickMoment(log([0, 0, 1, 1, 1]), R);
    expect(m).toMatchObject({ kind: 'flip', mine: false, from: [2, 0], to: [2, 3] });
  });
  test('an even win or a close one: nothing', () => {
    expect(pickMoment(log([0, 1, 0, 1, 0]), R)).toBe(null); // (never two behind)
    expect(pickMoment(log([0, 0, 0]), R)).toBe(null);
  });
  test('a showdown without a comeback is the last moment', () => {
    expect(pickMoment(log([0, 1, 0, 1, 0], 'showdown'), R)).toMatchObject({ kind: 'last', mine: true });
  });
  test('a beast saved back counts: 2-0 down, saved to 1-0, then won', () => {
    const e = [{ e: 'start' }, fight(1), carry(1, 1), fight(1), carry(1, 2), { e: 'saved', side: 0, card: {}, count: 1 }, fight(0), carry(0, 1), fight(0), carry(0, 2), { e: 'win', side: 0, why: 'more', count: [2, 1] }];
    expect(pickMoment(e, R)).toMatchObject({ kind: 'flip', from: [0, 2], to: [2, 1] });
  });
  test('a log that starts late (a reload), a raid carry with no fight, no win: nothing', () => {
    expect(pickMoment(log([1, 1, 0, 0, 0]).slice(1), R)).toBe(null);
    const e = log([1, 1, 0, 0, 0]); e.splice(e.length - 3, 1); // (the last fight gone)
    expect(pickMoment(e, R)).toBe(null);
    expect(pickMoment(log([1, 1, 0, 0, 0]).slice(0, -1), R)).toBe(null);
    expect(pickMoment([], R)).toBe(null);
  });
  test('real matches: every pick points at a fight and the carry right after it', () => {
    const duel = gameData.duel, counters = D.countersOf(gameData), how = duel.machines[duel.watch.machine], ids = Object.keys(gameData.creatures).filter(id => gameData.creatures[id].base && D.beastCard(gameData, id));
    const deck = s => D.deckCards(gameData, { beasts: Array.from({ length: 9 }, (_, i) => ids[(s + i * 7) % ids.length]), tricks: duel.mine.tricks.slice(0, duel.deck.tricks) });
    let picked = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const rnd = D.dice(seed), { state, events } = D.create(duel, counters, [deck(seed), deck(seed + 3)], seed);
      for (let i = 0; i < 2000 && !state.over; i++) {
        const side = state.side, done = D.apply(state, side, D.think(state, side, rnd, how)) || D.apply(state, side, { do: 'end' });
        if (done) events.push(...done);
      }
      const m = pickMoment(events, R);
      if (!m) continue;
      picked++;
      expect(events[m.at].e).toBe('fight'); expect(events[m.upto].e).toBe('carry'); expect(m.upto).toBe(m.at + 1);
    }
    expect(picked).toBeGreaterThan(0); // (a comeback or a showdown does happen in 400 matches)
  });
});

describe('#4 the rising notes', () => {
  test('each beast of a run is one step higher; the third is a chord', () => {
    const one = carryNotes(C, 1), two = carryNotes(C, 2), three = carryNotes(C, C.chordAt);
    expect(one).toHaveLength(1); expect(two[0]).toBeGreaterThan(one[0]);
    expect(three).toHaveLength(C.chord.length);
    expect([...three].sort((a, b) => a - b)).toEqual(three); // (a stacked chord)
  });
  test('a long run holds on the top of the scale and never leaves it', () => {
    for (let n = 1; n < 40; n++) for (const f of carryNotes(C, n)) expect(C.scale).toContain(f);
    expect(carryNotes(C, 30)).toEqual(carryNotes(C, 31));
  });
  test('the lead-in climbs to the beast\'s own note and the coins climb the scale', () => {
    for (const n of [1, 2, 3, 5]) {
      const lead = beatNotes(C, n);
      expect(lead).toHaveLength(C.beats - 1);
      expect(lead[lead.length - 1]).toBeLessThanOrEqual(Math.min(...carryNotes(C, n)));
      const coins = coinNotes(C, n);
      expect(coins).toHaveLength(C.coins);
      coins.forEach((f, i) => { if (i) expect(f).toBeGreaterThanOrEqual(coins[i - 1]); });
    }
  });
  test('a run goes on while the pause is short, a long one starts it again', () => {
    const run = { n: 0, at: 0 };
    expect(nextInRun(run, 1000, C)).toBe(1);
    expect(nextInRun(run, 1000 + C.runMs, C)).toBe(2);
    expect(nextInRun(run, 1000 + C.runMs * 3, C)).toBe(1);
  });
});

describe('#3 what the carrying brought', () => {
  test('a set first, then a new beast, then a star, else nothing; the wordings rotate through three', () => {
    expect(wordOf({ fresh: true }, true).kind).toBe('set');
    const keys = [0, 1, 2, 3].map(() => wordOf({ fresh: true }, false).key);
    expect(new Set(keys).size).toBe(3); expect(keys[3]).toBe(keys[0]);
    expect(wordOf({ fresh: false, starUp: true }, false).kind).toBe('star');
    expect(wordOf({ fresh: false, starUp: false }, false)).toBe(null);
    expect(wordOf(null, false)).toBe(null);
  });
});
