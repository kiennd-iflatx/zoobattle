/**
 * @jest-environment jsdom
 */
// The prank launcher glue (game/home-friends/tease-card.js openLaunch) with the real view (ui/tease-view.js) and the real dock host:
// every callback reaches the same server message / toast / close the old panel made; same data writes nothing; F5 starts closed.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    homeFriends: { teases: { pranks: { kinds: { kidnap: {}, stache: {}, pink: {}, speaker: {}, hens: {} }, favourite: {} } } },
    spirits: { species: { fox: { name: 'Fox' }, bear: { name: 'Bear' } } }, species: {}, items: {},
  },
}));
jest.mock('@shared/duel/cards', () => ({ beastCard: () => null }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
const mockStub = () => ({ root: document.createElement('div'), body: document.createElement('div'), titleEl: document.createElement('h2'), isOpen: false, open() {}, close() {}, refresh() {} });
jest.mock('../ui/panel-shell.js', () => ({ makePanel: () => mockStub(), el: (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; } }));
jest.mock('../ui/hang.js', () => ({ hang: () => () => {} }));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => String(n) }));
jest.mock('../ui/spend.js', () => ({ gateSpend: jest.fn() }));
const mockUI = { toast: jest.fn() };
jest.mock('../ui/hud.js', () => ({ UI: mockUI }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
const mockWorld = { animals: [] };
jest.mock('../game/state.js', () => ({ getWorld: () => mockWorld }));
jest.mock('../game/home-friends/pieces.js', () => ({ face: jest.fn(), line: jest.fn(), named: jest.fn(), act: () => { const b = document.createElement('button'); b.append(document.createElement('span')); return b; } }));
jest.mock('../game/home-friends/challenge.js', () => ({ challenge: jest.fn() }));
const mockSend = jest.fn();
jest.mock('../game/home-friends/state.js', () => ({ F: { host: { id: 7, name: 'Bi' }, teases: null, teasesOff: false }, send: (...a) => mockSend(...a), changed: jest.fn() }));

const { Sound } = require('../audio/sound.js');
const { F } = require('../game/home-friends/state.js');
let C;
beforeAll(() => {
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  C = require('../game/home-friends/tease-card.js');
});

const beast = (type, o = {}) => ({ type, isSpirit: true, g: {}, isPet: false, ...o });
const root = () => document.querySelector('[data-ui="tease"]');
const dockEl = () => root().closest('.ui-dock');
const isOpen = () => dockEl().style.display !== 'none';
const ui = (name) => document.querySelector(`[data-ui="${name}"]`);
const kind = (id) => document.querySelector(`[data-ui="tease-kind"][data-id="${id}"]`);
const beasts = () => [...document.querySelectorAll('[data-ui="tease-beast"]')];

beforeEach(() => {
  mockSend.mockClear(); mockUI.toast.mockClear(); Sound.play.mockClear();
  F.host = { id: 7, name: 'Bi' };
  mockWorld.animals = [beast('fox'), beast('bear')];
  C.closeLaunch();
});

describe('tease launcher glue', () => {
  it('starts closed (F5 opens nothing); opening shows the five kinds under the host name', () => {
    expect(isOpen()).toBe(false);
    C.openLaunch();
    expect(isOpen()).toBe(true);
    expect(document.querySelectorAll('[data-ui="tease-kind"]')).toHaveLength(5);
    expect(root().textContent).toContain('teases.launchTitle{"name":"Bi"}');
  });
  it('the ✕, closeLaunch and Esc-style closeOthers close it; a tap outside closes, a tap inside does not', () => {
    C.openLaunch();
    ui('tease-close').click();
    expect(isOpen()).toBe(false);
    C.openLaunch();
    root().dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(false);
    C.openLaunch();
    C.closeLaunch();
    expect(isOpen()).toBe(false);
    expect(mockSend).not.toHaveBeenCalled();
  });
  it('a kind without a beast (hens) sends the prank at once, toasts, closes', () => {
    C.openLaunch();
    kind('hens').click();
    expect(mockSend).toHaveBeenCalledWith({ op: 'tease', kind: 'hens' });
    expect(mockUI.toast).toHaveBeenCalledWith('teases.sent{"name":"Bi"}');
    expect(isOpen()).toBe(false);
  });
  it('a double tap on a kind sends once (the panel is gone)', () => {
    C.openLaunch();
    const k = kind('pink');
    k.click(); k.click();
    expect(mockSend).toHaveBeenCalledTimes(1);
  });
  it('kidnap switches to the beast step; a beast sends the prank with that species', () => {
    jest.useFakeTimers();
    const realNow = performance.now.bind(performance);
    let clock = 1000;
    performance.now = () => clock;
    C.openLaunch();
    kind('kidnap').click();
    expect(mockSend).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
    expect(beasts().map(b => b.dataset.id)).toEqual(['fox', 'bear']);
    clock += 1000; // (the view ignores taps in the first moments of the step)
    beasts()[1].click();
    expect(mockSend).toHaveBeenCalledWith({ op: 'tease', kind: 'kidnap', species: 'bear' });
    expect(mockUI.toast).toHaveBeenCalled();
    expect(isOpen()).toBe(false);
    performance.now = realNow;
    jest.useRealTimers();
  });
  it('kidnap / stache with no beast in sight are dimmed and send nothing', () => {
    mockWorld.animals = [beast('cat', { isPet: true }), beast('dog', { g: null })];
    C.openLaunch();
    expect(kind('kidnap').disabled).toBe(true);
    expect(kind('stache').textContent).toContain('teases.noBeast');
    kind('kidnap').click(); kind('stache').click();
    expect(mockSend).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
    expect(kind('hens').disabled).toBe(false);
  });
  it('opening again goes back to the kind list (the chosen kind is forgotten)', () => {
    C.openLaunch();
    kind('stache').click();
    expect(beasts()).toHaveLength(2);
    C.closeLaunch();
    C.openLaunch();
    expect(document.querySelector('[data-ui="tease-kind"]').closest('.tz-step').hidden).toBe(false);
  });
  it('the host gone (left the friend\'s home): the panel closes at the next draw and never draws an empty frame', () => {
    C.openLaunch();
    F.host = null;
    C.openLaunch(); // (a second call refreshes an open panel)
    expect(isOpen()).toBe(false);
  });
  it('same data writes nothing', () => {
    C.openLaunch();
    const box = root();
    const log = [];
    const mo = new MutationObserver((r) => log.push(...r));
    mo.observe(box, { subtree: true, childList: true, attributes: true, characterData: true });
    C.openLaunch();
    expect(mo.takeRecords()).toHaveLength(0);
    mo.disconnect();
  });
});
