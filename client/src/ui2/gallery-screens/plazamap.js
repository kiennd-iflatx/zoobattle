/* Gallery demo of the real Zoo map view with fake data (?screen=plazamap; &v=1 no places, &v=2 long English names,
   &v=3 a race round and a moment on). The picture is a canvas of 129 : 97 like the game's. */
import { createPlazaMapView } from '../../ui/plazamap-view.js';
import { registerScreen, variant } from './mount.js';
import { icon } from './_fake.js';

const W = {
  'plaza.mapTitle': 'Zoo map', 'plaza.mapClose': 'Close', 'plaza.map.tapHint': 'Tap a place to walk there',
  'plaza.map.go': 'Walk to {name}', 'plaza.map.moment': 'Walk to {name}', 'plaza.map.wildOn': 'Fighting now!',
};
const t = (k, p) => { let s = W[k] || k; if (p) for (const [a, b] of Object.entries(p)) s = s.replace('{' + a + '}', b); return s; };

function picture() {
  const c = document.createElement('canvas');
  c.width = 129 * 4; c.height = 97 * 4;
  const g = c.getContext('2d');
  g.fillStyle = '#9cbf6a'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#e2d3ac'; g.fillRect(0, c.height * 0.48, c.width, 16); g.fillRect(c.width * 0.5, 0, 16, c.height);
  g.fillStyle = '#7fb8d9'; g.fillRect(c.width * 0.08, c.height * 0.1, c.width * 0.22, c.height * 0.2);
  g.fillStyle = '#b98a54'; g.fillRect(c.width * 0.44, c.height * 0.4, 70, 70);
  g.strokeStyle = '#4a3320'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, c.width - 3, c.height - 3);
  return c;
}

const SPOTS = [['shop', 20, 22], ['stage', 50, 50], ['zone_a', 78, 24], ['zone_b', 80, 74], ['home', 22, 78], ['zone_c', 52, 14], ['stall', 36, 40]];
const NAMES = ['Shop', 'Show stage', 'Savanna', 'Ice cave', 'Home door', 'Deep forest', 'Food stall'];
const LONG = ['The Great Spirit Beast Emporium', 'Grand Show Stage of Nine Winds', 'Savanna of Roaming Thunder Lions', 'Frozen Cave of the Silent Aurora', 'Your Cosy Little Home Door', 'Whispering Ancient Forest', 'Roasted Ember Fox Food Stall'];

function demo(v = variant()) {
  const view = createPlazaMapView({ t, tn: t, icon, close() {}, goSpot() {}, goFriend() {}, goMoment() {} });
  const spots = v === 1 ? [] : SPOTS.map(([id, left, top], i) => ({
    id, icon: 'map', label: v === 2 ? LONG[i] : NAMES[i], left, top,
    sub: id === 'stage' ? 'Fighting now!' : '', subOn: id === 'stage',
  }));
  const friends = v === 1 ? [] : [{ id: 'f1', name: 'Ngoc', left: 60, top: 60 }, { id: 'f2', name: v === 2 ? 'A Friend With A Very Long Name' : 'Bao', left: 94, top: 44 }];
  const race = v === 3
    ? { rings: [{ left: 30, top: 60 }, { left: 50, top: 70 }, { left: 70, top: 55, finish: true }], next: 1, racers: [{ left: 36, top: 62, rank: 2, me: false }, { left: 44, top: 66, rank: 1, me: true }] }
    : null;
  view.update({
    picture: picture(), spots, friends, race,
    you: { left: 40, top: 52 },
    moment: v === 3 || v === 2 ? { label: v === 2 ? 'The Midnight Firefly Festival' : 'Lantern night', left: 66, top: 30 } : null,
  });
  const dock = document.createElement('div');
  dock.className = 'ui-dock';
  dock.dataset.kind = 'full';
  dock.style.height = '100vh';
  dock.append(view.el);
  return dock;
}
registerScreen('plazamap', demo, 'edge');
