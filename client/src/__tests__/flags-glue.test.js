/**
 * @jest-environment jsdom
 */
// The roof's flags glue (game/home-friends/flag-list.js) with the real view (ui/flags-view.js) and the real dock host:
// every callback of the view reaches the same server message / handler the old panel used, same data writes nothing.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({
  t: (k, p) => k + (p ? JSON.stringify(p) : ''),
  tn: (k, n) => k + n,
  shownName: (n) => n,
}));
jest.mock('@shared/game-data', () => ({ __esModule: true, default: { homeFriends: { flags: { pullPrice: 10000, pullHours: 24 } } } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
const mockProfile = { state: { coins: 1000000 } };
jest.mock('../game/profile-state.js', () => ({ Profile: { get state() { return mockProfile.state; }, on() {} } }));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => String(n) }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
jest.mock('../ui/avatar.js', () => ({ drawAvatar: jest.fn() }));
jest.mock('../game/home-friends/pieces.js', () => ({ dressed: (look) => look }));
const mockSend = jest.fn();
jest.mock('../game/home-friends/state.js', () => ({ send: (...a) => mockSend(...a) }));
const mockChallenge = jest.fn();
jest.mock('../game/home-friends/challenge.js', () => ({ challenge: (...a) => mockChallenge(...a) }));
const mockRoof = { data: null };
jest.mock('../game/home-friends/flags.js', () => ({ roofFlags: () => mockRoof.data }));

const { Sound } = require('../audio/sound.js');
let L;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  L = require('../game/home-friends/flag-list.js');
});

const friend = (who, o = {}) => ({ who, name: 'F' + who, look: { c: who }, n: 3, line: 'practice', nemesis: false, old: 0, wait: 5 * 3600000, ...o });
const roof = (o = {}) => ({ mine: true, owner: 'Nana', n: 6, by: [friend(1, { old: 2 }), friend(2, { old: 1 }), friend(3)], ...o });
const root = () => document.querySelector('[data-ui="flags"]');
const dockEl = () => root().closest('.ui-dock');
const isOpen = () => dockEl().style.display !== 'none';
const ui = (name) => document.querySelector(`[data-ui="${name}"]`);
const rows = () => [...root().querySelectorAll('.fl-row')];
const open = (d = roof()) => { mockRoof.data = d; L.openFlags(); };

beforeEach(() => {
  mockSend.mockClear(); mockChallenge.mockClear(); Sound.play.mockClear();
  mockProfile.state = { coins: 1000000 };
  L.closeFlags();
  L.flagsChanged(); // (a pull of an earlier test is over)
});

describe('flags glue', () => {
  it('starts closed (F5 opens nothing); opening asks the server for fresh data and draws the rows', () => {
    expect(isOpen()).toBe(false);
    open();
    expect(isOpen()).toBe(true);
    expect(mockSend).toHaveBeenCalledWith({ op: 'flags' });
    expect(rows()).toHaveLength(3);
  });
  it('the ✕ and closeFlags close it; a tap outside closes it, a tap inside does not', () => {
    open();
    ui('flags-close').click();
    expect(isOpen()).toBe(false);
    open();
    root().dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(false);
    open();
    L.closeFlags();
    expect(isOpen()).toBe(false);
  });
  it('Đánh trả closes the panel and starts the challenge to that friend', () => {
    open();
    rows()[1].querySelector('.fl-beat').click();
    expect(isOpen()).toBe(false);
    expect(mockChallenge).toHaveBeenCalledWith(2);
  });
  it('Nhổ 1 lá sends pull {who}; a second tap while the pull is on its way is ignored; the answer lifts it', () => {
    open();
    const pull = () => rows()[0].querySelector('.fl-sbtn');
    pull().click();
    expect(mockSend).toHaveBeenLastCalledWith({ op: 'pull', who: 1 });
    mockSend.mockClear();
    pull().click();
    rows()[1].querySelector('.fl-sbtn').click();
    expect(mockSend).not.toHaveBeenCalled();
    L.flagsChanged();
    pull().click();
    expect(mockSend).toHaveBeenCalledWith({ op: 'pull', who: 1 });
  });
  it('a friend whose flags are too young has only the disabled wait button', () => {
    open();
    const wait = rows()[2].querySelector('.fl-sbtn');
    expect(wait.disabled).toBe(true);
    wait.click();
    expect(mockSend).toHaveBeenCalledTimes(1); // (only the 'flags' ask)
  });
  it('Nhổ hết sends pull {n} with the count of old flags (only from 2 up)', () => {
    open();
    expect(ui('flags-pull-all')).not.toBeNull();
    ui('flags-pull-all').click();
    expect(mockSend).toHaveBeenLastCalledWith({ op: 'pull', n: 3 });
    L.flagsChanged();
    mockSend.mockClear();
    open(roof({ by: [friend(1, { old: 1 }), friend(2)] }));
    L.flagsChanged();
    expect(ui('flags-pull-all')).toBeNull(); // (one old flag only: the foot is gone)
  });
  it('short of coins: the pull buttons are dimmed and a tap sends nothing', () => {
    mockProfile.state = { coins: 5 };
    open();
    const one = rows()[0].querySelector('.fl-sbtn');
    expect(one.getAttribute('aria-disabled')).toBe('true');
    one.click();
    ui('flags-pull-all').click();
    expect(mockSend).toHaveBeenCalledTimes(1);
    mockProfile.state = { coins: 1000000 };
    L.flagsChanged();
    expect(one.getAttribute('aria-disabled')).toBeNull(); // (coins gained elsewhere: live)
    one.click();
    expect(mockSend).toHaveBeenLastCalledWith({ op: 'pull', who: 1 });
  });
  it('a visitor sees the rows with no buttons and no foot', () => {
    open(roof({ mine: false, by: [friend(1), friend(2)] }));
    expect(rows()).toHaveLength(2);
    expect(rows().every((r) => r.querySelector('.fl-acts').hidden)).toBe(true); // (no buttons drawn for a visitor)
    expect(ui('flags-pull-all')).toBeNull();
  });
  it('the last flag pulled: the list becomes the clean line, the panel stays open', () => {
    open();
    mockRoof.data = roof({ n: 0, by: [] });
    L.flagsChanged();
    expect(isOpen()).toBe(true);
    expect(root().querySelector('.fl-clean').hidden).toBe(false);
    expect(ui('flags-pull-all')).toBeNull();
  });
  it('the same data fed again writes nothing to the DOM; faces are made once', () => {
    open();
    const faces = rows().map((r) => r.querySelector('.fl-face').firstChild);
    const mo = new MutationObserver(() => {});
    mo.observe(root(), { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    L.flagsChanged();
    expect(mo.takeRecords()).toHaveLength(0);
    mo.disconnect();
    expect(rows().map((r) => r.querySelector('.fl-face').firstChild)).toEqual(faces);
  });
});
