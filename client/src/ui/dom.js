/**
 * Tiny DOM helpers shared by the UI modules. Only imports the leaf i18n module, so any module can use them at
 * module scope without caring about load order.
 */
import { t } from '../i18n.js';

/**
 * Window size for per-frame code. Reading window.innerWidth makes the browser lay the page out
 * first when styles are pending, and the HUD writes styles every frame; this copy changes on resize only.
 */
export const viewport = { w: window.innerWidth, h: window.innerHeight };
const readViewport = () => { viewport.w = window.innerWidth; viewport.h = window.innerHeight; };
window.addEventListener('resize', readViewport);
window.addEventListener('orientationchange', readViewport);

/** `node.hidden = on` only when it changes: a per-frame write of what is already so still makes the browser look at the style again. */
export const setHidden = (node, on) => { if (node.hidden !== on) node.hidden = on; };

export const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export function btn(text, onClick, cls = 'gp-btn', disabled = false) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.disabled = !!disabled;
  b.addEventListener('click', onClick);
  return b;
}

/** True while the key event comes from a text field, where letter shortcuts must stay out. */
export function isTyping(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/**
 * Two-tap confirmation for a button whose action cannot be undone (giving up a minigame…).
 * The first tap shows `armedLabel` with the `.armed` look for `ms`; a second tap inside that
 * time runs `onConfirm`. No window.confirm(): sandboxed iframes block the dialog.
 * `setText(b, text)` writes the label (setIconText for labels with emoji).
 */
export function confirmTap(b, { label, armedLabel = t('hud.confirmAgain'), setText = (n, t) => { n.textContent = t; }, onConfirm, ms = 3000 }) {
  let timer = 0;
  const disarm = () => { clearTimeout(timer); timer = 0; b.classList.remove('armed'); setText(b, label); };
  setText(b, label);
  b.addEventListener('click', () => {
    if (!timer) {
      b.classList.add('armed');
      setText(b, armedLabel);
      timer = setTimeout(disarm, ms);
      return;
    }
    disarm();
    onConfirm();
  });
  return b;
}

/**
 * A yes/no confirm popup (blocky theme). Use for a clear destructive choice where a dialog reads
 * better than a two-tap button. No window.confirm(): sandboxed iframes block it.
 * Esc / tap-outside / "Hủy" cancels; Enter / the OK button confirms.
 */
export function confirmDialog({ title = t('hud.confirmTitle'), message = '', okText = t('hud.confirmOk'), cancelText = t('hud.confirmCancel'), danger = false, onConfirm } = {}) {
  const overlay = el('div', 'confirm-overlay');
  const card = el('div', 'confirm-card');
  if (title) card.append(el('b', 'confirm-title', title));
  if (message) card.append(el('p', 'confirm-msg', message));
  const row = el('div', 'confirm-row');
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Enter') { e.preventDefault(); close(); onConfirm && onConfirm(); }
  };
  function close() { overlay.remove(); window.removeEventListener('keydown', onKey); }
  const cancel = btn(cancelText, close, 'gp-btn');
  const ok = btn(okText, () => { close(); onConfirm && onConfirm(); }, danger ? 'gp-btn danger' : 'gp-btn');
  row.append(cancel, ok);
  card.append(row);
  overlay.append(card);
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  window.addEventListener('keydown', onKey);
  document.body.append(overlay);
  ok.focus({ preventScroll: true });
  return close;
}
