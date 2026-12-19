/**
 * Tease a friend's home: the prank launcher (target 12, contract contracts/12-tease.md). Pure view: no game, sound,
 * storage or network. Texts come from `t`, values from `update(data)`, every action goes out through a callback.
 * A small side panel hanging under the top-right HUD row. Title "Trêu nhà {name}" + ✕. Two steps in one frame:
 * step 'kinds' = the five prank kinds, each ONE wide tap target (pixel icon, bold name, small description; a kind
 * that needs a beast while none is in sight is dimmed, not tappable, and says so), then the hint line;
 * step 'beast' = the heading "Chọn bé nào?" and one wide button per beast in sight (paw icon + name).
 * No back button, no "remaining N" line (contract DECIDED).
 *
 * createTeaseView({ t, tn, icon, close, pickKind, pickBeast }) -> { el, update(data), destroy() }
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { hint } from '../ui2/kit.js';
import { arm, setAttr, setClass, setDisabled, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { rowEl } from '../ui2/list.js';
import { avatarEl, section } from '../ui2/widgets.js';

/* Kinds with their own text keys (teases.kind_<id> / desc_<id>); a kind game-data adds later shows its given texts. */
const KNOWN = ['kidnap', 'stache', 'pink', 'speaker', 'hens'];
/* Pixel icon per kind (contract), used when the data gives none. The speaker kind takes the designed pack icon
   'speaker' (a megaphone); the beast buttons take 'pawprint'. */
const KIND_ICON = { kidnap: 'lock', stache: 'mask', pink: 'broom', speaker: 'speaker', hens: 'parrot' };
const PACK_ICON = { speaker: 'speaker' };
/* A beast button ignores taps this long after the beast step opened, so the second tap of a double tap on
   Bắt cóc / Vẽ râu does not land on the beast button that took the row's place. */
const SETTLE_MS = 400;

/** Keep `kids` as the children of `box`, in order; same children = no DOM write. */
function keep(box, kids) {
  const same = box.childNodes.length === kids.length && kids.every((n, i) => box.childNodes[i] === n);
  if (!same) box.replaceChildren(...kids);
}

/** Show or hide a node with the hidden attribute (no write when unchanged). */
function show(node, on) {
  if (node.hidden !== !on) node.hidden = !on;
}

function str(v) {
  return v == null ? '' : String(v);
}

function now() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

export function createTeaseView({ t, tn, icon, close, pickKind, pickBeast }) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (name && typeof icon === 'function' ? icon(name) : null);
  let kindData = new Map(); /* id -> latest kind row, read by the tap */
  let beastSince = 0;
  let lastStep = null;

  /* ---------- step 'kinds': one wide tap target per prank kind ---------- */
  function makeKind(id) {
    const btn = rowEl('card', 'button', 'tz-kind');
    btn.type = 'button';
    const ico = avatarEl('span', 'tz-ico');
    ico.setAttribute('aria-hidden', 'true');
    const txt = el('span', 'tz-txt');
    const go = el('span', 'ui-btn ui-btn-primary tz-go');
    const goIn = el('span', 'ui-btn-in');
    goIn.append(el('span', 'ui-btn-label', t('teases.go')));
    go.append(goIn);
    const name = el('span', 'tz-name');
    const desc = el('span', 'tz-desc');
    txt.append(name, desc);
    btn.append(ico, txt, go);
    arm(btn, { act: 'kind', id, ui: 'tease-kind' }, () => {
      const row = kindData.get(id);
      if (!row || row.disabled) return;
      fire(pickKind, id);
    });
    return { btn, ico, name, desc, iconName: null };
  }

  function paintKind(r, row) {
    const id = str(row.id);
    const known = KNOWN.includes(id);
    const iconName = PACK_ICON[id] || row.icon || KIND_ICON[id] || null;
    if (r.iconName !== iconName) {
      const n = pic(iconName);
      if (n) r.ico.replaceChildren(n);
      else if (r.ico.firstChild) r.ico.replaceChildren();
      r.iconName = iconName;
    }
    const off = !!row.disabled;
    const name = known ? t('teases.kind_' + id) : str(row.name);
    const line = off
      ? (row.disabledText ? str(row.disabledText) : t('teases.noBeast'))
      : (known ? t('teases.desc_' + id) : str(row.desc));
    setText(r.name, name);
    setText(r.desc, line);
    setDisabled(r.btn, off);
    setAttr(r.btn, 'aria-disabled', off ? 'true' : null);
    setClass(r.btn, 'tz-off', off);
  }

  const kindList = el('div', 'tz-list');
  /* The hint under the rows (refactor_v1: always shown, a small muted line). */
  const note = hint({ text: t('teases.launchHint'), ui: 'tease-hint' });
  const kindStep = el('div', 'tz-step');
  kindStep.append(kindList, note.el);
  const kindRows = new Map();

  /* ---------- step 'beast': heading + one wide button per beast in sight ---------- */
  const beastList = el('div', 'tz-list');
  const beastStep = section({ title: t('teases.pickBeast'), body: [beastList] });
  beastStep.el.classList.add('tz-step');
  const beastRows = new Map();

  function beastData(id, name, paw) {
    return {
      label: str(name) || id,
      kind: 'secondary',
      className: 'tz-beast',
      icon: paw,
      ui: 'tease-beast',
      act: 'beast',
      id,
      onClick: () => {
        if (now() - beastSince < SETTLE_MS) return;
        fire(pickBeast, id);
      },
    };
  }

  /* ---------- frame ---------- */
  const wrap = el('div', 'tz-wrap');
  wrap.append(kindStep, beastStep.el);
  const shell = (title) => ({
    kind: 'side',
    edge: 'right',
    ui: 'tease',
    closeUi: 'tease-close',
    center: true,
    fit: 'content',
    title,
    closeLabel: t('friends.close'),
    onClose: () => fire(close),
    body: [wrap],
  });
  const frame = panel(shell(t('teases.title')));
  frame.el.classList.add('tz-panel');
  show(beastStep.el, false);

  loadFeature('tease').catch(() => {});

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    const host = str(d.hostName);
    const step = d.step === 'beast' ? 'beast' : 'kinds';
    frame.update(shell(host ? t('teases.launchTitle', { name: host }) : t('teases.title')));
    show(kindStep, step === 'kinds');
    show(beastStep.el, step === 'beast');
    if (step !== lastStep) {
      if (lastStep !== null && frame.bodyEl.scrollTop !== 0) frame.bodyEl.scrollTop = 0;
      if (step === 'beast') beastSince = now();
      lastStep = step;
    }

    /* kinds, keyed by id, in the order given */
    const kinds = Array.isArray(d.kinds) ? d.kinds.filter((k) => k && typeof k === 'object' && k.id != null) : [];
    const nextData = new Map();
    const kindKids = [];
    for (const row of kinds) {
      const id = str(row.id);
      if (nextData.has(id)) continue;
      nextData.set(id, row);
      let r = kindRows.get(id);
      if (!r) { r = makeKind(id); kindRows.set(id, r); }
      paintKind(r, row);
      kindKids.push(r.btn);
    }
    for (const id of [...kindRows.keys()]) if (!nextData.has(id)) kindRows.delete(id);
    kindData = nextData;
    keep(kindList, kindKids);

    /* beasts, keyed by id (one per species in the yard) */
    const beasts = Array.isArray(d.beasts) ? d.beasts.filter((b) => b && typeof b === 'object' && b.id != null) : [];
    const seen = new Set();
    const beastKids = [];
    for (const b of beasts) {
      const id = str(b.id);
      if (seen.has(id)) continue;
      seen.add(id);
      let r = beastRows.get(id);
      if (!r) {
        const paw = pic('pawprint');
        r = { paw, view: button(beastData(id, b.name, paw)) };
        beastRows.set(id, r);
      } else r.view.update(beastData(id, b.name, r.paw));
      beastKids.push(r.view.el);
    }
    for (const id of [...beastRows.keys()]) if (!seen.has(id)) beastRows.delete(id);
    keep(beastList, beastKids);
  }

  function destroy() {
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
