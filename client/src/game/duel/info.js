/**
 * One card, big: its picture, its name, what its numbers are, whom it beats, one plain sentence. Over the hunt's screens
 * (a tap or a long press on a card) and over a match (a long press, play.js). A tap anywhere puts it away. Given the list it was
 * opened from (in that screen's order: its filter and sort), it browses it: a swipe, the ‹ › buttons at its sides or ← →, "n/N" under it; it stops at the ends.
 */
import './info.css';
import gameData from '@shared/game-data';
import { el, btn } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { pipsRow, progressOf } from '../../ui/star-pips.js';
import { copiesOfCard } from '@shared/duel/homes';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import { pictureOf, nameOf, stars, tone, STONE, eggIcon, trickAbout, trickEarn, beastAbout, strengthOf, rankOf, faceMarks, isSpirit, skillNameOf, perkAbout } from './pics.js';
import { combosLine } from './combos.js';

let open = null, keys = null;
export function closeCard() { if (open) open.remove(); open = null; if (keys) document.removeEventListener('keydown', keys); keys = null; }

const number = (icon, n, text) => { const e = el('span', 'di-n'), top = el('span', 'di-nt'); top.append(icon, el('b', '', n)); e.append(top, el('small', '', text)); return e; };
function element(id) { const E = gameData.spirits.elements[id], e = el('span', `di-el el-${id}`); e.append(pixelIcon(STONE[id]), el('b', '', E ? E.name : id)); return e; }

/** One card, as the box of words and numbers (a card not owned yet: `unknown`, its real numbers greyed so a hunter knows what it hunts for). */
function build(c) {
  const trick = c.kind === 'trick', box = el('div', `di-box ${tone(c)} ${rankOf(c)}${c.unknown ? ' unknown' : ''}${c.locked ? ' locked' : ''}`), what = v => (v === undefined ? '?' : v), head = el('div', 'di-head'), pic = el('div', 'di-pic'), nums = el('div', `di-nums${c.helped ? ' up' : ''}`);
  head.append(el('b', '', nameOf(c.id)));
  if (!trick && c.rarity) head.append(el('small', `di-rank ${c.rarity}`, t(`duel.rank_${c.rarity}`)));
  if (!trick && isSpirit(c.id)) head.append(el('small', 'di-rank spirit', t('duel.dexSpirits')));
  if (c.up === false) head.append(el('small', 'di-rank di-down', t('duel.faceDown'))); // (a card of mine laid face down: the foe sees only its back)
  const kind = trick && gameData.duel.tricks[c.id] && gameData.duel.tricks[c.id].kind;
  if (kind) head.append(el('small', `di-rank kind-${kind}`, t(`duel.kind_${kind}`))); // (Bẫy / Phép)
  pic.append(pictureOf(c, 'di-img', true), ...faceMarks(c));
  if (c.stars > 1) pic.append(stars(c.stars));
  if (!trick) nums.append(number(pixelIcon('card_hp'), what(c.hpNow !== undefined && c.hpNow < c.hp ? `${c.hpNow}/${c.hp}` : c.hp), t('duel.hp')), number(pixelIcon('card_atk'), what(c.atk), t('duel.atk')));
  nums.append(number(eggIcon(), what(c.eggs), t('duel.cost')));
  if (!trick) nums.append(number(pixelIcon('bolt'), what(c.hp === undefined ? undefined : strengthOf(c)), t('duel.power')));
  box.append(head, pic, nums);
  if (!trick && gameData.spirits.elements[c.el]) {
    const row = el('div', 'di-beats');
    row.append(element(c.el), el('span', 'di-arrow', t('duel.beats')), element(gameData.spirits.elements[c.el].beats));
    box.append(row);
  }
  if (!trick && isSpirit(c.id)) {
    const row = el('p', 'di-skill'), name = skillNameOf(c.id), perk = perkAbout(c.id);
    row.append(pixelIcon('sparkle'), el('b', '', name || nameOf(c.id)));
    if (perk) row.append(el('span', '', perk));
    box.append(row);
  }
  box.append(el('p', 'di-say', trick ? trickAbout(c.id) : !c.unknown ? beastAbout(c) : t('duel.notYet')));
  if (c.helped && c.helpUp) box.append(el('p', 'di-more di-help', t('duel.helpedBy', { n: Math.round(c.helpUp * 100) }))); // (green numbers: the losing-streak help)
  if (c.locked) {
    const row = el('p', 'di-earn'), bar = el('span', 'di-bar'), fill = el('i');
    fill.style.width = `${Math.round(c.n / c.need * 100)}%`;
    bar.append(fill, el('b', '', `${c.n}/${c.need}`));
    row.append(pixelIcon('lock'), el('span', '', trickEarn(c.id)), bar);
    box.append(row);
  }
  const sets = combosLine(c);
  if (sets) box.append(el('p', 'di-more di-sets', sets));
  if (c.more > 0) {
    const row = el('p', 'di-more', t('duel.moreForStar', { n: c.more, star: c.stars + 1 }));
    row.append(pipsRow(progressOf(copiesOfCard(gameData.duel, c.stars, c.more)), 'di-pips')); // (the copies it has, toward the next star: ▰▰▰▱)
    box.append(row);
  }
  return box;
}

/**
 * @param {HTMLElement} parent the screen it covers
 * @param {object} c a card (shared/duel); `more`: copies its next star takes; `locked`: a trick still to be earned (`n` of `need`); `unknown`: not owned yet, its numbers greyed
 * @param {object[]} [list] the cards of the screen it was opened from, in its order: the card is browsed among them
 */
export function openCard(parent, c, list, held = false) {
  closeCard();
  if (!c || !c.id) return;
  const cards = list && list.length > 1 && list.some(x => x.id === c.id) ? list : [c];
  let at = cards.findIndex(x => x.id === c.id);
  const wrap = el('div', 'di-wrap'), slot = el('div', 'di-slot'), pos = el('b', 'di-pos'), prev = btn('‹', () => go(-1), 'di-nav prev'), next = btn('›', () => go(1), 'di-nav next');
  prev.setAttribute('aria-label', t('duel.prevCard')); next.setAttribute('aria-label', t('duel.nextCard'));
  function show() {
    slot.replaceChildren(build(cards[at]));
    pos.textContent = `${at + 1}/${cards.length}`;
    prev.disabled = at === 0; next.disabled = at === cards.length - 1;
    open.setAttribute('aria-label', nameOf(cards[at].id));
  }
  function go(d) {
    const to = at + d;
    if (to < 0 || to >= cards.length) return;
    at = to; Sound.play('click'); show();
  }
  open = el('div', 'di');
  open.setAttribute('role', 'dialog');
  const born = performance.now();
  let from = null, swiped = 0;
  let armed = !held; // (opened by a long press: the finger that is still down lifting is not a tap; the next touch closes it)
  open.addEventListener('pointerdown', e => { e.stopPropagation(); from = [e.clientX, e.clientY]; armed = true; });
  open.addEventListener('pointerup', e => {
    if (!from || cards.length < 2) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    from = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = performance.now(); go(dx < 0 ? 1 : -1); }
  });
  open.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - swiped < 400) return; if (armed && performance.now() - born > 250 && !e.target.closest('.di-nav, .di-pos')) closeCard(); });
  if (cards.length > 1) { wrap.append(prev, next, slot, pos); } else wrap.append(slot);
  open.append(wrap);
  keys = e => { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); else return; e.preventDefault(); };
  document.addEventListener('keydown', keys);
  parent.append(open);
  show();
  Sound.play('pop');
}
