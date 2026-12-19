/**
 * @jest-environment jsdom
 */
// Wardrobe glue (ui/wardrobe.js) with the real view (ui/wardrobe-view.js): every callback of the view reaches the same handler /
// network message the old screen used (tab, chip, tile, dot, buy, ✕, the figure's drag), the buy rule (short of coins, one press,
// a refusal, no answer), the open and close sequence, the quest nudge, the pictures asked for as they scroll in, and the same
// data writes nothing. The 3D stage is a stub: it is game code (wardrobe-stage.js), tested by wardrobe-stage-paint.test.js.
jest.mock('../styles/features/wardrobe.css', () => ({}));
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
const mockNet = { on: {} };
jest.mock('../network.js', () => ({ Network: { send: jest.fn(), on: (ev, fn) => { (mockNet.on[ev] = mockNet.on[ev] || []).push(fn); } } }));
const mockProfile = { listeners: [], state: null, online: true };
jest.mock('../game/profile-state.js', () => ({ Profile: { on: (fn) => { mockProfile.listeners.push(fn); }, get state() { return mockProfile.state; }, get online() { return mockProfile.online; } } }));
jest.mock('../engine/registry.js', () => ({ Registry: { characters: new Map([['nana', { name: 'Nana', look: { character: true, hair: 0x222222 } }], ['bear', { name: 'Gấu', look: { hair: 0x333333 } }]]) } }));
const mockApp = { character: 'bear' };
jest.mock('../game/player.js', () => ({ app: mockApp }));
jest.mock('../game/wear.js', () => ({ outfitOf: () => ({ hat: null, body: null, legs: null, face: null, back: null }) }));
jest.mock('../game/hair-styles.js', () => ({ STREAKS: { zebra: { by: 'col', colours: [0xffffff, 0x000000] } } }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (n) => { const s = document.createElement('i'); s.dataset.pix = n; return s; } }));
jest.mock('../ui/pack-icon.js', () => ({ viewIcon: (n) => { const s = document.createElement('i'); s.dataset.pix = n; return s; } }));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => 'B' + n }));
const mockCoins = { shown: 1000 };
jest.mock('../ui/coin-counter.js', () => ({ CoinCounter: { bind: jest.fn(), shown: () => mockCoins.shown } }));
const mockStage = {
  pics: new Map(),
  picture: jest.fn((spec) => { const k = JSON.stringify(spec); if (!mockStage.pics.has(k)) mockStage.pics.set(k, document.createElement('canvas')); return mockStage.pics.get(k); }),
  ask: jest.fn(), show: jest.fn(), scrolling: jest.fn(), room: jest.fn(), start: jest.fn(), stop: jest.fn(), face: jest.fn(), drag: jest.fn(),
};
jest.mock('../ui/wardrobe-stage.js', () => ({ WardrobeStage: mockStage }));
jest.mock('@shared/config', () => ({ HAIR_COLOURS: { red: 0xff0000, zebra: 0x888888 } }));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    items: {
      cap_red: { type: 'equipment', slot: 'hat', price: 100, name: 'Mũ đỏ' },
      cap_gold: { type: 'equipment', slot: 'hat', price: 300, name: 'Mũ vàng' },
      cap_rich: { type: 'equipment', slot: 'hat', price: 5000, name: 'Mũ sang' },
      cap_gift: { type: 'equipment', slot: 'hat', price: 0, name: 'Mũ quà' },
      tee_red: { type: 'equipment', slot: 'body', price: 100, name: 'Áo đỏ' },
    },
    shop: { items: ['cap_red', 'cap_gold', 'cap_rich', 'tee_red'] },
    hair: {
      styles: { plain: { name: 'P', price: 0 }, bob: { name: 'Bob', price: 0 }, curly: { name: 'Xoăn', price: 200 } },
      colours: { red: { name: 'Đỏ', price: 0 }, zebra: { name: 'Vằn', price: 400 } },
      faces: { plain: { name: 'P', price: 0 } },
      shapes: { normal: { name: 'N', price: 0 } },
    },
    flair: { slots: { head: {}, wing: {}, aura: {}, body: {}, feet: {}, plate: {} }, items: { halo: { slot: 'head', price: 400, name: 'Vòng sáng' }, gala: { slot: 'head', price: 0, name: 'Gala', unlock: { level: 9 } } } },
    rewards: { levelGift: { 10: { outfit: 'cap_gift' } }, collect: { species: {} }, league: { tiers: {} } },
    achievements: {}, league: { tiers: [{ name: 'Bạc' }] }, friendship: { max: 5 },
  },
}));

const { Network } = require('../network.js');
const { MSG } = require('@shared/protocol');
const Hooks = require('../game/feature-hooks.js');
let toggleWardrobe, closeAllOverlays;
class FakeIO { constructor(cb) { this.cb = cb; FakeIO.all.push(this); this.watched = new Set(); } observe(n) { this.watched.add(n); } unobserve(n) { this.watched.delete(n); } disconnect() { this.watched.clear(); } }
FakeIO.all = [];
beforeAll(() => {
  window.requestAnimationFrame = (f) => setTimeout(f, 0);
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  global.IntersectionObserver = FakeIO;
  HTMLCanvasElement.prototype.getContext = () => null;
  ({ toggleWardrobe } = require('../ui/wardrobe.js'));
  ({ closeAllOverlays } = require('../ui/overlays.js'));
});

const baseState = () => ({
  coins: 1000, level: 3, equipped: { hat: null, body: null }, wardrobe: { cap_red: 1 },
  hair: { owned: { styles: [], colours: [], faces: [], shapes: [] }, worn: { style: null, colour: null, face: null, shape: null } },
  flair: { owned: [], worn: {}, unlocked: [] },
});
const sent = () => Network.send.mock.calls.map((c) => [c[0], c[1]]);
const q = (s) => document.querySelector(s);
const qa = (s) => [...document.querySelectorAll(s)];
const tile = (id) => q(`.wd-tile[data-id="${id === null ? '(none)' : id}"]`);
const tabBtn = (id) => q(`[data-act="tab"][data-id="${id}"]`);
const chipBtn = (id) => q(`[data-act="chip"][data-id="${id}"]`);
const dotBtn = (id) => q(`[data-act="dot"][data-id="${id === null ? '(none)' : id}"]`);
const buyBtn = () => q('[data-act="buy"]');
const note = () => q('.wd-note');
const root = () => q('section.wardrobe');
const results = (r) => (mockNet.on.onGameResult || []).forEach((fn) => fn(r));
const profileChanged = () => mockProfile.listeners.forEach((fn) => fn(mockProfile.state));
const settle = async (ms = 400) => { await jest.advanceTimersByTimeAsync(ms); };
async function open() { toggleWardrobe(); await settle(); }
const goTab = (id) => { tabBtn(id).click(); };

beforeEach(() => {
  jest.useFakeTimers();
  Network.send.mockClear();
  for (const f of Object.values(mockStage)) if (typeof f === 'function' && f.mockClear) f.mockClear();
  mockProfile.state = baseState();
  mockProfile.online = true;
  mockApp.character = 'bear';
  mockCoins.shown = 1000;
});
afterEach(async () => {
  closeAllOverlays();
  for (let i = 0; i < 3; i++) await settle(4100); // (the wish waits this long for a server answer: nothing is left asked for the next test)
  jest.useRealTimers();
});

describe('wardrobe glue: open and close', () => {
  it('opens hidden-to-visible in order: root shown, faded in, then the stage starts, the other screens hide and the cover goes', async () => {
    expect(root().hidden).toBe(true);
    toggleWardrobe();
    expect(root().hidden).toBe(false);
    expect(tile('bear')).not.toBeNull(); // drawn at once, before the fade starts
    await jest.advanceTimersByTimeAsync(1);
    expect(root().classList.contains('in')).toBe(true);
    expect(mockStage.start).not.toHaveBeenCalled();
    await settle(170);
    expect(mockStage.start).toHaveBeenCalledWith(q('[data-ui="wardrobe-stage"]'));
    expect(document.body.classList.contains('wd-open')).toBe(true);
    expect(root().classList.contains('live')).toBe(true);
    expect(q('[data-ui="wardrobe-stage"] > .wd-cover')).not.toBeNull();
  });
  it('✕, a second press of the door, Esc and the profile going away close it in the old order (cover, stage stops, hidden); the grid is emptied', async () => {
    await open();
    q('[data-ui="wardrobe-close"]').click();
    expect(root().classList.contains('live')).toBe(false);
    await settle(170);
    expect(mockStage.stop).toHaveBeenCalledTimes(1);
    expect(document.body.classList.contains('wd-open')).toBe(false);
    await settle(170);
    expect(root().hidden).toBe(true);
    expect(qa('.wd-tile').length).toBe(0);
    await open();
    toggleWardrobe(); await settle();
    expect(root().hidden).toBe(true);
    await open();
    closeAllOverlays(); await settle();
    expect(root().hidden).toBe(true);
    await open();
    mockProfile.listeners.forEach((fn) => fn(null)); // the profile goes away
    await settle();
    expect(root().hidden).toBe(true);
    expect(mockStage.stop).toHaveBeenCalledTimes(4);
  });
  it('closed before it finished fading in: no stage start, no leftover', async () => {
    toggleWardrobe();
    await jest.advanceTimersByTimeAsync(10);
    toggleWardrobe();
    await settle(400);
    expect(mockStage.start).not.toHaveBeenCalled();
    expect(mockStage.stop).not.toHaveBeenCalled();
    expect(root().hidden).toBe(true);
    expect(document.body.classList.contains('wd-open')).toBe(false);
  });
  it('does not open offline; opening starts on the first tab, nothing tried', async () => {
    mockProfile.online = false;
    toggleWardrobe(); await settle();
    expect(root().hidden).toBe(true);
    mockProfile.online = true;
    await open();
    expect(chipBtn('character')).not.toBeNull();
    expect(q('.wd-buy').hidden).toBe(true);
  });
  it('opened again after a close starts clean on the first tab', async () => {
    await open();
    goTab('hat');
    tile('cap_gold').click();
    expect(q('.wd-buy').hidden).toBe(false);
    closeAllOverlays(); await settle();
    await open();
    expect(q('.wd-buy').hidden).toBe(true);
    expect(chipBtn('character')).not.toBeNull();
  });
});

describe('wardrobe glue: tabs and chips', () => {
  it('icon tabs: no word on any tab (it is the name and hint); the aura tab is Hào quang; the panel is a plain full panel (like My beasts)', async () => {
    await open();
    const tabsNow = qa('[data-act="tab"]');
    expect(tabsNow.filter((b) => !b.classList.contains('is-bare')).length).toBe(0);
    goTab('aura');
    const aura = q('[data-act="tab"][data-id="aura"]');
    expect(aura.classList.contains('is-bare')).toBe(true);
    expect(aura.getAttribute('aria-label')).toBe('wardrobe.tab_aura');
    expect(require('../../../shared/i18n/vi/wardrobe.json').tab_aura).toBe('Hào quang');
    expect(q('[data-ui="wardrobe"]').hasAttribute('data-flat-phone')).toBe(false);
    expect(q('[data-ui="wardrobe"]').hasAttribute('data-fit')).toBe(false);
  });
  it('has the nine tabs in their order; a tab opens its first open part; the open tab does nothing; clearing the try', async () => {
    await open();
    expect(qa('[data-act="tab"]').map((b) => b.dataset.id)).toEqual(['me', 'hair', 'face', 'hat', 'body', 'legs', 'back', 'aura', 'feet']);
    goTab('hat');
    expect(chipBtn('c:hat')).not.toBeNull();
    expect(tile('cap_red')).not.toBeNull();
    tile('cap_gold').click();
    expect(q('.wd-buy').hidden).toBe(false);
    mockStage.face.mockClear();
    goTab('hat'); // the open tab: nothing
    expect(q('.wd-buy').hidden).toBe(false);
    expect(mockStage.face).not.toHaveBeenCalled();
  });
  it('the back tab turns the figure to the back for what hangs there; a chip switches the part and clears the try', async () => {
    await open();
    goTab('back');
    expect(mockStage.face).toHaveBeenLastCalledWith(true);
    goTab('hat');
    tile('cap_gold').click();
    expect(q('.wd-buy').hidden).toBe(false);
    chipBtn('f:head').click();
    expect(q('.wd-buy').hidden).toBe(true);
    expect(tile('halo')).not.toBeNull();
    expect(tile(null)).not.toBeNull(); // the "Không" tile
    chipBtn('f:head').click(); // the open chip: nothing
    expect(tile('halo')).not.toBeNull();
    expect(sent()).toEqual([]);
  });
  it('a character with her own look (Nana): the shape chip is locked with the reason, a tap on it changes nothing and sends nothing', async () => {
    mockApp.character = 'nana';
    await open();
    expect(chipBtn('h:shape').getAttribute('aria-disabled')).toBe('true');
    expect(q('.wd-why').hidden).toBe(false);
    expect(q('.wd-why').textContent).toBe('wardrobe.why_h_shape{"name":"Nana"}');
    chipBtn('h:shape').click();
    expect(tile('nana')).not.toBeNull();
    expect(sent()).toEqual([]);
    goTab('hair');
    expect(chipBtn('h:style').getAttribute('aria-disabled')).toBe('true');
    expect(chipBtn('h:colour')).not.toBeNull();
    expect(dotBtn('red')).toBeNull(); // (her hair takes a colour only: the dots row is on the hair-style part)
    expect(q('.wd-why').textContent).toContain('why_h_style');
  });
  it('a tab of one part shows a lone chip that does nothing', async () => {
    await open();
    goTab('body');
    expect(chipBtn('c:body').classList.contains('wd-lone')).toBe(true);
    chipBtn('c:body').click();
    expect(tile('tee_red')).not.toBeNull();
    expect(sent()).toEqual([]);
  });
});

describe('wardrobe glue: tiles', () => {
  it('a tap on a thing the player has puts it on at once (shown worn) and asks the server once; again on the worn one does nothing', async () => {
    await open();
    goTab('hat');
    tile('cap_red').click();
    expect(sent()).toEqual([[MSG.INV_EQUIP, { item: 'cap_red' }]]);
    expect(tile('cap_red').classList.contains('is-on')).toBe(true);
    tile('cap_red').click();
    expect(sent().length).toBe(1);
    expect(mockStage.show).toHaveBeenLastCalledWith('bear', expect.objectContaining({ outfit: expect.objectContaining({ hat: 'cap_red' }) }));
  });
  it('the "Không" tile takes it off (the server only hears the wish once the server has answered the first)', async () => {
    mockProfile.state.equipped.hat = 'cap_red';
    await open();
    goTab('hat');
    expect(tile('cap_red').classList.contains('is-on')).toBe(true);
    tile(null).click();
    expect(sent()).toEqual([[MSG.INV_EQUIP, { wear: 'hat' }]]);
    expect(tile(null).classList.contains('is-on')).toBe(true);
  });
  it('the server refusing (or no answer in 4 s) shows what is really worn again', async () => {
    await open();
    goTab('hat');
    tile('cap_red').click();
    expect(tile('cap_red').classList.contains('is-on')).toBe(true);
    results({ op: 'equip', ok: false });
    expect(tile('cap_red').classList.contains('is-on')).toBe(false);
    tile('cap_red').click();
    await settle(4100);
    expect(tile('cap_red').classList.contains('is-on')).toBe(false);
  });
  it('a thing not had is only tried (never a message, coins stay), the buy bar shows; the same tile again cancels the try', async () => {
    await open();
    goTab('hat');
    tile('cap_gold').click();
    expect(sent()).toEqual([]);
    expect(tile('cap_gold').classList.contains('wd-try')).toBe(true);
    expect(q('.wd-buy').hidden).toBe(false);
    expect(buyBtn().textContent).toContain('bag.buy{"n":"B300"}');
    expect(buyBtn().getAttribute('aria-disabled')).toBeNull();
    expect(mockStage.show).toHaveBeenLastCalledWith('bear', expect.objectContaining({ outfit: expect.objectContaining({ hat: 'cap_gold' }) }));
    tile('cap_gold').click();
    expect(q('.wd-buy').hidden).toBe(true);
  });
  it('tile states: owned, sale (gold price), short of coins, locked (a lock, no price); the price line only on sale and short', async () => {
    await open();
    goTab('hat');
    expect(tile('cap_red').classList.contains('wd-sale')).toBe(false);
    expect(tile('cap_gold').classList.contains('wd-sale')).toBe(true);
    expect(tile('cap_rich').classList.contains('is-poor')).toBe(true);
    expect(tile('cap_gift').classList.contains('is-locked')).toBe(true);
    expect(tile('cap_gold').querySelector('.wd-tag').textContent).toContain('B300');
    expect(tile('cap_gift').querySelector('.wd-tag')).toBeNull();
    expect(tile('cap_red').querySelector('.wd-tag')).toBeNull();
    expect(tile(null).classList.contains('is-on')).toBe(true); // nothing worn: "Không" is the ring
  });
  it('the coins change while open: sale <-> short flips live without losing the try', async () => {
    await open();
    goTab('hat');
    tile('cap_rich').click();
    expect(buyBtn().getAttribute('aria-disabled')).toBe('true');
    expect(note().textContent).toContain('bag.missing{"n":"B4000"}');
    mockProfile.state.coins = 6000; mockCoins.shown = 6000;
    profileChanged();
    expect(tile('cap_rich').classList.contains('wd-try')).toBe(true);
    expect(tile('cap_rich').classList.contains('is-poor')).toBe(false);
    expect(buyBtn().getAttribute('aria-disabled')).toBeNull();
    expect(note().hidden).toBe(true);
  });
  it('a thing nobody sells: no button, how it is earned in the note', async () => {
    await open();
    goTab('hat');
    tile('cap_gift').click();
    expect(buyBtn() === null || buyBtn().hidden).toBe(true);
    expect(note().textContent).toContain('wardrobe.earn_level{"n":"10"}');
  });
  it('a look with a way to open it free: the unlock text beside the price', async () => {
    await open();
    goTab('hat');
    chipBtn('f:head').click();
    tile('gala').click();
    expect(note().textContent).toContain('bag.flUnlock');
    expect(note().textContent).toContain('bag.flULevelNow');
  });
});

describe('wardrobe glue: buying', () => {
  it('the buy button sends the one buy message (shop piece / look / hair part), once however often it is pressed', async () => {
    await open();
    goTab('hat');
    tile('cap_gold').click();
    buyBtn().click(); buyBtn().click();
    expect(sent()).toEqual([[MSG.SHOP_BUY, { itemId: 'cap_gold' }]]);
    chipBtn('f:head').click();
    tile('halo').click();
    Network.send.mockClear();
    buyBtn().click();
    expect(sent()).toEqual([[MSG.FLAIR_BUY, { id: 'halo' }]]);
  });
  it('short of coins: the button is dimmed, a press sends nothing and flashes "Thiếu n" for a moment', async () => {
    await open();
    goTab('hat');
    tile('cap_rich').click();
    expect(buyBtn().textContent).toContain('bag.buy{"n":"B5000"}');
    buyBtn().click();
    expect(sent()).toEqual([]);
    expect(buyBtn().textContent).toContain('spend.missing{"n":"B4000"}');
    await settle(1700);
    expect(buyBtn().textContent).toContain('bag.buy{"n":"B5000"}');
  });
  it('a refusal shows its reason in the note and the button works again (also when the refusal changes nothing the view shows)', async () => {
    await open();
    goTab('hat');
    tile('cap_gold').click();
    buyBtn().click();
    results({ op: 'buy', ok: false, reason: 'too poor' });
    expect(note().textContent).toBe('too poor');
    buyBtn().click();
    expect(sent().length).toBe(2);
    results({ op: 'buy', ok: false, reason: 'too poor' }); // the same reason again: the bar still arms the button
    buyBtn().click();
    expect(sent().length).toBe(3);
    results({ op: 'buy', ok: false });
    buyBtn().click();
    expect(sent().length).toBe(4);
  });
  it('no answer in 4 s: the button can be pressed again (the connection may have dropped the message)', async () => {
    await open();
    goTab('hat');
    tile('cap_gold').click();
    buyBtn().click(); buyBtn().click();
    expect(sent().length).toBe(1);
    await settle(4100);
    buyBtn().click();
    expect(sent().length).toBe(2);
  });
  it('bought and put on: the try ends (the bought piece is worn)', async () => {
    await open();
    goTab('hat');
    tile('cap_gold').click();
    buyBtn().click();
    mockProfile.state.coins = 700; mockProfile.state.wardrobe.cap_gold = 1; // (the server's profile update: wardrobe-panel.js sends the equip)
    profileChanged();
    expect(sent()).toContainEqual([MSG.INV_EQUIP, { item: 'cap_gold' }]);
    mockProfile.state.equipped.hat = 'cap_gold';
    profileChanged();
    expect(q('.wd-buy').hidden).toBe(true);
    expect(tile('cap_gold').classList.contains('is-on')).toBe(true);
  });
});

describe('wardrobe glue: hair', () => {
  it('a character with a hair style of her own to pick: the colour dots on the style part, a dot tap wears an owned colour, tries an unowned one', async () => {
    await open();
    goTab('hair');
    expect(chipBtn('h:style')).not.toBeNull();
    expect(qa('[data-act="dot"]').length).toBe(3); // own, red, zebra
    expect(dotBtn('zebra').style.getPropertyValue('--wd-dot')).toContain('linear-gradient');
    dotBtn('red').click();
    expect(sent()).toEqual([[MSG.HAIR_SET, { colour: 'red' }]]);
    results({ op: 'hair_set', ok: true });
    expect(dotBtn('red').classList.contains('is-on')).toBe(true);
    dotBtn('zebra').click();
    expect(sent().length).toBe(1);
    expect(dotBtn('zebra').classList.contains('is-on')).toBe(true); // the tried dot has the ring
    expect(dotBtn('red').classList.contains('is-on')).toBe(false);
    buyBtn().click();
    expect(sent()[1]).toEqual([MSG.HAIR_BUY, { kind: 'colour', id: 'zebra' }]);
    dotBtn(null).click(); // the own colour: take the chosen one off
    expect(sent()[2]).toEqual([MSG.HAIR_SET, { colour: null }]);
  });
  it('hair styles: owned ones are worn, the Gốc tile is first, an unowned one costs', async () => {
    await open();
    goTab('hair');
    expect(qa('.wd-tile')[0].dataset.id).toBe('(none)');
    tile('bob').click();
    expect(sent()).toEqual([[MSG.HAIR_SET, { style: 'bob' }]]);
    tile('curly').click();
    expect(buyBtn().textContent).toContain('B200');
    buyBtn().click();
    expect(sent()[1]).toEqual([MSG.HAIR_BUY, { kind: 'style', id: 'curly' }]);
  });
  it('the character part: a tap changes who she is', async () => {
    await open();
    tile('nana').click();
    expect(sent()).toEqual([[MSG.CHARACTER_SET, { characterId: 'nana' }]]);
  });
});

describe('wardrobe glue: pictures, scroll, the figure', () => {
  it('a tile picture is the stage\'s own node, kept when the same data comes again; it is asked for once its tile is on screen (a screen ahead)', async () => {
    await open();
    goTab('hat');
    const canvas = tile('cap_red').querySelector('.wd-art > canvas');
    expect(canvas).not.toBeNull();
    const first = mockStage.picture.mock.calls.length;
    profileChanged();
    expect(tile('cap_red').querySelector('.wd-art > canvas')).toBe(canvas);
    expect(mockStage.picture.mock.calls.length).toBe(first); // not asked for again: a rebuild would throw the painted pictures away
    const io = FakeIO.all[FakeIO.all.length - 1];
    expect(io.watched.has(canvas)).toBe(true);
    io.cb([{ isIntersecting: false, target: canvas }]);
    expect(mockStage.ask).not.toHaveBeenCalled();
    io.cb([{ isIntersecting: true, target: canvas }]);
    expect(mockStage.ask).toHaveBeenCalledWith(canvas);
    expect(io.watched.has(canvas)).toBe(false);
  });
  it('a painted picture (a plain image) given by the stage replaces the canvas when the tiles are made again, the others stay', async () => {
    await open();
    goTab('hat');
    const img = document.createElement('img');
    mockStage.pics.set(JSON.stringify({ place: 'c:hat', id: 'cap_red', character: 'bear', hair: { colour: 'red' } }), img);
    mockProfile.state.hair.worn.colour = 'red'; // the hair of the pictures changed: tiles are made again, pictures from the stage
    profileChanged();
    expect(tile('cap_red').querySelector('.wd-art > img')).toBe(img);
    expect(tile('cap_gold').querySelector('.wd-art > canvas')).not.toBeNull();
  });
  it('scrolling the grid tells the stage (no painting while it moves)', async () => {
    await open();
    q('[data-ui="wardrobe-grid"]').dispatchEvent(new Event('scroll'));
    expect(mockStage.scrolling).toHaveBeenCalled();
  });
  it('a finger on the stage turns the figure; a press that starts on the buy bar does not', async () => {
    await open();
    goTab('hat');
    tile('cap_gold').click();
    const stage = q('[data-ui="wardrobe-stage"]');
    const ev = (type, x, target = stage) => { const e = new Event(type, { bubbles: true }); e.clientX = x; e.pointerId = 1; target.dispatchEvent(e); };
    ev('pointerdown', 100); ev('pointermove', 130);
    expect(mockStage.drag).toHaveBeenLastCalledWith(30);
    ev('pointermove', 125);
    expect(mockStage.drag).toHaveBeenLastCalledWith(-5);
    ev('pointerup', 125);
    mockStage.drag.mockClear();
    ev('pointermove', 200);
    expect(mockStage.drag).not.toHaveBeenCalled();
    ev('pointerdown', 100, q('[data-role="buy"]')); ev('pointermove', 150);
    expect(mockStage.drag).not.toHaveBeenCalled();
  });
  it('the stage is given the room for the buy bar while something is tried, and the dusk for a look; resize follows once', async () => {
    await open();
    goTab('hat');
    expect(mockStage.room).toHaveBeenLastCalledWith({ dark: false, foot: 0 });
    tile('cap_gold').click();
    expect(mockStage.room).toHaveBeenLastCalledWith({ dark: false, foot: expect.any(Number) });
    chipBtn('f:head').click();
    tile('halo').click();
    expect(mockStage.room.mock.calls.pop()[0].dark).toBe(true);
    mockStage.room.mockClear();
    window.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('resize'));
    await settle(40);
    expect(mockStage.room).toHaveBeenCalledTimes(1);
  });
});

describe('wardrobe glue: the quest nudge', () => {
  it('"Mặc 1 món" opens on the tab and part of the first thing owned and not worn, the tile glowing until any tile is tapped', async () => {
    expect(Hooks.call('wardrobe.openWear', false)).toBe(true);
    await settle();
    expect(chipBtn('c:hat')).not.toBeNull();
    expect(tile('cap_red').classList.contains('wd-glow')).toBe(true);
    tile('cap_gold').click(); // (any tile)
    expect(tile('cap_red').classList.contains('wd-glow')).toBe(false);
  });
  it('already open: it only moves to that tab and tile; nothing to wear = false and nothing opens', async () => {
    await open();
    goTab('body');
    expect(Hooks.call('wardrobe.openWear', false)).toBe(true);
    expect(chipBtn('c:hat')).not.toBeNull();
    expect(tile('cap_red').classList.contains('wd-glow')).toBe(true);
    closeAllOverlays(); await settle();
    mockProfile.state.wardrobe = {};
    expect(Hooks.call('wardrobe.openWear', false)).toBe(false);
    expect(root().hidden).toBe(true);
  });
});

describe('wardrobe glue: same data writes nothing', () => {
  it('a profile update with nothing changed (and coins rolling to the same text) touches no node', async () => {
    await open();
    goTab('hat');
    tile('cap_gold').click();
    const records = [];
    const mo = new MutationObserver((l) => records.push(...l));
    mo.observe(root(), { attributes: true, childList: true, subtree: true, characterData: true });
    profileChanged();
    mockProfile.listeners.forEach((fn) => fn(mockProfile.state));
    await Promise.resolve();
    records.push(...mo.takeRecords());
    mo.disconnect();
    expect(records.map((r) => r.type + ':' + (r.attributeName || '') + ':' + r.target.className)).toEqual([]);
  });
  it('the purse in the head follows the counter\'s roll (the counter writes into a node of the glue, which only says when to read it again); stops while closed', async () => {
    const { CoinCounter } = require('../ui/coin-counter.js');
    const purse = CoinCounter.bind.mock.calls[0][0];
    await open();
    expect(q('.wd-coins-num').textContent).toBe('B1000');
    mockCoins.shown = 1500;
    purse.textContent = '1,5K';
    await Promise.resolve();
    expect(q('.wd-coins-num').textContent).toBe('B1500');
    closeAllOverlays(); await settle();
    mockCoins.shown = 2000;
    purse.textContent = '2K';
    await Promise.resolve();
    await open();
    expect(q('.wd-coins-num').textContent).toBe('B2000'); // (read afresh when it opens)
  });
});
