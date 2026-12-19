// Every animal that sleeps or rests stays ON the ground (a flier may hover a little): no species sinks into it in any pose.
jest.mock('three/addons/utils/BufferGeometryUtils.js', () => ({ mergeGeometries: () => null }));
jest.mock('../game/pixel-fx.js', () => ({ pixelFxOn() {}, pixelFxBusy: () => false, updatePixelFx() {}, clearPixelFx() {}, warmPixelFx() {}, pixelFx() {} }));
jest.mock('../game/ambience.js', () => ({ adjustBehavior: (a, w) => w, sleepChance: () => 0, swimPace: () => 1, swimRestStretch: () => 1 }));
const ctx = new Proxy({}, { get: (t, k) => (k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => ctx), set: () => true });
global.document = { documentElement: { classList: { contains: () => false, toggle() {}, add() {}, remove() {} } }, createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
const THREE = require('three');
const { Registry } = require('../engine/registry.js');
require('../game/species.js');
require('../game/species-extra.js');
require('../game/species-redbook.js');
require('../game/species-spirit.js');
const { AnimalAI } = require('../game/ai.js');
const { bellyOf, restDrop } = require('../game/rest-rules.js');

const TOL = 0.03; // m: how far under the ground the trunk (belly and back, not head or legs) may be (the breathing bob)

/** The trunk's lowest point in the world (m), the animal posed at scale 1 on y = 0. */
const trunkLow = a => bellyOf(a) * a.g.scale.y + a.g.position.y;

test('no animal sinks into the ground in sleep, rest, idle: the trunk rests ON it, a flier hovers', () => {
  const bad = [], rows = [];
  for (const [id, def] of Registry.animals) {
    for (const state of ['idle', 'rest', 'sleep']) {
      try {
        const m = def.model(1);
        m.g.scale.multiplyScalar(0.6); // the pen and the yard resize g.scale after the spawn (a.s stays 1)
        new THREE.Group().add(m.g);
        const a = Object.assign(m, { def, type: id, state, ph: 0.3, vel: 0, stride: 0, amp: 0, lie: 0, sleep: 0, heading: 0, lookT: 9, lookY: 0, sp: { y: 0 } });
        for (let i = 0; i < 100; i++) AnimalAI.pose(a, 0.1, 2 + i * 0.1);
        const low = trunkLow(a);
        rows.push(`${id} ${state} trunk=${low.toFixed(2)}`);
        if (state === 'sleep' && !def.hover && a.legs.length === 4 && low > 0.1) bad.push(`${id}: lies ${low.toFixed(2)} m above the ground`);
        if (low < -TOL) bad.push(`${id} ${state}: trunk ${low.toFixed(2)} m under the ground`);
      } catch (e) { bad.push(`${id} ${state}: ${e.message}`); }
    }
  }
  if (process.env.REST_DUMP) console.log(rows.join('\n'));
  expect(bad).toEqual([]);
});

test('restDrop: never deeper than the belly clearance, a two-legged one crouches with shortened legs', () => {
  expect(restDrop({ legCount: 4, legH: 0.77, belly: 0.38, lie: 1 }).drop).toBeCloseTo(0.38);
  expect(restDrop({ legCount: 4, legH: 0.3, belly: 0.5, lie: 1 }).drop).toBeCloseTo(0.27);
  expect(restDrop({ legCount: 4, legH: 0.77, belly: 0.38, lie: 0 }).drop).toBe(0);
  const two = restDrop({ legCount: 2, legH: 0.95, belly: 0.9, lie: 1 });
  expect(two.drop).toBeCloseTo(0.285); expect(two.legScale).toBeCloseTo(0.7);
  expect(restDrop({ legCount: 0, legH: 0, belly: 0.2, lie: 1 })).toEqual({ drop: 0, legScale: 1 });
});
