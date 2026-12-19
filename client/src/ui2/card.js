import { timebar } from './widgets.js';
import { listen, node, nodes, setClass, setOwn, setText, setUi, view } from './live.js';

/**
 * A docked card: title, optional scrolling body, optional action node.
 * `content` is element(s) in the body (a settings section). `section` keeps that
 * body on a short screen and lets the title wrap; notice cards stay title-only there.
 * No `title` = a bare card (is-bare): no title row, the body (or content) takes the whole card.
 * `className` = the caller's own classes (screen prefix) on the card.
 * `band: true` (with a title) = a header band across the top of the card: the title at the left, the `action` node (a ✕)
 * at the right (target 19/20); the body keeps its own padding.
 */
export function card(data = {}) {
  const el = document.createElement('article');
  el.className = 'ui-card';
  const h = document.createElement('h3');
  h.className = 'ui-card-title';
  const foot = document.createElement('div');
  foot.className = 'ui-card-foot';
  const box = document.createElement('div');
  box.className = 'ui-card-body';
  const bandHead = document.createElement('header');
  bandHead.className = 'ui-card-head';
  let time = null;
  let actionNode = null;
  let own = [];
  const unlisten = listen(el);
  const api = view(el, (d) => {
    setUi(el, d);
    setClass(el, 'is-section', !!d.section);
    setClass(el, 'has-time', d.time != null);
    setClass(el, 'is-bare', !d.title);
    setClass(el, 'is-band', !!(d.band && d.title));
    own = setOwn(el, own, String(d.className || '').split(/\s+/));
    if (d.dock === 'top' || d.dock === 'bottom' || d.dock === 'world') {
      if (el.dataset.dock !== d.dock) el.dataset.dock = d.dock;
    } else if (el.dataset.dock) delete el.dataset.dock;
    const parts = [];
    if (d.time != null) {
      if (!time) time = timebar({ value: d.time });
      else time.update({ value: d.time });
      parts.push(time.el);
    }
    setText(h, d.title || '');
    const band = !!(d.band && d.title);
    if (d.title && !band) parts.push(h);
    const action = node(d.action);
    if (action) {
      if (actionNode !== action) { foot.replaceChildren(action); actionNode = action; }
      if (!band) parts.push(foot);
    }
    if (band) {
      const kids = action ? [h, foot] : [h];
      const sameHead = bandHead.childNodes.length === kids.length && kids.every((n, i) => bandHead.childNodes[i] === n);
      if (!sameHead) bandHead.replaceChildren(...kids);
      parts.push(bandHead);
    }
    const content = nodes(d.content);
    if (content.length) {
      const same = box.childNodes.length === content.length && content.every((n, i) => box.childNodes[i] === n);
      if (!same) box.replaceChildren(...content);
      parts.push(box);
    } else if (d.body) {
      setText(box, d.body);
      parts.push(box);
    }
    const sameParts = el.childNodes.length === parts.length && parts.every((n, i) => el.childNodes[i] === n);
    if (!sameParts) el.replaceChildren(...parts);
  });
  api.update(data);
  api.destroy = () => { unlisten(); };
  return api;
}
