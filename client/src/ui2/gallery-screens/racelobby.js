/* Gallery demo of the real Animal Race lobby view with fake data (?screen=racelobby, &v=1 joined, &v=2 long English / no own beast, &v=3 open lobby to join). */
import { createRaceLobbyView } from '../../ui/racelobby-view.js';
import { faceNode, icon, words } from './_fake.js';
import { registerScreen, variant } from './mount.js';
import { dock, panel } from '../panel.js';

const t = words({
  'racep.lobbyAria': 'Race lobby', 'racep.labelMount': 'Mount', 'racep.labelSwap': 'Swap your mount', 'racep.labelMine': 'Your Spirit Beast', 'racep.labelZoo': 'Zoo animals (rent)',
  'racep.tagMine': 'Yours', 'racep.tagFree': 'Free', 'racep.tagCompanion': 'Companion', 'racep.btnOpen': 'Open race lobby', 'racep.btnJoin': 'Join', 'racep.btnLeaveLobby': 'Leave',
  'racep.leaveLobbyTitle': 'Leave the lobby', 'racep.btnSwapLong': 'Swap mount', 'racep.btnSwapNamed': 'Swap {name}', 'racep.btnDone': 'Done', 'racep.headTitle': 'Race lobby',
  'racep.secret': 'The stops stay secret until the start.', 'racep.statusCount': 'Starting in {s}s', 'racep.statusWait': '{n} of {min} racers · {s}s',
  'racep.lobbyDesc': '{who} opened a race: {n}/{max} racers. {wait}', 'racep.startsIn': 'Starts in {s}s', 'racep.needMore': 'Needs {min} racers, {s}s left', 'racep.someone': 'Someone',
 
});
const COLORS = ['#e8a050', '#8ab8e0', '#90c070', '#c0c0d0', '#c8a878', '#d89090'];
const pic = (i) => { const n = faceNode(COLORS[i % COLORS.length]); n.style.imageRendering = 'pixelated'; return n; };
const ZOO = ['Zebra', 'Lion', 'Brown Bear', 'Antelope', 'Wolf', 'Polar Bear', 'Hippo', 'Giraffe'];

function lobbyDemo(v = variant()) {
  const long = v === 2;
  const mine = v === 2 ? [] : [{ id: 'own', name: long ? 'Ancient Cloud-Walking Qilin' : 'River Serpent', picture: pic(0), stars: 3, tip: '' }];
  const zoo = ZOO.map((n, i) => ({ id: 'z' + i, name: long && i % 2 ? n + ' of the Western Dunes' : n, picture: pic(i + 1), cost: i < 3 ? 'free' : 'rent', rent: 15000 + 5000 * (i % 2) }));
  const names = ['Nana', 'Bi', 'Tu', 'Mai'];
  const racers = (n) => names.slice(0, n).map((name, i) => ({ id: 'r' + i, name: long && i === 1 ? 'Super Long Racer Name' : name, mountId: 'z' + i, mountName: ZOO[i], picture: pic(i + 2), mine: i === 0 }));
  const base = { online: true, maxRacers: 4, minRacers: 2, secondsLeft: 18, why: '', mounts: { mine, zoo }, pickedId: 'own', picked: { name: 'River Serpent', skillLine: 'Dash: +40% speed for 1 second', need: { text: 'Needs 1 carrot', lacking: v === 2 } } };
  const data = [
    { ...base, phase: 'idle', joined: false, racers: [] },
    { ...base, phase: 'invite', joined: true, organizer: 'Nana', racers: racers(3), swapOpen: false },
    { ...base, phase: 'idle', joined: false, racers: [], picked: { name: 'Zebra', skillLine: 'A very long skill line that goes on and on to check the wrapping of the hint text in English', need: { text: 'Needs 12,000 coins', lacking: true } } },
    { ...base, phase: 'invite', joined: false, organizer: 'Nana', racers: racers(2) },
  ][v] || {};
  const view = createRaceLobbyView({ t, tn: t, icon, formatBig: (n) => (n / 1000) + 'K', pickMount() {}, open() {}, join() {}, leave() {}, toggleSwap() {} });
  view.update(data);
  const frame = panel({ kind: 'side', title: 'Animal Race', onClose() {}, body: [view.el] });
  const held = dock(frame);
  held.el.style.height = '100vh';
  return held.el;
}
registerScreen('racelobby', lobbyDemo, 'edge');
