/**
 * Cà khịa's show (game/ca-khia/show.js on the real game/brawl-fx) and the bandage look (game/ca-khia/bandage.js), in a bare
 * scene: the squads are held and run in, the cloud comes and bursts, the losers lie dizzy, everyone is let go at the end; a side
 * that leaves mid-fight takes its beasts out; a far fight is not drawn. The side marks (scarves, rings, "+") and the plasters are one or two instanced meshes for all.
 */
import * as THREE from 'three';

jest.mock('../game/fx.js', () => ({ fxImpact: jest.fn(), fxSparks: jest.fn(), fxPuffs: jest.fn() }));
jest.mock('../game/brawl-fx/words.js', () => ({ createWords: () => ({ pop() {}, update() {}, clear() {}, dispose() {}, get live() { return 0; } }) }));
jest.mock('../game/skill-fx/vfx-play.js', () => ({ playVfx: jest.fn(), preloadVfx: jest.fn(() => Promise.resolve()) }));
jest.mock('../engine/kit.js', () => {
  const T = require('three');
  return { kit: { toonMat: p => new T.MeshBasicMaterial({ color: (p && p.color) || 0xffffff }) }, vertexColorMat: () => new T.MeshBasicMaterial({ vertexColors: true }) };
});
jest.mock('../audio/sound.js', () => ({ Sound: { play: jest.fn(), at: jest.fn(), bed: jest.fn(), define: jest.fn(), voice: { tone() {}, noise() {} } } }));
jest.mock('../game/skill-fx/index.js', () => ({ impact: jest.fn(), playSkillFx: jest.fn() }));
jest.mock('../i18n.js', () => ({ t: k => k, shownName: n => n }));
const mockFx = [], mockPops = [];
jest.mock('../game/ca-khia/banner.js', () => ({ ...jest.requireActual('../game/ca-khia/banner.js'), createBanner: () => ({ pop: (...a) => mockPops.push(a), update() {}, clear() {}, dispose() {}, get live() { return 0; } }) }));
jest.mock('../game/pixel-fx.js', () => ({
  loadPixelFx: jest.fn(() => Promise.resolve()),
  pixelFxOn: jest.fn((model, id, sec, height) => { const e = { model, id, sec, height, stopped: false, stop() { this.stopped = true; } }; mockFx.push(e); return e; }),
}));
let mockNow = 0;
jest.mock('../game/server-clock.js', () => ({ worldNow: () => mockNow }));

const { createShow } = require('../game/ca-khia/show.js');
const { createBandages } = require('../game/ca-khia/bandage.js');
const { AFTER_MS } = require('../game/ca-khia/rules.js');

const fail = (what, saw, exp) => { if (saw !== exp) throw new Error(`FAIL ${what}: saw ${JSON.stringify(saw)} expected ${JSON.stringify(exp)}`); };
// the ring fill is lightened (and my side's pulses): test the hue, not the exact colour
const dom = c => (c.g > c.r && c.g > c.b ? 'green' : c.r > c.g && c.r > c.b ? 'red' : 'other');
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
  return { show, f, meM, them, people, world, root };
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
    const d0 = Math.hypot(meM._plazaSquad[0].g.position.x - them._plazaSquad[0].g.position.x, 0);
    expect(d0).toBeLessThan(5); // (closer than the owners: they ran in)
    f.win = 0; f.script = f.script.concat([[19000, 0, 0, 0, 2], [19500, 0, 1, 1, 2]]);
    show.lock(f);
    run(show, f.endAt + AFTER_MS + 200);
    fail('let go', all.every(a => !a.held), true);
    fail('runs left', show.stats().fights, 0);
    fail('all seen again', all.every(a => a.g.visible), true);
    fail('scale back', all.every(a => a.g.scale.x === 1), true);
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
  });
});

const { pixelFxOn } = require('../game/pixel-fx.js');
const { sideColors, mySide, cssOf } = require('../game/ca-khia/team.js');
const { createMarks } = require('../game/ca-khia/scarf.js');
const { LOOK } = require('../game/brawl-fx/look.js');

describe('the bandage look', () => {
  beforeEach(() => { mockFx.length = 0; pixelFxOn.mockClear(); });
  it('a pixel status over each bandaged head (stopped when it is off the list), one plaster each, limps while walking, poofs off', () => {
    const root = new THREE.Group(), world = new THREE.Group();
    const bs = createBandages(root);
    const list = [beast(world, 0, 0), beast(world, 3, 0), beast(world, 6, 0)];
    list[1].vel = 2;
    list[2].spirit = { body: list[2].g.children[0] };
    world.updateMatrixWorld(true);
    bs.update(list, 1 / 60, 1);
    fail('meshes: one instanced mesh for all the plasters', root.children.filter(o => o.isInstancedMesh).length, 1);
    fail('drawn', bs.drawn, 3);
    const bits = root.children.find(o => o.isInstancedMesh);
    fail('3 pieces a beast (two strips and a pad), no crutch, no head wrap', bits.count, 9);
    fail('a status each', pixelFxOn.mock.calls.length, 3);
    fail('the film', pixelFxOn.mock.calls[0][1], 'status/bandaged');
    if (!(mockFx[0].height > 0.3 && mockFx[0].height < 1)) throw new Error(`FAIL the status stands at the top of the head: saw ${mockFx[0].height} expected 0.3..1`);
    expect(Math.abs(list[1].g.rotation.z)).toBeGreaterThan(0);
    list[1].vel = 0;
    bs.update(list, 1 / 60, 1.1);
    fail('limp back', list[1].g.rotation.z, 0);
    fail('the status is asked again only now and then', pixelFxOn.mock.calls.length, 3);
    list[2].g.visible = false;
    bs.update(list, 1 / 60, 1.2);
    fail('hidden one not drawn', bs.drawn, 2);
    bs.poof(list[0]);
    fail('poof stops its status', mockFx[0].stopped, true);
    bs.update([], 1 / 60, 1.3);
    fail('none', bs.drawn, 0);
    fail('all statuses stopped', mockFx.every(e => e.stopped), true);
    bs.dispose();
    fail('gone', root.children.length, 0);
  });
  it('a big beast gets the same small plaster (no crutch)', () => {
    const root = new THREE.Group(), world = new THREE.Group();
    const bs = createBandages(root);
    const big = beast(world, 0, 0);
    big.g.scale.setScalar(2);
    world.updateMatrixWorld(true);
    bs.update([big], 1 / 60, 1);
    fail('pieces', root.children.find(o => o.isInstancedMesh).count, 3);
    bs.dispose();
  });
});

describe('the sides of a fight', () => {
  const f = { sides: [{ a: 1 }, { a: 2 }], helpers: [[], [7]] };
  it('my fight: my side green, the other red; helping counts; a watcher sees blue and orange', () => {
    const T = LOOK.team;
    fail('side of the starter', mySide(f, 1), 0); fail('side of a helper', mySide(f, 7), 1); fail('a watcher', mySide(f, 9), -1);
    fail('starter: green vs red', JSON.stringify(sideColors(f, 1)), JSON.stringify([T.mine, T.foe]));
    fail('target: red vs green', JSON.stringify(sideColors(f, 2)), JSON.stringify([T.foe, T.mine]));
    fail('helper of side 1: red vs green', JSON.stringify(sideColors(f, 7)), JSON.stringify([T.foe, T.mine]));
    fail('watcher: blue vs orange', JSON.stringify(sideColors(f, 9)), JSON.stringify([T.a, T.b]));
    for (const c of [T.a, T.b]) { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; if (!(c !== T.mine && c !== T.foe)) throw new Error('FAIL watcher colours differ from mine/foe'); expect(r + g + b).toBeGreaterThan(0); }
    fail('css', cssOf(0x5fa836), '#5fa836');
  });
  it('in a fight every beast wears a scarf and a ring in its side colour, a helper also a "+"; nothing without the show', () => {
    const root = new THREE.Group(), world = new THREE.Group();
    const marks = createMarks(root);
    const a = beast(world, 0, 0), b = beast(world, 3, 0), c = beast(world, 6, 0);
    world.updateMatrixWorld(true);
    marks.update([{ a, color: 0x5fa836, helper: false }, { a: b, color: 0xc8322f, helper: false }, { a: c, color: 0xc8322f, helper: true }], 1);
    const [pieces, rings] = root.children.filter(o => o.isInstancedMesh);
    fail('pieces: 2 a scarf, 3 more for a "+"', pieces.count, 2 * 3 + 3);
    fail('rings', rings.count, 3);
    const col = new THREE.Color();
    rings.getColorAt(0, col); fail('the first ring is green', dom(col), 'green');
    rings.getColorAt(1, col); fail('the second ring is red', dom(col), 'red');
    marks.update([], 1.1);
    fail('off at the end', rings.count + pieces.count, 0);
    marks.dispose();
    fail('gone', root.children.length, 0);
  });
  it('the show wears them on both squads while the fight is on (green here, mine), one banner with both names and colours, none after it', () => {
    mockNow = 0; mockPops.length = 0;
    const { show, f: fight, root } = setup();
    fight.sides[0].name = 'Ann'; fight.sides[1].name = 'Bo';
    show.add(fight);
    run(show, 1500);
    const ringMesh = root.children.find(o => o.isInstancedMesh && o.geometry.type === 'RingGeometry');
    fail('a ring each of the 4 beasts', ringMesh.count, 4);
    const col = new THREE.Color();
    ringMesh.getColorAt(0, col); fail('mine: green', dom(col), 'green');
    ringMesh.getColorAt(3, col); fail('theirs: red', dom(col), 'red');
    fail('one banner', mockPops.length, 1);
    fail('banner names', mockPops[0].slice(1, 5).join('|'), `Ann|Bo|${cssOf(LOOK.team.mine)}|${cssOf(LOOK.team.foe)}`);
    run(show, fight.endAt + AFTER_MS + 200);
    fail('over: no fight', show.stats().fights, 0);
    fail('no ring left', ringMesh.count, 0);
  });
  it('the banner line keeps the order of the language: names in their marks', () => {
    const { piecesOf, MARK_A, MARK_B } = jest.requireActual('../game/ca-khia/banner.js');
    fail('pieces', JSON.stringify(piecesOf(`${MARK_A} ⚔ ${MARK_B}`, 'Ann', 'Bo')), JSON.stringify([{ text: 'Ann', side: 0 }, { text: ' ⚔ ', side: null }, { text: 'Bo', side: 1 }]));
    fail('reversed', piecesOf(`${MARK_B}!${MARK_A}`, 'Ann', 'Bo').map(p => p.text).join(''), 'Bo!Ann');
  });
});
