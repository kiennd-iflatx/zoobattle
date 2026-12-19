/**
 * The race result card on screen (UI v2 glue of ui/raceresult-view.js, targets 18): one place for both races (Đua Mây, Đua Thú).
 * The view is a full panel in a dock; the old card was a top-stack card that no other overlay closed and that a tap outside did not
 * close, so this is NOT registered with overlays.js (no closer): only the game's own Xong / Đua lại / Esc hide it (it asks `shown`).
 *
 *   mountRaceResult({ variant, done, again, formatGain, formatXp }) -> { root, view, get shown(), show(data), hide(), destroy() }
 * `show(data)` feeds the view (same data writes nothing) and reveals the card; `hide()` hides it (the view stays built).
 */
import { dock } from '../ui2/panel.js';
import { createRaceResultView } from './raceresult-view.js';
import { viewIcon } from './pack-icon.js';
import { t, tn } from '../i18n.js';

export function mountRaceResult({ variant, done, again, formatGain, formatXp }) {
  const view = createRaceResultView({ t, tn, icon: viewIcon, done, again, formatGain, formatXp, variant });
  const held = dock(view);
  const root = held.el;
  let on = false;
  const set = (v) => {
    on = v;
    root.hidden = !v;
    root.style.display = v ? '' : 'none'; // (the dock's own display rule outranks the hidden attribute)
  };
  set(false);
  document.body.append(root);
  return {
    root,
    view,
    get shown() { return on; },
    show(data) {
      view.update(data);
      if (!on) set(true);
    },
    hide() { if (on) set(false); },
    destroy() { held.destroy(); root.remove(); },
  };
}
