/**
 * "?": how a match goes, on one page of pictures: the four steps of a turn, whom an element beats, the goal. Built from the
 * cards' own paintings and icons; every number is game-data's. Opened over the hunt's screen or over a match (which goes on).
 * The page is the pure view ui/duelhelp-view.js (target 26); this file makes the pictures, feeds it and keeps the dim area round it.
 */
import './help.css';
import gameData from '@shared/game-data';
import { el } from '../../ui/dom.js';
import { pixelIcon } from '../../ui/icons.js';
import { dock } from '../../ui2/panel.js';
import { beastCard } from '../../ui2/beast.js';
import { createDuelHelpView } from '../../ui/duelhelp-view.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import { uiUrl } from './art.js';
import { picture, STONE } from './pics.js';
import { loadDeck } from './parts.js';

let open = null; // { host, view, held }
export function closeHelp() {
  if (!open) return;
  const { host, view, held } = open;
  open = null;
  view.destroy(); held.destroy();
  host.remove();
}

/** A small card painting, tinted by its element (a step chip's picture). */
function painting(id, element) {
  const c = el('span', `dg-art el-${element}`);
  c.append(picture(id, 'dg-img'));
  return c;
}
/** A small real beast card (the kit's xs card: the painting fills the frame). */
function card(id, element) {
  const rarity = (gameData.species[id] || {}).rarity || 'common';
  const c = beastCard({ size: 'xs', pic: picture(id, 'dg-img'), rarity, element, name: '' }).el;
  c.classList.add('dh-card');
  return c;
}
/** The back of a card. */
function back() {
  const c = el('span', 'dg-art el-tho'), i = el('img', 'dg-img');
  i.src = uiUrl('card-back'); i.alt = '';
  c.append(i);
  return c;
}

/** The five elements in beating order from Kim: each beats the next. */
function ring() {
  const E = gameData.spirits.elements, ids = ['kim'];
  for (let next = E.kim.beats; next !== 'kim' && ids.length < 9; next = E[next].beats) ids.push(next);
  return ids.map(id => ({ id, name: E[id].name, icon: pixelIcon(STONE[id]) }));
}

/** What the page is told: numbers from game-data, the pictures made once. */
function data() {
  const D = gameData.duel, go = el('span', 'dh-go');
  go.textContent = '\u2192';
  go.setAttribute('aria-hidden', 'true');
  return {
    eggsPerTurn: D.eggs.perTurn, huntPerTurn: D.hunt.perTurn, counterPct: Math.round(D.fight.counter * 100), carryGoal: D.carry,
    elements: ring(),
    art: { steps: [back(), painting('chicken', 'tho'), pixelIcon('sword'), pixelIcon('hourglass')], goal: [card('pig', gameData.creatures.pig.element), go, pixelIcon('house')] },
    combo: { cards: D.combos.nong_trai.pic.map(id => card(id, gameData.creatures[id].element)), burst: pixelIcon('sparkle') },
  };
}

/** @param {HTMLElement} parent the screen it covers */
export function openHelp(parent) {
  if (open) { closeHelp(); return; }
  const host = el('section', 'dg');
  host.setAttribute('role', 'dialog'); host.setAttribute('aria-label', t('duel.howTo'));
  host.addEventListener('pointerdown', e => e.stopPropagation());
  host.addEventListener('click', e => { e.stopPropagation(); if (e.target === host) closeHelp(); }); // (a tap on the dim area; the box itself stays)
  const view = createDuelHelpView({
    t,
    onClose: closeHelp,
    onSeeBook: () => loadDeck().then(m => { closeHelp(); m.openDeck(parent, 'book'); }).catch(e => console.error(e)),
  });
  view.update(data());
  const held = dock(view);
  host.append(held.el);
  parent.append(host);
  open = { host, view, held };
  Sound.play('pop');
}
