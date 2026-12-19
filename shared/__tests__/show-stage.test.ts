import { STAGE, faceAt, faceOf, stageGroundAt, venueOf } from '../show-stage';

describe('show stage: the venue of a map', () => {
  it('is found from the map\'s show_stage object, none without one', () => {
    expect(venueOf({ objects: [] })).toBeNull();
    expect(venueOf({ objects: [{ tool: 'tree', gx: 1, gz: 1 }, { tool: 'show_stage', gx: 4, gz: 6, w: 20, h: 20 }] })).toBeTruthy();
  });
});

/**
 * The stands are cut into blocks by the lanes; each block is walled in by the lane walls, the front
 * rail and the outer railing (client game/show-stage.js), so an aisle (down to the walkway) or an
 * outside stair is the only way off it. A block without one traps whoever sits there (the
 * north-west block once had neither: after a concert the player could not walk away).
 */
describe('show stage: a way off every block of the stands', () => {
  // Side k's "along" grows towards side k-1: an aisle at along < 0 lies in the block towards side k+1
  const blocks = () => {
    const lanes = [...STAGE.lanes].sort((a, b) => a - b);
    return lanes.map((from, i) => {
      const to = lanes[(i + 1) % lanes.length], between: number[] = [];
      for (let k = (from + 1) % 8; k !== to; k = (k + 1) % 8) between.push(k);
      const aisles = STAGE.aisles.filter(([k, a]) => (k === from && a < 0) || (k === to && a > 0) || between.includes(k));
      const stairs = STAGE.stairs.filter(k => between.includes(k));
      return { from, to, exits: aisles.length + stairs.length, aisles: aisles.length };
    });
  };

  test('every block between two lanes has an aisle down to the walkway', () => {
    for (const b of blocks()) expect({ ...b, ok: b.aisles >= 1 }).toMatchObject({ ok: true });
  });

  test('aisles lie on their side, clear of the lane walls', () => {
    for (const [k, a] of STAGE.aisles) {
      expect(k % 2).toBe(0);
      expect(Math.abs(a) - STAGE.aisleHalf).toBeGreaterThan(STAGE.laneHalf + 0.3 + 0.8); // lane wall + a walker
      expect(Math.abs(a) + STAGE.aisleHalf).toBeLessThan(faceAt(k, STAGE.standIn).half);
    }
  });

  test('an aisle climbs from the walkway to the top tier in half steps', () => {
    const st = { ...STAGE, cx: 0, cz: 0 }, top = STAGE.tiers * STAGE.tierH;
    for (const [k, a] of STAGE.aisles) {
      const phi = k * Math.PI / 4, nx = -Math.sin(phi), nz = Math.cos(phi);
      let last = 0;
      for (let d = STAGE.fenceA + 0.6; d <= STAGE.standOut - 0.1; d += 0.05) {
        const x = nx * d + nz * a, z = nz * d - nx * a; // along = x·nz − z·nx
        expect(faceOf(x, z).k).toBe(k);
        const y = stageGroundAt(st, x, z);
        expect(y - last).toBeLessThanOrEqual(STAGE.tierH / 2 + 1e-9);
        last = y;
      }
      expect(last).toBeCloseTo(top);
    }
  });
});
