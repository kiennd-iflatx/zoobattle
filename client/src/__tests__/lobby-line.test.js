/** A lobby wait is the quest line's top row while I wait; the row it displaces sits in the chip (a tap swaps them), and is back after the lobby. */
jest.mock('../network.js', () => ({ Network: { send() {}, on() {} } }));
/** A bare stand-in for a DOM node: the line only toggles hidden / classes and appends. */
class mockFake {
  constructor(tag, cls) { this.tag = tag; this.hidden = false; this.style = {}; this.children = []; this.cls = new Set(cls ? cls.split(' ') : []); this.classList = { add: c => this.cls.add(c), remove: c => this.cls.delete(c), toggle: (c, on) => { (on === undefined ? !this.cls.has(c) : on) ? this.cls.add(c) : this.cls.delete(c); }, contains: c => this.cls.has(c) }; }
  append(...a) { this.children.push(...a); }
  replaceChildren(...a) { this.children = a; }
  addEventListener() {}
  setAttribute() {}
  contains() { return false; }
}
const mockDom = () => ({ el: (tag, cls) => new mockFake(tag, cls), btn: (txt, fn, cls) => new mockFake('button', cls) });
jest.mock('../ui/dom.js', () => mockDom());
jest.mock('../ui/icons.js', () => ({ pixelIcon: () => null, setIconText: () => {} }));
jest.mock('../ui/game-hud.js', () => ({ leaveX: () => new mockFake('x') }));
jest.mock('../ui/big-number.js', () => ({ formatBig: n => String(n) }));
jest.mock('../ui/sfx-text.js', () => ({ rewardPop() {} }));
jest.mock('../audio/sound.js', () => ({ Sound: { play() {} } }));
jest.mock('../ui/hud.js', () => ({ UI: { toast() {} } }));
jest.mock('../game/player.js', () => ({ app: {} }));
jest.mock('../game/profile-state.js', () => ({ Profile: { on() {}, online: true } }));
jest.mock('../game/auto-walk.js', () => ({ AutoWalk: {} }));
jest.mock('../game/homequest/go.js', () => ({ go() {}, pulse() {} }));
jest.mock('../ui/hud-registry.js', () => jest.requireActual('../ui/hud-registry.js'));
jest.mock('../game/homequest/panel.js', () => ({ initPanel() {}, togglePanel() {}, closePanel() {} }));

import { Quest } from '../game/homequest/state.js';
import { Lobby, clockOf, lobbyLine } from '../game/homequest/lobby.js';

const spec = (over = {}) => ({ id: 'lane', icon: 'cloud_race', details: {}, leaveAsk: 'x', leaveAria: 'x', organizer: false, read: () => ({ text: '2 người · còn 12s', frac: 0.5, chip: '12s', start: false }), start() {}, leave() {}, ...over });
const open = { id: 'hunt', progress: 0, target: 2, status: 'active', coins: 1000 };
let live = null;
Quest.addLive(() => live);
beforeEach(() => { Lobby.clear(); live = null; Quest.heard({ op: 'state', intro: null, tasks: [open], week: null, goals: null, gift: { claimable: false, day: 0 } }); });

test('no lobby: the line is as before', () => {
  expect(Quest.now().what).toBe('task');
  expect(Quest.shown().chip).toBeNull();
});
test('lobby first, the displaced row (a moment with its clock) in the chip, back after the lobby', () => {
  live = { what: 'live', icon: 'star', text: 'Bước vào một đốm đom đóm sáng · 1:28', urgent: true, run() {} };
  expect(Quest.now().what).toBe('live');
  Lobby.set(spec());
  const a = Quest.shown();
  expect([a.main.what, a.main.text, a.main.frac]).toEqual(['lobby', '2 người · còn 12s', 0.5]);
  expect([a.chip.what, clockOf(a.chip.text)]).toEqual(['live', '1:28']);
  Lobby.togglePeek(); // a tap on the chip: the other row, the lobby in the chip
  const b = Quest.shown();
  expect([b.main.what, b.chip.what, b.chip.chip]).toEqual(['live', 'lobby', '12s']);
  Lobby.togglePeek(); // and back
  expect(Quest.shown().main.what).toBe('lobby');
  Lobby.clear('lane');
  expect(Quest.now().what).toBe('live');
  expect(Quest.shown().chip).toBeNull();
});
test('peeking ends with the lobby, a new lobby starts on its own row', () => {
  Lobby.set(spec());
  Lobby.togglePeek();
  expect(Quest.now().what).toBe('task');
  Lobby.clear('lane');
  Lobby.set(spec());
  expect(Quest.now().what).toBe('lobby');
});
test('"Đi săn" is not worth a chip; nothing else to say: no chip, the lobby alone', () => {
  Quest.heard({ op: 'state', intro: null, tasks: [{ ...open, status: 'claimed' }], week: null, goals: null, gift: { claimable: false, day: 0 } });
  Lobby.set(spec());
  expect(Quest.shown().chip).toBeNull();
  Lobby.togglePeek();
  expect(Quest.now().what).toBe('lobby'); // (nothing to peek at)
});
test('lobbyLine is pure', () => {
  expect(lobbyLine(null, 'o', false)).toEqual({ main: 'o', chip: null });
  expect(lobbyLine('l', 'o', false)).toEqual({ main: 'l', chip: 'o' });
  expect(lobbyLine('l', null, true)).toEqual({ main: 'l', chip: null });
});

describe('the line itself (homequest/line.js): chevron and ticker', () => {
  const { HudBar } = require('../ui/hud-registry.js');
  const line = () => HudBar.quest(); // (the HUD view's data: null = no line)
  const state = tasks => Quest.heard({ op: 'state', intro: null, tasks, week: null, goals: null, gift: { claimable: false, day: 0 } });
  beforeAll(() => {
    global.window = { addEventListener() {}, innerWidth: 1, innerHeight: 1 };
    global.MutationObserver = class { observe() {} };
    global.document = { body: new mockFake('body'), hidden: false, addEventListener() {} };
    jest.useFakeTimers();
    require('../game/homequest/line.js').initLine();
  });
  afterAll(() => jest.useRealTimers());
  const timers = () => jest.getTimerCount();
  test('a lobby row keeps the chevron: the quests stay one tap away', () => {
    Lobby.set(spec());
    expect(line()).not.toBeNull();
    expect(line().kind).toBe('lobby');
    expect(line().chevron).toBe(true);
  });
  test('the 500 ms ticker stops when the lobby ends while the line is hidden (no task left)', () => {
    document.body.cls.add('in-plaza'); // (Sở Thú, no task of its own)
    Lobby.set(spec());
    const during = timers(); // (the 20 s poll + the 500 ms ticker)
    state([{ ...open, status: 'claimed' }]); // nothing left to do
    Lobby.clear('lane'); // the lobby ends: no lobby, no row: the line hides
    expect(line()).toBeNull();
    expect(timers()).toBe(during - 1);
    document.body.cls.delete('in-plaza');
  });
});
