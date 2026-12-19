import { Portal } from '../portal/index.js';
import { createCrazyGames, installServerRouting } from '../portal/crazygames.js';

const winWith = (sdk) => ({ CrazyGames: { SDK: sdk }, document: { documentElement: { classList: { add() {}, toggle() {} } } } });
const mkSdk = (over = {}) => {
  const calls = [];
  let listener = null;
  const sdk = {
    environment: 'crazygames',
    init: async () => {},
    game: {
      settings: { muteAudio: false, disableChat: false },
      loadingStart: () => calls.push('ls'), loadingStop: () => calls.push('lx'),
      gameplayStart: () => calls.push('gs'), gameplayStop: () => calls.push('gx'),
      happytime: () => calls.push('happy'),
      addSettingsChangeListener: (fn) => { listener = fn; },
    },
    user: { systemInfo: { locale: 'en-US' } },
    ...over,
  };
  return { sdk, calls, fire: (s) => listener(s) };
};

afterEach(() => Portal.install(null));

test('without a driver the facade is the plain game', () => {
  expect(Portal.active()).toBe(false);
  expect(Portal.externalLogin()).toBe(true);
  expect(Portal.externalLinks()).toBe(true);
  expect(Portal.muted()).toBe(false);
  expect(Portal.chatDisabled()).toBe(false);
  expect(Portal.locale()).toBe('');
  expect(Portal.url('/data/photos/a.png')).toBe('/data/photos/a.png');
  expect(() => { Portal.loading(true); Portal.gameplay(true); Portal.happy(); }).not.toThrow();
});

test('environment disabled: nothing is used and nothing throws', async () => {
  const { sdk, calls } = mkSdk({ environment: 'disabled', game: new Proxy({}, { get() { throw new Error('disabled'); } }) });
  Portal.install(createCrazyGames(winWith(sdk)));
  expect(await Portal.ready(500)).toBe(false);
  expect(() => { Portal.loading(true); Portal.gameplay(true); Portal.happy(); Portal.gameplay(false); }).not.toThrow();
  expect(Portal.muted()).toBe(false);
  expect(Portal.locale()).toBe('');
  expect(calls).toEqual([]);
});

test('no SDK script at all: not usable, no throw', async () => {
  Portal.install(createCrazyGames({}));
  expect(await Portal.ready(100)).toBe(false);
  expect(() => Portal.gameplay(true)).not.toThrow();
});

test('ready: loading and gameplay go out in order, once per change', async () => {
  const { sdk, calls } = mkSdk();
  Portal.install(createCrazyGames(winWith(sdk)));
  Portal.loading(true);
  expect(await Portal.ready(500)).toBe(true);
  Portal.gameplay(true); Portal.gameplay(true);
  Portal.happy();
  Portal.gameplay(false);
  expect(calls).toEqual(['ls', 'lx', 'gs', 'happy', 'gx']);
});

test('settings: mute and chat follow the portal, changes notify', async () => {
  const { sdk, fire } = mkSdk();
  sdk.game.settings = { muteAudio: true, disableChat: false };
  Portal.install(createCrazyGames(winWith(sdk)));
  let n = 0;
  Portal.onChange(() => { n++; });
  await Portal.ready(500);
  expect(Portal.muted()).toBe(true);
  expect(Portal.chatDisabled()).toBe(false);
  fire({ muteAudio: false, disableChat: true });
  expect(Portal.muted()).toBe(false);
  expect(Portal.chatDisabled()).toBe(true);
  expect(n).toBeGreaterThanOrEqual(2);
});

test('locale and portal policy', async () => {
  const { sdk } = mkSdk();
  Portal.install(createCrazyGames(winWith(sdk), { serverUrl: 'https://api.example.com' }));
  await Portal.ready(500);
  expect(Portal.locale()).toBe('en-US');
  expect(Portal.externalLogin()).toBe(false);
  expect(Portal.externalLinks()).toBe(false);
  expect(Portal.url('/data/photos/a.png')).toBe('https://api.example.com/data/photos/a.png');
  expect(Portal.url('https://x.y/z')).toBe('https://x.y/z');
});

test('server routing prefixes relative requests only', async () => {
  const seen = [];
  const win = { fetch: (u) => { seen.push(u); return Promise.resolve(); }, navigator: { sendBeacon: () => true } };
  installServerRouting(win, 'https://api.example.com');
  await win.fetch('/auth/me');
  await win.fetch('https://other/x');
  expect(win.navigator.sendBeacon('/api/client-error', 'x')).toBe(true);
  expect(seen).toEqual(['https://api.example.com/auth/me', 'https://other/x', 'https://api.example.com/api/client-error']);
});

test('loading(true) before init never touches SDK.game (the real SDK throws there), then init runs and reports', async () => {
  const { sdk, calls } = mkSdk();
  let inited = false;
  const game = sdk.game;
  Object.defineProperty(sdk, 'game', { get() { if (!inited) throw new Error('CrazySDK is not initialized yet'); return game; } });
  sdk.init = async () => { inited = true; };
  Portal.install(createCrazyGames(winWith(sdk)));
  expect(() => Portal.loading(true)).not.toThrow();
  await expect(Portal.ready(500)).resolves.toBe(true);
  expect(calls).toContain('ls');
});

test('account: token only for a logged-in portal user, listener fires on login, login prompt on request', async () => {
  let authFn = null;
  const calls = [];
  let user = null;
  const { sdk } = mkSdk({ user: {
    systemInfo: { locale: 'en-US' }, isUserAccountAvailable: true,
    getUser: async () => user,
    getUserToken: async (o) => { calls.push(o); return 'jwt'; },
    showAuthPrompt: async () => { calls.push('prompt'); },
    addAuthListener: (fn) => { authFn = fn; },
  } });
  Portal.install(createCrazyGames(winWith(sdk)));
  const seen = [];
  Portal.onAccount((u) => seen.push(u));
  await Portal.ready(500);
  expect(Portal.accountAvailable()).toBe(true);
  expect(Portal.externalLogin()).toBe(false);
  expect(await Portal.accountToken()).toBe(null); // a guest: no token asked
  expect(calls).toEqual([]);
  user = { username: 'Hoa' };
  expect(await Portal.accountToken()).toBe('jwt');
  expect(calls).toEqual([{ signingKeyType: 'IN_GAME_AUTH' }]);
  authFn(user);
  expect(seen).toEqual([user]);
  Portal.accountPrompt();
  expect(calls[1]).toBe('prompt');
});

test('account: without a portal driver nothing is offered', async () => {
  expect(Portal.accountAvailable()).toBe(false);
  expect(await Portal.accountToken()).toBe(null);
  expect(() => { Portal.accountPrompt(); Portal.onAccount(() => {}); }).not.toThrow();
});

test('accountToken: null only for a confirmed guest; an SDK error or no accounts is undefined (never read as a logout)', async () => {
  const mk = (user) => { const { sdk } = mkSdk(); sdk.user = { ...sdk.user, ...user }; return createCrazyGames(winWith(sdk)); };
  const guest = mk({ isUserAccountAvailable: true, getUser: async () => null });
  await guest.ready(500); expect(await guest.accountToken()).toBeNull();
  const broken = mk({ isUserAccountAvailable: true, getUser: async () => { throw new Error('sdk'); } });
  await broken.ready(500); expect(await broken.accountToken()).toBeUndefined();
  const none = mk({ isUserAccountAvailable: false });
  await none.ready(500); expect(await none.accountToken()).toBeUndefined();
  const user = mk({ isUserAccountAvailable: true, getUser: async () => ({ username: 'a' }), getUserToken: async () => 'tok' });
  await user.ready(500); expect(await user.accountToken()).toBe('tok');
});
