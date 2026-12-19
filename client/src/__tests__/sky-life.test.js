/** sky-life.js: night fireflies, leaves in the wind, storm clouds + lightning + thunder: counts, switches, one draw each. */
import * as THREE from 'three';
import gameData from '@shared/game-data';

const play = [];
jest.mock('../audio/sound.js', () => ({ Sound: { play: (...a) => play.push(a) } }));
global.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };

const { updateSky, resetSky, setSwarmSpots } = require('../game/sky-life.js');
const base = { glow: 0, rain: 0, wind: 0, storm: 0, night: 0, quality: 'medium', reduce: false };
let scene, engine, centre;
const run = (s, secs = 1) => { let f = 0; for (let i = 0; i < secs * 20; i++) f = Math.max(f, updateSky(0.05, scene, engine, centre, { ...base, ...s })); return f; };
const meshes = () => scene.children.filter(c => c.isInstancedMesh);

beforeEach(() => {
  resetSky(); play.length = 0; setSwarmSpots('t', []);
  scene = new THREE.Scene(); centre = new THREE.Vector3(5, 0, 5);
  engine = { camera: new THREE.PerspectiveCamera() }; engine.camera.position.set(25, 20, 30);
  setSwarmSpots('t', [{ x: 8, z: 4 }, { x: 0, z: 9 }, { x: 12, z: 12 }, { x: -3, z: -2 }]);
});

describe('fireflies', () => {
  test('none by day; a swarm by night (count from game-data) in one instanced mesh', () => {
    run({});
    expect(meshes().every(m => m.count === 0 && !m.visible)).toBe(true);
    run({ glow: 1, night: 1 });
    const lit = meshes().filter(m => m.visible);
    expect(lit).toHaveLength(1); // one billboard mesh
    expect(lit.every(m => m.count === gameData.sky.fireflies.count.medium)).toBe(true);
  });
  test('fewer on a weak level, off in heavy rain, and off again at dawn', () => {
    run({ glow: 1, night: 1, quality: 'low' });
    expect(meshes().find(m => m.visible).count).toBe(gameData.sky.fireflies.count.low);
    run({ glow: 1, night: 1, rain: 1 });
    expect(meshes().every(m => !m.visible)).toBe(true);
    run({ glow: 0 });
    expect(meshes().every(m => m.count === 0)).toBe(true);
  });
  test('stay in the air round the camera target while it walks away', () => {
    run({ glow: 1, night: 1 });
    setSwarmSpots('t', [{ x: 296, z: -196 }, { x: 305, z: -205 }, { x: 301, z: -190 }]);
    centre.set(300, 0, -200); run({ glow: 1, night: 1 }, 2);
    const m = meshes().find(x => x.visible), p = new THREE.Vector3();
    for (let i = 0; i < m.count; i++) {
      p.setFromMatrixPosition((() => { const a = new THREE.Matrix4(); m.getMatrixAt(i, a); return a; })());
      expect(Math.abs(p.x - 300)).toBeLessThan(gameData.sky.fireflies.area);
      expect(Math.abs(p.z + 200)).toBeLessThan(gameData.sky.fireflies.area);
    }
  });
});

describe('swarms gather at real spots', () => {
  const pos = m => Array.from({ length: m.count }, (_, i) => { const a = new THREE.Matrix4(); m.getMatrixAt(i, a); return new THREE.Vector3().setFromMatrixPosition(a); });
  test('most fireflies end up within a few metres of a spot; the strays are the rest', () => {
    const spots = [{ x: 8, z: 4 }, { x: 0, z: 9 }, { x: 12, z: 12 }, { x: -3, z: -2 }];
    const f = gameData.sky.fireflies, was = f.swarmSec;
    f.swarmSec = [500, 600]; // (no swarm re-forms while we look)
    run({ glow: 1, night: 1 }, 25);
    f.swarmSec = was;
    const ps = pos(meshes().find(m => m.visible));
    const near = ps.filter(p => spots.some(q => Math.hypot(p.x - q.x, p.z - q.z) < 2));
    expect(near.length / ps.length).toBeGreaterThanOrEqual(0.7);
  });
  test('no spot near the camera: only the few strays show', () => {
    setSwarmSpots('t', []);
    run({ glow: 1, night: 1 }, 3);
    const n = meshes().find(m => m.visible).count, all = gameData.sky.fireflies.count.medium;
    expect(n).toBeLessThanOrEqual(Math.round(all * gameData.sky.fireflies.strayShare) + 1);
    expect(n).toBeGreaterThan(0);
  });
});

describe('wind leaves', () => {
  test('none in calm air; more leaves in a stronger wind', () => {
    run({});
    expect(meshes().every(m => !m.visible)).toBe(true);
    run({ wind: 0.4 }); const few = meshes().find(m => m.visible).count;
    run({ wind: 1 }); const many = meshes().find(m => m.visible).count;
    expect(few).toBeGreaterThan(0);
    expect(many).toBe(gameData.sky.leaves.count.medium);
    expect(many).toBeGreaterThan(few);
  });
});

describe('storm', () => {
  test('clouds hang over the view, a flash lights the sky and thunder follows', () => {
    const flash = run({ storm: 1, rain: 1 }, 30);
    expect(meshes().filter(m => m.visible && m.count % gameData.sky.storm.clouds.medium === 0 && m.count >= gameData.sky.storm.clouds.medium)).toHaveLength(1);
    expect(flash).toBeGreaterThan(0.1);
    expect(play.some(a => a[0] === 'kart_thunder')).toBe(true);
  });
  test('no clouds and no flash in a plain rain', () => {
    expect(run({ rain: 1 }, 30)).toBe(0);
    expect(play).toHaveLength(0);
  });
});

describe('fireflies: size and height', () => {
  const { haloSize, metresPerPixel } = require('../game/sky-life-rules.js');
  test('haloSize: world size between a pixel floor and cap', () => {
    expect(haloSize(1.2, 0.01, 9, 54)).toBeCloseTo(0.54); // close up: capped at 54 px
    expect(haloSize(1.2, 0.5, 9, 54)).toBeCloseTo(4.5); // far: floored at 9 px (a dot, not a blob)
    expect(haloSize(0.2, 0.01, 9, 54)).toBeCloseTo(0.2); // in between: its world size
    expect(metresPerPixel({ isOrthographicCamera: true, top: 10, bottom: -10, zoom: 2 }, 50, 400)).toBeCloseTo(0.025);
  });
  test('no halo sinks into the ground', () => {
    const f = gameData.sky.fireflies;
    run({ glow: 1, night: 1 }, 3);
    const m = meshes().find(x => x.visible), e = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, e); e.decompose(p, q, s); expect(p.y).toBeGreaterThanOrEqual(s.x * f.haloSize * 0.5); }
  });
});

describe('lightning timing', () => {
  test('a strike is two flashes, then seconds of calm; never flicker every frame', () => {
    let flashFrames = 0, strikes = 0, prev = 0, frames = 0;
    for (let i = 0; i < 60 * 120; i++, frames++) { // 2 minutes at 60 fps
      const f = updateSky(1 / 60, scene, engine, centre, { ...base, storm: 1, rain: 1 });
      if (f > 0.05) flashFrames++;
      if (f > 0.05 && prev <= 0.05) strikes++;
      prev = f;
    }
    expect(flashFrames / frames).toBeLessThan(0.05); // lit under 5% of the time
    expect(strikes).toBeLessThanOrEqual(2 * Math.ceil(120 / gameData.sky.storm.lightningEverySec[0]) + 2);
    expect(strikes).toBeGreaterThanOrEqual(2);
  });
});

describe('leaf shape', () => {
  const { leafSeason, LEAF_OUTLINE } = require('../game/sky-life-rules.js');
  test('a real leaf (not a box), one instanced mesh, season palettes', () => {
    run({ wind: 1 });
    const m = meshes().find(x => x.visible);
    expect(m.geometry.attributes.position.count).toBe(LEAF_OUTLINE.length * 3 + 6);
    expect(m.geometry.attributes.color).toBeDefined();
    expect(meshes().filter(x => x.visible)).toHaveLength(1);
    expect(leafSeason(3)).toBe('spring'); expect(leafSeason(6)).toBe('summer'); expect(leafSeason(9)).toBe('autumn'); expect(leafSeason(0)).toBe('winter');
    for (const k of ['spring', 'summer', 'autumn', 'winter']) expect(gameData.sky.leaves.colours[k].length).toBeGreaterThanOrEqual(2);
  });
});
