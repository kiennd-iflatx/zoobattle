/**
 * Tabbed panel — the frame shared by the Hub (profile, behind the chip) and the system panel
 * (settings and help, behind ⚙️): a header the owner builds, a row of tabs, one pane per tab,
 * and an optional footer the owner appends. panel-shell.js makePanel({ tab: { host } }) hands
 * a pane to one of them.
 *
 * One overlay at a time (overlays.js); Esc closes; a tab with a `key` toggles on that key
 * while `keyGuard()` allows it. Reopening lands on the last tab shown.
 *
 * Groups (opts.groups): a tab may name a `group`; the group is ONE button in the row of tabs and its tabs are
 * the sub-tabs of a second row under it (shown when the group has two or more visible tabs). Everything that
 * talks to a tab (open(id), toggle(id), isShowing(id), setBadge(id), keys) still uses the tab's own id, so
 * a panel does not know it sits in a group. A group's button carries the sum of its tabs' badges.
 */
import { PHONE, LOW } from './screen.js';
import { el, isTyping } from './dom.js';
import { app } from '../game/player.js';
import { Games } from '../game/games.js';
import { setIcon, setIconText } from './icons.js';
import { registerCloser, closeOthers } from './overlays.js';
import { t } from '../i18n.js';

/**
 * @param {{ cls?: string, label: string, head: HTMLElement,
 *           onOpen?: () => void,                 // after it shows, before the tab is drawn
 *           onBadges?: (total: number) => void,  // sum of the visible tabs' badges
 *           foldInfo?: HTMLElement,              // shown on the slim bar of a folded tab (the Hub's coins)
 *           groups?: { id: string, label: string, icon: string, order: number }[],
 *           keyGuard?: () => boolean }} opts
 */
export function makeTabbedPanel(opts) {
  const tabs = [];          // { id, label, icon, order, key, group, visible, fold, pane, onShow, onHide, btn, badgeEl, badge }
  let current = null;       // the shown tab, or null while closed
  // One entry per group of opts.groups: its button in the row of tabs, and the tab last shown inside it
  const groups = new Map((opts.groups || []).map(g => [g.id, { ...g, btn: null, badgeEl: null, last: null }]));

  const root = el('section', 'gamePanel hub' + (opts.cls ? ' ' + opts.cls : ''));
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', opts.label);
  const nav = el('nav', 'hub-tabs');
  nav.setAttribute('role', 'tablist');
  const subNav = el('nav', 'hub-subtabs');
  subNav.setAttribute('role', 'tablist');
  subNav.hidden = true;
  const body = el('div', 'hub-body');
  // A tab with `fold` (Trang phục) gets the whole height on a phone held upright: the header and the rows of
  // tabs fold into one slim bar ("‹ Hồ sơ · Trang phục · coins · ✕"); "‹" brings them back (CSS: .folded)
  const foldBar = el('div', 'hub-fold');
  const unfold = el('button', 'hub-unfold', '‹ ' + opts.label);
  unfold.type = 'button';
  unfold.title = t('hud.tabUnfold');
  unfold.addEventListener('click', () => root.classList.remove('folded'));
  const foldTitle = el('b', 'hub-fold-title');
  const foldClose = el('button', 'gp-close', '✕');
  foldClose.type = 'button';
  foldClose.setAttribute('aria-label', t('hud.close'));
  foldClose.addEventListener('click', () => api.close());
  foldBar.append(unfold, foldTitle, ...(opts.foldInfo ? [opts.foldInfo] : []), foldClose);
  root.append(opts.head, foldBar, nav, subNav, body);
  document.body.append(root);

  // a tab the newcomer chain has not opened yet (game/guide-state.js) is not there, nor counted in a badge
  const isVisible = t => (!t.visible || t.visible());
  const visibleTabs = () => tabs.filter(isVisible);
  const membersOf = g => tabs.filter(t => t.group === g.id && isVisible(t));

  function renderTabs() {
    for (const g of groups.values()) {
      if (!g.btn) continue;
      const members = membersOf(g);
      g.btn.hidden = !members.length;
      const on = !!current && current.group === g.id;
      g.btn.classList.toggle('active', on);
      g.btn.setAttribute('aria-selected', String(on));
      g.btn.tabIndex = on ? 0 : -1;
      const n = members.reduce((sum, t) => sum + t.badge, 0);
      g.badgeEl.hidden = n === 0;
      g.badgeEl.textContent = n > 9 ? '9+' : String(n);
    }
    for (const t of tabs) {
      const on = current === t;
      t.btn.hidden = !isVisible(t);
      t.btn.classList.toggle('active', on);
      t.btn.setAttribute('aria-selected', String(on));
      t.btn.tabIndex = on ? 0 : -1;
    }
    // The second row: the tabs of the shown tab's group, when there are at least two to choose from
    const g = current && groups.get(current.group);
    const members = g ? membersOf(g) : [];
    subNav.hidden = members.length < 2;
    subNav.replaceChildren(...(subNav.hidden ? [] : members.map(t => t.btn)));
  }

  function show(t) {
    if (current && current !== t) { current.pane.hidden = true; if (current.onHide) current.onHide(); }
    current = t;
    const grp = groups.get(t.group);
    if (grp) grp.last = t;
    t.pane.hidden = false;
    root.classList.toggle('folded', !!t.fold);
    foldTitle.textContent = t.label;
    renderTabs();
    if (t.onShow) t.onShow();
  }

  function sumBadges() {
    renderTabs();
    if (opts.onBadges) opts.onBadges(tabs.reduce((n, t) => n + (isVisible(t) ? t.badge : 0), 0));
  }

  /**
   * Wide screens: the toast column at the top centre never moves. If something is showing there
   * when the panel opens, it opens just under it instead of centred; the choice is made once,
   * at open time, so the panel never jumps while it is in use (a toast that comes later overlaps
   * its header, which is fine). Phones keep their own CSS placement.
   */
  function placeBelowLayers() {
    root.style.top = root.style.maxHeight = root.style.height = root.style.transform = '';
    if (PHONE.matches || LOW.matches) return; // phones keep their own CSS placement
    // zone 5's column (its rect ends with its last visible layer) and the event banner, which hangs lower than its
    // row for its first seconds (opened, hud-frame.js): the panel starts under both
    let under = 0;
    for (const id of ['layersTop', 'layersHeader']) {
      const stack = document.getElementById(id);
      if (stack && [...stack.children].some(c => !c.hidden)) under = Math.max(under, stack.getBoundingClientRect().bottom + 8);
    }
    if (!under) return;
    const box = root.getBoundingClientRect(); // centred in the band between the top zones and the dock (hub.css)
    if (under <= box.top) return; // the column already fits above the centred panel
    const top = Math.round(under);
    // still above the dock (hud-frame.js --dock-up): the panel gives up height, never the dock's room
    // (a touch tablet's dock sits in the corners beside the Hub, which runs to the foot of the screen: hub.css)
    const tabletHub = !opts.cls && document.documentElement.classList.contains('touch');
    const dockUp = tabletHub ? 0 : parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--dock-up')) || 0;
    const h = Math.max(200, Math.min(box.height, Math.round(window.innerHeight - dockUp - 8 - top)));
    root.style.top = top + 'px';
    root.style.transform = 'translateX(-50%)';
    root.style.maxHeight = h + 'px';
  }

  const api = {
    root,

    /**
     * @param {{ id: string, label: string, icon: string, order: number, key?: string,
     *           visible?: () => boolean, fold?: boolean, pane: HTMLElement,
     *           onShow?: () => void, onHide?: () => void }} def
     */
    defineTab(def) {
      const btn = el('button', def.group ? 'hub-subtab' : 'hub-tab');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.dataset.tab = def.id;
      if (!def.group) {
        const ico = el('span', 'hub-tab-ico');
        setIcon(ico, def.icon);
        btn.append(ico);
      }
      // One short word on every screen (icon over it in the row of tabs); the long name is the hover text
      btn.append(el('span', 'hub-tab-lbl', def.short || def.label));
      btn.setAttribute('aria-label', def.label);
      btn.title = def.key ? t('hud.tabKeyHint', { label: def.label, key: def.key.toUpperCase() }) : def.label;
      const badgeEl = el('span', 'quest-badge');
      badgeEl.hidden = true;
      const noteEl = el('span', 'hub-tab-note'); // a short live fact beside the name (Sổ lưu niệm's ❤ count): setNote
      noteEl.hidden = true;
      btn.append(noteEl, badgeEl);
      const tab = { ...def, btn, badgeEl, noteEl, badge: 0 };
      btn.addEventListener('click', () => show(tab));
      def.pane.hidden = true;
      def.pane.setAttribute('role', 'tabpanel');
      def.pane.setAttribute('aria-label', def.label);
      tabs.push(tab);
      tabs.sort((a, b) => a.order - b.order);
      const g = def.group && groups.get(def.group);
      if (def.group && !g) throw new Error(`tab ${def.id}: unknown group ${def.group}`);
      if (g && !g.btn) {
        g.btn = el('button', 'hub-tab');
        g.btn.type = 'button';
        g.btn.setAttribute('role', 'tab');
        g.btn.dataset.tab = g.id;
        const ico = el('span', 'hub-tab-ico');
        setIcon(ico, g.icon);
        g.badgeEl = el('span', 'quest-badge');
        g.badgeEl.hidden = true;
        g.btn.append(ico, el('span', 'hub-tab-lbl', g.short || g.label), g.badgeEl); // the short word: one row on every screen
        g.btn.setAttribute('aria-label', g.label);
        g.btn.title = g.label;
        // The group opens on the tab last shown in it, else on its first visible one
        g.btn.addEventListener('click', () => { const m = membersOf(g); show(g.last && isVisible(g.last) ? g.last : m[0]); });
      }
      // The row of tabs: groups and loose tabs together, in order
      const entries = [...[...groups.values()].filter(x => x.btn), ...tabs.filter(x => !x.group)].sort((a, b) => a.order - b.order);
      nav.replaceChildren(...entries.map(x => x.btn));
      body.replaceChildren(...tabs.map(x => x.pane));
      renderTabs();
    },

    /** Open on `tabId`, or on the current/first visible tab. */
    open(tabId) {
      if (app.screen !== 'game') return;
      let t = tabId ? tabs.find(x => x.id === tabId && isVisible(x)) : null;
      if (!t) t = (current && isVisible(current)) ? current : visibleTabs()[0];
      if (!t) return;
      closeOthers(closer);
      root.hidden = false;
      document.body.classList.add('hub-open'); // phones move the toast column out of the header's way
      if (opts.onOpen) opts.onOpen();
      show(t);
      placeBelowLayers();
    },

    close() {
      if (root.hidden) return;
      root.hidden = true;
      document.body.classList.remove('hub-open');
      root.style.top = root.style.maxHeight = root.style.height = root.style.transform = '';
      if (current && current.onHide) current.onHide();
      // `current` stays, so reopening lands on the same tab
      renderTabs();
    },

    /** Open on `tabId`; if it is already the shown tab (or no tab is named), close instead. */
    toggle(tabId) {
      if (!root.hidden && (!tabId || (current && current.id === tabId))) api.close();
      else api.open(tabId);
    },

    /** The tab tree as shown: [{ id, label, children: [{ id, label }] }] (groups and loose tabs, in order). */
    tree() {
      const entries = [...[...groups.values()].filter(x => x.btn), ...tabs.filter(x => !x.group)].sort((a, b) => a.order - b.order);
      return entries.map(x => groups.has(x.id) && x.btn && !x.pane
        ? { id: x.id, label: x.short || x.label, children: tabs.filter(m => m.group === x.id).map(m => ({ id: m.id, label: m.short || m.label })) }
        : { id: x.id, label: x.short || x.label, children: [] });
    },

    get isOpen() { return !root.hidden; },
    get current() { return root.hidden || !current ? null : current.id; },
    isShowing(tabId) { return !root.hidden && !!current && current.id === tabId; },

    /** Per-tab count; onBadges gets the sum of the visible tabs'. */
    setBadge(tabId, n) {
      const t = tabs.find(x => x.id === tabId);
      if (!t) return;
      t.badge = Math.max(0, n | 0);
      t.badgeEl.hidden = t.badge === 0;
      t.badgeEl.textContent = t.badge > 9 ? '9+' : String(t.badge);
      sumBadges();
    },

    /** A short fact shown beside a tab's name (icons allowed, '' hides it), so a page needs no header of its own. */
    setNote(tabId, text, title = '') {
      const t = tabs.find(x => x.id === tabId);
      if (!t) return;
      t.noteEl.hidden = !text;
      if (text) setIconText(t.noteEl, text);
      t.noteEl.title = title;
    },

    /** Re-evaluate every tab's `visible`; a shown tab that went away gives way to the first one. */
    refresh() {
      renderTabs();
      sumBadges();
      if (!root.hidden && current && !isVisible(current)) {
        const first = visibleTabs()[0];
        if (first) show(first); else api.close();
      }
    },
  };

  const closer = registerCloser(() => api.close(), () => !root.hidden);

  /* Keys: a tab's key toggles it, Esc closes */
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { api.close(); return; }
    if (app.screen !== 'game' || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey || e.repeat || Games.holdsKeys() || Games.ownsKey(e.code)) return;
    const k = e.key.toLowerCase();
    const t = tabs.find(x => x.key === k);
    if (t && (!opts.keyGuard || opts.keyGuard())) api.toggle(t.id);
  });

  return api;
}
