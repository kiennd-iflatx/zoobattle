/**
 * @jest-environment jsdom
 */
// The Animal Race glue (game/race/panel.js) with the real view (ui/racelobby-view.js): every callback of the view reaches the same Race call
// the old chips and buttons made (open / join / setMount / leave, the remembered mount), the 🎮 card closes after Open / Join, the lobby
// drop-down under the quest line shows the joined mode, and the same data writes nothing.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({
  t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n, shownName: (n) => n, hasText: () => false,
}));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    race: { maxRacers: 3, minRacers: 2, inviteSec: 45, countdownSec: 10, mounts: { zebra: { free: true, speed: 1.2, skill: { name: 'Dash', desc: 'Fast' } }, lion: { free: false, rent: 15000, speed: 1.3, skill: { name: 'Roar', desc: 'Loud' } } },
      spiritMount: { load: 1, speed: [1, 1.2], bodyR: { min: 0.3, max: 1, base: 0.3, perLen: 0.1 }, skill: { name: 'Gallop', desc: 'Own skill' } } },
    cloudRace: { spirits: { speed: { range: [0, 1] } } },
    creatures: {},
    spirits: { species: { gau_khoi: { name: 'Gau Khoi', len: 2 } } },
    items: {}, shop: { items: [] }, rewards: { race: { dailyLimit: 5 } },
  },
}));
jest.mock('@shared/validation', () => ({ MAX_WALK_SPEED: 5 }));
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
const mockRace = {
  state: { phase: 'idle', racers: [], organizer: null }, own: null, listeners: new Set(), me: null, joined: false, racerCount: 0, secs: 20,
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  get phase() { return this.state.phase || 'idle'; },
  secondsLeft() { return this.secs; }, elapsed() { return 0; }, showWait() { return 0; },
  mountCost(id) { return id === 'zebra' ? 'free' : id === 'lion' ? 'rent' : null; },
  open: jest.fn(), join: jest.fn(), setMount: jest.fn(), leave: jest.fn(),
  setOwn(list) { this.own = list; },
  preferredMount: 'zebra',
  get board() { return null; }, get standing() { return null; }, get homeCount() { return 0; },
  get nextTarget() { return null; }, get myStop() { return 0; },
};
jest.mock('../game/race/index.js', () => ({
  Race: mockRace,
  MOUNTS: [{ id: 'zebra', name: 'Zebra', rent: 0 }, { id: 'lion', name: 'Lion', rent: 15000 }],
  skillInfo: () => null, bagCount: () => 0,
}));
const mockCard = { def: null, render: jest.fn() };
jest.mock('../ui/games-card.js', () => ({ GamesCard: { define: (d) => { mockCard.def = d; }, render: (...a) => mockCard.render(...a) } }));
const mockBooth = { here: true };
jest.mock('../game/booth.js', () => ({ Booth: { here: () => mockBooth.here, open: jest.fn() } }));
jest.mock('../game/profile-state.js', () => ({ Profile: { guest: false, online: true } }));
jest.mock('../game/games.js', () => ({ Games: { skill: jest.fn() } }));
jest.mock('../game/config.js', () => ({ SIM_SPEED: 1 }));
jest.mock('../ui/overlays.js', () => ({ onEscape: jest.fn() }));
jest.mock('../ui/game-hud.js', () => ({ leaveX: () => document.createElement('button') }));

let Profile, Lobby, now;
const MSGMOCK = null;
void MSGMOCK;

beforeAll(() => {
  jest.useFakeTimers();
  window.requestAnimationFrame = () => 0;
  ({ Profile } = require('../game/profile-state.js'));
  ({ Lobby } = require('../game/homequest/lobby.js'));
  require('../game/race/panel.js');
});
beforeEach(() => {
  mockRace.state = { phase: 'idle', racers: [], organizer: null };
  mockRace.own = null; mockRace.me = null; mockRace.joined = false; mockRace.racerCount = 0;
  mockBooth.here = true; Profile.guest = false; Profile.online = true;
  mockRace.open.mockClear(); mockRace.join.mockClear(); mockRace.setMount.mockClear(); mockRace.leave.mockClear();
  mockNet.send.mockClear(); mockCard.render.mockClear();
  mockRace.preferredMount = 'zebra';
  jest.advanceTimersByTime(4000); // (a pressed Open / Join comes back after 3 s when the server said no)
  now = 0; void now;
});

const ui = (root, name) => root.querySelector(`[data-ui="${name}"]`);
const chip = (root, id) => root.querySelector(`[data-act="mount"][data-id="${id}"]`);

/** Build the race block the way the 🎮 card does and run its live functions. */
function section() {
  const close = jest.fn();
  const live = [];
  const node = mockCard.def.section(fn => live.push(fn), close);
  document.body.append(node);
  const tick = () => live.forEach(fn => fn());
  tick();
  return { node, close, tick };
}
const lobbyDrop = () => Lobby.spec && Lobby.spec.details;
/** Change the race state and tell the panel (the game's own subscribers). */
const feed = () => mockRace.listeners.forEach(fn => fn());

describe('race block in the 🎮 card: sign-up', () => {
  afterEach(() => { document.body.replaceChildren(); });

  test('Open sends the picked mount once and closes the card (double tap = one send)', () => {
    const { node, close } = section();
    const open = ui(node, 'racelobby-open');
    expect(open).not.toBeNull();
    open.click(); open.click();
    expect(mockRace.open).toHaveBeenCalledTimes(1);
    expect(mockRace.open).toHaveBeenCalledWith('zebra');
    expect(close).toHaveBeenCalledTimes(1);
    expect(open.disabled).toBe(true); // (waits until the host feeds another mode)
  });

  test('a mount chip is remembered on this device and the card redraws; Open then uses it', () => {
    const { node } = section();
    expect(ui(node, 'racelobby-mount')).not.toBeNull();
    chip(node, 'lion').click();
    expect(mockRace.preferredMount).toBe('lion'); // (the real setter writes it to this device)
    expect(mockCard.render).toHaveBeenCalled();
    mockCard.render.mockClear();
    const again = section();
    expect(chip(again.node, 'lion').classList.contains('is-on')).toBe(true);
    ui(again.node, 'racelobby-open').click();
    expect(mockRace.open).toHaveBeenCalledWith('lion');
  });

  test('rent shows on the chip (formatBig), my own Linh Thú come first once the server answered', () => {
    mockRace.setOwn([{ id: 'gau_khoi', s: 3 }]);
    const { node } = section();
    expect(chip(node, 'lion').textContent).toContain('K15000');
    const mine = ui(node, 'racelobby').querySelector('.rl-chips-mine [data-id="gau_khoi"]');
    expect(mine).not.toBeNull();
    expect(mine.textContent).toContain('★★★');
  });

  test('asks the server for my own Linh Thú once, and the answer redraws', () => {
    section();
    const asks = mockNet.send.mock.calls.filter(c => c[1] && c[1].type === 'mine');
    expect(asks.length).toBeLessThanOrEqual(1);
    mockNet.handlers.onGameMsg.forEach(fn => fn({ game: 'race', type: 'mine', payload: { list: [{ id: 'gau_khoi', s: 2 }] } }));
    expect(mockRace.own).toEqual([{ id: 'gau_khoi', s: 2 }]);
    expect(mockCard.render).toHaveBeenCalled();
  });

  test('a guest / no booth: only the reason line, no Open button (the old card hid the mounts too)', () => {
    Profile.guest = true;
    const { node } = section();
    expect(ui(node, 'racelobby-open')).toBeNull();
    expect(node.textContent).toContain('racep.whyGuest');
    expect(node.querySelector('[data-act="mount"]')).toBeNull();
    Profile.guest = false; mockBooth.here = false;
    expect(section().node.textContent).toContain('racep.whyBooth');
  });

  test('same data writes nothing', () => {
    const { node, tick } = section();
    const seen = new MutationObserver(() => {});
    seen.observe(node, { subtree: true, childList: true, attributes: true, characterData: true });
    tick(); tick();
    expect(seen.takeRecords()).toHaveLength(0);
    seen.disconnect();
  });
});

describe('race block in the 🎮 card: an open lobby', () => {
  afterEach(() => { document.body.replaceChildren(); });
  const openLobby = (n) => {
    mockRace.state = { phase: 'invite', raceId: 'r1', organizer: { name: 'Nana' }, racers: Array.from({ length: n }, (_, i) => ({ id: i + 1, name: 'P' + i, mount: 'zebra', status: 'in' })) };
    mockRace.racerCount = n;
  };

  test('Join sends the picked mount and closes the card; left racers are not counted', () => {
    openLobby(2);
    mockRace.state.racers.push({ id: 9, name: 'Gone', mount: 'zebra', status: 'left' });
    const { node, close } = section();
    chip(node, 'zebra').click(); // (the module remembers the last pick across tests)
    expect(node.querySelectorAll('.rl-seat:not(.rl-ghost)')).toHaveLength(2);
    ui(node, 'racelobby-join').click();
    expect(mockRace.join).toHaveBeenCalledWith('zebra');
    expect(close).toHaveBeenCalledTimes(1);
  });

  test('a full lobby dims Join (no click)', () => {
    openLobby(3);
    const { node } = section();
    const join = ui(node, 'racelobby-join');
    expect(join.disabled).toBe(true);
    join.click();
    expect(mockRace.join).not.toHaveBeenCalled();
  });

  test('someone opens the lobby while I look at Open: Join replaces it, the picked mount stays', () => {
    const { node, tick } = section();
    chip(node, 'lion').click();
    expect(ui(node, 'racelobby-open')).not.toBeNull();
    openLobby(1);
    tick();
    expect(ui(node, 'racelobby-open')).toBeNull();
    expect(ui(node, 'racelobby-join')).not.toBeNull();
    expect(chip(node, 'lion').classList.contains('is-on')).toBe(true);
  });

  test('a race on (not joined): the old line "race on", no view; joined: the old line "in lobby"', () => {
    mockRace.state = { phase: 'racing', racers: [] };
    expect(section().node.textContent).toContain('racep.raceOn');
    document.body.replaceChildren();
    mockRace.state = { phase: 'invite', racers: [{ id: 1, name: 'Me', mount: 'zebra', status: 'in' }] };
    mockRace.me = { id: 1, mount: 'zebra', status: 'in' }; mockRace.joined = true;
    const { node } = section();
    expect(node.textContent).toContain('racep.inLobby');
    expect(ui(node, 'racelobby')).toBeNull();
  });
});

describe('the lobby drop-down under the quest line (joined)', () => {
  const join = () => {
    mockRace.state = { phase: 'invite', raceId: 'r1', organizer: { name: 'Nana' }, racers: [{ id: 1, name: 'Me', mount: 'zebra', status: 'in' }, { id: 2, name: 'Bi', mount: 'lion', status: 'in' }] };
    mockRace.me = { id: 1, mount: 'zebra', status: 'in' }; mockRace.joined = true; mockRace.racerCount = 2;
    feed();
  };

  afterEach(() => { mockRace.joined = false; mockRace.me = null; mockRace.state = { phase: 'idle', racers: [] }; feed(); document.body.replaceChildren(); });

  test('joined: the lobby registers its wait and shows head, status, seats and Leave + Swap', () => {
    join();
    const drop = lobbyDrop();
    expect(drop).toBeTruthy();
    expect(drop.hidden).toBe(false);
    expect(ui(drop, 'racelobby-leave')).not.toBeNull();
    expect(drop.textContent).toContain('racep.statusWait');
    expect(drop.querySelectorAll('.rl-seat:not(.rl-ghost)')).toHaveLength(2);
    expect(drop.querySelectorAll('.rl-ghost')).toHaveLength(1); // (maxRacers 3 - 2)
  });

  test('Leave asks Race.leave once', () => {
    join();
    ui(lobbyDrop(), 'racelobby-leave').click();
    expect(mockRace.leave).toHaveBeenCalledTimes(1);
  });

  test('Swap opens the mount chooser, a chip tells the server and folds it, Done folds it', () => {
    join();
    const drop = lobbyDrop();
    expect(drop.querySelector('[data-act="mount"]')).toBeNull();
    ui(drop, 'racelobby-swap').click();
    expect(chip(drop, 'lion')).not.toBeNull();
    chip(drop, 'lion').click();
    expect(mockRace.setMount).toHaveBeenCalledWith('lion');
    expect(mockRace.preferredMount).toBe('lion'); // (the real setter writes it to this device)
    expect(drop.querySelector('[data-act="mount"]')).toBeNull(); // (folded)
    ui(drop, 'racelobby-swap').click();
    expect(chip(drop, 'zebra')).not.toBeNull();
    ui(drop, 'racelobby-swap').click(); // (Done)
    expect(drop.querySelector('[data-act="mount"]')).toBeNull();
  });

  test('countdown shows the count line; the grid locking hides the lobby and clears the wait', () => {
    join();
    mockRace.state.phase = 'countdown'; feed();
    expect(lobbyDrop().textContent).toContain('racep.statusCount');
    mockRace.state.phase = 'locked'; feed();
    expect(Lobby.spec).toBeNull();
  });

  test('same data writes nothing', () => {
    join();
    const drop = lobbyDrop();
    const seen = new MutationObserver(() => {});
    seen.observe(drop, { subtree: true, childList: true, attributes: true, characterData: true });
    feed(); feed();
    expect(seen.takeRecords()).toHaveLength(0);
    seen.disconnect();
  });

  test('leaving from the quest line flips the view back (nothing kept): not joined = no wait', () => {
    join();
    mockRace.joined = false; mockRace.me = null; feed();
    expect(Lobby.spec).toBeNull();
  });
});
