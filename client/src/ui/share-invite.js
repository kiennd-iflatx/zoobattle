/**
 * Copying an invite link or code to the clipboard (clipboard API, with a fallback for old Safari). Used by the invite screen
 * (game/home-friends/invite-screen.js).
 */
import { el } from './dom.js';

export async function copyText(text) {
  // a clipboard that never answers (no focus, a permission prompt) must not leave the tap without feedback
  const timeout = new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 800));
  try { await Promise.race([navigator.clipboard.writeText(text), timeout]); return true; } catch { /* old browser: below */ }
  try {
    const t = el('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  } catch { return false; }
}
