/** A quest row's pulse lands on the button the player SEES, not the first one in the page (a hidden twin comes first). */
jest.mock('../game/player.js', () => ({ app: {}, Player: {} }));
jest.mock('../game/auto-walk.js', () => ({ AutoWalk: {} }));
jest.mock('../game/homestead/actions.js', () => ({ Produce: {} }));
jest.mock('../game/homestead/index.js', () => ({ homesteadState: () => null }));
jest.mock('../game/state.js', () => ({ getWorld: () => null }));
jest.mock('../game/booth.js', () => ({ Booth: {} }));
jest.mock('../game/feature-hooks.js', () => ({ define() {}, call: () => null }));
jest.mock('../game/ground-tap.js', () => ({ personTapTaken() {} }));
jest.mock('../game/food-source.js', () => ({ foodSource() {}, cropPlot() {}, edgeOf() {} }));
jest.mock('../ui/hud.js', () => ({ UI: { toast() {} } }));
jest.mock('../game/homequest/state.js', () => ({ inZoo: () => false }));

import { go } from '../game/homequest/go.js';
import { app } from '../game/player.js';

const btn = (visible) => { const cls = new Set(); return { cls, getClientRects: () => (visible ? [{}] : []), offsetWidth: 1, classList: { add: c => cls.add(c), remove: c => cls.delete(c) } }; };

test('the Hunt pulse flashes the visible .duel-btn, not a hidden one before it', () => {
  const hidden = btn(false), shown = btn(true);
  global.document = { querySelectorAll: () => [hidden, shown], querySelector: () => hidden };
  app.player = {};
  go({ go: 'hunt' });
  expect(hidden.cls.has('hq-pulse')).toBe(false);
  expect(shown.cls.has('hq-pulse')).toBe(true);
});

describe('the walk to a person (Sở Thú)', () => {
  const { AutoWalk } = require('../game/auto-walk.js');
  const { Hooks: _h } = {};
  test('a stick move ends it for good: the watch does not walk after them again', () => {
    jest.useFakeTimers();
    jest.setSystemTime(0);
    const calls = [];
    require('../game/homequest/state.js').inZoo = () => true;
    const world = { people: [] };
    const other = { g: { visible: true, position: { x: 30, z: 0 } } };
    require('../game/state.js').getWorld = () => ({ people: [other] });
    app.player = { g: { position: { x: 0, z: 0 } } };
    AutoWalk.pick = () => ({}); AutoWalk.pending = {}; AutoWalk.go = () => { calls.push('go'); }; AutoWalk.walking = false; AutoWalk.handAt = 0;
    go({ go: 'zooPeople' });
    expect(calls.length).toBe(1);
    jest.advanceTimersByTime(100);
    AutoWalk.handAt = performance.now() + 50; // (the stick took it over; she stands)
    jest.advanceTimersByTime(2000);
    expect(calls.length).toBe(1);
    jest.useRealTimers();
  });
});
