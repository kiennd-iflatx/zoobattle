import gameData from '@shared/game-data';
import {
  HOP_SEC, HOP_H, TOPPLE, TOPPLE_ACTS, rideMult, isWalker, hopFrame, toppleFrame, offReason, stunOff,
  vSlot, vSpot, V, riderLead, pickRide, nearestRide, trailBudget, teamCap, RIDER_TEAM,
  wayOf, skillOf, wadesOn, skillSec, skillLeft, rideSpeed, inWaterAt, soarLift, SOAR_RISE, wetOf, skillButton,
} from '../game/spirit-ride-rules.js';

describe('Cưỡi Linh Thú rules', () => {
  test('a rider goes faster than walking by the rank of the Linh Thú, as game-data says (the server allows the same)', () => {
    const S = gameData.spirits, by = S.ride.byRarity;
    const of = r => Object.keys(S.species).find(id => S.species[id].rarity === r);
    for (const r of S.rarityOrder) {
      const m = rideMult(gameData, of(r));
      expect(m).toBe(by[r]);
      expect(m).toBeGreaterThan(1);
      expect(m).toBeLessThanOrEqual(2);
    }
    // a legendary rides a little faster than a rare one, never slower
    expect(rideMult(gameData, of('legendary'))).toBeGreaterThan(rideMult(gameData, of('rare')));
    expect(rideMult(gameData, 'nope')).toBe(by[S.rarityOrder[0]]);
  });

  test('getting on: from the ground to the seat in one short hop, the mount popping up', () => {
    expect(HOP_SEC).toBeLessThanOrEqual(0.6);
    const a = hopFrame('on', 0), mid = hopFrame('on', 0.5), b = hopFrame('on', 1);
    expect(a.lift).toBe(0);
    expect(b.lift).toBe(1);
    expect(a.up).toBeCloseTo(0, 6);
    expect(mid.up).toBeCloseTo(HOP_H, 6);
    expect(b.up).toBeCloseTo(0, 6);
    expect(a.scale).toBeLessThan(0.5);
    expect(hopFrame('on', 0.7).scale).toBeGreaterThan(1); // the pop overshoots
    expect(b.scale).toBeCloseTo(1, 6);
  });

  test('getting off: from the seat to the ground, the mount shrinking away', () => {
    const a = hopFrame('off', 0), b = hopFrame('off', 1);
    expect(a.lift).toBe(1);
    expect(b.lift).toBe(0);
    expect(a.scale).toBeCloseTo(1, 6);
    expect(b.scale).toBeLessThan(0.2);
    expect(hopFrame('off', 2)).toEqual(b); // past the end: held at the end
  });

  test('a toppled mount tips over, lies a moment, then is gone', () => {
    expect(toppleFrame(0).roll).toBeCloseTo(0, 6);
    expect(toppleFrame(TOPPLE.tip).roll).toBeCloseTo(TOPPLE.roll, 6);
    expect(toppleFrame((TOPPLE.tip + TOPPLE.lie) / 2).scale).toBe(1);
    expect(toppleFrame(TOPPLE.lie + 0.1).scale).toBeLessThan(1);
    expect(toppleFrame(TOPPLE.gone).done).toBe(true);
  });

  test('what gets a rider off by itself', () => {
    expect(offReason({})).toBeNull();
    expect(offReason({ sitting: true })).toBe('sit');
    expect(offReason({ pose: true })).toBe('pose');
    expect(offReason({ game: true, sitting: true })).toBe('game');
    expect(offReason({ link: true })).toBe('link');
    expect(offReason({ hidden: true })).toBe('hide');
  });

  test('a chaos knock topples rider and mount; any other stun is a hop off', () => {
    for (const act of ['banana_slip', 'panda_blown', 'ghost_zap', 'skunk_stunk']) {
      expect(TOPPLE_ACTS.has(act)).toBe(true);
      expect(stunOff(act)).toBe('topple');
    }
    expect(stunOff('box_peek')).toBe('hop');
    expect(stunOff(null)).toBe('hop');
  });

  test('walkers walk the file, everything else flies the V', () => {
    expect(isWalker('walk')).toBe(true);
    expect(isWalker('waddle')).toBe(true);
    for (const mv of ['fly', 'swim', 'dragon', 'serpent']) expect(isWalker(mv)).toBe(false);
  });

  test('the V: pairs on both sides behind the lead, further back and higher row by row', () => {
    const s = [0, 1, 2, 3].map(i => vSlot(i, 3));
    expect(s[0].back).toBeCloseTo(3, 6);
    expect(s[0].side).toBeCloseTo(-s[1].side, 6);
    expect(s[2].back).toBeGreaterThan(s[0].back);
    expect(Math.abs(s[2].side)).toBeGreaterThan(Math.abs(s[0].side));
    expect(s[2].up).toBeGreaterThan(s[0].up);
    expect(s[0].up).toBeCloseTo(V.up, 6);
    // behind an owner facing +x (h = 0: forward is (1, 0)): x behind, one each side in z
    const a = vSpot(10, 5, 0, s[0]), b = vSpot(10, 5, 0, s[1]);
    expect(a.x).toBeCloseTo(7, 6);
    expect(b.x).toBeCloseTo(7, 6);
    expect(a.z - 5).toBeCloseTo(-(b.z - 5), 6);
    expect(Math.abs(a.z - 5)).toBeGreaterThan(0.5);
    // facing −z (h = π/2: forward (0, −1)): behind is +z
    const c = vSpot(0, 0, Math.PI / 2, s[0]);
    expect(c.z).toBeCloseTo(3, 6);
  });

  test('a rider\'s file starts behind the tail of what they ride', () => {
    expect(riderLead(0.3, 4, 0.5, 2)).toBeCloseTo(0.3 + 2 + 0.5, 6);
    expect(riderLead(-0.5, 1, 0.5, 2)).toBe(2); // a small one: never nearer than the usual lead
  });

  test('the Cưỡi button: the last one ridden, else the team\'s first, else the first hatched', () => {
    const owned = { b: 20, a: 10, c: 30 };
    expect(pickRide(owned, ['c'], 'b')).toBe('b');
    expect(pickRide(owned, ['c', 'a'], 'gone')).toBe('c');
    expect(pickRide(owned, ['c'], 'b', ['a'])).toBe('a'); // near beats last
    expect(pickRide(owned, ['c'], 'b', [])).toBe('b');    // none near: the last
    expect(pickRide(owned, ['c'], 'b', ['x', 'c', 'a'])).toBe('c'); // nearest of the near ones (nearest first)
    expect(pickRide(owned, ['c'], 'b', ['x'])).toBe('b'); // not mine: ignored
    expect(nearestRide([{ id: 'a', d: 2 }, { id: 'b', d: 1 }], null, 1.5).id).toBe('b');
    expect(nearestRide([{ id: 'a', d: 1.5 }, { id: 'b', d: 0.2 }], 'b', 1.5).id).toBe('a'); // the one I just got off, at my feet
    expect(nearestRide([{ id: 'b', d: 0.2 }], 'b', 1.5).id).toBe('b');
    expect(nearestRide([], null, 1.5)).toBeNull();
    expect(pickRide(owned, [], null)).toBe('a');
    expect(pickRide({}, [], 'a')).toBeNull();
    expect(pickRide(null, null, null)).toBeNull();
  });
});

describe('element trail budget', () => {
  test('others get fewer trails on weaker graphics, never below none', () => {
    expect([1, 3, 5].map(trailBudget)).toEqual([0, 2, 4]);
    expect(trailBudget(0)).toBe(0);
  });
});

describe('team drawn for other players', () => {
  test('mine whole, others up to the cap, a rider\'s team at least RIDER_TEAM', () => {
    expect(teamCap(true, 5, 1, false)).toBe(5);
    expect(teamCap(false, 5, 1, false)).toBe(1);
    expect(teamCap(false, 5, 1, true)).toBe(RIDER_TEAM);
    expect(teamCap(false, 5, 5, true)).toBe(5);
    expect(teamCap(false, 5, 0, true)).toBe(RIDER_TEAM);
  });
});

describe('nét riêng theo dáng (one skill a way)', () => {
  const S = gameData.spirits, R = S.ride;
  const byWay = w => Object.keys(S.species).filter(id => S.species[id].way === w);
  const [WALK] = byWay('walk'), [FLY] = byWay('fly'), [SWIM] = byWay('swim'), [DRAGON] = byWay('dragon'), [SERPENT] = byWay('serpent');

  test('every Linh Thú is of one of the five kinds; each way has its skill', () => {
    expect(['walk', 'fly', 'swim', 'dragon', 'serpent'].reduce((n, w) => n + byWay(w).length, 0)).toBe(Object.keys(gameData.spirits.species).length);
    expect(skillOf(gameData, WALK)).toBe('dash');
    for (const id of [FLY, DRAGON, SERPENT]) expect(skillOf(gameData, id)).toBe('soar');
    expect(skillOf(gameData, SWIM)).toBe('splash');
    expect(wayOf(gameData, 'nope')).toBe('walk');
  });

  test('water: fliers, dragons, serpents and swimmers cross it, walkers and nobody do not', () => {
    for (const id of [FLY, DRAGON, SERPENT, SWIM]) expect(wadesOn(gameData, id)).toBe(true);
    expect(wadesOn(gameData, WALK)).toBe(false);
    expect(wadesOn(gameData, null)).toBe(false);
    const obst = [{ rect: [0, 0, 2, 10], water: true }, { rect: [5, 0, 8, 3] }, { x: 20, z: 20, r: 1 }];
    expect(inWaterAt(obst, 1, 5)).toBe(true);
    expect(inWaterAt(obst, 6, 1)).toBe(false); // a pen is not water
    expect(inWaterAt(obst, 2.5, 5)).toBe(false);
    expect(inWaterAt(obst, 2.5, 5, 1)).toBe(true);
    expect(inWaterAt(null, 1, 1)).toBe(false);
  });

  test('speed: the base stays byRarity; × dash.mult while dashing; × waterMult for a swimmer in water only', () => {
    expect(rideSpeed(gameData, WALK)).toBe(rideMult(gameData, WALK));
    expect(rideSpeed(gameData, WALK, { dashing: true })).toBeCloseTo(rideMult(gameData, WALK) * R.skills.dash.mult, 9);
    expect(R.skills.dash.mult).toBe(1.4);
    expect(R.skills.dash.sec).toBe(1);
    expect(rideSpeed(gameData, SWIM, { inWater: true })).toBeCloseTo(rideMult(gameData, SWIM) * 1.35, 9);
    expect(rideSpeed(gameData, SWIM, { inWater: false })).toBe(rideMult(gameData, SWIM));
    expect(rideSpeed(gameData, FLY, { inWater: true })).toBe(rideMult(gameData, FLY)); // no extra speed over water
  });

  test('cooldown: 10 s from the press, ready again after', () => {
    expect(skillSec(gameData)).toBe(10);
    expect(skillLeft(gameData, 0, 5000)).toBe(0);
    expect(skillLeft(gameData, 1000, 1000)).toBe(10);
    expect(skillLeft(gameData, 1000, 6000)).toBe(5);
    expect(skillLeft(gameData, 1000, 12000)).toBe(0);
  });

  test('Vút: up about 3 m quickly, glides back down over ~2 s, 0 outside', () => {
    const { up, sec } = R.skills.soar;
    expect(up).toBe(3); expect(sec).toBe(2);
    expect(soarLift(0, up, sec)).toBe(0);
    expect(soarLift(sec * SOAR_RISE, up, sec)).toBeCloseTo(up, 6);
    expect(soarLift(sec, up, sec)).toBe(0);
    expect(soarLift(-1, up, sec)).toBe(0);
    let last = -1;
    for (let t = 0; t <= sec * SOAR_RISE; t += 0.05) { const v = soarLift(t, up, sec); expect(v).toBeGreaterThanOrEqual(last); last = v; }
    for (let t = sec * SOAR_RISE; t < sec; t += 0.05) { const v = soarLift(t, up, sec); expect(v).toBeLessThanOrEqual(last + 1e-9); last = v; }
  });

  test('Té nước: who is within the radius gets wet', () => {
    const pts = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 4.5, z: 0 }];
    expect(wetOf(pts, 0, 0, R.skills.splash.r)).toEqual([pts[0], pts[1]]);
  });

  test('the button: only while seated; ready when free and cooled down; the ring is the share left', () => {
    expect(skillButton(gameData, null, { phase: 'ride' })).toBe(null);
    expect(skillButton(gameData, FLY, { phase: 'on' })).toBe(null);
    expect(skillButton(gameData, FLY, { phase: 'ride' })).toEqual({ skill: 'soar', ready: true, left: 0, frac: 0 });
    expect(skillButton(gameData, WALK, { phase: 'ride', left: 5 })).toEqual({ skill: 'dash', ready: false, left: 5, frac: 0.5 });
    expect(skillButton(gameData, SWIM, { phase: 'ride', held: true }).ready).toBe(false);
  });
});
