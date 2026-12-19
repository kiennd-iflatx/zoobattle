/**
 * Flags on the roof (target 13, contract contracts/13-flags.md). Pure view: no game, sound, storage or network.
 * Texts come from `t` / `tn`, values from `update(data)`, every action goes out through a callback.
 * A small side panel hanging under the top-right HUD row: one framed row per friend who planted flags
 * (face, "Bi × 7", the friend's latest taunt, the nemesis line), on my own roof a button row under each
 * (Đánh trả để nhổ! · Nhổ 1 lá or the wait button), and a pinned foot "Nhổ hết {n} lá" for the flags that
 * stood long enough. Same look family as the Spirit Beast Pen (14).
 *
 * createFlagsView({ t, tn, icon, formatBig, close, beat, pullOne, pullAll }) -> { el, update(data), destroy() }
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { empty, hint } from '../ui2/kit.js';
import { setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { rowEl } from '../ui2/list.js';
import { avatarEl } from '../ui2/widgets.js';

const HOUR = 3600000;
const LINES = ['here', 'practice', 'easy', 'cry', 'asleep', 'again', 'mine', 'breakfast'];

function num(v, d = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}

/** Show or hide a node with the hidden attribute (no write when unchanged). */
function show(node, on) {
  if (node.hidden !== !on) node.hidden = !on;
}

/** Keep `kids` as the children of `box`, in order; same children = no DOM write. */
function keep(box, kids) {
  const list = kids.filter(Boolean);
  const same = box.childNodes.length === list.length && list.every((n, i) => box.childNodes[i] === n);
  if (!same) box.replaceChildren(...list);
}

export function createFlagsView({ t, tn, icon, formatBig, close, beat, pullOne, pullAll }) {
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  const big = (v) => (typeof formatBig === 'function' ? formatBig(v) : String(Math.floor(num(v))));
  const plural = (key, n, vars) => (typeof tn === 'function' ? tn(key, n, vars) : t(key + (n === 1 ? '.one' : '.other'), { n, ...(vars || {}) }));
  let last = {};
  let tapped = null; /* 'all' or the friend's id: the pull button that started the pending pull */

  /** "Nhổ 1 lá  🪙 10K": the words, then the coin icon and the price (a rich button label). */
  function priced(words, price, box) {
    if (!box.coin) box.coin = pic('coin');
    return [words, '  ', box.coin || '\u{1FA99}', ' ', big(price)];
  }

  /* ---------- one friend row: face left; name, the friend's line, the nemesis line; the two buttons under ---------- */
  function makeRow() {
    const root = rowEl('card', 'article', 'fl-row');
    const face = avatarEl('span', 'fl-face');
    const name = el('p', 'fl-name');
    const taunt = el('p', 'fl-taunt');
    const nem = hint({ icon: pic('trophy') });
    nem.el.hidden = true;
    const txt = el('div', 'fl-txt');
    txt.append(name, taunt, nem.el);
    const beatBtn = button({ label: t('friends.beat'), kind: 'primary', className: 'fl-beat' });
    const pullBtn = button({ label: t('friends.pullOne'), className: 'fl-sbtn' });
    const short = hint({ tone: 'bad' });
    short.el.hidden = true;
    const pullBox = el('span', 'fl-pull');
    pullBox.append(pullBtn.el, short.el);
    const acts = el('div', 'fl-acts');
    acts.append(beatBtn.el, pullBox);
    root.append(face, txt, acts);
    return { root, face, name, taunt, acts, beatBtn, pullBtn, short, nem, coinBox: {} };
  }

  /** "PRACTICE MORE, BUDDY!" -> “Practice more, buddy!” (the name inside stays as it is). */
  function said(line, name) {
    const mark = '\u0001';
    const low = t('friends.flag_' + line, { name: mark }).toLowerCase();
    const sent = low.charAt(0).toUpperCase() + low.slice(1);
    return '\u201C' + sent.split(mark).join(name) + '\u201D';
  }

  function paintRow(r, row, d, key) {
    const n = Math.max(0, Math.floor(num(row.n)));
    const who = row.who;
    const name = row.name == null ? '' : String(row.name);
    const pn = row.face && row.face.nodeType ? row.face : null;
    if (pn) { if (r.face.firstChild !== pn || r.face.childNodes.length !== 1) r.face.replaceChildren(pn); }
    else if (r.face.firstChild) r.face.replaceChildren();
    const line = LINES.includes(row.line) ? row.line : null;
    const mine = !!d.mine;
    show(r.acts, mine);
    setText(r.name, t('friends.flagsOf', { name, n }));
    show(r.taunt, !!line);
    if (line) setText(r.taunt, said(line, name));
    show(r.nem.el, !!row.nemesis);
    if (row.nemesis) r.nem.update({ icon: pic('trophy'), text: t('friends.nemesis', { name: d.owner == null ? '' : String(d.owner) }) });
    if (!mine) return;
    r.beatBtn.update({ label: t('friends.beat'), kind: 'primary', className: 'fl-beat', onClick: () => fire(beat, who) });

    const old = Math.max(0, Math.floor(num(row.old)));
    const price = Math.max(0, num(d.pullPrice));
    if (old >= 1) {
      const short = price - num(d.coins);
      const poor = short > 0;
      const words = t('friends.pullOne');
      r.pullBtn.update({
        label: priced(words, price, r.coinBox),
        ariaLabel: words + ' ' + big(price),
        kind: 'price',
        className: 'fl-sbtn',
        poor,
        busy: !!d.pulling && tapped === key,
        onClick: () => {
          if (last.pulling || poor) return;
          tapped = key;
          fire(pullOne, who);
        },
      });
      setAttr(r.pullBtn.el, 'aria-disabled', poor ? 'true' : null);
      show(r.short.el, poor);
      if (poor) r.short.update({ tone: 'bad', text: t('spend.missing', { n: big(short) }) });
    } else {
      const hours = Math.max(1, Math.ceil(num(row.wait) / HOUR));
      r.pullBtn.update({ label: plural('friends.pullWait', hours, { n: hours }), kind: 'ghost', className: 'fl-sbtn', icon: r.lock || (r.lock = pic('lock')), disabled: true });
      setAttr(r.pullBtn.el, 'aria-disabled', null);
      show(r.short.el, false);
    }
  }

  /* ---------- list, empty line, foot ---------- */
  const clean = empty({ text: t('friends.clean') });
  clean.el.classList.add('fl-clean');
  const list = el('div', 'fl-list');
  const wrap = el('div', 'fl-wrap');
  wrap.append(clean.el, list);
  const rows = new Map();

  const allBtn = button({ label: t('friends.pullOne'), kind: 'secondary', className: 'fl-all' });
  const allBox = el('div', 'fl-allbox');
  const allCoin = {};
  const allShort = hint({ tone: 'bad' });
  allBox.append(allBtn.el, allShort.el);

  const shell = {
    kind: 'side',
    edge: 'right',
    fit: 'content',
    ui: 'flags',
    closeUi: 'flags-close',
    title: t('friends.roof'),
    closeLabel: t('friends.close'),
    onClose: () => fire(close),
    body: [wrap],
  };
  const frame = panel({ ...shell, foot: [] });
  frame.el.classList.add('fl-panel');

  loadFeature('flags').catch(() => {});

  function paintFoot(d, by) {
    const oldTotal = by.reduce((s, row) => s + Math.max(0, Math.floor(num(row && row.old))), 0);
    const on = !!d.mine && oldTotal >= 2;
    if (!on) { frame.update({ ...shell, foot: [] }); return false; }
    const price = Math.max(0, num(d.pullPrice)) * oldTotal;
    const short = price - num(d.coins);
    const poor = short > 0;
    const words = plural('friends.pullAll', oldTotal, { n: oldTotal });
    allBtn.update({
      label: priced(words, price, allCoin),
      ariaLabel: words + ' ' + big(price),
      kind: 'price',
      className: 'fl-all',
      ui: 'flags-pull-all',
      poor,
      busy: !!d.pulling && tapped === 'all',
      onClick: () => {
        if (last.pulling || last.poorAll) return;
        tapped = 'all';
        fire(pullAll, oldTotal);
      },
    });
    setAttr(allBtn.el, 'aria-disabled', poor ? 'true' : null);
    show(allShort.el, poor);
    if (poor) allShort.update({ tone: 'bad', text: t('spend.missing', { n: big(short) }) });
    frame.update({ ...shell, foot: [allBox] });
    return poor;
  }

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    if (!d.pulling) tapped = null;
    const by = Array.isArray(d.by) ? d.by.filter((row) => row && typeof row === 'object') : [];
    const isEmpty = num(d.n) <= 0 || by.length === 0;
    last = { pulling: !!d.pulling, poorAll: false };
    show(clean.el, isEmpty);
    show(list, !isEmpty);
    setClass(wrap, 'fl-owner', !!d.mine);
    if (isEmpty) {
      keep(list, []);
      rows.clear();
      frame.update({ ...shell, foot: [] });
      return;
    }
    const seen = new Set();
    const kids = by.map((row, i) => {
      const key = row.who != null ? 'w' + row.who : 'n' + i + ':' + String(row.name);
      seen.add(key);
      let r = rows.get(key);
      if (!r) { r = makeRow(); rows.set(key, r); }
      paintRow(r, row, d, key);
      return r.root;
    });
    for (const k of [...rows.keys()]) if (!seen.has(k)) rows.delete(k);
    keep(list, kids);
    last.poorAll = !!paintFoot(d, by);
  }

  function destroy() {
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
