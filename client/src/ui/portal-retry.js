/**
 * The portal build's only "something went wrong" screen (it has no start menu): a small blocking card over the game
 * with the message and one Retry button. Never a menu: no name, character or room pickers.
 */
import { el } from './dom.js';
import { choiceButton } from './choice-button.js';
import { t } from '../i18n.js';

let wrap = null;

/** @param {string} message already localized @param {() => void} onRetry */
export function showPortalRetry(message, onRetry) {
  if (!wrap) {
    wrap = el('div', 'prt-wrap');
    wrap.setAttribute('role', 'alertdialog');
    wrap.setAttribute('aria-modal', 'true');
    document.body.append(wrap);
  }
  wrap.replaceChildren();
  const card = el('section', 'helpPanel gh-card prt-card');
  card.append(el('h3', '', t('portal.retryTitle')), el('p', '', message));
  const btn = choiceButton({ kind: 'main', icon: '🔄', line: t('portal.retryButton'), onClick: () => { hidePortalRetry(); onRetry(); } });
  card.append(btn);
  wrap.append(card);
  btn.focus({ preventScroll: true });
}

export function hidePortalRetry() {
  if (wrap) { wrap.remove(); wrap = null; }
}
