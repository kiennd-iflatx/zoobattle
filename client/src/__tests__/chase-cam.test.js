import { clearDistanceDrawn, easeDist, placeChaseCamera, resetChaseCam } from '../game/chase-cam.js';
import gameData from '@shared/game-data';

describe('chase camera: only a drawn solid really between the player and the camera pulls it in', () => {
  const F = gameData.fpv, by = 0.3, bz = 0.95; // the camera line runs back along +z
  const clear = (solid) => clearDistanceDrawn(0, 0, 1.2, 0.45, 0, by, bz, 4.4, F, solid);
  test('open ground: the wanted distance', () => { expect(clear(() => false)).toBe(4.4); });
  test('a wall behind pulls the camera in before it, never under minDist', () => {
    const d = clear((x, y, z) => z > 2 && z < 2.4);
    expect(d).toBeLessThan(2.1);
    expect(d).toBeGreaterThanOrEqual(F.minDist);
  });
  test('a solid beside the camera (a tree, a wall off the line) does NOT pull it in', () => {
    expect(clear((x, y, z) => Math.abs(x) > 1 && z > 3)).toBe(4.4);
    expect(clear((x, y, z) => y < 1 && z > 3.5 && Math.abs(x) < 1.4)).toBe(4.4);
  });
});

describe('chase camera: the distance never jolts', () => {
  const F = gameData.fpv;
  const run = (S, free, want, secs, dt = 1 / 60) => {
    const out = [S.dist];
    for (let t = 0; t < secs; t += dt) out.push(easeDist(S, free, want, dt, F));
    return out;
  };
  test('no step bigger than maxIn * dt (in) or maxOut * dt (out), and it ends at the goal', () => {
    const dt = 1 / 60, S = { dist: 5, hold: 0, releasing: false, speed: 0 };
    const inn = run(S, 2, 5, 3);
    for (let i = 1; i < inn.length; i++) expect(inn[i - 1] - inn[i]).toBeLessThanOrEqual(F.maxIn * dt + 1e-9);
    expect(inn[inn.length - 1]).toBeLessThan(2 + F.pullHold + 0.01); // (a pull under pullHold is held off)
    const out = run(S, 5, 5, 8);
    for (let i = 1; i < out.length; i++) expect(out[i] - out[i - 1]).toBeLessThanOrEqual(F.maxOut * dt + 1e-9);
    expect(out[out.length - 1]).toBeCloseTo(5, 1);
  });
  test('it starts gently: the first frames move far less than the cap', () => {
    const d = run({ dist: 5, hold: 0, releasing: false, speed: 0 }, 2, 5, 0.25);
    expect(5 - d[3]).toBeLessThan(F.maxIn * 3 / 60 * 0.5);
  });
});

describe('chase camera: the gait does not shake the picture', () => {
  const rig = () => {
    const camera = { position: { set(x, y, z) { this.x = x; this.y = y; this.z = z; }, x: 0, y: 0, z: 0 }, lookAt() {} };
    const engine = { camera, controls: { target: { set() {} } } };
    const me = { g: { position: { x: 0, y: 0, z: 0 }, scale: { x: 1 }, rotation: { y: 0 } }, groundY: 0 };
    const app = { player: me, fpvYaw: 0, fpvYawT: 0, fpvPitch: gameData.fpv.pitch, fpvPitchT: gameData.fpv.pitch, inRoom: null };
    resetChaseCam(app);
    return { engine, me, app };
  };
  const range = a => Math.max(...a) - Math.min(...a);
  test('a 0.3 m stride bob at 4 Hz moves the camera far less than the rider', () => {
    const { engine, me, app } = rig(), ys = [], cam = [];
    for (let i = 0; i < 240; i++) {
      me.g.position.y = 0.15 * Math.sin(i / 60 * 2 * Math.PI * 4);
      placeChaseCamera(engine, me, 1 / 60, app);
      if (i > 60) { ys.push(me.g.position.y); cam.push(engine.camera.position.y); }
    }
    expect(range(cam)).toBeLessThan(range(ys) * 0.4);
  });
  test('a real rise (a jump, a slope) is followed within the lag', () => {
    const { engine, me, app } = rig();
    placeChaseCamera(engine, me, 1 / 60, app);
    me.g.position.y = 3;
    for (let i = 0; i < 120; i++) placeChaseCamera(engine, me, 1 / 60, app);
    const flat = engine.camera.position.y;
    me.g.position.y = 0;
    for (let i = 0; i < 120; i++) placeChaseCamera(engine, me, 1 / 60, app);
    expect(flat - engine.camera.position.y).toBeGreaterThan(2.5);
  });
});
