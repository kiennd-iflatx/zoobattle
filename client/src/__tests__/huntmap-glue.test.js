/**
 * @jest-environment jsdom
 */
// The Bản đồ săn glue (game/duel/map.js) with the real view (ui/huntmap-view.js) and the real dock: every callback of the view
// reaches the handler the old map had (✕, a pin's card, its ✕, Đánh, Đi săn!, Săn tự do, a chest, a hint, a region, the pop),
// Đánh and a chest ask once, the homes come region by region, the paintings follow the scroll, and the same data writes nothing.
jest.mock('../game/duel/map.css', () => ({}));
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('../network.js', () => ({ Network: { send: jest.fn(), on: jest.fn() } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
jest.mock('../ui/hud.js', () => ({ UI: { toast: jest.fn() } }));
jest.mock('../ui/avatar.js', () => ({ drawAvatar: jest.fn() }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
jest.mock('../engine/registry.js', () => ({ Registry: { characters: new Map([['girl_1', { look: {} }]]) } }));
jest.mock('../game/player.js', () => ({ app: { character: 'girl_1' } }));
jest.mock('../game/wear.js', () => ({ dressLook: (l) => l, outfitOf: () => ({}) }));
jest.mock('../game/duel/art.js', () => ({ mapUrl: (f) => '/map/' + f }));
const mockProfile = { online: true, state: null, handlers: [], on(fn) { this.handlers.push(fn); } };
jest.mock('../game/profile-state.js', () => ({ Profile: mockProfile }));
jest.mock('../game/duel/pics.js', () => ({ picture: (id) => { const i = document.createElement('img'); i.dataset.beast = id; return i; } }));
jest.mock('../game/duel/quick-flags.js', () => ({ quickFlags: () => ({}) }));
jest.mock('../game/duel/cover.js', () => ({ coverUp: jest.fn(() => jest.fn()) }));
const mockMap = { MapState: { next: undefined, hints: [], marks: null, rows: {}, chests: [], have: [], last: null }, listeners: new Set() };
jest.mock('../game/duel/map-entry.js', () => ({
  MapState: mockMap.MapState,
  onMap: (fn) => { mockMap.listeners.add(fn); return () => mockMap.listeners.delete(fn); },
  beastName: (id) => 'beast_' + id,
  goalText: (g) => 'goal_' + g,
  goalTip: (g) => (g === 'win' ? '' : 'tip_' + g),
  mapIcon: () => { const i = document.createElement('img'); i.dataset.mapicon = '1'; return i; },
}));
const mockParts = { game: { openDuel: jest.fn() }, failGame: false, hunt: { closeHunt: jest.fn(), openHunt: jest.fn() } };
jest.mock('../game/duel/parts.js', () => ({
  loadGame: () => (mockParts.failGame ? Promise.reject(new Error('x')) : Promise.resolve(mockParts.game)),
  loadHunt: () => Promise.resolve(mockParts.hunt),
}));

const { Network } = require('../network.js');
const { Sound } = require('../audio/sound.js');
const { UI } = require('../ui/hud.js');
const { coverUp } = require('../game/duel/cover.js');
const { MSG } = require('@shared/protocol');
const { closeOthers } = require('../ui/overlays.js');
const gameData = require('@shared/game-data').default || require('@shared/game-data');
let map;
beforeAll(() => {
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  map = require('../game/duel/map.js');
});
const handler = (name) => Network.on.mock.calls.filter(c => c[0] === name).map(c => c[1]);
const answer = (d) => handler('onDuel').forEach(fn => fn(d));
const reset = () => Object.assign(mockMap.MapState, { next: undefined, hints: [], marks: null, rows: {}, chests: [], have: [], last: null });
beforeEach(() => {
  jest.useFakeTimers();
  window.requestAnimationFrame = (cb) => { setTimeout(cb, 0); return 1; };
  window.cancelAnimationFrame = () => {};
  map.closeMap();
  for (const m of [Network.send, Sound.play, UI.toast, coverUp, mockParts.game.openDuel, mockParts.hunt.closeHunt, mockParts.hunt.openHunt]) m.mockClear();
  mockParts.failGame = false; mockProfile.online = true;
  reset();
});
afterEach(() => { map.closeMap(); jest.useRealTimers(); });

const ui = (n) => document.querySelector(`[data-ui="${n}"]`);
const uiAll = (n) => [...document.querySelectorAll(`[data-ui="${n}"]`)];
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
const NODES = () => require('@shared/duel/map').mapNodes(gameData);
const told = (o = {}) => Object.assign(mockMap.MapState, { marks: {}, next: { node: 'thao_nguyen.1', target: 'nemean', region: 0, done: 0, of: 11, boss: 'ngua_giong', chest: { left: 11, k: 0 } } }, o);
/** region 0 won with three stars everywhere: its chests are open; the next home is the first of region 1 */
const wonFirst = () => {
  const marks = {};
  NODES().filter(n => n.region === 0).forEach(n => { marks[n.id] = 7; });
  told({ marks, next: { node: 'bang_gia.1', target: 'x', region: 1, done: 0, of: 11, boss: 'y', chest: null } });
};
const open = (o) => { map.openMap(o && o.over, o && o.focus); jest.advanceTimersByTime(600); };

describe('hunting map glue', () => {
  it('opens at once even before the answer: the board, no homes, Đi săn! cannot act; asks the server; plays pop', () => {
    map.openMap();
    expect(ui('huntmap')).not.toBeNull();
    expect(ui('huntmap').closest('.ui-dock').classList.contains('dm')).toBe(true);
    expect(uiAll('huntmap-pin')).toHaveLength(0);
    expect(ui('huntmap-hunt').disabled).toBe(true);
    expect(Network.send.mock.calls).toEqual([[MSG.DUEL, { op: 'map' }]]);
    expect(Sound.play).toHaveBeenCalledWith('pop');
  });
  it('no answer in 9 s: it closes by itself with the toast duel.noAnswer; the answer in time stops that and fills the board', () => {
    map.openMap();
    jest.advanceTimersByTime(9100);
    expect(ui('huntmap')).toBeNull();
    expect(UI.toast).toHaveBeenCalledWith('duel.noAnswer');
    UI.toast.mockClear();
    map.openMap();
    told();
    mockMap.listeners.forEach(fn => fn());
    jest.advanceTimersByTime(20000);
    expect(ui('huntmap')).not.toBeNull();
    expect(UI.toast).not.toHaveBeenCalled();
    expect(uiAll('huntmap-pin')).toHaveLength(NODES().length);
  });
  it('not online: it does not open; not twice', () => {
    mockProfile.online = false;
    map.openMap();
    expect(ui('huntmap')).toBeNull();
    mockProfile.online = true;
    map.openMap(); map.openMap();
    expect(document.querySelectorAll('[data-ui="huntmap"]')).toHaveLength(1);
  });
  it('told before (the warm-up): the homes round the player\'s region come at once, the rest a beat after, 121 in all', () => {
    told();
    map.openMap();
    const first = uiAll('huntmap-pin').length;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(NODES().length);
    jest.advanceTimersByTime(600);
    expect(uiAll('huntmap-pin')).toHaveLength(NODES().length);
    expect(uiAll('huntmap-region')).toHaveLength(11);
    expect(ui('huntmap-hunt').disabled).toBe(false);
  });
  it('a pin opens its card (click), its ✕ closes it; Đánh is off on a locked home', () => {
    told(); open();
    const pin = (id) => uiAll('huntmap-pin').find(p => p.getAttribute('data-id') === id);
    Sound.play.mockClear();
    pin('thao_nguyen.1').click();
    expect(Sound.play).toHaveBeenCalledWith('click');
    expect(ui('huntmap-fight').disabled).toBe(false);
    ui('huntmap-card-close').click();
    pin('thao_nguyen.4').click(); // (the first home is not won: this one is locked)
    expect(ui('huntmap-fight').disabled).toBe(true);
    ui('huntmap-fight').click();
    expect(coverUp).not.toHaveBeenCalled();
  });
  it('Đánh: VS cover, the match opens for that node, the map and the hunt screen go; a second press is ignored', async () => {
    told(); open();
    uiAll('huntmap-pin').find(p => p.getAttribute('data-id') === 'thao_nguyen.1').click();
    const go = ui('huntmap-fight');
    go.click(); go.click();
    expect(coverUp).toHaveBeenCalledTimes(1);
    await flush();
    expect(mockParts.game.openDuel).toHaveBeenCalledTimes(1);
    expect(mockParts.game.openDuel).toHaveBeenCalledWith({ map: 'thao_nguyen.1' });
    expect(mockParts.hunt.closeHunt).toHaveBeenCalled();
    expect(ui('huntmap')).toBeNull();
  });
  it('Đánh when the match cannot load: the cover is lifted, the toast duel.noLoad, the map stays and Đánh can be pressed again', async () => {
    mockParts.failGame = true;
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    const lift = jest.fn(); coverUp.mockReturnValueOnce(lift);
    told(); open();
    uiAll('huntmap-pin')[0].click();
    ui('huntmap-fight').click();
    await flush();
    expect(lift).toHaveBeenCalled();
    expect(UI.toast).toHaveBeenCalledWith('duel.noLoad');
    expect(ui('huntmap')).not.toBeNull();
    mockParts.failGame = false;
    ui('huntmap-fight').click();
    await flush();
    expect(mockParts.game.openDuel).toHaveBeenCalledTimes(1);
    err.mockRestore();
  });
  it('Đi săn!: the card of the next home opens', () => {
    told({ next: { node: 'thao_nguyen.3', target: 'x', region: 0, done: 2, of: 11, boss: 'y', chest: null }, marks: { 'thao_nguyen.1': 7, 'thao_nguyen.2': 7 } }); open();
    ui('huntmap-hunt').click();
    expect(ui('huntmap-fight').disabled).toBe(false);
    expect(document.querySelector('.hm-plaque').textContent).toContain('"n":3');
  });
  it('Săn tự do: the map closes and the hunt screen opens (over a match\'s end when the map was)', async () => {
    told(); open();
    ui('huntmap-free').click(); await flush();
    expect(ui('huntmap')).toBeNull();
    expect(mockParts.hunt.openHunt).toHaveBeenCalledWith(false);
    mockParts.hunt.openHunt.mockClear();
    open({ over: true });
    ui('huntmap-free').click(); await flush();
    expect(mockParts.hunt.openHunt).toHaveBeenCalledWith(true);
  });
  it('a chest: too few stars = a toast with the need; enough = one ask to the server (a second tap waits); the answer pops the prize, tap closes it', () => {
    told(); open();
    uiAll('huntmap-chest')[0].click();
    expect(UI.toast).toHaveBeenCalledWith('duelmap.chestNeed{"n":11}');
    expect(Network.send.mock.calls.filter(c => c[1].op === 'chest')).toHaveLength(0);
    wonFirst();
    mockMap.listeners.forEach(fn => fn());
    const chest = uiAll('huntmap-chest').find(c => c.getAttribute('data-id') === 'thao_nguyen#1');
    Sound.play.mockClear();
    chest.click(); chest.click();
    expect(Network.send.mock.calls.filter(c => c[1].op === 'chest')).toEqual([[MSG.DUEL, { op: 'chest', id: 'thao_nguyen#1' }]]);
    expect(ui('huntmap-pop').hidden).toBe(true);
    mockMap.MapState.chests.push('thao_nguyen#1');
    answer({ op: 'chest', id: 'thao_nguyen#1', coins: 1000, xp: 40, beast: { beast: 'nemean' } });
    expect(Sound.play).toHaveBeenCalledWith('chest');
    expect(ui('huntmap-pop').hidden).toBe(false);
    expect(ui('huntmap-pop').textContent).toContain('+40 XP');
    expect(ui('huntmap-pop').textContent).toContain('duelmap.chestBeast{"beast":"beast_nemean"}');
    chest.click(); // (now got: told so)
    expect(UI.toast).toHaveBeenCalledWith('duelmap.chestGot');
    ui('huntmap-pop').click();
    expect(ui('huntmap-pop').hidden).toBe(true);
  });
  it('the pop closes by itself after a few seconds', () => {
    wonFirst(); open();
    uiAll('huntmap-chest').find(c => c.getAttribute('data-id') === 'thao_nguyen#1').click();
    mockMap.MapState.chests.push('thao_nguyen#1');
    answer({ op: 'chest', id: 'thao_nguyen#1', coins: 5, xp: 1 });
    expect(ui('huntmap-pop').hidden).toBe(false);
    jest.advanceTimersByTime(5000);
    expect(ui('huntmap-pop').hidden).toBe(true);
  });
  it('a hint chip opens the card of its home; a region tab clicks and keeps the card closed on a phone', () => {
    told({ hints: [{ combo: 'c1', beast: 'x', node: 'thao_nguyen.1' }, { combo: 'c2', beast: 'y', node: 'bang_gia.2' }, { combo: 'c3', beast: 'z', node: 'bang_gia.3' }] }); open();
    expect(uiAll('huntmap-hint')).toHaveLength(2); // (duelMap.hints: two at most)
    Sound.play.mockClear();
    uiAll('huntmap-hint')[0].click();
    expect(Sound.play).toHaveBeenCalledWith('click');
    expect(document.querySelector('.hm-plaque').textContent).toContain('"n":1');
    ui('huntmap-card-close').click();
    Sound.play.mockClear();
    uiAll('huntmap-region')[0].click();
    expect(Sound.play).toHaveBeenCalledWith('click');
  });
  it('✕ closes it; Esc closes the card first, then the map; over a match\'s end Esc leaves it (the card still goes)', () => {
    told(); open();
    ui('huntmap-close').click();
    expect(ui('huntmap')).toBeNull();
    open();
    uiAll('huntmap-pin')[0].click();
    closeOthers(null);
    expect(ui('huntmap-fight').closest('[hidden]')).not.toBeNull(); // (the card went)
    expect(ui('huntmap')).not.toBeNull();
    closeOthers(null);
    expect(ui('huntmap')).toBeNull();
    open({ over: true });
    expect(map.isOver()).toBe(true);
    closeOthers(null);
    expect(ui('huntmap')).not.toBeNull();
    map.closeHunt();
    expect(ui('huntmap')).toBeNull();
  });
  it('the player going offline closes it and forgets the marks', () => {
    told(); open();
    mockProfile.handlers.forEach(fn => fn(null));
    expect(ui('huntmap')).toBeNull();
    expect(mockMap.MapState.marks).toBeNull();
  });
  it('a win not shown yet: the figure walks on from it (the next home is a different one); MapState.last is used up', () => {
    told({ marks: { 'thao_nguyen.1': 7 }, next: { node: 'thao_nguyen.2', target: 'x', region: 0, done: 1, of: 11, boss: 'y', chest: null }, last: { node: 'thao_nguyen.1', m: 7, was: 0, stars: [0, 1] } });
    map.openMap();
    expect(mockMap.MapState.last).toBeNull();
    jest.advanceTimersByTime(1000);
    expect(Sound.play).toHaveBeenCalledWith('pop');
    expect(ui('huntmap')).not.toBeNull();
  });
  it('asked to open on a home (the quest line): its card is open; on a chest: that chest is looked at', () => {
    told(); open({ focus: { node: 'thao_nguyen.1' } });
    expect(ui('huntmap-fight').disabled).toBe(false);
    expect(document.querySelector('.hm-plaque').textContent).toContain('"n":1');
    map.closeMap();
    told(); open({ focus: { region: 0, k: 1 } });
    expect(uiAll('huntmap-chest').find(c => c.getAttribute('data-id') === 'thao_nguyen#2').classList.contains('hm-look')).toBe(true);
  });
  it('the trail is the old one: a bend halfway between homes, each stretch a little wider or narrower, entering from below and leaving up at x 50; the regions overlap and melt (lowest and top region marked)', () => {
    told(); open();
    const regions = [...document.querySelectorAll('.hm-region')];
    expect(regions.length).toBeGreaterThan(2);
    const rg = regions[0];
    const ways = [...rg.querySelectorAll('path.hm-road-way')];
    expect(ways.length).toBeGreaterThan(5); // (a path per stretch from home to home, edges and pebbles with it)
    expect(rg.querySelectorAll('path.hm-road-edge')).toHaveLength(ways.length);
    const widths = new Set(ways.map(p => p.style.getPropertyValue('--hm-g')));
    expect(widths.size).toBeGreaterThan(3);
    ways.forEach(p => { const g = Number(p.style.getPropertyValue('--hm-g')); expect(g).toBeGreaterThanOrEqual(0.86); expect(g).toBeLessThanOrEqual(1.14); });
    expect(ways[0].getAttribute('d')).toMatch(/^M50\.00 150\.00C/); // (it comes in from below at x 50)
    expect(ways[ways.length - 1].getAttribute('d')).toMatch(/ 50\.00 0\.00$/); // (and leaves upward at x 50)
    expect(ways[0].getAttribute('d').split('C').length - 1).toBe(2); // (two curved pieces a stretch: the bend halfway)
    const again = [...regions[0].querySelectorAll('path.hm-road-way')].map(p => p.getAttribute('d'));
    expect(again).toEqual(ways.map(p => p.getAttribute('d'))); // (the same every time)
    expect(regions.filter(r => r.classList.contains('hm-last'))).toEqual([regions[0]]);
    expect(regions.filter(r => r.classList.contains('hm-cap'))).toEqual([regions[regions.length - 1]]);
    expect(regions[1].querySelector('.hm-ground').nextSibling.classList.contains('hm-road')).toBe(true);
  });
  it('the paintings are handed over for the regions near the view only, and more as it scrolls', () => {
    told(); open();
    const bgOf = () => uiAll('huntmap-region').map(b => b.closest('.hm-region').querySelector('.hm-ground').style.getPropertyValue('--hm-bg'));
    const before = bgOf().filter(Boolean).length;
    expect(before).toBeGreaterThan(0);
    expect(before).toBeLessThanOrEqual(3);
    const sc = document.querySelector('[data-act="board"]');
    Object.defineProperty(sc, 'scrollHeight', { value: 11000, configurable: true });
    Object.defineProperty(sc, 'clientHeight', { value: 500, configurable: true });
    sc.scrollTop = 2000;
    sc.dispatchEvent(new Event('scroll'));
    jest.advanceTimersByTime(50);
    expect(bgOf().filter(Boolean).length).toBeGreaterThan(before);
  });
  it('the same data writes nothing', () => {
    wonFirst(); open();
    uiAll('huntmap-pin')[0].click();
    const watch = new MutationObserver(() => {});
    watch.observe(ui('huntmap').closest('.ui-dock'), { subtree: true, childList: true, attributes: true, characterData: true });
    mockMap.listeners.forEach(fn => fn());
    expect(watch.takeRecords()).toHaveLength(0);
    watch.disconnect();
  });
  it('closing stops listening to the map and takes the dock away', () => {
    told(); open();
    expect(mockMap.listeners.size).toBe(1);
    map.closeMap();
    expect(mockMap.listeners.size).toBe(0);
    expect(document.querySelector('.ui-dock')).toBeNull();
    jest.advanceTimersByTime(5000); // (no timer of it runs on)
  });
});
