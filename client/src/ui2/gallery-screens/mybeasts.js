/* Gallery demo of My beasts: the real view with fake data (English texts from the real pack).
   Alone and full screen at /ui-gallery.html?screen=mybeasts (&tab=deck|dex|book, &data=long | empty | many | pick). Not in the game bundle. */
import { registerScreen } from './mount.js';
import en from '../../../../shared/i18n/en/duel.json';
import enMap from '../../../../shared/i18n/en/duelmap.json';
import { createMyBeastsView } from '../../ui/mybeasts-view.js';
import { pixelIcon } from '../../ui/icons.js';

const t = (k, p) => {
  const raw = k.startsWith('duel.') ? en[k.slice(5)] : k === 'duelmap.setBadge' ? enMap.setBadge : null;
  return String(raw == null ? k : raw).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m));
};
const ELS = ['hoa', 'thuy', 'moc', 'kim', 'tho'];
const COLORS = { hoa: '#d9663a', thuy: '#5a9ad8', moc: '#6aa84f', kim: '#b8b8c8', tho: '#a8744a' };
const RANKS = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const swatch = (color) => {
  const s = document.createElement('span');
  s.style.cssText = 'display:block;width:100%;height:100%;border-radius:40%;background:' + color;
  return s;
};
const beast = (i, name) => {
  const el = ELS[i % 5];
  const hp = 40 + ((i * 37) % 90);
  const atk = 10 + ((i * 13) % 40);
  return { id: 'b' + i, kind: 'beast', name, el, rarity: RANKS[i % 5], stars: 1 + (i % 5), eggs: 1 + (i % 5), hp, atk, strength: hp * atk };
};
const NAMES = ['Rua Con', 'Gau Dat', 'Cao Lua', 'Soc Gio', 'Ech Nuoc', 'Tho Trang', 'Khi Da', 'Ho Nho', 'Nai Sung', 'Cu Meo', 'Voi Con', 'Ga Vang'];
const LONG = 'Bearly Believable Giant Chestnut Guardian of the Hollow';

function data(kind, tab) {
  const long = kind === 'long';
  const many = kind === 'many';
  const empty = kind === 'empty';
  const count = empty ? 0 : many ? 40 : 14;
  const own = Array.from({ length: count }, (_, i) => beast(i, long && i === 0 ? LONG : (NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + i : ''))));
  const tricks = [
    { id: 'banana', kind: 'trick', name: 'Banana', trick: 'trap', icon: 'banana', eggs: 1, n: 0, need: 0 },
    { id: 'bees', kind: 'trick', name: 'Bees', trick: 'bait', icon: 'sparkle', eggs: 2, n: 0, need: 0 },
    { id: 'net', kind: 'trick', name: 'Net', trick: 'trap', icon: 'net', eggs: 2, n: 1, need: 3, locked: true, count: 'win' },
  ];
  const deckBeasts = own.slice(0, 9).map((c) => c.id);
  const dex = Array.from({ length: 24 }, (_, i) => {
    const b = beast(i, NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + i : ''));
    return { id: b.id, name: i === 3 && long ? LONG : b.name, el: b.el, rarity: b.rarity, spirit: i < 8, own: own.find((c) => c.id === b.id) || null };
  });
  const combos = ['nong_trai', 'kim', 'moc', 'thuy', 'hoa', 'tho', 'long_name_set_demo', 'five_of_one'];
  return {
    tab, sort: 'power', filter: 'all', dexFilter: 'all', seenBefore: new Set(own.slice(0, 8).map((c) => c.id)), perElement: 5,
    elementNames: { hoa: 'Fire', thuy: 'Water', moc: 'Wood', kim: 'Metal', tho: 'Earth' },
    at: 0, set: [true, false, false],
    decks: [{ beasts: empty ? [] : deckBeasts, tricks: empty ? [] : ['banana'] }, { beasts: [], tricks: [] }, { beasts: [], tricks: [] }],
    own, tricks, pick: kind === 'pick' ? { id: 'b2', kind: 'beasts', i: 2 } : null,
    deckSum: own.slice(0, 9).reduce((n, c) => n + c.strength, 0),
    elementCount: Object.fromEntries(ELS.map((e) => [e, own.slice(0, 9).filter((c) => c.el === e).length])),
    combosOfDeck: empty ? [] : ['kim', 'moc'],
    dex, combos, found: ['kim', 'moc', 'long_name_set_demo'], sets: ['nong_trai'],
  };
}

const COMBO_NAMES = { combo_nong_trai: 'Farm Friends', combo_kim: 'Metal Mates', combo_moc: 'Forest Folk', combo_thuy: 'Water Wonders', combo_hoa: 'Fire Fans', combo_tho: 'Earth Pals', combo_long_name_set_demo: 'The Great Hollow Chestnut Guardians Assembly', combo_five_of_one: 'Five of a Kind' };
const tt = (k, p) => (k.startsWith('duel.combo_') && COMBO_NAMES[k.slice(5)] ? COMBO_NAMES[k.slice(5)] : t(k, p));

function demo() {
  const q = new URLSearchParams(location.search);
  const kind = q.get('data') || '';
  const d = data(kind, q.get('tab') || 'deck');
  const icon = (name) => { const n = pixelIcon(name); if (n) { n.style.width = '1.15em'; n.style.height = '1.15em'; } return n; };
  const redraw = () => v.update({ ...d });
  const v = createMyBeastsView({
    t: tt, tn: tt, icon, picture: (c) => (c.kind === 'trick' ? null : swatch(COLORS[c.el] || '#999')),
    comboIcon: () => icon('sparkle'), formatNum: (n) => String(n),
    close() {}, showTab: (id) => { d.tab = id; redraw(); }, selectDeck: (i) => { d.at = i; redraw(); }, autoDeck() {},
    tapPlace: (kindOf, i) => { d.pick = { id: 'x', kind: kindOf, i }; redraw(); }, tapOwn() {}, longPress() {},
    setSort: (s) => { d.sort = s; redraw(); }, setFilter: (f) => { d.filter = f; redraw(); }, openCombo() {}, dexFilter: (f) => { d.dexFilter = f; redraw(); },
  });
  redraw();
  return v.el;
}

registerScreen('mybeasts', demo);
