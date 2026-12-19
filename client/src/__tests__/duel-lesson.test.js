/** The duel's lesson, played through by the engine as the screen would lead it, and by a pupil who taps anything. */
import fs from 'fs';
import path from 'path';
import { lessonStep, bestNext } from '../game/duel/lesson-steps.js';

const gameData = require('../../../shared/game-data');
const D = require('../../../shared/duel');
const L = gameData.duel.lesson;

/** The lesson as the server runs it (the made table of scenes.js, the machine as it is told). */
function lesson(linh = null) {
  const rules = D.lessonRules(gameData.duel, linh), { state, events } = D.lessonTable(gameData, rules, linh, L.seed), all = [...events];
  const act = action => {
    const out = D.apply(state, 0, action);
    expect(out).not.toBe(null);
    for (let i = 0; i < 60 && !state.over && state.side === 1; i++) out.push(...D.apply(state, 1, D.scripted(state, 1, L.machine)));
    all.push(...out);
  };
  const step = () => lessonStep({ view: D.viewFor(state, 0), legal: D.legal(state, 0), goal: rules.carry });
  return { state, act, step, all };
}
const sorted = ids => ids.filter((id, i) => id !== ids[i - 1]);

test('a pupil who does what is shown meets the showcase in order and wins', () => {
  const l = lesson(), met = [];
  for (let i = 0; i < 40 && !l.state.over; i++) { const s = l.step(); met.push(s.id); l.act(s.acts[0]); }
  expect(sorted(met)).toEqual(['ambush', 'end', 'summon', 'drum', 'blast', 'end', 'finish']);
  expect(l.state.winner).toBe(0);
  const first = l.all.find(e => e.e === 'fight');
  expect(first.first).toBe('ambush');
  expect(l.all.filter(e => e.e === 'chain').length).toBe(1);
  expect(l.all.find(e => e.e === 'chain').hops.length).toBeGreaterThanOrEqual(2);
  expect(l.all.filter(e => e.e === 'mult').map(e => e.value).slice(0, 3)).toEqual([1.5, 2, 2.5]);
  for (const k of ['charge', 'combo', 'oneMore', 'finisher']) expect(l.all.some(e => e.e === k)).toBe(true);
  expect(l.state.players[0].carried.length).toBe(gameData.duel.carry);
});

test('a pupil who taps anything the screen allows still has a next thing to do, and never loses', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const l = lesson(), rnd = D.dice(seed);
    for (let i = 0; i < 300 && !l.state.over; i++) {
      const s = l.step();
      expect(s && s.acts.length > 0).toBeTruthy();
      l.act(rnd() < 0.5 ? s.acts[Math.floor(rnd() * s.acts.length)] : D.legal(l.state, 0)[Math.floor(rnd() * D.legal(l.state, 0).length)]);
    }
    expect(l.state.winner).toBe(0);
  }
});

test('the pulse points at a hunt, then a card to put down, then the end of the turn', () => {
  const view = { mine: true, over: false, players: [{ hand: [{ uid: 1, kind: 'beast' }] }] }, end = { do: 'end' }, play = { do: 'play', uid: 1, slot: 0, up: true }, hunt = { do: 'hunt', from: 0, to: 1 };
  expect(bestNext(view, [play, hunt, end])).toBe(hunt);
  expect(bestNext(view, [play, end])).toBe(play);
  expect(bestNext(view, [{ do: 'turnup', slot: 0 }, end])).toBe(end);
  expect(bestNext({ ...view, mine: false }, [end])).toBe(null);
});

test('every trick says what it does, in both languages', () => {
  for (const lang of ['vi', 'en']) {
    const pack = JSON.parse(fs.readFileSync(path.join(__dirname, `../../../shared/i18n/${lang}/duel.json`), 'utf8'));
    for (const id of Object.keys(gameData.duel.tricks)) for (const k of [`trick_${id}`, `trick_${id}_does`, `trick_${id}_about`]) expect(pack[k]).toBeTruthy();
    for (const id of ['ambush', 'end', 'drum', 'blast', 'finish']) expect(pack[`lesson_${id}`].split(' ').length).toBeLessThanOrEqual(14);
  }
});

test('her first Linh Thú is the hunter, whichever Linh Thú she can be given: the same showcase, its perk fires once', () => {
  const rare = Object.keys(gameData.spirits.species).filter(id => gameData.spirits.species[id].rarity === gameData.duel.mine.gift);
  expect(rare.length).toBeGreaterThan(0);
  for (const id of rare) {
    const l = lesson(id), met = [];
    for (let i = 0; i < 40 && !l.state.over; i++) { const s = l.step(); met.push(s.id); l.act(s.acts[0]); }
    expect(sorted(met)).toEqual(['ambush', 'end', 'summon', 'drum', 'blast', 'end', 'finish']);
    expect(l.state.winner).toBe(0);
    expect(l.all.filter(e => e.e === 'perk').map(e => [e.side, e.card.id, e.kind])).toEqual([[0, id, L.linh.perk]]);
  }
});
