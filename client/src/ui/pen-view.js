/**
 * Spirit Beast Pen (target 14, contract contracts/14-pen.md). Pure view built only from the shared kit: no game,
 * sound, storage or network. Texts come from `t`, values from `update(data)`, every action goes out through a callback.
 * A side panel opened from the top-right HUD: the Coin Chest (one row) and the level (one row) fixed on top, then folder
 * tabs Thú | Trứng | Chợ (beasts: walking squad, in the pen, element perks, roaming; the egg nest; the egg market).
 * Tab Thú is a list of complete beast ROWS (picture · name · rarity + income · stars and the merge count · three equal icon
 * buttons: cage door, feed, walk); no detail card. A beast tapped in the world (`sheetId`) opens the panel on tab Thú, scrolled to its row, highlighted.
 *
 * createPenView({ t, tn, icon, formatBig, timeText, close, collect, upgrade, hatch, speed, straw, buyEgg,
 *   openSheet, closeSheet, put, take, feed, walk, say, openMap }) -> { el, update(data), destroy() }
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { avatarEl, count, groups, row, section } from '../ui2/widgets.js';
import { btnGroup, progress } from '../ui2/parts.js';
import { hint, stars } from '../ui2/kit.js';

import { tileGrid } from '../ui2/tiles.js';
import { tabs } from '../ui2/tabs.js';
import { rowEl } from '../ui2/list.js';
import { arm, setAttr, setClass, setText } from '../ui2/live.js';
import { loadFeature } from '../ui-packs/loader.js';
import { el } from '../ui2/dom.js';

const COIN = '\u{1FA99}';
const RANKS = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const SHOP = ['rare', 'epic', 'legendary'];

function num(v, d = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}

/** Keep `kids` as the children of `box`, in order; same children = no DOM write. */
function keep(box, kids) {
  const list = kids.filter(Boolean);
  const same = box.childNodes.length === list.length && list.every((n, i) => box.childNodes[i] === n);
  if (!same) box.replaceChildren(...list);
}

/** Show or hide a node with the hidden attribute (no write when unchanged). Only for plain nodes (a kit part with its own display ignores it). */
function show(node, on) {
  if (node.hidden !== !on) node.hidden = !on;
}

/** One picture slot: the node the game passes (beast picture, egg drawing). */
function setPic(slot, pic) {
  const n = pic && pic.nodeType ? pic : null;
  if (n) { if (slot.firstChild !== n || slot.childNodes.length !== 1) slot.replaceChildren(n); }
  else if (slot.firstChild) slot.replaceChildren();
}

/** The rarity colour on a name the kit draws (a token, no own colour). */
function tint(node, rk) {
  const v = 'var(--ui-rk-' + rk + ', var(--ui-ink))';
  if (node && node.style.color !== v) node.style.color = v;
}

/** The rarity class of a node (its colour is a token the frame reads). */
function rarityClass(node, list, rk) {
  for (const r of list) setClass(node, 'pn-rk-' + r, r === rk);
}

export function createPenView({
  t,
  icon,
  formatBig,
  timeText,
  close,
  collect,
  upgrade,
  hatch,
  speed,
  straw,
  buyEgg,
  openSheet,
  closeSheet,
  put,
  take,
  feed,
  walk,
  say,
  openMap,
}) {
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  /** An icon for a row button: bigger than the inline ones, so it reads inside the 36 px square. */
  const btnPic = (name) => { const n = pic(name); if (n && n.style) { n.style.width = '1.5em'; n.style.height = '1.5em'; } return n; };
  const big = (v) => (typeof formatBig === 'function' ? formatBig(v) : String(Math.floor(num(v))));
  const time = (ms) => (typeof timeText === 'function' ? timeText(ms) : timeFallback(ms));
  let last = {};
  let staleSheet = null; /* a highlighted beast that is gone: closeSheet is asked once */

  /* contract "Time text rule", used when the caller passes no timeText */
  function timeFallback(ms) {
    const s = Math.max(1, Math.ceil(num(ms) / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.ceil((s % 3600) / 60);
    if (h > 0) return m % 60 !== 0 ? t('pen.hm', { h, m: m % 60 }) : t('pen.h', { h });
    if (s >= 60) return t('pen.m', { m: Math.ceil(s / 60) });
    return t('pen.s', { s });
  }

  /** A button label from a text with the coin glyph: strings and the button's own pixel coin. */
  function label(str, coinBox) {
    const s = String(str == null ? '' : str);
    if (!s.includes(COIN)) return s;
    if (!coinBox.coin) coinBox.coin = pic('coin');
    const out = [];
    s.split(COIN).forEach((part, i) => {
      if (i > 0 && coinBox.coin) out.push(coinBox.coin);
      if (part) out.push(part);
    });
    return out;
  }

  /** The words without the coin glyph (kit parts that take only text; the coin shows as an icon beside them). */
  const bare = (str) => String(str == null ? '' : str).split(' ' + COIN).join('').split(COIN).join('').replace(/\s{2,}/g, ' ').trim();
  /** The merge count toward the next star: "have/goal" (none at the last star). Never star-shaped pips. */
  function mergeData(p) {
    if (!p || p.max || num(p.goal) <= 0) return null;
    return { have: num(p.copies), goal: num(p.goal), star: num(p.next) };
  }

  /* ---------- loading line ---------- */
  const opening = hint({ text: t('pen.opening') });
  opening.el.classList.add('pn-opening');

  /* ---------- Coin Chest: ONE row (the coin bar · rate and time · Gom xu) ---------- */
  const jarCoin = pic('coin');
  const jarBar = progress({ max: 1, value: 0 });
  jarBar.el.classList.add('pn-bar');
  const jarSub = hint({ text: '' });
  jarSub.el.classList.add('pn-sub');
  const collectBtn = button({ label: t('pen.collect'), className: 'pn-collect', ui: 'pen-collect', onClick: () => fire(collect) });
  const jar = el('div', 'pn-chest');
  jar.setAttribute('role', 'group');
  jar.setAttribute('aria-label', t('pen.jarTitle'));

  function paintJar(d) {
    const j = d.jar || {};
    const now = Math.max(0, num(j.now));
    const cap = num(j.cap);
    const rate = num(j.rate);
    const paid = num(j.paid);
    const dayCap = num(j.dailyCap);
    const hasCap = cap > 0;
    const full = hasCap && now >= 0.999 * cap;
    const done = dayCap > 0 && paid >= dayCap;
    jarBar.update(hasCap
      ? { value: Math.min(now, cap), max: cap, text: bare(t('pen.jarText', { now: big(Math.floor(now)), cap: big(cap) })), icon: jarCoin, label: t('pen.jarTitle'), state: full ? 'ready' : '' }
      : { title: bare(now >= 1 ? t('pen.jarLeft', { now: big(Math.floor(now)) }) : t('pen.jarNone')) });
    let sub = '';
    if (hasCap) {
      if (done) sub = t('pen.todayDone');
      else if (rate <= 0) sub = t('pen.jarIdle');
      else sub = t('pen.jarRate', { rate: big(rate) }) + ' · ' + (full ? t('pen.jarFull') : t('pen.jarIn', { time: time(((cap - now) / rate) * 3600000) }));
    }
    jarSub.update({ text: bare(sub) });
    /* today's paid-out amount is the row's hint (the button says it is done) */
    const showDaily = hasCap || now >= 1;
    const today = showDaily && !done ? bare(t('pen.today', { paid: big(paid), cap: big(dayCap) })) : '';
    setAttr(jar, 'title', today || null);
    collectBtn.update({
      label: label(COIN + ' ' + t('pen.collect'), collectBox),
      ariaLabel: t('pen.collect'),
      className: 'pn-collect',
      ui: 'pen-collect',
      disabled: done || now < 1 || !!j.busy,
      busy: !!j.busy,
      onClick: () => fire(collect),
    });
    keep(jar, [jarBar.el, hasCap && sub ? jarSub.el : null, collectBtn.el]);
  }
  const collectBox = {};

  /* ---------- level: ONE row ("Bậc 20/20 · Đền Pha Lê" · the upgrade price button, or a "max" chip) ---------- */
  const upBox = {};
  const upBtn = button({ kind: 'price', label: t('pen.levelBuy', { price: '' }), className: 'pn-up', ui: 'pen-upgrade', onClick: () => fire(upgrade) });
  const lvTitle = el('span', 'pn-level-title');
  const maxChip = count({ text: t('pen.maxChip') });
  maxChip.el.classList.add('pn-max');
  const upShort = hint({ text: '', tone: 'bad' });
  const level = el('div', 'pn-level');
  const levelBox = el('div', 'pn-levelbox');

  function paintLevel(d) {
    const form = d.form ? t('pen.form_' + d.form) : '';
    const title = t('pen.levelOf', { n: num(d.level), max: num(d.levelMax), form });
    const next = d.next && typeof d.next === 'object' ? d.next : null;
    setClass(level, 'pn-pulse', !!d.pulse);
    setClass(level, 'pn-flash', !!d.levelUpFlash);
    setText(lvTitle, title);
    if (!next) {
      setAttr(level, 'title', t('pen.levelMax'));
      keep(level, [lvTitle, maxChip.el]);
      keep(levelBox, [level]);
      return;
    }
    const price = num(next.price);
    const poor = !d.upgradeSure && num(d.coins) < price;
    const words = d.upgradeSure ? t('pen.levelSure') : t('pen.levelBuy', { price: big(price) });
    upBtn.update({
      label: label(words, upBox),
      ariaLabel: words,
      kind: 'price',
      className: 'pn-up',
      ui: 'pen-upgrade',
      poor,
      disabled: !d.home,
      onClick: () => fire(upgrade),
    });
    /* what the next level gives is the row's hint */
    setAttr(level, 'title', bare(t('pen.levelNext', { slots: num(next.slots), hours: num(next.jarHours), cap: big(next.dailyCap), hatch: Math.round(num(next.hatch, 1) * 100) })));
    const missing = poor && !!d.home;
    if (missing) upShort.update({ text: t('spend.missing', { n: big(price - num(d.coins)) }), tone: 'bad' });
    keep(level, [lvTitle, upBtn.el]);
    keep(levelBox, [level, missing ? upShort.el : null]);
  }

  /* ---------- beasts ---------- */
  const walkLine = hint({ text: '' });
  const looseList = el('div', 'ui-list');
  const looseNone = hint({ text: t('pen.looseNone') });
  const perksLine = hint({ text: '' });
  const beastsGroup = section({ title: '', body: [walkLine.el, looseNone.el, perksLine.el] });
  const mineList = el('div', 'ui-list');
  const mineGroup = section({ title: '', body: [mineList] });

  const cards = new Map();

  function beastCard(id) {
    const face = avatarEl('span');
    /* the three row buttons are equal small squares: the cage door (a roaming beast goes in, a penned one is let out), the apple, the paw */
    const mainBtn = button({ kind: 'icon', label: t('pen.put'), className: 'pn-rowmain', ui: 'pen-row-main', onClick: () => rowMain(id) });
    const feedBtn = button({ kind: 'icon', label: t('pen.feedBtn'), className: 'pn-feed', onClick: () => fire(feed, id) });
    const badge = count({ text: '' });
    const feedBox = el('span', 'pn-feedbox');
    feedBox.append(feedBtn.el);
    const walkBtn = button({ kind: 'icon', label: t('pen.walkOff'), className: 'pn-walkbtn', onClick: () => walkToggle(id) });
    const r = row({ id, avatar: face, title: '', actions: [mainBtn.el, feedBox, walkBtn.el] });
    r.el.classList.add('pn-beast');
    const acts = r.el.querySelector('.ui-row-actions');
    if (acts) acts.classList.add('pn-acts');
    const nameEl = r.el.querySelector('.ui-row-name');
    if (nameEl) nameEl.classList.add('pn-name');
    const starsV = stars({ value: 1, max: 1, size: 'sm' });
    const words = el('span', 'pn-rank');
    const mergeTxt = el('span', 'pn-mergetxt');
    const merge = el('span', 'pn-merge');
    const starRow = el('span', 'pn-starrow');
    const meta = el('div', 'pn-meta');
    meta.append(words, starRow);
    const text = r.el.querySelector('.ui-row-text');
    if (text) text.append(meta);
    return { r, face, mainBtn, feedBtn, feedBox, badge, walkBtn, starsV, words, merge, mergeTxt, starRow, meta, apple: btnPic('item:apple'), paw: btnPic('paw'), cageShut: btnPic('cage_shut'), cageOpen: btnPic('cage_open'), dup: pic('card') };
  }

  /* the state button of a row: put a roaming beast in (when there is room), or let a penned one out */
  function rowMain(id) {
    const inPen = (Array.isArray(last.beasts) ? last.beasts : []).some((b) => b && String(b.id) === String(id));
    if (inPen) fire(take, id);
    else if ((last.beasts || []).length < num(last.slots)) fire(put, id);
    else fire(say, t('pen.fullHint'));
  }

  function feedData(b, d) {
    const fed = b.fed || null;
    const meals = fed ? num(fed.m) : 0;
    const capped = !!(fed && fed.full && meals >= num(d.mealCap, 3));
    const tip = capped ? t('pen.feedFull') : (meals > 0 ? t('pen.feedMeals', { n: meals }) : t('pen.feedBtn'));
    return { meals, capped, tip };
  }

  function walkState(id, d) {
    const now = Array.isArray(d.walkNow) ? d.walkNow : [];
    const on = now.includes(id);
    const max = num(d.walkMax);
    return { on, full: !on && now.length >= max, max, now };
  }

  function walkToggle(id) {
    const s = walkState(id, last);
    if (s.full) { fire(say, t('pen.walkFull', { max: s.max })); return; }
    const ids = s.on ? s.now.filter((x) => x !== id) : [...s.now, id];
    fire(walk, ids);
  }

  function metaText(b) {
    const parts = [t('duel.rank_' + (RANKS.includes(b.rarity) ? b.rarity : 'common'))];
    parts.push(bare(t('pen.perHour', { n: big(b.rate) })));
    return parts.join(' · ');
  }

  function paintCard(c, b, d, inPen) {
    const id = b.id;
    const rk = RANKS.includes(b.rarity) ? b.rarity : 'common';
    rarityClass(c.r.el, RANKS, rk);
    rarityClass(c.words, RANKS, rk);
    setClass(c.r.el, 'pn-hl', d.sheetId != null && String(d.sheetId) === String(id));
    setPic(c.face, b.picture);
    setClass(c.r.el, 'pn-long', String(b.name || '').length > 11); /* a long name steps down one size instead of being cut */
    setAttr(c.face, 'title', t('duel.rank_' + rk));
    const f = feedData(b, d);
    const w = walkState(id, d);
    const full = !inPen && (d.beasts || []).length >= num(d.slots);
    const doorWords = inPen ? t('pen.take') : (full ? t('pen.full') : t('pen.put'));
    c.mainBtn.update({
      kind: 'icon',
      glyph: inPen ? c.cageOpen : c.cageShut,
      label: doorWords + ' ' + (b.name || ''),
      className: 'pn-rowmain' + (full ? ' is-dim' : ''),
      ui: 'pen-row-main',
      title: full ? t('pen.fullHint') : doorWords,
      onClick: () => rowMain(id),
    });
    c.feedBtn.update({
      kind: 'icon',
      glyph: c.apple,
      className: 'pn-feed',
      label: f.tip,
      locked: f.capped,
      reason: f.capped ? f.tip : null,
      onClick: () => fire(feed, id),
    });
    /* a grey paw (squad full) stays tappable: the tap says why; ON = lit paw */
    c.walkBtn.update({
      kind: 'icon',
      glyph: c.paw,
      className: 'pn-walkbtn' + (w.full ? ' is-dim' : ''),
      label: w.on ? t('pen.walkOn') : t('pen.walkOff'),
      title: w.full ? t('pen.walkFull', { max: w.max }) : (w.on ? t('pen.walkOn') : t('pen.walkOff')),
      pressed: w.on,
      onClick: () => walkToggle(id),
    });
    c.badge.update({ text: String(f.meals) });
    if (f.meals > 0) { if (c.badge.el.parentNode !== c.feedBox) c.feedBox.append(c.badge.el); }
    else if (c.badge.el.parentNode) c.badge.el.remove();
    const star = Math.max(1, Math.min(5, Math.floor(num(b.stars, 1))));
    const m = mergeData(b.pips);
    /* the star level as the lit stars only (no empty ones); the merge progress is a small "have/goal" counter with a card mark, never star pips */
    c.starsV.update({ value: star, max: star, size: 'sm', label: '\u2605' + star });
    setAttr(c.starRow, 'title', m ? t('pen.mergeTip', { have: m.have, goal: m.goal, star: m.star }) : t('pen.starsMax'));
    if (m) {
      setText(c.mergeTxt, t('pen.mergeCount', { have: m.have, goal: m.goal }));
      keep(c.merge, [c.mergeTxt, c.dup]);
    }
    keep(c.starRow, [c.starsV.el, m ? c.merge : null]);
    setText(c.words, metaText(b));
    c.r.update({ id, avatar: c.face, title: b.name || '', actions: [c.mainBtn.el, c.feedBox, c.walkBtn.el] });
  }

  function paintList(box, rows, d, seen, inPen) {
    const kids = [];
    for (const b of rows) {
      if (!b || b.id == null) continue;
      const id = String(b.id);
      seen.add(id);
      let c = cards.get(id);
      if (!c) { c = beastCard(id); cards.set(id, c); }
      paintCard(c, { ...b, id }, d, inPen);
      kids.push(c.r.el);
    }
    keep(box, kids);
    return kids.length;
  }

  function paintBeasts(d) {
    const inPen = Array.isArray(d.beasts) ? d.beasts : [];
    const out = Array.isArray(d.others) ? d.others : [];
    const now = Array.isArray(d.walkNow) ? d.walkNow : [];
    /* ONE line whose length never changes with the choice (a changing hint moves every row under the finger); the details are its title */
    walkLine.update({ text: t('pen.walkTitle', { n: now.length, max: num(d.walkMax) }) + ' · ' + t('pen.walkRule') });
    setAttr(walkLine.el, 'title', now.length > 0 ? (d.walkAuto ? t('pen.walkAuto', { n: now.length }) : t('pen.walkTip', { max: num(d.walkMax) })) : t('pen.walkTip', { max: num(d.walkMax) }));
    const seen = new Set();
    const nIn = paintList(looseList, inPen, d, seen, true);
    const nOut = paintList(mineList, out, d, seen, false);
    for (const id of [...cards.keys()]) if (!seen.has(id)) { cards.get(id).r.el.remove(); cards.delete(id); }
    perksLine.update({ text: t('pen.perks') + ' · ' + perksText(d.perks || {}) });
    beastsGroup.update({ title: t('pen.loose', { n: inPen.length, slots: num(d.slots) }), body: nIn > 0 ? [walkLine.el, looseList, perksLine.el] : [walkLine.el, looseNone.el, perksLine.el] });
    mineGroup.update({ title: t('pen.mine', { n: out.length }), body: [mineList] });
    return nOut;
  }

  function perksText(p) {
    const list = [];
    if (num(p.coins, 1) > 1) list.push(t('pen.perkKim', { n: Math.round((num(p.coins, 1) - 1) * 100) }));
    if (num(p.hatch, 1) < 1) list.push(t('pen.perkMoc', { n: Math.round((1 - num(p.hatch, 1)) * 100) }));
    if (num(p.nest) > 0) list.push(t('pen.perkTho', { n: num(p.nest) }));
    if (num(p.dup) > 0) list.push(t('pen.perkThuy', { n: Math.round(num(p.dup) * 100) }));
    if (num(p.star) > 0) list.push(t('pen.perkHoa', { n: Math.round(num(p.star) * 100) }));
    return list.length ? list.join(' · ') : t('pen.perksNone');
  }

  /* ---------- egg nest ---------- */
  const nestPic = el('span', 'pn-nestpic');
  const nestIcon = pic('egg_forest');
  if (nestIcon) { nestIcon.style.width = '100%'; nestIcon.style.height = '100%'; nestPic.append(nestIcon); }
  const eggsNone = el('p', 'pn-nesttext', t('pen.eggsNone'));
  const mapBtn = button({ kind: 'primary', label: t('pen.eggsMap'), className: 'pn-nestmap', ui: 'pen-egg-map', onClick: () => fire(openMap) });
  const eggsEmpty = el('div', 'pn-nestblock');
  eggsEmpty.append(nestPic, eggsNone, mapBtn.el);
  const strawNone = hint({ text: t('pen.strawNone') });
  const eggList = el('div', 'ui-list');
  const holeBox = el('div', 'pn-holes');
  const holeNodes = [];
  const nest = section({ title: t('pen.eggs'), body: [eggsEmpty] });
  const eggs = new Map();

  function eggTile(id) {
    const face = el('span');
    const coinBox = {};
    const speedBtn = button({ label: t('pen.speedFree'), className: 'pn-sbtn', onClick: () => fire(speed, id) });
    const strawBtn = button({ label: t('pen.strawBtn'), className: 'pn-sbtn', onClick: () => fire(straw, id) });
    const hatchBtn = button({ label: t('pen.hatch'), kind: 'primary', className: 'pn-sbtn pn-hatch', onClick: () => fire(hatch, id) });
    const acts = btnGroup({ items: [speedBtn.el, strawBtn.el] });
    const speedNote = hint({ text: '', tone: 'bad' });
    const strawNote = hint({ text: '' });
    const endBox = el('div', 'ui-progress'); // the kit's padded one-column grid keeps the buttons and notes inside the card
    const prog = progress({ title: '', max: 1, value: 0, icon: face });
    const box = rowEl('card', 'div', 'pn-egg');
    box.append(prog.el, endBox);
    return { box, prog, face, coinBox, speedBtn, strawBtn, hatchBtn, acts, speedNote, strawNote, endBox };
  }

  function paintEgg(g, e, d) {
    const id = e.id;
    const rk = SHOP.includes(e.rarity) ? e.rarity : 'rare';
    setAttr(g.box, 'data-id', id);
    setPic(g.face, e.picture);
    rarityClass(g.box, SHOP, rk);
    tint(g.prog.el.querySelector('.ui-progress-title'), rk);
    const ready = num(e.leftMs) <= 0;
    setClass(g.box, 'pn-ready', ready);
    const data = {
      title: t('duel.rank_' + rk),
      note: ready ? t('pen.eggReady') : time(e.leftMs),
      max: 1,
      value: ready ? 1 : Math.min(0.98, Math.max(0.02, num(e.progress))),
      icon: g.face,
      state: ready ? 'ready' : '',
    };
    if (ready) {
      g.hatchBtn.update({ label: t('pen.hatch'), kind: 'primary', className: 'pn-sbtn pn-hatch', onClick: () => fire(hatch, id) });
      g.acts.update({ items: [g.hatchBtn.el] });
      keep(g.endBox, [g.acts.el]);
      g.prog.update(data);
      return;
    }
    g.acts.update({ items: [g.speedBtn.el, g.strawBtn.el] });
    const free = !!e.free || num(e.price) <= 0;
    const price = num(e.price);
    const poor = !free && num(d.coins) < price;
    const words = free ? t('pen.speedFree') : t('pen.speed', { price: big(price) });
    g.speedBtn.update({
      label: label(words, g.coinBox),
      ariaLabel: words,
      className: 'pn-sbtn',
      poor,
      disabled: !d.home,
      onClick: () => fire(speed, id),
    });
    const s = d.straw || {};
    const per = num(s.perEgg, 3);
    const lined = num(e.straw);
    const finds = num(d.finds);
    g.strawBtn.update({
      label: t('pen.strawBtn') + ' ' + lined + '/' + per,
      className: 'pn-sbtn',
      title: t('pen.strawTip', { pct: Math.round(num(s.cut) * 100), have: finds }),
      poor: finds <= 0 && lined < per,
      disabled: !d.home || lined >= per,
      onClick: () => fire(straw, id),
    });
    const missing = poor && !!d.home;
    if (missing) g.speedNote.update({ text: t('spend.missing', { n: big(price - num(d.coins)) }), tone: 'bad' });
    if (lined > 0) g.strawNote.update({ text: t('pen.strawSum', { sum: Math.round(num(s.cut) * lined * 100) }) });
    keep(g.endBox, [g.acts.el, missing ? g.speedNote.el : null, lined > 0 ? g.strawNote.el : null]);
    g.prog.update(data);
  }

  function paintNest(d) {
    const list = (Array.isArray(d.eggs) ? d.eggs : []).filter((e) => e && e.id != null);
    const seen = new Set();
    const kids = [];
    for (const e of list) {
      const id = String(e.id);
      seen.add(id);
      let g = eggs.get(id);
      if (!g) { g = eggTile(id); eggs.set(id, g); }
      paintEgg(g, { ...e, id }, d);
      kids.push(g.box);
    }
    for (const id of [...eggs.keys()]) if (!seen.has(id)) { eggs.get(id).box.remove(); eggs.delete(id); }
    keep(eggList, kids);
    const lining = list.some((e) => num(e.leftMs) > 0 && num(e.straw) < num((d.straw || {}).perEgg, 3));
    const free = Math.max(0, num(d.nestMax) - list.length);
    /* free slots beside real eggs: light dashed outlines (nothing to tap, so no "+"); no eggs at all: one friendly block instead of empty slots */
    while (holeNodes.length < free) holeNodes.push(el('span', 'pn-hole'));
    keep(holeBox, holeNodes.slice(0, free));
    nest.update({
      title: t('pen.eggs'),
      body: [
        kids.length === 0 ? eggsEmpty : eggList,
        !!d.home && num(d.finds) <= 0 && lining ? strawNone.el : null,
        kids.length > 0 && free > 0 ? holeBox : null,
      ].filter(Boolean),
    });
  }

  /* ---------- egg market ---------- */
  const shopNote = hint({ text: '' });
  const shopGrid = tileGrid({ size: 'shop', items: [] });
  shopGrid.el.classList.add('pn-shop');
  const market = section({ title: t('pen.shop'), body: [shopNote.el] });
  const shopBtns = SHOP.map((r) => ({ r, coinBox: {}, btn: button({ kind: 'price', label: t('pen.shopPrice', { price: '' }), className: 'pn-sbtn', onClick: () => fire(buyEgg, r) }) }));

  function paintMarket(d) {
    const s = d.shop || {};
    const leftN = num(s.left);
    shopNote.update({ text: leftN > 0 ? t('pen.shopLeft', { n: leftN, max: num(s.perDay) }) : t('pen.shopDone') });
    if (leftN <= 0) { market.update({ title: t('pen.shop'), body: [shopNote.el] }); return; }
    const prices = s.price || {};
    const pics = s.pictures || {};
    const items = shopBtns.map((x) => {
      const p = num(prices[x.r]);
      const poor = num(d.coins) < p;
      const words = t('pen.shopPrice', { price: big(p) });
      x.btn.update({
        label: label(words, x.coinBox),
        ariaLabel: t('duel.rank_' + x.r) + ' ' + words,
        kind: 'price',
        className: 'pn-sbtn',
        poor,
        disabled: !d.home,
        onClick: () => fire(buyEgg, x.r),
      });
      return { id: x.r, pic: pics[x.r], name: t('duel.rank_' + x.r), buy: x.btn.el, poor: poor && !!d.home };
    });
    shopGrid.update({ size: 'shop', items });
    [...shopGrid.el.children].forEach((n, i) => { setClass(n, 'pn-ware', true); rarityClass(n, SHOP, SHOP[i]); tint(n.querySelector('.ui-tile-name'), SHOP[i]); });
    market.update({ title: t('pen.shop'), body: [shopNote.el, shopGrid.el] });
  }

  /* ---------- panel: the chest and level rows fixed on top, then the folder tabs Thú | Trứng | Chợ ---------- */
  const TABS = ['beasts', 'eggs', 'market'];
  let tab = 'beasts';
  let sheetSeen = null;
  const top = el('div', 'pn-top');
  const tabBody = el('div', 'ui-stack');
  const tabBar = tabs({ items: [], even: true, className: 'ui-tabs-folder', body: tabBody, ui: 'pen-tabs', onPick: (id) => { tab = id; if (last.view != null) update(last); } });
  const wrap = groups([]);
  const frame = panel({
    kind: 'side',
    edge: 'right',
    ui: 'pen',
    closeUi: 'pen-close',
    title: t('pen.title'),
    closeLabel: t('pen.close'),
    onClose: () => fire(close),
    body: [wrap],
  });

  loadFeature('pen').catch(() => {});

  /* The row of a beast tapped in the world / a quest comes into view, once per beast (rAF: the panel may only just be shown). */
  let scrolled = null;
  function showRow(id) {
    if (scrolled === id) return;
    scrolled = id;
    const c = cards.get(id);
    if (!c) return;
    const go = () => { if (c.r.el.isConnected && typeof c.r.el.scrollIntoView === 'function') c.r.el.scrollIntoView({ block: 'center' }); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); else go();
  }

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    last = d;
    const ready = d.view != null && d.view !== false;
    if (!ready) {
      keep(wrap, [opening.el]);
      return;
    }
    paintJar(d);
    paintLevel(d);
    const nOut = paintBeasts(d);
    paintNest(d);
    paintMarket(d);
    /* a highlighted beast (`sheetId`) that is no longer ours closes itself (once) */
    const id = d.sheetId != null ? String(d.sheetId) : null;
    const known = id != null && cards.has(id);
    if (id && !known) {
      if (staleSheet !== id) { staleSheet = id; fire(closeSheet); }
    } else staleSheet = null;
    const sid = known ? id : null;
    if (sid && sid !== sheetSeen) tab = 'beasts';
    sheetSeen = sid;
    if (!sid) scrolled = null;
    if (!TABS.includes(tab)) tab = 'beasts';
    tabBar.update({
      items: TABS.map((tid) => ({ id: tid, label: t('pen.tab_' + tid), selected: tab === tid })),
      even: true,
      className: 'ui-tabs-folder',
      body: tabBody,
      ui: 'pen-tabs',
      onPick: (tid) => { tab = tid; update(last); },
    });
    keep(tabBody, tab === 'beasts' ? [beastsGroup.el, nOut > 0 ? mineGroup.el : null] : tab === 'eggs' ? [nest.el] : [market.el]);
    keep(top, [jar, levelBox]);
    keep(wrap, [top, tabBar.el, tabBody]);
    if (sid && tab === 'beasts') showRow(sid);
  }

  function destroy() {
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
