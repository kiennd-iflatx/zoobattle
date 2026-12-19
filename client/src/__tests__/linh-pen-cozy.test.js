/** Chuồng Linh Thú's cozy pen: each level of the upgrades builds, every upgrade adds something to see, and the nest has a spot for every egg it may hold. */
jest.mock('../ui/dom.js', () => ({ viewport: { w: 800, h: 600 } }));
jest.mock('../audio/sound.js', () => ({ Sound: new Proxy({}, { get: () => () => {} }) })); // (a 3D-only test: no audio)
import gameData from '@shared/game-data';
import { homestead } from '@shared/homestead';
import { buildCozyPen, lookOf, NEST, NEST_SPOTS, LOOSE_SPOTS, SOLIDS, HW, HD, GATE, GATE_AT } from '../game/linh-pen/pen-cozy.js';
import { penFence, disposeFence, FENCE_FORMS } from '../game/linh-pen/pen-fence.js';

const L = gameData.linhPen;
const meshes = pen => { let n = 0, tris = 0; pen.group.traverse(o => { if (o.isMesh) { n++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); return { n, tris }; };

describe('the cozy pen', () => {
  it('has a nest spot for every egg the nest may hold, all inside the nest', () => {
    const most = L.nest.base + Object.values(L.perks).reduce((m, p) => Math.max(m, (p.nest || 0) * p.max), 0);
    expect(NEST_SPOTS.length).toBeGreaterThanOrEqual(most);
    for (const [x, z] of NEST_SPOTS) expect(Math.hypot(x, z)).toBeLessThan(NEST.r - 0.2);
  });
  it('stands the nest in the middle of the fence, small, and leaves the gate lane free', () => {
    const [x1, z1, x2, z2] = homestead().pieces.find(p => p.kind === 'plot').rect, S = L.shrine, a = S.face * Math.PI / 180;
    const wx = S.x + (NEST.x * Math.cos(a) + NEST.z * Math.sin(a)) * S.scale, wz = S.z + (-NEST.x * Math.sin(a) + NEST.z * Math.cos(a)) * S.scale;
    expect(Math.abs(wx - (x1 + x2) / 2)).toBeLessThan(0.3); expect(Math.abs(wz - (z1 + z2) / 2)).toBeLessThan(0.3);
    expect(Math.PI * NEST.r * NEST.r / (4 * HW * HD)).toBeLessThan(0.15);
    expect(GATE_AT.z).toBeCloseTo(NEST.z, 0); // (the gate looks straight at the nest: LOOSE_SPOTS and the lane are free of it)
  });
  it('starts the loose Linh Thú on open floor: inside the fence, clear of the nest', () => {
    expect(LOOSE_SPOTS.length).toBeGreaterThanOrEqual(5);
    for (const [x, z] of LOOSE_SPOTS) {
      expect(Math.abs(x)).toBeLessThan(HW - 0.4); expect(z).toBeGreaterThan(-HD); expect(z).toBeLessThan(HD - 0.4);
      expect(Math.hypot(x - NEST.x, z - NEST.z)).toBeGreaterThan(NEST.r + 0.3);
      for (const [x1, z1, x2, z2] of SOLIDS) expect(x > x1 - 0.3 && x < x2 + 0.3 && z > z1 - 0.3 && z < z2 + 0.3).toBe(false);
    }
  });
  it('has no wall of its own but the nest (the plot\'s fence is the homestead\'s: one drawn by the pen, by its family)', () => {
    expect(SOLIDS.length).toBe(1);
    const [x1, z1, x2, z2] = SOLIDS[0];
    expect(x2 - x1).toBeLessThan(2); expect(z2 - z1).toBeLessThan(2);
    expect(homestead().pieces.find(p => p.id === 'plot_rope').style).toBe('pen');
  });
  it('stands its gate in the plot\'s opening, facing out of the plot (south, onto the road), not inside the pen', () => {
    const S = L.shrine, opening = [-4.8, -2.4], a = S.face * Math.PI / 180; // (homestead plot_rope: the gap in its south side, z = -6)
    expect(S.gate[1]).toBe(-6);
    const wx = S.x + (GATE_AT.x * Math.cos(a) + GATE_AT.z * Math.sin(a)) * S.scale, wz = S.z + (-GATE_AT.x * Math.sin(a) + GATE_AT.z * Math.cos(a)) * S.scale;
    expect(wz).toBeCloseTo(-6, 1);
    expect(wx - GATE * S.scale / 2).toBeLessThanOrEqual(opening[0] + 0.1); expect(wx + GATE * S.scale / 2).toBeGreaterThanOrEqual(opening[1] - 0.1);
    expect(GATE_AT.x).toBeLessThan(-HW); // (outside the straw floor, at the plot's edge)
  });
  it('names a family and a step for every level, in order straw → bamboo → stone → jade → cloud → crystal', () => {
    const seen = [];
    for (let lv = 0; lv <= 20; lv++) { const { form, step } = lookOf(lv); if (seen[seen.length - 1] !== form) seen.push(form); expect(step).toBeGreaterThanOrEqual(0); expect(step).toBeLessThanOrEqual(3); }
    expect(seen).toEqual(['straw', 'bamboo', 'stone', 'jade', 'cloud', 'crystal']);
    expect(lookOf(0)).toEqual({ form: 'straw', step: 0 });
  });
  it('builds every level (0 to 20) in a handful of draw calls, each step of a family richer than the one before; the fence draws for every family', () => {
    const last = {};
    for (let lv = 0; lv <= 20; lv++) {
      const pen = buildCozyPen(lv), { n, tris } = meshes(pen), { form, step } = lookOf(lv);
      expect(n).toBeLessThan(14); // (merged: one mesh for the still parts, one for the lights, a few live ones)
      if (step > 0) expect(tris).toBeGreaterThan(last[form]);
      last[form] = tris;
      expect(pen.jar.userData.live).toBe(true);
      pen.dispose();
    }
    const h = { origin: { x: 0, z: 0 }, data: homestead() };
    for (const f of FENCE_FORMS) { const g = penFence(h, 0, f); let m = 0; g.traverse(o => { if (o.isMesh) m++; }); expect(m).toBeLessThan(5); expect(m).toBeGreaterThan(0); disposeFence(g); }
  });
});
