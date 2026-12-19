/**
 * The fighters (game/brawl-fx/fighter.js) on the real brawl-fx, fx.js particles and skill-fx mocked: two squads spar by themselves
 * (several blows a second, chains, the first clash a charge), a scripted blow runs in and lands, knocks the one hit by weight and
 * the knock stays its place, the big blows burst in the hitter's element only when loud, winners hop, losers sit, the scale-up
 * goes back on release, leaving and dropping lets everyone go.
 */
import * as THREE from 'three';

jest.mock('../game/fx.js', () => ({ fxImpact: jest.fn(), fxSparks: jest.fn(), fxPuffs: jest.fn() }));
jest.mock('../game/brawl-fx/words.js', () => ({ createWords: () => ({ pop() {}, update() {}, clear() {}, dispose() {}, get live() { return 0; } }) }));
const mockSkill = { impact: [], ring: [] };
jest.mock('../game/skill-fx/index.js', () => ({ impact: (el, at, k) => mockSkill.impact.push([el, k]), playSkillFx: o => mockSkill.ring.push(o.element) }));
const mockVfx = [];
jest.mock('../game/skill-fx/vfx-play.js', () => ({ playVfx: (name, o) => { mockVfx.push({ name, o }); return {}; } }));
const { createBrawlFx } = require('../game/brawl-fx/index.js');
const { createFighters, styleOf } = require('../game/brawl-fx/fighter.js');

const fail = (what, saw, exp) => { if (saw !== exp) throw new Error(`FAIL ${what}: saw ${JSON.stringify(saw)} expected ${JSON.stringify(exp)}`); };
const toonMat = p => new THREE.MeshBasicMaterial({ color: p.color });
function setup(quality = 'medium', look = { vfx: { mix: 0, sigChance: 0 } }) { // (the older bursts only, unless a test asks for the new ones)
  const root = new THREE.Group(), world = new THREE.Group(), sounds = [];
  const fx = createBrawlFx({ root, toonMat, quality, onSound: n => sounds.push(n) });
  const ring = createFighters({ fx, quality, look });
  const beast = (x, z) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.8, 0.6), new THREE.MeshBasicMaterial()));
    g.position.set(x, 0, z); world.add(g);
    return { g, s: 1, r: 0.5, heading: 0, vel: 0, state: 'idle' };
  };
  // a frame as the game runs it: our step, fx.update, the host's pose (heading, height), fx.apply
  const frame = dt => { ring.step(dt); fx.update(dt); for (const a of all) { a.g.rotation.y = a.heading; a.g.position.y = 0; } fx.apply(); };
  const all = [];
  const run = sec => { for (let i = 0; i < Math.round(sec * 60); i++) frame(1 / 60); };
  return { fx, ring, world, sounds, run, mk: (x, z) => { const a = beast(x, z); all.push(a); return a; } };
}

describe('the fighters', () => {
  beforeEach(() => { mockSkill.impact.length = 0; mockSkill.ring.length = 0; mockVfx.length = 0; });
  it('a card role picks its blow family (the battle\'s roleOf)', () => {
    fail('flier', styleOf('tank', true), 'bird');
    fail('tank', styleOf('tank', false), 'tank');
    fail('control', styleOf('control', false), 'ranged');
    fail('hunter', styleOf('hunter', false), 'fighter');
  });
  it('two squads spar by themselves: several blows a second overall, the first clash from afar a charge, bites in chains', () => {
    const S = setup('high'), g = S.ring.group({ x: 0, z: 0, words: ['BOP'] });
    const A = [S.mk(-3, -1), S.mk(-3, 1), S.mk(-3, 0)], B = [S.mk(3, -1), S.mk(3, 1), S.mk(3, 0)];
    A.forEach((a, i) => S.ring.enter(g, a, { side: 0, mass: 1, element: 'hoa', role: 'hunter', spot: { x: -1.5, z: i - 1 } }));
    B.forEach((a, i) => S.ring.enter(g, a, { side: 1, mass: 1, element: 'thuy', role: 'hunter', spot: { x: 1.5, z: i - 1 } }));
    S.ring.spar(g, true);
    S.run(4);
    const n = S.ring.stats().blows;
    if (n < 4 * 2) throw new Error(`FAIL blows in 4 s: saw ${n} expected >= 8`);
    expect(S.sounds).toContain('charge');
    expect(S.sounds).toContain('bite');
    expect(S.sounds).toContain('heavy'); // (the 3rd bite of a chain)
    if (!(S.ring.heat(g) > 0)) throw new Error(`FAIL heat: saw ${S.ring.heat(g)} expected > 0`);
    fail('quiet fight bursts', mockSkill.impact.length, 0);
  });
  it('a scripted blow runs in from afar and lands (onHit once), the one hit is knocked by weight and stays where it slid', () => {
    const S = setup('high'), g = S.ring.group({ x: 0, z: 0, loud: true }); // (high: every big blow bursts)
    const u = S.mk(-4, 0), v = S.mk(2, 0);
    S.ring.enter(g, u, { side: 0, mass: 3, element: 'tho', role: 'bruiser' });
    S.ring.enter(g, v, { side: 1, mass: 0.6, element: 'moc', role: 'pack' });
    let hits = 0;
    fail('accepted', S.ring.strike(g, u, v, { level: 1, onHit: () => hits++ }), true);
    S.run(3);
    fail('landed once', hits, 1);
    if (!(v.g.position.x > 2.4)) throw new Error(`FAIL knocked: saw x ${v.g.position.x} expected > 2.4`);
    if (!(mockSkill.impact.length >= 1)) throw new Error(`FAIL element burst: saw ${mockSkill.impact.length} expected >= 1`);
    fail('burst element', mockSkill.impact[0][0], 'tho');
    const x = v.g.position.x;
    S.ring.leave(v); S.fx.release(v);
    fail('the slide is its place', v.g.position.x, x);
  });
  it('new code-named effects: a strong blow plays <element>.impact.<tier> by rarity (mix 1), the older burst when mix is 0', () => {
    const S = setup('high', { vfx: { mix: 1, sigChance: 0 } }), g = S.ring.group({ loud: true });
    const u = S.mk(-1.2, 0), v = S.mk(1, 0);
    S.ring.enter(g, u, { side: 0, mass: 1, element: 'hoa', rarity: 'legendary', role: 'bruiser' });
    S.ring.enter(g, v, { side: 1, mass: 1, element: 'moc', role: 'pack' });
    S.ring.strike(g, u, v, { level: 1 });
    S.run(2);
    const names = mockVfx.map(m => m.name);
    if (!names.length) throw new Error('FAIL new impact: saw none expected hoa.impact.3');
    for (const n of names) fail('name', n, 'hoa.impact.3');
    fail('no older burst', mockSkill.impact.length, 0);
  });
  it('signature skills: random strong blows of a drawn fight play one of the element\'s two, one per fight each 5 s, 2 at once in the room, none at low or in a far fight', () => {
    const play = (quality, loud, groups = 1) => {
      mockVfx.length = 0;
      const S = setup(quality, { vfx: { mix: 0, sigChance: 1 } }), rs = [];
      for (let k = 0; k < groups; k++) {
        const g = S.ring.group({ x: k * 30, loud });
        const u = S.mk(k * 30 - 1.2, 0), v = S.mk(k * 30 + 1, 0);
        S.ring.enter(g, u, { side: 0, mass: 1, element: 'tho', role: 'bruiser' });
        S.ring.enter(g, v, { side: 1, mass: 1, element: 'kim', role: 'pack' });
        rs.push([g, u, v]);
      }
      for (const [g, u, v] of rs) S.ring.strike(g, u, v, { level: 1 });
      S.run(1.2);
      for (const [g, u, v] of rs) S.ring.strike(g, u, v, { level: 1 });
      S.run(1.2);
      return mockVfx.filter(m => m.name.includes('.sig.'));
    };
    const one = play('high', true);
    fail('one per fight in 5 s', one.length, 1);
    if (!/^tho\.sig\.(spikes|quake)$/.test(one[0].name)) throw new Error(`FAIL signature of its element: saw ${one[0].name} expected tho.sig.*`);
    fail('shake hook', typeof one[0].o.onShake, 'function');
    fail('low quality', play('low', true).length, 0);
    fail('far fight', play('high', false).length, 0);
    fail('3 fights at once, 2 on screen', play('high', true, 3).length, 2);
  });
  it('a winner hops, a loser sits; the scale-up eases in and is undone on release; drop lets all go', () => {
    const S = setup(), g = S.ring.group({});
    const a = S.mk(0, 0), b = S.mk(2, 0);
    S.ring.enter(g, a, { side: 0 }); S.ring.enter(g, b, { side: 1 });
    S.fx.grow(a, 1.2);
    S.ring.cheer(a); S.ring.sit(b);
    let maxY = 0;
    for (let i = 0; i < 90; i++) { S.run(1 / 60); maxY = Math.max(maxY, a.g.position.y); }
    if (!(maxY > 0.05)) throw new Error(`FAIL cheer hops: saw max y ${maxY} expected > 0.05`);
    fail('sits', b.state, 'rest');
    if (!(a.g.scale.x > 1.1)) throw new Error(`FAIL grown: saw ${a.g.scale.x} expected > 1.1`);
    S.ring.drop(g);
    S.fx.release(a);
    fail('scale back', a.g.scale.x, 1);
    fail('none left', S.ring.stats().fighters, 0);
  });
  it('a beast removed from the room mid-fight is let go; a strike on it is refused', () => {
    const S = setup(), g = S.ring.group({});
    const a = S.mk(0, 0), b = S.mk(1, 0);
    S.ring.enter(g, a, { side: 0 }); S.ring.enter(g, b, { side: 1 });
    S.ring.spar(g, true);
    S.world.remove(b.g);
    S.run(0.2);
    fail('left', S.ring.has(b), false);
    fail('strike on a gone one', S.ring.strike(g, a, b, {}), false);
  });
});
