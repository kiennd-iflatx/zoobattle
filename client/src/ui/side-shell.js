/**
 * The open/close shell of a SIDE panel drawn by a ui2 view (bag, stall, quests): the panel's own frame, header and ✕ come from the
 * view; this file only keeps what the old makePanel() did around it, so the panel stack behaves as before (ui-arch §5):
 * opening it closes the other overlays (overlays.js), Esc and "another panel opening" close it, a tap on the game outside it
 * closes it (but not a tap on its own button, which toggles), F5 starts closed.
 *
 * sideShell({ view, render, onOpen, onClose, button }) -> the shape makePanel returns for a standalone panel:
 *   { root, isOpen, open(), close(), toggle(), refresh(), destroy() }
 * `view` = { el, update, destroy } from a create…View(); `render()` feeds it (called on open and on refresh while open);
 * `button()` = the HUD button that opens it (optional). `outsideClose: false` = a tap outside does nothing (the stall).
 * `worldTaps()` = true while taps on the 3D world still reach it (overlays.js worldTapsThrough).
 */
import { dock } from '../ui2/panel.js';
import { registerCloser, closeOthers, worldTapsThrough } from './overlays.js';

export function sideShell({ view, render, onOpen, onClose, button, outsideClose = true, worldTaps }) {
  const held = dock(view);
  const root = held.el;
  let open = false;
  const show = (on) => {
    open = on;
    root.hidden = !on;
    root.style.display = on ? '' : 'none'; // (the dock's own display rule outranks the hidden attribute)
  };
  show(false);
  document.body.append(root);

  const close = () => {
    if (!open) return;
    show(false);
    if (onClose) onClose();
  };
  const closer = registerCloser(close, () => open);
  if (worldTaps) worldTapsThrough(closer, worldTaps); // (a side panel on a wide screen: taps on the 3D world still reach it)
  const shell = {
    root,
    get isOpen() { return open; },
    init() {},
    open() {
      closeOthers(closer);
      if (onOpen) onOpen();
      show(true);
      if (render) render();
    },
    close,
    toggle() { if (open) close(); else shell.open(); },
    refresh() { if (open && render) render(); },
    destroy() { document.removeEventListener('pointerdown', outside, true); held.destroy(); root.remove(); },
  };
  function outside(e) {
    if (!outsideClose || !open || root.contains(e.target)) return;
    const b = button && button();
    if (b && b.contains && b.contains(e.target)) return; // (its button toggles)
    close();
  }
  document.addEventListener('pointerdown', outside, true);
  return shell;
}
