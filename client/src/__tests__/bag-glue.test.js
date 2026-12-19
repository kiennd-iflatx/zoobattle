/**
 * @jest-environment jsdom
 */
// The Bag glue (ui/bag.js) with the real view (ui/bag-view.js): every callback of the view reaches the same move the old panel made.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('three', () => ({ Vector3: class { project() { return this; } } }));
jest.mock('../game/state.js', () => ({ getEngine: () => null }));
jest.mock('../ui/canvas-rect.js', () => ({ canvasRect: () => ({}) }));
jest.mock('../i18n.js', () => ({
  t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n, hasText: (k) => !/Full$/.test(k) || /kindVegFull/.test(k),
}));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    items: { apple: { name: 'Apple', icon: 'A' }, carrot: { name: 'Carrot', icon: 'C' }, cup: { name: 'Cup', icon: 'U' }, find: { name: 'Find', icon: 'F' } },
    homestead: { crops: { veg_bed: { items: { b: 'carrot' } }, tree: { items: { t: 'apple' } } }, animals: [{ species: 'fox' }] },
    species: { fox: { name: 'Fox', favorite: ['apple'] } },
  },
}));
const mockBag = { entries: [['apple', 5], ['carrot', 3]], listeners: [] };
jest.mock('../game/homestead/carry.js', () => ({
  Carry: { entries: () => mockBag.entries, countOf: (id) => (mockBag.entries.find(e => e[0] === id) || [0, 0])[1], on: (fn) => mockBag.listeners.push(fn) },
}));
jest.mock('../game/profile-state.js', () => ({ Profile: { online: true, state: {}, on() {} } }));
const mockHud = {};
jest.mock('../ui/hud-registry.js', () => ({
  HudBar: { define: (def) => { mockHud.def = def; mockHud.el = document.createElement('button'); document.body.append(mockHud.el); return { el: mockHud.el }; } },
}));
jest.mock('../ui/icons.js', () => ({
  itemIcon: (id) => { const s = document.createElement('i'); s.textContent = id; return s; },
  pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; },
}));

let Bag, closeAllOverlays;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  ({ Bag } = require('../ui/bag.js'));
  ({ closeAllOverlays } = require('../ui/overlays.js'));
});

const dock = () => document.querySelector('[data-ui="bag-panel"]').closest('.ui-dock');
const isOpen = () => dock().style.display !== 'none';
const tiles = () => [...document.querySelectorAll('[data-ui="bag-panel"] [data-act="pick"]')];
const tabs = () => [...document.querySelectorAll('[data-ui="bag-panel"] .ui-tab')];
const foot = () => document.querySelector('[data-ui="bag-panel"] .ui-liveline-text');
const runs = { trophy: jest.fn() };

describe('bag glue', () => {
  beforeAll(() => {
    Bag.tab({ id: 'trophy', label: 'Cups', title: 'All cups', items: () => [['cup', '']], describe: (id) => 'cup:' + id, action: (id) => ({ label: 'Place', run: () => runs.trophy(id) }), always: () => true, empty: () => 'none' });
  });

  it('starts closed (F5 opens nothing) and the HUD button opens and toggles it', () => {
    expect(isOpen()).toBe(false);
    mockHud.def.onClick();
    expect(isOpen()).toBe(true);
    mockHud.def.onClick();
    expect(isOpen()).toBe(false);
    mockHud.def.onClick();
    expect(isOpen()).toBe(true);
  });

  it('first open: the "All" tab is on and the grid shows everything; no foot band (no ways, nothing picked)', () => {
    const labels = tabs().map(b => b.dataset.id);
    expect(labels).toEqual(['all', 'fruit', 'veg', 'trophy']);
    expect(tabs()[0].textContent).toBe('home.kindAll');
    expect(tabs()[0].getAttribute('aria-pressed')).toBe('true');
    expect(tabs().slice(1).every(b => b.getAttribute('aria-pressed') !== 'true')).toBe(true);
    expect(tiles().length).toBe(2);
    const p = document.querySelector('[data-ui="bag-panel"]');
    expect(p.querySelector('[data-act="way"]')).toBeNull();
    expect(p.querySelector('.ui-liveline')).toBeNull();
  });

  it('onTab: a kind tab filters (no toggle-off), "All" goes back, an extra tab shows its list, tapping it again comes back', () => {
    expect(tiles().length).toBe(2);
    const veg = () => tabs().find(b => b.dataset.id === 'veg');
    veg().click();
    expect(tiles().map(b => b.dataset.id)).toEqual(['carrot']);
    expect(veg().getAttribute('aria-pressed')).toBe('true');
    expect(tabs()[0].getAttribute('aria-pressed')).not.toBe('true');
    veg().click(); // (the picked kind again: stays on it)
    expect(tiles().map(b => b.dataset.id)).toEqual(['carrot']);
    tabs()[0].click();
    expect(tiles().length).toBe(2);
    expect(tabs()[0].getAttribute('aria-pressed')).toBe('true');
    tabs().find(b => b.dataset.id === 'trophy').click();
    expect(tiles().map(b => b.dataset.id)).toEqual(['cup']);
    tabs().find(b => b.dataset.id === 'trophy').click();
    expect(tiles().length).toBe(2);
  });

  it('onPick: the tile is picked and the foot says which animals like it; nothing picked, no foot', () => {
    expect(document.querySelector('[data-ui="bag-panel"] .ui-liveline')).toBeNull();
    tiles().find(b => b.dataset.id === 'apple').click();
    expect(foot().textContent).toContain('home.bagLikes');
    expect(foot().textContent).toContain('Fox');
    expect(tiles().find(b => b.dataset.id === 'apple').getAttribute('aria-pressed')).toBe('true');
    tiles().find(b => b.dataset.id === 'apple').click(); // (the picked tile again stays picked)
    expect(tiles().find(b => b.dataset.id === 'apple').getAttribute('aria-pressed')).toBe('true');
  });

  it('sound: a tile (no <button>, so no global click) gets one tap sound from the kit, none from the glue', () => {
    const played = jest.fn();
    require('../audio/ui-tap.js').setTapPlayer(played);
    tiles().find(b => b.dataset.id === 'apple').click();
    expect(played.mock.calls).toEqual([['click']]);
  });

  it('onFootAction: the extra tab\'s button runs its action for the picked tile', () => {
    tabs().find(b => b.dataset.id === 'trophy').click();
    tiles()[0].click();
    expect(foot().textContent).toBe('cup:cup');
    document.querySelector('[data-ui="bag-panel"] [data-act="foot"]').click();
    expect(runs.trophy).toHaveBeenCalledWith('cup');
    tabs().find(b => b.dataset.id === 'trophy').click(); // back home
  });

  it('a stale pick (the item ran out while open) leaves no highlight and no foot', () => {
    tiles().find(b => b.dataset.id === 'carrot').click();
    mockBag.entries = [['apple', 5]];
    mockBag.listeners.forEach(f => f());
    expect(tiles().map(b => b.dataset.id)).toEqual(['apple']);
    expect(document.querySelector('[data-ui="bag-panel"] .ui-liveline-text')).toBeNull();
    mockBag.entries = [['apple', 5], ['carrot', 3]];
    mockBag.listeners.forEach(f => f());
  });

  it('same data writes nothing', () => {
    const panelEl = dock();
    const mo = new MutationObserver(() => {});
    mo.observe(panelEl, { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    Bag.refresh();
    Bag.refresh();
    expect(mo.takeRecords().length).toBe(0);
    mo.disconnect();
  });

  it('closes by the panel\'s ✕, Esc/another overlay (closeAllOverlays) and a tap outside, but not a tap on its own button', () => {
    document.querySelector('[data-ui="bag-close"]').click();
    expect(isOpen()).toBe(false);
    mockHud.def.onClick();
    expect(isOpen()).toBe(true);
    closeAllOverlays();
    expect(isOpen()).toBe(false);
    mockHud.def.onClick();
    mockHud.el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(false);
  });

  it('one kind only: no "All" tab (the tabs stay hidden as before, only the home and the extra tab); an empty bag says so, no foot band', () => {
    if (!isOpen()) mockHud.def.onClick();
    mockBag.entries = [['apple', 5]];
    mockBag.listeners.forEach(f => f());
    expect(tabs().map(b => b.dataset.id)).toEqual(['home', 'trophy']);
    mockBag.entries = [];
    mockBag.listeners.forEach(f => f());
    expect(tiles().length).toBe(0);
    expect(document.querySelector('[data-ui="bag-panel"] .ui-liveline')).toBeNull();
    expect(document.querySelector('[data-ui="bag-panel"]').textContent).toContain('home.bagEmpty');
    mockBag.entries = [['apple', 5], ['carrot', 3]];
    mockBag.listeners.forEach(f => f());
  });

  it('opening starts with nothing picked', () => {
    mockHud.def.onClick();
    expect(document.querySelector('[data-ui="bag-panel"] .ui-liveline')).toBeNull();
    closeAllOverlays();
  });
});
