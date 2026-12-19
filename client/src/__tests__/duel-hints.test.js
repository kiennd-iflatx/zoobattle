/** What the combos look like on the table (game/duel/hints.js), read from the server's view as the engine makes it. */
import { hintsOf } from '../game/duel/hints.js';

const gameData = require('../../../shared/game-data');
const D = require('../../../shared/duel');
const data = gameData.duel;

/** A match with these on the table; `hand`: mine. */
function at(mine, foe, hand) {
  const { state } = D.create(data, D.countersOf(gameData), ['rung', 'lua'].map(id => D.deckCards(gameData, data.decks[id])), 3, 0);
  let uid = 500;
  const unit = (id, up = true) => ({ ...(data.tricks[id] ? D.trickCard(gameData, id) : D.beastCard(gameData, id)), uid: ++uid, up, seen: up, hpNow: 20, rest: 0, dazed: 0, since: 0, boost: 1 });
  [mine, foe].forEach((ids, side) => { state.players[side].slots = [0, 1, 2].map(i => (!ids[i] ? null : ids[i][0] === '-' ? unit(ids[i].slice(1), false) : unit(ids[i]))); });
  state.players[0].hand = hand.map(id => ({ ...(data.tricks[id] ? D.trickCard(gameData, id) : D.beastCard(gameData, id)), uid: ++uid }));
  state.players[0].eggs = 9;
  const h = hintsOf(data, D.viewFor(state, 0), D.legal(state, 0));
  return { ...h, state, uidOf: id => state.players[0].hand.find(c => c.id === id).uid };
}

test('the card that makes a big one, where it goes; a trick for a beast there', () => {
  const h = at(['chicken', 'rabbit'], [], ['cow', 'carrot', 'capybara']);
  expect(h.mine.length).toBe(2);
  expect(h.mine[0]).toMatchObject({ id: 'nong_trai', big: true, have: [0, 1], cards: [h.uidOf('cow')], slots: [2] });
  expect(h.mine[1]).toMatchObject({ id: 'tho_khong_lo', big: false, cards: [h.uidOf('carrot')] });
});
test('two of three and no card for it yet: the place only; nothing left to make: nothing', () => {
  expect(at(['tiger', 'bear'], [], ['carrot']).mine.find(m => m.big)).toMatchObject({ id: 'moc', cards: [], slots: [2] });
  expect(at(['tiger', 'eagle', 'cow'], [], []).mine).toEqual([]);
});
test('one of mine lying face down would do it', () => {
  expect(at(['lion', '-tiger'], [], []).mine[0]).toMatchObject({ id: 'vua_rung', turn: [1] });
});
test('the foe\'s: two of three; a card lying face down tells nothing', () => {
  expect(at([], ['lion', null, 'cheetah'], []).foe).toMatchObject({ have: [0, 2] });
  expect(at([], ['lion', '-cheetah'], []).foe).toBe(null);
});
test('the first of a pair, on both sides; what is charged', () => {
  const h = at(['penguin'], ['lion'], []);
  expect(h.mates).toEqual([{ side: 0, slot: 0, id: 'hai_cuc', mate: 'polar_bear' }, { side: 1, slot: 0, id: 'vua_rung', mate: 'tiger' }]);
  const { state } = at(['chicken', 'pig', 'cow'], [], []);
  state.players[0].charge = { id: 'nong_trai', uids: state.players[0].slots.map(u => u.uid), ready: true };
  const c = hintsOf(data, D.viewFor(state, 0), D.legal(state, 0));
  expect(c.charged).toEqual([{ side: 0, id: 'nong_trai', slots: [0, 1, 2], ready: true }]);
  expect(c.mine.some(m => m.big)).toBe(false);
});
