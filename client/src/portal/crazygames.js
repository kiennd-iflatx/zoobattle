/**
 * CrazyGames HTML5 SDK v3 driver for the portal facade (portal/index.js). Loaded only by the CrazyGames build.
 * Outside CrazyGames (`SDK.environment === 'disabled'`) the SDK throws on every call, so nothing is used there and
 * the game plays as usual. Every SDK call is guarded: a portal hiccup must never break the game.
 */
import { Portal } from './index.js';

const swallow = (fn) => { try { const r = fn(); if (r && typeof r.catch === 'function') r.catch(() => {}); } catch { /* the SDK refused: ignore */ } };

/**
 * @param {any} win the window (CrazyGames lives at win.CrazyGames.SDK)
 * @param {{ serverUrl?: string }} [opts]
 */
export function createCrazyGames(win, opts = {}) {
  const sdk = () => (win && win.CrazyGames && win.CrazyGames.SDK) || null;
  const state = { joinFns: [], accountFns: new Set(), watching: false, usable: false, mute: false, chatOff: false, locale: '', queue: [], listeners: new Set(), initP: null };

  const readSettings = (s) => {
    s = s || (sdk() && sdk().game && sdk().game.settings) || {};
    state.mute = !!s.muteAudio;
    state.chatOff = !!s.disableChat;
  };
  // CSS hooks (styles/features/portal.css): the portal build hides the sign-in and outside-link UI, chat text boxes follow the portal's chat setting
  const mark = () => {
    const root = win && win.document && win.document.documentElement;
    if (!root) return;
    root.classList.add('portal-cg');
    root.classList.toggle('portal-nochat', state.usable && state.chatOff);
  };
  const notify = () => { mark(); for (const fn of state.listeners) swallow(fn); };

  const NAMES = { loading: ['loadingStop', 'loadingStart'], gameplay: ['gameplayStop', 'gameplayStart'] };
  /** Calls made before the SDK was ready go out in order once it is. */
  function flush() {
    // never touch SDK.game before init resolved: its getter logs an error and throws (the first loading(true) comes before init)
    if (!state.usable) return;
    const s = sdk();
    let g = null;
    try { g = s && s.game; } catch { g = null; }
    if (!g) return;
    const queue = state.queue;
    state.queue = [];
    for (const [kind, on] of queue) swallow(() => g[NAMES[kind][on ? 1 : 0]]());
  }

  /** One SDK listener for every onAccount callback, installed once the SDK is usable. */
  function watchAccount() {
    if (state.watching || !state.usable) return;
    const u = sdk() && sdk().user;
    if (!u || !u.isUserAccountAvailable || typeof u.addAuthListener !== 'function') return;
    state.watching = true;
    swallow(() => u.addAuthListener((user) => { for (const fn of state.accountFns) swallow(() => fn(user || null)); }));
  }

  async function init() {
    const s = sdk();
    if (!s) return false;
    try {
      await s.init();
      if (s.environment === 'disabled') return false; // not on CrazyGames: leave the game alone
      state.usable = true;
      readSettings();
      try { state.locale = (s.user && s.user.systemInfo && s.user.systemInfo.locale) || ''; } catch { state.locale = ''; }
      swallow(() => s.game.addSettingsChangeListener((next) => { readSettings(next); notify(); }));
      flush();
      watchAccount();
      for (const fn of state.joinFns.splice(0)) api.onJoinRoom(fn); // listeners asked before the SDK was ready
      notify();
      return true;
    } catch { return false; }
  }

  const api = {
    serverUrl: () => opts.serverUrl || '',
    externalLogin: () => false,
    externalLinks: () => false,
    muted: () => state.usable && state.mute,
    chatDisabled: () => state.usable && state.chatOff,
    locale: () => (state.usable ? state.locale : ''),
    /** Starts init once; resolves true when usable, false after `ms` or on failure (the game never waits longer). */
    ready(ms = 2500) {
      if (!state.initP) state.initP = init();
      let timer;
      const giveUp = new Promise((r) => { timer = setTimeout(() => r(false), ms); });
      return Promise.race([state.initP, giveUp]).finally(() => clearTimeout(timer));
    },
    /** The portal has accounts (SDK.user.isUserAccountAvailable); false until the SDK is ready. */
    accountAvailable() { try { return state.usable && !!(sdk() && sdk().user && sdk().user.isUserAccountAvailable); } catch { return false; } },
    /**
     * A fresh IN_GAME_AUTH token of the portal user (1 h lifetime, never stored: asked when needed); null only when the
     * portal says there is no user (a guest); undefined when it could not tell (SDK error, no accounts here): the caller
     * then keeps whatever account it has, an SDK hiccup is never a logout.
     */
    async accountToken() {
      try {
        const u = sdk().user;
        if (!state.usable || !u.isUserAccountAvailable) return undefined;
        const who = await u.getUser();
        if (who === null) return null;
        if (!who) return undefined;
        return (await u.getUserToken({ signingKeyType: 'IN_GAME_AUTH' })) || undefined;
      } catch { return undefined; }
    },
    /** The portal's own login window (a secondary call to action, only from a button the player presses). */
    accountPrompt() { try { const u = sdk().user; if (state.usable && u.isUserAccountAvailable) swallow(() => u.showAuthPrompt()); } catch { /* ignore */ } },
    /** fn() when the portal user logs in or out (the first change after the SDK is ready). */
    onAccount(fn) { state.accountFns.add(fn); watchAccount(); },
    // ── Multiplayer (SDK.game): rooms, invite links, instant multiplayer. Each call is guarded; the getters throw before init ──
    /** The player started the game from the CrazyGames multiplayer UI: go straight into a joinable place. */
    instantMultiplayer() { try { return state.usable && sdk().game.isInstantMultiplayer === true; } catch { return false; } },
    /** The invite params the game was opened with ({ room } / { home } strings), or null. */
    inviteParams() {
      try {
        const p = state.usable ? sdk().game.inviteParams : null;
        return p && typeof p === 'object' ? { ...p } : null;
      } catch { return null; }
    },
    /** A shareable link to the game that opens with these params, or ''. */
    inviteLink(params) { try { return state.usable ? String(sdk().game.inviteLink(params) || '') : ''; } catch { return ''; } },
    multiplayer() { try { return state.usable && typeof sdk().game.updateRoom === 'function'; } catch { return false; } },
    updateRoom(room) { if (state.usable) swallow(() => sdk().game.updateRoom(room)); },
    leftRoom() { if (state.usable) swallow(() => sdk().game.leftRoom()); },
    /** fn(inviteParams) when an invite is accepted while the game is already open. */
    onJoinRoom(fn) { if (state.usable) swallow(() => sdk().game.addJoinRoomListener((p) => swallow(() => fn(p && typeof p === 'object' ? { ...p } : {})))); else state.joinFns.push(fn); },
    loading(on) { state.queue.push(['loading', !!on]); flush(); },
    gameplay(on) { state.queue.push(['gameplay', !!on]); flush(); },
    context(ctx) { if (state.usable) swallow(() => (ctx ? sdk().game.setGameContext(ctx) : sdk().game.clearGameContext())); },
    happy() { const s = sdk(); if (state.usable && s && s.game) swallow(() => s.game.happytime()); },
    onChange(fn) { state.listeners.add(fn); },
    _state: state,
  };
  return api;
}

/** The page is not on the game server's origin: every relative request (fetch, sendBeacon) goes to the server. */
export function installServerRouting(win, base) {
  if (!base || !win) return;
  const abs = (u) => (typeof u === 'string' && u.startsWith('/') && !u.startsWith('//') ? base + u : u);
  if (typeof win.fetch === 'function') {
    const orig = win.fetch.bind(win);
    win.fetch = (input, init) => orig(abs(input), init);
  }
  // sendBeacon always sends credentials, which a cross-origin answer without Allow-Credentials refuses: a keepalive fetch without them
  if (win.navigator && typeof win.navigator.sendBeacon === 'function' && typeof win.fetch === 'function') {
    win.navigator.sendBeacon = (url, data) => { win.fetch(url, { method: 'POST', body: data, keepalive: true, credentials: 'omit' }).catch(() => {}); return true; };
  }
}

/**
 * CrazyGames rule: a game binds no Escape (it leaves the portal's fullscreen). Swallow it before any game handler
 * sees it, so panels close with their own close button (or their toggle key), never with the portal's key.
 */
export function blockPortalKeys(win = window) {
  if (!win || !win.addEventListener) return;
  win.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopImmediatePropagation(); }, true);
}

/** Called once from boot.ts (CrazyGames build only): install the driver, route requests, start the SDK, report loading. */
export function start(serverUrl, win = window) {
  const base = (serverUrl || '').replace(/\/+$/, '');
  Portal.install(createCrazyGames(win, { serverUrl: base }));
  if (win && win.document) win.document.documentElement.classList.add('portal-cg');
  installServerRouting(win, base);
  blockPortalKeys(win);
  Portal.loading(true);
  return Portal.ready(2500);
}
