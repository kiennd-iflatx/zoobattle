/** Brawl effects (game/brawl-fx): the blow maths, the look defaults, and the scene API with the fx.js particles mocked. */
import * as THREE from 'three';
import { BLOW, BLOW_KINDS, blowPose, blowSeconds, knockOf } from '../game/brawl-fx/blows.js';
import { LOOK, BUDGET, mergeLook, budgetFor } from '../game/brawl-fx/look.js';

jest.mock('../game/fx.js', () => ({ fxImpact: jest.fn(), fxSparks: jest.fn(), fxPuffs: jest.fn() }));
const mockPopped = [];
jest.mock('../game/brawl-fx/words.js', () => ({ createWords: () => ({ pop: (...a) => mockPopped.push(a[0]), update() {}, clear() {}, dispose() {}, get live() { return mockPopped.length; } }) })); // (a canvas: not in the node test env)
const { createBrawlFx } = require('../game/brawl-fx/index.js');

const toonMat = p => new THREE.MeshBasicMaterial({ color: p.color });
const beast = (x, z, s = 1) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.2 * s, s, 0.6 * s), new THREE.MeshBasicMaterial()));
  g.position.set(x, 0, z);
  return { g, s };
};
function scene(quality = 'medium', extra = {}) {
  const root = new THREE.Group(), world = new THREE.Group();
  const calls = { sound: [], shake: [] };
  const fx = createBrawlFx({ root, toonMat, quality, onSound: (n, i) => calls.sound.push(n), onShake: k => calls.shake.push(k), ...extra });
  return { fx, root, world, calls, add: b => { world.add(b.g); return b; } };
}
const run = (fx, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) { fx.update(1 / 60); fx.apply(); } };

describe('blow maths', () => {
  it('has the battle\'s seven blow kinds, every one with positive times', () => {
    expect(BLOW_KINDS.sort()).toEqual(['bite', 'charge', 'dive', 'heavy', 'ram', 'spit', 'stomp']);
    for (const k of BLOW_KINDS) { expect(BLOW[k].w).toBeGreaterThan(0); expect(blowSeconds(k)).toBeGreaterThan(0.2); }
  });
  it('winds up, strikes (struck flips once), recovers, is done', () => {
    const B = BLOW.ram;
    expect(blowPose('ram', 0.01).phase).toBe('windup');
    expect(blowPose('ram', 0.01).struck).toBe(false);
    expect(blowPose('ram', B.w + 0.01)).toMatchObject({ phase: 'strike', struck: true });
    expect(blowPose('ram', B.w + B.s + 0.01).phase).toBe('recover');
    expect(blowPose('ram', blowSeconds('ram') + 0.01)).toMatchObject({ phase: 'done', lean: 0, fwd: 0, lift: 0 });
    expect(blowPose('nope', 0).phase).toBe('done');
  });
  it('a heavy hitter knocks a light beast farther and tumbles it; a light hitter does not tumble a heavy one', () => {
    const d = { x: 1, z: 0 };
    const hv = knockOf('ram', 3, 1, d, LOOK), lt = knockOf('ram', 1, 3, d, LOOK);
    expect(hv.vx).toBeGreaterThan(lt.vx);
    expect(hv.tumble).toBe(true);
    expect(knockOf('bite', 1, 1, d, LOOK).tumble).toBe(false);
  });
});

describe('look', () => {
  it('merges a partial override without touching the defaults', () => {
    const m = mergeLook({ hit: { flash: 0.3 } });
    expect(m.hit.flash).toBe(0.3);
    expect(m.hit.freeze).toBe(LOOK.hit.freeze);
    expect(LOOK.hit.flash).not.toBe(0.3);
  });
  it('low quality has fewer pieces of every kind than high; an unknown level falls back to medium', () => {
    for (const k of ['clouds', 'puffs', 'limbs', 'stars', 'words', 'shots']) expect(BUDGET.low[k]).toBeLessThan(BUDGET.high[k]);
    expect(budgetFor('weird')).toBe(BUDGET.medium);
  });
});

describe('the scene', () => {
  it('a cloud hides its members, draws one mesh per kind, and a burst brings them back hopping', () => {
    const S = scene(), a = S.add(beast(0, 0)), b = S.add(beast(1, 0));
    const c = S.fx.cloud([{ a, color: 0xff0000 }, b], { x: 0.5, z: 0 });
    expect(c.alive).toBe(true); expect(c.size).toBe(2);
    expect(a.g.visible).toBe(false);
    run(S.fx, 1);
    expect(S.fx.stats().pieces).toBeGreaterThan(0);
    expect(S.fx.stats().drawn).toBeLessThanOrEqual(4);
    c.burst();
    expect(c.alive).toBe(false); expect(a.g.visible).toBe(true);
    run(S.fx, 0.1);
    expect(S.fx.busy(a)).toBe(true);
    run(S.fx, 2);
    expect(S.fx.busy(a)).toBe(false);
  });
  it('a member removed from the room mid-cloud: the cloud goes on and ends when it is empty', () => {
    const S = scene(), a = S.add(beast(0, 0)), b = S.add(beast(1, 0));
    const c = S.fx.cloud([a, b], { x: 0, z: 0 });
    S.world.remove(a.g);
    run(S.fx, 0.2);
    expect(c.size).toBe(1); expect(c.alive).toBe(true);
    S.world.remove(b.g);
    run(S.fx, 0.2);
    expect(c.alive).toBe(false);
  });
  it('0 members and 30 members never throw; a cloud caps its members and the pieces stay inside the budget', () => {
    const S = scene('low');
    S.fx.cloud([], {});
    run(S.fx, 0.2);
    const list = Array.from({ length: 30 }, (_, i) => S.add(beast(i, 0)));
    const c = S.fx.cloud(list, { x: 0, z: 0, words: ['A!'] });
    expect(c.size).toBe(LOOK.cloud.maxMembers);
    run(S.fx, 3);
    expect(S.fx.stats().pieces).toBeLessThanOrEqual(BUDGET.low.puffs + BUDGET.low.limbs + BUDGET.low.stars + BUDGET.low.shots);
    expect(S.fx.stats().clouds).toBeLessThanOrEqual(BUDGET.low.clouds);
  });
  it('a blow fires onStrike once, leans and comes back to rest', () => {
    const S = scene(), a = S.add(beast(0, 0)), v = S.add(beast(2, 0));
    let n = 0;
    expect(S.fx.blow(a, 'ram', { toward: v, onStrike: () => n++ })).toBe(true);
    let maxLean = 0;
    for (let i = 0; i < 90; i++) { S.fx.update(1 / 60); S.fx.apply(); maxLean = Math.max(maxLean, Math.abs(a.g.rotation.z)); }
    expect(n).toBe(1); expect(maxLean).toBeGreaterThan(0.3);
    expect(a.g.rotation.z).toBeCloseTo(0, 5);
    expect(S.fx.busy(a)).toBe(false);
  });
  it('a hit flashes (a._flash), freezes, knocks a light beast away and tumbles; position returns to a stable value', () => {
    const S = scene(), u = S.add(beast(0, 0, 2)), v = S.add(beast(1.5, 0, 0.5));
    const k = S.fx.hit(v, u, 'ram', { word: 'BOP' });
    expect(k.tumble).toBe(true);
    S.fx.update(1 / 60); S.fx.apply();
    expect(v._flash).toBeGreaterThan(0);
    expect(S.fx.frozen(v)).toBe(true);
    run(S.fx, 0.3);
    expect(v._flash).toBe(0);
    run(S.fx, 2);
    expect(v.g.position.x).toBeGreaterThan(2.5); expect(v.g.position.y).toBeCloseTo(0, 3);
    expect(v.g.rotation.z).toBeCloseTo(0, 5);
    expect(S.calls.shake.length).toBeGreaterThan(0);
    expect(S.calls.sound).toContain('ram');
    expect(mockPopped).toContain('BOP'); // the word is the host's text, passed through
  });
  it('no knock carries a beast beyond 4 m (every blow kind, the heaviest hitter on the lightest beast); a light one tumbles', () => {
    let far = 0, worst = '', spun = 0;
    for (const kind of BLOW_KINDS) {
      const S = scene(), u = S.add(beast(0, 0, 2)), v = S.add(beast(1.5, 0, 0.5));
      S.fx.weigh(u, 50); S.fx.weigh(v, 0.05);
      const k = S.fx.hit(v, u, kind);
      let maxTilt = 0;
      for (let i = 0; i < 180; i++) { S.fx.update(1 / 60); S.fx.apply(); maxTilt = Math.max(maxTilt, Math.abs(v.g.rotation.z)); }
      const d = Math.hypot(v.g.position.x - 1.5, v.g.position.z);
      if (d > far) { far = d; worst = kind; }
      if (k.tumble) spun = Math.max(spun, maxTilt);
    }
    if (far > 4) throw new Error(`FAIL knock distance: saw ${far.toFixed(2)} m (${worst}) expected ≤ 4`);
    expect(spun).toBeGreaterThan(1.5); // (it turns over in the air)
  });
    it('dizzy stars show over a beaten beast, then go; a spit blob flies and calls onLand once', () => {
    const S = scene(), a = S.add(beast(0, 0));
    S.fx.dizzy(a, 0.5);
    run(S.fx, 0.2);
    expect(S.fx.stats().pieces).toBeGreaterThan(0);
    run(S.fx, 0.6);
    expect(S.fx.stats().pieces).toBe(0);
    let landed = 0;
    expect(S.fx.spit({ x: 0, z: 0 }, { x: 3, z: 0 }, { onLand: () => landed++ })).toBe(true);
    run(S.fx, 0.2);
    expect(S.fx.stats().shots).toBe(1);
    run(S.fx, 0.5);
    expect(landed).toBe(1); expect(S.fx.stats().shots).toBe(0);
  });
  it('dispose frees the meshes, restores hidden beasts and later calls do nothing', () => {
    const S = scene(), a = S.add(beast(0, 0)), b = S.add(beast(1, 0));
    S.fx.cloud([a, b], { x: 0, z: 0 });
    S.fx.hit(a, b, 'bite');
    run(S.fx, 0.3);
    expect(S.root.children.length).toBeGreaterThan(0);
    S.fx.dispose();
    expect(S.root.children.length).toBe(0);
    expect(a.g.visible).toBe(true); expect(a._flash).toBe(0);
    expect(() => { S.fx.update(1 / 60); S.fx.apply(); S.fx.hit(a, b, 'ram'); S.fx.dispose(); }).not.toThrow();
    expect(S.fx.cloud([a], {}).alive).toBe(false);
  });
  it('a long gap in time (hidden tab) moves the effects by one capped step', () => {
    const S = scene(), a = S.add(beast(0, 0));
    S.fx.blow(a, 'bite');
    S.fx.update(5);
    expect(S.fx.busy(a)).toBe(true);
  });
});

describe('the white flash hook (animal batch)', () => {
  it('only touches pixels whose header .y is below 0, on the anchors the batch already uses', () => {
    const { animFlashHook, ANIM_ANCHORS } = require('../game/animal-batch-shader.js');
    const sh = { fragmentShader: ANIM_ANCHORS.fragment.join('\n') + '\nvec3 totalEmissiveRadiance = vAnimEm * vColor.rgb;' };
    animFlashHook(sh);
    expect(sh.fragmentShader).toContain('if ( vAnimTint < -0.001 ) diffuseColor.rgb = mix(');
    expect(sh.fragmentShader).toContain('max( 0.0, -vAnimTint ) * 0.55');
    expect(sh.fragmentShader.match(/varying float vAnimTint;/g)).toHaveLength(1);
  });
});
