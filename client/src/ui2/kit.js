/** Small shared marks and lines every screen assembles: stars, hint, empty state, lock mark, reward chip. */
import { node, setAttr, setClass, setText, setUi, view } from './live.js';

const SVG = 'http://www.w3.org/2000/svg';

/**
 * Star rating: `value` of `max` stars on. `tier` ring: a run of 2..5 stars gets a ring by tier (silver, gold, epic, all
 * elements) when `ring` is on. `icon` (optional) = a function returning one star picture node; the glyph is the fallback.
 * `label` = the accessible text ("3 of 5 stars", caller text).
 */
export function stars(data = {}) {
  const el = document.createElement('span');
  el.className = 'ui-stars';
  el.setAttribute('role', 'img');
  const cells = [];
  const api = view(el, (d) => {
    setUi(el, d);
    const max = Math.max(1, Math.min(8, Number(d.max) || 5));
    const on = Math.max(0, Math.min(max, Number(d.value) || 0));
    while (cells.length < max) {
      const c = document.createElement('span');
      c.className = 'ui-star';
      c.setAttribute('aria-hidden', 'true');
      const pic = d.icon ? d.icon() : null;
      if (pic) c.append(pic); else c.textContent = '★';
      cells.push(c);
      el.append(c);
    }
    while (cells.length > max) cells.pop().remove();
    cells.forEach((c, i) => setClass(c, 'is-on', i < on));
    setAttr(el, 'aria-label', d.label || null);
    setAttr(el, 'data-tier', d.ring && on >= 2 ? Math.min(5, on) : null);
    setClass(el, 'is-ring', !!(d.ring && on >= 2));
    setClass(el, 'is-sm', d.size === 'sm');
  });
  api.update(data);
  return api;
}

/** A muted hint under a block. `icon` is an optional node. `text` is caller text. `tone` 'ok' | 'bad' tints it as an answer (done / failed). */
export function hint(data = {}) {
  const initial = typeof data === 'string' ? { text: data } : data;
  const el = document.createElement('p');
  el.className = 'ui-hint';
  const mark = document.createElement('span');
  mark.className = 'ui-hint-ico';
  const text = document.createElement('span');
  text.className = 'ui-hint-text';
  let shown = null;
  const api = view(el, (d) => {
    setUi(el, d);
    setText(text, d.text || '');
    setClass(el, 'is-ok', d.tone === 'ok');
    setClass(el, 'is-bad', d.tone === 'bad');
    const pic = node(d.icon);
    if (pic) { if (shown !== pic) { mark.replaceChildren(pic); shown = pic; } if (mark.parentNode !== el) el.prepend(mark); }
    else if (mark.parentNode) { mark.remove(); shown = null; }
  });
  el.append(text);
  api.update(initial);
  return api;
}

/** Empty state for any area (not only a list): optional picture, a title and a line. */
export function empty(data = {}) {
  const initial = typeof data === 'string' ? { text: data } : data;
  const el = document.createElement('div');
  el.className = 'ui-empty';
  const pic = document.createElement('span');
  pic.className = 'ui-empty-ico';
  const title = document.createElement('p');
  title.className = 'ui-empty-title';
  const text = document.createElement('p');
  text.className = 'ui-empty-text';
  let shown = null;
  const api = view(el, (d) => {
    setUi(el, d);
    const n = node(d.icon);
    const kids = [];
    if (n) { if (shown !== n) { pic.replaceChildren(n); shown = n; } kids.push(pic); } else shown = null;
    if (d.title) { setText(title, d.title); kids.push(title); }
    setText(text, d.text || '');
    kids.push(text);
    if (el.childNodes.length !== kids.length || kids.some((k, i) => el.childNodes[i] !== k)) el.replaceChildren(...kids);
  });
  api.update(initial);
  return api;
}

/** A padlock with an optional reason ("Unlocks at Lv 5"). Sits on a tile, tab, row or card marked is-locked. */
export function lockmark(data = {}) {
  const initial = typeof data === 'string' ? { text: data } : data;
  const el = document.createElement('span');
  el.className = 'ui-lockmark';
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 12 14');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'ui-lockmark-ico');
  const arch = document.createElementNS(SVG, 'path');
  arch.setAttribute('d', 'M3.2 6V4.2a2.8 2.8 0 0 1 5.6 0V6');
  arch.setAttribute('fill', 'none');
  arch.setAttribute('stroke', 'currentColor');
  arch.setAttribute('stroke-width', '1.6');
  const body = document.createElementNS(SVG, 'rect');
  body.setAttribute('x', '1.5');
  body.setAttribute('y', '6');
  body.setAttribute('width', '9');
  body.setAttribute('height', '7');
  body.setAttribute('rx', '1.4');
  body.setAttribute('fill', 'currentColor');
  svg.append(arch, body);
  const text = document.createElement('span');
  text.className = 'ui-lockmark-text';
  el.append(svg);
  const api = view(el, (d) => {
    setUi(el, d);
    setText(text, d.text || '');
    if (d.text) { if (text.parentNode !== el) el.append(text); } else if (text.parentNode) text.remove();
  });
  api.update(initial);
  return api;
}

/** A reward / amount chip: `tone` coin | xp | item | ok, `icon` an optional node, `text` the formatted amount (caller text). */
export function reward(data = {}) {
  const initial = typeof data === 'string' ? { text: data } : data;
  const el = document.createElement('span');
  el.className = 'ui-reward';
  const pic = document.createElement('span');
  pic.className = 'ui-reward-ico';
  const text = document.createElement('span');
  text.className = 'ui-reward-text';
  el.append(text);
  let shown = null;
  let tone = '';
  const api = view(el, (d) => {
    setUi(el, d);
    setText(text, d.text || '');
    const n = node(d.icon);
    if (n) { if (shown !== n) { pic.replaceChildren(n); shown = n; } if (pic.parentNode !== el) el.prepend(pic); }
    else if (pic.parentNode) { pic.remove(); shown = null; }
    const t = d.tone || '';
    if (t !== tone) { if (tone) setClass(el, 'is-' + tone, false); if (t) setClass(el, 'is-' + t, true); tone = t; }
    setClass(el, 'is-short', !!d.short);
  });
  api.update(initial);
  return api;
}
