/* Gallery demo of the real Wardrobe view with fake data (?screen=wardrobe; &v=1 long English, &v=2 empty part, &v=3 poor purse, &v=4 hair colour dots). The 3D stage is a placeholder box. */
import { createWardrobeView } from '../../ui/wardrobe-view.js';
import vi from '../../../../shared/i18n/vi/wardrobe.json';
import { icon } from './_fake.js';
import { registerScreen, variant } from './mount.js';

const words = { 'wardrobe.title': 'Wardrobe', 'wardrobe.close': 'Close' };
const t = (k) => words[k] || k;
const TABS = [['me', 'players', 'Character'], ['hair', 'hair', 'Hair'], ['face', 'face', 'Face'], ['hat', 'item:cap_red', 'Hat'], ['body', 'item:tee_red', 'Top'], ['legs', 'item:jeans', 'Pants'], ['back', 'item:bag_green', 'Backpack'], ['aura', 'item:stars', 'Aura'], ['feet', 'item:pawPrints', 'Feet']];
const COLOURS = ['#6b4a2a', '#2a2a2a', '#c8a050', '#b04030', '#e8c8a0', '#4060b0', '#40a060', '#a060c0', '#f0f0f0', '#e080a0'];
const art = (c) => {
  const s = document.createElement('span');
  s.style.cssText = `display:block;width:100%;height:100%;background:linear-gradient(135deg,${c},#fff8);`;
  return s;
};
const tileRows = (n, long) => Array.from({ length: n }, (_, i) => ({
  id: 'i' + i, name: long && i % 3 === 0 ? 'Fluffy Ember Fox Winter Coat' : i % 2 ? 'Wool Sweater ' + i : 'Bear Hat ' + i,
  state: i === 0 ? 'owned' : i % 5 === 4 ? 'locked' : i % 4 === 3 ? 'short' : 'sale',
  worn: i === 0, tried: i === 1, tag: i === 0 || i % 5 === 4 ? '' : '\u{1FA99} ' + (250 * (i + 1)).toLocaleString('en'),
  pic: art(COLOURS[i % COLOURS.length]),
}));
function wardrobeDemo(v = variant()) {
  const view = createWardrobeView({ t, tn: t, icon, close() {}, tab() {}, chip() {}, tile() {}, dot() {}, buy() {} });
  const tabs = TABS.map((x, i) => ({ id: x[0], icon: x[1], label: v === 1 ? x[2] : vi['tab_' + x[0]], on: i === (v === 4 ? 1 : 0) }));
  view.update({
    title: v === 1 ? 'Wardrobe' : vi.title, coinsText: '\u{1FA99} 12,450', tabs,
    chips: [{ id: 'a', label: v === 1 ? 'Character' : vi.place_character, on: true }, { id: 'b', label: v === 1 ? 'Body shape' : vi.place_h_shape, on: false }],
    why: '', dots: v === 4 ? COLOURS.map((c, i) => ({ id: 'c' + i, colour: c, on: i === 0, state: i === 3 ? 'sale' : '', title: c })) : null,
    dusk: false, scrollKey: 'character', tiles: v === 2 ? [] : tileRows(v === 3 ? 6 : 18, v === 1),
    offer: { button: { label: '\u{1FA99} 500', state: v === 3 ? 'short' : 'ready', missText: '250' }, note: '' },
  });
  const stage = view.stage;
  const ph = document.createElement('div');
  ph.style.cssText = 'position:absolute;inset:8% 25% 22%;background:#caa;border-radius:8px;opacity:.6';
  stage.prepend(ph);
  const dock = document.createElement('div');
  dock.className = 'ui-dock';
  dock.style.cssText = 'position:fixed;inset:var(--ui-margin);height:auto';
  dock.append(view.el);
  return dock;
}
registerScreen('wardrobe', wardrobeDemo, 'edge');
