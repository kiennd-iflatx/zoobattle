/**
 * The combos (shared/duel/combos.ts) as the screens show them: the round icon (the beasts' paintings), the name, the one
 * sentence, the big card; the strip on the deck's screen and the Sổ Bộ, a tab of it, are drawn by ui/mybeasts-view.js (fed by deck.js). Plain page elements.
 */
import './combos.css';
import gameData from '@shared/game-data';
import { isBig, sizeOf, combosIn, combosWith } from '@shared/duel/combos';
import { el } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { formatGain, formatNum } from '../../ui/big-number.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import { pictureOf, nameOf, STONE } from './pics.js';

const D = gameData.duel, RING_R = 34;
export const comboName = id => t(`duel.combo_${id}`);
/** What is shouted as it goes off. */
export const comboShout = id => t(`duel.combo_${id}_shout`);
/** The numbers its sentence asks for, from what it does. */
function numbers(id) {
  const out = {}, pct = v => Math.round(v * 100);
  for (const e of D.combos[id].fx) {
    if (e.op === 'boost') out.boost = formatNum(e.mult);
    else if (e.op === 'heal') out.heal = pct(e.share);
    else if (e.op === 'hurt') out.hurt = pct(e.share);
    else if (e.op === 'egg') out.eggs = e.n;
    else if (e.op === 'steal') out.steal = e.n;
  }
  return out;
}
export const comboAbout = id => t(`duel.combo_${id}_does`, numbers(id));
/** Its colour: the element's, else gold (big) or orange (small). */
export const comboTone = id => { const c = D.combos[id]; return c.kind === 'element' ? `el-${c.of}` : isBig(c) ? 'cb-gold' : 'cb-warm'; };
const pic = (id, cls) => pictureOf({ id, kind: D.tricks[id] ? 'trick' : 'beast' }, cls);

/** Its round icon: one painting, a second one small by it. */
export function comboIcon(id, cls = '') {
  const c = D.combos[id], e = el('span', `cb-ic ${comboTone(id)} ${cls}`), round = el('span', 'cb-round');
  if (c.kind === 'ring') { e.classList.add('ring'); c.of.forEach((x, i) => { const s = pixelIcon(STONE[x]), a = (-90 + i * 360 / c.of.length) * Math.PI / 180; s.style.left = `${50 + Math.cos(a) * RING_R * 0.62}%`; s.style.top = `${50 + Math.sin(a) * RING_R * 0.62}%`; round.append(s); }); }
  else round.append(pic(c.pic[0], 'cb-img'));
  e.append(round);
  if (c.kind === 'element') { const s = el('span', 'cb-small'); s.append(pixelIcon(STONE[c.of])); e.append(s); }
  else if (c.pic[1] && c.kind !== 'ring') { const s = el('span', 'cb-small'); s.append(pic(c.pic[1], 'cb-img')); e.append(s); }
  return e;
}
/** The pictures of what makes it: [{ id } a card | { stone } an element | { or: [ids] } any of these]. */
function partsOf(id) {
  const c = D.combos[id];
  if (c.kind === 'element') return Array.from({ length: sizeOf(c) }, () => ({ stone: c.of }));
  if (c.kind === 'ring') return c.of.map(stone => ({ stone }));
  if (c.kind === 'pair') return c.of.map(list => ({ id: list[0] }));
  return [...c.of.map(x => ({ id: x })), ...(c.trick ? [{ id: c.trick, trick: true }] : [])];
}

/* ── One, big ───────────────────────────────────────────── */
let open = null;
export function closeCombo() { if (open) open.remove(); open = null; }
/** @param {HTMLElement} parent the screen it covers @param {{ have?: string[], found?: boolean }} more the cards of mine that count; `found` false: its name is not told yet */
export function openCombo(parent, id, { have = [], found = true } = {}) {
  closeCombo();
  const c = D.combos[id], box = el('div', `di-box cb-box ${comboTone(id)}${found ? '' : ' unknown'}`), head = el('div', 'di-head'), top = el('div', 'cb-top'), row = el('div', 'cb-parts');
  head.append(el('b', '', found ? comboName(id) : '?'));
  if (found) head.append(el('small', 'cb-shout', comboShout(id)));
  top.append(comboIcon(id, 'big'));
  partsOf(id).forEach((p, i) => {
    const e = el('span', `cb-part ${p.stone ? `el-${p.stone}` : ''}${p.trick ? ' trick' : ''}${have.includes(p.id) ? ' have' : ''}`);
    if (i && (c.kind === 'ring' || p.trick || c.kind === 'pair')) row.append(el('i', 'cb-plus', c.kind === 'ring' ? '➜' : '+'));
    if (p.stone) e.append(pixelIcon(STONE[p.stone])); else { e.append(pic(p.id, 'cb-img')); e.title = nameOf(p.id); }
    row.append(e);
  });
  box.append(head, top, el('p', 'cb-how', t(`duel.how_${c.kind}`)), row, el('p', 'di-say', found ? comboAbout(id) : t('duel.comboHint')), el('p', 'di-more', t(isBig(c) ? 'duel.comboBig' : 'duel.comboSmall')));
  open = el('div', 'di');
  open.setAttribute('role', 'dialog'); open.setAttribute('aria-label', found ? comboName(id) : '?');
  const born = performance.now();
  open.addEventListener('pointerdown', e => e.stopPropagation());
  open.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - born > 250) closeCombo(); });
  open.append(box);
  parent.append(open);
  Sound.play('pop');
}

/* ── The deck's strip ───────────────────────────────────── */
/** The combos a deck can make: [{ id, have }], `have` the ids of the cards of mine that count (its big card marks them). The screen (ui/mybeasts-view.js) draws the icons. */
export function deckCombos(beasts, tricks) {
  return combosIn(D, beasts, tricks).map(x => ({ id: x.id, have: [...x.have.map(c => c.id), ...beasts.filter(c => D.combos[x.id].kind === 'group' && D.combos[x.id].of.includes(c.id)).map(c => c.id), ...tricks] }));
}
/** The names of the combos a card is in, for its big card; '' when none. */
export function combosLine(card, most = 3) {
  const ids = combosWith(D, card).filter(id => D.combos[id].kind !== 'ring');
  return ids.length ? t('duel.comboIn', { list: ids.slice(0, most).map(comboName).join(', ') + (ids.length > most ? '…' : '') }) : '';
}

/** Combos fired for the first time, and the gift: a small card that goes on a tap or by itself. */
export function comboGift({ combos, coins, xp }) {
  const e = el('div', 'cb-gift'), icons = el('span', 'cb-gifticons'), words = el('span', 'cb-giftwords'), pay = el('span', 'cb-giftpay'), away = () => e.remove();
  icons.append(...combos.map(id => comboIcon(id)));
  pay.append(pixelIcon('coin'), el('b', '', formatGain(coins)), el('b', '', `+${xp} XP`));
  words.append(el('b', 'cb-gifthead', t('duel.comboNew')), el('b', 'cb-giftname', combos.map(comboName).join(', ')), pay);
  e.append(icons, words);
  e.addEventListener('pointerdown', ev => { ev.stopPropagation(); away(); });
  setTimeout(away, 7000);
  Sound.play('combo_burst');
  return e;
}

/** Every combo id, the big ones first (Sổ Bộ). */
export const allComboIds = () => { const ids = Object.keys(D.combos), big = ids.filter(id => isBig(D.combos[id])); return [...big, ...ids.filter(id => !big.includes(id))]; };
