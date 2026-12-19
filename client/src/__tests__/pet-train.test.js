import {
  rankOrder, newTrail, trailPush, trailAt, standing, fileOffsets, trailKeep, standSpots, followPace, catchUp,
  TRAIL_STEP, TRAIL_JUMP, LEAD, FILE_GAP, STAND_SEC, CATCH_UP, FAR_CATCH_UP, RING_IN, DASH_AT, DASH_END, DASH_MAX_SEC, SNAP_AT,
} from '../game/pet-train.js';

const RANKS = ['rare', 'epic', 'legendary'];
const RANK = { a: 'rare', b: 'legendary', c: 'epic', d: 'legendary', e: 'rare' };
// nav.js steer: a heading h moves along (cos h, −sin h)
const forward = h => ({ x: Math.cos(h), z: -Math.sin(h) });

/** The owner walks the points in order, one step per 0.1 s. */
function walk(points, keep = 40) {
  const t = newTrail();
  points.forEach(([x, z], i) => trailPush(t, x, z, i * 0.1, keep));
  return t;
}

describe('Linh Thú team: one file while walking, arcs by rank while standing', () => {
  test('the team is led by the highest rank, the same rank keeps the player\'s order', () => {
    expect(rankOrder(['a', 'b', 'c', 'd', 'e'], id => RANK[id], RANKS)).toEqual(['b', 'd', 'c', 'a', 'e']);
  });

  test('a footprint only every TRAIL_STEP metres; a jump starts the trail over', () => {
    const t = newTrail();
    trailPush(t, 0, 0, 0, 40);
    trailPush(t, TRAIL_STEP / 2, 0, 0.1, 40);
    expect(t.pts).toHaveLength(1);
    trailPush(t, TRAIL_STEP, 0, 0.2, 40);
    expect(t.pts).toHaveLength(2);
    expect(t.movedAt).toBe(0.2);
    trailPush(t, TRAIL_STEP + TRAIL_JUMP + 1, 0, 0.3, 40);
    expect(t.pts).toEqual([{ x: TRAIL_STEP + TRAIL_JUMP + 1, z: 0 }]);
  });

  test('a teleport of a standing owner counts as a move: the team leaves the spot the owner left', () => {
    const t = newTrail();
    trailPush(t, 0, 0, 0, 40);
    trailPush(t, TRAIL_STEP, 0, 0.1, 40);
    expect(standing(t, 0.1 + STAND_SEC + 1)).toBe(true); // standing: the team stood in arcs keyed by movedAt
    const at = 0.1 + STAND_SEC + 1;
    trailPush(t, 40, 30, at, 40); // the arena's ring, the concert seat, home
    expect(t.movedAt).toBe(at); // new arcs once they stand again, round the new spot
    expect(standing(t, at)).toBe(false);
    // Meanwhile their place on the trail is the owner's new spot: far, so they dash or appear there
    const spot = trailAt(t, 40, 30, 3);
    expect(spot).toMatchObject({ x: 40, z: 30 });
    expect(catchUp(Math.hypot(40 - 0, 30 - 0)).mode).toBe('snap');
  });

  test('the trail keeps only about `keep` metres', () => {
    const pts = Array.from({ length: 200 }, (_, i) => [i * 0.5, 0]);
    const t = walk(pts, 10);
    const len = t.pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - t.pts[i].x, p.z - t.pts[i].z), 0);
    expect(len).toBeGreaterThanOrEqual(10);
    expect(len).toBeLessThan(11);
  });

  test('a spot back along the trail follows the path round a corner, not the straight line', () => {
    // East 6 m, then north 6 m (z falls): the owner stands at (6, -6)
    const pts = [];
    for (let i = 0; i <= 12; i++) pts.push([i * 0.5, 0]);
    for (let i = 1; i <= 12; i++) pts.push([6, -i * 0.5]);
    const t = walk(pts);
    const near = trailAt(t, 6, -6, 3);
    expect(near.x).toBeCloseTo(6, 6);
    expect(near.z).toBeCloseTo(-3, 6);
    expect(near.h).toBeCloseTo(Math.PI / 2, 6); // walked north there
    const far = trailAt(t, 6, -6, 9); // 6 back up the north leg, 3 more along the east one
    expect(far.x).toBeCloseTo(3, 6);
    expect(far.z).toBeCloseTo(0, 6);
    expect(far.h).toBeCloseTo(0, 6);
    // Past the oldest footprint it waits where the owner started
    expect(trailAt(t, 6, -6, 50)).toMatchObject({ x: 0, z: 0 });
  });

  test('members keep room for their own length, the first leaves room for the companion', () => {
    const lens = [3.4, 1.3, 2.2];
    const at = fileOffsets(lens);
    expect(at[0]).toBeCloseTo(LEAD + 1.7, 6);
    for (let i = 1; i < lens.length; i++) expect(at[i] - at[i - 1]).toBeCloseTo(lens[i - 1] / 2 + FILE_GAP + lens[i] / 2, 6);
    expect(fileOffsets(lens, 1.25)[0]).toBeCloseTo(LEAD * 1.25 + 1.7, 6);
    expect(trailKeep(lens)).toBeGreaterThan(at[2] + 1.1);
  });

  test('standing = no step for STAND_SEC', () => {
    const t = walk([[0, 0], [1, 0]]);
    expect(standing(t, 0.1 + STAND_SEC / 2)).toBe(false);
    expect(standing(t, 0.1 + STAND_SEC + 0.01)).toBe(true);
    expect(standing(newTrail(), 0)).toBe(true);
  });

  test.each([0, 1, -2.5])('arcs by rank behind the owner, nearest first, facing out, no two touching (heading %p)', h => {
    const members = [
      { rank: 'legendary', len: 3.4, w: 1.2 }, { rank: 'legendary', len: 2.5, w: 1.4 },
      { rank: 'epic', len: 1.3, w: 2.6 }, { rank: 'rare', len: 3, w: 0.9 }, { rank: 'rare', len: 1.8, w: 1 },
    ];
    const spots = standSpots(members, 5, 5, h, 1.25);
    const f = forward(h);
    const radius = s => Math.hypot(s.x - 5, s.z - 5);
    for (const s of spots) {
      expect((s.x - 5) * f.x + (s.z - 5) * f.z).toBeLessThan(0.5); // not ahead of the owner
      const out = forward(s.h);
      expect(out.x * (s.x - 5) + out.z * (s.z - 5)).toBeCloseTo(radius(s), 6); // faces straight out
    }
    // One radius per rank, growing outward with the rank order
    expect(radius(spots[0])).toBeCloseTo(radius(spots[1]), 6);
    expect(radius(spots[2])).toBeGreaterThan(radius(spots[0]) + 1.7 + 0.65 - 1e-6);
    expect(radius(spots[3])).toBeCloseTo(radius(spots[4]), 6);
    expect(radius(spots[3])).toBeGreaterThan(radius(spots[2]));
    // Neighbours on an arc stand at least their half widths apart
    for (const [i, j] of [[0, 1], [3, 4]]) {
      const d = Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z);
      expect(d).toBeGreaterThan((members[i].w + members[j].w) / 2 * 0.95);
    }
  });

  test('a single member stands straight behind the owner', () => {
    const [s] = standSpots([{ rank: 'epic', len: 2, w: 1 }], 0, 0, 0);
    expect(s.z).toBeCloseTo(0, 6);
    expect(s.x).toBeLessThan(-1.5);
  });

  test('a Linh Thú never walks much faster than its owner', () => {
    expect(followPace(1.2, 1.7, 0.8)).toBeCloseTo(1.7, 6);
    expect(followPace(1.2, 1.7, 5)).toBeLessThanOrEqual(1.7 * CATCH_UP + 1e-9);
    expect(followPace(1.2, 1.7, 12)).toBeLessThanOrEqual(1.7 * FAR_CATCH_UP + 1e-9);
    expect(followPace(1.2, 0, 3)).toBeLessThanOrEqual(1.2 * CATCH_UP + 1e-9); // owner standing: its own pace
  });

  test('a rider\'s file starts behind the Linh Thú they ride, and the arcs keep clear of it', () => {
    const lens = [1.2, 1];
    const lead = 4;
    expect(fileOffsets(lens, 1, lead)[0]).toBeCloseTo(lead + 0.6, 6);
    expect(trailKeep(lens, 1, lead)).toBeGreaterThan(trailKeep(lens));
    const [s] = standSpots([{ rank: 'epic', len: 1, w: 1 }], 0, 0, 0, 1, lead);
    expect(Math.hypot(s.x, s.z)).toBeGreaterThanOrEqual(lead + 0.5 - 1e-9);
    // no lead given: the usual first arc
    const [u] = standSpots([{ rank: 'epic', len: 1, w: 1 }], 0, 0, 0);
    expect(Math.hypot(u.x, u.z)).toBeCloseTo(RING_IN + 0.5, 6);
  });

  test('left far behind it dashes ("phóng vèo"), and only appears at its place when very far', () => {
    expect(catchUp(2).mode).toBe('walk');
    expect(catchUp(DASH_AT + 0.5).mode).toBe('dash');
    expect(catchUp(DASH_AT + 0.5).mult).toBeGreaterThan(1);
    // a dash goes on until it is close, not just under DASH_AT
    expect(catchUp(DASH_AT - 1, 0.5).mode).toBe('dash');
    expect(catchUp(DASH_END - 0.1, 0.5).mode).toBe('walk');
    // a teleport, or a dash that gets nowhere
    expect(catchUp(SNAP_AT + 1).mode).toBe('snap');
    expect(catchUp(DASH_AT, DASH_MAX_SEC + 0.1).mode).toBe('snap');
  });
});
