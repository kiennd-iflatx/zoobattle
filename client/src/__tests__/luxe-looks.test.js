/**
 * Xa Xỉ (game/flair/luxe-looks.js, luxe-metal.js, luxe-rules.js): the four looks build, answer the wearer's movement
 * (wings folded still / spread walking, the carpet unrolled still / rolled up walking) and go away without a throw;
 * the metal material keeps its look through the night copies; the unlock and showcase rules.
 */
jest.mock('three/addons/utils/BufferGeometryUtils.js', () => ({ mergeGeometries: () => new (require('three').BoxGeometry)(1, 1, 1), mergeVertices: g => g }));
jest.mock('../game/mounts.js', () => ({ mountFootprint: () => null }));
jest.mock('../game/ground-under.js', () => ({ groundUnder: () => 0 }));
jest.mock('../game/state.js', () => ({ getWorld: () => null, getEngine: () => null }));
jest.mock('../game/settings.js', () => ({ Settings: { get: () => false } }));
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { CharacterFlair } from '../game/flair/flair.js';
import { Stage } from '../game/flair/flair-kit.js';
import '../game/flair/luxe-looks.js';
import { metalMat, luxeHooks, LUXE_U, tickLuxe } from '../game/flair/luxe-metal.js';

const LOOKS = { head: 'luxeCrown', wing: 'luxeWings', aura: 'luxeCoins', feet: 'luxeCarpet' };

function wearer(looks) {
  const parent = new THREE.Group();
  const model = { g: new THREE.Group(), heading: 0, look: {} };
  parent.add(model.g);
  const stage = new Stage(parent, 1.35);
  const c = new CharacterFlair(model, parent, { scale: 1.35, stage });
  c.wear(looks);
  return { model, stage, c, cam: new THREE.PerspectiveCamera() };
}
const run = (w, frames, t0, step) => { for (let i = 0; i < frames; i++) { step(i); w.c.update(1 / 30, t0 + i / 30, w.cam, true); w.stage.update(1 / 30, w.cam); } };

describe('Xa Xỉ Phong cách', () => {
  it('are luxe and priced in game-data', () => {
    for (const id of Object.values(LOOKS)) {
      const it = gameData.flair.items[id];
      expect(it.luxe).toBe(true);
      expect(it.price).toBeGreaterThanOrEqual(4e7);
    }
  });

  it('build, animate and dispose cleanly; play their entrance', () => {
    const seen = [];
    const was = luxeHooks.entrance; luxeHooks.entrance = m => seen.push(m);
    const w = wearer(LOOKS);
    luxeHooks.entrance = was;
    expect(w.c.worn.size).toBe(4);
    expect(seen.length).toBe(4); // each look's burst asks for the entrance (luxe-moments.js shows one per model)
    run(w, 90, 0, i => { w.model.g.position.x += i < 45 ? 0.05 : 0; w.model.heading = i * 0.03; });
    w.c.wear({});
    run(w, 30, 4, () => {});
    expect(w.c.empty).toBe(true);
    w.c.dispose();
  });

  it('wings fold when still and spread when walking', () => {
    const w = wearer({ wing: 'luxeWings' });
    const fx = w.c.worn.get('wing').fx, swing = () => Math.abs(fx.pair[0].sh.rotation.y);
    run(w, 90, 0, () => {}); // the entrance opens them, then they settle
    fx.nextStretch = 99;
    run(w, 60, 3, () => {});
    const still = swing();
    run(w, 40, 5, () => { w.model.g.position.x += 0.06; }); // ~1.8 m/s
    expect(swing()).toBeLessThan(still - 0.3); // out to the sides
    w.c.dispose();
  });

  it('the carpet lies unrolled when still, rolls up while walking and lays a trail', () => {
    const w = wearer({ feet: 'luxeCarpet' });
    const fx = w.c.worn.get('feet').fx;
    run(w, 60, 0, () => {});
    expect(fx.lay.scale.x).toBeGreaterThan(1);
    const trail = w.stage.pools.get('luxeTrail');
    run(w, 30, 2, () => { w.model.g.position.x += 0.06; w.c.feetRoot.position.x = w.model.g.position.x; });
    expect(fx.lay.scale.x).toBeLessThan(0.05);
    expect(trail.live.length).toBeGreaterThan(0);
    w.c.dispose();
  });
});

describe('the luxe metal', () => {
  it('one material per sweep / phase, its hook kept for the night copies', () => {
    const a = metalMat(0.6, 1), b = metalMat(0.6, 1);
    expect(a).toBe(b);
    expect(typeof a.userData.luxeHook).toBe('function');
    expect(a.emissive.getHex()).not.toBe(0); // ambience.js litCopy leaves a glowing material alone
    const { ShaderLib } = require('three'); // the real toon shader: its anchors must still be there
    const sh = { uniforms: {}, vertexShader: ShaderLib.toon.vertexShader, fragmentShader: ShaderLib.toon.fragmentShader };
    a.userData.luxeHook(sh);
    expect(sh.fragmentShader).toContain('luxEnv');
    expect(sh.vertexShader).toContain('vLuxRel');
    expect(sh.uniforms.uLuxTime).toBe(LUXE_U.uLuxTime);
  });
  it('the clock and the night are shared', () => {
    tickLuxe(12, 0.5);
    expect(LUXE_U.uLuxTime.value).toBe(12);
    expect(LUXE_U.uLuxNight.value).toBe(0.5);
    tickLuxe(13);
    expect(LUXE_U.uLuxNight.value).toBe(0.5);
  });
});
