/**
 * @jest-environment jsdom
 */
// The start card glue (mp-integration.js + ui/startcard-glue.js) with the real view (ui/startcard-view.js) on the real markup of #setup:
// every callback of the view reaches the handler the old button had (join, retry, login / register dialog, Google, logout, name, dice,
// worlds), a double tap joins once, a lost gate / a failed join / a kick bring the message back on the card, the portal build never gets
// a card, and the same data writes nothing.
const fs = require('fs');
const path = require('path');

jest.mock('../ui2/ref.js', () => ({ panelRef: (root, name) => root.querySelector('[data-ui="' + name + '"]'), uiRef: () => null, uiRefAll: () => [], REF: {} }));
jest.mock('../ui-packs/loader.js', () => ({ loadFeature: () => Promise.resolve(), iconUrl: (n) => n, iconSprite: () => null }));
jest.mock('../i18n.js', () => ({
  t: (k, p) => k + (p ? JSON.stringify(p) : ''),
  tn: (k, n) => k + n,
  textOf: (d) => (d && (d.reason || d.code)) || '',
}));
jest.mock('@shared/game-data', () => ({ __esModule: true, default: { characters: ['hero'], referral: { codeLength: 6 }, species: { lion: { name: 'Lion' } } } }));
jest.mock('@shared/config', () => ({ PLAYER_NAME_MAX: 16 }));
jest.mock('../dev-log.js', () => ({ devLog: jest.fn() }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: () => document.createElementNS('http://www.w3.org/2000/svg', 'svg') }));
jest.mock('../game/invite-link.js', () => ({ takeLinkCode: () => '', keepCode: jest.fn(), forgetCode: jest.fn(), cleanCode: (s) => s, validCode: () => false }));
jest.mock('../ui/portal-retry.js', () => ({ showPortalRetry: jest.fn() }));
jest.mock('../game/portal-rooms.js', () => ({ PortalRooms: { plan: jest.fn(), takeStartRoom: () => undefined } }));
jest.mock('../game/player.js', () => ({ app: { character: 'hero' } }));
jest.mock('../game/state.js', () => ({ getEngine: () => ({ render() {} }) }));
jest.mock('../ui/hud.js', () => {
  let n = 0;
  return { UI: { toast: jest.fn(), pickCharacter: jest.fn(), randomName: () => 'Dice' + (++n) } };
});
const mockNet = { handlers: {}, connected: true, joinRoom: jest.fn(), send: jest.fn(), reopen: jest.fn() };
jest.mock('../network.js', () => ({
  Network: {
    on: (name, fn) => { (mockNet.handlers[name] = mockNet.handlers[name] || []).push(fn); },
    get connected() { return mockNet.connected; },
    reauth: () => false,
    reopen: () => mockNet.reopen(),
  },
}));
jest.mock('../multiplayer.js', () => ({ Multiplayer: { init: jest.fn(), joinRoom: (...a) => mockNet.joinRoom(...a), enabled: false, leave: jest.fn(), updateFrame: jest.fn() } }));
const mockAuth = { user: null, ensureDevice: jest.fn(() => Promise.resolve(false)), loginGoogle: jest.fn(), logout: jest.fn(() => Promise.resolve()) };
jest.mock('../auth.js', () => ({
  Auth: {
    checkSession: () => Promise.resolve(mockAuth.user),
    ensureDevice: (...a) => mockAuth.ensureDevice(...a),
    getUser: () => mockAuth.user,
    deviceToken: () => '',
    takePortalSwitch: () => false,
    takeDeviceNote: () => false,
    takeLoginNote: () => '',
    watchPortal: () => {},
    loginGoogle: (...a) => mockAuth.loginGoogle(...a),
    logout: (...a) => mockAuth.logout(...a),
    fetchCaptcha: () => Promise.resolve(null),
  },
}));
const mockPortal = { active: false };
jest.mock('../portal/index.js', () => ({ Portal: { active: () => mockPortal.active } }));

const html = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
const setupMarkup = html.slice(html.indexOf('<div id="setup"'), html.indexOf('<div id="stage"'));

const ui = (n) => document.querySelector(`[data-ui="${n}"]`);
const flush = async (n = 8) => { for (let i = 0; i < n; i++) await Promise.resolve(); await new Promise(r => setTimeout(r, 0)); for (let i = 0; i < n; i++) await Promise.resolve(); };
const GROUP = { key: 'g1', name: 'World', playerCount: 2, capacity: 50, roomCount: 1, highlight: [] };
const mockFetch = { groups: [GROUP], down: false, calls: [] };
function installFetch() {
  global.fetch = jest.fn((url) => {
    mockFetch.calls.push(String(url));
    if (String(url).startsWith('/api/rooms')) {
      if (mockFetch.down) return Promise.reject(new Error('down'));
      return Promise.resolve({ ok: true, json: () => Promise.resolve(mockFetch.groups) });
    }
    if (String(url).startsWith('/auth/name/check')) return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, name: 'X' }) });
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) });
  });
}

let init;
async function boot() {
  jest.isolateModules(() => { ({ initMultiplayer: init } = require('../mp-integration.js')); });
  init();
  await flush();
  await new Promise(r => setTimeout(r, 200)); // (instant play waits 150 ms at a time for the room list)
  await flush();
}
const fire = (name, data) => (mockNet.handlers[name] || []).forEach(fn => fn(data));

beforeAll(() => {
  window.requestAnimationFrame = (f) => setTimeout(f, 0);
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  HTMLElement.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  document.body.innerHTML = setupMarkup;
  mockNet.handlers = {}; mockNet.connected = true; mockNet.joinRoom.mockClear(); mockNet.reopen.mockClear();
  mockAuth.user = null; mockAuth.ensureDevice.mockClear(); mockAuth.loginGoogle.mockClear(); mockAuth.logout.mockClear();
  mockPortal.active = false;
  mockFetch.groups = [GROUP]; mockFetch.down = false; mockFetch.calls = [];
  installFetch();
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* ignore */ }
});

describe('start card glue: what shows', () => {
  it('a first visit: the loading strip goes and the card shows with the name box, the dice, Chơi ngay, the status and the account row', async () => {
    expect(document.querySelector('#setup').classList.contains('auth-pending')).toBe(true);
    await boot();
    expect(document.querySelector('#setup').classList.contains('auth-pending')).toBe(false);
    expect(ui('startcard')).not.toBeNull();
    expect(ui('startcard-play').textContent).toContain('menu.play');
    expect(ui('startcard-play').disabled).toBe(false);
    expect(ui('startcard-name').value).toMatch(/^Dice/);
    expect(ui('startcard-dice')).not.toBeNull();
    expect(document.querySelector('.sk-status').textContent).toBe('menu.online2');
    expect(document.querySelector('.sk-name-pre').textContent).toBe('menu.guestPrefix');
    expect(ui('startcard-login')).not.toBeNull();
    expect(ui('startcard-google')).not.toBeNull();
    expect(ui('startcard-logout').closest('[hidden]')).not.toBeNull(); // (the signed row is there, hidden)
    expect(document.querySelector('.sk-hint').textContent).toBe('menu.guestHint');
    expect(document.querySelector('.sk-logo .game-title')).not.toBeNull();
  });
  it('the portal build never gets a card (only its loading strip)', async () => {
    mockPortal.active = true;
    await boot();
    expect(ui('startcard')).toBeNull();
    expect(document.querySelector('#setup').classList.contains('auth-pending')).toBe(true);
  });
  it('a signed-in account shows its name and Đăng xuất, no name box, no sign-in row', async () => {
    mockAuth.user = { displayName: 'Bé Na', nickname: 'Na', character: 'hero', email: 'a@b.c' };
    window.history.pushState({}, '', '/?menu');
    await boot();
    window.history.pushState({}, '', '/');
    expect(ui('startcard')).not.toBeNull();
    expect(document.querySelector('.sk-me-name').textContent).toBe('Bé Na');
    expect(document.querySelector('.sk-me').hidden).toBe(false);
    expect(document.querySelector('.sk-accrow').hidden).toBe(true);
    expect(document.querySelector('.sk-name').hidden).toBe(true);
  });
  it('an account that still has to choose its name: the lock label, the note and the name box without the [Khách] prefix', async () => {
    mockAuth.user = { displayName: 'Bé Na', email: 'a@b.c' };
    await boot();
    expect(ui('startcard-play').textContent).toContain('menu.lockAndPlay');
    expect(document.querySelector('.sk-lock').hidden).toBe(false);
    expect(document.querySelector('.sk-lock').textContent).toContain('menu.lockOnce');
    expect(document.querySelector('.sk-name-pre').hidden).toBe(true);
    expect(ui('startcard-name').value).toBe('Bé Na');
  });
});

describe('start card glue: every callback reaches the old handler', () => {
  it('Chơi ngay: a guest joins the one world with the typed name, saves it, makes its device account; the button shows Đang vào…', async () => {
    await boot();
    const box = ui('startcard-name');
    box.value = 'Mimi'; box.dispatchEvent(new Event('input'));
    ui('startcard-play').click();
    await flush();
    expect(mockAuth.ensureDevice).toHaveBeenCalledTimes(1);
    expect(mockNet.joinRoom).toHaveBeenCalledTimes(1);
    expect(mockNet.joinRoom).toHaveBeenCalledWith('Mimi', 'hero', 'g1', undefined);
    expect(localStorage.getItem('voxelZoo.playerName')).toBe('Mimi');
    expect(ui('startcard-play').textContent).toContain('menu.joining');
    expect(ui('startcard-login').disabled).toBe(true); // (account buttons wait while the join is on its way)
    expect(document.querySelector('.sk-status').textContent).toBe('menu.entering');
  });
  it('a double tap joins once', async () => {
    await boot();
    ui('startcard-play').click(); ui('startcard-play').click(); ui('startcard-play').click();
    await flush();
    expect(mockNet.joinRoom).toHaveBeenCalledTimes(1);
  });
  it('Enter in the name box joins; an Enter that commits an IME word or repeats does not', async () => {
    await boot();
    const box = ui('startcard-name');
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }));
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true }));
    await flush();
    expect(mockNet.joinRoom).not.toHaveBeenCalled();
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await flush();
    expect(mockNet.joinRoom).toHaveBeenCalledTimes(1);
  });
  it('an empty name: nothing is sent, the box takes the focus with "menu.nameFirst" under it', async () => {
    await boot();
    const box = ui('startcard-name');
    box.value = ''; box.dispatchEvent(new Event('input'));
    ui('startcard-play').click();
    await flush();
    expect(mockNet.joinRoom).not.toHaveBeenCalled();
    expect(document.querySelector('.sk-name-hint').textContent).toBe('menu.nameFirst');
    expect(document.activeElement).toBe(box);
  });
  it('the dice puts a new name in the box (and counts as the player\'s own choice)', async () => {
    await boot();
    const before = ui('startcard-name').value;
    ui('startcard-dice').click();
    expect(ui('startcard-name').value).toMatch(/^Dice/);
    expect(ui('startcard-name').value).not.toBe(before);
  });
  it('typing at the limit says so under the box', async () => {
    await boot();
    const box = ui('startcard-name');
    box.value = 'a'.repeat(16); box.dispatchEvent(new Event('input'));
    expect(document.querySelector('.sk-name-hint').textContent).toContain('menu.nameMax');
  });
  it('Đăng nhập / Tạo tài khoản open the login dialog in its mode', async () => {
    await boot();
    ui('startcard-login').click();
    expect(document.getElementById('localAuth').hasAttribute('open')).toBe(true);
    expect(document.getElementById('laTitle').textContent).toBe('menu.login');
    document.getElementById('localAuth').removeAttribute('open');
    ui('startcard-register').click();
    expect(document.getElementById('localAuth').hasAttribute('open')).toBe(true);
    expect(document.getElementById('laTitle').textContent).toBe('menu.register');
  });
  it('Google starts the Google login carrying the typed name (the dialog\'s own Google button too)', async () => {
    await boot();
    const box = ui('startcard-name');
    box.value = 'Bi'; box.dispatchEvent(new Event('input'));
    ui('startcard-google').click();
    expect(mockAuth.loginGoogle).toHaveBeenCalledWith('Bi');
    document.getElementById('btnGoogleLogin').click();
    expect(mockAuth.loginGoogle).toHaveBeenCalledTimes(2);
  });
  it('Đăng xuất logs out', async () => {
    mockAuth.user = { displayName: 'Bé Na', nickname: 'Na', character: 'hero', email: 'a@b.c' };
    window.history.pushState({}, '', '/?menu');
    await boot();
    window.history.pushState({}, '', '/');
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {}); // (jsdom cannot reload the page)
    ui('startcard-logout').click();
    await flush();
    quiet.mockRestore();
    expect(mockAuth.logout).toHaveBeenCalledTimes(1);
  });
  it('the about link is a real link to the about page', async () => {
    await boot();
    const a = ui('startcard-about');
    expect(a.getAttribute('href')).toBe('menu.aboutHref');
    expect(a.textContent).toBe('menu.about');
  });
  it('several worlds: Chơi ngay gives way to a row each, Tham gia joins that world', async () => {
    mockFetch.groups = [GROUP, { ...GROUP, key: 'g2', name: 'Other', highlight: ['lion'] }, { ...GROUP, key: 'g3', name: 'Third' }];
    await boot();
    expect(document.querySelectorAll('.sk-room').length).toBe(3);
    expect(document.querySelector('.sk-go').hidden).toBe(true);
    expect(document.querySelector('.sk-room[data-id="g2"] .sk-room-sub').textContent).toContain('Lion');
    document.querySelector('.sk-room[data-id="g2"] button').click();
    await flush();
    expect(mockNet.joinRoom).toHaveBeenCalledWith(expect.any(String), 'hero', 'g2', undefined);
  });
});

describe('start card glue: unhappy paths', () => {
  it('the gate is down: red status, Thử lại; a tap asks again and shows Đang mở cổng…', async () => {
    mockFetch.down = true;
    await boot();
    // (the first answer may be missed once; a second one makes it "down")
    document.querySelector('[data-ui="startcard-play"]');
    await flush();
    const play = ui('startcard-play');
    if (!play.textContent.includes('menu.retry')) { play.click(); await flush(); }
    expect(ui('startcard-play').textContent).toContain('menu.retry');
    expect(document.querySelector('.sk-status').classList.contains('sk-err')).toBe(true);
    expect(document.querySelector('.sk-status').textContent).toBe('menu.gateDown');
    const before = mockFetch.calls.filter(u => u.startsWith('/api/rooms')).length;
    mockFetch.down = false;
    ui('startcard-play').click();
    await flush();
    expect(mockFetch.calls.filter(u => u.startsWith('/api/rooms')).length).toBeGreaterThan(before);
    expect(mockNet.joinRoom).not.toHaveBeenCalled(); // (a retry is not a join)
    expect(ui('startcard-play').textContent).toContain('menu.play');
    expect(document.querySelector('.sk-status').textContent).toBe('menu.online2');
  });
  it('a join the server refuses: the message is on the card in red and Chơi ngay is enabled again', async () => {
    await boot();
    ui('startcard-play').click();
    await flush();
    expect(ui('startcard-play').textContent).toContain('menu.joining');
    fire('onError', { reason: 'Full' });
    await flush();
    expect(document.querySelector('.sk-status').textContent).toBe('menu.error{"reason":"Full"}');
    expect(document.querySelector('.sk-status').classList.contains('sk-err')).toBe(true);
    expect(ui('startcard-play').textContent).toContain('menu.play');
    expect(ui('startcard-play').disabled).toBe(false);
  });
  it('the account plays on another device: the card says so', async () => {
    await boot();
    fire('onKick', { replaced: true, reason: 'Elsewhere' });
    await flush();
    expect(document.querySelector('.sk-status').textContent).toBe('menu.replaced{"reason":"Elsewhere"}');
  });
  it('joined: the status clears', async () => {
    await boot();
    ui('startcard-play').click();
    await flush();
    fire('onJoined', {});
    await flush();
    expect(document.querySelector('.sk-status').textContent).toBe('');
  });
  it('the socket is not up yet: the join waits and runs once it connects (lost connection mid-click)', async () => {
    mockNet.connected = false;
    await boot();
    ui('startcard-play').click();
    await flush();
    expect(mockNet.joinRoom).not.toHaveBeenCalled();
    expect(mockNet.reopen).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.sk-status').textContent).toBe('menu.connecting');
    fire('onConnect', {});
    expect(mockNet.joinRoom).toHaveBeenCalledTimes(1);
  });
});

describe('start card glue: the view is not rewritten for the same data', () => {
  it('feeding the same picture again writes no DOM', async () => {
    await boot();
    fire('onJoined', {}); // (the status was already empty after a first one)
    await flush();
    const mo = new MutationObserver(() => {});
    mo.observe(ui('startcard'), { subtree: true, childList: true, attributes: true, characterData: true });
    fire('onJoined', {});
    fire('onJoined', {});
    await flush();
    const after = mo.takeRecords();
    mo.disconnect();
    expect(after.length).toBe(0);
  });
});
