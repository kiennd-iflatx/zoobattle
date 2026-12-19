// Every species that can live in a home's yard stands where its habitat says: water and shore species start and wander only on the yard's
// water (the stream / pond pieces of game-data homestead), land species only on the yard's land, sea species do not come.
import gameData from '@shared/game-data';
import { habitatOf, waterRectOf, yardSuits, yardSpawn, landOf, roamOf, roamPlan } from '@shared/duel/yard';
import { randPoint, inParts, hitsObst } from '../game/nav.js';

const H = gameData.homestead;
const water = H.pieces.filter(p => p.kind === 'water').flatMap(p => p.rects);
const onWater = (x, z, r = 0) => water.some(([x1, z1, x2, z2]) => x - r >= x1 && x + r <= x2 && z - r >= z1 && z + r <= z2);
const touchesWater = (x, z, r) => water.some(([x1, z1, x2, z2]) => x + r > x1 && x - r < x2 && z + r > z1 && z - r < z2);
const R = 0.8; // the biggest body radius a yard beast keeps (home.js caps it)
const space = ([x1, z1, x2, z2]) => ({ x1, z1, x2, z2, obst: [], parts: null });
const L = landOf(gameData), landSpace = () => ({ x1: L.box[0], z1: L.box[1], x2: L.box[2], z2: L.box[3], obst: L.obst.map(rect => ({ rect })), parts: L.parts }); // (as home.js lays it, in local metres)
const house = gameData.homestead.buildings.cabin, inHouse = (x, z) => x > house.x - house.w / 2 && x < house.x + house.w / 2 && z > house.z - house.d / 2 && z < house.z + house.d / 2;

describe('yard beasts keep to their habitat', () => {
  const wet = waterRectOf(gameData, H.pieces);
  const ids = Object.keys(gameData.species);
  test('the yard has water, and the land beasts roam the whole main land: far wider than the old 8 x 12 m box, never in the water, the house or off the land edge', () => {
    expect(wet).not.toBeNull();
    const sp = landSpace(), pts = [];
    for (let i = 0; i < 400; i++) pts.push(randPoint(sp, R));
    for (const p of pts) {
      expect(touchesWater(p.x, p.z, R)).toBe(false);
      expect(inHouse(p.x, p.z)).toBe(false);
      expect(inParts(sp, p.x, p.z, R)).toBe(true);
      expect(hitsObst(sp.obst, p.x, p.z, R)).toBe(false);
    }
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(40); // (the old yard was 8 m wide)
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(40);
  });
  test('roamPlan: by night back to the house, by day now and then near the player (only when near), else the whole land; the data is valid', () => {
    const roam = roamOf(gameData);
    expect(roamPlan(roam, roam.nightAt, 0, true)).toBe('house');
    expect(roamPlan(roam, 1, 0.9, false)).toBe('house');
    expect(roamPlan(roam, 0, roam.nearChance - 0.01, true)).toBe('player');
    expect(roamPlan(roam, 0, roam.nearChance - 0.01, false)).toBe('roam');
    expect(roamPlan(roam, 0, roam.nearChance + 0.01, true)).toBe('roam');
    expect(require('@shared/duel/yard').checkYard(gameData)).toEqual([]);
  });
  test('the yard water is real water, every metre of it', () => {
    expect(onWater(wet[0], wet[1]) && onWater(wet[2], wet[3]) && onWater(wet[0], wet[3]) && onWater(wet[2], wet[1])).toBe(true);
    for (let i = 0; i < 200; i++) { const p = randPoint(space(wet), R); expect(onWater(p.x, p.z, R)).toBe(true); }
  });
  test.each(ids)('%s: spawn and wander targets are on the right ground', id => {
    const h = habitatOf(gameData, id), isWet = h === 'water' || h === 'shore';
    expect(yardSuits(h, isWet ? wet : null)).toBe(h !== 'sea');
    if (h === 'sea') return;
    const sp = isWet ? space(wet) : landSpace(), pts = [];
    if (isWet) for (let n = 0; n < 6; n++) { const [x, z] = yardSpawn(wet, n); pts.push({ x, z }); }
    for (let i = 0; i < 100; i++) pts.push(randPoint(sp, R));
    for (const p of pts) {
      if (isWet) expect(onWater(p.x, p.z, R)).toBe(true);
      else expect(touchesWater(p.x, p.z, R)).toBe(false);
    }
  });
  test('every species with the aquatic flag lives in water, not on land', () => {
    for (const id of ids) if (gameData.species[id].aquatic) expect(['water', 'shore', 'sea']).toContain(habitatOf(gameData, id));
  });
});
