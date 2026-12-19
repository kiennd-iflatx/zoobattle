/** The quest line picks only what she can act on now (game/homequest/pick.js, state.js now()): a Sở Thú moment that is not on, nothing to find, nobody to challenge, an egg still hatching wait in the panel with a "when" note. */
jest.mock('../network.js', () => ({ Network: { send() {}, on() {} } }));
import { whenKey, firstDoable } from '../game/homequest/pick.js';
import { Quest } from '../game/homequest/state.js';
import { smartRows } from '../game/homequest/smart.js';
import * as Hooks from '../game/feature-hooks.js';

const zooState = tasks => ({ op: 'state', tasks });
const task = (id, status = 'active') => ({ id, progress: 0, target: 1, status, coins: 10000 });

describe('whenKey', () => {
  test('the moment and the people each wait on their fact', () => {
    expect(whenKey('zooMoment', { moment: false, people: 1 })).toBe('homequest.whenMoment');
    expect(whenKey('zooMoment', { moment: true })).toBeNull();
    expect(whenKey('zooDuel', { people: 0 })).toBe('homequest.whenPeople');
    expect(whenKey('zooRace', { moment: false, people: 0 })).toBeNull(); // (the race is entered any time)
  });
});
describe('firstDoable', () => {
  test('skips claimed and waiting rows', () => {
    expect(firstDoable([{ id: 'a', claimed: true }, { id: 'b', wait: true }, { id: 'c' }]).id).toBe('c');
    expect(firstDoable([{ id: 'b', wait: true }])).toBeNull();
  });
});
describe('Quest.now in Sở Thú', () => {
  let ctx;
  beforeEach(() => { global.document = { body: { classList: { contains: c => c === 'in-plaza' } } }; ctx = { moment: false, people: 1 }; Quest.setZooCtx(() => ctx); });
  afterEach(() => { delete global.document; });
  test('with only the moment left and none on: no pick, the row waits with its note', () => {
    Quest.heard(zooState([task('zooDuel', 'claimed'), task('zooRace', 'claimed'), task('zooMoment')]));
    expect(Quest.now()).toBeNull();
    expect(Quest.zoo().find(r => r.id === 'zooMoment')).toMatchObject({ wait: true, when: 'khi có khoảnh khắc' });
  });
  test('a doable task is picked over a waiting one; a moment that is on makes it doable', () => {
    Quest.heard(zooState([task('zooMoment'), task('zooRace')]));
    expect(Quest.now().id).toBe('zooRace');
    ctx = { ...ctx, moment: true };
    Quest.heard(zooState([task('zooMoment')]));
    expect(Quest.now().id).toBe('zooMoment');
  });
});
describe('an egg still hatching', () => {
  test('is not said at all; a ready one is the pick', () => {
    expect(smartRows({ jar: null, egg: { ms: 600000, ready: false }, up: 0 }, null, 0, id => id)).toEqual([]);
    expect(firstDoable(smartRows({ jar: null, egg: { ms: -1, ready: true }, up: 0 }, null, 0, id => id)).text).toBe('Trứng nở được rồi!');
  });
});
describe('at home the same tasks of Sở Thú are on the list, and in Sở Thú only they are', () => {
  test('Quest.zoo() = the day\'s tasks flagged zoo', () => {
    global.document = { body: { classList: { contains: () => false } } };
    Quest.heard(zooState([task('win'), task('penFeed'), task('zooDuel')]));
    expect(Quest.tasks().map(r => r.id)).toEqual(['win', 'penFeed', 'zooDuel']);
    expect(Quest.zoo().map(r => r.id)).toEqual(['zooDuel']);
    delete global.document;
  });
});
