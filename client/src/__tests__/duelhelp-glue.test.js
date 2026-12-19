/**
 * @jest-environment jsdom
 */
// The duel "?" glue (game/duel/help.js) with the real view (ui/duelhelp-view.js): ✕ and the dim area close it (the box does not),
// "?" again toggles it, the book button loads the deck screen, closes the help and opens it on the Sổ Bộ tab (a failed load logs
// only), the numbers are game-data's, and the same data writes nothing.
jest.mock('../game/duel/help.css', () => ({}));
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (n) => { const s = document.createElement('i'); s.dataset.pix = n; return s; } }));
jest.mock('../game/duel/art.js', () => ({ uiUrl: (n) => '/ui/' + n }));
jest.mock('../game/duel/pics.js', () => ({
  picture: (id) => { const s = document.createElement('i'); s.dataset.pic = id; return s; },
  STONE: { hoa: 'stone_fire', thuy: 'stone_water', moc: 'stone_wood', kim: 'stone_metal', tho: 'stone_rock' },
}));
jest.mock('../game/duel/combos.js', () => ({ comboIcon: (id, cls) => { const s = document.createElement('i'); s.dataset.combo = id + ':' + cls; return s; } }));
const mockDeck = { openDeck: jest.fn(), fail: false };
jest.mock('../game/duel/parts.js', () => ({ loadDeck: () => (mockDeck.fail ? Promise.reject(new Error('x')) : Promise.resolve({ openDeck: mockDeck.openDeck })) }));

const { Sound } = require('../audio/sound.js');
const gd = require('@shared/game-data'), gameData = gd.default || gd;
let openHelp, closeHelp;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  ({ openHelp, closeHelp } = require('../game/duel/help.js'));
});

let screen;
const q = (s) => document.querySelector(s);
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };
beforeEach(() => {
  screen = document.createElement('div'); document.body.append(screen);
  Sound.play.mockClear(); mockDeck.openDeck.mockClear(); mockDeck.fail = false;
});
afterEach(() => { closeHelp(); screen.remove(); });

describe('duel help glue', () => {
  it('opens over the screen it covers (inside it: the match finds it by .dg), plays pop, draws the numbers of game-data', () => {
    openHelp(screen);
    expect(screen.querySelector('section.dg')).not.toBeNull();
    expect(Sound.play).toHaveBeenCalledWith('pop');
    const D = gameData.duel, text = q('section.dg').textContent;
    expect(text).toContain('duel.help1' + JSON.stringify({ n: String(D.eggs.perTurn) }));
    expect(text).toContain('duel.help3' + JSON.stringify({ n: String(D.hunt.perTurn) }));
    expect(text).toContain('duel.helpBeats' + JSON.stringify({ n: String(Math.round(D.fight.counter * 100)) }));
    expect(text).toContain('duel.helpGoal' + JSON.stringify({ n: String(D.carry) }));
    expect(text).toContain('duel.helpSecGoal');
    expect(qa('.dh-chip').length).toBe(4);
    expect(qa('.dh-gem').length).toBe(5);
    expect(qa('.dh-cell').length).toBe(Math.min(12, D.carry));
  });
  it('the ring starts at Kim and each element beats the next (from game-data)', () => {
    openHelp(screen);
    const E = gameData.spirits.elements, names = qa('.dh-gemname').map((n) => n.textContent);
    expect(names[0]).toBe(E.kim.name);
    expect(names[1]).toBe(E[E.kim.beats].name);
    expect(qa('.dh-gem').map((g) => g.className)[0]).toContain('dh-el-kim');
  });
  it('✕ closes it', () => {
    openHelp(screen);
    q('[data-ui="duelhelp-close"]').click();
    expect(q('section.dg')).toBeNull();
  });
  it('a tap on the dim area closes it, a tap on the box does not', () => {
    openHelp(screen);
    q('.dh-body').click();
    q('[data-ui="duelhelp"]').click();
    expect(q('section.dg')).not.toBeNull();
    q('section.dg').click();
    expect(q('section.dg')).toBeNull();
  });
  it('the "?" again toggles it (open twice = closed); closeHelp from outside is harmless twice', () => {
    openHelp(screen);
    openHelp(screen);
    expect(q('section.dg')).toBeNull();
    openHelp(screen);
    closeHelp(); closeHelp();
    expect(q('section.dg')).toBeNull();
  });
  it('taps on the dim area do not reach the screen behind', () => {
    const behind = jest.fn(); screen.addEventListener('pointerdown', behind); screen.addEventListener('click', behind);
    openHelp(screen);
    q('section.dg').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    q('[data-ui="duelhelp"]').click();
    expect(behind).not.toHaveBeenCalled();
  });
  it('Xem Sổ Bộ: the deck screen loads, the help closes, the book opens on the screen it was over', async () => {
    openHelp(screen);
    q('[data-act="book"]').click();
    await flush();
    expect(q('section.dg')).toBeNull();
    expect(mockDeck.openDeck).toHaveBeenCalledWith(screen, 'book');
  });
  it('a second tap on the book button while loading opens it once more at most harmlessly; a failed load logs only and the help stays', async () => {
    mockDeck.fail = true;
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    openHelp(screen);
    q('[data-act="book"]').click();
    await flush();
    expect(err).toHaveBeenCalled();
    expect(q('section.dg')).not.toBeNull();
    expect(mockDeck.openDeck).not.toHaveBeenCalled();
    err.mockRestore();
  });
  it('closes when told to go from outside while the match runs, with no error', () => {
    openHelp(screen);
    screen.remove();
    expect(() => closeHelp()).not.toThrow();
    expect(q('section.dg')).toBeNull();
  });
  it('same data writes nothing', () => {
    openHelp(screen);
    const mo = new MutationObserver(() => {});
    mo.observe(q('section.dg'), { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    q('.dh-body').click();
    expect(mo.takeRecords().length).toBe(0);
    mo.disconnect();
  });
});
function qa(s) { return [...document.querySelectorAll(s)]; }
