/**
 * Chuồng Linh Thú, its panel: the glue between the game and the pure view (ui/pen-view.js, UI v2). The view draws the Rương Xu,
 * the upgrade, the beast rows, the egg nest and the egg market; this file keeps what is the game's:
 * the server's 'pen' view (MSG.HOME_PEN), the 500 ms clock (jar, eggs: time left, price), the Gom Xèng coin show (gom-xu.js),
 * the "sure?" step of the upgrade, the pictures (beasts, eggs) and every network message. Opened at the pen (its hand button, a
 * tap on it): never a trip. The server decides everything (server/src/linh-pen); the numbers come with its 'pen' view.
 * Entry points are as before: PenPanel.open / openSheet / close / isOpen / addEgg / heard.
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { sideShell } from '../../ui/side-shell.js';
import { createPenView } from '../../ui/pen-view.js';
import { pixelIcon } from '../../ui/icons.js';
import { progressOf } from '../../ui/star-pips.js';
import { formatBig } from '../../ui/big-number.js';
import { Sound } from '../../audio/sound.js';
import { UI } from '../../ui/hud.js';
import { t, tn } from '../../i18n.js';
import { picture, nameOf, eggIcon as eggDrawing } from '../duel/pics.js';
import { findTotal } from '../bag-rules.js';
import { Profile } from '../profile-state.js';
import { walkingNow } from './walk-rules.js';
import { eggOrder } from './egg-order.js';
import { feedMenu, hasFood } from './linh-feed.js';
import { GomXu } from './gom-xu.js';

const send = (op, extra = {}) => Network.send(MSG.HOME_PEN, { op, ...extra });
const EGG_ICON = { rare: 'egg_forest', epic: 'egg_crystal', legendary: 'egg_meteor' };
const MARKET = ['rare', 'epic', 'legendary'];
const TICK_MS = 500;
const SURE_MS = 3000;
const FLASH_MS = 900;

let view = null, viewAt = 0; // the newest 'pen' view the server sent, and when it came (the clocks run on from it)
let sheetId = null; // the beast to show (tab Thú scrolled to its row, lit): a tap in the 3D yard, a quest
let pulseWant = false, pulseNow = false; // the upgrade button breathes once when the panel opens with the next level in reach
let upCue = false, flash = false, flashTimer = 0; // the level just rose: a short flash in the upgrade block
let sure = null, sureTimer = 0; // the upgrade button asked "sure?" for this level (a second tap within 3 s buys)
let queued = 0;

const coinsNow = () => (Profile.state ? Profile.state.coins : 0);
const findsNow = () => findTotal(Profile.state && Profile.state.finds);
const serverNow = () => (view ? view.now + (performance.now() - viewAt) : 0); // (the server's clock: its 'now' when the view came, moving on)

/* ── Pictures: made once, kept (a node lives in one place; the view never rebuilds them) ───────────────────────── */
const FILL = 'display:grid;place-items:center;width:100%;height:100%';
const beastPics = new Map(), eggPics = new Map(), marketPics = new Map();
function beastPic(id) {
  const cache = beastPics;
  let box = cache.get(id);
  if (!box) {
    box = document.createElement('span');
    box.style.cssText = FILL; // (a wrapper that stays: a picture that fails to load swaps itself for a letter inside it)
    const img = picture(id, 'pen-img'); // (the small painting)
    img.style.cssText = 'width:100%;height:100%;max-width:100%;max-height:100%;object-fit:cover';
    box.append(img);
    cache.set(id, box);
  }
  return box;
}
/** An egg's picture in its tier's colour (the real egg drawing; game-data spirits.rarities.<tier>.egg). */
function eggNode(rarity) {
  const box = document.createElement('span');
  box.style.cssText = FILL;
  const svg = eggDrawing();
  svg.style.cssText = 'width:100%;height:100%';
  const path = svg.querySelector && svg.querySelector('path');
  if (path) path.style.fill = (gameData.spirits.rarities[rarity] || {}).egg || '#fff6dd';
  box.append(svg);
  return box;
}
const marketPic = r => { if (!marketPics.has(r)) marketPics.set(r, eggNode(r)); return marketPics.get(r); };

/** The view's pixel icons (the coin, the chest, the apple, the paw, the arena…), a fresh node each call; sized by the em of where they stand. */
function icon(name) {
  const n = pixelIcon(name);
  if (!n) return null;
  const size = name === 'coinChest' ? '2.2em' : '1.15em';
  n.style.width = size; n.style.height = size; n.style.verticalAlign = 'middle';
  return n;
}

/* ── The clocks ──────────────────────────────────────────────────────────────────────────────────────────────── */
function timeText(ms) {
  const s = Math.max(1, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.ceil((s % 3600) / 60);
  return h ? (m % 60 ? t('pen.hm', { h, m: m % 60 }) : t('pen.h', { h })) : s >= 60 ? t('pen.m', { m: Math.ceil(s / 60) }) : t('pen.s', { s });
}
/** The jar now: the server's amount when the view came, plus what the Linh Thú laid since, up to the cap (as raid-panel's jarNow). */
function jarNow() {
  if (!view) return 0;
  const sec = Math.max(0, (performance.now() - viewAt) / 1000);
  return view.jar >= view.jarCap ? view.jar : Math.min(view.jarCap, view.jar + view.rate / 3600 * sec);
}
/** What an egg shows now: the time left, how far it is, what a speed-up costs (free in the last minutes). */
function eggState(e, sv) {
  const left = e.hatchAt - sv, from = e.at || e.hatchAt, S = gameData.linhPen.speed;
  const free = left <= S.freeMinutes * 60000;
  const price = free ? 0 : Math.max(0, Math.ceil(left / 3600000 * S.perHour / 1000) * 1000);
  return { left, progress: Math.max(0, Math.min(1, (sv - from) / Math.max(1, e.hatchAt - from))), free, price };
}

/* ── What the view is given (the contract's update(data)) ────────────────────────────────────────────────────── */
function beastRow(c, v) {
  const f = (v.fed || {})[c.id], way = c.copies ? progressOf(c.copies) : null;
  return {
    id: c.id, rarity: c.rarity, stars: c.stars, copies: c.copies, rate: c.rate, name: nameOf(c.id),
    picture: beastPic(c.id),
    pips: way, fed: f ? { m: f.m, full: !!f.full } : null,
  };
}
function dataOf() {
  const v = view, coins = coinsNow();
  if (!v) return { view: null, home: false, coins };
  const ups = gameData.linhPen.upgrades, sv = serverNow(), shown = GomXu.jarShown();
  if (pulseWant && v.next) { pulseWant = false; pulseNow = !!v.home && coins >= v.next.price; }
  if (upCue && host.isOpen) { upCue = false; flash = true; Sound.play('coin'); clearTimeout(flashTimer); flashTimer = setTimeout(() => { flash = false; refresh(); }, FLASH_MS); }
  const eggs = eggOrder(v.eggs).map(e => {
    const s = eggState(e, sv);
    if (!eggPics.has(e.id)) eggPics.set(e.id, eggNode(e.rarity));
    return { id: e.id, rarity: e.rarity, picture: eggPics.get(e.id), leftMs: Math.round(s.left), progress: s.progress, straw: e.straw || 0, price: s.price, free: s.free };
  });
  for (const id of [...eggPics.keys()]) if (!v.eggs.some(e => e.id === id)) eggPics.delete(id);
  return {
    view: v, home: !!v.home, coins,
    level: v.level, levelMax: ups.length, form: v.level > 0 && ups[v.level - 1] ? ups[v.level - 1].form : 'straw', // (the drawing's family: the first levels' straw, then a new family every four levels)
    next: v.next || null,
    jar: { now: shown != null ? shown : jarNow(), cap: v.jarCap, rate: v.rate, paid: v.paid, dailyCap: v.dailyCap, busy: GomXu.busy() },
    slots: v.slots,
    beasts: v.beasts.map(c => beastRow(c, v)), others: v.others.map(c => beastRow(c, v)),
    mealCap: v.feed.mealCap, walkMax: v.walkMax, walkNow: walkingNow(v), walkAuto: !!v.walkAuto,
    perks: v.perks, nestMax: v.nestMax, eggs, straw: v.straw, finds: findsNow(),
    shop: { left: v.shop.left, perDay: v.shop.perDay, price: v.shop.price, pictures: { rare: marketPic('rare'), epic: marketPic('epic'), legendary: marketPic('legendary') } },
    sheetId, pulse: pulseNow, levelUpFlash: flash, upgradeSure: !!(v.next && sure === v.next.lv),
  };
}

/* ── Painting: the view is fed only while the panel is on screen ───────────────────────── */
let pen = null;
function paint() {
  if (!pen) return;
  pen.update(dataOf());
}
function refresh() { if (host && host.isOpen) paint(); }
function schedule() {
  if (queued || !host || !host.isOpen) return;
  if (typeof requestAnimationFrame !== 'function') { refresh(); return; }
  queued = requestAnimationFrame(() => { queued = 0; refresh(); });
}
/** Drop the sheet without a sound (a put, a take, a feed that walks away, the beast gone). */
function dropSheet() {
  sheetId = null;
  if (host.isOpen) paint();
}
const eggOf = id => (view ? view.eggs.find(x => String(x.id) === String(id)) : null);
const knows = id => !!view && (view.beasts.some(c => c.id === id) || view.others.some(c => c.id === id));

/* ── The view's actions: each one is what the old button did ─────────────────────────────────────────────────── */
const actions = {
  close() { PenPanel.close(); },
  collect() {
    if (GomXu.busy()) return;
    Sound.play('click');
    const go = pen.el.ref && pen.el.ref('pen-collect');
    GomXu.begin(go, jarNow());
    send('collect');
    refresh(); // (the button is grey from now on: the coin show runs)
  },
  upgrade() {
    const v = view;
    if (!v || !v.next || !v.home) return;
    const n = v.next, short = coinsNow() < n.price;
    if (sure !== n.lv) { // the first tap: "sure?" for 3 s, no call (short of coins: nothing, the view says how much is missing)
      if (short) return;
      Sound.play('click');
      sure = n.lv;
      clearTimeout(sureTimer);
      sureTimer = setTimeout(() => { if (sure === n.lv) { sure = null; refresh(); } }, SURE_MS);
      refresh();
      return;
    }
    clearTimeout(sureTimer); sure = null;
    if (short) { refresh(); return; }
    Sound.play('click');
    // a step into a new family is shown in the world (the pen rises with its new fence): the panel gets out of the way
    const ups = gameData.linhPen.upgrades, next = ups[n.lv - 1], cur = ups[v.level - 1];
    if (next && (!cur ? next.form !== 'straw' : next.form !== cur.form)) host.close();
    send('upgrade');
  },
  // (the view hands back ids as strings: the server's egg id is the number it sent)
  hatch(egg) { const e = eggOf(egg); if (!e) return; Sound.play('click'); send('hatch', { egg: e.id }); },
  speed(egg) {
    const v = view, e = eggOf(egg);
    if (!e || !v.home) return;
    if (eggState(e, serverNow()).price > coinsNow()) return;
    Sound.play('click'); send('speed', { egg: e.id });
  },
  straw(egg) {
    const v = view, e = eggOf(egg);
    if (!e || !v.home || (e.straw || 0) >= v.straw.perEgg || !(findsNow() > 0)) return;
    Sound.play('click'); send('straw', { egg: e.id });
  },
  buyEgg(rarity) {
    const v = view;
    if (!v || !v.home || !MARKET.includes(rarity) || v.shop.price[rarity] > coinsNow()) return;
    Sound.play('click'); send('buyEgg', { rarity });
  },
  openSheet(id) { Sound.play('click'); sheetId = id; paint(); },
  closeSheet() { if (knows(sheetId)) Sound.play('click'); dropSheet(); }, // (a sheet whose beast is gone closes itself, silently)
  put(id) { Sound.play('click'); send('put', { id }); dropSheet(); },
  take(id) { Sound.play('click'); send('take', { id }); dropSheet(); },
  /** Feed: the bag's best food, or (no food in the bag) says where food comes from and walks to the garden (the panel gets out of the way). */
  feed(id) {
    Sound.play('click');
    if (!hasFood(id)) host.close();
    feedMenu({ isSpirit: true, type: id });
  },
  /** A grey button that was tapped says why (the squad is full, the pen is full). */
  say(text) { Sound.play('click'); UI.toast(text); },
  /** The empty nest: eggs come from the hunting map (the panel gets out of the way). */
  openMap() {
    Sound.play('click');
    host.close();
    import('../duel/parts.js').then((p) => p.loadMap()).then((m) => m.openMap(false)).catch((e) => { console.error(e); UI.toast(t('duel.noLoad')); });
  },
  /** Walk beside me: the view says which ids walk after the tap (the walking ones plus or minus this beast, never more than the squad). */
  walk(ids) {
    if (!view || !Array.isArray(ids) || ids.length > view.walkMax) return;
    Sound.play('click');
    send('walk', { ids });
  },
};

pen = createPenView({ t, tn, icon, formatBig, timeText, ...actions });
const host = sideShell({
  view: pen,
  outsideClose: false,
  worldTaps: () => window.innerWidth >= 700, // (a side panel on a wide screen: the world behind it stays tappable)
  render: () => { pulseWant = true; send('open'); paint(); },
  onClose: () => { sheetId = null; pulseNow = false; pulseWant = false; flash = false; sure = null; clearTimeout(sureTimer); clearTimeout(flashTimer); }, // (the view is hidden, not fed; the next opening paints it again)
});
// the Gom Xèng button squashes at once on a press, before the server answers
const collectBtn = pen.el.ref && pen.el.ref('pen-collect');
if (collectBtn) collectBtn.addEventListener('pointerdown', () => { if (!collectBtn.disabled) { collectBtn.classList.remove('gom-press'); void collectBtn.offsetWidth; collectBtn.classList.add('gom-press'); } });
GomXu.onChange = () => refresh();
Profile.on(schedule); // (coins and finds move the dimmed price buttons live)
setInterval(() => { if (host.isOpen) paint(); }, TICK_MS);

export const PenPanel = {
  /** Opens the panel; `{ beast: id }` also opens that Linh Thú's sheet (a tap on it in the yard, a quest that leads to it). */
  open(opts) {
    sheetId = opts && opts.beast ? opts.beast : null; // (a sheet of an earlier opening never comes back)
    host.open();
  },
  /** A tap on a Linh Thú in the 3D world: the panel opens on tab Thú with that beast's card (the same card as from the list). */
  openSheet(id) { PenPanel.open({ beast: id }); },
  close() { host.close(); },
  get isOpen() { return host.isOpen; },
  /** An egg just given: its card shows at once (the 'pen' view that follows brings the rest). */
  addEgg(e) { if (view && e && !view.eggs.some(x => x.id === e.id)) { view.eggs = [...view.eggs, { ...e, speed: 0 }]; refresh(); } },
  heard(v) { if (view && v.level > view.level) upCue = true; view = v; viewAt = performance.now(); refresh(); },
};

export const eggIcon = r => EGG_ICON[r];
export { eggLook } from './egg-look.js';
export { GomXu }; // (panel-door.js reaches the Gom Xèng show through this file)
