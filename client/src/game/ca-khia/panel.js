/**
 * My Cà khịa, two tabs of the Xã hội panel (game/home-friends/panel.js asks them through the hook 'friends.tabs'; ./plugin.js answers):
 *   Danh hiệu  "Đang đeo: …", a grid of the 8 badges of game-data caKhia.titles (its pixel icon, the name, 3 tier stars, a bar to the
 *              next tier with "6/10" under it; earned = bright, a tap wears it (op 'title'), the worn one in the lit gold frame; not earned = dimmed),
 *              and a small "Tự chọn danh hiệu cao nhất" switch (op 'title' null).
 *   Lịch sử    the last lines (op 'history', newest first): the date, a win / lose icon, the server's joke of the fight in my language,
 *              the bandage minutes; an empty line before the first fight.
 * Built from the kit (tiles, stars, bar, line, switch, empty, row cards); styles ui-packs/v1/features/khia.css (kh-).
 *   mount(id, host, { send }) · me(meAnswer) · history(list)
 */
import gameData from '@shared/game-data';
import { tileGrid } from '../../ui2/tiles.js';
import { stars, empty as emptyMark } from '../../ui2/kit.js';
import { bar, line } from '../../ui2/widgets.js';
import { switchCtl } from '../../ui2/controls.js';
import { rowEl } from '../../ui2/list.js';
import { el } from '../../ui2/dom.js';
import { setText, setClass, setAttr } from '../../ui2/live.js';
import { pixelIcon } from '../../ui/icons.js';
import { localeOf, t, shownName } from '../../i18n.js';
import { titleRows, titleLabel, historyRow, historyWon } from './rules.js';

export const TAB_TITLES = 'khiaTitles', TAB_HISTORY = 'khiaHistory';
let send = null, lastMe = null, lastList = [];

/* ── Danh hiệu ─────────────────────────────────────────── */
const titlesPage = el('div', 'kh-page kh-titles-page');
const wearing = el('p', 'kh-wearing');
const wLabel = el('span', 'kh-wlabel'), wName = el('span', 'kh-wname'), wStars = stars({ value: 0, max: 3, size: 'sm' });
wStars.el.classList.add('kh-wstars');
wearing.append(wLabel, wName, wStars.el); // ("Đang đeo:" · the title, the only part that may end in "…" · its tier as stars: one line, never the word "Bạc")
const autoSw = switchCtl({ checked: true, label: '-', onChange: on => auto(on) });
const autoLine = line({ label: '-', control: autoSw.el, className: 'kh-auto' });
const grid = tileGrid({ size: 'md', items: [] });
grid.el.classList.add('kh-badges');
titlesPage.append(wearing, grid.el, autoLine);
const badges = new Map(); // title id → { pic, stars, sub, fill, num } (kept: the tile diffs by node)

function auto(on) {
  if (!send) return;
  if (on) send({ op: 'title', id: null });
  else if (lastMe && lastMe.shown) send({ op: 'title', id: lastMe.shown.id }); // (manual from now on: the one worn stays)
}
function wear(id) { if (send && lastMe && !(lastMe.title === id)) send({ op: 'title', id }); }

function badge(id) {
  let b = badges.get(id);
  if (!b) {
    const fill = bar({ value: 0, max: 1 }), num = el('span', 'kh-badge-n'), sub = el('span', 'kh-badge-sub');
    sub.append(fill.el, num);
    const pic = pixelIcon(`khia_${id}`) || el('span');
    pic.classList.add('kh-bpic');
    fill.el.classList.add('kh-bbar');
    b = { pic, stars: stars({ value: 0, max: 3, size: 'sm' }), sub, fill, num };
    b.stars.el.classList.add('kh-bstars');
    badges.set(id, b);
  }
  return b;
}

function drawTitles() {
  const me = lastMe, worn = (me && me.shown) || null, wl = titleLabel(worn);
  setText(wLabel, wl ? t('khia.wearing') : t('khia.wearingNone'));
  setText(wName, wl ? t(wl.key) : '');
  setAttr(wName, 'title', wl ? t(wl.key) : null);
  wStars.update({ value: wl ? wl.tier : 0, max: 3, size: 'sm', label: wl ? t(wl.tierKey) : null });
  setClass(wStars.el, 'is-hidden', !wl);
  setClass(wearing, 'is-none', !wl);
  const label = autoLine.querySelector('.ui-line-label');
  if (label) setText(label, t('khia.titleAuto'));
  autoSw.update({ checked: !(me && me.title), label: t('khia.titleAuto'), disabled: !me, onChange: on => auto(on) });
  const rows = titleRows(gameData.caKhia, me);
  grid.update({
    size: 'md',
    items: rows.map(r => {
      const b = badge(r.id), name = t(`khia.title_${r.id}`), isWorn = !!worn && worn.id === r.id;
      b.stars.update({ value: r.tier, max: 3, size: 'sm', label: r.tier ? t(`khia.tier_${r.tier}`) : null });
      b.fill.update({ value: r.max ? 1 : r.n, max: r.max ? 1 : r.need, label: name });
      setText(b.num, r.max ? t('khia.maxTier') : t('khia.progress', { n: r.n, need: r.need }));
      return {
        id: r.id, pic: b.pic, stars: b.stars.el, name, sub: b.sub, selected: isWorn, owned: isWorn, // (the worn one: the kit's lit gold frame + its leaf check mark on the corner; its name is on the line above)
        ...(r.tier && !isWorn ? { act: 'wear', onClick: () => wear(r.id) } : {}),
      };
    }),
  });
  rows.forEach((r, i) => { // (the kit tile has no "not earned yet" look of its own: dimmed, never a locked grey button)
    const tile = grid.el.children[i];
    if (!tile) return;
    setClass(tile, 'kh-badge', true);
    setClass(tile, 'kh-not', !r.tier);
    setClass(tile, `kh-tier-${r.tier}`, true);
    for (const k of [0, 1, 2, 3]) if (k !== r.tier) setClass(tile, `kh-tier-${k}`, false);
    const worn1 = !!worn && worn.id === r.id, tip = worn1 ? t('khia.wornTag') : r.tier ? t('khia.titleWear') : t('khia.titleLocked');
    setAttr(tile, 'title', tip);
    const ok = tile.querySelector('.ui-tile-ok');
    if (ok) { setAttr(ok, 'role', 'img'); setAttr(ok, 'aria-label', t('khia.wornTag')); setAttr(ok, 'title', t('khia.wornTag')); }
  });
}

/* ── Lịch sử ───────────────────────────────────────────── */
const histPage = el('div', 'kh-page kh-hist-page');
const histBox = rowEl('card', 'div', 'kh-hist');
histBox.setAttribute('role', 'list');
const none = emptyMark({ text: '-' });

function histItem(row, fmt) {
  const h = historyRow(row), won = historyWon(row);
  const item = el('div', 'kh-hrow');
  item.setAttribute('role', 'listitem');
  const ico = el('span', `kh-hico ${won ? 'kh-won' : 'kh-lost'}`);
  const pic = pixelIcon(won ? 'trophy' : 'dizzy');
  if (pic) { pic.classList.add('kh-hpix'); ico.append(pic); }
  setAttr(ico, 'title', t(won ? 'khia.histWin' : 'khia.histLoss'));
  const text = el('div', 'kh-htext');
  const meta = [fmt.format(new Date(h.at || Date.now())), h.params.min ? t('khia.bandMin', { min: h.params.min }) : ''].filter(Boolean).join(' · ');
  text.append(el('p', 'kh-hline', t(h.key, { ...h.params, name: shownName(h.params.name) })), el('p', 'kh-hmeta', meta));
  item.append(ico, text);
  return item;
}

function drawHistory() {
  if (!lastList.length) {
    none.update({ text: t('khia.historyEmpty'), icon: none.icon || (none.icon = pixelIcon('taunt')) });
    histPage.replaceChildren(none.el);
    return;
  }
  const fmt = new Intl.DateTimeFormat(localeOf(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  histBox.replaceChildren(...lastList.map(row => histItem(row, fmt)));
  if (histPage.firstChild !== histBox || histPage.childNodes.length !== 1) histPage.replaceChildren(histBox);
}

/** Put the page of tab `id` into `host` (the Xã hội panel's box for that tab) and ask the server for what it shows. */
export function mount(id, host, o) {
  send = o.send;
  const page = id === TAB_TITLES ? titlesPage : histPage;
  if (host.firstChild !== page || host.childNodes.length !== 1) host.replaceChildren(page);
  if (id === TAB_TITLES) drawTitles(); else drawHistory();
}
export function me(d) { lastMe = d || null; drawTitles(); }
export function history(list) { lastList = Array.isArray(list) ? list : []; drawHistory(); }
