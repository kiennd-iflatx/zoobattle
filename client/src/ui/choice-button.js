/**
 * Choice buttons of the small cards that offer two ways to get something: the hot dog card (ui/meal-card.js)
 * and the out-of-food card (ui/food-card.js). Each choice is one block button (styles/features/social.css
 * `.mc-btn`), the whole block one tap target:
 *   [icon  first line               (🪙N)]   kind 'main' (green: the quick way), 'alt' (paper: walk there),
 *   [      smaller second line           ]   'confirm' (sun: buy though it pays less than usual)
 * the price as a coin chip on the right; a reason it is off goes under it (choiceHint).
 */
import { el } from './dom.js';
import { setIcon, setIconText, iconText } from './icons.js';
import { formatFull } from './big-number.js';
import { gateSpend } from './spend.js';

/** A tap this soon after a card appears is the second tap of the double tap that opened it: ignored. */
export const GHOST_TAP_MS = 300;

/** `text` (a string, emoji drawn as pixel icons) or nodes, appended to `node`. */
function fill(node, text) {
  if (typeof text === 'string') setIconText(node, text); else node.append(...text);
  return node;
}

/**
 * @param {{ kind: 'main'|'alt'|'confirm', icon: string, line: string|Node[], sub?: string|Node[]|null,
 *   price?: number|null, disabled?: boolean, onClick: () => void }} o
 * @returns {HTMLButtonElement}
 */
export function choiceButton({ kind, icon, line, sub, price, disabled, onClick }) {
  const b = el('button', `pm-item mc-btn mc-${kind}`);
  b.type = 'button';
  b.setAttribute('role', 'menuitem');
  const ico = el('span', 'pm-ico');
  setIcon(ico, icon);
  const lbl = el('span', 'pm-lbl');
  lbl.append(fill(el('span', 'mc-line'), line));
  if (sub) lbl.append(fill(el('small', 'mc-sub'), sub));
  b.append(ico, lbl);
  if (typeof price === 'number') {
    const chip = el('span', 'mc-price');
    chip.append(...iconText(`🪙${formatFull(price)}`));
    b.append(chip);
  }
  if (disabled) b.disabled = true;
  b.addEventListener('click', (e) => { e.stopPropagation(); });
  if (typeof price === 'number' && kind !== 'alt') gateSpend(b, price, onClick); else b.addEventListener('click', onClick); // (the walk to the shop costs nothing now)
  return b;
}

/** A small muted line under a choice: why it is off, or which one is cheaper. */
export function choiceHint(text) {
  const hint = el('small', 'pm-hint');
  setIconText(hint, text);
  return hint;
}
