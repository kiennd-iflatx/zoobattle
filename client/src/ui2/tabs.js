import { el } from './dom.js';
import { arm, need, node, setAttr, setClass, setDisabled, setOwn, setText, setUi, view } from './live.js';
import { nextFrame } from '../game/frame-hooks.js';

function face() {
  const inner = document.createElement('span');
  inner.className = 'ui-btn-in';
  return inner;
}

/**
 * items: { id, label, selected, badge, dot, title }. onPick(id) when a tab is chosen.
 * `dot` = a small red notice dot on the tab's top-right corner. `title` = tooltip and accessible name when it
 * differs from the label (a long name). Row options: `even` = the tabs share the row's width equally;
 * `className` adds classes to the row (ui-tabs-folder = folder tabs); `toggle: true` = a row of on/off filters
 * (aria-pressed, items use `pressed`, none may be on; a tap on the pressed tab turns it off).
 * `body` (row option) = the content node under the row: it becomes the folder's content box (ui-tabs-body: the chosen
 * tab's paper, the panel rule as border, padding for the air); the row's rule is its top edge and the chosen tab opens
 * over it. Every folder row inside a panel body passes it; a heading row (ui-panel-heading) has none.
 * `meta` (item) = { text, icon? }: a second line under the name (region tab: stars + number; use className ui-tabs-region).
 * `icon` (item) = a picture node drawn above the tab's word (has-ico; target 30 wardrobe tabs). `bare` (item) = that
 * icon tab's word is hidden (is-bare) and becomes its accessible name and hint: the caller sets it when the word does
 * not fit the tab.
 */
export function tabs(items, opt) {
  const initial = Array.isArray(items) ? { items, ...(opt || {}) } : (items || {});
  const bar = document.createElement('div');
  bar.className = 'ui-tabs';
  bar.setAttribute('role', 'tablist');
  const buttons = new Map();
  let own = [];
  const api = view(bar, (data) => {
    setUi(bar, data);
    own = setOwn(bar, own, ['ui-tabs', data.even ? 'is-even' : '', ...String(data.className || '').split(/\s+/)]);
    const toggle = !!data.toggle;
    const boxed = data.body && data.body.nodeType === 1 ? data.body : null;
    if (bar._box !== boxed) { if (bar._box) bar._box.classList.remove('ui-tabs-body'); bar._box = boxed; }
    if (boxed) boxed.classList.add('ui-tabs-body');
    setClass(bar, 'has-body', !!boxed);
    setAttr(bar, 'role', toggle ? 'group' : 'tablist');
    const list = data.items || [];
    const seen = new Set();
    list.forEach((it, i) => {
      const id = it.id != null ? String(it.id) : '#' + i;
      seen.add(id);
      let b = buttons.get(id);
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'ui-tab';
        b.setAttribute('role', 'tab');
        b._face = face();
        b.append(b._face);
        buttons.set(id, b);
      }
      const off = !!(it.disabled || it.locked);
      const on = toggle ? !!it.pressed : !!it.selected;
      setAttr(b, 'data-id', it.id != null ? it.id : id);
      setUi(b, it);
      setAttr(b, 'role', toggle ? null : 'tab');
      setAttr(b, 'aria-selected', toggle ? null : (on ? 'true' : 'false'));
      setAttr(b, 'aria-pressed', toggle ? (on ? 'true' : 'false') : null);
      setDisabled(b, off);
      setClass(b, 'is-locked', !!it.locked);
      setClass(b, 'is-busy', !!(it.busy || it.pending));
      const long = it.title && it.title !== it.label ? it.title : null;
      const pic = node(it.icon);
      const withIco = !!(pic && pic.nodeType === 1);
      const hidden = withIco && it.bare ? it.label || null : null;
      setAttr(b, 'title', it.locked ? (it.reason || it.lockText || null) : long || hidden || it.label || null);
      setAttr(b, 'aria-label', long || hidden);
      if (it.locked && !it.reason && !it.lockText) need(null, 'reason');
      const focus = !off && (toggle || on) ? 0 : -1;
      if (b.tabIndex !== focus) b.tabIndex = focus;
      if (withIco) {
        if (!b._ico) {
          b._ico = document.createElement('span');
          b._ico.className = 'ui-tab-ico';
          b._ico.setAttribute('aria-hidden', 'true');
          b._word = document.createElement('span');
          b._word.className = 'ui-tab-label';
        }
        if (b._ico.firstChild !== pic || b._ico.childNodes.length !== 1) b._ico.replaceChildren(pic);
        setText(b._word, it.label || '');
        if (b._face.firstChild !== b._ico || b._face.childNodes.length !== 2) b._face.replaceChildren(b._ico, b._word);
      } else if (it.meta) {
        if (!b._name) {
          b._name = document.createElement('span');
          b._name.className = 'ui-tab-name';
          b._meta = document.createElement('span');
          b._meta.className = 'ui-tab-meta';
          b._metaIco = document.createElement('span');
          b._metaIco.className = 'ui-tab-meta-ico';
          b._metaText = document.createElement('span');
          b._metaText.className = 'ui-tab-meta-text';
        }
        setText(b._name, it.label || '');
        setText(b._metaText, it.meta.text || '');
        const mi = node(it.meta.icon);
        const parts = mi ? [b._metaIco, b._metaText] : [b._metaText];
        if (mi && b._metaIco.firstChild !== mi) b._metaIco.replaceChildren(mi);
        if (b._meta.childNodes.length !== parts.length || parts.some((q, k) => b._meta.childNodes[k] !== q)) b._meta.replaceChildren(...parts);
        if (b._face.childNodes.length !== 2 || b._face.firstChild !== b._name) b._face.replaceChildren(b._name, b._meta);
      } else {
        if ((b._ico && b._ico.parentNode) || (b._name && b._name.parentNode)) b._face.replaceChildren();
        setText(b._face, it.label || '');
      }
      setClass(b, 'has-meta', !!it.meta && !withIco);
      setClass(b, 'has-ico', withIco);
      setClass(b, 'is-bare', !!hidden);
      if (!b._badge) { b._badge = document.createElement('span'); b._badge.className = 'ui-count'; }
      if (it.badge != null && it.badge !== '') {
        setText(b._badge, it.badge);
        if (b._badge.parentNode !== b) b.append(b._badge);
      } else if (b._badge.parentNode) b._badge.remove();
      if (it.dot) {
        if (!b._dot) { b._dot = document.createElement('span'); b._dot.className = 'ui-dot'; b._dot.setAttribute('aria-hidden', 'true'); }
        if (b._dot.parentNode !== b) b.append(b._dot);
      } else if (b._dot && b._dot.parentNode) b._dot.remove();
      const picked = it.id;
      arm(b, { act: data.act || 'tab', id: it.id != null ? it.id : id, ui: it.ui }, () => {
        const live = api.bag.data || {};
        const row = (live.items || []).find((r, n) => String(r.id != null ? r.id : '#' + n) === id) || it;
        if (row.disabled || row.locked) return;
        const next = (live.items || []).map((r) => (live.toggle
          ? { ...r, pressed: String(r.id) === String(picked) ? !r.pressed : false }
          : { ...r, selected: String(r.id) === String(picked) }));
        api.update({ ...live, items: next });
        if (live.onPick) live.onPick(picked);
      });
      if (bar.children[i] !== b) bar.insertBefore(b, bar.children[i] || null);
    });
    for (const [id, b] of buttons) {
      if (!seen.has(id)) { b.remove(); buttons.delete(id); }
    }
  });
  api.update(initial);
  /* Folder tabs are never cut: first a smaller padding/font step when tight, then the row scrolls with the chosen tab in view. */
  if (typeof ResizeObserver === 'function') {
    let raf = 0;
    const fit = () => {
      raf = 0;
      if (!bar.classList.contains('ui-tabs-folder') || !bar.clientWidth) return;
      bar.classList.remove('is-tight');
      if (bar.scrollWidth > bar.clientWidth + 1) bar.classList.add('is-tight');
      const on = bar.querySelector('[aria-selected="true"], [aria-pressed="true"]');
      if (on && bar.scrollWidth > bar.clientWidth + 1) {
        bar.scrollLeft += on.getBoundingClientRect().left - bar.getBoundingClientRect().left;
      } else bar.scrollLeft = 0;
    };
    const queue = () => { if (!raf) raf = nextFrame(fit); };
    new ResizeObserver(queue).observe(bar);
    new MutationObserver(queue).observe(bar, { subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed'], childList: true });
  }
  return api;
}

/** A screen's own chip: the shared look, then the screen class. The screen appends the children. */
export function chipEl(tag, cls, text) {
  const n = el(tag, 'ui-paychip', text);
  if (cls) cls.split(/\s+/).forEach((c) => { if (c) n.classList.add(c); });
  return n;
}

/** A chip. button:false draws a status chip (coins) that is not a control. */
export function chip(label, opt) {
  const initial = label && typeof label === 'object' ? label : { label, ...(opt || {}) };
  const button = initial.button !== false;
  const el = document.createElement(button ? 'button' : 'span');
  if (button) el.type = 'button';
  el.className = 'ui-chip';
  const inner = face();
  el.append(inner);
  const api = view(el, (data) => {
    const isBtn = data.button !== false;
    setText(inner, data.label || '');
    setClass(el, 'is-busy', !!(data.busy || data.pending));
    setDisabled(el, isBtn && !!(data.disabled || data.locked || data.pending || data.busy));
    if (isBtn) {
      setAttr(el, 'aria-pressed', data.pressed ? 'true' : 'false');
      arm(el, { ...data, act: data.act || 'chip' }, () => {
        const live = api.bag.data || {};
        if (live.disabled || live.locked || live.pending || live.busy) return;
        const on = el.getAttribute('aria-pressed') !== 'true';
        api.update({ ...live, pressed: on });
        if (live.onClick) live.onClick(on);
      });
    } else arm(el, data, null);
  });
  api.update(initial);
  return api;
}
