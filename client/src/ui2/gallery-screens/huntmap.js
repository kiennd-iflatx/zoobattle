/* Gallery demo of the real Hunting map view with fake data (?screen=huntmap; &v=1 not told yet, &v=2 long English names,
   &v=3 a chest pop-up). Portrait shows the picked home as a bottom card; landscape at the right. */
import { createHuntMapView } from '../../ui/huntmap-view.js';
import { registerScreen, variant } from './mount.js';
import { icon, faceNode, words } from './_fake.js';

const IDS = ['thao_nguyen', 'rung_ram', 'bien_ca', 'bang_gia', 'lang_co', 'rung_dem', 'cao_nguyen', 'nui_tien', 'nui_lua', 'bien_sau', 'rung_tien'];
const BG = ['thao-nguyen', 'rung-ram', 'bien-ca', 'bang-gia', 'lang-co', 'rung-dem', 'cao-nguyen', 'nui-tien', 'nui-lua', 'bien-sau', 'rung-tien'];
const TINT = ['#e8902c', '#4f9a2e', '#2f8fd0', '#5ab0d8', '#c8642c', '#6a5aa8', '#8c8a5a', '#7a9ad8', '#d8602c', '#2a5a9a', '#3a9a6a'];
const SPOTS = [[18, 93], [42, 86.5], [66, 80], [84, 73], [60, 66], [36, 59], [16, 52], [40, 45], [64, 38], [82, 31], [54, 21]];
const CHESTS = [[84, 90], [9, 72], [90, 50]];
const NAMES = ['Savanna', 'Deep Forest', 'Coral Sea', 'Glacier', 'Old Village', 'Night Wood', 'High Plateau', 'Spirit Peak', 'Fire Mountain', 'Abyss', 'Immortal Forest'];
const LONG = { 1: 'The Whispering Ancient Cloud-Walking Forest', 6: 'Windswept High Plateau of the Nine Winds' };
const W = {
  'duel.combo_fire': 'Fire', 'duelmap.title': 'Hunting journey', 'duel.close': 'Close', 'duelmap.target': 'Target beast', 'duelmap.fight': 'Fight', 'duelmap.free': 'Free hunt',
  'duelmap.hunt': 'Hunt!', 'duelmap.journey': 'Journey', 'duelmap.stars': 'Stars', 'duelmap.where': 'Home {n} - {region}', 'duelmap.bossTag': 'Boss',
  'duelmap.locked': 'Beat the home before it first', 'duelmap.weaker': 'This home is weaker after your losses', 'duelmap.lacking': 'Still missing here',
  'duelmap.lackNone': 'You own them all', 'duelmap.hintsTitle': 'Hints', 'duelmap.hint': '{combo}: {beast} at {where}', 'duelmap.regionDone': 'Cleared',
  'duelmap.regionNow': 'Here now', 'duelmap.regionLocked': 'Locked', 'duelmap.nextShort': '{region} {done}/{of}', 'duelmap.chestGot': 'Opened',
  'duelmap.chestReady': 'Ready', 'duelmap.chestNeed': 'Needs {n} stars', 'duelmap.chestBeast': 'You got {beast}!', 'duelmap.boss_rung_ram': 'Boss - Deep Forest',
};

function regionsOf(long) {
  return IDS.map((id, r) => {
    const here = r === 4;
    const state = r < 4 ? 'done' : here ? 'here' : 'locked';
    W['duelmap.region_' + id] = long && LONG[r] ? LONG[r] : NAMES[r];
    const nodes = SPOTS.map((_, i) => {
      const done = r < 4 || (here && i < 5);
      const now = here && i === 5;
      return {
        id: id + '#' + i, i, boss: i === 10, target: 'b' + i, targetName: i === 10 ? 'Nine-Tailed Ember Dragon King' : 'Beast ' + (i + 1), m: done ? 1 | (i % 2 ? 2 : 0) : 0,
        state: done ? 'done' : now ? 'now' : 'locked', open: done || now, row: 0,
        goals: [{ kind: 'win', text: 'Win the duel', got: done }, { kind: 'x', text: 'Win with three beasts left', tip: 'Keep your cards alive', got: false }, { kind: 'y', text: 'Win in six turns', tip: 'Hit hard', got: false }],
      };
    });
    return { id, tint: TINT[r], bg: '/duel/map/' + BG[r] + '.webp', bgThumb: '/duel/map/' + BG[r] + '-thumb.webp', stars: r < 4 ? 30 : here ? 14 : 0, of: 33, state, spots: SPOTS, chestAt: CHESTS, nodes, chests: CHESTS.map((_, k) => ({ id: id + '+' + k, k, need: 10 + k * 8, open: r < 4, got: r < 3 })) };
  });
}

function huntmapDemo(v = variant()) {
  const t = words(W);
  const view = createHuntMapView({
    t, tn: t, icon, pictureOf: (id) => faceNode(TINT[id.length % TINT.length]),
    close() {}, pickNode() {}, closeCard() {}, fight() {}, hunt() {}, freeHunt() {}, openChest() {}, hintTap() {}, regionTap() {}, popClose() {},
  });
  const regions = regionsOf(v === 2);
  const data = {
    told: v !== 1, regions, totalStars: { have: 134, of: 363 }, next: { node: 'lang_co#5', region: 4, done: 5, of: 11 },
    hints: v === 1 ? [] : [{ comboId: 'fire', beastName: 'Salamander', node: 'rung_ram#3', regionId: 'rung_ram', n: 4 }],
    have: [], figure: faceNode('#4488cc'), hostFace: faceNode('#cc8844'), selected: v === 1 ? null : 'lang_co#5', card: v === 1 ? null : 'lang_co#5', pending: false,
    look: null, pop: v === 3 ? { coins: 1250, xp: 40, beast: { id: 'b3', name: 'Horned Cube Bunny' } } : null, won: null,
  };
  view.update(data);
  setTimeout(() => view.update({ ...data }), 300);
  const dock = document.createElement('div');
  dock.className = 'ui-dock';
  dock.style.cssText = 'position:fixed;height:auto;pointer-events:auto;top:calc(var(--ui-margin) + env(safe-area-inset-top,0px));right:calc(var(--ui-margin) + env(safe-area-inset-right,0px));bottom:calc(var(--ui-margin) + env(safe-area-inset-bottom,0px));left:calc(var(--ui-margin) + env(safe-area-inset-left,0px))';
  dock.append(view.el);
  return dock;
}
registerScreen('huntmap', huntmapDemo, 'edge');
