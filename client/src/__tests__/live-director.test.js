/**
 * The live view's film director (game/live-view/director): the cut rules of docs/nana-live/camera-film-research.md §7
 * on made-up days of Nana, no THREE, no DOM.
 */
import { createDirector, seeded, sceneOf } from '../game/live-view/director/core.js';
import { SHOTS, SHOT_IDS, RULES, IDIOMS, MOODS } from '../game/live-view/director/shots.js';
import { project, aimAt, poseFor, lineSide, angleDeg, azOf, facingAz, forwardOf, otsPose, blockedShare, foreground, PERSON_H } from '../game/live-view/director/frame.js';

const DT = 0.1;
const nanaAt = (o = {}) => ({ x: 0, y: 0, z: 0, heading: 0, height: PERSON_H, act: null, moving: false, talking: false, ...o });
const stateOf = (o = {}) => ({ nana: nanaAt(o.nana), people: o.people || [], place: o.place || 'yard', indoor: !!o.indoor, room: o.room || null, openAz: o.openAz == null ? null : o.openAz, day: o.day || 0, phase: o.phase || 'morning' });

/** Run `sec` seconds; `at(t)` → the state at time t. Returns every tick's output with its state. */
function run(d, sec, at) {
  const out = [];
  for (let i = 0, n = Math.round(sec / DT); i < n; i++) {
    const t = i * DT, st = at(t);
    out.push({ t, st, o: d.tick(st, DT) });
  }
  return out;
}
const camCuts = d => d.log.filter(e => e.transition === 'cut' || e.transition === 'fade' || e.transition === 'black');
/** A busy day: acts starting and ending every few seconds, walks, so cut points come all the time. */
function busy(t) {
  const n = Math.floor(t / 2.5), k = n % 6;
  const act = [null, 'life_cook', 'life_stir', null, 'life_read', 'life_sweep'][k];
  const moving = k === 3, walked = Math.floor(n / 6) * 2.5 + (k > 3 ? 2.5 : moving ? t % 2.5 : 0); // 1 m/s, never a jump
  return stateOf({ nana: { act, moving, x: walked * Math.cos(0.4), z: -walked * Math.sin(0.4), heading: 0.4 } });
}

describe('director: shots as data', () => {
  test('seven shots, each with size, view angle, lens, hold and its third', () => {
    expect(SHOT_IDS).toEqual(['EST', 'WIDE', 'MED', 'CLOSE', 'INSERT', 'OTS', 'FOLLOW']);
    for (const id of SHOT_IDS) {
      const s = SHOTS[id];
      expect(s.dist).toBeGreaterThan(0);
      expect(s.fov).toBeGreaterThan(10); expect(s.fov).toBeLessThan(60);
      expect(s.hold[0]).toBeGreaterThanOrEqual(RULES.minGap); // a shot can never be shorter than the gap between two cuts
      expect(s.hold[1]).toBeGreaterThanOrEqual(s.hold[0]);
      expect(s.third).toHaveLength(2);
      expect(Array.isArray(s.yaw)).toBe(true);
      for (const sc of Object.keys(IDIOMS)) expect(IDIOMS[sc][id]).toBeGreaterThanOrEqual(0);
      for (const m of Object.keys(MOODS)) expect(MOODS[m].w[id]).toBeGreaterThan(0);
    }
    // the longer the lens, the closer the shot
    expect(SHOTS.EST.fov).toBeGreaterThan(SHOTS.WIDE.fov);
    expect(SHOTS.WIDE.fov).toBeGreaterThan(SHOTS.MED.fov);
    expect(SHOTS.MED.fov).toBeGreaterThan(SHOTS.CLOSE.fov);
    expect(SHOTS.EST.dist).toBeGreaterThan(SHOTS.WIDE.dist);
    expect(SHOTS.WIDE.dist).toBeGreaterThan(SHOTS.MED.dist);
  });
});

describe('director: camera maths', () => {
  test('aimAt puts the focus on the thirds; project reads it back', () => {
    const pos = { x: 4, y: 2, z: 3 }, f = { x: 0, y: 1.6, z: 0 };
    for (const [sx, sy] of [[0.33, 0.33], [-0.33, 0.33], [0, -0.3], [0.28, -0.1]]) {
      const pose = { pos, target: aimAt(pos, f, sx, sy, 31), fov: 31 };
      const s = project(pose, f);
      expect(s.x).toBeCloseTo(sx, 2); expect(s.y).toBeCloseTo(sy, 2);
    }
  });
  test('facing: a camera at her facing azimuth stands in front of her', () => {
    for (const h of [0, 0.7, -2, Math.PI]) {
      const f = forwardOf(h), az = facingAz(h);
      expect(Math.sin(az)).toBeCloseTo(f.x, 6); expect(Math.cos(az)).toBeCloseTo(f.z, 6);
    }
  });
  test('poseFor: distance by person heights, lead room on the side she faces', () => {
    const n = nanaAt({ heading: 0 });
    const p = poseFor(SHOTS.MED, n, facingAz(0) + Math.PI / 4, {});
    const d = Math.hypot(p.pos.x - p.focus.x, p.pos.y - p.focus.y, p.pos.z - p.focus.z);
    expect(d).toBeCloseTo(SHOTS.MED.dist * PERSON_H, 4);
    // she faces +x; the camera 45° off her front: she looks across the frame, so she sits on the far third
    const s = project(p, p.focus), ahead = project(p, { x: p.focus.x + 1, y: p.focus.y, z: p.focus.z });
    expect(Math.sign(ahead.x - s.x)).toBe(-Math.sign(s.x)); // space in front of her
  });
  test('over the shoulder: both reverse shots on the same side of the line', () => {
    const a = nanaAt(), b = { id: 'g', x: 2, y: 0, z: 0.5, heading: Math.PI, height: 1.8 };
    for (const side of [1, -1]) {
      const p1 = otsPose(SHOTS.OTS, b, a, side, { a, b }), p2 = otsPose(SHOTS.OTS, a, b, side, { a, b });
      expect(Math.sign(lineSide(a, b, p1.pos))).toBe(side);
      expect(Math.sign(lineSide(a, b, p2.pos))).toBe(side);
      expect(Math.abs(project(p1, p1.focus).x)).toBeCloseTo(SHOTS.OTS.third[0], 2);
    }
  });
  test('blockedShare: a wall between the camera and her hides her', () => {
    const n = nanaAt();
    const wall = (from, to) => (from.x - 1) * (to.x - 1) < 0; // a wall on x = 1
    expect(blockedShare({ x: 4, y: 2, z: 0 }, n, wall)).toBe(1);
    expect(blockedShare({ x: -4, y: 2, z: 0 }, n, wall)).toBe(0);
    expect(blockedShare({ x: -4, y: 1.5, z: 0 }, n, null, [{ id: 'g', x: -2, y: 0, z: 0, height: 1.9 }])).toBeGreaterThan(0.5);
    // a bush right before the lens on its left: the near edge of the picture is partly filled
    const pose = { pos: { x: 0, y: 1.5, z: 8 }, target: { x: 0, y: 1.5, z: 0 }, fov: 38 };
    const bush = (from, to) => { for (let k = 0; k <= 1; k += 0.02) { const x = to.x + (from.x - to.x) * k, z = to.z + (from.z - to.z) * k; if (x > 0.3 && x < 2 && z > 5 && z < 7) return true; } return false; };
    expect(foreground(pose, bush, 4)).toBeGreaterThan(0.2);
    expect(foreground(pose, bush, 4)).toBeLessThan(0.7);
    expect(foreground(pose, () => false, 4)).toBe(0);
  });
});

describe('director: cut rules', () => {
  test('min hold and ≥ 4 s between two cuts, on a day full of cut points', () => {
    const d = createDirector({ seed: 3 });
    run(d, 600, busy);
    const cuts = camCuts(d);
    expect(cuts.length).toBeGreaterThan(10);
    for (let i = 1; i < cuts.length; i++) expect(cuts[i].t - cuts[i - 1].t).toBeGreaterThanOrEqual(RULES.minGap - 1e-6);
    // every cut came at or after the min hold of the shot it ended (no event, no fade here; she walking out of the
    // frame is the one exception: an empty frame is cut after a second)
    for (let i = 1; i < cuts.length; i++) {
      if (cuts[i].reason === 'exit-frame') continue;
      const held = cuts[i].t - cuts[i - 1].t, min = SHOTS[cuts[i - 1].to].hold[0];
      expect(held).toBeGreaterThanOrEqual(min - DT - 1e-6);
    }
    const st = d.stats();
    expect(st.earlyCuts).toBe(0);
    expect(st.minGap).toBeGreaterThanOrEqual(RULES.minGap - 1e-6);
    // never the same shot twice in a row; at most two steps on the size ladder
    for (let i = 1; i < cuts.length; i++) {
      expect(cuts[i].to).not.toBe(cuts[i - 1].to);
      expect(Math.abs(SHOTS[cuts[i].to].size - SHOTS[cuts[i - 1].to].size)).toBeLessThanOrEqual(RULES.maxStep);
    }
  });

  test('cuts come at cut points (an act starts / ends, a walk starts / stops, a line ends), 0.3 s into the move', () => {
    const d = createDirector({ seed: 5 });
    run(d, 400, busy);
    const reasons = camCuts(d).slice(1).map(c => c.reason);
    expect(reasons.length).toBeGreaterThan(5);
    for (const r of reasons) expect(r).toMatch(/^(act-start|act-end|move-start|move-stop|line-end|exit-frame|hold-max|no-fit)/);
    // an act-start cut lands 0.3 s after the act began (acts change on multiples of 2.5 s)
    for (const c of camCuts(d).filter(c => /^act-start/.test(c.reason))) {
      const into = ((c.t % 2.5) + 2.5) % 2.5; // (a cut point stays usable pointLife s: the shot may reach its hold a moment later)
      expect(into).toBeGreaterThanOrEqual(RULES.cutDelay - 1e-6); expect(into).toBeLessThanOrEqual(RULES.cutDelay + RULES.pointLife + 2 * DT + 1e-6);
    }
  });

  test('never a cut while she talks, nor in the 1.5 s after a line starts', () => {
    const d = createDirector({ seed: 7 });
    // she talks 5 s in every 9, while acts change all the time
    const at = t => { const s = busy(t); s.nana.talking = (t % 9) < 5; return s; };
    const ticks = run(d, 500, at);
    let bad = 0;
    for (const { t, st, o } of ticks) if (o.cut && t > 0 && (st.nana.talking || (t % 9) < RULES.speechGuard)) bad++;
    expect(bad).toBe(0);
    expect(d.stats().cutsTalking).toBe(0);
    expect(camCuts(d).length).toBeGreaterThan(5); // it still cuts, between the lines
  });

  test('180°: with a guest, every shot stays on one side of the line between them', () => {
    const d = createDirector({ seed: 11 });
    const guest = t => ({ id: 'g1', x: 1.6, y: 0, z: 0.4, heading: Math.PI + 0.25, height: 1.85, talking: (t % 8) >= 4 && (t % 8) < 7 });
    const at = t => stateOf({ nana: { heading: -0.25, talking: (t % 8) < 3, act: (t % 16) < 8 ? null : 'life_clap' }, people: [guest(t)] });
    const ticks = run(d, 300, at);
    const sides = new Set();
    for (const { st, o } of ticks) if (o.cut && o.pose) {
      const s = lineSide(st.nana, st.people[0], o.pose.pos);
      expect(Math.abs(s)).toBeGreaterThan(0.2);
      sides.add(Math.sign(s));
    }
    expect(sides.size).toBe(1);
    // shot / reverse shot: over-the-shoulder both ways
    const ots = camCuts(d).filter(c => c.to === 'OTS');
    expect(ots.length).toBeGreaterThan(2);
    expect(new Set(ots.map(c => c.subject)).size).toBe(2);
  });

  test('180°: a new guest starts a new line', () => {
    const d = createDirector({ seed: 2 });
    const a = { id: 'a', x: 2, y: 0, z: 0, heading: Math.PI }, b = { id: 'b', x: -0.5, y: 0, z: 2, heading: -Math.PI / 2 };
    const at = t => stateOf({ people: t < 100 ? [{ ...a, talking: (t % 7) < 3 }] : t < 130 ? [] : [{ ...b, talking: t > 140 && (t % 7) < 3 }] });
    const ticks = run(d, 300, at);
    expect(camCuts(d).some(c => c.reason === 'guest-in' || c.reason === 'guest-out' || c.reason === 'event:guest')).toBe(true);
    // each guest's shots keep that guest's own side
    for (const [g, from, to] of [[a, 0, 100], [b, 130, 300]]) {
      const sides = new Set(ticks.filter(x => x.o.cut && x.t >= from && x.t < to && x.o.pose).map(x => Math.sign(lineSide(x.st.nana, g, x.o.pose.pos))));
      expect(sides.size).toBeLessThanOrEqual(1);
    }
  });

  test('30°: two shots in a row of the same subject at the same size step stand ≥ 30° apart', () => {
    const d = createDirector({ seed: 13 });
    const ticks = run(d, 900, t => { const s = busy(t); s.nana.x = 0; s.nana.moving = false; return s; });
    let prev = null, checked = 0;
    for (const { st, o } of ticks) if (o.cut && o.pose) {
      if (prev && prev.subject === o.shot.subject && SHOTS[prev.type].size === SHOTS[o.shot.type].size) {
        const a = angleDeg(azOf(st.nana, o.pose.pos), azOf(st.nana, prev.pos));
        expect(a).toBeGreaterThanOrEqual(RULES.angleMin - 0.5);
        checked++;
      }
      prev = { subject: o.shot.subject, type: o.shot.type, pos: { ...o.pose.pos } };
    }
    expect(checked).toBeGreaterThan(0);
  });

  test('a surprise waits for a cut point at most 8 s, then a short shot goes in, then back', () => {
    const d = createDirector({ seed: 17 });
    // a still Nana (no cut point at all), a chat line at 40 s
    const ticks = [];
    for (let i = 0; i < 900; i++) {
      const t = i * DT;
      if (Math.abs(t - 40) < 1e-6) d.event({ kind: 'chat' });
      ticks.push({ t, o: d.tick(stateOf({ nana: { act: 'life_read' } }), DT) });
    }
    const ev = d.log.find(e => e.reason === 'event:chat');
    expect(ev).toBeTruthy();
    expect(ev.t - 40).toBeLessThanOrEqual(RULES.eventWait + DT);
    expect(ev.wait).toBeLessThanOrEqual(RULES.eventWait + DT);
    const after = d.log[d.log.indexOf(ev) + 1];
    expect(after.reason).toBe('insert-end');
    expect(after.t - ev.t).toBeGreaterThanOrEqual(RULES.shortHold[0] - 1e-6);
    expect(after.t - ev.t).toBeLessThanOrEqual(RULES.shortHold[1] + DT);
  });

  test('a surprise goes in at a cut point before the 8 s when one comes', () => {
    const d = createDirector({ seed: 19 });
    for (let i = 0; i < 400; i++) {
      const t = i * DT;
      if (Math.abs(t - 25) < 1e-6) d.event({ kind: 'guest' });
      d.tick(stateOf({ nana: { act: t < 28 ? 'life_read' : 'life_write' } }), DT);
    }
    const ev = d.log.find(e => e.reason === 'event:guest');
    expect(ev.t).toBeCloseTo(28 + DT + RULES.cutDelay, 1); // (the director's clock runs one tick ahead of the state's)
    expect(ev.at).toMatch(/^act-start/);
  });

  test('events merge: at most one event cut per 10 s; priority 1 never cuts', () => {
    const d = createDirector({ seed: 23 });
    for (let i = 0; i < 900; i++) {
      const t = i * DT;
      if (i % 20 === 0 && t >= 30) d.event({ kind: 'chat' }); // a chat line every 2 s
      if (Math.abs(t - 20) < 1e-6) expect(d.event({ kind: 'chat', priority: 1 })).toBe(false);
      d.tick(stateOf({ nana: { act: 'life_read' } }), DT);
    }
    const evs = d.log.filter(e => e.reason === 'event:chat');
    expect(evs.length).toBeGreaterThan(1);
    for (let i = 1; i < evs.length; i++) expect(evs[i].t - evs[i - 1].t).toBeGreaterThanOrEqual(RULES.eventEvery - 1e-6);
    expect(d.stats().merged).toBeGreaterThan(0);
  });

  test('a place change dips through dark 1.5–2.5 s, the cut in the middle; a time-of-day change too', () => {
    const d = createDirector({ seed: 29 });
    const ticks = run(d, 120, t => stateOf({ nana: { act: 'life_read' }, place: t < 40 ? 'yard' : 'cabin', phase: t < 80 ? 'morning' : 'afternoon', indoor: t >= 40, room: [-3, -3, 3, 3], openAz: Math.PI / 4 }));
    const fades = d.log.filter(e => e.transition === 'fade');
    expect(fades.map(f => f.reason)).toEqual(['place:cabin', 'phase:afternoon']);
    for (const f of fades) { expect(f.dur).toBeGreaterThanOrEqual(RULES.fade[0]); expect(f.dur).toBeLessThanOrEqual(RULES.fade[1]); }
    // the curtain rises to full dark exactly when the camera cuts, and is open again after
    const cutTick = ticks.find(x => x.o.entry && x.o.entry.reason === 'place:cabin');
    expect(cutTick.o.curtain).toBeCloseTo(1, 1);
    const later = ticks.find(x => x.t > cutTick.t + 2.6);
    expect(later.o.curtain).toBe(0);
    // the new place opens on its establishing shot (inside: the dollhouse, from the open side, looking down)
    expect(cutTick.o.shot.type).toBe('EST');
    expect(angleDeg(azOf({ x: 0, z: 0 }, cutTick.o.pose.pos), Math.PI / 4)).toBeLessThanOrEqual(RULES.openSpan);
    expect(cutTick.o.pose.pos.y).toBeGreaterThan(3);
  });

  test('no fade right after a fade: a time change is absorbed, a place change becomes a plain cut point', () => {
    const d = createDirector({ seed: 59 });
    const at = t => stateOf({ nana: { act: 'life_read' }, place: t < 40 || t >= 44 ? 'yard' : 'cabin', phase: t < 42 ? 'morning' : 'afternoon', indoor: t >= 40 && t < 44, room: [-3, -3, 3, 3], openAz: Math.PI / 4 });
    run(d, 90, at);
    const fades = d.log.filter(e => e.transition === 'fade');
    expect(fades.map(f => f.reason)).toEqual(['place:cabin']);
    expect(d.log.some(e => e.reason === 'place:yard' && e.transition === 'cut')).toBe(true);
  });

  test('a talk: shot / reverse shot at the pace of the lines', () => {
    const d = createDirector({ seed: 61 });
    const g = t => ({ id: 'g', x: 1.7, y: 0, z: 0.3, heading: Math.PI, height: 1.85, talking: (t % 10) >= 5 && (t % 10) < 8.5 });
    run(d, 200, t => stateOf({ nana: { talking: (t % 10) < 3.5 }, people: [g(t)] }));
    const cuts = camCuts(d).slice(1);
    expect(cuts.length).toBeGreaterThan(12);                       // a cut at most line ends
    for (const c of cuts) expect(c.reason).toMatch(/^(line-end|hold-max|no-fit)/);
    expect(cuts.filter(c => c.to === 'OTS').length).toBeGreaterThan(cuts.length / 3);
  });

  test('a new day goes to black', () => {
    const d = createDirector({ seed: 31 });
    const ticks = run(d, 60, t => stateOf({ day: t < 30 ? 4 : 5, phase: t < 30 ? 'night' : 'morning' }));
    const b = d.log.filter(e => e.transition === 'black');
    expect(b).toHaveLength(1);
    expect(b[0].reason).toBe('day');
    expect(d.log.some(e => e.transition === 'fade')).toBe(false); // the day's own black, not a phase fade on top
    const dark = ticks.filter(x => x.o.curtain >= 0.999);
    expect(dark.length * DT).toBeGreaterThanOrEqual(RULES.black.hold - DT);
  });

  test('no cut on a fade start while she talks: the fade waits for the line to end', () => {
    const d = createDirector({ seed: 37 });
    run(d, 60, t => stateOf({ nana: { talking: t >= 20 && t < 33 }, place: t < 25 ? 'yard' : 'cabin' }));
    const f = d.log.find(e => e.transition === 'fade');
    expect(f.t).toBeGreaterThanOrEqual(33);
  });

  test('inside: every camera on the open side of the dollhouse or inside the room, looking down', () => {
    const d = createDirector({ seed: 41 });
    const room = [-3, -3.5, 3, 3.5], openAz = Math.PI / 4;
    const ticks = run(d, 400, t => { const s = busy(t); s.nana.x = -1.2; s.nana.z = -1; s.nana.heading = Math.PI; s.nana.moving = false; return { ...s, place: 'cabin', indoor: true, room, openAz }; });
    let n = 0;
    for (const { st, o } of ticks) if (o.cut && o.pose) {
      const p = o.pose.pos, inRoom = p.x > room[0] && p.x < room[2] && p.z > room[1] && p.z < room[3];
      if (o.shot.type !== 'EST') expect(inRoom || angleDeg(azOf(st.nana, p), openAz) <= RULES.openSpan + 0.5).toBe(true);
      expect(p.y - o.pose.target.y).toBeGreaterThan(0); // looking down
      n++;
    }
    expect(n).toBeGreaterThan(3);
  });

  test('a camera the scene hides her from is never chosen', () => {
    // a round wall 1.5 m from her middle, open only through a 100° window on the +x side
    const blocked = (from, to) => {
      for (let k = 0; k <= 1; k += 0.01) {
        const x = to.x + (from.x - to.x) * k, z = to.z + (from.z - to.z) * k, r = Math.hypot(x, z);
        if (Math.abs(r - 1.5) < 0.06 && Math.abs(Math.atan2(Math.sin(Math.atan2(x, z) - Math.PI / 2), Math.cos(Math.atan2(x, z) - Math.PI / 2))) > 50 * Math.PI / 180) return true;
      }
      return false;
    };
    const d = createDirector({ seed: 43, sight: blocked });
    const ticks = run(d, 400, t => { const s = busy(t); s.nana.x = 0; s.nana.z = 0; s.nana.moving = false; return s; });
    let n = 0;
    for (const { st, o } of ticks) if (o.cut && o.pose) { expect(blockedShare(o.pose.pos, st.nana, blocked)).toBeLessThanOrEqual(RULES.blockMax); n++; }
    expect(n).toBeGreaterThan(3);
  });

  test('walking: the following shot tracks her; a stop is a cut point', () => {
    const d = createDirector({ seed: 47 });
    const at = t => stateOf({ nana: { moving: t >= 20 && t < 45, x: Math.min(Math.max(0, t - 20), 25) * 1.2, heading: 0 } });
    const ticks = run(d, 120, at);
    const follow = ticks.filter(x => x.o.shot && x.o.shot.type === 'FOLLOW');
    expect(follow.length).toBeGreaterThan(50);
    // tracked: she stays in the frame all along the walk
    for (const x of follow) expect(Math.abs(project(x.o.pose, { x: x.st.nana.x, y: 1, z: 0 }).x)).toBeLessThan(0.9);
    expect(camCuts(d).some(c => c.reason === 'move-stop' || /^no-fit/.test(c.reason))).toBe(true);
  });

  test('the same seed and input give the same film; the brain\'s hint changes it', () => {
    const film = (seed, mood) => { const d = createDirector({ seed }); if (mood) d.hint({ mood }); run(d, 400, busy); return camCuts(d).map(c => `${r(c.t)}${c.to}`).join(' '); };
    const r = v => Math.round(v * 10) / 10;
    expect(film(5)).toBe(film(5));
    expect(film(5)).not.toBe(film(6));
    expect(film(5, 'emotional')).not.toBe(film(5, 'calm'));
    const d = createDirector();
    expect(d.hint({ mood: 'nope', focus: 'g1' })).toEqual({ mood: 'calm', focus: 'g1' });
    expect(d.hint({ mood: 'happy', focus: null })).toEqual({ mood: 'happy', focus: null });
  });

  test('scene types and the seeded generator', () => {
    const st = stateOf({ nana: { act: 'life_cook' } });
    expect(sceneOf(st, null, null)).toBe('task');
    expect(sceneOf(stateOf({ nana: { moving: true } }), null, null)).toBe('walk');
    expect(sceneOf(stateOf(), { id: 'g', d: 2, talking: false }, null)).toBe('talk');
    expect(sceneOf(stateOf(), null, null)).toBe('idle');
    const a = seeded(9), b = seeded(9);
    for (let i = 0; i < 20; i++) expect(a()).toBe(b());
  });

  test('force: the lab\'s buttons cut to a shot at once; lock keeps it', () => {
    const d = createDirector({ seed: 53 });
    d.tick(stateOf(), DT);
    for (const id of ['WIDE', 'MED', 'CLOSE', 'INSERT', 'FOLLOW', 'EST']) {
      d.force(id); const o = d.tick(stateOf(), DT);
      expect(o.shot.type).toBe(id);
    }
    d.lock(true);
    const before = d.current.type;
    run(d, 200, busy);
    expect(d.current.type).toBe(before);
  });
});
