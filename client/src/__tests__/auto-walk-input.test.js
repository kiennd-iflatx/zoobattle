/** A walk the game starts ends for good when the player steers (stick or key); a far SERVER correction only re-plans a `resume` walk. */
class Fake { constructor() { this.hidden = false; this.classList = { add() {}, remove() {}, toggle() {} }; } append() {} replaceChildren() {} addEventListener() {} }
jest.mock('three', () => ({ RingGeometry: class { rotateX() {} }, MeshBasicMaterial: class {}, Mesh: class {} , DoubleSide: 0 }));
jest.mock('../game/state.js', () => ({ getWorld: () => ({ walk: [{ x1: -50, x2: 50, z1: -50, z2: 50, y: 0 }], playerObst: [], dynamicRoot: { add() {} } }) }));
jest.mock('../game/player.js', () => ({ app: { player: { g: { position: { x: 0, y: 0, z: 0 } }, busy: null, state: 'stand' }, link: null } }));
jest.mock('../game/games.js', () => ({ Games: { playing: () => false, keepOuts: () => [] } }));
jest.mock('../game/map-marks.js', () => ({ mapMarks: { add() {} } }));
jest.mock('../audio/sound.js', () => ({ Sound: { play() {} } }));
jest.mock('../ui/layers.js', () => ({ Layers: { bottom: { add() {} } } }));
jest.mock('../ui/dom.js', () => ({ el: () => new Fake() }));
jest.mock('../ui/icons.js', () => ({ pixelIcon: () => null }));

import { AutoWalk } from '../game/auto-walk.js';
import { app } from '../game/player.js';

const me = () => app.player.g.position;
const stand = (x, z) => { me().x = x; me().z = z; };
const none = { mx: 0, mz: 0, len: 0 };
const stick = { mx: 1, mz: 0, len: 1 };
function start(opts) { stand(0, 0); expect(AutoWalk.pick(20, 0).error).toBeUndefined(); AutoWalk.go(opts); expect(AutoWalk.walking).toBe(true); AutoWalk.steer(app.player, none); }

test('a stick move ends the walk for good: letting go does not resume it', () => {
  start({ quiet: true });
  AutoWalk.steer(app.player, stick);
  expect(AutoWalk.walking).toBe(false);
  AutoWalk.steer(app.player, none);
  expect(AutoWalk.walking).toBe(false);
});
test('a stick move during the carry-home (resume) walk ends it for good', () => {
  start({ quiet: true, resume: true });
  AutoWalk.steer(app.player, stick);
  stand(me().x + 5, 0); // (the player's own steering moved her far between two frames, e.g. a slow frame)
  AutoWalk.steer(app.player, none);
  expect(AutoWalk.walking).toBe(false);
});
test('a far server correction during the resume walk plans again', () => {
  start({ quiet: true, resume: true });
  stand(10, 0);
  AutoWalk.steer(app.player, none);
  expect(AutoWalk.walking).toBe(true);
});
test('a far correction of a plain walk ends it', () => {
  start({ quiet: true });
  stand(10, 0);
  AutoWalk.steer(app.player, none);
  expect(AutoWalk.walking).toBe(false);
});
