/**
 * @jest-environment jsdom
 */
// The race result cards: Đua Mây (game/lane-race/panel.js) and Đua Thú (game/race/panel.js) with the real view (ui/raceresult-view.js), mounted by
// ui/raceresult-card.js: the card shows for a race I was in, keeps my row and my reward, ✕ / Xong / Đua lại / Esc hide it for that race only
// ("Đua lại" opens the 🎮 card on its game), the reward lands after the card and goes after 60 s, a new race shows again, and the same data writes nothing.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({
  t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n, shownName: (n) => n, hasText: () => false,
}));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    race: { maxRacers: 3, minRacers: 2, inviteSec: 45, countdownSec: 10, mounts: { zebra: { free: true, speed: 1.2, skill: { name: 'Dash', desc: 'Fast' } } },
      spiritMount: { load: 1, speed: [1, 1.2], bodyR: { min: 0.3, max: 1, base: 0.3, perLen: 0.1 }, skill: { name: 'Gallop', desc: 'Own skill' } } },
    cloudRace: { maxPlayers: 8, lobbySec: 30, lane: { racers: 6 }, spirits: { speed: { range: [0, 1] } } },
    creatures: {},
    spirits: { species: { gau_khoi: { name: 'Gau Khoi', len: 2 } }, rarities: {}, elements: {} },
    skills: { elements: {} },
    items: {}, shop: { items: [] }, rewards: { race: { dailyLimit: 5 } },
  },
}));
jest.mock('@shared/lane-race', () => ({}));
jest.mock('@shared/validation', () => ({ MAX_WALK_SPEED: 5 }));
jest.mock('@shared/big-number', () => ({ formatGain: (n) => '+' + n }));
jest.mock('../ui/screen.js', () => ({ hudTouch: () => false }));
jest.mock('../ui/layers.js', () => ({ Layers: { top: { add: jest.fn() }, bottom: { add: jest.fn() } } }));
jest.mock('../ui/icons.js', () => ({
  pixelIcon: (name) => { if (!name) return null; const s = document.createElement('i'); s.dataset.pix = name; return s; },
  setIconText: (el, text) => { el.textContent = text; return el; },
  iconEl: () => document.createElement('p'),
}));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => 'K' + n, formatDec: (n) => String(n) }));
jest.mock('../game/duel/art.js', () => ({ pictureUrl: (id) => '/pic/' + id + '.png' }));
const mockNet = { send: jest.fn(), handlers: {} };
jest.mock('../network.js', () => ({ Network: { send: (...a) => mockNet.send(...a), on: (n, fn) => { (mockNet.handlers[n] = mockNet.handlers[n] || []).push(fn); } } }));
const mockLane = {
  state: { phase: 'result' }, listeners: new Set(), me: null, joined: true, racing: false, racers: 0, racerCount: 0, humans: 0, result: null, phase: 'result',
  countdown: null, isOrganizer: false, place: 0, item: null, lastItem: null, warn: null, skill: null, charge: 0,
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  spiritName: (id) => 'N-' + id, secondsLeft: () => 0, elapsed: () => 0, progress: () => [], nudges: () => ({ seeds: 0, notReady: 0 }),
  myMount: () => ({ id: 'gau_khoi', name: 'Gau Khoi' }), mySpirits: () => [], leave: jest.fn(), start: jest.fn(),
};
jest.mock('../game/lane-race/index.js', () => ({ LaneRace: mockLane }));
const mockRace = {
  state: { phase: 'idle', racers: [], organizer: null }, own: null, listeners: new Set(), me: null, joined: false, racerCount: 0, secs: 20,
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  get phase() { return this.state.phase || 'idle'; },
  secondsLeft() { return this.secs; }, elapsed() { return 0; }, showWait() { return 0; },
  mountCost() { return null; }, setOwn() {}, preferredMount: 'zebra',
  board: null, result: null, get standing() { return null; }, get homeCount() { return 0; }, get nextTarget() { return null; }, get myStop() { return 0; },
};
jest.mock('../game/race/index.js', () => ({ Race: mockRace, MOUNTS: [{ id: 'zebra', name: 'Zebra', rent: 0 }], skillInfo: () => null, bagCount: () => 0 }));
jest.mock('../ui/games-card.js', () => ({ GamesCard: { define: jest.fn(), render: jest.fn() } }));
const mockBooth = { open: jest.fn() };
jest.mock('../game/booth.js', () => ({ Booth: { here: () => true, open: (...a) => mockBooth.open(...a) } }));
jest.mock('../game/profile-state.js', () => ({ Profile: { guest: false, online: true } }));
jest.mock('../game/games.js', () => ({ Games: { skill: jest.fn() } }));
jest.mock('../game/config.js', () => ({ SIM_SPEED: 1 }));
jest.mock('../ui/game-hud.js', () => ({ leaveX: () => document.createElement('button') }));
const mockFrames = {};
jest.mock('../game/frame-hooks.js', () => ({ onFrame: (label, fn) => { mockFrames[label] = fn; } }));
jest.mock('../ui/big-word.js', () => ({ claimBigWord: jest.fn(), releaseBigWord: jest.fn() }));
jest.mock('../ui/input-text.js', () => ({ ti: (k) => k }));
jest.mock('../game/lane-race/skill-label.js', () => ({ skillName: () => '', skillIcon: () => '', skillLine: () => '' }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
jest.mock('../game/settings.js', () => ({ Settings: { get: () => false } }));
jest.mock('../game/lane-race/zoo-signup.js', () => ({ inPlaza: () => false, zooKey: () => '', zooSection: () => document.createElement('div') }));
jest.mock('../game/homequest/lobby.js', () => ({ Lobby: { set: jest.fn(), clear: jest.fn() } }));

beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  require('../game/lane-race/panel.js');
  require('../game/race/panel.js');
});

const cards = () => [...document.querySelectorAll('[data-ui="raceresult"]')];
const open = () => cards().filter((c) => c.closest('.ui-dock').style.display !== 'none');
const cur = () => open()[0] || document.createElement('div'); // (the card on screen: the other game's card stays built but hidden)
const ui = (name) => (name === 'raceresult' ? cur() : cur().querySelector(`[data-ui="${name}"]`));
const rowsText = () => [...cur().querySelectorAll('.rr-row')].map((r) => r.querySelector('.rr-name').textContent);
const feedLane = () => mockLane.listeners.forEach((fn) => fn());
const feedRace = () => mockRace.listeners.forEach((fn) => fn());
const press = (key = 'Escape') => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
const net = (name, arg) => (mockNet.handlers[name] || []).forEach((fn) => fn(arg));

const laneRace = (raceId, extra = {}) => ({
  raceId, zoo: false,
  list: [
    { id: 3, name: 'Sóc', spirit: 'sock', rank: 1, done: true, ms: 81450 },
    { id: 7, name: 'Me', spirit: 'gau_khoi', rank: 2, done: true, ms: 90100 },
    { id: 9, name: 'Cú', spirit: 'cu', rank: null, done: false, left: true },
  ], ...extra,
});

describe('Đua Mây result card', () => {
  beforeEach(() => {
    mockBooth.open.mockClear();
    mockLane.me = { id: 7, spirit: 'gau_khoi' };
    mockLane.result = laneRace(41);
  });

  test('nothing for a spectator (not in the race); the card shows for a racer, my row is marked and the others listed in rank order', () => {
    mockLane.me = null;
    feedLane();
    expect(open().length).toBe(0);
    mockLane.me = { id: 7, spirit: 'gau_khoi' };
    feedLane();
    expect(open().length).toBe(1);
    expect(rowsText()).toEqual(['Sóc', 'social.you', 'Cú']);
    expect(ui('raceresult-me').querySelector('.rr-name').textContent).toBe('social.you');
    expect(ui('raceresult-again')).not.toBeNull(); // (a booth race: Đua lại)
  });

  test('the reward lands after the card: my row gains it; the first-of-the-day note comes with the soft rule; it goes after 60 s', () => {
    const now = Date.now();
    const spy = jest.spyOn(Date, 'now').mockReturnValue(now);
    expect(cur().querySelector('.rr-pay .rr-gain')).toBeNull();
    net('onReward', { source: 'cloud', coins: 5000, xp: 20, code: 'cloudPayRank', params: { n: 2 } });
    const pay = ui('raceresult-me').querySelector('.rr-pay');
    expect(pay.textContent).toContain('+5000');
    expect(pay.textContent).toContain('+20 XP');
    expect(ui('raceresult-me').getAttribute('title')).toContain('cloud.lane.payRank');
    net('onGameResult', { op: 'cloud_reward', soft: { first: true } });
    expect(ui('raceresult-me').querySelector('.rr-note').textContent).toContain('cloud.lane.payFirst');
    net('onReward', { source: 'duel', coins: 99 }); // (not mine)
    expect(ui('raceresult-me').querySelector('.rr-pay').textContent).not.toContain('99');
    spy.mockReturnValue(now + 61000);
    mockFrames.cloudRaceHud(0.016); // (the per-frame hook asks for the redraw once the reward is old)
    expect(ui('raceresult-me').querySelector('.rr-gain')).toBeNull();
    spy.mockRestore();
  });

  test('same data writes nothing (a second feed, a frame tick)', () => {
    feedLane();
    const dock = open()[0].closest('.ui-dock');
    const mo = new MutationObserver(() => {});
    mo.observe(dock, { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    feedLane(); feedLane();
    mockFrames.cloudRaceHud(0.016);
    expect(mo.takeRecords().length).toBe(0);
    mo.disconnect();
  });

  test('✕ and Xong hide it for this race only; a double tap is safe; the next race shows again', () => {
    feedLane();
    const x = ui('raceresult-close');
    x.click();
    x.click();
    expect(open().length).toBe(0);
    expect(mockBooth.open).not.toHaveBeenCalled();
    feedLane(); // (the same result state arrives again: still dismissed)
    expect(open().length).toBe(0);
    mockLane.result = laneRace(42);
    feedLane();
    expect(open().length).toBe(1);
    ui('raceresult-done').click();
    expect(open().length).toBe(0);
  });

  test('Đua lại hides the card and opens the 🎮 card on Đua Mây; at Sở Thú (zoo) there is no such button', () => {
    mockLane.result = laneRace(43);
    feedLane();
    ui('raceresult-again').click();
    expect(open().length).toBe(0);
    expect(mockBooth.open).toHaveBeenCalledWith('cloud');
    mockLane.result = laneRace(44, { zoo: true });
    feedLane();
    expect(open().length).toBe(1);
    expect(ui('raceresult-again')).toBeNull();
  });

  test('Esc hides it like Xong; the result going away (a new lobby) hides it too; no overlay closes it by itself', () => {
    mockLane.result = laneRace(45);
    feedLane();
    require('../ui/overlays.js').closeAllOverlays();
    expect(open().length).toBe(1); // (not a registered overlay: other panels opening / closing leave it)
    press();
    expect(open().length).toBe(0);
    mockLane.result = laneRace(46);
    feedLane();
    expect(open().length).toBe(1);
    mockLane.result = null;
    feedLane();
    expect(open().length).toBe(0);
  });
});

const board = (raceId) => ({
  raceId,
  ranking: [
    { id: 1, name: 'Ann', mount: 'zebra', rank: 1, status: 'done', timeMs: 40200 },
    { id: 2, name: 'Me', mount: 'zebra', rank: 2, status: 'done', timeMs: 43000 },
    { id: 3, name: 'Bo', mount: 'zebra', rank: null, status: 'left' },
  ],
});

describe('Đua Thú result card', () => {
  beforeEach(() => { mockBooth.open.mockClear(); mockLane.result = null; feedLane(); mockRace.me = { id: 2, mount: 'zebra' }; mockRace.board = board(5); mockRace.result = mockRace.board; });

  test('shows the board of my race: rows in rank order, my row marked, no reward, Đua lại always there', () => {
    feedRace();
    expect(open().length).toBe(1);
    expect(rowsText()).toEqual(['Ann', 'social.you', 'Bo']);
    expect(ui('raceresult-me')).not.toBeNull();
    expect(cur().querySelector('.rr-pay .rr-gain')).toBeNull();
    expect(ui('raceresult-again')).not.toBeNull();
    expect(cur().querySelector('.rr-time').textContent).toContain('40.2');
  });

  test('same data writes nothing', () => {
    feedRace();
    const dock = open()[0].closest('.ui-dock');
    const mo = new MutationObserver(() => {});
    mo.observe(dock, { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    feedRace(); feedRace();
    expect(mo.takeRecords().length).toBe(0);
    mo.disconnect();
  });

  test('Xong hides it for this board; Đua lại opens the 🎮 card on Đua Thú; a new board shows again; Esc hides it', () => {
    feedRace();
    ui('raceresult-done').click();
    expect(open().length).toBe(0);
    feedRace();
    expect(open().length).toBe(0);
    mockRace.board = board(6); mockRace.result = mockRace.board;
    feedRace();
    expect(open().length).toBe(1);
    ui('raceresult-again').click();
    expect(open().length).toBe(0);
    expect(mockBooth.open).toHaveBeenCalledWith('race');
    mockRace.board = board(7); mockRace.result = mockRace.board;
    feedRace();
    expect(open().length).toBe(1);
    press();
    expect(open().length).toBe(0);
    mockRace.board = null; mockRace.result = null;
    feedRace();
    expect(open().length).toBe(0);
  });
});
