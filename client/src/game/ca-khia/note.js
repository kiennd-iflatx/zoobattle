/**
 * The result of a fight, one notice in one place (top centre under the HUD, .kh-note): "{tên} cà khịa bạn!" for the one picked on,
 * THẮNG! / THUA! for the starter and a helper; the history line of the fight, the bandage minutes, a new title, and for the one picked
 * on the "Trả đũa" button (grey while my own bandage lasts). A newer result takes the place of the old one; it goes by itself.
 * Coins and XP float by themselves (the server's reward). show(result, { revenge(agent), history() }).
 */
import { card } from '../../ui2/card.js';
import { button } from '../../ui2/button.js';
import { el } from '../../ui2/dom.js';
import { setText } from '../../ui2/live.js';
import { Sound } from '../../audio/sound.js';
import { worldNow } from '../server-clock.js';
import { t, shownName } from '../../i18n.js';
import { noticeOf, titleLabel } from './rules.js';
import './sounds.js'; // (the cheer and the boo)

const SHOW_MS = 9000, SHOW_TARGET_MS = 15000;
let box = null, timer = 0, ctx = null;

function build() {
  const line = el('p', 'kh-note-line'), band = el('p', 'kh-note-band'), up = el('p', 'kh-note-up'), acts = el('div', 'kh-note-acts');
  const revengeBtn = button({ kind: 'primary', label: t('khia.revenge'), className: 'kh-go', onClick: () => { if (ctx && ctx.revenge && ctx.revenge.can) { const a = ctx.revenge.agent; hide(); ctx.on.revenge(a); } } });
  const historyBtn = button({ kind: 'ghost', label: t('khia.seeHistory'), className: 'kh-more', onClick: () => { hide(); if (ctx) ctx.on.history(); } });
  const close = button({ kind: 'icon', glyph: '✕', className: 'ui-x', label: t('social.close'), act: 'close', onClick: () => hide() });
  const frame = card({ title: t('khia.noteTitle'), band: true, section: true, action: close.el, className: 'kh-note', content: [line, band, up, acts] });
  frame.el.setAttribute('role', 'status');
  frame.el.hidden = true;
  document.body.append(frame.el);
  box = { frame, line, band, up, acts, revengeBtn, historyBtn, close };
}

export function hide() {
  clearTimeout(timer); timer = 0;
  if (box) box.frame.el.hidden = true;
}

export function show(r, on) {
  if (!box) build();
  const n = noticeOf(r, worldNow());
  ctx = { revenge: n.revenge, on };
  const name = n.title.params.name ? shownName(n.title.params.name) : '';
  box.frame.update({ title: t(n.title.key, { name }), band: true, section: true, action: box.close.el, className: `kh-note ${n.won ? 'kh-won' : 'kh-lost'}`, content: [box.line, box.band, box.up, box.acts] });
  setText(box.line, n.line ? t(n.line.key, { ...n.line.params, name: shownName(n.line.params.name) }) : '');
  box.line.hidden = !n.line;
  setText(box.band, n.min ? t('khia.bandaged', { min: n.min }) : '');
  box.band.hidden = !n.min;
  const tl = titleLabel(n.titleUp);
  setText(box.up, tl ? t('khia.titleUp', { title: t('khia.tierOf', { title: t(tl.key), tier: t(tl.tierKey) }) }) : '');
  box.up.hidden = !tl;
  const kids = [];
  if (n.revenge) {
    box.revengeBtn.update({ kind: 'primary', label: n.revenge.can ? t('khia.revenge') : t('khia.revengeLater', { min: n.revenge.min }), className: 'kh-go', disabled: !n.revenge.can, onClick: () => { if (ctx && ctx.revenge && ctx.revenge.can) { const a = ctx.revenge.agent; hide(); ctx.on.revenge(a); } } });
    kids.push(box.revengeBtn.el);
  }
  kids.push(box.historyBtn.el);
  box.acts.replaceChildren(...kids);
  box.frame.el.hidden = false;
  Sound.play(n.won ? 'khia_cheer' : 'khia_boo');
  clearTimeout(timer);
  timer = setTimeout(hide, r.role === 'target' ? SHOW_TARGET_MS : SHOW_MS);
}
