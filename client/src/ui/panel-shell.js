/**
 * Panel shell — the frame shared by the game panels.
 *
 * makePanel(title, opts) comes in two modes:
 *   standalone  a centred `.gamePanel` with header and ✕ (shop, animal card): opening it
 *               closes the other overlays through overlays.js
 *   tab         (opts.tab) a pane inside a tabbed panel (tab-panel.js): the Hub by default,
 *               or `tab.host` (the system panel behind ⚙️). No frame of its own, the host
 *               shows it when its tab is picked; open/close/toggle/isOpen go through the host
 * Either way the panel object looks the same to the module that owns it.
 */
import { el, btn } from './dom.js';
import { registerCloser, closeOthers, worldTapsThrough } from './overlays.js';

export { el, btn };

/** Object.assign, but getters stay getters (Object.assign would copy `isOpen` once, as false). */
function assignLive(target, source) {
  return Object.defineProperties(target, Object.getOwnPropertyDescriptors(source));
}

/**
 * The frame guard of every standalone panel: whatever the CSS says (a tie of two rules won by the load order, an odd zoom,
 * a window the browser sizes later), the panel's whole frame (top bar, bottom border, shadow) stays inside the visible window and
 * its body scrolls instead. Runs when the panel opens, when the window or the visual viewport resizes and when the panel's own
 * size changes (content that arrives later: eggs, a market, cards). Only ever makes the panel SHORTER, with an inline max-height
 * that is dropped and measured again each time, so it follows the window both ways.
 */
const FRAME_GAP = 6; // px kept below the shadow
function visibleHeight(win = window) {
  const vv = win.visualViewport;
  return Math.min(win.innerHeight, win.document.documentElement.clientHeight || win.innerHeight, vv && vv.height ? vv.height : Infinity);
}
export function keepInWindow(root, win = window) {
  if (root.hidden) return;
  root.style.maxHeight = '';
  const vis = visibleHeight(win);
  for (let i = 0; i < 4; i++) { // (a centred panel moves while it shrinks: measure again)
    const r = root.getBoundingClientRect(), over = r.bottom + FRAME_GAP - vis;
    if (!(over > 0.5) || !(r.height > 0)) return;
    root.style.maxHeight = Math.max(120, Math.floor(r.height - over * (i < 2 ? 2 : 1))) + 'px';
  }
}
function watchFrame(root) {
  const run = () => keepInWindow(root);
  window.addEventListener('resize', run, { passive: true });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', run);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(run).observe(root);
  return run;
}

/**
 * @param {string} title
 * @param {{ cls?: string, worldTaps?: () => boolean,  // true while taps on the 3D world still reach it (a side panel on a wide screen)
 *           , render?: () => void, onOpen?: () => void,
 *           tab?: { id: string, icon: string, order: number, key?: string, visible?: () => boolean,
 *                  group?: string,  // a group of the host (tab-panel.js opts.groups): the tab is a sub-tab of it
 *                  fold?: boolean,  // phones held upright: the host's header and tab rows fold into a slim bar
 *                  host?: { defineTab, open, close, toggle, isShowing } } }} opts
 *   render may also be assigned later as `panel.render`.
 */
export function makePanel(title, opts = {}) {
  const cls = opts.cls ? ' ' + opts.cls : '';
  const titleEl = el('b', '', title);
  const body = el('div', 'gp-body');
  const panel = { titleEl, body, render: opts.render || null };
  const draw = () => { if (panel.render) panel.render(); };

  if (opts.tab) {
    const { tab } = opts;
    const host = tab.host;
    const pane = el('div', 'hub-pane' + cls);
    titleEl.className = 'hub-pane-title';
    titleEl.hidden = true; // the tab already names the page: never a second title over it (showTitle is gone)
    pane.append(titleEl, body);
    assignLive(panel, {
      root: pane,
      get isOpen() { return host.isShowing(tab.id); },
      init() {},
      open() { host.open(tab.id); },
      close() { if (host.isShowing(tab.id)) host.close(); },
      toggle() { host.toggle(tab.id); },
      refresh() { if (host.isShowing(tab.id)) draw(); },
    });
    host.defineTab({
      id: tab.id, label: title, short: tab.short, icon: tab.icon, order: tab.order, key: tab.key, group: tab.group, visible: tab.visible, fold: tab.fold, pane,
      onShow: () => { if (opts.onOpen) opts.onOpen(); draw(); },
      onHide: () => { if (opts.onClose) opts.onClose(); },
    });
    return panel;
  }

  const root = el('section', 'gamePanel' + cls);
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', title);
  const head = el('header');
  const close = () => { root.hidden = true; };
  const closer = registerCloser(close, () => !root.hidden);
  if (opts.worldTaps) worldTapsThrough(closer, opts.worldTaps);
  const fit = watchFrame(root);
  assignLive(panel, {
    root,
    get isOpen() { return !root.hidden; },
    init() {},
    open() {
      closeOthers(closer);
      root.hidden = false;
      if (opts.onOpen) opts.onOpen();
      draw();
      fit();
    },
    close,
    toggle() { if (root.hidden) panel.open(); else close(); },
    refresh() { if (!root.hidden) { draw(); fit(); } },
  });
  head.append(titleEl, btn('✕', close, 'gp-close'));
  root.append(head, body);
  document.body.append(root);
  return panel;
}
