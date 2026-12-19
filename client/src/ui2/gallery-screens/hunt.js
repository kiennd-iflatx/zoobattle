/* Gallery demo of the real Hunt view with fake data (?screen=hunt, &v=1 waiting, &v=2 long English + trick cards + map strip). */
import { createHuntView } from '../../ui/hunt-view.js';
import { faceNode, icon, words } from './_fake.js';
import { registerScreen, variant } from './mount.js';
import { dock } from '../panel.js';

const t = words({
  'duel.hunt': 'Hunt', 'duel.howTo': 'How to play', 'duel.close': 'Close', 'duel.deck': 'Deck', 'duel.fight': 'Fight',
  'duel.deckN': 'Deck {n}', 'duel.deckTitle': 'Choose your deck',
  'duel.rank_common': 'Common', 'duel.rank_uncommon': 'Uncommon', 'duel.rank_rare': 'Rare', 'duel.rank_epic': 'Epic', 'duel.rank_legendary': 'Legendary',
  'duelmap.open': 'Hunting map', 'duelmap.next': '{region}: {done}/{of} · {boss}', 'duelmap.allDone': 'Every region cleared',
  'duelmap.hint': 'One more for the {combo} set: {beast} {where}', 'duelmap.where': 'at {region} · home {n}',
  'duelmap.region_savanna': 'Savanna', 'duel.combo_stampede': 'Stampede',
});
const RARES = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const ELS = ['hoa', 'thuy', 'moc', 'kim', 'tho'];
const COLORS = ['#e8a050', '#8ab8e0', '#90c070', '#c0c0d0', '#c8a878'];
const pic = (i) => { const n = faceNode(COLORS[i % 5]); n.style.imageRendering = 'pixelated'; return n; };
const card = (i, o = {}) => ({ id: 'c' + i, kind: 'beast', el: ELS[i % 5], rarity: RARES[i % 5], stars: 1 + (i % 4), picture: pic(i), name: 'Beast ' + i, ...o });
const deck = (n, trick) => Array.from({ length: n }, (_, i) => (trick && i % 5 === 4 ? { id: 't' + i, kind: 'trick', trick: i % 2 ? 'spell' : 'trap', picture: pic(i) } : card(i)));
const homes = (long) => [0, 1, 2].map((i) => ({
  name: long ? ['Ancient Cloud-Walking Qilin Home', 'Mai Thien Hoa', 'Xuan Tho'][i] : ['Nana House', 'Bear House', 'Bunny House'][i],
  face: faceNode(['#e0a0a0', '#a0c080', '#d0b0e0'][i]), best: card(i + 2, { stars: 2 + i }), bestName: long ? 'Nine-Tailed Ember Fox' : 'Fox ' + i,
}));
const map = { next: { regionId: 'savanna', done: 2, of: 5, bossName: 'Lion King' }, hints: [{ comboId: 'stampede', beastName: 'Ostrich', regionId: 'savanna', n: 5 }], tint: '#d09040', picture: faceNode('#d09040') };

function huntDemo(v = variant()) {
  const view = createHuntView({ t, tn: t, icon, close() {}, help() {}, choose() {}, bigCard() {}, editDeck() {}, openMap() {}, fight() {} });
  view.update([
    { homes: homes(false), deck: deck(12), at: 0, map },
    { homes: null, deck: deck(12), at: 0, map: null },
    { homes: homes(true), deck: deck(12, true), at: 2, map: { ...map, hints: [map.hints[0], { ...map.hints[0], beastName: 'Nine-Tailed Ember Fox Of The Western Dunes' }] } },
  ][v] || {});
  const held = dock(view).el;
  held.style.height = '100vh';
  return held;
}
registerScreen('hunt', huntDemo, 'edge');
