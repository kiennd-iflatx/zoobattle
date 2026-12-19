/** The HUD of a newcomer: asleep (homequest.css `body.intro-on`), then each piece pops out; the gift box. */
import gameData from '@shared/game-data';
import { el } from '../../ui/dom.js';
import { pixelIcon, itemIcon } from '../../ui/icons.js';
import { formatGain } from '../../ui/big-number.js';
import { Sound } from '../../audio/sound.js';
import { coinBurst } from '../coin-burst.js';

/** In the order they come out. */
const PIECES = ['[data-ui="ctl-joy-zone"]', '[data-ui="hud-btn-bag"]', '[data-ui="hud-btn-mybeasts"]', '[data-ui="hud-btn-system"]', '[data-ui="ctl-hunt"]', '[data-ui="ctl-interact"]'];
const rest = ms => new Promise(r => setTimeout(r, ms));
export const itemIconOf = id => (id && gameData.items[id] ? gameData.items[id].icon : '');

export function popOut(selector, loud = true) {
  const list = [...document.querySelectorAll(selector)];
  for (const e of list) e.classList.add('in-out');
  if (loud && list.some(e => e.getClientRects().length)) Sound.play('pop');
}
/** Every piece, `ms` apart. */
export async function reveal(ms) {
  for (const p of PIECES) { popOut(p); await rest(ms); }
}

/** The gift box in the middle of the screen: it drops, shakes and opens. `opened(box)` at that moment. */
export async function giftBox(opened) {
  const box = el('div', 'in-gift'), icon = el('span', 'in-gift-box');
  icon.append(pixelIcon('gift'));
  box.append(icon);
  document.body.append(box);
  Sound.play('box_thud');
  await rest(950);
  box.classList.add('open');
  Sound.play('box_fanfare');
  opened(box);
  await rest(1500);
  box.classList.add('gone');
  setTimeout(() => box.remove(), 400);
}
/** What was in it: the thing, the coins into the purse. */
export function inBox(box, { coins, item }) {
  const it = el('span', 'in-gift-item'), sum = el('span', 'in-gift-coins');
  if (item && gameData.items[item]) it.append(itemIcon(item));
  sum.append(pixelIcon('coin'), el('b', '', formatGain(coins)));
  box.append(it, sum);
  coinBurst(sum, coins);
}
