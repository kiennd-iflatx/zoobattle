/**
 * "Đăng nhập để giữ thú": the small card at the left edge of the victory (the duel-end view's sign-in nudge), shown AFTER the first beast a
 * player who is not signed in has chosen (a guest, or a device's own account), never over the choice. Never blocks: "Để sau" closes it, and it
 * comes once a browser (Settings duelKeepAsked). The server saves a prize not chosen yet with the guest's device and carries
 * it into the account, which is offered it again (server/src/duel/hunt.js resume, guests.js).
 */
import { Auth } from '../../auth.js';
import { Portal } from '../../portal/index.js';
import { Settings } from '../settings.js';
import { resultOf } from './result.js';

/** How this build signs in, or null (no sign-in here). */
function signIn() {
  if (Portal.externalLogin()) return () => Auth.loginGoogle();
  if (Auth.canPortalLogin()) return () => Auth.portalLogin();
  return null;
}

/** @param {HTMLElement} root the match's HUD layer @returns {(() => void) | null} closes it (null: not shown) */
export function keepCard(root) {
  const user = Auth.getUser(), go = signIn(), res = resultOf(root);
  if (!res || !res.win || (user && !user.device) || !go || Settings.get('duelKeepAsked')) return null;
  Settings.set('duelKeepAsked', true);
  res.go = go;
  res.set({ signInNudge: { show: true } });
  return () => res.set({ signInNudge: { show: false } });
}
