/**
 * World life (make-believe tourists and wildlife in a player's world), the pure part: how many
 * tourists a world gets from what was built, the budget per graphics level, and where they may
 * walk (never into a pen or a prop, along the floor-tile paths when there are some).
 */
const plan = require('../game/world-life-plan.js');
const gameData = require('../../../shared/game-data');

const ZOO = gameData.playerZoo;
// The things a world is rich in: a fixture (no placed item but the chest is left in game-data)
const ITEMS = {
  tree: { cat: 'nature' }, bench_long: { cat: 'prop', seat: true }, swing: { cat: 'fun' }, floor_stone: { cat: 'floor', floor: true }, fence_wood: { cat: 'fence', enclose: true },
  lamp_post: { cat: 'prop' }, snack: { cat: 'shop', interact: { fullness: 10 } }, icecream: { cat: 'shop', interact: { fullness: 10 } }, kiosk_red: { cat: 'shop', interact: { fullness: 10 } }, water_machine: { cat: 'shop', interact: { fullness: 10 } },
};
const KNOBS = plan.lifeConfig(ZOO.life);
const G = { W: 24, H: 14, CELL: 1.2, ORIGIN_X: 0, ORIGIN_Z: 0 };
const WALK = [{ x1: 0, z1: 0, x2: G.W * G.CELL, z2: G.H * G.CELL }];
const centre = (gx, gz) => ({ x: (gx + 0.5) * G.CELL, z: (gz + 0.5) * G.CELL });
const cellOf = p => [Math.floor(p.x / G.CELL), Math.floor(p.z / G.CELL)];

describe('how lively a world is', () => {
  const S = (tool, n) => Array.from({ length: n }, () => ({ tool }));

  it('an empty world gets nobody; a few things bring the first tourist', () => {
    const empty = plan.worldRichness([], 0, ITEMS, KNOBS);
    expect(empty.score).toBe(0);
    expect(plan.touristTarget(empty.score, 'high', {}, KNOBS)).toBe(0);
    const small = plan.worldRichness([...S('tree', 2), ...S('bench_long', 1)], 1, ITEMS, KNOBS);
    expect(plan.touristTarget(small.score, 'high', {}, KNOBS)).toBe(1);
  });

  it('more build, more tourists, capped by the graphics level', () => {
    const rich = plan.worldRichness([
      ...S('floor_stone', 900), ...S('fence_wood', 190), ...S('tree', 120), ...S('lamp_post', 25),
      ...S('bench_long', 13), ...S('swing', 2), ...S('snack', 1), ...S('icecream', 1), ...S('kiosk_red', 1), ...S('water_machine', 2),
    ], 20, ITEMS, KNOBS);
    expect(rich.floors).toBe(900);
    expect(rich.walls).toBe(190);
    expect(rich.shops).toBe(5);
    expect(rich.seats).toBe(15);
    const mid = plan.worldRichness([...S('tree', 20), ...S('bench_long', 2), ...S('icecream', 1)], 5, ITEMS, KNOBS);
    const nMid = plan.touristTarget(mid.score, 'high', {}, KNOBS), nRich = plan.touristTarget(rich.score, 'high', {}, KNOBS);
    expect(nMid).toBeGreaterThan(1);
    expect(nRich).toBeGreaterThan(nMid);
    expect(nRich).toBe(KNOBS.cap.high);
    expect(plan.touristTarget(rich.score, 'low', {}, KNOBS)).toBe(KNOBS.cap.low);
    expect(plan.touristTarget(rich.score, 'medium', {}, KNOBS)).toBe(KNOBS.cap.medium);
  });

  it('fewer at night and in the rain, but a busy world is never empty', () => {
    const day = plan.touristTarget(400, 'high', { night: 0 }, KNOBS);
    const night = plan.touristTarget(400, 'high', { night: 1 }, KNOBS);
    const rain = plan.touristTarget(400, 'high', { rain: true }, KNOBS);
    expect(night).toBeLessThan(day);
    expect(rain).toBeLessThan(day);
    expect(night).toBeGreaterThanOrEqual(1);
    expect(plan.touristTarget(10, 'high', { night: 1, rain: true }, KNOBS)).toBe(1);
  });

  it('budget per graphics level: low is the lightest, no birds', () => {
    const low = plan.lifeBudget('low', KNOBS), med = plan.lifeBudget('medium', KNOBS), high = plan.lifeBudget('high', KNOBS);
    expect(low.tourists).toBeLessThan(med.tourists);
    expect(med.tourists).toBeLessThan(high.tourists);
    expect(low.birds).toBe(0);
    for (const k of ['butterflies', 'fireflies']) expect(low[k]).toBeLessThanOrEqual(high[k]);
    expect(plan.lifeBudget('nonsense', KNOBS)).toEqual(med);
  });

  it('works without the data section (defaults)', () => {
    const k = plan.lifeConfig(undefined);
    expect(plan.touristTarget(0, 'high', {}, k)).toBe(0);
    expect(plan.lifeBudget('high', k).tourists).toBeGreaterThan(0);
  });
});

describe('the walk grid', () => {
  it('closes cells under blockers (padded) and outside the walk rect', () => {
    const g = plan.buildLifeGrid({
      grid: G, walk: [{ x1: 0, z1: 0, x2: 12, z2: G.H * G.CELL }],
      obstacles: [{ rect: [6, 6, 7, 7] }, { x: 3, z: 3, r: 0.5 }, { x: 9, z: 9, r: 0 }],
      entrance: centre(2, 10),
    });
    const at = (x, z) => g.blocked[Math.floor(z / G.CELL) * G.W + Math.floor(x / G.CELL)];
    expect(at(6.5, 6.5)).toBe(1);
    expect(at(3, 3)).toBe(1);
    expect(at(9, 9)).toBe(0);      // r = 0 ground detail is walk-through
    expect(at(13, 3)).toBe(1);     // outside the walk rect
    expect(plan.canStand(g, 1, 1)).toBe(true);
  });

  it('keeps tourists out of a walled pen, even with an open gate', () => {
    // a ring of wall cells round 8..13 × 3..8, with a gap (a gate) at (10, 3); the gate is "solid"
    const solid = [];
    for (let x = 8; x <= 13; x++) { if (x !== 10) solid.push({ gx: x, gz: 3, w: 1, h: 1 }); solid.push({ gx: x, gz: 8, w: 1, h: 1 }); }
    for (let z = 4; z < 8; z++) { solid.push({ gx: 8, gz: z, w: 1, h: 1 }); solid.push({ gx: 13, gz: z, w: 1, h: 1 }); }
    const open = plan.buildLifeGrid({ grid: G, walk: WALK, solid, entrance: centre(2, 2) });
    const inside = centre(10, 5);
    expect(plan.canStand(open, inside.x, inside.z)).toBe(true); // the gap lets them in…
    solid.push({ gx: 10, gz: 3, w: 1, h: 1 });                  // …the gate is a wall to tourists
    const shut = plan.buildLifeGrid({ grid: G, walk: WALK, solid, entrance: centre(2, 2) });
    expect(shut.blocked[5 * G.W + 10]).toBe(0);                 // free, but…
    expect(plan.canStand(shut, inside.x, inside.z)).toBe(false); // …not joined to the entrance
    expect(plan.findLifePath(shut, centre(2, 2), inside)).toBeNull();
    // a spot to look at an animal in there is outside the wall
    const spot = plan.viewSpot(shut, inside.x, inside.z, () => 0.3, 1, 5);
    expect(spot).not.toBeNull();
    expect(plan.canStand(shut, spot.x, spot.z)).toBe(true);
  });

  it('a rotated item covers its turned footprint', () => {
    expect(plan.effDims(2, 1, Math.PI / 2)).toEqual([1, 2]);
    expect(plan.effDims(2, 1, Math.PI)).toEqual([2, 1]);
    const g = plan.buildLifeGrid({ grid: G, walk: WALK, solid: [{ gx: 5, gz: 5, w: 3, h: 1, yaw: Math.PI / 2 }] });
    expect(g.blocked[7 * G.W + 5]).toBe(1);
    expect(g.blocked[5 * G.W + 7]).toBe(0);
  });
});

describe('paths', () => {
  // A wall across the middle (x = 12) with one gap at the bottom; floor tiles laid as a U-shaped path
  const wall = [];
  for (let z = 0; z < G.H - 2; z++) wall.push({ gx: 12, gz: z, w: 1, h: 1 });
  const g = plan.buildLifeGrid({ grid: G, walk: WALK, solid: wall, entrance: centre(1, 1) });
  const onWall = p => { const [x, z] = cellOf(p); return x === 12 && z < G.H - 2; };

  it('goes round blockers, never through them', () => {
    const path = plan.findLifePath(g, centre(2, 2), centre(20, 2));
    expect(path).not.toBeNull();
    // every straight leg between waypoints stays on free cells
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], n = 40;
      for (let k = 0; k <= n; k++) {
        const p = { x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n };
        expect(onWall(p)).toBe(false);
      }
    }
    expect(path[path.length - 1]).toEqual(centre(20, 2));
  });

  it('prefers a paved path over cutting across the lawn', () => {
    // open field; a floor path goes 2 → down to row 6 → across → back up to the target
    const floors = [];
    for (let z = 2; z <= 6; z++) { floors.push({ gx: 2, gz: z, w: 1, h: 1 }); floors.push({ gx: 9, gz: z, w: 1, h: 1 }); }
    for (let x = 3; x < 9; x++) floors.push({ gx: x, gz: 6, w: 1, h: 1 });
    const fg = plan.buildLifeGrid({ grid: G, walk: WALK, floors, entrance: centre(2, 2) });
    expect(fg.floorCells.length).toBe(floors.length);
    const path = plan.findLifePath(fg, centre(2, 2), centre(9, 2), { grassCost: 3 });
    expect(path).not.toBeNull();
    // the path dips down to the paved row instead of going straight along row 2
    expect(Math.max(...path.map(p => p.z))).toBeGreaterThan(centre(0, 5).z);
    // and each leg between two paved waypoints stays on the paving
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const ia = plan.cellIndex(fg, a.x, a.z), ib = plan.cellIndex(fg, b.x, b.z);
      if (fg.floor[ia] && fg.floor[ib]) expect(plan.segmentOk(fg, a, b)).toBe(true);
    }
    // with grass as cheap as paving, it walks straight across
    const flat = plan.findLifePath(fg, centre(2, 2), centre(9, 2), { grassCost: 1 });
    for (const p of flat) expect(p.z).toBeCloseTo(centre(0, 2).z, 5);
  });

  it('a random stroll spot is on the paving', () => {
    const floors = [{ gx: 4, gz: 4, w: 3, h: 1 }];
    const fg = plan.buildLifeGrid({ grid: G, walk: WALK, floors, entrance: centre(1, 1) });
    for (let k = 0; k < 10; k++) {
      const s = plan.floorSpot(fg, Math.random);
      const [x, z] = cellOf(s);
      expect(z).toBe(4);
      expect(x).toBeGreaterThanOrEqual(4);
      expect(x).toBeLessThanOrEqual(6);
    }
    expect(plan.floorSpot(plan.buildLifeGrid({ grid: G, walk: WALK, entrance: centre(1, 1) }))).toBeNull();
  });
});

describe('the data', () => {
  it('has every line list the tourists use, all filled', () => {
    for (const k of ['look', 'fact', 'photo', 'admire', 'empty', 'sit', 'eat', 'buy', 'drink', 'pray', 'yield', 'hat', 'hatBack', 'stealIce', 'steal', 'slip', 'slipIce']) {
      expect(Array.isArray(KNOBS.lines[k])).toBe(true);
      expect(KNOBS.lines[k].length).toBeGreaterThan(0);
      for (const line of KNOBS.lines[k]) expect(line.length).toBeLessThanOrEqual(60);
    }
    expect(plan.fillLine(['Bé {a} kìa!'], { a: 'sư tử' })).toBe('Bé sư tử kìa!');
    expect(plan.fillLine(['Biết không? {f}'], { f: 'Hổ biết bơi.' })).toBe('Biết không? Hổ biết bơi.');
    expect(plan.fillLine([], {})).toBe('');
  });

  it('names only things that exist', () => {
    for (const sp of KNOBS.thieves) expect(gameData.species[sp]).toBeDefined();
  });
});
