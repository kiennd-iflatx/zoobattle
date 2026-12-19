import { button } from './button.js';
import { listen, need, node, nodes, setAttr, setClass, setText, view } from './live.js';
import { watchHudStack } from './hud-stack.js';
import { panelRef } from './ref.js';

/**
 * Panel shell. kind "side" or "full" (data-kind). Header: optional back, title icon,
 * title, header actions, close. The body is the only scroller, with a bottom fade
 * when more is below. Pass main and side for a landscape split; `even` shares the width.
 * `head: false` = no header at all (a side panel closed by the button that opens it); `title` is then
 * only the aria-label. `fit: true` = a fitted box (data-fit="dock"): as tall as the content, width
 * --ui-panel-fit-w, cap --ui-panel-fit-h; a full panel is centred at --ui-panel-full-w.
 * `fit: 'content'` = data-fit="content". A side panel in portrait hangs from the top of the dock
 * (align-self start, height auto) and is never taller than min(100%, var(--ui-panel-content-h)).
 * A full panel with this fit stays centred and only as tall as its content. `under: 'line'` = the dock
 * hangs under the HUD quest line instead of under the HUD row.
 * One click listener reads data-act / data-id. destroy() releases the listener and the cue observers.
 * `center` is ignored: every header has the title at the left (after ‹ and the icon) and the actions at the right.
 * `flat` = a flat screen over the whole viewport (results that cover a stopped match, targets 27/28): no frame,
 * no screen margin; the content keeps the margin and the safe area itself. Usually with `head: false`.
 * `heading` = a node (such as word tabs) shown in the header in place of the title text (target 25); `title` is then
 * only the aria-label.
 * `hole` = the paper is not painted by the panel (wood frame and header band only, body without padding): the
 * feature paints its own paper around a see-through box, such as the wardrobe stage over the game's 3D figure (target 30).
 * `narrow` = a fitted full panel at the narrow modal width --ui-panel-narrow-w (start card, target 29).
 * `above` = a node (kit `floatPill`) the dock stacks over the panel, outside its frame (the dock reads it once, when it mounts the panel).
 * `closable: false` = no ✕ is built and no closeLabel is needed (a card that cannot be closed, such as the start card).
 * `plain` = no frame, no paper, no shadow: only the content shows, floating on the game (a loading strip shown
 * in place of a card before its content may show, target 29).
 */
export function panel(opt = {}) {
  const root = document.createElement('section');
  root.className = 'ui-panel';
  const head = document.createElement('header');
  head.className = 'ui-panel-head';
  const title = document.createElement('h2');
  title.className = 'ui-panel-title';
  const tools = document.createElement('div');
  tools.className = 'ui-panel-tools';
  const body = document.createElement('div');
  body.className = 'ui-panel-body';
  const foot = document.createElement('footer');
  foot.className = 'ui-panel-foot';
  root.append(head, body, foot);
  root.tools = tools;
  root.foot = foot;
  root.bodyEl = body;
  root.ref = (name) => panelRef(root, name);
  const unlisten = listen(root);

  const back = button({ kind: 'icon', glyph: '\u2039', className: 'ui-back', label: '\u2039' });
  const closer = button({ kind: 'icon', glyph: '\u2715', className: 'ui-x', label: '\u2715' });
  let iconEl = null;
  let headingEl = null;
  let split = null;
  let mainEl = null;
  let sideEl = null;

  const cue = document.createElement('div');
  cue.className = 'ui-scrollcue';
  cue.setAttribute('aria-hidden', 'true');
  body.append(cue);

  const obs = [];
  let raf = 0;
  let dead = false;
  const paintCue = () => {
    if (dead) return;
    const more = body.scrollHeight - body.scrollTop - body.clientHeight > 2;
    if (more !== body.classList.contains('is-more')) body.classList.toggle('is-more', more);
  };
  const scheduleCue = () => {
    if (dead || raf) return;
    const queue = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
    raf = queue(() => { raf = 0; paintCue(); });
  };
  body.addEventListener('scroll', scheduleCue, { passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(scheduleCue);
    ro.observe(body);
    obs.push(ro);
  }
  if (typeof MutationObserver !== 'undefined') {
    const mo = new MutationObserver(scheduleCue);
    mo.observe(body, { childList: true, subtree: true, characterData: true });
    obs.push(mo);
  }

  /* A header action with an icon keeps its words as the accessible name, so a narrow side panel can show the icon only. */
  function armHead(n) {
    if (!n || n.nodeType !== 1) return;
    const ico = n.querySelector('.ui-btn-ico');
    const lab = n.querySelector('.ui-btn-label');
    const words = lab && lab.textContent ? lab.textContent.replace(/\s+/g, ' ').trim() : '';
    const show = !!(ico && ico.childNodes.length && words);
    n.classList.toggle('has-ico', show);
    const prev = n.getAttribute('data-ico-words') || '';
    if (!show) {
      if (prev && n.getAttribute('aria-label') === prev) n.removeAttribute('aria-label');
      if (prev && n.getAttribute('title') === prev) n.removeAttribute('title');
      if (prev) n.removeAttribute('data-ico-words');
      return;
    }
    n.setAttribute('aria-label', words);
    if (!n.getAttribute('title') || n.getAttribute('title') === prev) n.setAttribute('title', words);
    if (prev !== words) n.setAttribute('data-ico-words', words);
  }

  function material(item, prev) {
    if (typeof item === 'string' || typeof item === 'number') {
      const text = String(item);
      if (prev && prev.nodeType === 3 && prev.data === text) return prev;
      return document.createTextNode(text);
    }
    return item && item.nodeType ? item : null;
  }

  function fill(parent, kids) {
    const have = [...parent.childNodes].filter((n) => n !== cue);
    const next = [];
    for (let i = 0; i < kids.length; i++) {
      const n = material(kids[i], have[i]);
      if (n) next.push(n);
    }
    const sameKids = have.length === next.length && next.every((n, i) => have[i] === n);
    if (sameKids) return;
    for (const n of have) n.remove();
    const before = parent === body ? cue : null;
    for (const n of next) parent.insertBefore(n, before);
  }

  const api = view(root, (d) => {
    if ((d.kind === 'side' || d.kind === 'full') && root.dataset.kind !== d.kind) root.dataset.kind = d.kind;
    if (d.edge) { if (root.dataset.edge !== d.edge) root.dataset.edge = d.edge; }
    else if (root.dataset.edge) delete root.dataset.edge;
    const fit = d.fit === 'content' ? 'content' : (d.fit ? 'dock' : null);
    setAttr(root, 'data-fit', fit);
    root._above = node(d.above) || null;
    setAttr(root, 'data-under', d.under || null);
    setAttr(root, 'data-flat', d.flat ? '' : null);
    setAttr(root, 'data-hole', d.hole ? '' : null);
    setAttr(root, 'data-narrow', d.narrow ? '' : null);
    setAttr(root, 'data-plain', d.plain ? '' : null);
    setAttr(root, 'data-ui', d.ui || null);
    const bare = d.head === false;
    if (head.hidden !== bare) head.hidden = bare;
    if (!d.title) need(null, 'title');
    const label = d.title || '';
    if (label) setAttr(root, 'aria-label', label);
    else setAttr(root, 'aria-label', null);
    setText(title, label);

    const parts = [];
    if (d.onBack) {
      if (!d.backLabel) need(null, 'backLabel');
      back.update({
        kind: 'icon', glyph: '\u2039', className: 'ui-back', label: d.backLabel || '',
        act: 'back', onClick: d.onBack,
      });
      parts.push(back.el);
    }
    if (d.titleIcon) {
      if (!iconEl) { iconEl = document.createElement('span'); iconEl.className = 'ui-panel-icon'; }
      const pic = d.titleIcon && d.titleIcon.nodeType ? d.titleIcon : null;
      if (pic) {
        if (iconEl.firstChild !== pic) iconEl.replaceChildren(pic);
      } else {
        let img = iconEl.querySelector('img');
        if (!img) { img = document.createElement('img'); img.alt = ''; iconEl.replaceChildren(img); }
        const src = String(d.titleIcon);
        if (img.getAttribute('src') !== src) img.src = src;
      }
      parts.push(iconEl);
    }
    const heading = node(d.heading);
    if (heading && heading.nodeType === 1) {
      if (!headingEl) { headingEl = document.createElement('div'); headingEl.className = 'ui-panel-heading'; }
      if (headingEl.firstChild !== heading || headingEl.childNodes.length !== 1) headingEl.replaceChildren(heading);
      parts.push(headingEl);
    } else parts.push(title);
    const actions = nodes(d.actions != null ? d.actions : d.tools);
    for (const n of actions) armHead(n);
    const sameTools = tools.childNodes.length === actions.length && actions.every((n, i) => tools.childNodes[i] === n);
    if (!sameTools) tools.replaceChildren(...actions);
    parts.push(tools);
    const shut = !bare && d.closable !== false;
    if (!d.closeLabel && shut) need(null, 'closeLabel');
    if (shut) closer.update({
      kind: 'icon',
      glyph: '\u2715',
      className: 'ui-x' + (d.closeClass ? ' ' + d.closeClass : ''),
      label: d.closeLabel || '',
      ui: d.closeUi || (d.ui ? d.ui + '-close' : null),
      act: 'close',
      onClick: d.onClose,
    });
    if (shut) parts.push(closer.el);
    const sameHead = head.childNodes.length === parts.length && parts.every((n, i) => head.childNodes[i] === n);
    if (!sameHead) head.replaceChildren(...parts);

    if (d.main != null || d.side != null) {
      if (!body.classList.contains('is-split')) body.classList.add('is-split');
      if (!split) {
        split = document.createElement('div');
        mainEl = document.createElement('div');
        mainEl.className = 'ui-main';
        sideEl = document.createElement('aside');
        sideEl.className = 'ui-side';
        split.append(mainEl, sideEl);
      }
      if (!split.classList.contains('ui-split')) split.classList.add('ui-split');
      setClass(split, 'is-even', !!d.even);
      fill(mainEl, nodes(d.main));
      fill(sideEl, nodes(d.side));
      fill(body, [split]);
    } else {
      if (body.classList.contains('is-split')) body.classList.remove('is-split');
      fill(body, nodes(d.body));
    }

    const footKids = nodes(d.foot);
    const sameFoot = foot.childNodes.length === footKids.length && footKids.every((n, i) => foot.childNodes[i] === n);
    if (!sameFoot) foot.replaceChildren(...footKids);
    const hideFoot = footKids.length === 0 && foot.childElementCount === 0;
    if (foot.hidden !== hideFoot) foot.hidden = hideFoot;
  });
  api.update(opt);
  scheduleCue();
  api.tools = tools;
  api.foot = foot;
  api.bodyEl = body;
  api.ref = root.ref;
  api.destroy = () => {
    if (dead) return;
    dead = true;
    if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
    raf = 0;
    body.removeEventListener('scroll', scheduleCue);
    for (const o of obs) o.disconnect();
    obs.length = 0;
    unlisten();
  };
  root._uiDestroy = api.destroy;
  return api;
}

/** Fixed slot a panel hangs in. kind and edge come from the panel. Clicks pass through the margin. */
export function dock(child, opt) {
  const initial = child && child.el ? { child, ...(opt || {}) } : { child, ...(opt || {}) };
  const el = document.createElement('div');
  el.className = 'ui-dock';
  watchHudStack();
  const unlisten = listen(el);
  let dead = false;
  const api = view(el, (d) => {
    setAttr(el, 'data-ui', d.ui || null);
    const inner = node(d.child);
    const kind = inner && inner.dataset ? inner.dataset.kind : '';
    if (kind) { if (el.dataset.kind !== kind) el.dataset.kind = kind; }
    const side = d.edge || (inner && inner.dataset && inner.dataset.edge) || '';
    if (side) { if (el.dataset.edge !== side) el.dataset.edge = side; }
    setAttr(el, 'data-under', d.under || (inner && inner.dataset && inner.dataset.under) || null);
    setAttr(el, 'data-flat', inner && inner.dataset && inner.dataset.flat != null ? '' : null);
    const above = inner && inner._above ? inner._above : null;
    setAttr(el, 'data-above', above ? '' : null);
    const want = above ? [above, inner] : [inner];
    if (inner && (el.childNodes.length !== want.length || want.some((n, i) => el.childNodes[i] !== n))) el.replaceChildren(...want);
  });
  api.update(initial);
  api.destroy = () => {
    if (dead) return;
    dead = true;
    unlisten();
    const inner = el.lastElementChild;
    const viewApi = inner && inner._uiDestroy;
    if (viewApi) viewApi();
  };
  return api;
}
