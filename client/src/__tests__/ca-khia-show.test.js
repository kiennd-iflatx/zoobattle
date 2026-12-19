/**
 * Cà khịa's show (game/ca-khia/show.js on the real game/brawl-fx) and the bandage look (game/ca-khia/bandage.js), in a bare
 * scene: the squads are held and run in, the cloud comes and bursts, the losers lie dizzy, everyone is let go at the end; a side
 * that leaves mid-fight takes its beasts out; a far fight is not drawn. The bandage pieces are two instanced meshes for all.
 */
import * as THREE from 'three';

jest.mock('../game/fx.js', () => ({ fxImpact: jest.fn(), fxSparks: jest.fn(), fxPuffs: jest.fn() }));
jest.mock('../game/brawl-fx/words.js', () => ({ createWords: () => ({ pop() {}, update() {}, clear() {}, dispose() {}, get live() { return 0; } }) }));
jest.mock('../engine/kit.js', () => {
  const T = require('three');
  return { kit: { toonMat: p => new T.MeshBasicMaterial({ color: (p && p.color) || 0xffffff }) }, vertexColorMat: () => new T.MeshBasicMaterial({ vertexColors: true }) };
});
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn(), at: jest.fn(), bed: jest.fn(), define: jest.fn(), voice: { tone() {}, noise() {} } } }));
jest.mock('../game/skill-fx/index.js', () => ({ impact: jest.fn(), playSkillFx: jest.fn() }));
jest.mock('../i18n.js', () => ({ t: k => k }));
let mockNow = 0;
jest.mock('../game/server-clock.js', () => ({ worldNow: () => mockNow }));

const { createShow } = require('../game/ca-khia/show.js');
const { createBandages } = require('../game/ca-khia/bandage.js');
const { AFTER_MS } = require('../game/ca-khia/rules.js');

const fail = (what, saw, exp) => { if (saw !== exp) throw new Error(`FAIL ${what}: saw ${JSON.stringify(saw)} expected ${JSON.stringify(exp)}`); };
function beast(world, x, z) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.8, 0.6), new THREE.MeshBasicMaterial()));
  g.position.set(x, 0, z); world.add(g);
  return { g, s: 1, heading: 0, vel: 0, state: 'idle', type: 'lion' };
}
function setup({ far = false } = {}) {
  const root = new THREE.Group(), world = new THREE.Group();
  const people = new Map();
  const person = (id, x, z, n) => { const m = { g: new THREE.Group(), _plazaSquad: [] }; m.g.position.set(x, 0, z); for (let i = 0; i < n; i++) m._plazaSquad.push(beast(world, x - 1 - i, z + i)); people.set(id, m); return m; };
  const meM = person(1, far ? 200 : 0, 0, 2), them = person(2, far ? 205 : 5, 0, 2);
  const show = createShow({ root, quality: 'low', modelOf: id => people.get(id) || null, me: () => (far ? 99 : 1), onShake: jest.fn() });
  if (far) people.set(99, { g: Object.assign(new THREE.Group(), {}), _plazaSquad: [] });
  const f = { id: 'f', at: 0, lockAt: 9000, endAt: 20000, seed: 5, x: far ? 205 : 5, z: 0, sides: [{ a: 1, squad: [{}, {}] }, { a: 2, squad: [{}, {}] }], helpers: [[], []], win: null, script: [[1700, 0, 0, 0, 1], [3000, 1, 1, 1, 0]] };
  return { show, f, meM, them, people, world };
}
const run = (show, toMs, stepMs = 50) => { for (; mockNow < toMs; mockNow += stepMs) show.frame(stepMs / 1000); };

describe('the show', () => {
  beforeEach(() => { mockNow = 0; });
  it('holds both squads, runs them together, then lets them go after the end', () => {
    const { show, f, meM, them } = setup();
    show.add(f);
    run(show, 1500);
    const all = [...meM._plazaSquad, ...them._plazaSquad];
    fail('held', all.every(a => a.held), true);
    if (!(meM._plazaSquad[0].g.scale.x > 1.05)) throw new Error(`FAIL my fight's beasts grow: saw ${meM._plazaSquad[0].g.scale.x} expected > 1.05`);
    fail('mine for the camera', !!show.mine(), true);
    const d0 = Math.hypot(meM._plazaSquad[0].g.position.x - them._plazaSquad[0].g.position.x, 0);
    expect(d0).toBeLessThan(5); // (closer than the owners: they ran in)
    f.win = 0; f.script = f.script.concat([[19000, 0, 0, 0, 2], [19500, 0, 1, 1, 2]]);
    show.lock(f);
    run(show, f.endAt + AFTER_MS + 200);
    fail('let go', all.every(a => !a.held), true);
    fail('runs left', show.stats().fights, 0);
    fail('all seen again', all.every(a => a.g.visible), true);
    fail('scale back', all.every(a => a.g.scale.x === 1), true);
    fail('no fight of mine', show.mine(), null);
  });
  it('the cloud hides them round the lock and gives them back', () => {
    const { show, f, meM } = setup();
    show.add(f);
    run(show, 9000);
    fail('in the cloud', meM._plazaSquad[0].g.visible, false);
    run(show, 14000);
    fail('out of it', meM._plazaSquad[0].g.visible, true);
  });
  it('a side that leaves mid-fight takes its beasts out (no longer held)', () => {
    const { show, f, them, people, world } = setup();
    show.add(f);
    run(show, 2000);
    for (const a of them._plazaSquad) world.remove(a.g);
    people.delete(2);
    run(show, 3000);
    fail('released', them._plazaSquad.every(a => !a.held), true);
  });
  it('a fight far from me is not drawn (only the map has it)', () => {
    const { show, f, meM } = setup({ far: true });
    show.add(f);
    run(show, 3000);
    fail('not held', meM._plazaSquad.every(a => !a.held), true);
    fail('not mine: no camera', show.mine(), null);
  });
});

describe('the bandage look', () => {
  it('draws every bandaged beast with two instanced meshes, limps while walking, poofs off', () => {
    const root = new THREE.Group(), world = new THREE.Group();
    const bs = createBandages(root);
    const list = [beast(world, 0, 0), beast(world, 3, 0), beast(world, 6, 0)];
    list[1].vel = 2;
    list[2].spirit = { body: list[2].g.children[0] }; // (a Linh Thú: its voxel body is a child of g)
    world.updateMatrixWorld(true); // (the beasts' matrices where they stand: the head is measured in the beast's own frame all the same)
    bs.update(list, 1 / 60, 1);
    const heads = root.children.find(o => o.isInstancedMesh && o.instanceMatrix.count === 64), m = new THREE.Matrix4();
    heads.getMatrixAt(2, m);
    const at = new THREE.Vector3().setFromMatrixPosition(m);
    if (Math.abs(at.x - 6) > 1 || at.y > 1.2) throw new Error(`FAIL the wrap sits on the beast's head: saw ${at.x.toFixed(2)},${at.y.toFixed(2)} expected near 6, under 1.2`);
    fail('meshes', root.children.filter(o => o.isInstancedMesh).length, 2);
    fail('drawn', bs.drawn, 3);
    expect(Math.abs(list[1].g.rotation.z)).toBeGreaterThan(0);
    list[1].vel = 0;
    bs.update(list, 1 / 60, 1.1);
    fail('limp back', list[1].g.rotation.z, 0);
    list[2].g.visible = false;
    bs.update(list, 1 / 60, 1.2);
    fail('hidden one not drawn', bs.drawn, 2);
    bs.poof(list[0]);
    bs.update([], 1 / 60, 1.3);
    fail('none', bs.drawn, 0);
    bs.dispose();
    fail('gone', root.children.length, 0);
  });
});
