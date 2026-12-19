// The wild rare species (species-wild.js, Săn Ảnh Thú Hiếm): every model builds with the real kit and poses in every state, the moment included, by day and with its night eye glints on.
jest.mock('three/addons/utils/BufferGeometryUtils.js', () => ({ mergeGeometries: () => null }));
jest.mock('../game/ai.js', () => ({ playerDistance: () => 99 }));
jest.mock('../game/world.js', () => ({ personModel: () => null }));
jest.mock('../game/water.js', () => ({ waterBox: () => null, waterDisc: () => null, WATER_SHALLOW: 0.3 }));
const { Registry } = require('../engine/registry.js');
const { WILD_IDS } = require('../game/species-wild.js');

test('wild models build and pose', () => {
  const bad = [];
  for (const id of WILD_IDS) {
    try {
      const def = Registry.animals.get(id);
      const m = def.model(1);
      for (const state of ['moment', 'wander', 'graze', 'idle']) {
        const a = { ...m, def, state, ph: 0.3, s: 1, _shine: true };
        for (const moving of [false, true]) {
          def.headPose && def.headPose(a, moving, 1.2);
          def.pose && def.pose(a, moving, 1.2, 0.016);
        }
      }
      let n = 0; m.g.traverse(o => { if (o.isMesh) n++; });
      if (n < 8) bad.push(`${id}: only ${n} meshes`);
    } catch (e) { bad.push(`${id}: ${e.message}`); }
  }
  expect(bad).toEqual([]);
});
