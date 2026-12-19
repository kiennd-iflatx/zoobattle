import fs from 'fs';
import path from 'path';
import {
  ELEMENTS, ELEMENT_LOOK, qualityShare, particleCount, flutter, bounceY,
  TRAIL, trailPace, beatsCrossed, beatLength, beatPieces, streamStep, trailCap, trailReach, trailLife, sproutRise, crackOpen,
  eggDropPose, eggDropDur, crackAmp, crackPose, shardCount, fakeHatchPose, FAKE_SEC,
  hatchBurstPose, hatchCount, dancePose, danceHearts, DANCE_SEC, faintPose, FAINT_SEC,
  GAG_DUR, gagDur, gagMarks, skillClock, skillOf, arcPoints, wallBlocks, ringPoints,
  leafSpiral, headingOf, SKILL,
  hatchShowPose, beastOutPose, hatchTierLevel, HATCH_SHOW, BEAST_OUT_SEC,
} from '../game/spirit-fx/spirit-fx-rules.js';

const spirits = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../shared/game-data/spirits.json'), 'utf8'));

describe('element colours stay with spirits.json', () => {
  test('five elements, same hex as the data', () => {
    expect(ELEMENTS).toEqual(['kim', 'moc', 'tho', 'thuy', 'hoa']);
    for (const id of ELEMENTS) {
      const row = spirits.spirits.elements[id];
      expect(ELEMENT_LOOK[id].color).toBe(parseInt(row.color.slice(1), 16));
      expect(ELEMENT_LOOK[id].dark).toBe(parseInt(row.dark.slice(1), 16));
    }
  });
});

describe('quality share', () => {
  test('reduce motion is the smallest, high is full', () => {
    expect(qualityShare('high', true)).toBe(0.35);
    expect(qualityShare('low', false)).toBe(0.5);
    expect(qualityShare('medium', false)).toBe(0.75);
    expect(qualityShare('high', false)).toBe(1);
    expect(qualityShare('low', true)).toBe(0.35);
  });
  test('counts shrink but never hit zero', () => {
    expect(particleCount(20, 'high', false)).toBe(20);
    expect(particleCount(20, 'low', false)).toBe(10);
    expect(particleCount(20, 'high', true)).toBe(7);
    expect(particleCount(1, 'high', true)).toBe(1);
  });
});

describe('ride trail', () => {
  test('standing still: no pace, nothing comes off', () => {
    expect(trailPace(0)).toBe(0);
    expect(trailPace(TRAIL.movingAt - 0.01)).toBe(0);
    expect(beatPieces(3, 0)).toBe(0);
    expect(streamStep(10, 0, 0.016, 0.7)).toEqual({ emit: 0, acc: 0 });
  });
  test('slow gives little, fast gives a lot', () => {
    const slow = trailPace(3.2), fast = trailPace(8.8);
    expect(slow).toBeGreaterThan(0);
    expect(slow).toBeLessThan(0.5);
    expect(fast).toBe(1);
    expect(beatPieces(3, slow)).toBeLessThan(beatPieces(3, fast));
    expect(beatPieces(3, 0.01, 'low', true)).toBe(1); // weak device, calm: still a shape
  });
  test('beats follow the road: a faster ride beats more often', () => {
    const L = beatLength(3);
    expect(L).toBeGreaterThanOrEqual(TRAIL.beatM);
    const perSec = v => beatsCrossed(0.001, (v / L) * Math.PI);
    expect(perSec(8.8)).toBeGreaterThan(perSec(3.2));
    expect(beatsCrossed(5, 4)).toBe(0);
    expect(beatsCrossed(0.1, 100)).toBe(3); // a long frame never dumps a pile
  });
  test('the stream keeps its fraction', () => {
    const a = streamStep(10, 1, 0.05, 0);
    expect(a.emit).toBe(0);
    const b = streamStep(10, 1, 0.06, a.acc);
    expect(b.emit).toBe(1);
    expect(b.acc).toBeGreaterThanOrEqual(0);
    expect(b.acc).toBeLessThan(1);
    expect(streamStep(10, 1, 0.05, 0, 'high', true).acc).toBeLessThan(a.acc);
  });
  test('the wake is short: full near the tail, gone by maxM', () => {
    expect(trailReach(0)).toBe(1);
    expect(trailReach(TRAIL.fullM)).toBe(1);
    expect(trailReach((TRAIL.fullM + TRAIL.maxM) / 2)).toBeGreaterThan(0);
    expect(trailReach(TRAIL.maxM)).toBe(0);
    expect(TRAIL.maxM).toBeLessThanOrEqual(4);
  });
  test('weak devices and calm hold fewer pieces', () => {
    expect(trailCap('low')).toBeLessThan(trailCap('medium'));
    expect(trailCap('medium')).toBeLessThan(trailCap('high'));
    expect(trailCap('high', true)).toBeLessThanOrEqual(trailCap('low'));
  });
  test('life, sprout and crack curves start and end at nothing', () => {
    expect(trailLife(0.5, 1)).toBe(1);
    expect(trailLife(1, 1)).toBe(0);
    expect(trailLife(0, 1)).toBeGreaterThan(0);
    for (const f of [sproutRise, crackOpen]) {
      expect(f(0)).toBe(0);
      expect(f(1)).toBe(0);
      expect(f(0.4)).toBeGreaterThan(0.9);
    }
  });
  test('flutter is a bounded sway', () => {
    expect(Math.abs(flutter(0.3, 1, 0.4))).toBeLessThanOrEqual(0.4);
  });
});

describe('egg drop', () => {
  test('falls, bounces twice, then sits', () => {
    const fall = eggDropPose(0.05);
    expect(fall.phase).toBe('fall');
    expect(fall.y).toBeGreaterThan(5);
    const hit = eggDropPose(eggDropDur() * 0); // t=0 is the sky
    expect(hit.y).toBeCloseTo(7.2, 1);
    const b1 = eggDropPose(0.42 + 0.17);
    expect(b1.phase).toBe('bounce1');
    expect(b1.y).toBeGreaterThan(0.4);
    const b2 = eggDropPose(0.42 + 0.34 + 0.13);
    expect(b2.phase).toBe('bounce2');
    expect(b2.y).toBeGreaterThan(0);
    expect(b2.y).toBeLessThan(b1.y);
    const end = eggDropPose(eggDropDur() + 0.01);
    expect(end.done).toBe(true);
    expect(end.y).toBe(0);
  });
  test('the word BỘP lands with the first dust', () => {
    const hit = eggDropPose(0.43);
    expect(hit.word).toBe('play-b-fx.bam');
    expect(hit.dust).toBe(true);
    expect(hit.squash).toBeGreaterThan(0);
  });
  test('a bounce peaks in the middle', () => {
    expect(bounceY(0, 2)).toBe(0);
    expect(bounceY(1, 2)).toBe(0);
    expect(bounceY(0.5, 2)).toBeCloseTo(2);
  });
});

describe('egg crack and hatch', () => {
  test('a later stage shakes harder, calm shakes less', () => {
    expect(crackAmp(3, false)).toBeGreaterThan(crackAmp(1, false));
    expect(crackAmp(2, true)).toBeLessThan(crackAmp(2, false));
    const p = crackPose(2, 0.05, false);
    expect(p.done).toBe(false);
    expect(crackPose(2, 2, false).done).toBe(true);
    expect(p.cracks).toBeCloseTo(2 / 3);
  });
  test('more chips on a deeper crack, fewer when calm', () => {
    expect(shardCount(3)).toBeGreaterThan(shardCount(1));
    expect(shardCount(3, 'high', true)).toBeLessThan(shardCount(3, 'high', false));
  });
  test('fake hatch wobbles then settles', () => {
    const a = fakeHatchPose(0.2);
    expect(a.smoke).toBe(true);
    expect(a.word).toBe('play-b-fx.hut');
    expect(Math.abs(a.lean)).toBeGreaterThan(0);
    const end = fakeHatchPose(FAKE_SEC + 0.01);
    expect(end.done).toBe(true);
    expect(Math.abs(end.lean)).toBeLessThan(0.02);
  });
  test('hatch burst pops then fades', () => {
    expect(hatchBurstPose(0.05).pop).toBe(true);
    expect(hatchBurstPose(0.05).word).toBe(true);
    const end = hatchBurstPose(2);
    expect(end.done).toBe(true);
    expect(end.fade).toBeLessThan(0.1);
    expect(hatchCount('hoa')).toBeGreaterThan(hatchCount('kim', 'high', true));
  });
});

describe('meeting', () => {
  test('the dance hops and is done on time', () => {
    const a = dancePose(0.3, 0);
    const b = dancePose(0.3, 1);
    expect(a.hop).toBeGreaterThan(0);
    expect(a.spin).not.toBe(b.spin);
    expect(dancePose(0.1).near).toBeGreaterThan(0);
    expect(dancePose(DANCE_SEC + 0.01).done).toBe(true);
  });
  test('hearts tick on the beat and stop when calm', () => {
    expect(danceHearts(0.5, 0.5, false)).toBe(1);
    expect(danceHearts(0.5, 0.001, false)).toBe(0);
    expect(danceHearts(0.5, 0.5, true)).toBe(0);
  });
  test('faint swells before it flops, then the stars, then it is over', () => {
    const early = faintPose(0.15, 'hoa');
    expect(early.swell).toBeGreaterThan(1);
    expect(early.flop).toBe(0);
    expect(early.stars).toBe(false);
    const mid = faintPose(FAINT_SEC * 0.5, 'kim');
    expect(mid.flop).toBeGreaterThan(0.5);
    const stars = faintPose(FAINT_SEC * 0.7, 'tho');
    expect(stars.stars).toBe(true);
    expect(faintPose(FAINT_SEC * 0.6, 'tho').word).toBe('play-b-fx.xiu');
    expect(faintPose(0.22 * FAINT_SEC, 'hoa').word).toBe('play-b-fx.gum');
    expect(faintPose(FAINT_SEC + 0.05, 'moc').done).toBe(true);
  });
});

describe('temple gags', () => {
  test('every show is at most 2.5 s and Kim holds the cage for 2 s', () => {
    for (const id of ELEMENTS) {
      expect(gagDur(id)).toBe(GAG_DUR[id]);
      expect(GAG_DUR[id]).toBeGreaterThan(1);
      expect(GAG_DUR[id]).toBeLessThanOrEqual(2.5);
      const m = gagMarks(id);
      expect(m.hit).toBeGreaterThan(0);
      expect(m.hit).toBeLessThan(m.dur);
      expect(m.word.length).toBeGreaterThan(0);
    }
    expect(gagMarks('kim').hold).toBe(2);
    expect(gagMarks('kim').hit + gagMarks('kim').hold).toBeLessThanOrEqual(GAG_DUR.kim);
  });
});

describe('element skills', () => {
  test('the warning happens before the hit', () => {
    for (const id of Object.keys(SKILL)) {
      const s = skillOf(id);
      expect(skillClock(id, 0).phase).toBe('tell');
      expect(skillClock(id, s.tell * 0.5).k).toBeCloseTo(0.5);
      const hit = skillClock(id, s.tell + s.hit * 0.5);
      expect(hit.phase).toBe('hit');
      expect(hit.k).toBeCloseTo(0.5);
      expect(skillClock(id, s.tell + s.hit + 1).done).toBe(true);
      expect(s.word.length).toBeGreaterThan(0);
    }
  });
  test('a slash opens toward the target and is not a straight line', () => {
    const from = { x: 0, y: 0, z: 0 }, to = { x: 4, y: 0, z: 0 };
    expect(headingOf(from, to)).toBeCloseTo(0);
    const pts = arcPoints(from, to, { n: 9, arc: 1.4, reach: 2.4, lift: 1 });
    expect(pts).toHaveLength(9);
    const mid = pts[4];
    expect(mid.x).toBeGreaterThan(1.5);
    expect(mid.y).toBeCloseTo(1, 1);
    const zs = pts.map(p => p.z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(0.8);
  });
  test('the earth wall stands across the blow', () => {
    const blocks = wallBlocks({ x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }, { n: 5, width: 2.4, height: 1.4 });
    expect(blocks).toHaveLength(5);
    const dx = blocks[4].x - blocks[0].x, dz = blocks[4].z - blocks[0].z;
    expect(Math.abs(dx)).toBeLessThan(0.05);
    expect(Math.abs(dz)).toBeGreaterThan(1.5);
    expect(blocks[2].h).toBeGreaterThan(blocks[0].h);
  });
  test('a bind ring sits on the radius', () => {
    const pts = ringPoints({ x: 1, y: 0, z: 2 }, 1.5, 8);
    expect(pts).toHaveLength(8);
    for (const p of pts) expect(Math.hypot(p.x - 1, p.z - 2)).toBeCloseTo(1.5, 5);
  });
  test('heal leaves climb and tighten', () => {
    const a = leafSpiral({ x: 0, y: 0, z: 0 }, 0.1, 0, 8, 1.6);
    const b = leafSpiral({ x: 0, y: 0, z: 0 }, 0.9, 0, 8, 1.6);
    expect(b.y).toBeGreaterThan(a.y);
    expect(Math.hypot(b.x, b.z)).toBeLessThan(Math.hypot(a.x, a.z));
  });
});

describe('the hatch show', () => {
  test('the egg wobbles wider and cracks one stage after another, then pops', () => {
    const early = hatchShowPose(0.2), late = hatchShowPose(HATCH_SHOW.wobble - HATCH_SHOW.stretch - 0.01);
    let wide0 = 0, wide1 = 0;
    for (let t = 0; t < 0.3; t += 0.01) wide0 = Math.max(wide0, Math.abs(hatchShowPose(t).rz));
    for (let t = 0.8; t < 1.04; t += 0.01) wide1 = Math.max(wide1, Math.abs(hatchShowPose(t).rz));
    expect(wide1).toBeGreaterThan(wide0 * 3);
    expect(early.stage).toBeLessThan(late.stage);
    expect(late.stage).toBe(3);
    expect(late.glow).toBeGreaterThan(early.glow);
    expect(hatchShowPose(HATCH_SHOW.wobble - 0.01).popped).toBe(false);
    expect(hatchShowPose(HATCH_SHOW.wobble).popped).toBe(true);
  });
  test('the breath before the pop draws the egg tall and thin', () => {
    const p = hatchShowPose(HATCH_SHOW.wobble - 0.001);
    expect(p.sy).toBeGreaterThan(1.2);
    expect(p.sx).toBeLessThan(0.9);
  });
  test('reduced motion: no tilt, no squash, shorter', () => {
    for (let t = 0; t < 0.5; t += 0.05) { const p = hatchShowPose(t, true); expect(p.rz).toBe(0); expect(p.sy).toBe(1); }
    expect(hatchShowPose(HATCH_SHOW.calmWobble, true).popped).toBe(true);
  });
  test('the whole show is between 1.5 and 2.5 seconds', () => {
    const total = HATCH_SHOW.wobble + BEAST_OUT_SEC;
    expect(total).toBeGreaterThanOrEqual(1.5);
    expect(total).toBeLessThanOrEqual(2.5);
  });
  test('a rarer egg shows more', () => {
    expect(hatchTierLevel('legendary')).toBeGreaterThan(hatchTierLevel('epic'));
    expect(hatchTierLevel('epic')).toBeGreaterThan(hatchTierLevel('rare'));
    expect(hatchTierLevel('rare')).toBeGreaterThan(hatchTierLevel('dawn'));
    expect(hatchTierLevel('nonsense')).toBe(1);
  });
  test('the beast leaps out small, lands with a squash, hops, and ends at full size on the ground', () => {
    const a = beastOutPose(0), mid = beastOutPose(0.19), land = beastOutPose(0.45), end = beastOutPose(BEAST_OUT_SEC);
    expect(a.gy).toBeLessThan(0.3);
    expect(mid.lift).toBeGreaterThan(0.5);
    expect(mid.landed).toBe(false);
    expect(land.landed).toBe(true);
    let squashed = false; for (let t = 0.38; t < 0.64; t += 0.01) if (beastOutPose(t).gy < 0.9) squashed = true;
    expect(squashed).toBe(true);
    let hop = 0; for (let t = 0.64; t < BEAST_OUT_SEC; t += 0.01) hop = Math.max(hop, beastOutPose(t).lift);
    expect(hop).toBeGreaterThan(0.15);
    expect(end.done).toBe(true);
    expect(end.gx).toBeCloseTo(1, 1); expect(end.gy).toBeCloseTo(1, 1); expect(end.lift).toBe(0); expect(end.move).toBe(1);
  });
});
