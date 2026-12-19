import { row as buildRow } from './widgets.js';
import { el } from './dom.js';
import { need, setAttr, setClass, setText, setUi, view } from './live.js';

function rowData(r) {
  return {
    id: r.id,
    ui: r.ui,
    avatar: r.avatar,
    title: r.title || r.name || '',
    sub: r.sub || r.meta || '',
    actions: r.actions || (r.action ? [r.action] : []),
    busy: r.busy,
    pending: r.pending,
    poor: r.poor,
    locked: r.locked,
    reason: r.reason || r.lockText,
  };
}

/** A screen's own pill: the shared look, then the screen class. */
export function pillEl(tag, cls, text) {
  const n = el(tag, 'ui-pill', text);
  if (cls) cls.split(/\s+/).forEach((c) => { if (c) n.classList.add(c); });
  return n;
}

const ROW = { card: 'ui-rowcard', line: 'ui-rowline', wrap: 'ui-hrow' };

/** A screen's own row: the shared look (kind: card, line, wrap; two may be joined), then the screen class. */
export function rowEl(kind, tag, cls, text) {
  const n = el(tag, kind.split(' ').map((k) => ROW[k]).join(' '), text);
  if (cls) cls.split(/\s+/).forEach((c) => { if (c) n.classList.add(c); });
  return n;
}

/** rows: { id, title, sub, avatar, actions } or the older { name, meta, action }. An empty list shows emptyText. */
export function list(rows, emptyText) {
  const initial = Array.isArray(rows) || rows == null
    ? { rows: rows || [], emptyText }
    : rows;
  const el = document.createElement('div');
  el.className = 'ui-list';
  el.setAttribute('role', 'list');
  const empty = document.createElement('p');
  empty.className = 'ui-list-empty';
  const byId = new Map();
  const api = view(el, (data) => {
    setUi(el, data);
    setClass(el, 'is-busy', !!(data.busy || data.pending));
    setAttr(el, 'aria-busy', data.busy || data.pending ? 'true' : null);
    const items = data.rows || [];
    const text = data.emptyText == null || data.emptyText === '' ? need(null, 'emptyText') : data.emptyText;
    if (!items.length) {
      setText(empty, text);
      if (el.childNodes.length !== 1 || el.firstChild !== empty) {
        el.replaceChildren(empty);
        byId.clear();
      }
      return;
    }
    if (empty.parentNode) empty.remove();
    const seen = new Set();
    items.forEach((r, i) => {
      const d = rowData(r || {});
      const id = d.id != null ? String(d.id) : '#' + i;
      seen.add(id);
      let viewRow = byId.get(id);
      if (!viewRow) { viewRow = buildRow(d); byId.set(id, viewRow); }
      else viewRow.update(d);
      const child = viewRow.el;
      if (el.children[i] !== child) el.insertBefore(child, el.children[i] || null);
    });
    for (const [id, viewRow] of byId) {
      if (!seen.has(id)) { viewRow.el.remove(); byId.delete(id); }
    }
  });
  api.update(initial);
  return api;
}
