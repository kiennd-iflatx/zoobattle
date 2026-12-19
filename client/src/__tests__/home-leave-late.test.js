/**
 * Leaving a home clears the world. A message that was already on the way must be ignored,
 * not read parcels off the cleared world.
 */
jest.mock('../dev-log.js', () => ({ devLog() {} }));
jest.mock('../audio/sound.js', () => ({ Sound: { play() {}, atPeak() { return 0; } } }));
jest.mock('../game/world-life.js', () => ({ startWorldLife() {}, updateWorldLife() {}, stopWorldLife() {} }));
jest.mock('../game/homestead/index.js', () => ({ attachHomestead() {}, detachHomestead() {} })); // (it draws: three and the effects)
jest.mock('../ui/icons.js', () => ({ setIcon() {}, iconizeTree() {} }));

const el = () => ({
  style: {}, hidden: true, className: '',
  classList: { contains() { return false; }, add() {}, remove() {}, toggle() {} },
  addEventListener() {}, removeEventListener() {}, setAttribute() {}, append() {}, appendChild() {},
  getContext() { return null; }, getBoundingClientRect() { return { width: 0, height: 0, top: 0, right: 0, left: 0 }; },
});
global.window = {
  innerWidth: 800, innerHeight: 600, devicePixelRatio: 1,
  addEventListener() {}, removeEventListener() {},
  matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {} }; },
  location: { search: '', href: 'http://localhost/' },
  navigator: { userAgent: 'test', maxTouchPoints: 0 },
  performance: { now: () => 0 },
};
global.document = {
  getElementById() { return null; },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  documentElement: el(),
  body: el(),
  createElement: el,
  addEventListener() {}, removeEventListener() {},
  hidden: false,
};
global.navigator = global.window.navigator;
global.performance = global.window.performance;
global.location = global.window.location;
global.matchMedia = () => global.window.matchMedia();

const {
  leaveVillage, onStampUsed, onUseResult, updateVillage,
} = require('../game/player-zoo.js');

describe('home messages after leaving', () => {
  test('each handler ignores a late message without throwing', () => {
    leaveVillage();
    const late = [
      () => onStampUsed({ stampId: 3, uses: 2, anim: 'lid', animSec: 2 }),
      () => onUseResult({ ok: true, op: 'use', stampId: 3, fortune: 'x' }),
      () => updateVillage(),
    ];
    for (const send of late) expect(send).not.toThrow();
  });
});
