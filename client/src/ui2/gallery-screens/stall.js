/* Gallery demo of the real Stall view with fake data (?screen=stall, &v=1 one shelf, &v=2 long English). */
import { createStallView } from '../../ui/stall-view.js';
import { registerScreen, variant } from './mount.js';

const words = { 'hud.close': 'Close' };
const t = (k) => words[k] || k;
const FOODS = ['🍖', '🥕', '🍎', '🐟', '🌾', '🍯', '🥚', '🍄'];
const tile = (i, long) => ({
  id: 'f' + i, name: long && i % 3 === 0 ? 'Roasted Nine-Tailed Ember Fox Treat' : 'Carrot ' + i, icon: FOODS[i % FOODS.length],
  owned: i % 3 === 1 ? String(i * 4) : '', favorite: i === 0, priceText: '\u{1FA99} ' + (1500 * (i + 1)).toLocaleString('en'),
  poor: i % 5 === 3, shortText: i % 5 === 3 ? 'Short by 1,490' : '', label: 'Buy food ' + i,
});
function stallDemo(v = variant()) {
  const view = createStallView({ t, tn: t, icon: () => Object.assign(document.createElement('span'), { textContent: '\u{1FA99}' }), onBuy() {}, onClose() {} });
  const n = (c, long) => Array.from({ length: c }, (_, i) => tile(i, long));
  view.update({ title: 'Zoo Shop', coinsText: 'Coins: 120', buyText: 'Buy', favText: 'Favourite', shelves: v === 1 ? [{ heading: null, tiles: n(8) }] : [{ heading: null, tiles: n(8, v === 2) }, { heading: 'For the Spirit Beasts', tiles: n(4, v === 2).map((x) => ({ ...x, id: 'b' + x.id })) }] });
  const dock = document.createElement('div');
  dock.className = 'ui-dock';
  dock.append(view.el);
  return dock;
}
registerScreen('stall', stallDemo, 'edge');
