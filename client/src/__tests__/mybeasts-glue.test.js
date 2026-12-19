/**
 * @jest-environment jsdom
 */
// My beasts glue (game/duel/deck.js) with the real view (ui/mybeasts-view.js): every callback of the view reaches the same handler /
// network message the old screen used (put, swap, pick, the element limit, the saving, the tabs, the big card, the combo card), and
// the same data writes nothing.
jest.mock('../game/duel/deck.css', () => ({}));
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
// (ui2/live.js lost setClassName in batch 2 as dead code, the view needs it: put back here until the framework file has it again)
jest.mock('../ui2/live.js', () => { const real = jest.requireActual('../ui2/live.js'); return { ...real, setClassName: (el, v) => { if (el.className !== v) el.className = v; } }; });
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
const mockNet = { on: {} };
jest.mock('../network.js', () => ({ Network: { send: jest.fn(), on: (ev, fn) => { mockNet.on[ev] = fn; } } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
jest.mock('../ui/hud.js', () => ({ UI: { toast: jest.fn() } }));
jest.mock('../game/profile-state.js', () => ({ Profile: { online: true, on: jest.fn() } }));
jest.mock('../ui/pack-icon.js', () => ({ viewIcon: (n) => { const s = document.createElement('i'); s.dataset.pix = n; return s; } }));
jest.mock('../game/map-entry.js', () => ({ MapState: { sets: [] } }), { virtual: true });
jest.mock('../game/duel/map-entry.js', () => ({ MapState: { sets: ['nong_trai'] } }));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    duel: { deck: { beasts: 9, tricks: 3, tabs: 3, perElement: 5 }, tricks: { banana: { kind: 'trap' }, bees: { kind: 'bait' } } },
    spirits: { elements: { hoa: { name: 'Hoa' }, thuy: { name: 'Thuy' }, moc: { name: 'Moc' }, kim: { name: 'Kim' }, tho: { name: 'Tho' } } },
  },
}));
jest.mock('../game/duel/pics.js', () => ({
  nameOf: (id) => 'N' + id,
  strengthOf: (c) => (c.hp || 0) * (c.atk || 0),
  STONE: { hoa: 'stone_fire', thuy: 'stone_water', moc: 'stone_wood', kim: 'stone_metal', tho: 'stone_rock' },
  TRICK_ICON: { banana: 'banana', bees: 'item:bees' },
  picture: (id) => { const s = document.createElement('i'); s.dataset.pic = id; return s; },
  eggIcon: () => { const s = document.createElement('i'); s.dataset.pix = 'egg'; return s; },
}));
const mockInfo = { openCard: jest.fn(), closeCard: jest.fn() };
jest.mock('../game/duel/info.js', () => mockInfo);
const mockCombos = { openCombo: jest.fn(), closeCombo: jest.fn() };
jest.mock('../game/duel/combos.js', () => ({
  ...mockCombos,
  comboIcon: (id) => { const s = document.createElement('i'); s.dataset.combo = id; return s; },
  deckCombos: () => [{ id: 'kim', have: ['b1', 'banana'] }],
  allComboIds: () => ['nong_trai', 'kim'],
}));
jest.mock('../game/duel/dex.js', () => ({
  dexRows: (own) => ['b1', 'x9'].map((id) => ({ id, name: 'N' + id, el: 'hoa', rarity: 'rare', spirit: id === 'b1', dex: true, own: own.find((c) => c.id === id) || null, strength: 0 })),
  dexCard: (row) => row.own || { id: row.id, kind: 'beast', unknown: true },
  dexOrder: (rows, f) => rows.map((r) => ({ id: r.id, f })),
}));

const { Network } = require('../network.js');
const { Sound } = require('../audio/sound.js');
const { UI } = require('../ui/hud.js');
const { MSG } = require('@shared/protocol');
let openDeck, closeDeck, closeAllOverlays;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  ({ openDeck, closeDeck } = require('../game/duel/deck.js'));
  ({ closeAllOverlays } = require('../ui/overlays.js'));
});

const beast = (id, el, hp = 2, atk = 2) => ({ id, kind: 'beast', el, rarity: 'common', stars: 1, hp, atk, eggs: 1, more: 0 });
const OWN = [beast('b1', 'hoa', 5, 4), beast('b2', 'thuy', 3, 3), beast('b3', 'moc'), ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((id) => beast(id, 'kim'))];
const TRICKS = [{ id: 'banana', kind: 'trick', eggs: 1 }, { id: 'bees', kind: 'trick', eggs: 2, locked: true, count: 'won', n: 2, need: 5 }];
const answer = (o = {}) => ({ op: 'decks', at: 0, set: [true, false, false], decks: [{ beasts: ['b1'], tricks: ['banana'] }, { beasts: [], tricks: [] }, { beasts: [], tricks: [] }], own: OWN, tricks: TRICKS, ...o });
const say = (d) => mockNet.on.onDuel(d);
const sent = () => Network.send.mock.calls.map((c) => c[1]);
const q = (s) => document.querySelector(s);
const qa = (s) => [...document.querySelectorAll(s)];
const place = (i) => q(`[data-act="place"][data-id="${i}"]`);
const own = (id) => q(`[data-act="own"][data-id="${id}"]`);
const decks = () => qa('.mb-decks .mb-pick');
const sorts = () => qa('.mb-sort .mb-pick');
const filters = () => qa('.mb-filter:not(.mb-dexfilter) .mb-pick');
const tabBtns = () => qa('.ui-tabs-folder .ui-tab');
const host = () => q('section.dk');
const open = (parent = null, which = 'deck') => { openDeck(parent, which); say(answer()); };
const use = (node) => { node.click(); }; // (a tap on a card lifts it; the second tap says where)
const X = [beast('x1', 'hoa'), beast('x2', 'tho'), beast('x3', 'tho')];
const FULL = { own: [...OWN, ...X], decks: [{ beasts: ['b1', 'b2', 'b3', 'h1', 'h2', 'h3', 'h4', 'h5', 'x1'], tricks: ['banana'] }, { beasts: [], tricks: [] }, { beasts: [], tricks: [] }] };
const openFull = () => { openDeck(null, 'deck'); say(answer(JSON.parse(JSON.stringify(FULL)))); }; // (the engine changes the answer's lists in place: a copy each time)

beforeEach(() => {
  jest.useFakeTimers();
  Network.send.mockClear(); Sound.play.mockClear(); UI.toast.mockClear(); mockInfo.openCard.mockClear(); mockInfo.closeCard.mockClear();
  mockCombos.openCombo.mockClear(); mockCombos.closeCombo.mockClear();
  localStorage.clear();
});
afterEach(() => { closeDeck(); jest.useRealTimers(); });

describe('my beasts glue', () => {
  it('opens at once with the places empty, asks the server for the decks, plays pop; the answer fills places and the grid', () => {
    openDeck(null, 'deck');
    expect(host()).not.toBeNull();
    expect(sent()).toEqual([{ op: 'decks' }]);
    expect(Network.send.mock.calls[0][0]).toBe(MSG.DUEL);
    expect(Sound.play).toHaveBeenCalledWith('pop');
    expect(qa('[data-act="own"]').length).toBe(0);
    say(answer());
    expect(place(0).dataset.state).not.toBe('empty');
    expect(place(1).dataset.state).toBe('empty');
    expect(place(9).dataset.state).not.toBe('empty');
    expect(qa('[data-act="own"]').length).toBe(OWN.length - 1); // (b1 is in the open deck: the list under it does not show it)
  });
  it('an answer without own before the first full one is let go', () => {
    openDeck(null, 'deck');
    say({ op: 'decks', at: 0, set: [true], decks: [] });
    expect(qa('[data-act="own"]').length).toBe(0);
  });
  it('the ✕ closes, flushes an unsent change and stores the owned ids as seen; the big card and combo card go with it', () => {
    open();
    use(own('b2'));
    expect(sent()).toEqual([{ op: 'decks' }]);
    q('[data-ui="mybeasts-close"]').click();
    expect(host()).toBeNull();
    expect(sent()[1]).toEqual({ op: 'deck', at: 0, deck: { beasts: ['b1', 'b2'], tricks: ['banana'] } });
    expect(JSON.parse(localStorage.getItem('duel.seenCards'))).toEqual(OWN.map((c) => c.id));
    expect(mockInfo.closeCard).toHaveBeenCalled();
    expect(mockCombos.closeCombo).toHaveBeenCalled();
  });
  it('a tap on the dim area closes it, not while a big card is shown, not a tap in the box', () => {
    open();
    place(0).click();
    expect(host()).not.toBeNull();
    const shown = document.createElement('div'); shown.className = 'di'; host().append(shown);
    host().click();
    expect(host()).not.toBeNull();
    shown.remove();
    host().click();
    expect(host()).toBeNull();
  });
  it('Esc / another panel (closeAllOverlays) closes it; offline closes it (Profile.on)', () => {
    open();
    closeAllOverlays();
    expect(host()).toBeNull();
    open();
    const { Profile } = require('../game/profile-state.js');
    const off = Profile.on.mock.calls[0][0];
    off(null);
    expect(host()).toBeNull();
  });
  it('opened over another screen (parent) it lives in that screen and does not close the other overlays; it is gone with it when opened again', () => {
    const screen = document.createElement('div'); document.body.append(screen);
    open(screen);
    expect(screen.contains(host())).toBe(true);
    screen.remove();
    openDeck(null, 'dex'); // (the screen under it is gone: the old one is closed, a new one opens)
    expect(document.querySelectorAll('section.dk').length).toBe(1);
    expect(host().classList.contains('alone')).toBe(true);
  });
  it('the three page tabs: showTab switches the page without a network message (the active one is a no-op); the bag opens on the dex', () => {
    open();
    expect(q('.mb-page.mb-deck').hidden).toBe(false);
    Network.send.mockClear(); Sound.play.mockClear();
    tabBtns()[0].click();
    expect(Sound.play).not.toHaveBeenCalled();
    tabBtns()[1].click();
    expect(Sound.play).toHaveBeenCalledWith('click');
    expect(q('.mb-page.mb-deck').hidden).toBe(true);
    expect(qa('[data-act="dex"]').length).toBe(2);
    tabBtns()[2].click();
    expect(qa('.mb-book [data-act="combo"]').length).toBe(2);
    expect(Network.send).not.toHaveBeenCalled();
    closeDeck();
    open(null, 'dex');
    expect(qa('[data-act="dex"]').length).toBe(2);
  });
  it('selectDeck: flushes an unsent change, sends { op: deck, at }, a second tap on the open one does nothing', () => {
    open();
    use(own('b2'));
    Network.send.mockClear();
    decks()[0].click();
    expect(Network.send).not.toHaveBeenCalled();
    decks()[1].click();
    expect(sent()).toEqual([{ op: 'deck', at: 0, deck: { beasts: ['b1', 'b2'], tricks: ['banana'] } }, { op: 'deck', at: 1 }]);
    jest.advanceTimersByTime(1000);
    expect(Network.send).toHaveBeenCalledTimes(2);
    expect(Sound.play).toHaveBeenCalledWith('click');
  });
  it('autoDeck: sends { op: deck, at, deck: null } at once, drops an unsent change, plays success', () => {
    open();
    use(own('b2'));
    Network.send.mockClear();
    q('[data-act="auto"]').click();
    expect(sent()).toEqual([{ op: 'deck', at: 0, deck: null }]);
    jest.advanceTimersByTime(1000);
    expect(Network.send).toHaveBeenCalledTimes(1);
    expect(Sound.play).toHaveBeenCalledWith('success');
  });
  it('tapOwn: Add to deck puts the card in a free place (saved 350 ms after the last change); a card already in the deck offers Swap, which picks it (nothing is sent: a deck is always whole)', () => {
    open();
    use(own('b2'));
    expect(place(1).dataset.state).not.toBe('empty');
    use(own('b3'));
    Network.send.mockClear();
    jest.advanceTimersByTime(349);
    expect(Network.send).not.toHaveBeenCalled();
    jest.advanceTimersByTime(2);
    expect(sent()).toEqual([{ op: 'deck', at: 0, deck: { beasts: ['b1', 'b2', 'b3'], tricks: ['banana'] } }]);
    Network.send.mockClear();
    expect(own('b2')).toBeNull(); // (in the deck now: gone from the list)
    place(1).click(); // (a place of the deck: lifted, nothing sent)
    expect(place(1).classList.contains('mb-sel')).toBe(true);
    jest.advanceTimersByTime(400);
    expect(Network.send).not.toHaveBeenCalled();
    place(2).click(); // (the second tap says where: b2 and b3 change places, saved)
    jest.advanceTimersByTime(400);
    expect(sent()).toEqual([{ op: 'deck', at: 0, deck: { beasts: ['b1', 'b3', 'b2'], tricks: ['banana'] } }]);
  });
  it('the list under the deck holds only the cards NOT in the open deck, follows Deck 1/2/3, and a card taken out is listed again at once', () => {
    openFull();
    const ids = () => qa('[data-act="own"]').map((n) => n.dataset.id).sort();
    expect(ids()).toEqual(['h6', 'x2', 'x3']); // (the deck holds b1 b2 b3 h1-h5 x1)
    use(own('x2'));
    place(0).click(); // (x2 takes b1's place: b1 is out of the deck)
    place(0).click();
    jest.advanceTimersByTime(400);
    expect(ids()).toEqual(['b1', 'h6', 'x3']);
    expect(qa('[data-act="own"][data-state="picked"]').length).toBe(0);
    decks()[1].click(); // (Deck 2 is empty: everything is listed)
    expect(ids().length).toBe(OWN.length + X.length);
    decks()[0].click();
    expect(ids()).toEqual(['b1', 'h6', 'x3']);
  });
  it('every card in the open deck: the list is replaced by the one line duel.allInDeck; an element with none owned still says duel.noneYet', () => {
    openDeck(null, 'deck');
    say(answer({ own: OWN.slice(0, 2), decks: [{ beasts: ['b1', 'b2'], tricks: ['banana'] }, { beasts: [], tricks: [] }, { beasts: [], tricks: [] }] }));
    expect(qa('[data-act="own"]').length).toBe(0);
    expect(q('.mb-empty').hidden).toBe(false);
    expect(q('.mb-empty').textContent).toBe('duel.allInDeck');
    filters()[3].click(); // (no beast of that element at all)
    expect(q('.mb-empty').textContent).toBe('duel.noneYet');
  });
  it('a full deck: Use picks the card (the places wait), a tap on a place puts it there, a tap on the picked card lets it go', () => {
    openFull();
    use(own('x2'));
    expect(own('x2').classList.contains('mb-sel')).toBe(true);
    own('x2').click();
    expect(own('x2').classList.contains('mb-sel')).toBe(false);
    use(own('x2'));
    place(2).click();
    jest.advanceTimersByTime(400);
    expect(sent().pop()).toEqual({ op: 'deck', at: 0, deck: { beasts: ['b1', 'b2', 'x2', 'h1', 'h2', 'h3', 'h4', 'h5', 'x1'], tricks: ['banana'] } });
  });
  it('tap-tap: a list card lifts, the deck shows the swap mark, a tap on a deck card swaps, the lifted card shows nothing sent before', () => {
    openFull();
    own('x2').click();
    expect(own('x2').classList.contains('mb-sel')).toBe(true);
    expect(q('.mb-places').hasAttribute('data-lift')).toBe(true);
    expect(q('.ui-pop')).toBeNull();
    jest.advanceTimersByTime(400);
    expect(sent()).toEqual([{ op: 'decks' }]);
    place(3).click();
    jest.advanceTimersByTime(400);
    expect(sent().pop()).toEqual({ op: 'deck', at: 0, deck: { beasts: ['b1', 'b2', 'b3', 'x2', 'h2', 'h3', 'h4', 'h5', 'x1'], tricks: ['banana'] } });
    expect(own('h1')).not.toBeNull(); // (h1 is back in the list)
    expect(q('.mb-places').hasAttribute('data-lift')).toBe(false);
  });
  it('tap-tap the other way: a deck card lifts, a list card swaps in; one swap, no double send', () => {
    openFull();
    place(0).click();
    expect(place(0).classList.contains('mb-sel')).toBe(true);
    own('x3').click();
    own('x3'); // (x3 is in the deck now: gone from the list)
    jest.advanceTimersByTime(400);
    const deckMsgs = sent().filter((m) => m.op === 'deck');
    expect(deckMsgs.length).toBe(1);
    expect(deckMsgs[0].deck.beasts[0]).toBe('x3');
    expect(own('b1')).not.toBeNull();
  });
  it('tap the lifted card again, tap outside on the empty page, Deck 1/2/3, an Esc-free cancel: the lifted card is let go and nothing is sent', () => {
    openFull();
    own('x2').click(); own('x2').click();
    expect(own('x2').classList.contains('mb-sel')).toBe(false);
    own('x2').click();
    q('.mb-hint').click(); // (outside every card)
    expect(own('x2').classList.contains('mb-sel')).toBe(false);
    own('x2').click();
    decks()[1].click(); // (Deck 2: the lifted card is cancelled)
    decks()[0].click();
    expect(qa('.mb-sel').length).toBe(0);
    jest.advanceTimersByTime(1000);
    expect(sent().filter((m) => m.op === 'deck' && m.deck).length).toBe(0); // (only the two deck choices, no card moved)
  });
  it('a hold on a card opens the big card and lifts nothing; the tap that ends it does nothing', () => {
    open();
    const n = place(0);
    n.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    jest.advanceTimersByTime(460);
    n.dispatchEvent(new Event('pointerup', { bubbles: true }));
    n.click();
    expect(mockInfo.openCard.mock.calls[0][1].id).toBe('b1');
    expect(n.classList.contains('mb-sel')).toBe(false);
  });
  it('a mouse drag of a list card onto a deck card swaps; onto the list or a trick place with a beast does nothing', () => {
    openFull();
    const ptr = (node, type, x, y) => { const e = new Event(type, { bubbles: true }); Object.assign(e, { clientX: x, clientY: y, pointerType: 'mouse' }); node.dispatchEvent(e); };
    const target = place(2);
    document.elementFromPoint = () => target;
    const src = own('x2');
    ptr(src, 'pointerdown', 10, 10);
    ptr(src, 'pointermove', 30, 30);
    expect(document.querySelector('.mb-ghost')).not.toBeNull();
    ptr(src, 'pointerup', 30, 30);
    expect(document.querySelector('.mb-ghost')).toBeNull();
    jest.advanceTimersByTime(400);
    expect(sent().pop().deck.beasts[2]).toBe('x2');
    // a beast dropped on the trick place: nothing
    const before = sent().length;
    document.elementFromPoint = () => place(9);
    const s2 = own('b3');
    ptr(s2, 'pointerdown', 10, 10); ptr(s2, 'pointermove', 40, 40); ptr(s2, 'pointerup', 40, 40);
    jest.advanceTimersByTime(400);
    expect(sent().length).toBe(before);
    delete document.elementFromPoint;
  });
  it('a sixth beast of one element is refused: toast duel.deckElement, nothing changes, nothing is sent', () => {
    open();
    say(answer({ decks: [{ beasts: ['h1', 'h2', 'h3', 'h4', 'h5'], tricks: [] }, { beasts: [], tricks: [] }, { beasts: [], tricks: [] }] }));
    Network.send.mockClear();
    use(own('h6'));
    expect(UI.toast).toHaveBeenCalledWith('duel.deckElement{"n":5}');
    expect(place(5).dataset.state).toBe('empty');
    jest.advanceTimersByTime(1000);
    expect(Network.send).not.toHaveBeenCalled();
  });
  it('a tap on a locked trick opens its big card (how it is earned) with the list of the grid, and puts nothing in the deck', () => {
    open();
    filters()[6].click();
    own('bees').click();
    expect(mockInfo.openCard).toHaveBeenCalledTimes(1);
    const [parent, card, list] = mockInfo.openCard.mock.calls[0];
    expect(parent).toBe(host());
    expect(card.id).toBe('bees');
    expect(list.map((c) => c.id)).toEqual(['bees']); // (banana is in the open deck: not in this list)
    jest.advanceTimersByTime(1000);
    expect(sent()).toEqual([{ op: 'decks' }]);
  });
  it('longPress on a place opens the big card among the cards of the deck; on a grid card among the cards of the grid; on a dex tile among the dex', () => {
    open();
    const hold = (node) => { node.dispatchEvent(new Event('pointerdown', { bubbles: true })); jest.advanceTimersByTime(460); node.dispatchEvent(new Event('pointerup', { bubbles: true })); };
    hold(place(0));
    expect(mockInfo.openCard.mock.calls[0][1].id).toBe('b1');
    expect(mockInfo.openCard.mock.calls[0][2].map((c) => c.id)).toEqual(['b1', 'banana']);
    hold(own('b2'));
    expect(mockInfo.openCard.mock.calls[1][1].id).toBe('b2');
    expect(mockInfo.openCard.mock.calls[1][2].length).toBe(OWN.length - 1);
    own('b2').click(); // (the tap that ends a long press does nothing else)
    expect(Network.send).toHaveBeenCalledTimes(1);
    tabBtns()[1].click();
    hold(q('[data-act="dex"][data-id="x9"]'));
    expect(mockInfo.openCard.mock.calls[2][1]).toEqual({ id: 'x9', kind: 'beast', unknown: true });
    expect(mockInfo.openCard.mock.calls[2][2].length).toBe(2);
  });
  it('a touch hold: the click comes AFTER the finger lifts (later than a 0 ms timer): the big card opens once, no tap action, passed as held; the next tap works', () => {
    open();
    const sendsBefore = Network.send.mock.calls.length;
    const node = place(0);
    node.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    jest.advanceTimersByTime(460);
    node.dispatchEvent(new Event('pointerup', { bubbles: true }));
    jest.advanceTimersByTime(50);
    node.click();
    expect(mockInfo.openCard).toHaveBeenCalledTimes(1);
    expect(mockInfo.openCard.mock.calls[0][3]).toBe(true);
    node.click();
    expect(node.classList.contains('mb-sel')).toBe(true); // (the next tap lifts it)
    expect(Network.send.mock.calls.length).toBe(sendsBefore);
  });
  it('a tap on a dex tile shows its card big (not owned: the real numbers)', () => {
    open(null, 'dex');
    q('[data-act="dex"][data-id="b1"]').click();
    expect(mockInfo.openCard.mock.calls[0][1].id).toBe('b1');
    expect(mockInfo.openCard.mock.calls[0][1].hp).toBe(5);
  });
  it('setSort / setFilter / dexFilter: click sound, the page redrawn with the new value, nothing sent', () => {
    open();
    Network.send.mockClear(); Sound.play.mockClear();
    sorts()[1].click();
    expect(sorts()[1].getAttribute('aria-pressed')).toBe('true');
    filters()[4].click();
    expect(filters()[4].getAttribute('aria-pressed')).toBe('true');
    expect(qa('[data-act="own"]').every((b) => ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(b.dataset.id))).toBe(true);
    tabBtns()[1].click();
    qa('.mb-dexfilter .mb-pick')[2].click();
    expect(qa('.mb-dexfilter .mb-pick')[2].getAttribute('aria-pressed')).toBe('true');
    expect(Network.send).not.toHaveBeenCalled();
    expect(Sound.play).toHaveBeenCalledWith('click');
  });
  it('openCombo: from the deck strip with the cards that count; from the book with found (fired or all owned)', () => {
    open();
    q('[data-act="combo"]').click();
    expect(mockCombos.openCombo).toHaveBeenCalledWith(host(), 'kim', { have: ['b1', 'banana'] });
    tabBtns()[2].click();
    qa('.mb-book [data-act="combo"]').find((b) => b.dataset.id === 'nong_trai').click();
    expect(mockCombos.openCombo).toHaveBeenLastCalledWith(host(), 'nong_trai', { found: true });
    qa('.mb-book [data-act="combo"]').find((b) => b.dataset.id === 'kim').click();
    expect(mockCombos.openCombo).toHaveBeenLastCalledWith(host(), 'kim', { found: false });
  });
  it('the server refuses the deck (duel.badDeck / duel.deckElement): it asks again at once and the pick is cleared; an unsent change is dropped', () => {
    openFull();
    use(own('x2'));
    expect(own('x2').classList.contains('mb-sel')).toBe(true);
    Network.send.mockClear();
    say({ op: 'refused', code: 'duel.badDeck' });
    expect(sent()).toEqual([{ op: 'decks' }]);
    expect(own('x2').classList.contains('mb-sel')).toBe(false);
    jest.advanceTimersByTime(1000);
    expect(Network.send).toHaveBeenCalledTimes(1);
    say({ op: 'refused', code: 'duel.deckElement' });
    expect(Network.send).toHaveBeenCalledTimes(2);
    say({ op: 'refused', code: 'other' });
    expect(Network.send).toHaveBeenCalledTimes(2);
  });
  it('a later answer without own refreshes the decks, but one older than the finger (an unsent change) is let go', () => {
    open();
    use(own('b2'));
    say({ op: 'decks', at: 0, set: [true, true, true], decks: [{ beasts: ['b3'], tricks: [] }, { beasts: [], tricks: [] }, { beasts: [], tricks: [] }] });
    expect(place(1).dataset.state).not.toBe('empty');
    jest.advanceTimersByTime(400);
    say({ op: 'decks', at: 0, set: [true, true, true], decks: [{ beasts: ['b3'], tricks: [] }, { beasts: [], tricks: [] }, { beasts: [], tricks: [] }] });
    expect(place(0).dataset.id).toBe('0');
    expect(place(1).dataset.state).toBe('empty');
    expect(place(0).getAttribute('aria-label')).toBe('Nb3');
  });
  it('a beast that left the stock vanishes from the grid and the place holding an unknown id is empty', () => {
    open();
    say(answer({ own: OWN.filter((c) => c.id !== 'b1') }));
    expect(own('b1')).toBeNull();
    expect(place(0).dataset.state).toBe('empty');
  });
  it('first visit: nothing is new; a beast not in the stored list gets the new mark', () => {
    open();
    expect(qa('.mb-isnew').length).toBe(0);
    closeDeck();
    localStorage.setItem('duel.seenCards', JSON.stringify(['b1', 'b2']));
    open();
    expect(qa('.mb-isnew').map((b) => b.dataset.id).sort()).toEqual(['b3', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
  });
  it('same data writes nothing (deck page, dex, book)', () => {
    open();
    const mo = new MutationObserver(() => {});
    mo.observe(host(), { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    Sound.play.mockClear();
    for (const k of [1, 2, 0]) { tabBtns()[k].click(); mo.takeRecords(); tabBtns()[k].click(); expect(mo.takeRecords().length).toBe(0); }
    mo.disconnect();
  });
});

describe('the big card shows above the My beasts panel (CSS stacking, the root cause of "Xem does nothing")', () => {
  const fs = require('fs');
  const path = require('path');
  const css = (rel) => fs.readFileSync(path.join(__dirname, rel), 'utf8');
  const rank = (expr) => { // a z-index expression `var(--ui-z-NAME)` or `calc(var(--ui-z-NAME) + N)` as [token, offset]
    const m = /var\(--ui-z-([a-z0-9-]+)\)(?:\s*\+\s*(\d+))?/.exec(expr);
    return m ? [m[1], Number(m[2] || 0)] : null;
  };
  const tokens = {}; for (const m of css('../ui-packs/v1/tokens.css').matchAll(/--ui-z-([a-z0-9-]+):\s*(-?\d+);/g)) tokens[m[1]] = Number(m[2]);
  const zOf = (expr) => { const r = rank(expr); return r ? tokens[r[0]] + r[1] : Number(expr); };
  it('.di (the big card) is above the panel it is shown over (host .dk holds both, in one stacking context)', () => {
    const di = /\.di\s*\{[^}]*z-index:\s*([^;]+);/.exec(css('../game/duel/info.css'));
    const panelZ = /z-index:\s*(var\(--ui-z-panel\))/.exec(css('../ui2/panel.css'));
    expect(di).not.toBeNull();
    expect(panelZ).not.toBeNull();
    expect(zOf(di[1])).toBeGreaterThan(zOf(panelZ[1]));
  });
});
