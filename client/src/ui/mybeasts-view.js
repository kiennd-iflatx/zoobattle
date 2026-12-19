/**
 * My beasts (target 25: Bộ bài / Sổ thú / Sổ Bộ). Pure view: no game, sound, storage or network.
 * Texts come from `t`, values from `update(data)`, every tap goes out through a callback; the game answers
 * with new data (it decides what a tap does: put, swap, pick, refuse with a toast).
 * Contract: contracts/25-mybeasts.md (DECIDED: four sort buttons, deck buttons with words, no visible title).
 * Full panel: the header holds the three page tabs and ✕ (the title is the aria-label only).
 * Bộ bài: portrait = one column (deck bar, 12 places, summary, combo strip, hint, sort, filter, own grid);
 * landscape = two columns (left: the deck; right: sort, filter and the own grid, which scrolls on its own).
 *
 * createMyBeastsView({ t, tn, icon, picture, comboIcon, formatNum, close, showTab, selectDeck, autoDeck,
 *   tapPlace, tapOwn, longPress, setSort, setFilter, openCombo, dexFilter }) -> { el, update(data), destroy() }
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { tabs } from '../ui2/tabs.js';
import { arm, setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { rowEl } from '../ui2/list.js';
import { beastCard } from '../ui2/beast.js';

const ELS = ['hoa', 'thuy', 'moc', 'kim', 'tho'];
const EL_ICON = { hoa: 'stone_fire', thuy: 'stone_water', moc: 'stone_wood', kim: 'stone_metal', tho: 'stone_rock' };
const SORTS = ['power', 'el', 'cost', 'new'];
const PAGES = ['deck', 'dex', 'book'];
const RANKS = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const BEASTS = 9;
const TRICKS = 3;
const HOLD_MS = 450;

function setHidden(n, on) {
  if (n.hidden !== !!on) n.hidden = !!on;
}

/** Put `kids` in `box` in this order, touching the DOM only where the order differs. */
function order(box, kids, before) {
  let i = 0;
  for (const k of kids) {
    const at = box.children[i];
    if (at !== k) box.insertBefore(k, at || before || null);
    i++;
  }
}

/** Card id set of the open deck's places. */
function idsOf(list) {
  return (Array.isArray(list) ? list : []).filter((x) => x != null && x !== '');
}

function strengthOf(c) {
  if (!c) return 0;
  if (Number.isFinite(c.strength)) return c.strength;
  const v = Number(c.hp) * Number(c.atk);
  return Number.isFinite(v) ? v : 0;
}

export function createMyBeastsView({
  t,
  tn,
  icon,
  picture,
  comboIcon,
  formatNum,
  close,
  onClose,
  showTab,
  selectDeck,
  autoDeck,
  tapPlace,
  tapOwn,
  longPress,
  cancelPick,
  setSort,
  setFilter,
  openCombo,
  dexFilter,
}) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  const num = (n) => (typeof formatNum === 'function' ? formatNum(n) : String(n == null ? '' : n));
  let last = {};
  let held = false;

  /* ---------- one small card face (deck place, grid card): built per card, changed only when the card does ---------- */
  function cardPicture(card) {
    const p = typeof picture === 'function' ? picture(card) : null;
    if (p && p.nodeType) return p;
    if (card.kind === 'trick') return pic(card.icon) || pic('question') || el('span', 'mb-letter', '?'); /* a missing picture is never printed as text (append(null) writes "null") */
    return el('span', 'mb-letter', String(card.name || card.id || '?').slice(0, 1).toUpperCase());
  }
  function faceSig(c) {
    return c ? [c.id, c.kind, c.name, c.el, c.trick, c.rarity, c.stars, c.hp, c.atk, c.eggs, c.locked ? 1 : 0, c.n, c.need].join('|') : '';
  }
  /* One cell = the kit's beast card itself (it draws, takes the tap and keeps data-act / data-id). Built once; its
     pictures are built once and it is painted again only when the card or its state changes. */
  function makeCell(size, act, id, onTap) {
    const base = { size, plate: true, act, id, onClick: () => { if (!held) onTap(); } };
    const face = beastCard(base);
    return { b: face.el, face, size, base, sig: '', picKey: '', art: null, badgeKey: '', badge: null, hp: pic('card_hp'), atk: pic('card_atk'), egg: pic('egg') };
  }
  const starIcon = () => pic('star');
  function badgeOf(cell, key, name) {
    if (cell.badgeKey !== key) { cell.badgeKey = key; cell.badge = pic(name) || null; }
    return cell.badge;
  }
  /* state '' | selected | picked | locked | empty; `lazyPic`: the picture is asked for when the card scrolls into view;
     `extra`: more beastCard fields (plus, dot, bob) */
  function paint(cell, card, state, lockText, lazyPic, extra = {}) {
    const ex = (extra.plus ? 'p' : '') + (extra.dot ? 'd' : '') + (extra.bob ? 'b' : '');
    const sig = card ? faceSig(card) + '#' + state + '#' + lockText + '#' + ex : 'empty#' + ex;
    if (cell.sig === sig) return;
    cell.sig = sig;
    if (!card) { cell.face.update({ ...cell.base, state: 'empty', emptyText: '', rarity: 'common', plus: true, bob: !!extra.bob }); return; }
    const beast = card.kind !== 'trick';
    const key = faceSig(card);
    if (cell.picKey !== key) {
      if (cell.art) waiting.delete(cell.art);
      cell.picKey = key;
      if (lazyPic) { cell.art = el('span', 'mb-lazy'); lazy(cell.art, card); } else { cell.art = cardPicture(card); }
    }
    const stars = Number(card.stars) || 0;
    const element = beast ? (ELS.includes(card.el) ? card.el : 'tho') : '';
    cell.face.update({
      ...cell.base,
      name: card.name || '',
      label: cardLabel(card),
      rarity: RANKS.includes(card.rarity) ? card.rarity : 'common',
      element,
      stars: beast && stars > 1 ? Math.min(stars, 5) : 0,
      starIcon,
      pic: cell.art,
      badge: badgeOf(cell, beast ? element : card.trick, beast ? EL_ICON[element] : (card.trick === 'bait' ? 'sparkle' : 'net')),
      tag: card.eggs != null ? num(card.eggs) : '',
      tagIcon: card.eggs != null ? cell.egg : null,
      hp: beast && card.hp != null ? num(card.hp) : null,
      atk: beast && card.atk != null ? num(card.atk) : null,
      hpIcon: cell.hp,
      atkIcon: cell.atk,
      state,
      lockText,
      plus: !!extra.plus,
      dot: !!extra.dot,
      bob: !!extra.bob,
    });
  }
  function cardLabel(c) {
    if (!c) return '';
    const name = c.name || c.id || '';
    return c.locked ? name + ' · ' + t('duel.locked') : name;
  }

  /* ---------- lazy pictures: a card's picture is asked for when its card scrolls into view ---------- */
  const waiting = new Map();
  let io = null;
  function lazy(art, card) {
    if (typeof IntersectionObserver === 'undefined') { art.append(cardPicture(card)); return; }
    if (!io) {
      io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const c = waiting.get(e.target);
          io.unobserve(e.target);
          waiting.delete(e.target);
          if (c && !e.target.firstChild) e.target.append(cardPicture(c));
        }
      }, { rootMargin: '25%' });
    }
    waiting.set(art, card);
    io.observe(art);
  }

  /* ---------- scroll areas with the framework's bottom fade ---------- */
  const cues = [];
  function scroller(cls) {
    const box = el('div', 'mb-scroll ' + cls);
    const cue = el('div', 'ui-scrollcue');
    cue.setAttribute('aria-hidden', 'true');
    box.append(cue);
    let raf = 0;
    const paint = () => {
      raf = 0;
      const more = box.scrollHeight - box.scrollTop - box.clientHeight > 2;
      setClass(box, 'is-more', more);
    };
    const later = () => {
      if (raf) return;
      raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(paint) : setTimeout(paint, 16);
    };
    box.addEventListener('scroll', later, { passive: true });
    const obs = [];
    if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(later); ro.observe(box); obs.push(ro); }
    if (typeof MutationObserver !== 'undefined') {
      const mo = new MutationObserver(later);
      mo.observe(box, { childList: true, subtree: true });
      obs.push(mo);
    }
    cues.push(() => {
      box.removeEventListener('scroll', later);
      for (const o of obs) o.disconnect();
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
    });
    return { box, cue };
  }

  /* ---------- a row of on/off buttons (one on), the on one in the pressed (primary) look ---------- */
  function pickRow(cls, groupLabel, items, onPick) {
    const row = rowEl('wrap', 'div', 'mb-row ui-chipbar ' + cls);
    row.setAttribute('role', 'group');
    if (groupLabel) row.setAttribute('aria-label', groupLabel);
    const btns = items.map((it) => {
      const data = (on) => ({
        label: it.label,
        icon: it.icon || null,
        iconOnly: !!it.iconOnly,
        title: it.iconOnly ? it.label : null,
        kind: on ? 'primary' : 'secondary',
        pressed: on,
        className: 'mb-pick' + (it.iconOnly ? ' is-ico' : ''),
        act: 'pick',
        onClick: () => { if (!held) onPick(it.id); },
      });
      const b = button(data(false));
      b.data = data;
      row.append(b.el);
      return b;
    });
    const api = {
      el: row,
      set(value, names) {
        items.forEach((it, i) => {
          const d = btns[i].data(String(value) === String(it.id));
          if (names && it.iconOnly && names[it.id]) { d.label = names[it.id]; d.title = names[it.id]; }
          btns[i].update(d);
        });
      },
    };
    return api;
  }

  /* ========== head: the three page tabs ========== */
  const pageLabel = { deck: t('duel.deckTitle'), dex: t('duel.dexTitle'), book: t('duel.combos') };
  const tabData = (tab, counts = {}) => ({
    className: 'ui-tabs-folder mb-tabs',
    act: 'tab',
    items: PAGES.map((id) => ({ id, label: pageLabel[id] + (counts[id] ? ' ' + counts[id] : ''), selected: id === tab })),
    onPick: (id) => { if (id !== (last.tab || 'deck')) fire(showTab, id); },
  });
  const headTabs = tabs(tabData('deck'));

  /* ========== page 1: Bộ bài ========== */
  const deckPage = el('div', 'mb-page mb-deck');
  const left = el('div', 'mb-left');
  const right = el('div', 'mb-right');
  deckPage.append(left, right);

  // 1. deck bar: Bộ 1/2/3 + Tự xếp
  const bar = el('div', 'mb-bar');
  const deckRow = pickRow('mb-decks', null, [0, 1, 2].map((i) => ({ id: i, label: t('duel.deckN', { n: i + 1 }) })),
    (i) => { if (Number(i) !== (Number(last.at) || 0)) fire(selectDeck, Number(i)); });
  const autoData = (on) => ({
    label: t('duel.autoDeck'),
    kind: on ? 'primary' : 'secondary',
    pressed: on,
    className: 'mb-pick mb-auto',
    act: 'auto',
    onClick: () => { if (!held) fire(autoDeck); },
  });
  const autoBtn = button(autoData(false));
  bar.append(deckRow.el, autoBtn.el);

  // 2. the 12 places in the meadow frame
  const meadow = el('div', 'mb-meadow');
  const places = el('div', 'mb-places');
  meadow.append(places);
  const slots = [];
  for (let i = 0; i < BEASTS + TRICKS; i++) {
    const kind = i < BEASTS ? 'beasts' : 'tricks';
    const at = i < BEASTS ? i : i - BEASTS;
    const cell = makeCell('md', 'place', String(i), () => cellTap(slot.b, slot.card, 'place', () => fire(tapPlace, kind, at)));
    const slot = { b: cell.b, kind, at, cell, card: null };
    slots.push(slot);
    places.append(cell.b);
  }

  // 3. summary: bolt + total, five element counters
  const sum = el('div', 'mb-sum');
  const total = el('span', 'mb-total');
  setAttr(total, 'title', t('duel.strength'));
  const totalNum = el('b', null, '');
  total.append(pic('bolt') || '', totalNum);
  sum.append(total);
  const counters = {};
  for (const e of ELS) {
    const c = el('span', 'mb-count');
    const n = el('b', null, '0');
    c.append(pic(EL_ICON[e]) || '', n);
    counters[e] = { c, n };
    sum.append(c);
  }

  // 4. combo strip, 5. hint
  const strip = el('div', 'mb-strip');
  const stripNone = el('span', 'mb-none-line', t('duel.comboNone'));
  const stripBtns = new Map();
  const hint = el('p', 'mb-hint', t('duel.deckHint'));
  try { if (!localStorage.getItem('duel.swapNudge')) { hint.classList.add('mb-nudge'); localStorage.setItem('duel.swapNudge', '1'); } } catch { /* private mode: no nudge */ }
  meadow.append(sum);
  left.append(bar, meadow, strip, hint);

  // 6. sort + filter, 7. own grid
  const sortRow = pickRow('mb-sort', t('duel.sort'), SORTS.map((k) => ({ id: k, label: t('duel.sort_' + k) })),
    (k) => { if (k !== (last.sort || 'power')) fire(setSort, k); });
  const filterItems = [{ id: 'all', label: t('duel.all') }]
    .concat(ELS.map((e) => ({ id: e, label: e, icon: pic(EL_ICON[e]), iconOnly: true })))
    .concat([{ id: 'tricks', label: t('duel.tricks') }]);
  const filterRow = pickRow('mb-filter', null, filterItems,
    (f) => { if (f !== (last.filter || 'all')) fire(setFilter, f); });
  const tools = el('div', 'mb-tools');
  tools.append(sortRow.el, filterRow.el);
  const own = scroller('mb-ownlist');
  const grid = el('div', 'mb-grid');
  const empty = el('p', 'mb-empty', t('duel.noneYet'));
  const earn = el('div', 'mb-earn');
  own.box.insertBefore(grid, own.cue);
  own.box.insertBefore(empty, own.cue);
  own.box.insertBefore(earn, own.cue);
  right.append(tools, own.box);
  const gridCards = new Map();
  const earnRows = new Map();
  let listKey = null;

  /* ========== page 2: Sổ thú ========== */
  const dexPage = el('div', 'mb-page mb-list');
  const dexRow = pickRow('mb-filter mb-dexfilter', null,
    [{ id: 'all', label: t('duel.all') }].concat(ELS.map((e) => ({ id: e, label: e, icon: pic(EL_ICON[e]), iconOnly: true }))),
    (f) => { if (f !== (last.dexFilter || 'all')) fire(dexFilter, f); });
  const dex = scroller('mb-dex');
  const dexHeads = {};
  const dexGrids = {};
  for (const sec of ['spirits', 'animals']) {
    const head = el('h3', 'mb-sec');
    const name = el('span', null, t(sec === 'spirits' ? 'duel.dexSpirits' : 'duel.dexAnimals'));
    const count = el('span', 'mb-sec-n', '');
    head.append(name, count);
    dexHeads[sec] = { head, count };
    dexGrids[sec] = el('div', 'mb-tiles');
    dex.box.insertBefore(head, dex.cue);
    dex.box.insertBefore(dexGrids[sec], dex.cue);
  }
  dexPage.append(dexRow.el, dex.box);
  const dexTiles = new Map();
  let dexKey = null;

  /* ========== page 3: Sổ Bộ ========== */
  const bookPage = el('div', 'mb-page mb-list');
  const book = scroller('mb-book');
  const bookHead = el('h3', 'mb-sec');
  const bookCount = el('span', 'mb-sec-n', '');
  bookHead.append(el('span', null, t('duel.comboHint')), bookCount);
  const bookGrid = el('div', 'mb-tiles mb-combos');
  book.box.insertBefore(bookHead, book.cue);
  book.box.insertBefore(bookGrid, book.cue);
  bookPage.append(book.box);
  const bookTiles = new Map();

  const pages = { deck: deckPage, dex: dexPage, book: bookPage };
  const body = el('div', 'mb-body');
  body.append(deckPage, dexPage, bookPage);

  /* ---------- a tap on a card lifts it (a second tap on a place or a card swaps, on itself or outside lets it go); a deck is always whole, so every move is a swap ---------- */
  function cellTap(node, card, act, direct) { direct(); }
  body.style.position = 'relative';
  body.addEventListener('click', (e) => {
    if (last.pick && !(e.target.closest && e.target.closest('[data-act]'))) fire(cancelPick);
  });

  /* ---------- long press (hold) on any card: one set of pointer listeners on the page ---------- */
  let timer = 0;
  let start = null;
  const stopHold = () => { if (timer) { clearTimeout(timer); timer = 0; } start = null; };
  function holdTarget(e) {
    const hit = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!hit || !body.contains(hit)) return null;
    const act = hit.getAttribute('data-act');
    const id = hit.getAttribute('data-id');
    if (act === 'place') { const s = slots[Number(id)]; return s && s.card ? s.card : null; }
    if (act === 'own') { const g = gridCards.get(id); return g ? g.card : null; }
    if (act === 'dex') { const d = dexTiles.get(id); return d ? d.row : null; }
    return null;
  }
  const onDown = (e) => {
    held = false;
    stopHold();
    const card = holdTarget(e);
    if (!card) return;
    start = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      timer = 0;
      held = true;
      fire(longPress, card, true, null);
    }, HOLD_MS);
  };
  const onMove = (e) => {
    if (!start) return;
    if (Math.abs(e.clientX - start.x) > 10 || Math.abs(e.clientY - start.y) > 10) stopHold();
  };
  const onUp = () => {
    stopHold();
    // the click that ends a hold comes after the finger lifts (touch: later than a 0 ms timer): keep the flag a moment
    if (held) setTimeout(() => { held = false; }, 600);
  };
  // the tap that ends a hold does nothing else (capture: before the card's own click)
  const noClickAfterHold = (e) => { if (held) { held = false; e.stopImmediatePropagation(); e.preventDefault(); } };
  body.addEventListener('click', noClickAfterHold, true);
  /* ---------- drag: a card dragged onto a place (or a card of the list) swaps; a mouse at once, a touch after a short hold so the list still scrolls ---------- */
  const DRAG_PX = 8;
  const TOUCH_ARM_MS = 250;
  let drag = null;
  function dragEnd() {
    if (!drag) return;
    if (drag.arm) clearTimeout(drag.arm);
    if (drag.ghost) drag.ghost.remove();
    if (drag.over) drag.over.classList.remove('mb-drop');
    drag = null;
  }
  function dragSource(e) {
    const hit = e.target && e.target.closest ? e.target.closest('[data-act="own"],[data-act="place"]') : null;
    const card = hit ? holdTarget(e) : null;
    if (!card || card.locked || card.kind === 'dex' || last.tab !== 'deck') return null;
    return { node: hit, act: hit.getAttribute('data-act'), id: hit.getAttribute('data-id'), card };
  }
  function dropAt(x, y) {
    const n = document.elementFromPoint(x, y);
    const hit = n && n.closest ? n.closest('[data-act="own"],[data-act="place"]') : null;
    return hit && body.contains(hit) ? hit : null;
  }
  const slotOf = (node) => slots[Number(node.getAttribute('data-id'))];
  /** The two cards swap through the same two taps a finger would make; false when the two do not fit (a trick on a beast place). */
  function dropOn(src, node) {
    const act = node.getAttribute('data-act');
    const kindOf = (a, n, c) => (a === 'place' ? slotOf(n).kind : (c.kind === 'trick' ? 'tricks' : 'beasts'));
    const from = src.act === 'place' ? src.slot : null;
    if (src.node === node) return false;
    let to = null;
    if (act === 'place') to = slotOf(node);
    else { const g = gridCards.get(node.getAttribute('data-id')); to = g && !g.card.locked ? { card: g.card, own: true } : null; }
    if (!to) return false;
    const fromKind = kindOf(src.act, src.node, src.card);
    const toKind = act === 'place' ? to.kind : kindOf('own', node, to.card);
    if (fromKind !== toKind || (src.act === 'own' && act === 'own')) return false;
    fire(cancelPick);
    if (src.act === 'own') { fire(tapOwn, src.card); fire(tapPlace, to.kind, to.at); } else { fire(tapPlace, from.kind, from.at); if (to.own) fire(tapOwn, to.card); else fire(tapPlace, to.kind, to.at); }
    return true;
  }
  const dragDown = (e) => {
    dragEnd();
    const src = dragSource(e);
    if (!src) return;
    if (src.act === 'place') src.slot = slotOf(src.node);
    drag = { ...src, x: e.clientX, y: e.clientY, live: false, ghost: null, over: null, ready: e.pointerType !== 'touch' && e.pointerType !== 'pen', arm: 0 };
    if (!drag.ready) { const d = drag; d.arm = setTimeout(() => { d.arm = 0; d.ready = true; }, TOUCH_ARM_MS); }
  };
  const dragMove = (e) => {
    if (!drag) return;
    const far = Math.abs(e.clientX - drag.x) > DRAG_PX || Math.abs(e.clientY - drag.y) > DRAG_PX;
    if (!drag.live) {
      if (!far) return;
      if (!drag.ready) { dragEnd(); return; } // (a touch that moved before the short hold: the list scrolls)
      drag.live = true;
      stopHold();
      const r = drag.node.getBoundingClientRect();
      const g = drag.node.cloneNode(true);
      g.classList.add('mb-ghost');
      g.removeAttribute('data-act'); g.removeAttribute('data-id');
      g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
      drag.ghost = g; drag.dx = e.clientX - r.left; drag.dy = e.clientY - r.top;
      document.body.append(g);
      drag.node.classList.add('mb-sel');
    }
    drag.ghost.style.transform = 'translate(' + (e.clientX - drag.dx) + 'px,' + (e.clientY - drag.dy) + 'px)';
    const over = dropAt(e.clientX, e.clientY);
    if (over !== drag.over) { if (drag.over) drag.over.classList.remove('mb-drop'); if (over && over !== drag.node) over.classList.add('mb-drop'); drag.over = over && over !== drag.node ? over : null; }
  };
  const dragUp = (e) => {
    if (!drag) return;
    const d = drag;
    if (d.live) {
      const target = dropAt(e.clientX, e.clientY);
      d.node.classList.remove('mb-sel');
      dragEnd();
      held = true; // (the click that may follow the drop does nothing)
      if (target) dropOn(d, target);
    } else dragEnd();
  };
  const dragTouch = (e) => { if (drag && drag.ready && e.cancelable) e.preventDefault(); };
  body.addEventListener('pointerdown', dragDown);
  body.addEventListener('pointermove', dragMove, { passive: true });
  body.addEventListener('pointerup', dragUp);
  body.addEventListener('pointercancel', dragEnd);
  body.addEventListener('touchmove', dragTouch, { passive: false });
  const onMenu = (e) => { if (holdTarget(e)) e.preventDefault(); };
  body.addEventListener('pointerdown', onDown);
  body.addEventListener('pointermove', onMove, { passive: true });
  body.addEventListener('pointerup', onUp);
  body.addEventListener('pointercancel', onUp);
  body.addEventListener('contextmenu', onMenu);

  /* ---------- shell ---------- */
  const shell = {
    kind: 'full',
    ui: 'mybeasts',
    closeUi: 'mybeasts-close',
    title: t('duel.myBeasts'),
    closeLabel: t('duel.close'),
    heading: headTabs,
    onClose: () => fire(close || onClose),
    body: [body],
  };
  const frame = panel(shell);
  /* A framework without the panel `heading` slot (PATCH-25 item 1) shows the title: the tabs go beside it. */
  if (!headTabs.el.parentNode) frame.update({ ...shell, actions: [headTabs.el] });
  loadFeature('mybeasts').catch(() => {});

  /* ========== render ========== */
  function byId(list) {
    const m = new Map();
    for (const c of Array.isArray(list) ? list : []) if (c && c.id != null) m.set(String(c.id), c);
    return m;
  }

  function seenSet(d) {
    const s = d.seenBefore;
    if (s == null) return null;
    if (s instanceof Set) return s;
    return new Set(Array.isArray(s) ? s.map(String) : []);
  }

  function setSlot(slot, card, pick, fresh) {
    const b = slot.b;
    const sel = !!(card && pick && pick.i != null && pick.kind === slot.kind && Number(pick.i) === slot.at);
    const go = !!(pick && pick.kind === slot.kind && !sel);
    if (card && fresh && (!slot.card || String(slot.card.id) !== String(card.id))) {
      b.classList.add('ui-bc-pop');
      setTimeout(() => b.classList.remove('ui-bc-pop'), 400);
    }
    slot.card = card;
    paint(slot.cell, card, sel ? 'selected' : '', '', false, { bob: go });
    setClass(b, 'mb-sel', sel);
    setClass(b, 'mb-swap', go && !!card);
    setAttr(b, 'aria-label', card ? cardLabel(card) : (slot.kind === 'tricks' ? t('duel.tricks') : t('duel.noneYet')));
  }

  function sortList(list, sort, seen) {
    const elIdx = (c) => { const i = ELS.indexOf(c.el); return i < 0 ? ELS.length : i; };
    const isNew = (c) => (seen && c.kind !== 'trick' && !seen.has(String(c.id)) ? 0 : 1);
    const keyed = list.map((c, i) => ({ c, i }));
    keyed.sort((a, b) => {
      const la = a.c.locked ? 1 : 0;
      const lb = b.c.locked ? 1 : 0;
      if (la !== lb) return la - lb;
      let r = 0;
      if (sort === 'el') r = elIdx(a.c) - elIdx(b.c);
      else if (sort === 'cost') r = (Number(a.c.eggs) || 0) - (Number(b.c.eggs) || 0);
      else if (sort === 'new') r = isNew(a.c) - isNew(b.c);
      if (r) return r;
      r = strengthOf(b.c) - strengthOf(a.c);
      return r || a.i - b.i;
    });
    return keyed.map((k) => k.c);
  }

  function renderDeck(d) {
    const at = Math.max(0, Math.min(2, Number(d.at) || 0));
    const decks = Array.isArray(d.decks) ? d.decks : [];
    const deck = decks[at] || {};
    const ownMap = byId(d.own);
    const trickMap = byId(d.tricks);
    const beastIds = idsOf(deck.beasts).slice(0, BEASTS).map(String);
    const trickIds = idsOf(deck.tricks).slice(0, TRICKS).map(String);
    const inDeck = new Set([...beastIds, ...trickIds]);
    const pick = d.pick && typeof d.pick === 'object' ? d.pick : null;
    const names = d.elementNames || {};

    deckRow.set(at);
    const auto = !(Array.isArray(d.set) && d.set[at]);
    autoBtn.update(autoData(auto));

    const fresh = deckPage._at === at && deckPage._drawn;
    for (let i = 0; i < BEASTS; i++) setSlot(slots[i], ownMap.get(beastIds[i]) || null, pick, fresh);
    for (let i = 0; i < TRICKS; i++) setSlot(slots[BEASTS + i], trickMap.get(trickIds[i]) || null, pick, fresh);
    deckPage._at = at;
    deckPage._drawn = true;

    setText(totalNum, d.deckSum != null ? num(d.deckSum) : '');
    const per = Number(d.perElement) || 0;
    const counts = d.elementCount || {};
    for (const e of ELS) {
      const n = Number(counts[e]) || 0;
      setText(counters[e].n, num(n));
      setClass(counters[e].c, 'mb-dim', n === 0);
      setClass(counters[e].c, 'mb-full', per > 0 && n >= per);
      setAttr(counters[e].c, 'title', names[e] || null);
    }

    // combo strip
    const combos = idsOf(d.combosOfDeck).map(String);
    const seenC = new Set();
    const kids = [];
    for (const id of combos) {
      seenC.add(id);
      let b = stripBtns.get(id);
      if (!b) {
        b = el('button', 'mb-combo-ico');
        b.type = 'button';
        const ico = typeof comboIcon === 'function' ? comboIcon(id) : null;
        b.append(ico && ico.nodeType ? ico : pic('question') || '');
        b.setAttribute('aria-label', t('duel.combo_' + id));
        b.setAttribute('title', t('duel.combo_' + id));
        arm(b, { act: 'combo', id }, () => { if (!held) fire(openCombo, id); });
        stripBtns.set(id, b);
      }
      kids.push(b);
    }
    for (const [id, b] of stripBtns) if (!seenC.has(id)) { b.remove(); stripBtns.delete(id); }
    if (!kids.length) kids.push(stripNone);
    else if (stripNone.parentNode) stripNone.remove();
    order(strip, kids);

    // sort, filter
    const sort = SORTS.includes(d.sort) ? d.sort : 'power';
    const filter = d.filter || 'all';
    sortRow.set(sort);
    filterRow.set(filter, names);

    // own grid
    const seen = seenSet(d);
    let list;
    if (filter === 'tricks') list = Array.isArray(d.tricks) ? d.tricks.filter(Boolean) : [];
    else {
      list = Array.isArray(d.own) ? d.own.filter(Boolean) : [];
      if (filter !== 'all') list = list.filter((c) => c.el === filter);
    }
    const before = list.length;
    list = sortList(list.filter((c) => !inDeck.has(String(c.id))), sort, seen); /* the list under the deck holds only what is NOT in the open deck */
    const shown = new Set();
    const cards = [];
    for (const c of list) {
      const id = String(c.id);
      shown.add(id);
      let g = gridCards.get(id);
      if (!g) {
        g = makeCell('md', 'own', id, () => { const cur = gridCards.get(id); const card = cur ? cur.card : c; cellTap(cur ? cur.b : null, card, 'own', () => fire(tapOwn, card)); });
        g.card = c;
        gridCards.set(id, g);
      }
      g.card = c;
      const sel = !!(pick && pick.i == null && String(pick.id) === id);
      const fresh = !!(seen && c.kind !== 'trick' && !seen.has(id));
      paint(g, c, c.locked ? 'locked' : sel ? 'selected' : '', c.locked ? num(c.n || 0) + '/' + num(c.need || 0) : '', true, { dot: fresh });
      setClass(g.b, 'mb-sel', sel);
      setClass(g.b, 'mb-isnew', fresh);
      setAttr(g.b, 'aria-label', cardLabel(c));
      cards.push(g.b);
    }
    for (const [id, g] of gridCards) if (!shown.has(id)) { g.b.remove(); gridCards.delete(id); }
    order(grid, cards);
    setHidden(empty, cards.length > 0);
    setText(empty, t(before > 0 && !cards.length ? 'duel.allInDeck' : 'duel.noneYet'));
    const key = filter + '|' + sort;
    if (listKey !== null && listKey !== key && own.box.scrollTop !== 0) own.box.scrollTop = 0;
    listKey = key;

    // earn lines of locked tricks, under the grid
    const locked = filter === 'tricks' ? list.filter((c) => c.locked) : [];
    const keep = new Set();
    const rows = [];
    for (const c of locked) {
      const id = String(c.id);
      keep.add(id);
      let r = earnRows.get(id);
      if (!r) {
        r = { row: el('p', 'mb-earn-row'), name: el('b', null, ''), line: el('span', null, '') };
        r.row.append(pic('lock') || '', r.name, r.line);
        earnRows.set(id, r);
      }
      setText(r.name, t('duel.trick_' + id));
      setText(r.line, t('duel.earnLine', {
        how: t('duel.earnHow_' + c.count, { n: c.need }),
        n: num(c.n || 0),
        need: num(c.need || 0),
      }));
      rows.push(r.row);
    }
    for (const [id, r] of earnRows) if (!keep.has(id)) { r.row.remove(); earnRows.delete(id); }
    order(earn, rows);
    setHidden(earn, rows.length === 0);
  }

  function renderDex(d) {
    const f = d.dexFilter || 'all';
    dexRow.set(f, d.elementNames || {});
    const all = (Array.isArray(d.dex) ? d.dex : []).filter((r) => r && (f === 'all' || r.el === f));
    for (const sec of ['spirits', 'animals']) {
      const rows = all.filter((r) => (sec === 'spirits' ? !!r.spirit : !r.spirit));
      const have = rows.filter((r) => r.own);
      const sorted = have.concat(rows.filter((r) => !r.own));
      setText(dexHeads[sec].count, num(have.length) + '/' + num(rows.length));
      const kids = [];
      for (const r of sorted) {
        const id = String(r.id);
        let tile = dexTiles.get(id);
        if (!tile) {
          tile = makeCell('sm', 'dex', id, () => { const cur = dexTiles.get(id); fire(longPress, cur ? cur.row : r); });
          tile.row = r;
          dexTiles.set(id, tile);
        }
        tile.row = r;
        const o = r.own || null;
        paint(tile, { ...r, ...(o || {}), id: r.id, kind: 'beast', name: r.name, eggs: null }, o ? '' : 'locked', '', true);
        setAttr(tile.b, 'aria-label', r.name || id);
        kids.push(tile.b);
      }
      order(dexGrids[sec], kids);
      for (const n of [...dexGrids[sec].children]) if (!kids.includes(n)) n.remove();
      setHidden(dexHeads[sec].head, rows.length === 0);
    }
    const keepIds = new Set(all.map((r) => String(r.id)));
    for (const [id, tile] of dexTiles) if (!keepIds.has(id)) { tile.b.remove(); dexTiles.delete(id); }
    if (dexKey !== null && dexKey !== f && dex.box.scrollTop !== 0) dex.box.scrollTop = 0;
    dexKey = f;
  }

  function renderBook(d) {
    const found = new Set(idsOf(d.found).map(String));
    const sets = new Set(idsOf(d.sets).map(String));
    const ids = idsOf(d.combos).map(String);
    const known = (id) => found.has(id) || sets.has(id);
    const sorted = ids.filter(known).concat(ids.filter((id) => !known(id)));
    setText(bookCount, num(ids.filter(known).length) + '/' + num(ids.length));
    const kids = [];
    for (const id of sorted) {
      let tile = bookTiles.get(id);
      if (!tile) {
        tile = makeCell('sm', 'combo', id, () => fire(openCombo, id));
        const ico = typeof comboIcon === 'function' ? comboIcon(id) : null;
        tile.art = ico && ico.nodeType ? ico : pic('question') || null;
        /* the round combo picture has a fixed size of its own (combos.css, also used by the HUD): here it fills the art box */
        if (tile.art && tile.art.classList && tile.art.classList.contains('cb-ic')) Object.assign(tile.art.style, { width: 'auto', height: '86%', aspectRatio: '1' });
        bookTiles.set(id, tile);
      }
      const k = known(id);
      const shown = k ? t('duel.combo_' + id) : '? ? ?';
      const tag = sets.has(id) ? t('duelmap.setBadge') : '';
      const sig = shown + '|' + (k ? 1 : 0) + '|' + tag;
      if (tile.sig !== sig) {
        tile.sig = sig;
        tile.face.update({ ...tile.base, name: shown, label: k ? shown : t('duel.locked'), rarity: 'common', pic: tile.art, tag, state: k ? '' : 'locked', lockText: '' });
      }
      setAttr(tile.b, 'aria-label', k ? t('duel.combo_' + id) : t('duel.locked'));
      kids.push(tile.b);
    }
    for (const [id, tile] of bookTiles) if (!ids.includes(id)) { tile.b.remove(); bookTiles.delete(id); }
    order(bookGrid, kids);
  }

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    last = d;
    setAttr(places, 'data-lift', d.pick ? '' : null);
    const tab = PAGES.includes(d.tab) ? d.tab : 'deck';
    const tc = d.tabCounts || {};
    const pair = (v) => (Array.isArray(v) && v[1] ? num(v[0]) + '/' + num(v[1]) : '');
    headTabs.update(tabData(tab, { dex: pair(tc.dex), book: pair(tc.book) }));
    for (const p of PAGES) setHidden(pages[p], p !== tab);
    if (tab === 'deck') renderDeck(d);
    else if (tab === 'dex') renderDex(d);
    else renderBook(d);
  }

  function destroy() {
    stopHold();
    dragEnd();
    body.removeEventListener('pointerdown', dragDown);
    body.removeEventListener('pointermove', dragMove);
    body.removeEventListener('pointerup', dragUp);
    body.removeEventListener('pointercancel', dragEnd);
    body.removeEventListener('touchmove', dragTouch);
    body.removeEventListener('pointerdown', onDown);
    body.removeEventListener('pointermove', onMove);
    body.removeEventListener('pointerup', onUp);
    body.removeEventListener('pointercancel', onUp);
    body.removeEventListener('contextmenu', onMenu);
    if (io) io.disconnect();
    waiting.clear();
    for (const off of cues) off();
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
