import { need, setText, setUi, view } from './live.js';

const POS = new WeakMap();

/** Preferred centre in pixels of the frame. Kept in JS, not in attributes. */
export function setLabelPos(el, x, y) {
  POS.set(el, { x: Number(x) || 0, y: Number(y) || 0 });
}

/** A world label. x and y are pixels inside the frame layoutLabels will clamp to. */
export function label(text, x, y) {
  const initial = text && typeof text === 'object' ? text : { text, x, y };
  const el = document.createElement('div');
  el.className = 'ui-label';
  const api = view(el, (data) => {
    setUi(el, data);
    if (!data.text) need(null, 'text');
    setText(el, data.text || '');
    setLabelPos(el, data.x || 0, data.y || 0);
  });
  api.update(initial);
  return api;
}

const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const hit = (x, y, w, h, p) => x < p.left + p.w && x + w > p.left && y < p.top + p.h && y + h > p.top;

/**
 * Place `.ui-label` nodes once per layout, not per frame.
 * Positions live on the node (setLabelPos), in pixels of `frame`
 * (the viewport when frame is the document element). Labels stay inside the
 * frame and step aside when they would cover a neighbour.
 * Reads are batched after the measuring writes, then positions are written.
 */
export function layoutLabels(frame) {
  const root = frame && frame.nodeType === 1 ? frame : document.documentElement;
  const labels = [...root.querySelectorAll('.ui-label')].filter((el) => !el.hidden);
  if (!labels.length) return;
  const rect = root === document.documentElement
    ? { left: 0, top: 0, width: root.clientWidth, height: root.clientHeight }
    : root.getBoundingClientRect();
  const pad = 4;
  const W = rect.width;
  const H = rect.height;
  if (W < 8 || H < 8) return;
  const share = Math.floor((W - pad * (labels.length + 1)) / Math.max(1, labels.length));
  const cap = Math.max(48, Math.min(share, W - pad * 2));
  for (const el of labels) {
    el.style.maxWidth = cap + 'px';
    el.style.left = '0px';
    el.style.top = '0px';
  }
  const items = labels.map((el) => {
    const r = el.getBoundingClientRect();
    const pos = POS.get(el);
    return {
      el,
      x: pos ? Number(pos.x) : W / 2,
      y: pos ? Number(pos.y) : H / 2,
      w: Math.min(r.width, cap),
      h: r.height,
      fixed: getComputedStyle(el).position === 'fixed',
    };
  }).sort((a, b) => a.y - b.y || a.x - b.x);
  const placed = [];
  const pending = [];
  for (const it of items) {
    let left = clamp(it.x - it.w / 2, pad, Math.max(pad, W - it.w - pad));
    let top = clamp(it.y - it.h / 2, pad, Math.max(pad, H - it.h - pad));
    for (let n = 0; n < 8; n++) {
      const other = placed.find((p) => hit(left, top, it.w, it.h, p));
      if (!other) break;
      const right = other.left + other.w + pad;
      const below = other.top + other.h + pad;
      if (right + it.w <= W - pad) left = right;
      else if (below + it.h <= H - pad) top = below;
      else break;
    }
    left = clamp(left, pad, Math.max(pad, W - it.w - pad));
    top = clamp(top, pad, Math.max(pad, H - it.h - pad));
    pending.push({
      el: it.el,
      left: Math.round(left + (it.fixed ? rect.left : 0)),
      top: Math.round(top + (it.fixed ? rect.top : 0)),
    });
    placed.push({ left, top, w: it.w, h: it.h });
  }
  for (const it of pending) {
    it.el.style.left = it.left + 'px';
    it.el.style.top = it.top + 'px';
  }
}
