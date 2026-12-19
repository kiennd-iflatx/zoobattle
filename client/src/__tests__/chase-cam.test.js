import { clearDistance, placeChaseCamera, resetChaseCam } from '../game/chase-cam.js';
import gameData from '@shared/game-data';

const C = { minDist: 0.9, camR: 0.25, obstH: 3.2 };

describe('chase camera: something solid between the player and the camera', () => {
  const wall = { rect: [-5, 2, 5, 2.4] }; // a wall 2 m behind the player (z = 2)
  test('open ground: the wanted distance', () => {
    expect(clearDistance([], 0, 0, 1.2, 0, 0.3, 0.95, 4.4, C)).toBe(4.4);
  });
  test('a wall behind pulls the camera in before it', () => {
    const d = clearDistance([wall], 0, 0, 1.2, 0, 0.3, 0.95, 4.4, C);
    expect(d).toBeLessThan(2.1);
    expect(d).toBeGreaterThanOrEqual(C.minDist);
  });
  test('right at the wall: never closer than minDist', () => {
    expect(clearDistance([{ rect: [-5, 0.5, 5, 1] }], 0, 0, 1.2, 0, 0.3, 0.95, 4.4, C)).toBe(C.minDist);
  });
  test('a camera above everything flies over the blocker', () => {
    expect(clearDistance([wall], 0, 0, 3.5, 0, 0.3, 0.95, 4.4, C)).toBe(4.4);
  });
  test('a wall to the side of the line does not block', () => {
    expect(clearDistance([{ rect: [4, -5, 5, 5] }], 0, 0, 1.2, 0, 0.3, 0.95, 4.4, C)).toBe(4.4);
  });
  test('the river does not block (water)', () => {
    expect(clearDistance([{ rect: [-5, 2, 5, 2.4], water: true }], 0, 0, 1.2, 0, 0.3, 0.95, 4.4, C)).toBe(4.4);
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
