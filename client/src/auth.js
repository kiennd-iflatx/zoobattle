/**
 * Client Auth — Session management for Google OAuth.
 */

import { t, textOf } from './i18n.js';
import { Portal } from './portal/index.js';

let currentUser = null;

// ── Device account: progress kept on this device without signing in (server/src/device-account.js) ──
// Its secret lives in localStorage and goes with /auth/* requests (X-Device-Token) and the socket handshake
// (network.js `auth.device`), never in a cookie: the game also runs in third-party iframes where cookies are blocked.
const DEVICE_KEY = 'zoo.device';
let deviceNote = null; // 'kept': signed in to an account that already played, the device's own progress waits here

const PORTAL_KEY = DEVICE_KEY + '.portal'; // the kept secret belongs to a portal (CrazyGames) account, not a guest
const portalLinked = () => { try { return !!localStorage.getItem(PORTAL_KEY); } catch { return false; } };

function deviceToken() {
  try { return localStorage.getItem(DEVICE_KEY) || null; } catch { return null; }
}
function keepDeviceToken(token) {
  try { if (token) localStorage.setItem(DEVICE_KEY, token); else localStorage.removeItem(DEVICE_KEY); } catch { /* private mode */ }
}
/** Headers that name this device's account to the server (none without one). */
function authHeaders() {
  const token = deviceToken();
  return token ? { 'X-Device-Token': token } : {};
}

/**
 * The first Chơi of a guest: make this device's account (the server caps how many one address makes an hour).
 * @returns {Promise<boolean>} true when the device has an account now (the socket must reconnect to carry it)
 */
async function ensureDevice() {
  if (currentUser) return false;
  try {
    const res = await fetch('/auth/device', { method: 'POST', credentials: 'same-origin', headers: authHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok || !data.user) return false; // too many from this address, or down: a plain guest
    currentUser = { id: data.user.id, device: true, nickname: null, character: null };
    // No token in the answer = this device's account was already known (its secret went with the request): the open
    // socket already carries it, so no reconnect (a reconnect while the first handshake runs sent CONNECT twice and the
    // server closed the socket: the reload of a slow network never got in)
    if (!data.token) return false;
    keepDeviceToken(data.token);
    return true;
  } catch { return false; }
}

/**
 * "Log in with CrazyGames" (portal build): the portal user's token goes to the server (POST /auth/crazygames, the device
 * secret along) which links or finds their account and answers its secret, kept like a device secret. No portal user =
 * a guest again: a secret of a portal account is dropped. Never throws.
 * @returns {Promise<boolean>} true when the kept secret changed (a socket opened before must reconnect)
 */
let portalSwitched = false; // the account changed to the portal user's after the socket may have opened: reconnect before joining
let portalRefused = false; // the server would not take this page's CrazyGames token: not asked again until the account changes
async function linkPortal() {
  if (!Portal.active() || portalRefused) return false;
  try {
    if (!(await Portal.ready(2500)) || !Portal.accountAvailable()) return false;
    const token = await Portal.accountToken();
    const before = deviceToken();
    if (token === undefined) return false; // the portal could not tell (an SDK error): keep the account as it is
    if (!token) {
      if (!portalLinked()) return false;
      keepDeviceToken(null); localStorage.removeItem(PORTAL_KEY); portalSwitched = true; // the CrazyGames user logged out: a guest again
      return true;
    }
    const res = await fetch('/auth/crazygames', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({ token }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok === false) portalRefused = true;
    if (!res.ok || !data.ok || !data.token) return false; // keeps playing as before
    keepDeviceToken(data.token);
    localStorage.setItem(PORTAL_KEY, '1');
    currentUser = null;
    if (before !== data.token) portalSwitched = true;
    return before !== data.token;
  } catch { return false; }
}

/** The CrazyGames user logs in or out while the page is open: link (or drop) and start again on that account. */
function watchPortal() {
  Portal.onAccount(async () => { portalRefused = false; await linkPortal(); window.__zooReportIssue?.('reload', 'reload: portal account changed', ''); location.reload(); });
}

/**
 * Signed in on a device that has a device account: a login that never played takes its progress (the page reloads
 * onto it); one that played keeps its own, and the device account waits on this device (back after signing out).
 */
async function adoptDevice() {
  try {
    const res = await fetch('/auth/device/adopt', { method: 'POST', credentials: 'same-origin', headers: authHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return false;
    if (data.merged) { keepDeviceToken(null); window.__zooReportIssue?.('reload', 'reload: device account merged', ''); location.reload(); return true; }
    if (data.reason === 'noDevice') keepDeviceToken(null); // the server does not know it (any more)
    else if (!localStorage.getItem(DEVICE_KEY + '.noted')) { deviceNote = 'kept'; localStorage.setItem(DEVICE_KEY + '.noted', '1'); }
    return false;
  } catch { return false; }
}

/** Once after a sign-in that left the device's progress where it was: the note to show, else null. */
function takeDeviceNote() {
  const n = deviceNote;
  deviceNote = null;
  return n;
}

/**
 * Check if user is logged in by calling /auth/me (a cookie session, else this device's account).
 * @returns {Promise<Object|null>} User object or null
 */
async function checkSession() {
  await linkPortal();
  try {
    const res = await fetch('/auth/me', { credentials: 'same-origin', headers: authHeaders() });
    if (!res.ok) return null;
    const data = await res.json();
    currentUser = data.user || null;
    if (currentUser && !currentUser.device && deviceToken() && !portalLinked() && await adoptDevice()) return new Promise(() => {}); // reloading
    return currentUser;
  } catch {
    return null;
  }
}

/**
 * Redirect to Google OAuth login.
 */
function loginGoogle(guestName = '') {
  if (!Portal.externalLogin()) return; // portal build: players stay guests (device accounts)
  // Save current game state for guest-to-login migration (the name typed on the start card, else the one the guest plays with)
  try {
    const name = (guestName || window.__zooApp?.playerName || '').trim();
    const character = window.__zooApp?.character;
    if (name) sessionStorage.setItem('zoo_guest_name', name);
    if (character) sessionStorage.setItem('zoo_guest_character', character);
  } catch { /* ignore */ }

  window.location.href = '/auth/google';
}

/**
 * One-time note after a Google login that did not finish (the server sends ?login=failed back to
 * the game). The flag is removed from the address bar so a reload does not show it again.
 * @returns {string|null} text to toast (in the player's language), or null
 */
function takeLoginNote() {
  try {
    const q = new URLSearchParams(location.search);
    const v = q.get('login');
    if (!v) return null;
    q.delete('login');
    const rest = q.toString();
    history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
    return v === 'failed' ? t('auth.googleFailed') : null;
  } catch {
    return null;
  }
}

/**
 * Logout — clear cookie and reset state.
 */
async function logout() {
  try {
    await fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' });
  } catch { /* ignore */ }
  currentUser = null;
  // The page reloads next. With the device's secret still here /auth/me would answer the device's own guest account (it
  // already played: no newcomer scenario, and it looks like the old account signed in again). Put the secret aside instead
  // (kept under its own key, not lost) so the start card comes back and a new guest starts clean. A portal account's secret stays.
  if (!portalLinked()) {
    try {
      const token = deviceToken();
      if (token) localStorage.setItem(DEVICE_KEY + '.kept', token);
      localStorage.removeItem(DEVICE_KEY + '.noted');
    } catch { /* private mode */ }
    keepDeviceToken(null);
  }
}

/**
 * Get current user (cached from last checkSession).
 */
function getUser() {
  return currentUser;
}

async function _post(url, body) {
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) { currentUser = data.user; return { ok: true, user: data.user }; }
    return { ok: false, error: textOf({ code: data.code, params: data.params, text: data.error }) || t('auth.genericError'), captchaFailed: !!data.captchaFailed };
  } catch { return { ok: false, error: t('auth.noServer') }; }
}
/** Simple local login/register for kids (username + password). */
function loginLocal(username, password) { return _post('/auth/login', { username, password }); }
/** proof: { turnstileToken } (Cloudflare Turnstile) or { captchaId, captchaAnswer } (the small sum) */
function registerLocal(username, password, proof) {
  return _post('/auth/register', { username, password, ...proof });
}
/** What the register form must show: { turnstile: siteKey } or { id, question }; null when unreachable. */
async function fetchCaptcha() {
  try { const r = await fetch('/auth/captcha', { credentials: 'same-origin' }); return r.ok ? await r.json() : null; }
  catch { return null; }
}

export const Auth = {
  watchPortal,
  /** The "Log in with CrazyGames" button should show: a portal build with accounts, and the player is a guest. */
  canPortalLogin: () => Portal.accountAvailable() && !portalLinked(),
  portalLogin: () => Portal.accountPrompt(),
  checkSession,
  /** True once after linkPortal switched this page to another account (the open socket must reconnect to carry it). */
  takePortalSwitch() { const v = portalSwitched; portalSwitched = false; return v; },
  ensureDevice,
  deviceToken,
  authHeaders,
  takeDeviceNote,
  loginGoogle,
  loginLocal,
  registerLocal,
  fetchCaptcha,
  logout,
  getUser,
  takeLoginNote,
};
