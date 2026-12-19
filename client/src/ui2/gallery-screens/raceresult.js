/* Gallery demo of the real race result view with fake data (?screen=raceresult, &v=1 eight racers, &v=2 long English not-finished rows, &v=3 Đua Thú variant). */
import { createRaceResultView } from '../../ui/raceresult-view.js';
import { faceNode, icon, words } from './_fake.js';
import { registerScreen, variant } from './mount.js';
import { dock } from '../panel.js';

const t = words({
  'cloud.lane.resultHead': 'Cloud Race results', 'cloud.done': 'Done', 'cloud.again': 'Race again', 'cloud.gone': 'Left', 'cloud.notHome': 'Not home', 'cloud.secs': '{s}s',
  'cloud.lane.payFirst': 'First of the day', 'cloud.lane.colRank': 'Rank', 'cloud.lane.colRacer': 'Racer', 'cloud.lane.colTime': 'Time', 'cloud.lane.colReward': 'Reward', 'cloud.lane.payShare': 'Share {pct}%', 'social.you': 'You',
  'racep.resultHead': 'Animal Race results', 'racep.btnDone': 'Done', 'racep.btnAgain': 'Race again', 'racep.resultLeft': 'Left', 'racep.resultOut': 'Not home',
});
const COLORS = ['#e8a050', '#d0d0d0', '#a07040', '#c0a080', '#90c070', '#8ab8e0', '#d89090', '#c8a878'];
const NAMES = ['Soc Bong', 'Nana', 'Gau Nau', 'Meo U', 'Bi', 'Tu', 'Mai', 'Hoa'];

function resultDemo(v = variant()) {
  const n = v === 1 ? 8 : 4;
  const long = v === 2;
  const rows = Array.from({ length: n }, (_, i) => ({
    id: 'r' + i, rank: i + 1, name: long && i === 0 ? 'Ancient Cloud-Walking Qilin Rider' : NAMES[i], beastName: long ? 'Nine-Tailed Ember Fox' : 'Fox', me: i === 1,
    ms: 81450 + i * 2300, done: !(long && i >= 2), left: long && i === 3, picture: Object.assign(faceNode(COLORS[i]), { className: 'pix' }),
  }));
  const view = createRaceResultView({ t, tn: t, icon, done() {}, again() {}, formatGain: (c) => '+' + c, formatXp: (x) => '+' + x + ' XP', variant: v === 3 ? 'race' : 'cloud' });
  view.update({ raceId: 1, zoo: false, rows, pay: { coins: 150, xp: 200, first: long, sharePct: long ? 50 : null, rank: 2 } });
  const held = dock(view);
  held.el.style.height = '100vh';
  return held.el;
}
registerScreen('raceresult', resultDemo, 'edge');
