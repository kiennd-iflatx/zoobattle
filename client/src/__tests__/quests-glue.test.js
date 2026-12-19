/**
 * @jest-environment jsdom
 */
// The quests panel glue (game/homequest/panel.js) with the real view (ui/quests-view.js): every callback of the view reaches the move the old panel made.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
jest.mock('@shared/game-data', () => ({ __esModule: true, default: { league: { tiers: [{ id: 'rabbit', name: 'Rabbit' }] } } }));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => String(n) }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
jest.mock('../game/homequest/gifts.js', () => ({ giftIcon: () => 'G', giftText: () => 'gifts' }));
const mockGo = jest.fn();
jest.mock('../game/homequest/go.js', () => ({ go: (...a) => mockGo(...a) }));
const mockQ = {
  fns: [], tabs: ['today', 'week', 'rank'], askBoard: jest.fn(), claim: jest.fn(), board: null, result: null,
  gift: { what: 'gift', id: undefined, icon: 'gift', text: 'Gift of the day', note: '', day: 2, coins: 50, gifts: [], done: true, claimed: false },
  tasks: [
    { what: 'task', id: 'win', icon: 'paw', go: 'hunt', text: 'Win', n: 1, need: 3, coins: 10, gifts: [], done: false, claimed: false },
    { what: 'task', id: 'pen', icon: 'leaf', go: 'pen', text: 'Feed', n: 2, need: 2, coins: 20, gifts: [], done: true, claimed: false },
    { what: 'task', id: 'ride', icon: 'star', text: 'Ride', n: 0, need: 1, coins: 5, gifts: [], done: false, claimed: false },
  ],
  state: { week: { endsAt: Date.now() + 3 * 24 * 36e5 } },
};
jest.mock('../game/homequest/state.js', () => ({
  PAY: () => ({ login: [1, 2, 3, 4, 5, 6, 7].map(n => ({ coins: n * 10 })), dailyAll: { coins: 99 } }),
  Quest: {
    on: (fn) => mockQ.fns.push(fn), tabs: () => mockQ.tabs, gift: () => mockQ.gift, tasks: () => mockQ.tasks, week: () => [], zoo: () => [],
    get board() { return mockQ.board; }, get result() { return mockQ.result; }, get state() { return mockQ.state; },
    askBoard: (...a) => mockQ.askBoard(...a), claim: (...a) => mockQ.claim(...a),
  },
}));

let initPanel, togglePanel, closePanel, closeAllOverlays, Sound, line;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  ({ initPanel, togglePanel, closePanel } = require('../game/homequest/panel.js'));
  ({ closeAllOverlays } = require('../ui/overlays.js'));
  ({ Sound } = require('../audio/sound.js'));
  line = document.createElement('div');
  document.body.append(line);
  line.dataset.ui = 'hud-quest'; // (the HUD's quest line: the panel's own button, a press on it toggles)
  initPanel();
});

const dock = () => document.querySelector('[data-ui="quests"]').closest('.ui-dock');
const isOpen = () => dock().style.display !== 'none';
const rows = () => [...document.querySelectorAll('[data-ui="quests-row"]')];
const tabBtns = () => [...document.querySelectorAll('[data-ui="quests-tabs"] .ui-tab')];
const tick = () => mockQ.fns.forEach(f => f('state', null));

describe('quests glue', () => {
  it('starts closed; toggling opens, again closes; it cannot open with no tabs', () => {
    expect(isOpen()).toBe(false);
    mockQ.tabs = [];
    togglePanel();
    expect(isOpen()).toBe(false);
    mockQ.tabs = ['today', 'week', 'rank'];
    togglePanel();
    expect(isOpen()).toBe(true);
    togglePanel();
    expect(isOpen()).toBe(false);
    togglePanel();
  });

  it('draws today: the gift, three tasks and the bonus row (not tappable, no button); the tab dot shows', () => {
    expect(rows().map(r => r.dataset.id)).toEqual(['win', 'pen', 'ride', 'bonus']);
    expect(rows().filter(r => r.dataset.act === 'row').map(r => r.dataset.id)).toEqual(['win']); // only a todo row with a way is tappable
    expect(document.querySelectorAll('[data-ui="quests"] .ui-day').length).toBe(7);
    expect(document.querySelector('[data-ui="quests-tabs"] .ui-dot')).not.toBeNull();
  });

  it('onClaim: a ready task and the gift claim through Quest.claim(row, button) with a click sound', () => {
    const claims = [...document.querySelectorAll('[data-ui="quests-claim"]')];
    expect(claims.length).toBe(2);
    claims[0].click(); // (the gift is first in the body)
    expect(mockQ.claim).toHaveBeenCalledTimes(1);
    expect(mockQ.claim.mock.calls[0][0]).toBe(mockQ.gift);
    expect(mockQ.claim.mock.calls[0][1]).toBe(claims[0]);
    expect(Sound.play).toHaveBeenCalledWith('click');
    claims[0].click(); // a second tap while pending does nothing
    expect(mockQ.claim).toHaveBeenCalledTimes(1);
    claims[1].click();
    expect(mockQ.claim.mock.calls[1][0]).toBe(mockQ.tasks[1]);
    tick(); // the next state answers: the buttons are drawn again from data
    expect(document.querySelectorAll('[data-ui="quests-claim"]').length).toBe(2);
  });

  it('onRow: a todo row with a way closes the panel, then goes there; a row without a way / a ready row sends nothing', () => {
    const win = rows().find(r => r.dataset.id === 'win');
    rows().find(r => r.dataset.id === 'ride').click();
    rows().find(r => r.dataset.id === 'pen').click();
    expect(mockGo).not.toHaveBeenCalled();
    win.click();
    expect(isOpen()).toBe(false);
    expect(mockGo).toHaveBeenCalledWith(mockQ.tasks[0]);
    togglePanel();
  });

  it('onTab: switches, plays click, asks the board for Hạng (loading line until it arrives), week shows the days left', () => {
    tabBtns().find(b => b.dataset.id === 'week').click();
    expect(document.querySelector('[data-ui="quests"] .ui-hint-text').textContent).toBe('homequest.leftDays3');
    tabBtns().find(b => b.dataset.id === 'rank').click();
    expect(mockQ.askBoard).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-ui="quests"]').textContent).toContain('homequest.loading');
    mockQ.board = { tier: 'rabbit', promote: 7, rows: [{ rank: 1, name: 'Mimi', points: 12, me: true }], grade: null };
    tick();
    expect(document.querySelector('[data-ui="quests"]').textContent).toContain('Mimi');
    expect(document.querySelector('[data-ui="quests"]').textContent).toContain('Rabbit');
    tabBtns().find(b => b.dataset.id === 'today').click();
  });

  it('a tab that vanishes shows the first one; all tabs vanish: the panel closes', () => {
    mockQ.tabs = ['today'];
    tick();
    expect(rows().length).toBe(4);
    mockQ.tabs = [];
    tick();
    expect(isOpen()).toBe(false);
    mockQ.tabs = ['today', 'week', 'rank'];
    togglePanel();
  });

  it('same data writes nothing', () => {
    const mo = new MutationObserver(() => {});
    mo.observe(dock(), { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    tick(); tick();
    expect(mo.takeRecords().length).toBe(0);
    mo.disconnect();
  });

  it('closes by Esc / another overlay and by a press outside, but not by a press on the line', () => {
    closeAllOverlays();
    expect(isOpen()).toBe(false);
    togglePanel();
    line.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(false);
    togglePanel();
    closePanel();
    expect(isOpen()).toBe(false);
  });
});
