/**
 * @jest-environment jsdom
 */
// The Friends glue (game/home-friends/panel.js) with the real views (ui/friends-view.js, chat-view.js): every callback of the list
// reaches the same network message / handler the old panel made; the same data writes nothing; open / close / F5 / stack behave as before.
jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({ t: (k, p) => k + (p ? JSON.stringify(p) : ''), tn: (k, n) => k + n, shownName: (n) => n }));
jest.mock('@shared/game-data', () => ({
  __esModule: true,
  default: {
    species: {}, spirits: { species: { fox: { name: 'Fox' } } },
    homeFriends: { chat: { phrases: [{ id: 'hi', icon: 'wave' }, { id: 'fight', icon: 'arena' }] } },
    referral: { codeLength: 6, alphabet: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', keepCodeDays: 7 },
    rewards: { referral: { steps: { a: { inviter: { coins: 5 } } }, welcome: { coins: 2 } } },
  },
}));
const mockNet = { handlers: {}, send: jest.fn() };
jest.mock('../network.js', () => ({ Network: { send: (...a) => mockNet.send(...a), on: (n, fn) => { (mockNet.handlers[n] = mockNet.handlers[n] || []).push(fn); } } }));
const mockPortal = { chatOff: false };
jest.mock('../portal/index.js', () => ({ Portal: { chatDisabled: () => mockPortal.chatOff, active: () => false } }));
jest.mock('../auth.js', () => ({ Auth: { getUser: () => null } }));
jest.mock('../ui/share-invite.js', () => ({ copyText: jest.fn(() => Promise.resolve(true)) }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: (name) => { const s = document.createElement('i'); s.dataset.pix = name; return s; } }));
jest.mock('../ui/big-number.js', () => ({ formatBig: (n) => 'K' + n }));
jest.mock('../ui/avatar.js', () => ({ drawAvatar: jest.fn() }));
jest.mock('../game/duel/art.js', () => ({ pictureUrl: (id) => '/pic/' + id + '.png' }));
jest.mock('../game/home-friends/pieces.js', () => ({ dressed: (look) => look, myName: () => 'Me' }));
const mockUI = { toast: jest.fn() };
jest.mock('../ui/hud.js', () => ({ UI: mockUI }));
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn() } }));
jest.mock('../game/profile-state.js', () => ({ Profile: { guest: false, online: true } }));
jest.mock('../game/home-friends/challenge.js', () => ({ challenge: jest.fn() }));
jest.mock('../game/home-friends/tease-card.js', () => ({ openLaunch: jest.fn() }));

const { MSG } = require('@shared/protocol');
const Hooks = require('../game/feature-hooks.js');
let openFriends, F, changed, closeAllOverlays, challenge, openLaunch, Sound;
const btnEl = document.createElement('button');

beforeAll(() => {
  window.requestAnimationFrame = () => 0;
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  document.body.append(btnEl);
  ({ F, changed } = require('../game/home-friends/state.js'));
  ({ openFriends } = require('../game/home-friends/panel.js'));
  ({ closeAllOverlays } = require('../ui/overlays.js'));
  ({ challenge } = require('../game/home-friends/challenge.js'));
  ({ openLaunch } = require('../game/home-friends/tease-card.js'));
  ({ Sound } = require('../audio/sound.js'));
});

const dock = () => document.querySelector('.ui-dock');
const isOpen = () => dock().style.display !== 'none';
const q = (act, id) => document.querySelector(`[data-act="${act}"]` + (id != null ? `[data-id="${id}"]` : ''));
const ui = (name) => document.querySelector(`[data-ui="${name}"]`);
const sent = (type, msg) => mockNet.send.mock.calls.filter(c => c[0] === type && (!msg || JSON.stringify(c[1]) === JSON.stringify(msg))).length;
const tabBtn = (id) => document.querySelector(`[data-ui="friends-tabs"] [data-id="${id}"]`);

function feed() {
  const look = { character: 'x' };
  F.news = { known: true, requests: 1, unread: 2, fights: { n: 1, held: 0, coins: 0 } };
  F.host = null; F.said = null; F.teasesOff = false;
  F.data = {
    op: 'state', host: { userId: 99, name: 'Host' }, teasesOff: false,
    incoming: [{ userId: 7, name: 'Mit', look }],
    friends: [
      { userId: 12, name: 'Bi', look, online: true, mine: 5, theirs: 3, nemesis: 1, best: { id: 'fox', stars: 1, el: 'hoa' }, unread: 2 },
      { userId: 13, name: 'Ngoc', look, online: false, mine: 0, theirs: 0, nemesis: 0, best: null, unread: 0 },
    ],
    fights: [
      { userId: 9, name: 'Zed', look, id: 41, won: true, coins: 1200, at: Date.now(), avenged: false },
      { userId: 8, name: 'Kai', look, id: 42, won: false, coins: 0, at: Date.now() - 7200000, avenged: true },
    ],
  };
  changed();
}

/** A clean start: everything shut, opened once, the server's answer in. */
const fresh = () => { closeAllOverlays(); openFriends(btnEl); feed(); };

describe('friends glue', () => {
  beforeEach(() => { mockNet.send.mockClear(); challenge.mockClear(); openLaunch.mockClear(); mockUI.toast.mockClear(); });

  it('starts closed (F5 opens nothing); the HUD button opens it, a second press closes it; the server is asked for the state on open', () => {
    expect(document.querySelector('[data-ui="friends"]')).not.toBeNull();
    expect(isOpen()).toBe(false);
    openFriends(btnEl);
    expect(isOpen()).toBe(true);
    expect(sent(MSG.HOME_FRIENDS, { op: 'open' })).toBe(1);
    expect(ui('friends').textContent).toContain('…'); // no answer yet: just "…", no foot
    expect(ui('friends-invite')).toBeNull();
    openFriends(btnEl);
    expect(isOpen()).toBe(false);
  });

  it('the answer draws requests, friends and the foot; Add host / Invite / the prank switch are there', () => {
    openFriends(btnEl);
    feed();
    expect(q('accept', 7)).not.toBeNull();
    expect(q('row', 12)).not.toBeNull();
    expect(q('row', 13)).not.toBeNull();
    expect(ui('friends-befriend-host')).not.toBeNull();
    expect(ui('friends-invite')).not.toBeNull();
    expect(ui('friends-prank-switch')).not.toBeNull();
    expect(ui('friends').textContent).toContain('5 – 3');
    expect(tabBtn('friends')).not.toBeNull(); // tabs only because there are fights
  });

  it('the same data writes nothing (a friend list change with no change is silent)', () => {
    const mo = new MutationObserver(() => {});
    mo.observe(ui('friends'), { attributes: true, childList: true, subtree: true, characterData: true });
    mo.takeRecords();
    changed();
    const rec = mo.takeRecords();
    mo.disconnect();
    expect(rec.length).toBe(0);
  });

  it('a tap on a row opens its actions (one at a time); Challenge closes the panel and starts the challenge', () => {
    q('row', 12).click();
    expect(q('challenge', 12)).not.toBeNull();
    q('row', 13).click();
    expect(q('challenge', 12)).toBeNull();
    expect(q('challenge', 13)).not.toBeNull();
    q('row', 13).click();
    expect(q('challenge', 13)).toBeNull();
    q('row', 12).click();
    q('challenge', 12).click();
    expect(challenge).toHaveBeenCalledWith(12);
    expect(isOpen()).toBe(false);
  });

  it('Visit closes the panel and asks for that home', () => {
    openFriends(btnEl);
    q('row', 12).click();
    q('visit', 12).click();
    expect(sent(MSG.ZOO_ENTER_WORLD, { ownerId: 12 })).toBe(1);
    expect(F.going).toEqual({ id: 12, name: 'Bi' });
    expect(isOpen()).toBe(false);
  });

  it('in that friend\'s home Visit becomes Prank this home (closes, opens the prank card)', () => {
    F.host = { id: 12, name: 'Bi' };
    openFriends(btnEl);
    feed(); F.host = { id: 12, name: 'Bi' }; changed();
    q('row', 12).click();
    expect(q('visit', 12)).toBeNull();
    q('prank', 12).click();
    expect(openLaunch).toHaveBeenCalled();
    expect(isOpen()).toBe(false);
    F.host = null;
  });

  it('Chat is not offered when the portal turned chat off', () => {
    mockPortal.chatOff = true;
    fresh();
    q('row', 12).click();
    expect(q('chat', 12)).toBeNull();
    mockPortal.chatOff = false; changed();
    expect(q('chat', 12)).not.toBeNull();
  });

  it('Chat opens the talk page, marks the friend read, asks for the messages; back returns to the list; messages draw; a phrase and typed text are sent', () => {
    const before = F.news.unread;
    q('chat', 12).click();
    expect(sent(MSG.HOME_FRIENDS, { op: 'chat', userId: 12 })).toBe(1);
    expect(F.news.unread).toBe(before - 2);
    expect(F.data.friends[0].unread).toBe(0);
    expect(ui('chat')).not.toBeNull();
    expect(ui('friends')).toBeNull(); // the page replaced the list in the one slot
    F.said = { userId: 12, list: [{ mine: false, phrase: 'hi', at: Date.now() }, { mine: true, text: 'hello', at: Date.now() }] };
    changed();
    expect(ui('chat-msgs').textContent).toContain('hello');
    expect(ui('chat-msgs').textContent).toContain('friends.phrase_hi');
    document.querySelector('[data-ui="chat-phrases"] button').click();
    expect(sent(MSG.HOME_FRIENDS, { op: 'say', userId: 12, phrase: 'hi' })).toBe(1);
    ui('chat-field').value = '  hi there  ';
    ui('chat-send').click();
    expect(sent(MSG.HOME_FRIENDS, { op: 'say', userId: 12, text: 'hi there' })).toBe(1);
    ui('chat-send').click(); // (the field is empty now: nothing is sent)
    expect(sent(MSG.HOME_FRIENDS, { op: 'say' })).toBe(0); // (no exact-match call), the count below is the real check
    expect(mockNet.send.mock.calls.filter(c => c[1] && c[1].op === 'say').length).toBe(2);
    document.querySelector('[data-ui="chat"] .ui-back').click();
    expect(ui('friends')).not.toBeNull();
    expect(ui('chat')).toBeNull();
    expect(F.said).toBeNull();
  });

  it('the talk page ✕ closes the whole panel', () => {
    fresh();
    q('row', 12).click();
    q('chat', 12).click();
    ui('chat-close').click();
    expect(isOpen()).toBe(false);
  });

  it('the 2-step buttons: the first tap only asks, the second runs and folds both rows (remove / block / report)', () => {
    fresh();
    q('row', 12).click();
    q('more', 12).click();
    q('remove', 12).click();
    expect(sent(MSG.FRIEND_REMOVE)).toBe(0);
    q('remove', 12).click();
    expect(sent(MSG.FRIEND_REMOVE, { userId: 12 })).toBe(1);
    expect(q('challenge', 12)).toBeNull(); // folded
    q('row', 12).click(); q('more', 12).click();
    q('block', 12).click(); q('block', 12).click();
    expect(sent(MSG.HOME_FRIENDS, { op: 'block', userId: 12 })).toBe(1);
    q('row', 12).click(); q('more', 12).click();
    q('report', 12).click(); q('report', 12).click();
    expect(sent(MSG.HOME_FRIENDS, { op: 'block', userId: 12, report: true })).toBe(1);
    expect(mockUI.toast).toHaveBeenCalledWith('friends.reported');
  });

  it('Accept / No answer the request and the row goes at once', () => {
    fresh();
    q('accept', 7).click();
    expect(sent(MSG.FRIEND_RESPOND, { userId: 7, accept: true })).toBe(1);
    expect(q('accept', 7)).toBeNull();
    expect(F.news.requests).toBe(0);
    feed();
    q('decline', 7).click();
    expect(sent(MSG.FRIEND_RESPOND, { userId: 7, accept: false })).toBe(1);
  });

  it('Add the host as a friend asks once and the button goes', () => {
    fresh();
    ui('friends-befriend-host').click();
    expect(sent(MSG.HOME_FRIENDS, { op: 'ask', here: true })).toBe(1);
    expect(ui('friends-befriend-host')).toBeNull();
  });

  it('the prank switch tells the server and plays the click', () => {
    fresh();
    const input = ui('friends-prank-switch').querySelector('input') || ui('friends-prank-switch');
    input.click();
    expect(sent(MSG.HOME_FRIENDS, { op: 'off', on: true })).toBe(1);
    expect(F.teasesOff).toBe(true);
    expect(Sound.play).toHaveBeenCalledWith('click');
    input.click();
    expect(sent(MSG.HOME_FRIENDS, { op: 'off', on: false })).toBe(1);
    expect(F.teasesOff).toBe(false);
  });

  it('Who came: the tab shows the fights, tells the server they were seen and clears the dot; Fight back closes and starts the challenge; avenged is a label', () => {
    fresh();
    tabBtn('fights').click();
    expect(q('fightback', 41)).not.toBeNull();
    expect(q('fightback', 42)).toBeNull();
    expect(ui('friends').textContent).toContain('friends.avenged');
    expect(sent(MSG.HOME_FRIENDS, { op: 'seen' })).toBe(1);
    expect(F.news.fights.n).toBe(0);
    expect(ui('friends-invite')).toBeNull(); // no foot on this tab
    q('fightback', 41).click();
    expect(challenge).toHaveBeenCalledWith(9, 41);
    expect(isOpen()).toBe(false);
  });

  it('the strip opens it on the fights tab even when it is open on the list', () => {
    fresh();
    openFriends(btnEl, 'fights');
    expect(isOpen()).toBe(true);
    expect(q('fightback', 41)).not.toBeNull();
    openFriends(btnEl);
    expect(isOpen()).toBe(false);
  });

  it('the album button is shown only with the plug-in and an account; it opens the album page (the hook draws into it) and ‹ comes back', () => {
    fresh();
    expect(ui('friends-album')).toBeNull();
    const draw = jest.fn((host, again) => { host.textContent = 'photos'; void again; }), leave = jest.fn();
    Hooks.define('album.draw', draw); Hooks.define('album.leave', leave);
    changed();
    expect(ui('friends-album')).not.toBeNull();
    ui('friends-album').click();
    expect(draw).toHaveBeenCalled();
    expect(document.body.textContent).toContain('photos');
    expect(ui('friends')).toBeNull();
    document.querySelector('.ui-dock .ui-back').click();
    expect(leave).toHaveBeenCalled();
    expect(ui('friends')).not.toBeNull();
    ui('friends-album').click();
    ui('friends-close') ; // (the album page has its own ✕)
    document.querySelector('.ui-dock .ui-x').click();
    expect(isOpen()).toBe(false);
    expect(leave.mock.calls.length).toBeGreaterThanOrEqual(2); // shutting it also lets the album go
  });

  it('Invite opens the invite page (lazy), the page ‹ goes back to the list and ✕ closes', async () => {
    fresh();
    ui('friends-invite').click();
    await new Promise(r => setTimeout(r, 50));
    expect(ui('invite')).not.toBeNull();
    expect(ui('friends')).toBeNull();
    expect(sent(MSG.REFERRAL_INFO)).toBe(1);
    document.querySelector('[data-ui="invite"] .ui-back').click();
    expect(ui('friends')).not.toBeNull();
    ui('friends-invite').click();
    expect(ui('invite')).not.toBeNull();
    ui('invite-close').click();
    expect(isOpen()).toBe(false);
  });

  it('entering another world closes it; Escape / another panel (closeAllOverlays) closes it', () => {
    fresh();
    expect(isOpen()).toBe(true);
    for (const fn of mockNet.handlers.onJoined) fn({});
    expect(isOpen()).toBe(false);
    openFriends(btnEl);
    closeAllOverlays();
    expect(isOpen()).toBe(false);
  });

  it('a tap on the game outside closes it, a tap inside does not', () => {
    fresh();
    ui('friends').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(true);
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(isOpen()).toBe(false);
  });
  it('a plug-in\'s tabs (hook friends.tabs) join the tab row; choosing one draws it once into its own box, no foot; a guest\'s (no answer yet) shows too', () => {
    const draw = jest.fn((id, host) => { host.textContent = 'PAGE ' + id; });
    Hooks.define('friends.tabs', { list: () => [{ id: 'xTitles', label: 'Titles' }, { id: 'xHist', label: 'History' }], draw });
    closeAllOverlays();
    openFriends(btnEl, 'xHist'); // (no server answer yet: the plug-in's page is there all the same)
    expect(draw).toHaveBeenCalledTimes(1);
    expect(draw.mock.calls[0][0]).toBe('xHist');
    expect(ui('friends').textContent).toContain('PAGE xHist');
    expect(tabBtn('xTitles')).not.toBeNull();
    expect(tabBtn('xHist').getAttribute('aria-selected')).toBe('true');
    feed();
    expect(draw).toHaveBeenCalledTimes(1); // (a friends change redraws the list, not the plug-in's page)
    expect(ui('friends-invite')).toBeNull();
    tabBtn('friends').click();
    expect(q('row', 12)).not.toBeNull();
    expect(ui('friends').textContent).not.toContain('PAGE');
    tabBtn('xTitles').click();
    expect(draw).toHaveBeenCalledTimes(2);
    expect(ui('friends').textContent).toContain('PAGE xTitles');
    Hooks.define('friends.tabs', null);
    closeAllOverlays();
  });
});
