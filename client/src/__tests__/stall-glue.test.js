/**
 * @jest-environment jsdom
 */
// The food stall glue (game/plaza/stall.js) with the real view (ui/stall-view.js): the buy and the close reach the same moves the old panel made.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    items: { carrot: { name: 'Carrot', icon: 'C', price: 8 }, fish: { name: 'Fish', icon: 'F', price: 50 }, treat: { name: 'Treat', icon: 'T', price: 20 } },
    species: { fox: { favorite: ['fish'] } },
  },
}));
jest.mock('@shared/homestead', () => ({ stallFoods: () => ['carrot', 'fish'], stallLinhFoods: () => ['treat'] }));
const mockSent = [];
jest.mock('../network.js', () => ({ Network: { send: (...a) => mockSent.push(a) } }));
const mockProfile = { state: { coins: 30, food: { carrot: 12 } }, fns: [] };
jest.mock('../game/profile-state.js', () => ({ Profile: { get state() { return mockProfile.state; }, on: (fn) => mockProfile.fns.push(fn) } }));
jest.mock('../game/player.js', () => ({ app: { player: { g: { position: { x: 1, z: 2 } } } } }));
const mockTie = [];
jest.mock('../game/leash.js', () => ({ tie: (...a) => mockTie.push(a) }));
let mockShop = null;
jest.mock('../game/animal-actions.js', () => ({ onShop: (fn) => { mockShop = fn; } }));
const mockHooks = {};
jest.mock('../game/feature-hooks.js', () => ({ define: (name, fn) => { mockHooks[name] = fn; } }));
jest.mock('../ui/icons.js', () => ({
  itemIcon: (id) => { const s = document.createElement('i'); s.textContent = id; return s; },
  pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; },
}));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => String(n), formatFull: (n) => String(n) }));

let stallOn, stallOff, closeAllOverlays;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  ({ stallOn, stallOff } = require('../game/plaza/stall.js'));
  ({ closeAllOverlays } = require('../ui/overlays.js'));
  stallOn();
});

const dock = () => document.querySelector('[data-ui="stall-panel"]').closest('.ui-dock');
const isOpen = () => dock().style.display !== 'none';
const tile = (id) => [...document.querySelectorAll('[data-ui="stall-panel"] [data-act="buy-tile"]')].find(e => e.dataset.id === id);
const buyBtn = (id) => tile(id).querySelector('[data-act="buy"]');

describe('stall glue', () => {
  it('opens by the stall action; shelves: foods, then the Linh Thú treats; the liked food comes first', () => {
    mockShop();
    expect(isOpen()).toBe(true);
    expect(document.querySelectorAll('[data-ui="stall-panel"] .qa-shelf').length).toBe(2);
    expect(document.querySelector('[data-ui="stall-panel"] .qa-head').textContent).toBe('pen.stallLinh');
    expect(tile('carrot').textContent).toContain('12'); // owned badge
    expect(mockTie[0][0]).toBe('shop'); // walking away closes it
    mockTie[0][2].onAway();
    expect(isOpen()).toBe(false);
  });

  it('the hook with a hungry species rings its favourite food (listed first)', () => {
    expect(mockHooks['stall.open']('fox')).toBe(true);
    const ids = [...document.querySelectorAll('[data-ui="stall-panel"] [data-act="buy-tile"]')].map(e => e.dataset.id);
    expect(ids.slice(0, 2)).toEqual(['fish', 'carrot']);
    expect(tile('fish').classList.contains('qa-fav')).toBe(true);
  });

  it('onBuy: the price button and the whole tile send one buy (MSG.SHOP_BUY, stall); a double tap sends two', () => {
    mockSent.length = 0;
    buyBtn('carrot').click();
    tile('carrot').click();
    expect(mockSent.length).toBe(2);
    expect(mockSent[0][1]).toEqual({ itemId: 'carrot', stall: true });
    expect(mockSent[0][0]).toBe(require('@shared/protocol').MSG.SHOP_BUY);
  });

  it('sound: a tap on the tile body (no <button>, no global click) plays one click; the price button adds none of its own', () => {
    const played = jest.fn();
    require('../audio/ui-tap.js').setTapPlayer(played);
    tile('carrot').click();
    expect(played).toHaveBeenCalledTimes(1);
    played.mockClear();
    buyBtn('carrot').click(); // (the global click of sound.js plays for a <button>; the kit must not double it)
    expect(played).not.toHaveBeenCalled();
  });

  it('short of coins: the tile is poor, shows "short by", and a tap sends nothing; coins arriving makes it buyable at once', () => {
    mockSent.length = 0;
    expect(buyBtn('fish').textContent).not.toContain('spend.missing'); // 50 > 30 coins: the price stays, no standing line
    buyBtn('fish').click();
    expect(buyBtn('fish').textContent).toContain('spend.missing'); // a tap flashes the short words in the button
    tile('fish').click();
    expect(mockSent.length).toBe(0);
    mockProfile.state = { coins: 100, food: { carrot: 12 } };
    mockProfile.fns.forEach(f => f());
    expect(buyBtn('fish').textContent).not.toContain('spend.missing');
    buyBtn('fish').click();
    expect(mockSent.length).toBe(1);
  });

  it('no profile yet: nothing is drawn (no spinner); the owned count follows the profile', () => {
    mockProfile.state = { coins: 100, food: { carrot: 99 } };
    mockProfile.fns.forEach(f => f());
    expect(tile('carrot').textContent).toContain('99');
    mockProfile.state = null;
    mockProfile.fns.forEach(f => f());
    expect(document.querySelectorAll('[data-ui="stall-panel"] [data-act="buy-tile"]').length).toBe(0);
    mockProfile.state = { coins: 100, food: { carrot: 99 } };
    mockProfile.fns.forEach(f => f());
  });

  it('same data writes nothing', () => {
    const mo = new MutationObserver(() => {});
    mo.observe(dock(), { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    mockProfile.fns.forEach(f => f());
    mockProfile.fns.forEach(f => f());
    expect(mo.takeRecords().length).toBe(0);
    mo.disconnect();
  });

  it('onClose: the ✕ closes; a tap outside does NOT close; another overlay / Esc does', () => {
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(true);
    document.querySelector('[data-ui="stall-close"]').click();
    expect(isOpen()).toBe(false);
    mockShop();
    expect(isOpen()).toBe(true);
    closeAllOverlays();
    expect(isOpen()).toBe(false);
  });

  it('leaving Sở Thú (stallOff) closes it and removes the actions', () => {
    mockShop();
    stallOff();
    expect(isOpen()).toBe(false);
    expect(mockShop).toBe(null);
  });
});
