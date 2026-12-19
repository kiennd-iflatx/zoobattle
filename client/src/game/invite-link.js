/**
 * Invite link (Rủ bạn): `https://<site>/?r=CODE`. The code a newcomer arrives with is kept on this
 * device (game-data referral.keepCodeDays) until an account takes it, so it survives the Google login
 * redirect, the register form and a first try as a guest; the address bar loses it at once.
 * Pure helpers (storage passed in for tests); the claim itself is ui/invite-card.js.
 */
import gameData from '@shared/game-data';

const RULES = gameData.referral;
export const PARAM = 'r';
const KEY = 'zoo.invite';
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

/** What a player typed or a link holds, as a code: upper case, letters and digits only. */
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
/** Could this be a code (the length and the alphabet of referral codes)? */
export const validCode = c => typeof c === 'string' && c.length === RULES.codeLength && [...c].every(ch => RULES.alphabet.includes(ch));
/** The link that carries a code (nothing else in it). */
export const inviteLink = (code, origin = globalThis.location ? globalThis.location.origin : '') => `${origin}/?${PARAM}=${code}`;

/** The code in a URL, or null. */
export function codeFromUrl(href) {
  try {
    const c = cleanCode(new URL(href).searchParams.get(PARAM));
    return validCode(c) ? c : null;
  } catch { return null; }
}

export function keepCode(code, now = Date.now(), s = store()) {
  try { if (s && validCode(code)) s.setItem(KEY, JSON.stringify({ code, at: now })); } catch { /* private mode */ }
}

/** The code kept on this device, if still fresh. */
export function pendingCode(now = Date.now(), s = store()) {
  try {
    const v = s && JSON.parse(s.getItem(KEY) || 'null');
    if (v && validCode(v.code) && now - v.at < RULES.keepCodeDays * 86400000) return v.code;
  } catch { /* unreadable: none */ }
  return null;
}

export function forgetCode(s = store()) {
  try { if (s) s.removeItem(KEY); } catch { /* ignore */ }
}

/** At page load: a link's code is kept and taken off the address bar. @returns the code to use, or null */
export function takeLinkCode() {
  const loc = globalThis.location;
  const code = loc ? codeFromUrl(loc.href) : null;
  if (!code) return pendingCode();
  keepCode(code);
  try {
    const u = new URL(loc.href);
    u.searchParams.delete(PARAM);
    globalThis.history.replaceState(globalThis.history.state, '', u.pathname + u.search + u.hash);
  } catch { /* leave the bar as it is */ }
  return code;
}
