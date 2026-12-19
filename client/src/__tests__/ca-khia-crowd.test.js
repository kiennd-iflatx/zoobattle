/**
 * The people round a Cà khịa fight (game/ca-khia/crowd.js): the taunt and the start, the coaches' pumps and shouts, hands over the
 * face on a big blow, the winner's dance and the loser's facepalm, watchers who clap; the same lines on every screen (seeded);
 * a walking player is never taken over.
 */
import * as THREE from 'three';

const mockSaid = [];
jest.mock('../ui/hud.js', () => ({ UI: { say: (m, text) => mockSaid.push([m.id, text]) } }));
jest.mock('../i18n.js', () => ({ t: k => k }));
const { createCrowd, turnToward, centreOf } = require('../game/ca-khia/crowd.js');
const { Registry } = require('../engine/registry.js');
const { RUN_MS } = require('../game/ca-khia/rules.js');

const fail = (what, saw, exp) => { if (saw !== exp) throw new Error(`FAIL ${what}: saw ${JSON.stringify(saw)} expected ${JSON.stringify(exp)}`); };
const person = (id, x, z = 0) => { const g = new THREE.Group(); g.position.set(x, 0, z); return { id, g, vel: 0, state: 'stand', overlay: null }; };
function setup(meId = 99) {
  const people = new Map([[1, person(1, -3)], [2, person(2, 3)], [5, person(5, 0, 5)], [6, person(6, 0, 30)], [99, person(99, 1, -5)]]);
  const crowd = createCrowd({ modelOf: id => people.get(id) || null, me: () => meId });
  crowd.people(() => [...people.keys()]);
  const f = { id: 'f', at: 0, lockAt: 9000, endAt: 20000, seed: 77, x: 0, z: 0, sides: [{ a: 1 }, { a: 2 }], helpers: [[], []], win: null, script: [[6000, 0, 0, 0, 1]] };
  const runs = new Map([['f', { f, stand: { x: 0, z: 0 }, drawn: true }]]);
  const tick = (from, to, step = 100) => { for (let t = from; t <= to; t += step) { crowd.frame(step / 1000, runs, t); for (const m of people.values()) if (m.overlay) { m.overlay.t -= step / 1000; if (m.overlay.t <= 0) m.overlay = null; } } };
  return { crowd, people, f, tick };
}

describe('the people round a fight', () => {
  beforeEach(() => { mockSaid.length = 0; });
  it('registers its moves as person acts', () => {
    for (const a of ['khia_point', 'khia_pump', 'khia_cover', 'khia_dance', 'khia_facepalm']) fail(`arm pose ${a}`, Registry.armPoses.has(a), true);
  });
  it('before: the starter points and taunts, the other starts; during: shouts, a cover on a big blow; after: dance and facepalm', () => {
    const S = setup();
    S.tick(0, 0);
    fail('starter points', S.people.get(1).overlay && S.people.get(1).overlay.act, 'khia_point');
    fail('target starts', S.people.get(2).overlay && S.people.get(2).overlay.act, 'life_shock');
    fail('taunt', mockSaid.some(([id, k]) => id === 1 && k.startsWith('khia.p_tease_')), true);
    fail('startle', mockSaid.some(([id, k]) => id === 2 && k.startsWith('khia.p_startle_')), true);
    S.tick(100, 5900);
    if (!mockSaid.some(([, k]) => k.startsWith('khia.p_shout_'))) throw new Error('FAIL shouts: saw none expected a coach shout');
    S.tick(6000, 6000);
    fail('the hit one covers', S.people.get(2).overlay && S.people.get(2).overlay.act, 'khia_cover');
    fail('the hitter pumps', S.people.get(1).overlay && S.people.get(1).overlay.act, 'khia_pump');
    S.f.win = 1;
    S.tick(6100, 20000);
    fail('winner dances', S.people.get(2).overlay && S.people.get(2).overlay.act, 'khia_dance');
    fail('loser facepalms', S.people.get(1).overlay && S.people.get(1).overlay.act, 'khia_facepalm');
    fail('brag', mockSaid.some(([id, k]) => id === 2 && k.startsWith('khia.p_brag_')), true);
    fail('grumble', mockSaid.some(([id, k]) => id === 1 && k.startsWith('khia.p_grumble_')), true);
  });
  it('the same lines on every screen; watchers near clap, far ones do not; a walking player is not taken over', () => {
    const A = setup(), B = setup();
    B.people.get(99).vel = 2; // (I walk past)
    A.tick(0, RUN_MS + 9000); B.tick(0, RUN_MS + 9000);
    const lines = S => mockSaid.filter(([id]) => id === 1 || id === 2).map(([id, k]) => `${id}:${k}`);
    const all = lines(A);
    fail('same lines', JSON.stringify(all.slice(0, all.length / 2)), JSON.stringify(all.slice(all.length / 2)));
    let clapped = false;
    const W = setup();
    for (let t = 0; t <= 9000; t += 100) { W.tick(t, t); if (W.people.get(5).overlay && W.people.get(5).overlay.act === 'life_cheer') clapped = true; }
    fail('a watcher claps', clapped, true);
    fail('a far one does not', W.people.get(6).overlay, null);
    fail('walking me untouched', B.people.get(99).overlay, null);
  });
});

describe('facing the fight', () => {
  it('turnToward: the short way round, capped by the step, exact when close', () => {
    fail('cap', turnToward(0, 2, 0.5), 0.5);
    fail('short way over the seam', Math.round(turnToward(3, -3, 0.1) * 100) / 100, 3.1);
    fail('arrives', turnToward(1, 1.2, 0.5), 1.2);
  });
  it('centreOf: the middle of the beasts as drawn, else the stand point', () => {
    const b = (x, z) => ({ g: { position: { x, z } } });
    const R = { stand: { x: 0, z: 0 }, beasts: new Map([[b(2, 0), {}], [b(6, 4), {}]]) };
    fail('centroid', JSON.stringify(centreOf(R)), JSON.stringify({ x: 4, z: 2 }));
    fail('none: stand', JSON.stringify(centreOf({ stand: { x: 1, z: 2 }, beasts: new Map() })), JSON.stringify({ x: 1, z: 2 }));
  });
  it('owners and watchers turn to the drifting centre at a capped rate; a walking player is not turned', () => {
    const S = setup();
    const b = { g: { position: { x: 0, z: 0 } } };
    const runs = new Map([['f', { f: S.f, stand: { x: 0, z: 0 }, drawn: true, beasts: new Map([[b, {}]]) }]]);
    const owner = S.people.get(1), me = S.people.get(99), watcher = S.people.get(5);
    me.vel = 2;
    owner.g.rotation.y = 0;
    S.crowd.frame(0.05, runs, 8000); // (past the start run)
    const first = owner.g.rotation.y;
    if (Math.abs(first) > 6 * 0.05 + 1e-6) throw new Error(`FAIL turn cap: saw ${first} expected at most ${6 * 0.05}`);
    for (let i = 1; i < 40; i++) S.crowd.frame(0.05, runs, 8000 + i * 50);
    const want = Math.atan2(0, 0 - owner.g.position.x); // (the beast is at the origin, the owner at x = -3: heading 0)
    fail('owner faces the centre', Math.round(owner.g.rotation.y * 100) / 100, Math.round(want * 100) / 100);
    b.g.position.x = 0; b.g.position.z = -10; // (the fight drifts away along -z)
    for (let i = 0; i < 80; i++) S.crowd.frame(0.05, runs, 10000 + i * 50);
    fail('owner follows the drift', Math.round(owner.g.rotation.y * 100) / 100, Math.round(Math.atan2(10, 3) * 100) / 100);
    fail('watcher faces it too', Math.round(watcher.g.rotation.y * 100) / 100, Math.round(Math.atan2(-(-10 - watcher.g.position.z), 0 - watcher.g.position.x) * 100) / 100);
    fail('a walking player is not turned', me.g.rotation.y, 0);
  });
});
