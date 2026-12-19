/**
 * Portal facade: what the game asks of the site that hosts it (a game portal such as CrazyGames), in one small place.
 * The normal build (zoosaga.online) never installs a driver, so every call here is the plain answer: the game's own
 * sound setting, chat on, Google login allowed, same-origin server, nothing reported. Only the portal build
 * (VITE_PORTAL, see boot.ts) loads `portal/crazygames.js` and installs its driver; the normal bundle carries nothing of it.
 *
 * Driver shape (all optional): { serverUrl, externalLogin, muted, chatDisabled, locale, ready(ms), loading(on),
 * gameplay(on), happy(), onChange(fn) }.
 */

let driver = null;
let playing = false;
let loadingOn = false;

const ask = (name, fallback) => (driver && typeof driver[name] === 'function' ? driver[name]() : fallback);

export const Portal = {
  /** Install the portal's driver (portal build only). */
  install(d) { driver = d || null; playing = false; loadingOn = false; },
  /** True when a portal driver is installed. */
  active: () => !!driver,
  /** Base URL of the game server when the client is served from another origin ('' = same origin). */
  serverUrl: () => ask('serverUrl', ''),
  /** A server path ('/data/photos/x.png') as the page must request it. Absolute URLs pass through. */
  url(path) {
    const base = Portal.serverUrl();
    return base && typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') ? base + path : path;
  },
  /**
   * Google / name+password sign-in, register and logout are offered. Off in a portal build: players there are guests
   * (device accounts). "Login with CrazyGames" is separate: accountAvailable / accountToken / accountPrompt / onAccount
   * (client/src/auth.js sends the token to the server, which links the account).
   */
  externalLogin: () => ask('externalLogin', true),
  /** The portal has player accounts the game can link to ("Log in with CrazyGames"). Off without a driver. */
  accountAvailable: () => !!ask('accountAvailable', false),
  /** A fresh portal-signed token of the logged-in portal user, or null (a guest, or no portal). Never stored. */
  accountToken: () => (driver && driver.accountToken ? driver.accountToken() : Promise.resolve(null)),
  /** Opens the portal's own login window: only from a button the player presses. */
  accountPrompt() { if (driver && driver.accountPrompt) driver.accountPrompt(); },
  /** fn(user|null) when the portal user logs in / out. */
  onAccount(fn) { if (driver && driver.onAccount) driver.onAccount(fn); },
  /** Multiplayer (rooms, invite links, instant multiplayer): the portal's answers; plain game = nothing. */
  multiplayer: () => !!ask('multiplayer', false),
  instantMultiplayer: () => !!ask('instantMultiplayer', false),
  /** Params ({ room } or { home }) of the invite the game was opened with, or null. */
  inviteParams: () => ask('inviteParams', null),
  /** A shareable link that opens the game with these params, or '' (no portal). */
  inviteLink: (params) => (driver && driver.inviteLink ? driver.inviteLink(params) : ''),
  /** Where the player is now: { roomId, isJoinable, inviteParams } (the portal's invite button / friends drawer use it). */
  updateRoom(room) { if (driver && driver.updateRoom) driver.updateRoom(room); },
  /** The player is no longer in a room (back to the menu / disconnected). */
  leftRoom() { if (driver && driver.leftRoom) driver.leftRoom(); },
  /** fn(params) when an invite is accepted while playing. */
  onJoinRoom(fn) { if (driver && driver.onJoinRoom) driver.onJoinRoom(fn); },
  /** Links that leave the game (our site pages, invite links to our domain, QR codes) are offered. Off in a portal build. */
  externalLinks: () => ask('externalLinks', true),
  /** The portal asks for silence: wins over the game's own sound setting. */
  muted: () => !!ask('muted', false),
  /** The portal turned chat off: no typed text is sent or shown (stickers are fixed phrases and stay). */
  chatDisabled: () => !!ask('chatDisabled', false),
  /** The portal's language of the player ("en-US"), or '' when it has none. */
  locale: () => ask('locale', '') || '',
  /** Resolves once the portal SDK is ready (true) or gave up (false); false at once without a driver. */
  ready: (ms) => (driver && driver.ready ? driver.ready(ms) : Promise.resolve(false)),
  /** The game is loading (true) / done (false). Reported on change only. */
  loading(on) {
    on = !!on;
    if (on === loadingOn) return;
    loadingOn = on;
    if (driver && driver.loading) driver.loading(on);
  },
  /** The player is in the world playing (true) / in a menu or disconnected (false). Reported on change only. */
  gameplay(on) {
    on = !!on;
    if (on === playing) return;
    if (on) Portal.loading(false); // loading is over before the first gameplayStart (it ends the download measurement)
    playing = on;
    if (driver && driver.gameplay) driver.gameplay(on);
  },
  /** What the player is doing now, a small flat object the portal attaches to the player's feedback / bug reports (null clears). */
  context(ctx) { if (driver && driver.context) driver.context(ctx || null); },
  /** A big moment (level up). Sparingly. */
  happy() { if (driver && driver.happy) driver.happy(); },
  /** fn() when the portal's sound or chat setting changes. */
  onChange(fn) { if (driver && driver.onChange) driver.onChange(fn); },
};
