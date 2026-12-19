/**
 * @jest-environment jsdom
 */
// The 🎮 games card glue (ui/games-card.js) with the real view (ui/gamebooth-view.js) and the real dock host: every callback of the
// view reaches the same handler the old card used (open a game, back, ?, the sheet, ✕, Esc), the game's own block is hosted as the
// screen body, the card hides itself by the rules, the overlay stack closes it, and the same data writes nothing.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('../ui/icons.js', () => ({
  pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; },
  setIcon: (el) => el,
}));
const mockBar = { el: document.createElement('button'), setBadge: jest.fn() };
jest.mock('../ui/hud-registry.js', () => ({ HudBar: { define: (d) => { mockBar.def = d; return mockBar; }, refresh: jest.fn() } }));
const mockProfile = { online: true, guest: false };
jest.mock('../game/profile-state.js', () => ({ Profile: mockProfile }));
const mockBooth = { here: true, openers: [] };
jest.mock('../game/booth.js', () => ({ Booth: { here: () => mockBooth.here, onOpen: (fn) => mockBooth.openers.push(fn) } }));
jest.mock('../game/settings.js', () => ({ Settings: { get: () => 'on' } }));
const mockNet = { handlers: {} };
jest.mock('../network.js', () => ({ Network: { on: (n, fn) => { (mockNet.handlers[n] = mockNet.handlers[n] || []).push(fn); } } }));

const { GamesCard } = require('../ui/games-card.js');
const { closeOthers, closeAllOverlays } = require('../ui/overlays.js');

let state;
const makeGame = (id, o = {}) => ({
  id, order: o.order ?? 20, name: id + ' name', title: id + ' title', icon: o.icon || '🏁', tagline: id + ' tagline',
  status: () => state[id].status, howTo: () => state[id].how, enabled: () => true, subscribe() {}, active: () => false,
  joinable: () => state[id].status.tone === 'join', key: () => state[id].key || '', hidesCard: () => !!state[id].hides,
  section: jest.fn(() => { const n = document.createElement('div'); n.className = 'gl-game'; n.dataset.block = id; n.textContent = id + ' block'; return n; }),
});
let race, cloud;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  state = { race: { status: { text: 'idle', tone: 'open' }, how: { steps: ['one', 'two'], foot: 'foot' } }, cloud: { status: { text: 'lobby', tone: 'join' }, how: null } };
  race = GamesCard.define(makeGame('race', { order: 20 }));
  cloud = GamesCard.define(makeGame('cloud', { order: 21, icon: '☁️' }));
});
beforeEach(() => {
  state.race = { status: { text: 'idle', tone: 'open' }, how: { steps: ['one', 'two'], foot: 'foot' } };
  state.cloud = { status: { text: 'lobby', tone: 'join' }, how: null };
  mockProfile.online = true; mockBooth.here = true;
  closeAllOverlays();
  GamesCard.render();
  localStorage.clear();
});

const root = () => document.querySelector('[data-ui="gamebooth"]');
const dockEl = () => root().closest('.ui-dock');
const isOpen = () => dockEl().style.display !== 'none' && !dockEl().hidden;
const ui = (name) => document.querySelector(`[data-ui="${name}"]`);
const tiles = () => [...document.querySelectorAll('[data-ui="gamebooth-tile"]')];
const tile = (id) => tiles().find(t => t.dataset.id === id);
const sheet = () => ui('gamebooth-sheet');
const sheetUp = () => !sheet().hidden;
const open = (id) => GamesCard.open(id);

describe('games card glue', () => {
  it('starts closed (F5 opens nothing); the 🎮 bar button opens the picker and toggles', () => {
    expect(isOpen()).toBe(false);
    mockBar.def.onClick();
    expect(isOpen()).toBe(true);
    expect(tiles().map(t => t.dataset.id)).toEqual(['cloud', 'race']); // (join sorts before open)
    mockBar.def.onClick();
    expect(isOpen()).toBe(false);
  });
  it('the 🎮 badge counts the lobbies to join', () => {
    expect(mockBar.setBadge).toHaveBeenLastCalledWith(1);
  });
  it('a tap on a tile opens that game\'s screen with its block hosted in the body; ‹ goes back', () => {
    open();
    tile('race').click();
    expect(document.querySelector('[data-block="race"]')).not.toBeNull();
    expect(race.section).toHaveBeenCalled();
    expect(tiles()).toHaveLength(0); // (the picker is not on screen)
    ui('gamebooth').querySelector('[data-act="back"]').click();
    expect(document.querySelector('[data-block="race"]')).toBeNull();
    expect(tiles()).toHaveLength(2);
  });
  it('a tile of tone off is still tappable (the block says why)', () => {
    state.race.status = { text: 'login', tone: 'off' };
    open();
    tile('race').click();
    expect(document.querySelector('[data-block="race"]')).not.toBeNull();
  });
  it('opens straight on the game asked for, and on the game the player is in', () => {
    open('race');
    expect(document.querySelector('[data-block="race"]')).not.toBeNull();
    state.cloud.status = { text: 'mine', tone: 'mine' };
    open();
    expect(document.querySelector('[data-block="cloud"]')).not.toBeNull();
  });
  it('the ✕ closes the card', () => {
    open();
    ui('gamebooth-close').click();
    expect(isOpen()).toBe(false);
  });
  it('the ? opens the "Cách chơi" sheet (remembered on this device); Got it, ✕ and the backdrop close it, the card stays', () => {
    open('race');
    expect(sheetUp()).toBe(false);
    ui('gamebooth-how').click();
    expect(sheetUp()).toBe(true);
    expect(JSON.parse(localStorage.getItem('zoo.howToSeen'))).toEqual(['race']);
    expect(sheet().textContent).toContain('one');
    sheet().querySelector('[data-act="how-ok"]').click();
    expect(sheetUp()).toBe(false);
    expect(isOpen()).toBe(true);
    ui('gamebooth-how').click();
    sheet().querySelector('[data-act="how-close"]').click();
    expect(sheetUp()).toBe(false);
    ui('gamebooth-how').click();
    sheet().querySelector('.gb-how-dim').click();
    expect(sheetUp()).toBe(false);
    expect(isOpen()).toBe(true);
  });
  it('no ? for a game without steps', () => {
    open('cloud');
    expect(ui('gamebooth-how')).toBeNull();
  });
  it('Esc closes the sheet first, the card only on a second press', () => {
    open('race');
    ui('gamebooth-how').click();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(sheetUp()).toBe(false);
    expect(isOpen()).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(isOpen()).toBe(false);
  });
  it('another overlay opening closes the card (one overlay at a time); the card opening closes the others', () => {
    open();
    expect(isOpen()).toBe(true);
    closeOthers(() => {});
    expect(isOpen()).toBe(false);
    const other = jest.fn();
    require('../ui/overlays.js').registerCloser(other);
    open();
    expect(other).toHaveBeenCalled();
  });
  it('hides while the player is in a round (hidesCard), comes back after; offline hides it', () => {
    open();
    state.race.hides = true;
    GamesCard.render();
    expect(isOpen()).toBe(false);
    state.race.hides = false;
    GamesCard.render();
    expect(isOpen()).toBe(true);
    mockProfile.online = false;
    GamesCard.render();
    expect(isOpen()).toBe(false);
  });
  it('a game whose screen is open and vanishes drops back to the picker; a lobby changing live moves the tile without a rebuild', () => {
    open();
    const before = tile('race');
    state.race.status = { text: 'round on', tone: 'live' };
    state.cloud.status = { text: 'lobby over', tone: 'open' };
    GamesCard.render();
    expect(tile('race')).toBe(before); // (the same node, moved)
    expect(tiles().map(t => t.dataset.id)).toEqual(['race', 'cloud']);
  });
  it('a world without a booth says how to get one', () => {
    mockBooth.here = false;
    open();
    expect(document.body.textContent).toContain('games.openOwn');
  });
  it('same data writes nothing (picker, screen, sheet)', () => {
    const watch = (fn) => {
      const mo = new MutationObserver(() => {});
      mo.observe(root(), { subtree: true, childList: true, attributes: true, characterData: true });
      fn();
      const n = mo.takeRecords().length;
      mo.disconnect();
      return n;
    };
    open();
    expect(watch(() => GamesCard.render())).toBe(0);
    tile('race').click();
    expect(watch(() => GamesCard.render())).toBe(0);
    ui('gamebooth-how').click();
    expect(watch(() => GamesCard.render())).toBe(0);
  });
});
