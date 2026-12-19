/** Shared controls. Text and callbacks come from the caller. No translations, no game imports. */
import { arm, need, node, setAttr, setClass, setDisabled, setOwn, setText, setUi, view } from './live.js';

const face = (label) => {
  const span = document.createElement('span');
  span.className = 'ui-btn-in';
  span.textContent = label;
  return span;
};

/** Green on / grey off. A real checkbox sits under the track. */
export function switchCtl(data = {}) {
  const el = document.createElement('label');
  el.className = 'ui-switch';
  const input = document.createElement('input');
  input.type = 'checkbox';
  const track = document.createElement('span');
  track.className = 'ui-switch-track';
  track.setAttribute('aria-hidden', 'true');
  el.append(input, track);
  const api = view(el, (d) => {
    setUi(el, d);
    if (input.checked !== !!d.checked) input.checked = !!d.checked;
    setDisabled(input, !!(d.disabled || d.pending || d.busy));
    setClass(el, 'is-busy', !!(d.busy || d.pending));
    setAttr(input, 'aria-label', d.label || null);
  });
  input.addEventListener('change', () => {
    const d = api.bag.data || {};
    if (d.disabled || d.pending || d.busy) return;
    const checked = input.checked;
    api.update({ ...d, checked });
    if (d.onChange) d.onChange(checked);
  });
  api.update(data);
  api.setChecked = (v) => api.update({ ...(api.bag.data || {}), checked: !!v });
  return api;
}

function optValue(opt) {
  return Array.isArray(opt) ? opt[0] : opt && opt.value;
}

function optLabel(opt) {
  return Array.isArray(opt) ? opt[1] : (opt && opt.label) || '';
}

/** Pill segmented choice. options: { value, label } or [value, label]. */
export function seg(data = {}) {
  const root = document.createElement('div');
  root.setAttribute('role', 'radiogroup');
  const buttons = [];
  let own = [];
  const api = view(root, (d) => {
    setUi(root, d);
    const extra = String(d.className || '').split(/\s+/);
    own = setOwn(root, own, ['ui-seg', ...extra]);
    setAttr(root, 'aria-label', d.label || null);
    const options = d.options || [];
    if (buttons.length !== options.length) {
      root.replaceChildren();
      buttons.length = 0;
      options.forEach(() => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ui-seg-btn';
        b.setAttribute('role', 'radio');
        b.append(face(''));
        root.append(b);
        buttons.push(['', b, '']);
      });
    }
    buttons.forEach((row, i) => {
      const opt = options[i];
      const v = optValue(opt);
      const nextText = optLabel(opt);
      row[0] = v;
      const b = row[1];
      if (row[2] !== nextText) {
        setText(b.querySelector('.ui-btn-in'), nextText);
        row[2] = nextText;
      }
      const off = !!(opt && !Array.isArray(opt) && (opt.disabled || opt.locked));
      const on = !off && v === d.value;
      setClass(b, 'is-on', on);
      setClass(b, 'is-locked', !!(opt && opt.locked));
      setDisabled(b, off);
      setAttr(b, 'aria-checked', on ? 'true' : 'false');
      setAttr(b, 'title', opt && opt.locked ? (opt.reason || opt.lockText || null) : null);
      arm(b, { act: 'seg', id: v, ui: opt && opt.ui }, () => {
        const live = api.bag.data || {};
        const value = row[0];
        const curOpt = (live.options || [])[i];
        if (curOpt && !Array.isArray(curOpt) && (curOpt.disabled || curOpt.locked)) return;
        api.update({ ...live, value });
        if (live.onChange) live.onChange(value);
      });
    });
  });
  api.update(data);
  api.setValue = (v) => api.update({ ...(api.bag.data || {}), value: v });
  return api;
}

/** Range. `wide` = in a wide column: label, icon and track stay on one line on a short screen too. Label, optional icon node, track, value. onInput fires while dragging, onChange when it settles. */
export function slider(data = {}) {
  const el = document.createElement('label');
  el.className = 'ui-slider';
  const name = document.createElement('span');
  name.className = 'ui-slider-label';
  const slot = document.createElement('span');
  slot.className = 'ui-slider-ico';
  slot.setAttribute('aria-hidden', 'true');
  const input = document.createElement('input');
  input.type = 'range';
  const out = document.createElement('output');
  out.className = 'ui-slider-val';
  let iconNode = null;
  let labelOn = false;
  let iconOn = false;
  const paint = (n, d) => {
    const text = String(n);
    if (input.value !== text) input.value = text;
    setText(out, text);
    const lo = Number(d.min ?? 0), hi = Number(d.max ?? 100);
    const span = hi - lo || 1;
    const pct = Math.min(100, Math.max(0, ((Number(n) - lo) / span) * 100));
    const mark = pct + '%';
    if (input.style.getPropertyValue('--ui-val') !== mark) input.style.setProperty('--ui-val', mark);
  };
  const api = view(el, (d) => {
    setUi(el, d);
    setClass(el, 'is-busy', !!(d.busy || d.pending));
    const showLabel = !!d.label && !d.hideLabel;
    setClass(el, 'no-label', !showLabel);
    setClass(el, 'no-val', !!d.hideValue);
    setClass(el, 'is-wide', !!d.wide);
    if (showLabel) {
      setText(name, d.label);
      if (!labelOn) { el.insertBefore(name, el.firstChild); labelOn = true; }
    } else if (labelOn) { name.remove(); labelOn = false; }
    const icon = node(d.icon);
    setClass(el, 'has-ico', !!icon);
    if (icon) {
      if (iconNode !== icon) { slot.replaceChildren(icon); iconNode = icon; }
      if (!iconOn) {
        const before = input.parentNode === el ? input : null;
        el.insertBefore(slot, before);
        iconOn = true;
      }
    } else if (iconOn) { slot.remove(); iconOn = false; iconNode = null; }
    if (input.parentNode !== el) el.append(input, out);
    if (input.min !== String(d.min ?? 0)) input.min = String(d.min ?? 0);
    if (input.max !== String(d.max ?? 100)) input.max = String(d.max ?? 100);
    if (input.step !== String(d.step ?? 1)) input.step = String(d.step ?? 1);
    setDisabled(input, !!(d.disabled || d.pending || d.busy));
    setAttr(input, 'aria-label', d.label || null);
    paint(d.value ?? 0, { min: d.min ?? 0, max: d.max ?? 100 });
  });
  input.addEventListener('input', () => {
    const d = api.bag.data || {};
    if (d.disabled || d.pending || d.busy) return;
    paint(input.value, d);
    if (d.onInput) d.onInput(Number(input.value));
  });
  input.addEventListener('change', () => {
    const d = api.bag.data || {};
    if (d.disabled || d.pending || d.busy) return;
    if (d.onChange) d.onChange(Number(input.value));
  });
  const base = api.update;
  api.update = (next) => {
    const src = next || {};
    base(src);
    const want = src.value ?? 0;
    if (String(input.value) !== String(want)) paint(want, src);
  };
  api.update(data);
  api.setValue = (v) => api.update({ ...(api.bag.data || {}), value: v });
  return api;
}

/** ⓘ shows or hides the caller's help text. Closed until tapped. */
export function info(data = {}) {
  const wrap = document.createElement('span');
  wrap.className = 'ui-info';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ui-info-btn';
  const mark = face('i');
  btn.append(mark);
  const help = document.createElement('p');
  help.className = 'ui-info-text';
  wrap.append(btn, help);
  const api = view(wrap, (d) => {
    setUi(wrap, d);
    if (!d.label) need(null, 'label');
    setAttr(btn, 'aria-expanded', d.open ? 'true' : 'false');
    setAttr(btn, 'aria-label', d.label || null);
    if (help.hidden !== !d.open) help.hidden = !d.open;
    setText(help, d.text || '');
    arm(btn, { act: 'info', ui: d.ui ? d.ui + '-btn' : null }, () => {
      const live = api.bag.data || {};
      api.update({ ...live, open: !live.open });
    });
  });
  api.update(data);
  return api;
}

/**
 * One-line text field. `value` is written only when it differs from what the field shows, so typing is never
 * overwritten by an unchanged update. readOnly + selectAll: a tap selects the whole text (a link to copy).
 * onInput(text) may return a cleaned string, which replaces the field text. onEnter(text) on the Enter / Go key.
 */
export function field(data = {}) {
  const el = document.createElement('input');
  el.type = 'text';
  el.className = 'ui-field';
  el.autocomplete = 'off';
  el.spellcheck = false;
  const api = view(el, (d) => {
    setUi(el, d);
    setAttr(el, 'aria-label', d.label || null);
    setAttr(el, 'placeholder', d.placeholder || null);
    setAttr(el, 'maxlength', d.maxLength > 0 ? d.maxLength : null);
    setAttr(el, 'autocapitalize', d.autocapitalize || null);
    setAttr(el, 'enterkeyhint', d.enterHint || null);
    setAttr(el, 'inputmode', d.inputMode || null);
    if (el.readOnly !== !!d.readOnly) el.readOnly = !!d.readOnly;
    setClass(el, 'is-busy', !!(d.busy || d.pending));
    setDisabled(el, !!(d.disabled || d.pending || d.busy));
    if (d.value != null && el.value !== String(d.value)) el.value = String(d.value);
  });
  el.addEventListener('input', () => {
    const d = api.bag.data || {};
    if (!d.onInput) return;
    const next = d.onInput(el.value);
    if (typeof next === 'string' && next !== el.value) el.value = next;
  });
  el.addEventListener('keydown', (e) => {
    const d = api.bag.data || {};
    if (e.key !== 'Enter' || !d.onEnter || el.disabled) return;
    e.preventDefault();
    d.onEnter(el.value);
  });
  const pick = () => {
    const d = api.bag.data || {};
    if (d.readOnly && d.selectAll && typeof el.select === 'function') el.select();
  };
  el.addEventListener('focus', pick);
  el.addEventListener('click', pick);
  api.update(data);
  api.setValue = (v) => { const s = v == null ? '' : String(v); if (el.value !== s) el.value = s; };
  return api;
}
