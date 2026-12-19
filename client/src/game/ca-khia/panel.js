/**
 * My Cà khịa: the titles (the 8 of game-data caKhia.titles with my count towards the next tier; a title I have is picked to float
 * over my head in Sở Thú, op 'title'; "Tự chọn" = the highest) and the history (op 'history': the last lines, newest first, the
 * server's joke of each fight in my language). A side panel (ui/side-shell.js), opened from the Cà khịa section of the Tương tác card
 * or a result notice. open({ send }) · me(meAnswer) · history(list).
 */
import gameData from '@shared/game-data';
import { card } from '../../ui2/card.js';
import { button } from '../../ui2/button.js';
import { el } from '../../ui2/dom.js';
import { setText } from '../../ui2/live.js';
import { sideShell } from '../../ui/side-shell.js';
import { localeOf, t, shownName } from '../../i18n.js';
import { titleRows, historyRow } from './rules.js';

let shell = null, frame = null, send = null, lastMe = null, lastList = [];
const titlesBox = el('div', 'kh-titles'), histBox = el('div', 'kh-hist'), titlesHead = el('h4', 'kh-head'), histHead = el('h4', 'kh-head');
const autoBtn = button({ kind: 'secondary', label: '-', className: 'kh-title-row', onClick: () => pick(null) });
const rows = new Map();

function pick(id) { if (send) send({ op: 'title', id }); }

function drawTitles() {
  const me = lastMe, list = titleRows(gameData.caKhia, me), kids = [];
  setText(titlesHead, t('khia.titles'));
  autoBtn.update({ kind: 'secondary', label: t('khia.titleAuto'), className: 'kh-title-row', pressed: !!me && !me.title, onClick: () => pick(null) });
  kids.push(autoBtn.el);
  for (const r of list) {
    let b = rows.get(r.id);
    if (!b) { b = button({ kind: 'secondary', label: '-' }); rows.set(r.id, b); }
    const name = r.tier ? t('khia.tierOf', { title: t(`khia.title_${r.id}`), tier: t(`khia.tier_${r.tier}`) }) : t(`khia.title_${r.id}`);
    const label = r.max ? name : `${name} · ${t('khia.progress', { n: r.n, need: r.need })}`;
    b.update({ kind: 'secondary', label, className: `kh-title-row kh-tier-${r.tier}`, disabled: !r.tier, pressed: r.chosen, title: r.tier ? t('khia.titlePick') : null, onClick: () => pick(r.id) });
    kids.push(b.el);
  }
  titlesBox.replaceChildren(...kids);
}

function drawHistory() {
  setText(histHead, t('khia.history'));
  if (!lastList.length) { histBox.replaceChildren(el('p', 'kh-empty', t('khia.historyEmpty'))); return; }
  const fmt = new Intl.DateTimeFormat(localeOf(), { day: '2-digit', month: '2-digit' });
  histBox.replaceChildren(...lastList.map(row => {
    const h = historyRow(row);
    const line = t(h.key, { ...h.params, name: shownName(h.params.name) });
    return el('p', 'kh-hist-row', t('khia.histRow', { date: fmt.format(new Date(h.at || Date.now())), line }));
  }));
}

function build() {
  const close = button({ kind: 'icon', glyph: '✕', className: 'ui-x', label: t('social.close'), act: 'close', onClick: () => shell && shell.close() });
  const scroll = el('div', 'kh-scroll');
  scroll.append(titlesHead, titlesBox, histHead, histBox);
  frame = card({ title: t('khia.historyBtn'), band: true, section: true, action: close.el, className: 'kh-panel', content: [scroll] });
  const view = { el: frame.el, update: () => {}, destroy: () => frame.destroy() };
  shell = sideShell({ view, render: () => { drawTitles(); drawHistory(); }, onOpen: () => { frame.el.hidden = false; }, onClose: () => { frame.el.hidden = true; } });
}

export function open(o) {
  send = o.send;
  if (!shell) build();
  shell.open();
}
export function me(d) { lastMe = d; if (shell && shell.isOpen) drawTitles(); }
export function history(list) { lastList = Array.isArray(list) ? list : []; if (shell && shell.isOpen) drawHistory(); }
