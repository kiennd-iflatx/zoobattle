import { arm, blocked, need, node, setAttr, setDisabled, setOwn, setText, view } from './live.js';

/** How long a short-of-coins button says "Thiếu n" in place of its price. */
const SHORT_MS = 1600;

const KINDS = ['primary', 'secondary', 'ghost', 'icon', 'gold', 'leaf', 'price', 'tile'];

/** The words of a label: a string, or the strings of a rich label (an array of strings and nodes). */
function plain(v) {
  if (Array.isArray(v)) {
    return v.filter((x) => typeof x === 'string' || typeof x === 'number').join('').replace(/\s+/g, ' ').trim();
  }
  return v == null ? '' : String(v);
}

/** Put a rich label (strings and nodes, such as a coin icon) in a box; same parts = no DOM write. */
function fillRich(box, v) {
  const have = [...box.childNodes];
  const next = [];
  for (const x of v) {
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
 * A button. kind: primary | secondary | ghost | icon | gold (a reward to take: claim, open) | leaf (go: start,
 * join, open a lobby; green) | price (EVERY action that spends coins: gold face, label = the coin picture + the amount,
 * e.g. `label: [coinNode, ' ', '1,500']`; a poor one is grey).
 * tile = a framed cream tile, the `icon` picture over the label (target 19 kind grid); the label wraps.
 * The button only wraps; the inner span lays out.
 * `label` is a string, or an array of strings and nodes (a pixel icon inside the words, such as a coin after a
 * price); its words are the aria-label then.
 * `icon` is an optional picture node (a pixel icon from the caller): drawn before the label, or alone on an icon
 * button in place of the glyph. An icon button's `glyph` may also be a node.
 * `title` = a hover hint (a locked button shows its reason instead).
 * `done` = the green "it worked" look (a short feedback such as Copied ✓).
 * `pressed` (true / false) marks a toggle: aria-pressed and is-pressed.
 * `stack` = the icon above the label (is-stack), a tile-like button in a row of actions.
 * `iconOnly` = only the `icon` picture shows, the words are the aria-label, and the button keeps its kind's look
 * (an on/off picture filter in a row of word buttons, target 25 element chips).
 * `shortText` (a string or rich label, with `poor`) = the "short by n" words: the poor button stays tappable and grey,
 * a tap shakes it and shows these words in the button for a moment (never calls onClick); no standing red line.
 */
export function button(label, opt) {
  const initial = label && typeof label === 'object' && !Array.isArray(label) ? label : { ...(opt || {}), label: label || '' };
  const el = document.createElement('button');
  el.type = 'button';
  const inner = document.createElement('span');
  inner.className = 'ui-btn-in';
  const text = document.createElement('span');
  text.className = 'ui-btn-label';
  const ico = document.createElement('span');
  ico.className = 'ui-btn-ico';
  ico.setAttribute('aria-hidden', 'true');
  el.append(inner);
  let mode = '';
  let own = [];
  let flashing = false;
  let softOff = false;
  let flashTimer = 0;
  const stopFlash = () => {
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = 0; }
    flashing = false;
  };
  /** Poor + shortText, and nothing else blocks it: a tap flashes the short words. */
  const flashable = (d) => !!(d && d.poor && d.shortText && !d.locked && !d.disabled && !d.pending && !d.busy);
  const paint = (data) => {
    if (flashing && !flashable(data)) stopFlash();
    const kind = KINDS.includes(data.kind) ? data.kind : 'secondary';
    const icon = kind === 'icon' || !!data.iconOnly;
    const shown = flashing ? data.shortText : data.label;
    const rich = Array.isArray(shown);
    const words = plain(shown);
    const toggle = typeof data.pressed === 'boolean';
    const extra = String(data.className || '').split(/\s+/);
    own = setOwn(el, own, [
      'ui-btn', 'ui-btn-' + kind,
      data.poor ? 'is-poor' : '',
      data.busy ? 'is-busy' : '',
      data.pending ? 'is-pending' : '',
      data.locked ? 'is-locked' : '',
      data.done ? 'is-done' : '',
      toggle && data.pressed ? 'is-pressed' : '',
      data.stack ? 'is-stack' : '',
      ...extra,
    ]);
    setDisabled(el, blocked(data) && !flashable(data));
    if (flashable(data)) { setAttr(el, 'aria-disabled', 'true'); softOff = true; }
    else if (softOff) { setAttr(el, 'aria-disabled', null); softOff = false; }
    setAttr(el, 'aria-pressed', toggle ? (data.pressed ? 'true' : 'false') : null);
    if (data.locked && !data.reason && !data.lockText) need(null, 'reason');
    setAttr(el, 'title', data.locked ? (data.reason || data.lockText || null) : (data.title || null));
    if (!words) need(null, 'label');
    const glyphNode = icon ? node(data.glyph) : null;
    const pic = node(data.icon) || (glyphNode && glyphNode.nodeType === 1 ? glyphNode : null);
    const withIco = !!(pic && pic.nodeType === 1);
    if (withIco) {
      if (ico.firstChild !== pic || ico.childNodes.length !== 1) ico.replaceChildren(pic);
    } else if (ico.firstChild) ico.replaceChildren();
    if (icon && withIco) {
      if (mode !== 'icon-pic') { inner.replaceChildren(ico); mode = 'icon-pic'; }
      setAttr(el, 'aria-label', words || null);
    } else if (icon) {
      if (mode !== 'icon') { inner.replaceChildren(); mode = 'icon'; }
      setText(inner, data.glyph || (words ? words.slice(0, 1) : ''));
      setAttr(el, 'aria-label', words || null);
    } else {
      const want = withIco ? 'text-pic' : 'text';
      if (mode !== want) { inner.replaceChildren(...(withIco ? [ico, text] : [text])); mode = want; }
      if (rich) fillRich(text, shown);
      else setText(text, words);
      setAttr(el, 'aria-label', data.ariaLabel || (rich ? plain(data.label) || null : null));
    }
    arm(el, { ...data, act: data.act || 'go' }, () => {
      const d = api.bag.data || {};
      if (flashable(d)) { flash(); return; }
      if (blocked(d)) return;
      if (d.onClick) d.onClick();
    });
  };
  function flash() {
    flashing = true;
    paint(api.bag.data);
    if (typeof el.animate === 'function') {
      el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-3%)' }, { transform: 'translateX(3%)' }, { transform: 'translateX(0)' }], { duration: 240 });
    }
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      flashTimer = 0;
      flashing = false;
      paint(api.bag.data);
    }, SHORT_MS);
  }
  const api = view(el, paint);
  api.destroy = stopFlash;
  api.update(initial);
  return api;
}
