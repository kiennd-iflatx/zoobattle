/** Pieces every screen assembles. Text and callbacks come from the caller. */
import { el } from './dom.js';
import { lockmark } from './kit.js';
import { arm, blocked, node, nodes, setAttr, setClass, setDisabled, setOwn, setText, setUi, shownNumber, view } from './live.js';

function pct(value, max) {
  const m = Number(max) || 1;
  return Math.max(0, Math.min(1, Number(value) / m));
}

function scale(el, value) {
  const next = 'scaleX(' + value + ')';
  if (el.style.transform !== next) el.style.transform = next;
}

/** Progress fill. value / max, drawn with a scale so it never animates layout. */
export function bar(data = {}) {
  const el = document.createElement('div');
  el.className = 'ui-bar';
  el.setAttribute('role', 'progressbar');
  el.setAttribute('aria-valuemin', '0');
  const fill = document.createElement('span');
  fill.className = 'ui-bar-fill';
  el.append(fill);
  const api = view(el, (d) => {
    setUi(el, d);
    const max = d.max == null ? 1 : d.max;
    setAttr(el, 'aria-valuemax', max);
    setAttr(el, 'aria-valuenow', d.value ?? 0);
    setAttr(el, 'aria-label', d.label || null);
    scale(fill, pct(d.value, max));
  });
  api.update(data);
  api.setValue = (v, m) => api.update({ ...data, value: v, max: m == null ? data.max : m });
  return api;
}

/**
 * Countdown on a card: [clock icon] [framed track + fill] [seconds left]. value is 0..1 remaining.
 * `drain` (ms, optional): the fill runs down from `value` to 0 in that time, linearly, by the browser's animation
 * (no timer, no DOM write per frame); a new value or drain restarts it. destroy() stops it.
 * `seconds` (optional) = the same in seconds (drain wins when both are given).
 * With a drain the seconds label counts down on its own: a registered integer property (--ui-tb-s) is animated
 * and CSS prints it with counter(). Browsers without @property get no label.
 * `icon` (default true): the clock before the track; false drops it, or give a node / function returning one.
 * `text` (optional) = the remaining time as caller text ("0:42"), drawn on the track.
 */
const CAN_COUNT = typeof CSS !== 'undefined' && typeof CSS.registerProperty === 'function';
export function timebar(data = {}) {
  const initial = typeof data === 'number' ? { value: data } : data;
  const el = document.createElement('div');
  el.className = 'ui-timebar';
  el.setAttribute('role', 'progressbar');
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', '1');
  const track = document.createElement('span');
  track.className = 'ui-timebar-track';
  const fill = document.createElement('span');
  fill.className = 'ui-timebar-fill';
  track.append(fill);
  const ico = document.createElement('span');
  ico.className = 'ui-timebar-ico';
  const sec = document.createElement('span');
  sec.className = 'ui-timebar-sec';
  sec.setAttribute('aria-hidden', 'true');
  el.append(track);
  const clock = document.createElement('span');
  clock.className = 'ui-timebar-text';
  let run = null;
  let iconKey = null;
  const stop = () => { if (run) { run.forEach((a) => a.cancel()); run = null; } };
  const api = view(el, (d) => {
    setUi(el, d);
    setClass(el, 'has-text', !!d.text);
    if (d.text) { setText(clock, d.text); if (clock.parentNode !== track) track.append(clock); }
    else if (clock.parentNode) clock.remove();
    const want = d.icon === undefined ? true : d.icon;
    if (want !== iconKey) {
      iconKey = want;
      const pic = typeof want === 'function' ? want() : want && want.nodeType === 1 ? want : null;
      if (pic) ico.replaceChildren(pic);
      else if (want) { const img = document.createElement('img'); img.className = 'pix'; img.alt = ''; ico.replaceChildren(img); import('../ui-packs/loader.js').then((m) => { img.src = m.iconUrl('clock'); }).catch(() => {}); }
      else ico.replaceChildren();
    }
    if (want && ico.parentNode !== el) el.prepend(ico);
    else if (!want && ico.parentNode) ico.remove();
    setAttr(el, 'aria-valuenow', d.value ?? 1);
    setAttr(el, 'aria-label', d.label || null);
    const v = pct(d.value ?? 1, 1);
    scale(fill, v);
    stop();
    const ms = Number(d.drain) > 0 ? Number(d.drain) : Number(d.seconds) * 1000;
    const runs = ms > 0 && v > 0 && typeof fill.animate === 'function';
    const counts = runs && CAN_COUNT && !d.text;
    setClass(el, 'has-sec', counts);
    if (counts && sec.parentNode !== el) el.append(sec);
    else if (!counts && sec.parentNode) sec.remove();
    if (runs) {
      run = [fill.animate([{ transform: 'scaleX(' + v + ')' }, { transform: 'scaleX(0)' }], { duration: ms, easing: 'linear', fill: 'forwards' })];
      if (counts) {
        const s = Math.ceil(ms / 1000);
        el.style.setProperty('--ui-tb-s', String(s));
        run.push(el.animate([{ '--ui-tb-s': s }, { '--ui-tb-s': 0 }], { duration: ms, easing: 'linear', fill: 'forwards' }));
      }
    }
  });
  api.update(initial);
  api.setValue = (v) => api.update({ value: v });
  api.destroy = stop;
  return api;
}

/** Corner count such as x25. `text` is already formatted. */
export function count(data = {}) {
  const initial = typeof data === 'string' ? { text: data } : data;
  const el = document.createElement('span');
  el.className = 'ui-count';
  const api = view(el, (d) => { setUi(el, d); setText(el, shownNumber(d.text, 'text')); });
  api.update(initial);
  return api;
}

/**
 * The player's coins line in a panel header ("Coins: 120", target 15): a label-sized, bold line with an optional coin
 * picture node. `text` is the whole line, already formatted by the caller. It is plain text on the band, not a pill.
 */
export function purse(data = {}) {
  const initial = typeof data === 'string' ? { text: data } : data;
  const el = document.createElement('span');
  el.className = 'ui-purse';
  const mark = document.createElement('span');
  mark.className = 'ui-purse-ico';
  const text = document.createElement('span');
  text.className = 'ui-purse-text';
  el.append(text);
  let shown = null;
  const api = view(el, (d) => {
    setUi(el, d);
    setText(text, shownNumber(d.text, 'text'));
    const pic = node(d.icon);
    if (pic) { if (shown !== pic) { mark.replaceChildren(pic); shown = pic; } if (mark.parentNode !== el) el.prepend(mark); }
    else if (mark.parentNode) { mark.remove(); shown = null; }
  });
  api.update(initial);
  return api;
}

/**
 * A pill that floats ABOVE a panel (target 23: "Bản đồ săn" over the Hunt panel): a light plank at HUD level with a
 * picture, a label and an optional small line. Give it to `panel({ above })`; the dock then stacks it over the panel.
 * `icon` / `pic` nodes · `label` · `sub` text · `act` / `onClick` make it a button (data-ui from `ui`). Use the hidden
 * attribute to hide it.
 */
export function floatPill(data = {}) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'ui-floatpill';
  const pic = document.createElement('span');
  pic.className = 'ui-floatpill-pic';
  const text = document.createElement('span');
  text.className = 'ui-floatpill-text';
  const label = document.createElement('span');
  label.className = 'ui-floatpill-label';
  const sub = document.createElement('span');
  sub.className = 'ui-floatpill-sub';
  const ico = document.createElement('span');
  ico.className = 'ui-floatpill-ico';
  text.append(label, sub);
  el.append(pic, text, ico);
  let picNode = null;
  let icoNode = null;
  const api = view(el, (d) => {
    setUi(el, d);
    setText(label, d.label || '');
    setText(sub, d.sub || '');
    setClass(el, 'has-sub', !!d.sub);
    const pn = node(d.pic);
    if (pn) { if (picNode !== pn) { pic.replaceChildren(pn); picNode = pn; } } else if (picNode) { pic.replaceChildren(); picNode = null; }
    const inn = node(d.icon);
    if (inn) { if (icoNode !== inn) { ico.replaceChildren(inn); icoNode = inn; } } else if (icoNode) { ico.replaceChildren(); icoNode = null; }
    setAttr(el, 'aria-label', d.ariaLabel || null);
    setDisabled(el, !!d.disabled);
    arm(el, d, d.onClick ? () => { const live = api.bag.data || {}; if (!blocked(live) && live.onClick) live.onClick(live.id); } : null);
  });
  api.update(data);
  return api;
}

/** Red notice dot. */
export function dot(data = {}) {
  const el = document.createElement('span');
  el.className = 'ui-dot';
  const api = view(el, (d) => {
    setUi(el, d);
    if (d.label) { setAttr(el, 'aria-label', d.label); setAttr(el, 'aria-hidden', null); }
    else { setAttr(el, 'aria-label', null); setAttr(el, 'aria-hidden', 'true'); }
  });
  api.update(data);
  return api;
}

/** A screen's own face: the shared look, then the screen class. The screen appends the children. */
export function avatarEl(tag, cls, text) {
  const n = el(tag, 'ui-avatar', text);
  if (cls) cls.split(/\s+/).forEach((c) => { if (c) n.classList.add(c); });
  return n;
}

/** Face in a wood frame. src is an image, otherwise `text` is the mark. */
export function avatar(data = {}) {
  const el = document.createElement('span');
  el.className = 'ui-avatar';
  const img = document.createElement('img');
  img.alt = '';
  let shown = '';
  const api = view(el, (d) => {
    setUi(el, d);
    setAttr(el, 'aria-label', d.label || null);
    if (d.src) {
      if (img.getAttribute('src') !== d.src) img.src = d.src;
      if (img.parentNode !== el) el.replaceChildren(img);
      shown = 'img';
    } else if (shown !== 'text') {
      shown = 'text';
      setText(el, d.text || (d.label ? String(d.label).slice(0, 1) : ''));
    } else setText(el, d.text || (d.label ? String(d.label).slice(0, 1) : ''));
  });
  api.update(data);
  return api;
}

/** Bold section title inside a panel. `info` is an optional node beside the title. */
export function section(data = {}) {
  const el = document.createElement('section');
  el.className = 'ui-section';
  const head = document.createElement('div');
  head.className = 'ui-section-head';
  const h = document.createElement('h3');
  h.className = 'ui-section-title';
  head.append(h);
  const box = document.createElement('div');
  box.className = 'ui-section-body';
  el.append(head, box);
  let infoNode = null;
  const api = view(el, (d) => {
    setUi(el, d);
    setText(h, d.title || '');
    const mark = node(d.info);
    if (mark) {
      if (infoNode !== mark) { if (infoNode) infoNode.remove(); head.append(mark); infoNode = mark; }
    } else if (infoNode) { infoNode.remove(); infoNode = null; }
    const kids = nodes(d.body);
    const sameKids = box.childNodes.length === kids.length && kids.every((n, i) => box.childNodes[i] === n);
    if (!sameKids) box.replaceChildren(...kids);
  });
  api.update(data);
  return api;
}

/**
 * Settings-style line: label, control, optional help node. `fill` = the control takes the shared control column
 * (every strip in a list starts at the same x). Built once; the controls inside update themselves.
 */
export function line({ label, control, help, fill, ui, className } = {}) {
  const row = el('div', 'ui-line');
  if (className) row.classList.add(className);
  if (ui) row.dataset.ui = ui;
  const slot = el('span', 'ui-line-ctrl');
  if (fill) slot.classList.add('is-fill');
  slot.append(node(control));
  row.append(el('span', 'ui-line-label', label), slot);
  if (help) row.append(node(help));
  return row;
}

/** Sections stacked in one column with a thin rule between them (settings-like screens). */
export function groups(parts) {
  const box = el('div', 'ui-groups');
  box.append(...nodes(parts));
  return box;
}

/**
 * List row: avatar, title, sub, actions.
 * Actions wrap under the text when the row is narrow.
 */
export function row(data = {}) {
  const el = document.createElement('div');
  el.className = 'ui-row';
  el.setAttribute('role', 'listitem');
  const slot = document.createElement('div');
  slot.className = 'ui-row-avatar';
  const text = document.createElement('div');
  text.className = 'ui-row-text';
  const name = document.createElement('span');
  name.className = 'ui-row-name';
  text.append(name);
  const sub = document.createElement('span');
  sub.className = 'ui-row-sub';
  const bar = document.createElement('div');
  bar.className = 'ui-row-actions';
  let faceNode = null;
  let subOn = false;
  let actsOn = false;
  const lock = lockmark({});
  let lockOn = false;
  const api = view(el, (d) => {
    setUi(el, d);
    setClass(el, 'is-busy', !!(d.busy || d.pending));
    setClass(el, 'is-poor', !!d.poor);
    setClass(el, 'is-locked', !!d.locked);
    setAttr(el, 'aria-busy', d.busy || d.pending ? 'true' : null);
    setAttr(el, 'title', d.locked ? (d.reason || d.lockText || null) : null);
    const face = node(d.avatar);
    setClass(el, 'has-avatar', !!face);
    if (d.id != null) setAttr(el, 'data-id', d.id);
    if (face) {
      if (faceNode !== face) { slot.replaceChildren(face); faceNode = face; }
      if (slot.parentNode !== el) el.insertBefore(slot, el.firstChild);
    } else if (slot.parentNode) { slot.remove(); faceNode = null; }
    setText(name, d.title || '');
    if (d.sub) {
      setText(sub, d.sub);
      if (!subOn) { text.append(sub); subOn = true; }
    } else if (subOn) { sub.remove(); subOn = false; }
    const why = d.locked ? (d.reason || d.lockText || '') : '';
    if (why) { lock.update({ text: why }); if (!lockOn) { text.append(lock.el); lockOn = true; } }
    else if (lockOn) { lock.el.remove(); lockOn = false; }
    if (text.parentNode !== el) el.append(text);
    const acts = nodes(d.actions);
    if (acts.length) {
      const sameKids = bar.childNodes.length === acts.length && acts.every((n, i) => bar.childNodes[i] === n);
      if (!sameKids) bar.replaceChildren(...acts);
      if (!actsOn) { el.append(bar); actsOn = true; }
    } else if (actsOn) { bar.remove(); actsOn = false; }
  });
  api.update(data);
  return api;
}

/**
 * Cost button. `amount` is always drawn on the button.
 * have < cost (cost defaults to a numeric amount) dims it, blocks the click,
 * and shows `short` (the caller's "short by" line) under the price.
 * `icon` (a node, e.g. the 12x12 coin) sits before the amount; `ariaLabel` names the button.
 */
export function price(data = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  const inner = document.createElement('span');
  inner.className = 'ui-btn-in';
  const main = document.createElement('span');
  main.className = 'ui-price-amt';
  const top = document.createElement('span');
  top.className = 'ui-price-top';
  const line = document.createElement('small');
  line.className = 'ui-price-short';
  inner.append(main);
  btn.append(inner);
  let shortOn = false;
  let icoNode = null;
  let own = [];
  const api = view(btn, (d) => {
    const mark = node(d.icon);
    if (mark && mark.nodeType) {
      if (icoNode !== mark || main.parentNode !== top) { top.replaceChildren(mark, main); icoNode = mark; }
      if (top.parentNode !== inner) inner.insertBefore(top, inner.firstChild);
    } else if (top.parentNode) {
      inner.insertBefore(main, top);
      top.remove();
      top.replaceChildren();
      icoNode = null;
    }
    setAttr(btn, 'aria-label', d.ariaLabel || null);
    const shown = shownNumber(d.amount, 'amount');
    const priceN = Number(d.cost != null ? d.cost : d.amount);
    const haveN = Number(d.have);
    const poor = d.poor || (Number.isFinite(priceN) && Number.isFinite(haveN) && haveN < priceN);
    const stop = blocked({ ...d, poor });
    own = setOwn(btn, own, ['ui-btn', 'ui-btn-primary', 'ui-price', poor ? 'is-poor' : '', d.busy ? 'is-busy' : '', d.pending ? 'is-pending' : '']);
    setDisabled(btn, stop);
    setText(main, shown);
    if (poor && d.short) {
      setText(line, d.short);
      if (!shortOn) { inner.append(line); shortOn = true; }
    } else if (shortOn) { line.remove(); shortOn = false; }
    arm(btn, { ...d, act: d.act || 'buy' }, () => {
      const live = api.bag.data || {};
      const liveN = Number(live.cost != null ? live.cost : live.amount);
      const liveHave = Number(live.have);
      const livePoor = live.poor || (Number.isFinite(liveN) && Number.isFinite(liveHave) && liveHave < liveN);
      if (blocked({ ...live, poor: livePoor })) return;
      if (live.onBuy) live.onBuy();
    });
  });
  api.update(data);
  return api;
}

function badgeNode(badge) {
  return node(badge);
}

/**
 * Square icon button with a label under it. The picture is the wood frame.
 * `icon` = a picture node from the caller (a pack icon from icon(name)) in place of `src`; it is the whole face.
 * `bare` = no caption under the face (HUD row, contract 01): the label is only the aria-label and the hover title.
 */
export function iconbtn(data = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ui-iconbtn';
  const faceBox = document.createElement('span');
  faceBox.className = 'ui-iconbtn-face';
  const img = document.createElement('img');
  img.alt = '';
  const cap = document.createElement('span');
  cap.className = 'ui-iconbtn-label';
  b.append(faceBox, cap);
  let imgOn = false;
  let picNode = null;
  let badge = null;
  const api = view(b, (d) => {
    setClass(b, 'is-pressed', !!d.pressed);
    setClass(b, 'is-busy', !!d.busy);
    setClass(b, 'is-pending', !!d.pending);
    setClass(b, 'is-poor', !!d.poor);
    setClass(b, 'is-locked', !!d.locked);
    setDisabled(b, blocked(d));
    setAttr(b, 'aria-pressed', d.pressed ? 'true' : 'false');
    setAttr(b, 'aria-label', d.label || null);
    setAttr(b, 'title', d.locked ? (d.reason || d.lockText || null) : (d.bare ? d.label || null : null));
    const pic = node(d.icon);
    const withPic = !!(pic && pic.nodeType === 1);
    setClass(b, 'is-pic', withPic);
    setClass(b, 'is-bare', !!d.bare);
    if (withPic) {
      if (imgOn) { img.remove(); imgOn = false; }
      if (picNode !== pic) { if (picNode) picNode.remove(); faceBox.insertBefore(pic, faceBox.firstChild); picNode = pic; }
    } else {
      if (picNode) { picNode.remove(); picNode = null; }
      if (d.src) {
        if (img.getAttribute('src') !== d.src) img.src = d.src;
        if (!imgOn) { faceBox.insertBefore(img, faceBox.firstChild); imgOn = true; }
      } else if (imgOn) { img.remove(); imgOn = false; }
    }
    const mark = badgeNode(d.badge);
    if (mark) {
      if (badge !== mark) { if (badge) badge.remove(); faceBox.append(mark); badge = mark; }
    } else if (badge) { badge.remove(); badge = null; }
    if (d.bare) { if (cap.parentNode) cap.remove(); } else if (cap.parentNode !== b) b.append(cap);
    setText(cap, d.bare ? '' : d.label || '');
    arm(b, { ...d, act: d.act || 'icon' }, () => {
      const live = api.bag.data || {};
      if (blocked(live)) return;
      if (live.onClick) live.onClick();
    });
  });
  api.update(data);
  return api;
}

/**
 * Big round action. size 'lg' is the hunt button. States: normal, pressed, disabled.
 * The picture sits in a round face (ui-roundbtn-face): `src` = an image url, or `icon` = a picture node from the
 * caller (wins over src). `dim` = the faded look of disabled, but the button still takes taps (a throw with an
 * empty bag still answers). `title` = a hover hint (a locked button shows its reason instead).
 */
export function roundbtn(data = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  const faceBox = document.createElement('span');
  faceBox.className = 'ui-roundbtn-face';
  faceBox.setAttribute('aria-hidden', 'true');
  b.append(faceBox);
  const img = document.createElement('img');
  img.alt = '';
  let pic = null;
  let badge = null;
  let own = [];
  const api = view(b, (d) => {
    own = setOwn(b, own, ['ui-roundbtn', d.size === 'lg' ? 'is-lg' : '', d.pressed ? 'is-pressed' : '', d.busy ? 'is-busy' : '', d.pending ? 'is-pending' : '', d.poor ? 'is-poor' : '', d.locked ? 'is-locked' : '', d.dim ? 'is-dim' : '']);
    setDisabled(b, blocked(d));
    setAttr(b, 'aria-pressed', d.pressed ? 'true' : 'false');
    setAttr(b, 'aria-label', d.label || null);
    setAttr(b, 'title', d.locked ? (d.reason || d.lockText || null) : (d.title || null));
    const given = node(d.icon);
    let want = null;
    if (given && given.nodeType === 1) want = given;
    else if (d.src) {
      if (img.getAttribute('src') !== d.src) img.src = d.src;
      want = img;
    }
    if (want !== pic) {
      if (want) faceBox.replaceChildren(want);
      else faceBox.replaceChildren();
      pic = want;
    }
    const mark = badgeNode(d.badge);
    if (mark) {
      if (badge !== mark) { if (badge) badge.remove(); b.append(mark); badge = mark; }
    } else if (badge) { badge.remove(); badge = null; }
    arm(b, { ...d, act: d.act || 'round' }, () => {
      const live = api.bag.data || {};
      if (blocked(live)) return;
      if (live.onClick) live.onClick();
    });
  });
  api.update(data);
  return api;
}

/** Put text parts (strings and nodes, such as a pixel icon inside the words) in a box; same parts = no DOM write. */
function fillParts(box, parts) {
  const have = [...box.childNodes];
  const next = [];
  for (const x of parts) {
    if (x == null || x === '' || x === false) continue;
    const n = node(x);
    if (n && n.nodeType) { next.push(n); continue; }
    const s = String(x);
    const prev = have[next.length];
    next.push(prev && prev.nodeType === 3 && prev.data === s ? prev : document.createTextNode(s));
  }
  if (have.length === next.length && next.every((n, i) => have[i] === n)) return;
  box.replaceChildren(...next);
}

/**
 * One notice line (never a button). `icon` = a glyph string or a picture node (a pixel icon from the caller) in the
 * box on the left; no icon = no box. `text` = a string, or an array of strings and nodes (a pixel icon inside the
 * words). `raw` = text a player typed, appended as plain text after `text`. `badge` = a short caller-formatted mark
 * at the end that never wraps (a repeat count such as "×3"); empty = hidden. `leaving` = fades out (is-leaving);
 * false again = back. Text wraps up to --ui-notice-lines lines, then ellipsis.
 * Stacks of more than two are the caller's job; noticeStack caps at two.
 */
export function notice(data = {}) {
  const el = document.createElement('div');
  el.className = 'ui-notice';
  const mark = document.createElement('span');
  mark.className = 'ui-notice-icon';
  mark.setAttribute('aria-hidden', 'true');
  const line = document.createElement('span');
  line.className = 'ui-notice-text';
  const badge = document.createElement('span');
  badge.className = 'ui-notice-count';
  el.append(line);
  let iconOn = false;
  let badgeOn = false;
  const api = view(el, (d) => {
    setUi(el, d);
    const pic = node(d.icon);
    if (pic && pic.nodeType) {
      if (mark.firstChild !== pic || mark.childNodes.length !== 1) mark.replaceChildren(pic);
    } else if (d.icon) setText(mark, d.icon);
    if (d.icon) {
      if (!iconOn) { el.insertBefore(mark, line); iconOn = true; }
    } else if (iconOn) { mark.remove(); iconOn = false; }
    const parts = Array.isArray(d.text) ? d.text.slice() : [d.text || ''];
    if (d.raw) parts.push(String(d.raw));
    if (parts.every((x) => x == null || typeof x === 'string' || typeof x === 'number')) setText(line, parts.join(''));
    else fillParts(line, parts);
    const mark2 = d.badge == null ? '' : String(d.badge);
    if (mark2) {
      setText(badge, mark2);
      if (!badgeOn) { el.append(badge); badgeOn = true; }
    } else if (badgeOn) { badge.remove(); badgeOn = false; }
    setClass(el, 'is-leaving', !!d.leaving);
  });
  api.update(data);
  return api;
}

/**
 * The notice column: at most two lines, oldest on top, keyed by `id` (a line keeps its node, so its entrance does
 * not replay). A polite live region that never takes a tap. `under: 'line'` = fixed under the HUD quest line
 * (top-left), above panels and cards.
 */
export function noticeStack(items) {
  const initial = Array.isArray(items) ? { items } : (items || { items: [] });
  const el = document.createElement('div');
  el.className = 'ui-notices';
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('role', 'status');
  const rows = new Map();
  const api = view(el, (data) => {
    setUi(el, data);
    setAttr(el, 'data-under', data.under || null);
    const list = (data.items || []).slice(0, 2);
    const ids = list.map((it, i) => (it && it.id != null ? String(it.id) : '#' + i));
    const seen = new Set(ids);
    /* drop the old lines first, so the lines that stay are never moved (a moved node would replay its entrance) */
    for (const [id, viewRow] of rows) {
      if (!seen.has(id)) { viewRow.el.remove(); rows.delete(id); }
    }
    list.forEach((it, i) => {
      const id = ids[i];
      let viewRow = rows.get(id);
      if (!viewRow) { viewRow = notice(it || {}); rows.set(id, viewRow); }
      else viewRow.update(it || {});
      const child = viewRow.el;
      if (el.children[i] !== child) el.insertBefore(child, el.children[i] || null);
    });
  });
  api.update(initial);
  return api;
}
