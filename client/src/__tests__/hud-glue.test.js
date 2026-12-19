/**
 * @jest-environment jsdom
 */
// The HUD glue (ui/hud-glue.js, ui/hud-registry.js) with the real view (ui/hud-view.js): every callback of the view reaches the
// same move the old chip / bar / quest line made, and the same data again writes nothing.
jest.mock('../ui2/ref.js', () => ({ panelRef: () => null, uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n }));
jest.mock('@shared/game-data', () => ({ __esModule: true, default: { levelTail: { badgeAt: [100, 150] } } }));
jest.mock('@shared/level-rules', () => ({ tierOf: (level) => (level >= 100 ? 1 : 0) }));
const mockProfile = { state: null, subs: [], on(fn) { this.subs.push(fn); } };
jest.mock('../game/profile-state.js', () => ({ Profile: mockProfile }));
jest.mock('../engine/registry.js', () => ({ Registry: { characters: { get: () => ({ id: 'nana', look: {} }) } } }));
jest.mock('../game/player.js', () => ({ app: { character: 'nana' } }));
jest.mock('../ui/avatar.js', () => ({ drawAvatar: jest.fn() }));
jest.mock('../game/wear.js', () => ({ dressLook: () => ({}), outfitOf: () => ({}) }));
jest.mock('../ui/big-number.js', () => ({ formatFull: (n) => String(n) }));
const mockCoins = { bindText: jest.fn() };
jest.mock('../ui/coin-counter.js', () => ({ CoinCounter: mockCoins }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));

let Hud, HudBar;
beforeAll(() => {
  window.requestAnimationFrame = () => 0; // (the test flushes by hand)
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  document.body.classList.add('ingame');
  ({ HudBar } = require('../ui/hud-registry.js'));
  ({ Hud } = require('../ui/hud-glue.js'));
});

const q = (name) => document.querySelector(`[data-ui="${name}"]`);
const bagClick = jest.fn(), sysClick = jest.fn(), friendsClick = jest.fn(), mapClick = jest.fn();

describe('hud glue', () => {
  beforeAll(() => {
    HudBar.define({ id: 'bag', order: 45, icon: 'B', label: 'Bag', onClick: bagClick, visible: () => true });
    HudBar.define({ id: 'friends', order: 55, icon: 'F', label: 'Friends', onClick: friendsClick, visible: () => false });
    HudBar.define({ id: 'zoomap', order: 56, icon: 'M', label: 'Map', onClick: mapClick, visible: () => true });
    HudBar.define({ id: 'system', order: 90, icon: 'S', label: 'Settings', onClick: sysClick });
    HudBar.define({ id: 'games', order: 60, icon: 'G', label: 'Games', onClick: jest.fn(), visible: () => true });
    Hud.flush();
  });

  it('draws the registry buttons in the row: a hidden one takes no room, the home never shows Games', () => {
    const ids = [...document.querySelectorAll('[data-ui="hud-row"] > *')].map((b) => b.dataset.ui);
    expect(ids).toEqual(['hud-btn-zoomap', 'hud-btn-bag', 'hud-btn-system']); // (the place's button left of the four; friends hidden)
  });

  it('a row button press reaches the same onClick as before, and handle.el is the real button', () => {
    q('hud-btn-bag').click();
    q('hud-btn-zoomap').click();
    q('hud-btn-system').click();
    expect(bagClick).toHaveBeenCalledTimes(1);
    expect(mapClick).toHaveBeenCalledTimes(1);
    expect(sysClick).toHaveBeenCalledTimes(1);
    expect(HudBar.get('bag').el).toBe(q('hud-btn-bag'));
    HudBar.get('system').el.click(); // (system-panel.js presses the Games button this way)
    expect(sysClick).toHaveBeenCalledTimes(2);
  });

  it('a badge and the visible predicate follow the registry; setBadge shows "9+" over nine', () => {
    HudBar.get('bag').setBadge(12);
    Hud.flush();
    expect(q('hud-btn-bag').textContent).toContain('9+');
    HudBar.get('bag').setBadge(0);
    Hud.flush();
    expect(q('hud-btn-bag').textContent).not.toContain('9');
  });

  it('place buttons (Về nhà in Sở Thú / a friend\'s home) press their own handler and go with setPlace(null)', () => {
    const home = jest.fn(), visit = jest.fn();
    HudBar.setPlace('home', { icon: 'home', label: 'Home', onClick: home });
    HudBar.setPlace('visitHome', { icon: 'house', label: 'Back', onClick: visit });
    Hud.flush();
    q('hud-btn-home').click();
    q('hud-btn-visithome').click();
    expect(home).toHaveBeenCalledTimes(1);
    expect(visit).toHaveBeenCalledTimes(1);
    HudBar.setPlace('home', null);
    HudBar.setPlace('visitHome', null);
    Hud.flush();
    expect(q('hud-btn-home')).toBeNull();
  });

  it('the quest line: the line, the chevron, Start and the chip reach the game\'s handlers', () => {
    const cb = { onTap: jest.fn(), onPanel: jest.fn(), onStart: jest.fn(), onChip: jest.fn() };
    HudBar.setQuest({ kind: 'lobby', icon: 'coin', text: 'Wait', two: false, iconOnly: false, chevron: true, dot: true, frac: 0.5,
      lobby: { canStart: true, leave: document.createElement('b'), details: document.createElement('div'), dropped: false },
      chip: { icon: 'star', text: '12:30', title: 'Other' }, ...cb });
    Hud.flush();
    q('hud-quest-tap').click();
    q('hud-quest-panel').click();
    q('hud-lobby-start').click();
    q('hud-quest-chip').click();
    expect(cb.onTap).toHaveBeenCalledTimes(1);
    expect(cb.onPanel).toHaveBeenCalledTimes(1);
    expect(cb.onStart).toHaveBeenCalledTimes(1);
    expect(cb.onChip).toHaveBeenCalledTimes(1);
  });

  it('the card: hidden without a profile, drawn with one; the coin number is the counter\'s text node', () => {
    expect(q('hud-card').hidden).toBe(true);
    mockProfile.state = { level: 5, xp: 120, xpLevelStart: 100, xpNextLevel: 300, coins: 1250, equipped: {} };
    Hud.flush();
    expect(q('hud-card').hidden).toBe(false);
    expect(q('hud-card').textContent).toContain('hud.levelShort');
    expect(mockCoins.bindText).toHaveBeenCalledTimes(1);
    expect(q('hud-coins').querySelector('.hd-coins')).toBe(mockCoins.bindText.mock.calls[0][0]);
  });

  it('the card is a button only when a door is set (the wardrobe): a tap on the face / Lv opens it; the XP bar is not on the card any more', () => {
    const door = jest.fn();
    q('hud-card').click();
    expect(door).not.toHaveBeenCalled();
    expect(q('hud-card').classList.contains('is-tap')).toBe(false);
    HudBar.setCardTap(door);
    Hud.flush();
    expect(q('hud-card').classList.contains('is-tap')).toBe(true);
    expect(q('hud-card').getAttribute('role')).toBe('button');
    q('hud-card').querySelector('.hd-lv').click();
    expect(door).toHaveBeenCalledTimes(1);
    expect(q('hud-card').querySelector('.hd-xp')).toBeNull();
    expect(q('hud-card').querySelector('.hd-lv').title).toContain('hud.pcXp'); // (the hover still says the XP)
    HudBar.setCardTap(null);
    Hud.flush();
  });

  it('the same data again writes nothing to the page', () => {
    Hud.flush();
    const mo = new MutationObserver(() => {});
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    Hud.flush();
    Hud.flush();
    expect(mo.takeRecords().length).toBe(0);
    mo.disconnect();
  });

  it('the HUD is there only in the game (not out of it, not through the telescope)', () => {
    const root = q('hud');
    expect(root.hidden).toBe(false);
    document.body.classList.remove('ingame');
    Hud.flush();
    expect(root.hidden).toBe(true);
    document.body.classList.add('ingame', 'scope-on');
    Hud.flush();
    expect(root.hidden).toBe(true);
    document.body.classList.remove('scope-on');
    Hud.flush();
    expect(root.hidden).toBe(false);
  });

  it('the quest line, touch or mouse (refactor_v1): the line (text, gap, padding) goes to the quest\'s place; only the arrow opens the quest panel; a lobby keeps its drop-down', () => {
    const cb = { onTap: jest.fn(), onPanel: jest.fn(), onStart: jest.fn(), onChip: jest.fn() };
    const set = (kind) => { HudBar.setQuest({ kind, icon: 'coin', text: 'Feed a hen ' + kind, two: false, iconOnly: false, chevron: true, dot: false, frac: null, lobby: null, chip: null, ...cb }); Hud.flush(); };
    const tap = (node) => { for (const type of ['pointerdown', 'pointerup', 'click']) node.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })); };
    const root = document.documentElement;
    for (const input of ['hud-touch', 'hud-mouse']) {
      root.classList.add(input);
      try {
        cb.onTap.mockClear(); cb.onPanel.mockClear();
        set('task');
        tap(q('hud-quest-tap'));
        expect([input, cb.onTap.mock.calls.length, cb.onPanel.mock.calls.length]).toEqual([input, 1, 0]);
        tap(q('hud-quest')); // (the line's own padding / gap)
        expect([input, cb.onTap.mock.calls.length, cb.onPanel.mock.calls.length]).toEqual([input, 2, 0]);
        tap(q('hud-quest-panel')); // the arrow: the list, and never the task
        expect([input, cb.onTap.mock.calls.length, cb.onPanel.mock.calls.length]).toEqual([input, 2, 1]);
        tap(q('hud-quest-panel')); // a second tap reaches the panel's own toggle again
        expect([input, cb.onTap.mock.calls.length, cb.onPanel.mock.calls.length]).toEqual([input, 2, 2]);
        set('lobby');
        tap(q('hud-quest-tap'));
        expect(cb.onTap).toHaveBeenCalledTimes(3);
      } finally { root.classList.remove(input); }
    }
  });

  it('F5 / no quest: setQuest(null) takes the line away; a race screen takes the line and card too', () => {
    HudBar.setQuest(null);
    Hud.flush();
    expect(q('hud-quest').parentNode.hidden).toBe(true); // (the line's row takes no room)
    document.body.classList.add('lane-racing');
    Hud.flush();
    expect(q('hud-card').hidden).toBe(true);
    document.body.classList.remove('lane-racing');
  });
});
