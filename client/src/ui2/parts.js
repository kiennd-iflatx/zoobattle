/**
 * Parts the screens of batch 1 needed and the kit lacked: a live line, a progress row, a day strip, a rank row,
 * a face with marks, an even button group, a big code, a QR slot, a chat bubble, a scrolling chip row.
 * Every builder: data in, { el, update } out; text comes from the caller.
 */
import { avatar, bar } from './widgets.js';
import { node, nodes, setAttr, setClass, setText, setUi, shownNumber, view } from './live.js';

function div(cls, tag) {
  const n = document.createElement(tag || 'div');
  n.className = cls;
  return n;
}

/** Put `value` (a node or a builder) into `slot`; the slot is added to `host` only while there is one. Returns the node now shown. */
function fill(host, slot, shown, value, before) {
  const n = node(value);
  if (n) {
    if (shown !== n) { slot.replaceChildren(n); }
    if (slot.parentNode !== host) { if (before) host.insertBefore(slot, before); else host.append(slot); }
    return n;
  }
  if (slot.parentNode) slot.remove();
  return null;
}

/**
 * A line whose text changes (update) with an optional action node at its right end (a button).
 * `tone`: '' | 'ok' | 'bad' tints the text.
 */
export function liveLine(data = {}) {
  const initial = typeof data === 'string' ? { text: data } : data;
  const el = div('ui-liveline');
  const text = div('ui-liveline-text', 'p');
  const end = div('ui-liveline-act', 'span');
  el.append(text);
  let shown = null;
  let tone = '';
  const api = view(el, (d) => {
    setUi(el, d);
    setText(text, d.text || '');
    setAttr(el, 'role', 'status');
    const t = d.tone || '';
    if (t !== tone) { if (tone) setClass(el, 'is-' + tone, false); if (t) setClass(el, 'is-' + t, true); tone = t; }
    shown = fill(el, end, shown, d.action);
  });
  api.update(initial);
  return api;
}

/**
 * A progress row: optional picture, a title (and note, with an optional green `noteTail`) over a bar with its text on it ("3/5"), a node at the right
 * (a reward chip, a claim button, a tick). `state`: '' | 'ready' | 'done' | 'wait'.
 */
export function progress(data = {}) {
  const el = div('ui-progress');
  el.setAttribute('role', 'listitem');
  const ico = div('ui-progress-ico', 'span');
  const main = div('ui-progress-main');
  const title = div('ui-progress-title', 'p');
  const note = div('ui-progress-note', 'p');
  const noteText = div('', 'span');
  const noteTail = div('ui-progress-note-tail', 'span'); // `noteTail`: a green extra after the note ("13 h · -24%")
  note.append(noteText, noteTail);
  const meter = div('ui-meter');
  const num = div('ui-meter-text', 'span');
  const fillBar = bar({ value: 0, max: 1 });
  meter.append(fillBar.el, num);
  const end = div('ui-progress-end');
  main.append(title, meter);
  el.append(main);
  let icoNode = null;
  let endNode = null;
  let state = '';
  const api = view(el, (d) => {
    setUi(el, d);
    setText(title, d.title || '');
    if (d.note) { setText(noteText, d.note); setText(noteTail, d.noteTail ? ' · ' + d.noteTail : '');  if (note.parentNode !== main) main.append(note); } else if (note.parentNode) note.remove();
    const hasBar = d.max != null;
    if (hasBar) {
      fillBar.update({ value: d.value ?? 0, max: d.max, label: d.label || d.title || null });
      if (meter.parentNode !== main) main.insertBefore(meter, note.parentNode ? note : null);
    } else if (meter.parentNode) meter.remove();
    setText(num, shownNumber(d.text, 'text'));
    setClass(num, 'is-empty', !d.text);
    icoNode = fill(el, ico, icoNode, d.icon, main);
    endNode = fill(el, end, endNode, d.end);
    setClass(el, 'has-ico', !!icoNode);
    setClass(el, 'has-end', !!endNode);
    const s = d.state || '';
    if (s !== state) { if (state) setClass(el, 'is-' + state, false); if (s) setClass(el, 'is-' + s, true); state = s; }
  });
  api.update(data);
  return api;
}

/**
 * A strip of day cells. items: { id, label (the day), text (what it gives), icon (a node: tick, gift, coin; optional),
 * state: 'done' | 'today' | 'future' }.
 * The cells share the width equally, whatever the count.
 */
export function days(data = {}) {
  const initial = Array.isArray(data) ? { items: data } : data;
  const el = div('ui-days');
  el.setAttribute('role', 'list');
  const cells = [];
  const api = view(el, (d) => {
    setUi(el, d);
    const list = d.items || [];
    while (cells.length < list.length) {
      const c = div('ui-day');
      c.setAttribute('role', 'listitem');
      const n = div('ui-day-num', 'span');
      const v = div('ui-day-text', 'span');
      const g = div('ui-day-ico', 'span');
      c.append(n, v);
      cells.push({ c, n, v, g, shown: null, state: '' });
      el.append(c);
    }
    while (cells.length > list.length) cells.pop().c.remove();
    list.forEach((it, i) => {
      const cell = cells[i];
      setText(cell.n, it.label || '');
      setText(cell.v, shownNumber(it.text, 'text'));
      cell.shown = fill(cell.c, cell.g, cell.shown, it.icon, cell.v);
      const s = it.state || 'future';
      if (s !== cell.state) { if (cell.state) setClass(cell.c, 'is-' + cell.state, false); setClass(cell.c, 'is-' + s, true); cell.state = s; }
      setAttr(cell.c, 'aria-current', s === 'today' ? 'date' : null);
      setAttr(cell.c, 'data-id', it.id != null ? it.id : null);
    });
  });
  api.update(initial);
  return api;
}

/** One rank row: position, face (a node, optional), name, score (caller text). `me` lights the row. */
export function rankRow(data = {}) {
  const el = div('ui-rank');
  el.setAttribute('role', 'listitem');
  const pos = div('ui-rank-pos', 'span');
  const face = div('ui-rank-face', 'span');
  const name = div('ui-rank-name', 'span');
  const score = div('ui-rank-score', 'span');
  el.append(pos, name, score);
  let faceNode = null;
  const api = view(el, (d) => {
    setUi(el, d);
    setAttr(el, 'data-id', d.id != null ? d.id : null);
    setText(pos, shownNumber(d.rank, 'rank'));
    setText(name, d.name || '');
    setText(score, shownNumber(d.score, 'score'));
    setClass(el, 'is-me', !!d.me);
    faceNode = fill(el, face, faceNode, d.avatar, name);
    setClass(el, 'has-face', !!faceNode);
    setAttr(el, 'aria-current', d.me ? 'true' : null);
  });
  api.update(data);
  return api;
}

/** A keyed board of rank rows: rows { id, rank, avatar, name, score, me }. Empty shows `emptyText`. */
export function rankBoard(data = {}) {
  const initial = Array.isArray(data) ? { rows: data } : data;
  const el = div('ui-ranks');
  el.setAttribute('role', 'list');
  const none = div('ui-ranks-empty', 'p');
  const byId = new Map();
  const api = view(el, (d) => {
    setUi(el, d);
    const rows = d.rows || [];
    if (!rows.length) {
      setText(none, d.emptyText || '');
      if (el.firstChild !== none || el.childNodes.length !== 1) { el.replaceChildren(none); byId.clear(); }
      return;
    }
    if (none.parentNode) none.remove();
    const seen = new Set();
    rows.forEach((r, i) => {
      const id = r.id != null ? String(r.id) : '#' + i;
      seen.add(id);
      let v = byId.get(id);
      if (!v) { v = rankRow(r); byId.set(id, v); } else v.update(r);
      if (el.children[i] !== v.el) el.insertBefore(v.el, el.children[i] || null);
    });
    for (const [id, v] of byId) if (!seen.has(id)) { v.el.remove(); byId.delete(id); }
  });
  api.update(initial);
  return api;
}

/**
 * A face with marks: `src` / `text` / `label` as the avatar; `online` true | false draws the dot on its corner
 * (null or missing = no dot); `badge` a small picture node (a beast) on the opposite corner.
 */
export function facePin(data = {}) {
  const el = div('ui-facepin', 'span');
  const face = avatar({});
  const on = div('ui-facepin-on', 'span');
  const badge = div('ui-facepin-badge', 'span');
  on.setAttribute('aria-hidden', 'true');
  el.append(face.el);
  let badgeNode = null;
  const api = view(el, (d) => {
    setUi(el, d);
    face.update({ src: d.src, text: d.text, label: d.label });
    if (d.online === true || d.online === false) {
      setClass(on, 'is-on', d.online);
      if (on.parentNode !== el) el.append(on);
    } else if (on.parentNode) on.remove();
    badgeNode = fill(el, badge, badgeNode, d.badge);
  });
  api.update(data);
  return api;
}

/** Buttons of equal width in a row; they wrap under each other when the words do not fit. items: nodes or builders. */
export function btnGroup(data = {}) {
  const initial = Array.isArray(data) ? { items: data } : data;
  const el = div('ui-btngroup');
  el.setAttribute('role', 'group');
  const api = view(el, (d) => {
    setUi(el, d);
    setAttr(el, 'aria-label', d.label || null);
    const list = nodes(d.items);
    const same = el.childNodes.length === list.length && list.every((n, i) => el.childNodes[i] === n);
    if (!same) el.replaceChildren(...list);
  });
  api.update(initial);
  return api;
}

/** A big code to read out or copy: optional small `label` above, `text` large. */
export function bigCode(data = {}) {
  const initial = typeof data === 'string' ? { text: data } : data;
  const el = div('ui-bigcode');
  const label = div('ui-bigcode-label', 'span');
  const text = div('ui-bigcode-text', 'span');
  el.append(text);
  const api = view(el, (d) => {
    setUi(el, d);
    setText(text, d.text || '');
    if (d.label) { setText(label, d.label); if (label.parentNode !== el) el.prepend(label); } else if (label.parentNode) label.remove();
  });
  api.update(initial);
  return api;
}

/** A square slot for a QR picture (a node: canvas / img / svg). No picture yet shows the empty text. */
export function qrSlot(data = {}) {
  const el = div('ui-qr');
  el.setAttribute('role', 'img');
  const msg = div('ui-qr-empty', 'span');
  let shown = null;
  const api = view(el, (d) => {
    setUi(el, d);
    setAttr(el, 'aria-label', d.label || null);
    const n = node(d.node);
    setClass(el, 'is-empty', !n);
    if (n) { if (shown !== n) { el.replaceChildren(n); shown = n; } }
    else { shown = null; setText(msg, d.empty || ''); if (el.firstChild !== msg || el.childNodes.length !== 1) el.replaceChildren(msg); }
  });
  api.update(data);
  return api;
}

/**
 * One chat message: `mine` right, theirs left; `tail` draws the little corner; `name` (theirs) is a small line above;
 * `icon` (a picture node, such as a sticker) sits beside the text, at its left (not above).
 */
export function bubble(data = {}) {
  const el = div('ui-msg');
  const body = div('ui-bubble');
  const who = div('ui-bubble-name', 'span');
  const text = div('ui-bubble-text', 'span');
  const ico = div('ui-bubble-ico', 'span');
  ico.setAttribute('aria-hidden', 'true');
  let icoNode = null;
  body.append(text);
  el.append(body);
  const api = view(el, (d) => {
    setUi(el, d);
    setAttr(el, 'data-id', d.id != null ? d.id : null);
    setClass(el, 'is-mine', !!d.mine);
    setClass(body, 'has-tail', !!d.tail);
    setText(text, d.text || '');
    const ic = node(d.icon);
    setClass(body, 'has-ico', !!ic);
    if (ic) { if (icoNode !== ic) { ico.replaceChildren(ic); icoNode = ic; } if (ico.parentNode !== body) text.before(ico); }
    else if (icoNode) { ico.remove(); icoNode = null; }
    if (d.name) { setText(who, d.name); if (who.parentNode !== body) body.prepend(who); } else if (who.parentNode) who.remove();
  });
  api.update(data);
  return api;
}

/**
 * A row of chips (or any buttons). It wraps; with `scroll` (or on a short landscape screen) it stays on ONE line and
 * scrolls sideways. items: nodes or builders.
 */
export function chipRow(data = {}) {
  const initial = Array.isArray(data) ? { items: data } : data;
  const el = div('ui-chiprow');
  const api = view(el, (d) => {
    setUi(el, d);
    setClass(el, 'is-scroll', !!d.scroll);
    const list = nodes(d.items);
    const same = el.childNodes.length === list.length && list.every((n, i) => el.childNodes[i] === n);
    if (!same) el.replaceChildren(...list);
  });
  api.update(initial);
  return api;
}

