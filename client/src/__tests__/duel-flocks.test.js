/** Every crowd of every combo show (game-data comboActs `flock` beats) moves through its whole length without throwing, whichever cards are on the table, and every place it puts a beast is a number. */
import * as THREE from 'three';

// the drawing modules are not needed to walk a crowd: only the paths and the table spots are
jest.mock('../game/duel/beast.js', () => ({ makeBeast: () => null }));
jest.mock('../game/duel/props.js', () => ({ prop: () => null, isProp: () => false }));
for (const m of ['act', 'glass', 'moods', 'cards', 'sounds']) jest.mock(`../game/duel/${m}.js`, () => ({ Act: class {}, ONCE: {}, EASE: {}, lerp() {}, part() {}, rgb() {}, at() {}, glass() {}, feel() {}, colourOf() {}, call() {} }));
const { WAYS } = require('../game/duel/flock.js');
const { ComboAct } = require('../game/duel/combo-act.js');
const gameData = require('../../../shared/game-data');
const flocks = Object.entries(gameData.comboActs).flatMap(([id, a]) => a.beats.filter(b => b[1] === 'flock').map(b => [id, b[2]]));

/** What a table, a camera and the groups of cards a show runs over (a group may have no card). */
function act(groups, aspect) {
  const cam = new THREE.PerspectiveCamera(40, aspect, 0.3, 80);
  cam.position.set(0, 12, 9); cam.lookAt(0, 0, -1); cam.updateMatrixWorld();
  const slot = (s, i) => ({ x: (i - 1) * 2, z: s ? -2 : 2 });
  const self = { groups, show: { table: { slot }, stage: { camera: cam } }, cast: { me: { home: { x: 0, z: 2 } }, foe: { home: { x: 0, z: -2 } } } };
  self.spots = ComboAct.prototype.spots;
  return self;
}
const some = [[0, 0], [0, 1], [0, 2]];
const GROUPS = { full: { set: some, own: some, foes: [[1, 0], [1, 1]], hits: [[1, 1]] }, empty: { set: some, own: [], foes: [], hits: [[1, 1]] } };

test('there are crowds to check', () => expect(flocks.length).toBeGreaterThan(10));

describe.each(Object.keys(GROUPS))('cards on the table: %s', which => {
  test.each(flocks.map(([id, p], i) => [`${id} ${p.of} (${p.way})`, p]))('%s', (_, p) => {
    for (const aspect of [16 / 9, 390 / 844]) {
      const a = act(GROUPS[which], aspect), bad = [];
      const f = { max: p.n, put: (...v) => { if (!v.every(Number.isFinite)) bad.push(v); } };
      for (let k = 0; k <= 1; k += 0.02) WAYS[p.way](f, k, p, a);
      expect(bad).toEqual([]);
    }
  });
});
