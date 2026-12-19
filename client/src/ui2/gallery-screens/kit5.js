/* Gallery demos of the kit round 5 (?screen=kit5-parts | kit5-above, &v=): leaf button, row tile with a picture box, the
   coins line, a pill floating above a panel. Dev only. */
import { dock, panel } from '../panel.js';
import { button } from '../button.js';
import { purse, floatPill } from '../widgets.js';
import { tileGrid } from '../tiles.js';
import { registerScreen, variant } from './mount.js';

const pic = (t) => Object.assign(document.createElement('span'), { textContent: t });

/* kit5-parts: a side panel with the coins line in its header and four row tiles (leaf Buy buttons, one short of coins). */
function partsDemo(v = variant()) {
  const grid = tileGrid({
    size: 'row',
    items: ['Fish', 'Meat', 'Carrot (a long English name)', 'Seeds'].map((name, i) => ({
      id: 'f' + i, layout: 'row', pic: pic(['\u{1F41F}', '\u{1F356}', '\u{1F955}', '\u{1F33E}'][i]), n: i ? '' : '2', name, sub: (8 + i) + ' coins',
      buy: button({ kind: 'leaf', label: i === 3 ? 'Short 4' : 'Buy', poor: i === 3 }).el, poor: i === 3, fav: i === 2, flag: i === 2 ? 'Favourite' : '',
    })),
  });
  const frame = panel({ kind: v === 1 ? 'full' : 'side', fit: 'content', title: 'Food stall', actions: [purse({ text: 'Coins: 120' }).el], closeLabel: 'Close', body: [grid.el] });
  const held = dock(frame).el;
  held.style.height = '100vh';
  return held;
}
registerScreen('kit5-parts', partsDemo, 'edge');

/* kit5-above: a full panel with a pill stacked over it (the Hunt map pill, target 23). */
function aboveDemo() {
  const strip = floatPill({ label: 'Hunting map', sub: 'Savanna: 2/5 · Lion King', pic: pic('\u{1F5FA}'), icon: pic('\u{1F5FA}'), onClick() {} });
  const frame = panel({ kind: 'full', fit: true, title: 'Hunt', above: strip, closeLabel: 'Close', body: [button({ kind: 'gold', label: 'Fight' }).el] });
  const held = dock(frame).el;
  held.style.height = '100vh';
  return held;
}
registerScreen('kit5-above', aboveDemo, 'edge');
