/**
 * Leaving a match that is being played: asked first, in a small box (the match goes on behind it). And the phone's back
 * button, while a match is open: a history entry of ours stands before the page's own, taken away with the match (not on
 * a portal, whose page is in a frame of theirs).
 */
import './leave.css';
import { el, btn } from '../../ui/dom.js';
import { Portal } from '../../portal/index.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';

let box = null;
export const leaveOpen = () => !!box;
export function closeLeave() { if (box) box.remove(); box = null; }
/** @param {HTMLElement} parent the match's screen @param {() => void} leave the match is given up */
export function askLeave(parent, leave) {
  closeLeave();
  box = el('div', 'dv');
  box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-label', t('duel.leaveAsk'));
  for (const n of ['pointerdown', 'click']) box.addEventListener(n, e => { e.stopPropagation(); if (n === 'click' && e.target === box) closeLeave(); });
  const card = el('div', 'dv-box'), stay = btn(t('duel.leaveStay'), () => { Sound.play('click'); closeLeave(); }, 'dv-stay');
  card.append(el('b', '', t('duel.leaveAsk')), el('p', '', t('duel.leaveCost')), stay, btn(t('duel.leaveGo'), () => { closeLeave(); leave(); }, 'dv-go'));
  box.append(card);
  parent.append(box);
  Sound.play('pop');
  stay.focus({ preventScroll: true });
}

/* ── The back button ────────────────────────────────────── */
let back = null;
const push = () => { try { history.pushState({ duel: true }, ''); return true; } catch { return false; } };
/** From now on the back button calls `fn` instead of leaving the page. */
export function holdBack(fn) { if (Portal.active()) return; if (back) back = fn; else if (push()) back = fn; }
/** The page's own history again. */
export function freeBack() {
  if (!back) return;
  back = null;
  if (history.state && history.state.duel) history.back();
}
window.addEventListener('popstate', () => {
  if (!back) return;
  const fn = back;
  if (!push()) back = null;
  fn();
});
