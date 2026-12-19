/**
 * Wardrobe (target 30, replaces sample 00c). Pure view: no game, sound, storage or network.
 * Contract: contracts/30-wardrobe.md (DECIDED: lone chip drawn, the characters grid may hold one tile, tab words in
 * the smallest text size, two lines at most, never hidden, `offer.button.missText` = the "Thiếu n" flash).
 * Full panel, one grid of three areas: head (title, purse, ✕) / stage / side (tabs, chips, colour dots, item grid).
 * Portrait: stage on top (40 % of the body), side under it. Landscape: stage on the left, side on the right.
 * The stage is a HOLE: the game draws the 3D figure on its own canvas behind it; the view paints no background there,
 * only the buy bar at its bottom (data-role="buy", so a press on it does not turn the figure).
 * Words and coin numbers arrive translated and formatted in the data; a coin sign (🪙) or a lock sign (🔒) inside
 * those words is drawn as the pixel icon.
 *
 * createWardrobeView({ t, tn, icon, close, tab, chip, tile, dot, buy, tileSeen })
 *   -> { el, stage, update(data), destroy() }
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { tabs } from '../ui2/tabs.js';
import { arm, same, setAttr, setClass, setText, snap } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';
import { pillEl } from '../ui2/list.js';
import { bar as xpBar } from '../ui2/widgets.js';
import { tileEl } from '../ui2/tiles.js';

const COIN = '\u{1FA99}';
const LOCK = '\u{1F512}';
const SIGNS = new RegExp('(' + COIN + '|' + LOCK + ')', 'u');
const NONE_ID = '(none)';
const MISS_MS = 1600;

function setHidden(n, on) {
  if (n.hidden !== !!on) n.hidden = !!on;
}

function str(v) {
  return v == null ? '' : String(v);
}

/** Map key of an id that may be null (the "Gốc" / "Không" tile, the own-colour dot). */
function keyOf(id) {
  return id == null ? NONE_ID : String(id);
}

/** Put `kids` in `box` in this order, touching the DOM only where the order differs. */
function order(box, kids) {
  let i = 0;
  for (const k of kids) {
    const at = box.children[i];
    if (at !== k) box.insertBefore(k, at || null);
    i++;
  }
  while (box.children.length > kids.length) box.lastElementChild.remove();
}

export function createWardrobeView({
  t,
  tn,
  icon,
  close,
  onClose,
  tab: onTab,
  chip: onChip,
  tile: onTile,
  dot: onDot,
  buy: onBuy,
  tileSeen,
}) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' && name ? icon(name) : null);
  let last = {};
  let dead = false;

  /* ---------- words with coin / lock signs: the signs become the pixel icons (one node per slot, kept) ---------- */
  /** The parts of a caller text: strings and the slot's own icon nodes. */
  function richParts(text, slot) {
    const out = [];
    for (const part of str(text).split(SIGNS)) {
      if (!part) continue;
      if (part === COIN || part === LOCK) {
        const name = part === COIN ? 'coin' : 'lock';
        if (!slot[name]) {
          const box = el('span', 'wd-ico');
          box.setAttribute('aria-hidden', 'true');
          const p = pic(name);
          if (p) box.append(p);
          slot[name] = box;
        }
        out.push(slot[name]);
      } else out.push(part.replace(/^\s+|\s+$/g, (s) => (s ? ' ' : '')));
    }
    return out;
  }
  /** Write a caller text with its signs drawn as icons; the same text = no DOM write. */
  function fillRich(box, text) {
    const v = str(text);
    if (box._text === v) return;
    box._text = v;
    if (!box._slot) box._slot = {};
    const parts = richParts(v, box._slot).map((p) => (typeof p === 'string' ? document.createTextNode(p) : p));
    box.replaceChildren(...parts);
  }
  /** Text without the signs (accessible names, tooltips). */
  const plain = (text) => str(text).split(SIGNS).filter((p) => p !== COIN && p !== LOCK).join('').replace(/\s+/g, ' ').trim();

  /* ---------- head: the purse beside ✕ ---------- */
  const coins = el('span', 'ui-pill wd-coins');
  const coinIco = el('span', 'wd-ico');
  const coinPic = pic('coin');
  if (coinPic) coinIco.append(coinPic);
  coinIco.setAttribute('aria-hidden', 'true');
  const coinText = el('span', 'wd-coins-num');
  coins.append(coinIco, coinText);
  /* Lv + the XP bar (moved here from the HUD card) beside the purse */
  const lvBox = el('span', 'wd-lv');
  const lvText = el('b', 'wd-lv-text');
  const lvBar = xpBar({ value: 0, max: 1, ui: 'wardrobe-xp' });
  const lvBarBox = el('span', 'wd-lv-bar');
  lvBarBox.append(lvBar.el);
  lvBox.append(lvText, lvBarBox);

  /* ---------- stage: the hole over the game's 3D figure, the buy bar at its bottom ---------- */
  const stage = el('div', 'wd-stage');
  stage.dataset.ui = 'wardrobe-stage';
  const bar = el('div', 'wd-buy');
  bar.dataset.role = 'buy';
  bar.dataset.ui = 'wardrobe-buy';
  bar.hidden = true;
  const note = el('p', 'wd-note');
  note.hidden = true;
  let missTimer = 0;
  let missing = false;
  let buySent = false;
  const buyData = () => {
    const b = (last.offer && last.offer.button) || {};
    const short = b.state === 'short';
    const label = missing ? str(b.missText) : str(b.label);
    return {
      kind: 'price',
      className: 'wd-buy-btn' + (short ? ' is-poor' : ''),
      label: richParts(label, buySlot),
      ariaLabel: plain(label),
      act: 'buy',
      onClick: pressBuy,
    };
  };
  const buySlot = {};
  function pressBuy() {
    const b = last.offer && last.offer.button;
    if (!b) return;
    if (b.state === 'short') {
      /* short of coins: no call to the game; the button says "Thiếu n" for a moment */
      if (!b.missText) return;
      missing = true;
      buyBtn.update(buyData());
      if (typeof buyBtn.el.animate === 'function') {
        buyBtn.el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-3%)' }, { transform: 'translateX(3%)' }, { transform: 'translateX(0)' }], { duration: 240 });
      }
      clearTimeout(missTimer);
      missTimer = setTimeout(() => {
        missTimer = 0;
        if (dead) return;
        missing = false;
        buyBtn.update(buyData());
      }, MISS_MS);
      return;
    }
    if (buySent) return;
    buySent = true;
    fire(onBuy);
  }
  /* built with the first offer that has a button (a button needs its words) */
  let buyBtn = null;
  bar.append(note);
  stage.append(bar);

  /* ---------- side: tabs, chips (+ why), colour dots, the item grid ---------- */
  const side = el('div', 'wd-side');
  const icons = new Map();
  const iconOf = (name) => {
    if (!name) return null;
    if (!icons.has(name)) icons.set(name, pic(name));
    return icons.get(name);
  };
  let tabList = [];
  const tabItems = () => tabList.map((x) => ({
    id: x.id,
    label: str(x.label),
    icon: iconOf(x.icon),
    bare: true, /* icon tabs: no word at all, centred picture; the word is the tab's name and hint */
    selected: !!x.on,
  }));
  const list = el('div', 'wd-list');
  const tabRow = tabs({
    items: [],
    className: 'ui-tabs-folder wd-tabs',
    even: true,
    body: list,
    act: 'tab',
    onPick: (id) => {
      const open = tabList.find((x) => x.on);
      if (open && String(open.id) === String(id)) return;
      fire(onTab, id);
    },
  });

  const subs = el('div', 'wd-subs');
  const why = el('p', 'wd-why');
  why.hidden = true;
  const chipBox = el('div', 'wd-chips');
  subs.append(chipBox, why);

  const dotBox = el('div', 'wd-dotbox');
  const dotRow = el('div', 'wd-dots');
  dotRow.setAttribute('role', 'group');
  dotBox.append(dotRow);
  dotBox.hidden = true;

  const gridBox = el('div', 'wd-gridbox');
  const grid = el('div', 'ui-tiles is-md wd-grid');
  grid.dataset.ui = 'wardrobe-grid';
  const cue = el('div', 'wd-cue');
  cue.setAttribute('aria-hidden', 'true');
  gridBox.append(grid, cue);
  list.append(subs, dotBox, gridBox);
  side.append(tabRow.el, list);

  const root = el('div', 'wd');
  root.append(stage, side);

  const shell = {
    kind: 'full',
    hole: true,
    ui: 'wardrobe',
    closeUi: 'wardrobe-close',
    title: t('wardrobe.title'),
    closeLabel: t('wardrobe.close'),
    onClose: () => fire(close || onClose),
    actions: [lvBox, coins],
    body: [root],
  };
  const frame = panel(shell);
  loadFeature('wardrobe').catch(() => {});

  /* ---------- chips ---------- */
  const chips = new Map();
  function makeChip(key) {
    const b = pillEl('button', 'wd-chip');
    b.type = 'button';
    const lock = el('span', 'wd-ico wd-chip-lock');
    lock.setAttribute('aria-hidden', 'true');
    const word = el('span', 'wd-chip-word');
    b.append(word);
    const c = { el: b, lock, word, lockOn: false, key };
    arm(b, { act: 'chip', id: key }, () => {
      const it = c.data || {};
      if (it.locked) { flashWhy(); return; }
      if (c.lone || it.on) return;
      fire(onChip, it.id);
    });
    return c;
  }
  function drawChip(c, it, lone) {
    c.data = it;
    c.lone = lone;
    setText(c.word, str(it.label));
    setClass(c.el, 'is-on', !!it.on || lone);
    setClass(c.el, 'is-locked', !!it.locked);
    setClass(c.el, 'wd-lone', lone);
    setAttr(c.el, 'aria-pressed', lone ? null : (it.on ? 'true' : 'false'));
    setAttr(c.el, 'aria-disabled', it.locked || lone ? 'true' : null);
    if (it.locked) {
      if (!c.lockOn) {
        if (!c.lock.firstChild) { const p = pic('lock'); if (p) c.lock.append(p); }
        c.el.insertBefore(c.lock, c.word);
        c.lockOn = true;
      }
    } else if (c.lockOn) { c.lock.remove(); c.lockOn = false; }
  }
  function drawChips(listIn) {
    const items = Array.isArray(listIn) ? listIn : [];
    const lone = items.length === 1;
    const seen = new Set();
    const kids = [];
    items.forEach((it) => {
      const key = keyOf(it && it.id);
      seen.add(key);
      let c = chips.get(key);
      if (!c) { c = makeChip(key); chips.set(key, c); }
      drawChip(c, it || {}, lone);
      kids.push(c.el);
    });
    for (const [key, c] of chips) if (!seen.has(key)) { c.el.remove(); chips.delete(key); }
    order(chipBox, kids);
  }
  function flashWhy() {
    if (why.hidden || typeof why.animate !== 'function') return;
    why.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: 700 });
  }

  /* ---------- colour dots (only on the hairstyle part) ---------- */
  const dots = new Map();
  function makeDot(key) {
    const b = el('button', 'wd-dot');
    b.type = 'button';
    const mark = el('span', 'wd-ico wd-dot-mark');
    mark.setAttribute('aria-hidden', 'true');
    const d = { el: b, mark, markOn: '', key };
    arm(b, { act: 'dot', id: key }, () => {
      const it = d.data || {};
      fire(onDot, it.id == null ? null : it.id);
    });
    return d;
  }
  function drawDot(d, it) {
    d.data = it;
    if (d.colour !== str(it.colour)) {
      d.colour = str(it.colour);
      d.el.style.setProperty('--wd-dot', d.colour);
    }
    setAttr(d.el, 'aria-label', plain(it.title) || null);
    setAttr(d.el, 'title', plain(it.title) || null);
    setAttr(d.el, 'aria-pressed', it.on ? 'true' : 'false');
    setClass(d.el, 'is-on', !!it.on);
    setClass(d.el, 'is-locked', it.state === 'locked');
    setClass(d.el, 'is-poor', it.state === 'short');
    const want = it.state === 'sale' || it.state === 'short' ? 'coin' : it.state === 'locked' ? 'lock' : '';
    if (want !== d.markOn) {
      if (want) {
        const p = pic(want);
        d.mark.replaceChildren(...(p ? [p] : []));
        if (d.mark.parentNode !== d.el) d.el.append(d.mark);
      } else d.mark.remove();
      d.markOn = want;
    }
  }
  function drawDots(listIn) {
    const on = Array.isArray(listIn);
    setHidden(dotBox, !on);
    if (!on) return;
    const seen = new Set();
    const kids = [];
    listIn.forEach((it) => {
      const key = keyOf(it && it.id);
      seen.add(key);
      let d = dots.get(key);
      if (!d) { d = makeDot(key); dots.set(key, d); }
      drawDot(d, it || {});
      kids.push(d.el);
    });
    for (const [key, d] of dots) if (!seen.has(key)) { d.el.remove(); dots.delete(key); }
    order(dotRow, kids);
    scheduleCue();
  }

  /** The open part: the chosen chip (or the lone one), else the grid's scroll key. */
  function placeOf() {
    const cs = Array.isArray(last.chips) ? last.chips : [];
    const on = cs.length === 1 ? cs[0] : cs.find((c) => c && c.on);
    if (on && on.id != null) return on.id;
    return last.scrollKey != null ? last.scrollKey : null;
  }

  /* ---------- item tiles: keyed by the open part + id, patched in place; the game's picture node is never rebuilt ---------- */
  const tiles = new Map();
  let part = null;
  const seenObs = typeof IntersectionObserver !== 'undefined' && typeof tileSeen === 'function'
    ? new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const art = e.target.firstElementChild;
        if (art) fire(tileSeen, art);
      }
    }, { root: grid, rootMargin: '25% 0px' })
    : null;
  function makeTile(key) {
    const b = tileEl('button', 'wd-tile');
    b.type = 'button';
    const box = el('span', 'ui-tile-art wd-pic');
    const art = el('span', 'wd-art');
    box.append(art);
    const tick = el('span', 'ui-tile-ok wd-tickbox');
    tick.setAttribute('aria-hidden', 'true');
    const lock = el('span', 'ui-tile-lock wd-tickbox');
    lock.setAttribute('aria-hidden', 'true');
    const name = el('span', 'ui-tile-name wd-name');
    const tag = el('span', 'wd-tag');
    b.append(box, name);
    const c = { el: b, box, art, tick, lock, name, tag, key, picNode: null, tickOn: false, lockOn: false, tagOn: false };
    arm(b, { act: 'tile', id: key }, () => {
      const it = c.data || {};
      fire(onTile, placeOf(), it.id == null ? null : it.id);
    });
    if (seenObs) seenObs.observe(box);
    return c;
  }
  function drawTile(c, it) {
    c.data = it;
    const state = it.state;
    const words = plain(it.name);
    setText(c.name, str(it.name));
    setAttr(c.el, 'title', words || null);
    setAttr(c.el, 'aria-label', words ? (it.tag && state !== 'locked' ? words + ' · ' + plain(it.tag) : words) : null);
    setAttr(c.el, 'aria-pressed', it.worn ? 'true' : 'false');
    setClass(c.el, 'is-on', !!it.worn);
    setClass(c.el, 'wd-try', !!it.tried && !it.worn);
    setClass(c.el, 'wd-glow', !!it.glow);
    setClass(c.el, 'is-locked', state === 'locked');
    setClass(c.el, 'is-poor', state === 'short');
    setClass(c.el, 'wd-sale', state === 'sale');
    const p = it.pic && it.pic.nodeType === 1 ? it.pic : null;
    if (p !== c.picNode) {
      c.picNode = p;
      c.art.replaceChildren(...(p ? [p] : []));
    }
    if (it.worn) {
      if (!c.tickOn) {
        if (!c.tick.firstChild) { const ic = pic('check'); if (ic) c.tick.append(ic); }
        c.box.append(c.tick);
        c.tickOn = true;
      }
    } else if (c.tickOn) { c.tick.remove(); c.tickOn = false; }
    if (state === 'locked') {
      if (!c.lockOn) {
        if (!c.lock.firstChild) { const ic = pic('lock'); if (ic) c.lock.append(ic); }
        c.box.append(c.lock);
        c.lockOn = true;
      }
    } else if (c.lockOn) { c.lock.remove(); c.lockOn = false; }
    /* the price line under the name: only for a thing on sale (sold, the player does not have it) */
    const priced = (state === 'sale' || state === 'short') && !!it.tag;
    if (priced) {
      fillRich(c.tag, it.tag);
      if (!c.tagOn) { c.el.append(c.tag); c.tagOn = true; }
    } else if (c.tagOn) { c.tag.remove(); c.tagOn = false; }
  }
  function drawTiles(listIn, key) {
    const items = Array.isArray(listIn) ? listIn : [];
    const nextPart = str(key);
    const fresh = nextPart !== part;
    if (fresh) {
      for (const c of tiles.values()) { if (seenObs) seenObs.unobserve(c.box); c.el.remove(); }
      tiles.clear();
      part = nextPart;
    }
    const seen = new Set();
    const kids = [];
    items.forEach((it) => {
      const k = keyOf(it && it.id);
      seen.add(k);
      let c = tiles.get(k);
      if (!c) { c = makeTile(k); tiles.set(k, c); }
      drawTile(c, it || {});
      kids.push(c.el);
    });
    for (const [k, c] of tiles) if (!seen.has(k)) { if (seenObs) seenObs.unobserve(c.box); c.el.remove(); tiles.delete(k); }
    order(grid, kids);
    if (fresh && grid.scrollTop !== 0) grid.scrollTop = 0;
    scheduleCue();
  }

  /* ---------- buy bar ---------- */
  function drawOffer(offer) {
    setHidden(bar, !offer);
    if (!offer) {
      if (missTimer) { clearTimeout(missTimer); missTimer = 0; }
      missing = false;
      return;
    }
    const b = offer.button;
    if (b && !buyBtn) {
      buyBtn = button(buyData());
      bar.insertBefore(buyBtn.el, note);
    }
    if (buyBtn) setHidden(buyBtn.el, !b);
    if (b) {
      if (missing && !b.missText) missing = false;
      buyBtn.update(buyData());
      setAttr(buyBtn.el, 'aria-disabled', b.state === 'short' ? 'true' : null);
    }
    const text = str(offer.note);
    setHidden(note, !text);
    if (text) fillRich(note, text);
    setClass(bar, 'is-poor', !!(b && b.state === 'short'));
  }

  /* ---------- scroll cues: the grid's bottom fade, the dots row's end fade (one frame later, read then write) ---------- */
  let raf = 0;
  function paintCue() {
    raf = 0;
    if (dead) return;
    const more = grid.scrollHeight - grid.scrollTop - grid.clientHeight > 2;
    const moreX = !dotBox.hidden && dotRow.scrollWidth - dotRow.scrollLeft - dotRow.clientWidth > 2;
    setClass(gridBox, 'is-more', more);
    setClass(dotBox, 'is-more', moreX);
  }
  function scheduleCue() {
    if (dead || raf) return;
    raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(paintCue) : 0;
  }
  grid.addEventListener('scroll', scheduleCue, { passive: true });
  dotRow.addEventListener('scroll', scheduleCue, { passive: true });

  /* ---------- the grid's scroll cue follows the box sizes ---------- */
  const obs = [];
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => scheduleCue());
    ro.observe(grid);
    obs.push(ro);
  }

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    const prevOffer = last.offer;
    last = d;
    if (buySent && !same(snap(prevOffer), snap(d.offer))) buySent = false;
    if (d.title && d.title !== shell.title) { shell.title = d.title; frame.update(shell); }
    const lvd = d.level && typeof d.level === 'object' ? d.level : null;
    if (lvd) { setText(lvText, str(lvd.text)); lvBar.update({ value: Math.max(0, Math.min(1, Number(lvd.frac) || 0)), max: 1, ui: 'wardrobe-xp', label: str(lvd.title) }); setAttr(lvBox, 'title', str(lvd.title) || null); }
    setText(coinText, plain(d.coinsText));
    setAttr(coins, 'aria-label', plain(d.coinsText) || null);

    tabList = Array.isArray(d.tabs) ? d.tabs : [];
    tabRow.update({ ...tabRow.bag.data, items: tabItems() });

    drawChips(d.chips);
    const w = str(d.why);
    setText(why, w);
    setHidden(why, !w);
    drawDots(d.dots);
    setClass(grid, 'wd-dusk', !!d.dusk);
    drawTiles(d.tiles, d.scrollKey);
    drawOffer(d.offer || null);
  }

  function destroy() {
    if (dead) return;
    dead = true;
    clearTimeout(missTimer);
    if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
    grid.removeEventListener('scroll', scheduleCue);
    dotRow.removeEventListener('scroll', scheduleCue);
    for (const o of obs) o.disconnect();
    if (seenObs) seenObs.disconnect();
    frame.destroy();
  }

  return { el: frame.el, stage, update, destroy };
}
