/**
 * @jest-environment jsdom
 */
// The incoming challenge card glue (game/duel/invite.js) with the real view (ui/challenge-view.js): every callback of the view
// reaches the same network message / game call the old card made; one answer per challenge; the card goes by timer / gone / new.
jest.mock('../game/duel/invite.css', () => ({}));
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('../network.js', () => ({ Network: { send: jest.fn(), on: jest.fn() } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
jest.mock('../ui/hud.js', () => ({ UI: { toast: jest.fn() } }));
jest.mock('../ui/avatar.js', () => ({ drawAvatar: jest.fn() }));
jest.mock('../engine/registry.js', () => ({ Registry: { characters: new Map([['hero', { look: {} }]]) } }));
const mockDuel = { openDuel: jest.fn(() => Promise.resolve()), fail: false };
jest.mock('../game/duel/parts.js', () => ({ loadGame: () => (mockDuel.fail ? Promise.reject(new Error('x')) : Promise.resolve({ openDuel: mockDuel.openDuel })) }));

const { Network } = require('../network.js');
const { Sound } = require('../audio/sound.js');
const { UI } = require('../ui/hud.js');
const { MSG } = require('@shared/protocol');
let invited;
beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  ({ invited } = require('../game/duel/invite.js'));
});
beforeEach(() => {
  jest.useFakeTimers();
  Network.send.mockClear(); Sound.play.mockClear(); UI.toast.mockClear(); mockDuel.openDuel.mockClear(); mockDuel.fail = false;
  invited({ id: 'gone-all', gone: true });
});
afterEach(() => { jest.useRealTimers(); document.body.classList.remove('duel-on'); document.querySelectorAll('section.duel').forEach(e => e.remove()); });

const ui = (n) => document.querySelector(`[data-ui="${n}"]`);
const shown = () => { const c = ui('challenge-card'); return !!c && !c.hidden && document.body.contains(c); };
let n = 0, id = 'c0'; // (a challenge id is answered once: every test asks with a new one, as the server does)
const ask = (o = {}) => { if (!o.id) id = 'c' + (++n); invited({ id, from: { name: 'Bo', character: 'hero' }, ms: 15000, ...o }); };
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

describe('challenge glue', () => {
  it('shows the card in the top stack with the friend sentence, plays pop; the revenge key for a rematch', () => {
    ask();
    expect(shown()).toBe(true);
    expect(ui('challenge-card').closest('#layersTop')).not.toBeNull();
    expect(ui('challenge-card').getAttribute('aria-label')).toBe('duel.inviteFrom{"name":"Bo"}');
    expect(Sound.play).toHaveBeenCalledWith('pop');
    ask({ id: 'rv1', revenge: true });
    expect(ui('challenge-card').getAttribute('aria-label')).toBe('duel.inviteRevenge{"name":"Bo"}');
  });
  it('Đấu: click sound, the card goes at once, the match opens with { accept: id }', async () => {
    ask();
    ui('challenge-accept').click();
    expect(shown()).toBe(false);
    expect(Sound.play).toHaveBeenCalledWith('click');
    await flush();
    expect(mockDuel.openDuel).toHaveBeenCalledWith({ accept: id });
    expect(Network.send).not.toHaveBeenCalled();
  });
  it('Đấu when the duel cannot load: the toast duel.noLoad, the card is already gone', async () => {
    mockDuel.fail = true;
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    ask();
    ui('challenge-accept').click();
    await flush(); await flush();
    expect(UI.toast).toHaveBeenCalledWith('duel.noLoad');
    expect(shown()).toBe(false);
    err.mockRestore();
  });
  it('Để sau: tells the server "no" (MSG.DUEL answer), closes the card; a second tap does nothing', () => {
    ask();
    const b = ui('challenge-decline');
    b.click(); b.click();
    expect(Network.send.mock.calls).toEqual([[MSG.DUEL, { op: 'answer', id, yes: false }]]);
    expect(shown()).toBe(false);
  });
  it('the timer running out takes the card away and a late tap does nothing', () => {
    ask();
    const yes = ui('challenge-accept');
    jest.advanceTimersByTime(15001);
    expect(shown()).toBe(false);
    yes.click();
    expect(Network.send).not.toHaveBeenCalled();
    expect(mockDuel.openDuel).not.toHaveBeenCalled();
  });
  it('the sender cancelling (gone) removes the card; a gone for another id does not', () => {
    ask();
    invited({ id: 'other', gone: true });
    expect(shown()).toBe(true);
    invited({ id, gone: true });
    expect(shown()).toBe(false);
  });
  it('a newer invitation replaces the old one (one card) and is answered on its own id', () => {
    ask();
    ask({ id: 'new1', from: { name: 'Mi', character: 'hero' } });
    expect(document.querySelectorAll('[data-ui="challenge-card"]')).toHaveLength(1);
    expect(ui('challenge-card').getAttribute('aria-label')).toBe('duel.inviteFrom{"name":"Mi"}');
    ui('challenge-decline').click();
    expect(Network.send).toHaveBeenCalledWith(MSG.DUEL, { op: 'answer', id: 'new1', yes: false });
  });
  it('over the duel screen it hangs there (in-duel, the screen marked asked) and leaves it clean when it goes', () => {
    const duel = document.createElement('section'); duel.className = 'duel';
    document.body.append(duel); document.body.classList.add('duel-on');
    ask();
    const host = ui('challenge-card').parentElement;
    expect(host.parentElement).toBe(duel);
    expect(host.classList.contains('in-duel')).toBe(true);
    expect(duel.classList.contains('asked')).toBe(true);
    expect(ui('challenge-card').className).toContain('ch-duel');
    invited({ id, gone: true });
    expect(duel.classList.contains('asked')).toBe(false);
    expect(duel.contains(host)).toBe(false);
  });
  it('time passing with nothing new writes nothing (the bar runs by itself in the view)', () => {
    ask();
    const root = ui('challenge-card');
    const mo = new MutationObserver(() => {});
    mo.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    jest.advanceTimersByTime(5000);
    expect(mo.takeRecords()).toHaveLength(0);
    mo.disconnect();
  });
});
