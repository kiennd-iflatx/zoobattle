import gameData from '@shared/game-data';
import { clearDistanceDrawn, easeDist, split } from '../game/chase-cam.js';
import { makeAside, asideStep } from '../game/chase-aside.js';
import { Games } from '../game/games.js';
import * as THREE from 'three';
import { stepSolids, solidAt, solidWideAt, dropSolids } from '../game/chase-solids.js';

const F = gameData.fpv;
// An aquarium corridor along x: two glass walls 3.6 m apart, 3.3 m high, on a 0.75 m grid (clear: |z| < 1.5)
const corridor = (x, y, z) => y < 3.3 && Math.abs(z) >= 1.5;
const pitch = F.pitch, bx = -Math.cos(pitch), by = -Math.sin(pitch); // the unit line from the focus back to the camera (yaw 0)

/** Walk 600 frames with a sway; returns the camera distance per frame. */
function walk(C, want, sway, hz = 0.5) {
  const S = { dist: null, hold: 0, releasing: false, speed: 0 }, out = [], dt = 1 / 60;
  for (let i = 0; i < 600; i++) {
    const z = sway * Math.sin(2 * Math.PI * hz * i * dt);
    const free = clearDistanceDrawn(i * dt * 3, z, 1.15, 0.45, bx, by, 0, want, C, corridor);
    out.push(easeDist(S, free, want, dt, F, split.line));
  }
  return out;
}
const reversals = (a, min = 0.15) => {
  let n = 0, dir = 0, ext = a[0];
  for (const v of a) {
    if (dir >= 0 && v < ext - min) { if (dir > 0) n++; dir = -1; ext = v; }
    else if (dir <= 0 && v > ext + min) { if (dir < 0) n++; dir = 1; ext = v; }
    else if ((dir >= 0 && v > ext) || (dir <= 0 && v < ext)) ext = v;
  }
  return n;
};

describe('chase camera in a narrow corridor', () => {
  const C = Object.assign(Object.create(F), { nearR: F.indoor.nearR, nearDrop: F.indoor.nearDrop });
  test('swaying ±0.3 m does not pump the camera in and out', () => {
    const d = walk(C, F.indoor.dist, 0.3);
    expect(reversals(d)).toBeLessThanOrEqual(1);
  });
  test('the near check has no cliff: a wall at the edge cuts only a step', () => {
    const wall = (x, y) => y < 3.3 && x < -3.5; // a wall across the way, 3.5 m behind
    const far = clearDistanceDrawn(0, 0, 1.15, 0.45, bx, by, 0, 5.2, Object.assign(Object.create(F), { nearR: 0.5 }), wall);
    expect(far).toBeGreaterThan(2.8);
  });
});

describe('something passed at the edge of the ring', () => {
  test('a tree beside the camera for 0.4 s moves it not at all; a wall that stays does', () => {
    const run = (secs) => {
      const S = { dist: 5, hold: 0, releasing: false, speed: 0 };
      for (let t = 0; t < secs; t += 1 / 60) easeDist(S, 3.5, 5, 1 / 60, F, 5);
      return S.dist;
    };
    expect(run(0.4)).toBeCloseTo(5, 3);
    expect(run(2.2)).toBeLessThan(3.9);
  });
});

describe('release is held and slow', () => {
  test('pull in at once, release only after holdOut', () => {
    const S = { dist: 5, hold: 0, releasing: false, speed: 0 };
    for (let i = 0; i < 8; i++) easeDist(S, 3, 5, 0.05, F); // (a cut counts after lineDelay)
    expect(S.dist).toBeLessThan(4);
    const d0 = S.dist;
    for (let t = 0; t < F.holdOut - 0.1; t += 0.05) easeDist(S, 5, 5, 0.05, F);
    expect(S.dist).toBeCloseTo(d0, 3);
    for (let i = 0; i < 20; i++) easeDist(S, 5, 5, 0.05, F);
    expect(S.dist).toBeGreaterThan(d0 + 0.05);
  });
  test('moving fast shortens the hold', () => {
    const S = { dist: 3, hold: 0, releasing: false, speed: F.fastSpeed + 1 };
    for (let t = 0; t < F.holdOut * F.fastHold + 0.1; t += 0.05) easeDist(S, 5, 5, 0.05, F);
    expect(S.dist).toBeGreaterThan(3.01);
  });
});

describe('a race round steps the chase view aside', () => {
  test('off for the round, back after, even when it ends oddly', () => {
    const st = makeAside();
    expect(asideStep(st, { aside: true, fpv: true, inGame: true })).toBe('off');
    expect(asideStep(st, { aside: true, fpv: false, inGame: true })).toBe(null);
    expect(asideStep(st, { aside: false, fpv: false, inGame: true })).toBe('on');
    expect(asideStep(st, { aside: false, fpv: true, inGame: true })).toBe(null);
  });
  test('never on when it was not chosen', () => {
    const st = makeAside();
    expect(asideStep(st, { aside: true, fpv: false, inGame: true })).toBe(null);
    expect(asideStep(st, { aside: false, fpv: false, inGame: true })).toBe(null);
  });
  test('leaving the world mid-round resets', () => {
    const st = makeAside();
    asideStep(st, { aside: true, fpv: true, inGame: true });
    expect(asideStep(st, { aside: false, fpv: false, inGame: false })).toBe(null);
    expect(asideStep(st, { aside: false, fpv: false, inGame: true })).toBe(null);
  });
});

describe('Games.fpvAside: which rounds own the view', () => {
  let on = {};
  Games.define({ id: 't-cloud', order: 900, control: () => (on.camera ? { camera: () => true } : null) });
  Games.define({ id: 't-ground', order: 901, control: () => (on.plain ? { plainView: true } : null) });
  Games.define({ id: 't-other', order: 902, control: () => (on.none ? { focus: true } : null) });
  test('Đua Mây (camera) and Đua Thú (plainView) take the view; other rounds and no round do not', () => {
    expect(Games.fpvAside()).toBe(false);
    on = { camera: true }; expect(Games.fpvAside()).toBe(true);
    on = { plain: true }; expect(Games.fpvAside()).toBe(true);
    on = { none: true }; expect(Games.fpvAside()).toBe(false);
    on = {}; expect(Games.fpvAside()).toBe(false);
  });
});

describe('the thin-post filter never hides a real blocker', () => {
  const CELL = 0.75, c = i => (i + 0.5) * CELL;
  const root = new THREE.Group();
  const box = (ix, iz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2, 0.6), new THREE.MeshBasicMaterial()); m.position.set(c(ix), 1.5, c(iz)); root.add(m); };
  box(0, 0);                                    // a lone post
  box(10, 0); box(11, 0);                       // a counter two cells long
  box(20, 0); box(21, 1); box(22, 2);           // a stair-step diagonal fence (corners touch)
  for (let i = 30; i < 35; i++) box(i, 0);      // a thin wall, five cells
  beforeAll(() => { dropSolids(); expect(stepSolids({ staticRoot: root }, 1000)).toBe(true); });
  test('a lone post is thin', () => { expect(solidAt(c(0), 1.5, c(0))).toBe(true); expect(solidWideAt(c(0), 1.5, c(0))).toBe(false); });
  test('a 2-cell counter, a diagonal fence and the end cells of a thin wall are not thin', () => {
    for (const [ix, iz] of [[10, 0], [11, 0], [20, 0], [21, 1], [22, 2], [30, 0], [34, 0]]) expect(solidWideAt(c(ix), 1.5, c(iz))).toBe(true);
  });
  test('the line player→camera uses the plain test: even the lone post blocks it', () => {
    // the player at x = 3, the camera line runs back (-x) through the post's cell at height 1.5
    const d = clearDistanceDrawn(3, c(0), 1.5, 0.45, -1, 0, 0, 5, Object.assign(Object.create(F), { nearR: 0.01 }), solidAt, solidWideAt);
    expect(d).toBeLessThan(5);
    const wall = clearDistanceDrawn(c(36), c(0), 1.5, 0.45, -1, 0, 0, 6, Object.assign(Object.create(F), { nearR: 0.01 }), solidAt, solidWideAt);
    expect(wall).toBeLessThan(6);
  });
});

describe('delays: a flicker does not keep the player hidden', () => {
  test('a line cut on and off every 0.1 s pulls the camera in', () => {
    const S = { dist: 5, hold: 0, releasing: false, speed: 0 };
    for (let i = 0; i < 150; i++) easeDist(S, (i % 6 < 3) ? 2 : 5, 5, 1 / 60, F, (i % 6 < 3) ? 2 : 5);
    expect(S.dist).toBeLessThan(4);
  });
});

describe('a focus moment holds the return of the chase view', () => {
  test('restored only when the moment is over', () => {
    const st = makeAside();
    asideStep(st, { aside: true, fpv: true, inGame: true });
    expect(asideStep(st, { aside: false, fpv: false, inGame: true, hold: true })).toBe(null);
    expect(asideStep(st, { aside: false, fpv: false, inGame: true, hold: true })).toBe(null);
    expect(asideStep(st, { aside: false, fpv: false, inGame: true, hold: false })).toBe('on');
  });
});
