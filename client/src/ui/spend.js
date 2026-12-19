/**
 * Spend gate: the one rule for every button that costs coins. The button shows its price; while the purse
 * (Profile.state.coins, the single source the HUD chip reads) is below it, the button is greyed (`.poor`,
 * aria-disabled), a tap does NOT run the action (no confirm step, no toast) and only flashes how much is missing
 * right on the button (`data-miss`). It re-arms live on every profile update.
 *   spendBtn(label, price, onClick, cls)   a new button with the gate
 *   gateSpend(b, price, onClick)           the gate on a button/tile you built (price: number, or () => number for a price that moves)
 * `onClick` runs only when the player can pay. Pure rule: spend-rules.js (tested).
 */
import { btn } from './dom.js';
import { setIconText } from './icons.js';
import { formatBig } from './big-number.js';
import { canAfford, missingOf } from './spend-rules.js';
import { Profile } from '../game/profile-state.js';
import { t } from '../i18n.js';

const HINT_MS = 1600;
const purse = () => (Profile.state ? Profile.state.coins : 0);
const priceOf = b => { const p = b._spend; return typeof p === 'function' ? p() : p; };

const gated = new Set();
function paintSpend(b) {
  const poor = !canAfford(priceOf(b), purse());
  b.classList.toggle('poor', poor);
  if (poor) b.setAttribute('aria-disabled', 'true'); else { b.removeAttribute('aria-disabled'); delete b.dataset.miss; }
}
Profile.on(() => { for (const b of gated) { if (!b.isConnected) gated.delete(b); else paintSpend(b); } });

export function gateSpend(b, price, onClick) {
  b._spend = price;
  gated.add(b);
  b.addEventListener('click', e => {
    if (!canAfford(priceOf(b), purse())) {
      e.preventDefault();
      b.dataset.miss = t('spend.missing', { n: formatBig(missingOf(priceOf(b), purse())) });
      clearTimeout(b._missTimer);
      b._missTimer = setTimeout(() => { delete b.dataset.miss; }, HINT_MS);
      return;
    }
    if (onClick) onClick(e);
  });
  paintSpend(b);
  return b;
}

export function spendBtn(label, price, onClick, cls = 'gp-btn') {
  const b = btn('', null, cls);
  setIconText(b, label);
  return gateSpend(b, price, onClick);
}
