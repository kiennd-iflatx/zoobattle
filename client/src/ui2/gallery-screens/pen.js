/* Gallery demo of the Pen screen: the real view with fake data (English texts from the real pack).
   Alone and full screen at /ui-gallery.html?screen=pen (&data=long | empty | many). Not in the game bundle. */
import { registerScreen } from './mount.js';
import en from '../../../../shared/i18n/en/pen.json';
import { createPenView } from '../../ui/pen-view.js';
import { pixelIcon } from '../../ui/icons.js';

const EXTRA = {
  'duel.rank_common': 'Common', 'duel.rank_uncommon': 'Uncommon', 'duel.rank_rare': 'Rare', 'duel.rank_epic': 'Epic', 'duel.rank_legendary': 'Legendary',
  'spend.missing': 'Short {n}',
};
const t = (k, p) => {
  const raw = k.startsWith('pen.') ? en[k.slice(4)] : EXTRA[k];
  return String(raw == null ? k : raw).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m));
};
const swatch = (color, round) => {
  const s = document.createElement('span');
  s.style.cssText = 'display:block;width:100%;height:100%;background:' + color + (round ? ';border-radius:50% 50% 45% 45%' : '');
  return s;
};
const card = (id, rarity, stars, rate, name, color, fed) => ({ id, rarity, stars, rate, name, color, fed: fed || null, pips: { pips: 4, filled: 2, max: false } });

function data(kind) {
  const long = kind === 'long';
  const many = kind === 'many';
  const mk = (b) => ({ ...b, picture: swatch(b.color), big: swatch(b.color) });
  const inPen = kind === 'empty' ? [] : [
    card('bear', 'epic', 3, 120, long ? 'Bearly Believable Giant Chestnut Guardian' : 'Gau Khoi', '#a8744a', { m: 1 }),
    card('tiger', 'rare', 4, 90, 'Ho Con', '#e0a040'),
    ...(many ? [card('fox', 'rare', 2, 60, 'Fox', '#d06030'), card('owl', 'common', 1, 20, 'Owl', '#8a7a68')] : []),
  ].map(mk);
  const others = kind === 'empty' ? [] : [card('rabbit', 'uncommon', 2, 40, 'Tho Bong', '#e8e0d8'), ...(many ? [card('cat', 'common', 1, 10, 'Cat', '#999'), card('cow', 'rare', 2, 55, 'Cow', '#c8b8a0')] : [])].map(mk);
  const eggs = kind === 'empty' ? [] : [
    { id: 1, rarity: 'rare', leftMs: 2700000, progress: 0.6, straw: 1, price: 100000, free: false },
    { id: 2, rarity: 'legendary', leftMs: 30000000, progress: 0.2, straw: 0, price: 350000, free: false },
    { id: 3, rarity: 'epic', leftMs: 0, progress: 1, straw: 3, price: 0, free: true },
    ...(many ? [{ id: 4, rarity: 'rare', leftMs: 900000, progress: 0.8, straw: 2, price: 20000, free: false }] : []),
  ].map((e) => ({ ...e, picture: swatch('#e8b84a', true) }));
  const coins = long ? 50000 : 1250000;
  return {
    view: {}, home: true, coins, level: 3, levelMax: 10, form: 'straw',
    next: { lv: 4, price: 800000, slots: 6, jarHours: 12, dailyCap: 5000000, hatch: 0.9 },
    jar: { now: kind === 'empty' ? 0 : 640000, cap: 1000000, rate: kind === 'empty' ? 0 : 50000, paid: 850000, dailyCap: 2000000, busy: false },
    slots: 4, beasts: inPen, others, mealCap: 3, walkMax: 2, walkNow: ['bear'], walkAuto: false,
    perks: { coins: 1.1, hatch: 0.92, nest: 1, dup: 0, star: 0 }, nestMax: 4, eggs,
    straw: { cut: 0.08, perEgg: 3 }, finds: long ? 0 : 3,
    shop: { left: 2, perDay: 3, price: { rare: 300000, epic: 600000, legendary: 1400000 }, pictures: { rare: swatch('#8ab4e8', true), epic: swatch('#b890e0', true), legendary: swatch('#f0c040', true) } },
    sheetId: new URLSearchParams(location.search).get('sheet') || null, solo: false, pulse: false, levelUpFlash: false, upgradeSure: false,
  };
}

function penDemo() {
  const kind = new URLSearchParams(location.search).get('data') || '';
  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n));
  const v = createPenView({
    t, tn: t, icon: (name) => { const n = pixelIcon(name); if (n) { n.style.width = '1.15em'; n.style.height = '1.15em'; n.style.verticalAlign = 'middle'; } return n; },
    formatBig: fmt, timeText: (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm'; },
    close() {}, collect() {}, upgrade() {}, hatch() {}, speed() {}, straw() {}, buyEgg() {},
    openSheet: (id) => { d.sheetId = id; v.update(d); }, closeSheet: () => { d.sheetId = null; v.update(d); },
    put() {}, take() {}, feed() {}, walk() {},
  });
  const d = data(kind);
  v.update(d);
  return v.el;
}

registerScreen('pen', penDemo);
