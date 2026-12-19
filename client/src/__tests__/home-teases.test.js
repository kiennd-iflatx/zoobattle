/** What friends leave at a home (client side): the pure rules of the statue, the pink house, the hens; and the packs' words. */
import gameData from '@shared/game-data';
import { pinkLeft, chasing, henStep, HEN_COUNT, statueSpot, tauntOf, sway } from '../game/home-friends/tease-rules.js';
import vi from '../../../shared/i18n/vi/teases.json';
import en from '../../../shared/i18n/en/teases.json';

const T = gameData.homeFriends.teases;

test('the house goes less pink with every stroke, and is clean at the end', () => {
  expect(pinkLeft(0, 6)).toBe(1);
  expect(pinkLeft(3, 6)).toBeCloseTo(0.5);
  expect(pinkLeft(6, 6)).toBe(0);
  expect(pinkLeft(9, 6)).toBe(0);
});

test('a hen stops to peck for every handful of grain; hens chase at a gap and never overshoot', () => {
  expect(chasing(0)).toBe(HEN_COUNT);
  expect(chasing(1)).toBe(HEN_COUNT - 1);
  expect(chasing(99)).toBe(0);
  const out = { x: 0, z: 0, h: 0, moved: false };
  henStep({ x: 0, z: 0, h: 0 }, 0, 10, 1, out);
  expect(out.moved).toBe(true);
  expect(out.z).toBeGreaterThan(0);
  expect(out.z).toBeLessThanOrEqual(10);
  expect(out.h).toBeCloseTo(0);
  henStep({ x: 0, z: 9.5, h: 0 }, 0, 10, 1, out); // (closer than the gap: stays)
  expect(out.moved).toBe(false);
  expect(out.z).toBe(9.5);
  henStep({ x: 0, z: 0, h: 0 }, 0, 1.2, 10, out); // (a long step stops at the gap)
  expect(out.z).toBeLessThan(1.2);
});

test('the statue stands inside the gate; its taunts go round the lines of the pack', () => {
  const spot = statueSpot({ gate: { x: 33, z: 0.2 } });
  expect(spot.x).toBeLessThan(33);
  const seen = new Set();
  for (let i = 0; i < T.statue.lines * 2; i++) seen.add(tauntOf(3, i));
  expect(seen.size).toBe(T.statue.lines);
  expect(Math.abs(sway(1).roll)).toBeLessThan(0.2);
});

test('the statue stands in the open: not in a pen, not behind a fence, not on the gate bell', () => {
  const home = require('@shared/game-data').homestead, spot = statueSpot(home.spots);
  const near = (x1, z1, x2, z2) => { // distance from the spot to a segment
    const dx = x2 - x1, dz = z2 - z1, k = Math.max(0, Math.min(1, ((spot.x - x1) * dx + (spot.z - z1) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(spot.x - (x1 + k * dx), spot.z - (z1 + k * dz));
  };
  for (const p of home.pieces) {
    if (p.kind === 'plot') { const [x1, z1, x2, z2] = p.rect; expect(spot.x > x1 - 1 && spot.x < x2 + 1 && spot.z > z1 - 1 && spot.z < z2 + 1).toBe(false); }
    if (p.kind === 'fence') for (const [x1, z1, x2, z2] of p.segs) expect([p.id, near(x1, z1, x2, z2) > 1.5]).toEqual([p.id, true]);
  }
  expect(Math.hypot(spot.x - home.spots.gateBell.x, spot.z - home.spots.gateBell.z)).toBeGreaterThan(1.5);
});

test('every word of teasing is in both languages, one for one with the data', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
  for (let i = 0; i < T.statue.lines; i++) expect(vi[`statueLine_${i}`]).toBeTruthy();
  for (let i = 0; i < T.statue.knocked; i++) expect(vi[`knockedLine_${i}`]).toBeTruthy();
  for (const k of Object.keys(T.pranks.kinds)) {
    for (const key of [`kind_${k}`, `desc_${k}`, `fixBtn_${k}`, `hit_${k}_0`, `hit_${k}_1`, `hit_${k}_2`, `done_${k}_0`, `done_${k}_1`]) { expect(vi[key]).toBeTruthy(); expect(en[key]).toBeTruthy(); }
  }
  for (const f of Object.keys(vi)) expect(en[f].length).toBeGreaterThan(0);
});
