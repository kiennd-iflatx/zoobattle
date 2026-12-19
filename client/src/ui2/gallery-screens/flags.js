/* Gallery demo of Flags on the roof (13) and Tease a friend's home (12): the real views with fake data (English texts from the real packs).
   Alone at /ui-gallery.html?screen=flags | flags-poor | flags-empty | flags-visitor | tease | tease-beast | tease-off. Not in the game bundle. */
import { registerScreens } from './mount.js';
import friends from '../../../../shared/i18n/en/friends.json';
import teases from '../../../../shared/i18n/en/teases.json';
import { createFlagsView } from '../../ui/flags-view.js';
import { createTeaseView } from '../../ui/tease-view.js';
import { pixelIcon } from '../../ui/icons.js';
import { faceNode } from './_fake.js';

const t = (k, p) => {
  const raw = k.startsWith('friends.') ? friends[k.slice(8)] : k.startsWith('teases.') ? teases[k.slice(7)] : k === 'spend.missing' ? 'Short {n}' : null;
  return String(raw == null ? k : raw).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] != null ? p[n] : m));
};
const tn = (k, n, p) => t(k + (n === 1 ? '.one' : '.other'), { n, ...(p || {}) });
const icon = (name) => { const n = pixelIcon(name); if (n) { n.style.width = '1.15em'; n.style.height = '1.15em'; } return n; };
const big = (n) => (n >= 1000 ? Math.floor(n / 100) / 10 + 'K' : String(n));

const flagRow = (who, name, n, line, o = {}) => ({ who, name, n, line, nemesis: false, old: 0, wait: 5 * 3600000, face: faceNode('#' + ['d88', '8c8', '88c', 'cc8'][who % 4]), ...o });
const flagData = (kind) => {
  const by = kind === 'empty' ? [] : [
    flagRow(1, kind === 'long' ? 'Extraordinarily-Long-Friend-Name-Of-The-North' : 'Bi', 7, 'here', { old: 2, nemesis: true }),
    flagRow(2, 'Phong', 3, 'practice', { old: 1 }),
    flagRow(3, 'Ngoc', 1, 'breakfast'),
    ...(kind === 'many' ? [4, 5, 6, 7].map((i) => flagRow(i, 'Friend ' + i, i, 'easy', { old: 1 })) : []),
  ];
  return { mine: kind !== 'visitor', owner: 'Nana', n: by.reduce((s, r) => s + r.n, 0), by, coins: kind === 'poor' ? 5000 : 250000, pullPrice: 10000, pulling: false };
};
const flagsDemo = (kind) => () => {
  const v = createFlagsView({ t, tn, icon, formatBig: big, close() {}, beat() {}, pullOne() {}, pullAll() {} });
  v.update(flagData(kind));
  return v.el;
};

const KINDS = ['kidnap', 'stache', 'pink', 'speaker', 'hens'];
const teaseDemo = (kind) => () => {
  const off = kind === 'off';
  const v = createTeaseView({ t, tn, icon, close() {}, pickKind() {}, pickBeast() {} });
  v.update({
    hostName: 'Bi', step: kind === 'beast' ? 'beast' : 'kinds',
    kinds: KINDS.map((id) => ({ id, disabled: off && (id === 'kidnap' || id === 'stache') })),
    beasts: [{ id: 'bear', name: 'Cube Bear' }, { id: 'fox', name: 'Extraordinarily Long Beast Name' }],
  });
  return v.el;
};

registerScreens({
  flags: flagsDemo('normal'), 'flags-poor': flagsDemo('poor'), 'flags-empty': flagsDemo('empty'), 'flags-visitor': flagsDemo('visitor'), 'flags-many': flagsDemo('many'), 'flags-long': flagsDemo('long'),
  tease: teaseDemo('kinds'), 'tease-beast': teaseDemo('beast'), 'tease-off': teaseDemo('off'),
});
