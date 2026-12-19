/* Gallery demo of the real Bag view with fake data (?screen=bag, &v=1 empty tab, &v=2 many items + long English). */
import { createBagView } from '../../ui/bag-view.js';
import { registerScreen, variant } from './mount.js';

const words = { 'hud.close': 'Close' };
const t = (k) => words[k] || k;
const FOODS = ['🍖', '🥕', '🍎', '🐟', '🌾', '🍯', '🥚', '🍄', '🍇', '🥔'];
const mk = (n, long) => Array.from({ length: n }, (_, i) => ({
  id: 'i' + i, icon: FOODS[i % FOODS.length], count: i % 7 === 6 ? '12,345' : (i % 9 === 8 ? '' : String(i * 3 + 1)),
  name: long && i === 2 ? 'Roasted Nine-Tailed Ember Fox Treat' : 'Food ' + i, picked: i === 1,
}));
const tabs = [{ id: 'food', label: 'Food', title: 'Food', on: true }, { id: 'toy', label: 'Toys', title: 'Toys', on: false }, { id: 'cup', label: 'Cups', title: 'Cups', on: false }];

function bagDemo(v = variant()) {
  const view = createBagView({ t, tn: t, icon: (n) => Object.assign(document.createElement('span'), { textContent: '🐾' }), onTab() {}, onPick() {}, onFootAction() {}, onWay() {}, onClose() {} });
  const data = [
    { title: 'Bag', tabs, items: mk(14), emptyText: null, foot: { text: 'Carrot: fills a little hunger of your companion', action: { label: 'Feed' } }, ways: [{ icon: 'paw', text: 'My animals' }] },
    { title: 'Bag', tabs, items: [], emptyText: 'Nothing in this tab yet', foot: null, ways: [{ icon: 'paw', text: 'My animals' }] },
    { title: 'Bag', tabs, items: mk(40, true), emptyText: null, foot: { text: 'Roasted Nine-Tailed Ember Fox Treat: a very long line that tells what the chosen item does for the Ancient Cloud-Walking Qilin', action: { label: 'Use it now' } }, ways: [{ icon: 'paw', text: 'My animals' }, { icon: 'paw', text: 'Open the trophy shelf' }] },
  ][v] || {};
  view.update(data);
  const dock = document.createElement('div');
  dock.className = 'ui-dock';
  dock.append(view.el);
  return dock;
}
registerScreen('bag', bagDemo, 'edge');
