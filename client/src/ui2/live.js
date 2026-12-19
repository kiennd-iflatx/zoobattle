/** DOM writes for ui2 builders. update() skips the render when the comparable data did not change. */
import { tapSound } from '../audio/ui-tap.js';

const ACTS = new WeakMap();
const ROOTS = new WeakSet();

function dev() {
  return typeof process === 'undefined' || !process.env || process.env.NODE_ENV !== 'production';
}

/** Caller text is required. Empty in production; a dev warning when it is missing. */
export function need(value, slot) {
  if (value == null || value === '') {
    if (dev()) console.warn('[ui]', 'missing', slot);
    return '';
  }
  return String(value);
}

/** A number on screen must already be formatted by the caller. */
export function shownNumber(value, slot) {
  if (typeof value === 'number') {
    if (dev()) console.warn('[ui]', 'unformatted', slot);
    return String(value);
  }
  if (value == null || value === '') return '';
  return String(value);
}

export function blocked(data) {
  return !!(data && (data.locked || data.disabled || data.poor || data.pending || data.busy));
}

export function node(v) {
  if (v && v.el && v.el.nodeType === 1 && typeof v.update === 'function') return v.el;
  return v;
}

export function nodes(v) {
  if (v == null) return [];
  const list = Array.isArray(v) ? v : [v];
  const out = [];
  for (const item of list) {
    const n = node(item);
    if (n) out.push(n);
  }
  return out;
}

export function setText(el, value) {
  const v = value == null ? '' : String(value);
  if (el.textContent !== v) el.textContent = v;
}

export function setAttr(el, name, value) {
  if (value == null || value === false) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
    return;
  }
  const v = String(value);
  if (el.getAttribute(name) !== v) el.setAttribute(name, v);
}

export function setClass(el, token, on) {
  const has = el.classList.contains(token);
  if (on && !has) el.classList.add(token);
  else if (!on && has) el.classList.remove(token);
}

/** Toggle only the classes this builder owns. Classes it did not add stay. */
export function setOwn(el, prev, next) {
  const want = new Set();
  const list = [];
  for (const c of next) {
    if (!c || want.has(c)) continue;
    want.add(c);
    list.push(c);
  }
  for (const c of prev) if (!want.has(c)) setClass(el, c, false);
  for (const c of list) setClass(el, c, true);
  return list;
}

export function setDisabled(el, on) {
  const next = !!on;
  if (el.disabled !== next) el.disabled = next;
}

export function setClassName(el, value) {
  if (el.className !== value) el.className = value;
}

export function setUi(el, data) {
  setAttr(el, 'data-ui', data && data.ui ? data.ui : null);
}

/** Remember which function a data-act click should call. data-ui is set or cleared. */
export function arm(el, data, fn) {
  const act = data && data.act;
  const id = data && data.id;
  if (act) setAttr(el, 'data-act', act);
  else if (fn) setAttr(el, 'data-act', 'go');
  else setAttr(el, 'data-act', null);
  if (id != null && id !== '') setAttr(el, 'data-id', id);
  else setAttr(el, 'data-id', null);
  setUi(el, data);
  if (fn) ACTS.set(el, fn);
  else ACTS.delete(el);
}

/**
 * One click listener for a root (panel, card, dock, anchor).
 * The nearest root handles the event, so a panel inside a dock is not clicked twice.
 * Returns a function that removes it.
 */
export function listen(root) {
  if (!root || ROOTS.has(root)) return () => {};
  ROOTS.add(root);
  const onClick = (e) => {
    const t = e.target;
    const hit = t && t.closest ? t.closest('[data-act]') : null;
    if (!hit || !root.contains(hit)) return;
    let owner = hit;
    while (owner && !ROOTS.has(owner)) owner = owner.parentElement;
    if (owner !== root) return;
    const fn = ACTS.get(hit);
    if (fn) tapSound(hit); // (a tile / card is no <button>: the kit gives its tap the sound of its kind)
    if (fn) fn(e, hit.getAttribute('data-act'), hit.getAttribute('data-id'));
  };
  root.addEventListener('click', onClick);
  return () => {
    root.removeEventListener('click', onClick);
    ROOTS.delete(root);
  };
}

export function snap(data) {
  if (data == null || typeof data !== 'object') return data;
  if (typeof data.nodeType === 'number') return data;
  if (Array.isArray(data)) return data.map(snap);
  const out = {};
  for (const k of Object.keys(data)) {
    const v = data[k];
    if (typeof v === 'function') continue;
    out[k] = snap(v);
  }
  return out;
}

export function same(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (typeof a.nodeType === 'number' || typeof b.nodeType === 'number') return false;
  const aa = Array.isArray(a);
  const bb = Array.isArray(b);
  if (aa !== bb) return false;
  if (aa) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
    return true;
  }
  const ak = Object.keys(a);
  if (ak.length !== Object.keys(b).length) return false;
  for (const k of ak) {
    if (!Object.prototype.hasOwnProperty.call(b, k) || !same(a[k], b[k])) return false;
  }
  return true;
}

/**
 * { el, update, bag }. render runs only when the comparable fields change.
 * bag.data is the latest object, callbacks included, refreshed on every update
 * even when render is skipped.
 */
export function view(el, render) {
  let last = null;
  let seen = false;
  const bag = { data: null };
  function update(data) {
    const src = data && typeof data === 'object' ? data : {};
    bag.data = src;
    const next = snap(src);
    if (seen && same(last, next)) return;
    last = next;
    seen = true;
    render(src);
  }
  return { el, update, bag };
}
