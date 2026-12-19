/**
 * @jest-environment jsdom
 */
// The Đi săn glue (game/duel/hunt.js) with the real view (ui/hunt-view.js) and the real dock: every callback of the view reaches the
// handler the old screen had (choose, ?, deck, big card, map, Đánh, ✕, outside tap, Esc), Đánh is one press until the match opens,
// the screen closes itself when nothing answers, and the same data writes nothing.
jest.mock('../game/duel/hunt.css', () => ({}));
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('../network.js', () => ({ Network: { send: jest.fn(), on: jest.fn() } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
jest.mock('../ui/hud.js', () => ({ UI: { toast: jest.fn() } }));
jest.mock('../ui/avatar.js', () => ({ drawAvatar: jest.fn() }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
jest.mock('../engine/registry.js', () => ({ Registry: { characters: new Map([['girl_1', { look: {} }]]) } }));
const mockProfile = { online: true, handlers: [], on(fn) { this.handlers.push(fn); } };
jest.mock('../game/profile-state.js', () => ({ Profile: mockProfile }));
jest.mock('../game/duel/pics.js', () => ({
  nameOf: (id) => 'name_' + id,
  pictureOf: (c) => { const i = document.createElement('img'); i.dataset.card = c.id; return i; },
  picture: (id) => { const i = document.createElement('img'); i.dataset.beast = id; return i; },
}));
jest.mock('../game/duel/quick-flags.js', () => ({ quickFlags: () => ({}) }));
jest.mock('../game/duel/cover.js', () => ({ coverUp: jest.fn(() => jest.fn()) }));
const mockMap = { MapState: { next: undefined, hints: [], marks: null }, listeners: new Set() };
jest.mock('../game/duel/map-entry.js', () => ({
  MapState: mockMap.MapState,
  onMap: (fn) => { mockMap.listeners.add(fn); return () => mockMap.listeners.delete(fn); },
  nodeOf: () => ({ region: 0, i: 2, boss: false }),
  beastName: (id) => 'beast_' + id,
  mapIcon: () => { const i = document.createElement('img'); i.dataset.mapicon = '1'; return i; },
}));
const mockParts = {
  game: { openDuel: jest.fn() }, failGame: false,
  help: { openHelp: jest.fn(), closeHelp: jest.fn() }, deck: { openDeck: jest.fn(), closeDeck: jest.fn() },
  info: { openCard: jest.fn(), closeCard: jest.fn() }, map: { openMap: jest.fn() }, home: { yard: jest.fn() },
};
jest.mock('../game/duel/parts.js', () => ({
  loadGame: () => (mockParts.failGame ? Promise.reject(new Error('x')) : Promise.resolve(mockParts.game)),
  loadHome: () => Promise.resolve(mockParts.home),
  loadDeck: () => Promise.resolve(mockParts.deck),
  loadHelp: () => Promise.resolve(mockParts.help),
  loadInfo: () => Promise.resolve(mockParts.info),
  loadMap: () => Promise.resolve(mockParts.map),
}));

const { Network } = require('../network.js');
const { Sound } = require('../audio/sound.js');
const { UI } = require('../ui/hud.js');
const { coverUp } = require('../game/duel/cover.js');
const { MSG } = require('@shared/protocol');
const { closeOthers } = require('../ui/overlays.js');
let hunt;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  hunt = require('../game/duel/hunt.js');
});
const handler = (name) => Network.on.mock.calls.filter(c => c[0] === name).map(c => c[1]);
const answer = (d) => handler('onDuel').forEach(fn => fn(d));
beforeEach(() => {
  jest.useFakeTimers();
  hunt.closeHunt();
  for (const m of [Network.send, Sound.play, UI.toast, coverUp, mockParts.game.openDuel, mockParts.help.openHelp, mockParts.deck.openDeck, mockParts.info.openCard, mockParts.map.openMap, mockParts.home.yard]) m.mockClear();
  mockParts.failGame = false; mockProfile.online = true;
  Object.assign(mockMap.MapState, { next: undefined, hints: [], marks: null });
});
afterEach(() => { hunt.closeHunt(); jest.useRealTimers(); });

const ui = (n) => document.querySelector(`[data-ui="${n}"]`);
const uiAll = (n) => [...document.querySelectorAll(`[data-ui="${n}"]`)];
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
const card = (id, o = {}) => ({ id, kind: 'beast', el: 'hoa', rarity: 'rare', stars: 2, hp: 5, atk: 4, ...o });
const deck = (n = 12) => Array.from({ length: n }, (_, i) => (i < 9 ? card('b' + i) : { id: 't' + i, kind: 'trick' }));
const homes = () => [
  { name: 'Nana', character: 'girl_1', best: card('cao_lua') },
  { key: 'duel.house_ba', character: 'girl_1', best: card('gau') },
  { name: 'Bo', character: 'girl_1', best: null },
];
const arrive = (o = {}) => answer({ op: 'homes', homes: homes(), deck: deck(), at: 1, ...o });

describe('hunt glue', () => {
  it('opens at once: the box, the waiting cards, a plain Đánh that cannot act; asks the server for the homes (and the map when not told)', () => {
    hunt.openHunt();
    expect(ui('hunt')).not.toBeNull();
    expect(ui('hunt').closest('.ui-dock').classList.contains('dh')).toBe(true);
    expect(uiAll('hunt-home')).toHaveLength(0);
    expect(ui('hunt-fight').disabled).toBe(true);
    expect(Network.send.mock.calls).toEqual([[MSG.DUEL, { op: 'map' }], [MSG.DUEL, { op: 'homes' }]]);
    expect(Sound.play).toHaveBeenCalledWith('pop');
  });
  it('does not open for a player who is offline, and not twice', () => {
    mockProfile.online = false;
    hunt.openHunt();
    expect(ui('hunt')).toBeNull();
    mockProfile.online = true;
    hunt.openHunt(); hunt.openHunt();
    expect(document.querySelectorAll('[data-ui="hunt"]')).toHaveLength(1);
  });
  it('the homes arrive: three cards with their names (key = t(key)), the first chosen, the 12-card deck, the deck number', () => {
    hunt.openHunt(); arrive();
    const cards = uiAll('hunt-home');
    expect(cards).toHaveLength(3);
    expect(cards.map(c => c.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    expect(cards[0].textContent).toContain('Nana');
    expect(cards[1].textContent).toContain('duel.house_ba');
    expect(uiAll('hunt-card')).toHaveLength(12);
    expect(ui('hunt-deck').textContent).toContain('duel.deckN{"n":2}');
    expect(ui('hunt-fight').disabled).toBe(false);
  });
  it('choose: a tap moves the choice and plays click', () => {
    hunt.openHunt(); arrive();
    Sound.play.mockClear();
    uiAll('hunt-home')[2].click();
    expect(uiAll('hunt-home').map(c => c.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
    expect(Sound.play).toHaveBeenCalledWith('click');
  });
  it('Đánh: the chosen home is fought (VS cover with its host first), the screen closes, the match opens; a second press is ignored', async () => {
    hunt.openHunt(); arrive();
    uiAll('hunt-home')[1].click();
    const go = ui('hunt-fight');
    go.click(); go.click();
    expect(coverUp).toHaveBeenCalledTimes(1);
    expect(coverUp).toHaveBeenCalledWith({ character: 'girl_1', name: 'duel.house_ba' });
    expect(go.disabled || go.classList.contains('is-busy') || go.getAttribute('aria-busy') === 'true').toBe(true);
    await flush();
    expect(mockParts.game.openDuel).toHaveBeenCalledTimes(1);
    expect(mockParts.game.openDuel).toHaveBeenCalledWith({ home: 1 });
    expect(ui('hunt')).toBeNull();
    expect(hunt.isOver()).toBe(false);
  });
  it('Đánh when the match cannot load: the VS cover is lifted, the toast duel.noLoad, the screen stays and Đánh can be pressed again', async () => {
    mockParts.failGame = true;
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    const lift = jest.fn(); coverUp.mockReturnValueOnce(lift);
    hunt.openHunt(); arrive();
    ui('hunt-fight').click();
    await flush();
    expect(lift).toHaveBeenCalled();
    expect(UI.toast).toHaveBeenCalledWith('duel.noLoad');
    expect(ui('hunt')).not.toBeNull();
    mockParts.failGame = false;
    ui('hunt-fight').click();
    await flush();
    expect(mockParts.game.openDuel).toHaveBeenCalledWith({ home: 0 });
    err.mockRestore();
  });
  it('?, the deck button and a mini card open the small screens over this one (inside its dock), each with a click', async () => {
    hunt.openHunt(); arrive();
    const dock = ui('hunt').closest('.ui-dock');
    Sound.play.mockClear();
    ui('hunt-help').click(); await flush();
    expect(mockParts.help.openHelp).toHaveBeenCalledWith(dock);
    ui('hunt-deck').click(); await flush();
    expect(mockParts.deck.openDeck).toHaveBeenCalledWith(dock);
    uiAll('hunt-card')[3].click(); await flush();
    const [parent, c, list] = mockParts.info.openCard.mock.calls[0];
    expect(parent).toBe(dock);
    expect(c.id).toBe('b3');
    expect(c.picture).toBeUndefined(); // (the server's own card goes to the card screen)
    expect(list).toHaveLength(12);
    expect(Sound.play.mock.calls.filter(x => x[0] === 'click')).toHaveLength(3);
  });
  it('a long press on a home shows its beast big; the tap that ends it chooses nothing', async () => {
    hunt.openHunt(); arrive();
    const home = uiAll('hunt-home')[2 - 1];
    home.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    jest.advanceTimersByTime(520);
    await flush();
    expect(mockParts.info.openCard).toHaveBeenCalledTimes(1);
    expect(mockParts.info.openCard.mock.calls[0][1].id).toBe('gau');
    home.click();
    expect(uiAll('hunt-home')[1].getAttribute('aria-pressed')).toBe('false');
  });
  it('the strip opens the hunting map over this screen; it shows the next target and the hints from MapState, and follows a change', async () => {
    Object.assign(mockMap.MapState, { next: { node: 'thao_nguyen.5', target: 'nemean', region: 0, done: 4, of: 11, boss: 'ngua_giong' }, hints: [{ combo: 'c1', beast: 'x', node: 'thao_nguyen.3' }] });
    hunt.openHunt(); arrive();
    expect(ui('hunt-map').textContent).toContain('duelmap.next');
    expect(ui('hunt-map').textContent).toContain('beast_ngua_giong');
    expect(document.body.textContent).toContain('duelmap.hint');
    expect(Network.send.mock.calls.filter(c => c[1].op === 'map')).toHaveLength(0);
    ui('hunt-map').click(); await flush();
    expect(mockParts.map.openMap).toHaveBeenCalledWith(true);
    mockMap.MapState.next = null;
    mockMap.listeners.forEach(fn => fn());
    expect(ui('hunt-map').textContent).toContain('duelmap.allDone');
  });
  it('✕ closes it; a tap on the dock beside the panel closes it, but not while a card is shown big', () => {
    hunt.openHunt(); arrive();
    ui('hunt-close').click();
    expect(ui('hunt')).toBeNull();
    hunt.openHunt(); arrive();
    const dock = ui('hunt').closest('.ui-dock');
    const big = document.createElement('div'); big.className = 'di'; dock.append(big);
    dock.click();
    expect(ui('hunt')).not.toBeNull();
    big.remove();
    ui('hunt').click(); // (a tap inside the panel is not a tap beside it)
    expect(ui('hunt')).not.toBeNull();
    dock.click();
    expect(ui('hunt')).toBeNull();
  });
  it('another panel opening closes it (Esc too); over a match\'s end it stays', () => {
    hunt.openHunt(); closeOthers(null);
    expect(ui('hunt')).toBeNull();
    hunt.openHunt(true);
    expect(hunt.isOver()).toBe(true);
    expect(ui('hunt').closest('.ui-dock').classList.contains('over')).toBe(true);
    closeOthers(null);
    expect(ui('hunt')).not.toBeNull();
    hunt.closeHunt();
    expect(hunt.isOver()).toBe(false);
  });
  it('no answer in 9 s: it closes by itself with the toast duel.noAnswer; an answer in time stops that', () => {
    hunt.openHunt();
    jest.advanceTimersByTime(9100);
    expect(ui('hunt')).toBeNull();
    expect(UI.toast).toHaveBeenCalledWith('duel.noAnswer');
    UI.toast.mockClear();
    hunt.openHunt(); arrive();
    jest.advanceTimersByTime(20000);
    expect(ui('hunt')).not.toBeNull();
    expect(UI.toast).not.toHaveBeenCalled();
  });
  it('the player going offline closes it', () => {
    hunt.openHunt(); arrive();
    mockProfile.handlers.forEach(fn => fn(null));
    expect(ui('hunt')).toBeNull();
  });
  it('the homes arrive again: the choice starts from the first; a deck refresh keeps the choice and follows the deck number', () => {
    hunt.openHunt(); arrive();
    uiAll('hunt-home')[2].click();
    answer({ op: 'decks', deck: deck(), at: 2 });
    expect(uiAll('hunt-home')[2].getAttribute('aria-pressed')).toBe('true');
    expect(ui('hunt-deck').textContent).toContain('duel.deckN{"n":3}');
    arrive();
    expect(uiAll('hunt-home').map(c => c.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
  });
  it('a first hunt: one home; a gift beast goes to the yard', async () => {
    Object.assign(mockMap.MapState, { next: { node: 'thao_nguyen.1', target: 'nemean', region: 0, done: 0, of: 11, boss: 'ngua_giong' } });
    hunt.openHunt(); arrive({ homes: [homes()[0]], lesson: true, gift: 'b2' });
    expect(uiAll('hunt-home')).toHaveLength(1);
    await flush();
    expect(mockParts.home.yard).toHaveBeenCalledWith(['b2']);
    expect(ui('hunt-map').hidden).toBe(true); // (the strip is hidden in a lesson)
  });
  it('the same data writes nothing (a map event that changes nothing, every picture stays)', () => {
    Object.assign(mockMap.MapState, { next: { node: 'thao_nguyen.5', target: 'nemean', region: 0, done: 4, of: 11, boss: 'ngua_giong' }, hints: [] });
    hunt.openHunt(); arrive();
    const watch = new MutationObserver(() => {});
    watch.observe(ui('hunt').closest('.ui-dock'), { subtree: true, childList: true, attributes: true, characterData: true });
    mockMap.listeners.forEach(fn => fn());
    expect(watch.takeRecords()).toHaveLength(0);
    watch.disconnect();
  });
  it('closing puts away what was opened over it (help, deck, big card) and stops listening to the map', async () => {
    hunt.openHunt(); arrive();
    ui('hunt-help').click(); ui('hunt-deck').click(); uiAll('hunt-card')[0].click(); await flush();
    expect(mockMap.listeners.size).toBe(1);
    hunt.closeHunt();
    expect(mockParts.help.closeHelp).toHaveBeenCalled();
    expect(mockParts.deck.closeDeck).toHaveBeenCalled();
    expect(mockParts.info.closeCard).toHaveBeenCalled();
    expect(mockMap.listeners.size).toBe(0);
    expect(document.querySelector('.ui-dock')).toBeNull();
  });
});
