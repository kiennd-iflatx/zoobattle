// Other players drawn from timed samples (remote-interp.js): even speed out of uneven snapshots, no jumps.
import { PLAY, makeClock, clockSample, clockNow, playDelay, clockDelay, makeTrack, trackAt, trackPush, trackReset, trackFrame, trackLast, isJump, trackDelay } from '../remote-interp.js';

/** A seeded random in [0, 1). */
const rng = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

/**
 * A player walking along x at `v` m/s, reported every 50-66 ms, snapshots each tick carrying the latest report
 * (with its age) and arriving `lat` + up to `jit` ms late, in order. Frames at 60 fps. Returns per-frame speeds.
 */
function walk({ v = 6, lat = 40, jit = 35, delay = null, extrap = PLAY.extrapMs, sec = 6, seed = 7, stamped = true } = {}) {
  const r = rng(seed), c = makeClock(), tr = makeTrack();
  const reports = []; // [t, x]
  for (let t = 0, i = 0; t < sec * 1000; t += i++ % 3 === 2 ? 66 : 50) reports.push([t, v * t / 1000]);
  const arrivals = [];
  let lastAt = 0;
  for (let tick = 100; tick < sec * 1000; tick += 100) {
    let rep = null; for (const p of reports) if (p[0] <= tick - 5) rep = p; // the tick takes the latest report in
    const at = Math.max(lastAt, tick + lat + r() * jit); lastAt = at;
    arrivals.push({ at, ms: tick, x: rep[1], age: stamped ? tick - rep[0] : 0 });
  }
  const speeds = [], drawn = [];
  let ai = 0, prev = null;
  for (let L = 300; L < sec * 1000; L += 1000 / 60) {
    while (ai < arrivals.length && arrivals[ai].at <= L) {
      const a = arrivals[ai++];
      clockSample(c, a.at, a.ms);
      const smp = { t: a.ms - a.age, x: a.x, z: 0, h: 0, vel: v };
      if (!trackLast(tr)) trackReset(tr, smp); else trackPush(tr, smp);
    }
    const now = clockNow(c, L);
    if (now === null || !trackLast(tr)) continue;
    const p = trackFrame(tr, now, delay === null ? clockDelay(c) : delay, extrap, 1000 / 60, prev);
    if (prev && L > 1500) speeds.push((p.x - prev.x) / (1 / 60));
    drawn.push([now, p.x]);
    prev = { x: p.x, z: p.z, h: p.h };
  }
  return { speeds, drawn, clock: c };
}
const ripple = (sp, v) => { const e = sp.map(s => Math.abs(s / v - 1)).sort((a, b) => a - b); return { med: e[Math.floor(e.length / 2)], p95: e[Math.floor(e.length * 0.95)], back: sp.filter(s => s < 0).length }; };

test('a steady walk sent unevenly is drawn at an even speed (the default delay)', () => {
  const { speeds, clock } = walk();
  const r = ripple(speeds, 6);
  expect(r.back).toBe(0);
  expect(r.med).toBeLessThan(0.03);
  expect(r.p95).toBeLessThan(0.15);
  // the delay covers one tick and the jitter seen, no more than its cap
  expect(clockDelay(clock)).toBeGreaterThan(PLAY.tickMs);
  expect(clockDelay(clock)).toBeLessThanOrEqual(PLAY.tickMs + PLAY.jitterMaxMs + PLAY.marginMs);
});

test('without report times the tick times make speed pulses: the stamps are what makes it even', () => {
  const stamped = ripple(walk().speeds, 6), plain = ripple(walk({ stamped: false }).speeds, 6);
  expect(plain.med).toBeGreaterThan(stamped.med * 3);
});

test('a short delay runs on past the newest sample and stays smooth and close', () => {
  const { speeds, drawn } = walk({ delay: 30, extrap: 200 });
  const r = ripple(speeds, 6);
  expect(r.back).toBe(0);
  expect(r.med).toBeLessThan(0.05);
  // drawn about where the walker was 30 ms before "now" (the clock ties on the least delayed snapshot)
  const [now, x] = drawn[drawn.length - 1];
  expect(Math.abs(x - 6 * (now - 30) / 1000)).toBeLessThan(0.35);
});

test('trackAt: between samples, held before the first, runs on (capped) past the last, never past a standing one', () => {
  const tr = makeTrack();
  trackReset(tr, { t: 0, x: 0, z: 0, h: 0, vel: 2 });
  trackPush(tr, { t: 100, x: 1, z: 0, h: 1, vel: 2 });
  expect(trackAt(tr, 50).x).toBeCloseTo(0.5);
  expect(trackAt(tr, 50).h).toBeCloseTo(0.5);
  expect(trackAt(tr, -20).x).toBe(0);
  expect(trackAt(tr, 150, 120).x).toBeCloseTo(1.5);
  // past the 120 ms it slows down instead of stopping dead, and never runs on more than 120 + fadeMs
  const xs = [220, 260, 300, 400, 600, 2000].map(T => trackAt(tr, T, 120).x);
  for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1] - 1e-9);
  expect((xs[1] - xs[0]) / 40).toBeGreaterThan((xs[4] - xs[3]) / 200); // slower and slower
  expect(xs[5]).toBeLessThanOrEqual(1 + (120 + PLAY.fadeMs) / 100 + 1e-6);
  expect(trackAt(tr, 400, 0).x).toBe(1); // no run-on asked: none
  trackPush(tr, { t: 200, x: 1.2, z: 0, h: 1, vel: 0 }); // stopped
  expect(trackAt(tr, 300, 120).x).toBeCloseTo(1.2);
});

test('headings turn the short way round', () => {
  const tr = makeTrack();
  trackReset(tr, { t: 0, x: 0, z: 0, h: 3.0, vel: 1 });
  trackPush(tr, { t: 100, x: 0, z: 0, h: -3.0, vel: 1 });
  const h = trackAt(tr, 50).h;
  expect(Math.abs(Math.abs(h) - Math.PI)).toBeLessThan(0.05);
});

test('a far player (2 Hz) runs on between its samples: no stop for most of each half second', () => {
  const tr = makeTrack();
  trackReset(tr, { t: 0, x: 0, z: 0, h: 0, vel: 5 });
  trackPush(tr, { t: 500, x: 2.5, z: 0, h: 0, vel: 5 });
  const a = trackAt(tr, 700).x, b = trackAt(tr, 850).x, c = trackAt(tr, 950).x;
  expect(b - a).toBeGreaterThan(0.3); // still moving 350 ms past its newest sample
  expect(c).toBeGreaterThan(b);
});

test('a mover after a silence stood still until one tick before (no slow slide across the gap)', () => {
  const tr = makeTrack();
  trackReset(tr, { t: 0, x: 0, z: 0, h: 0, vel: 0 });
  trackPush(tr, { t: 2000, x: 1, z: 0, h: 0, vel: 3 });
  expect(trackAt(tr, 1800).x).toBe(0);
  expect(trackAt(tr, 1950).x).toBeCloseTo(0.5);
});

test('a guess put right by the next sample fades out instead of jumping', () => {
  const tr = makeTrack();
  trackReset(tr, { t: 0, x: 0, z: 0, h: 0, vel: 5 });
  trackPush(tr, { t: 100, x: 0.5, z: 0, h: 0, vel: 5 });
  const a = trackFrame(tr, 200, 0, 200, 16, null); // ran on to x = 1
  expect(a.x).toBeCloseTo(1);
  trackPush(tr, { t: 200, x: 0.5, z: 0, h: 0, vel: 0 }); // it had stopped at 0.5
  const b = trackFrame(tr, 216, 0, 200, 16, { x: a.x, z: a.z, h: a.h });
  expect(Math.abs(b.x - a.x)).toBeLessThan(0.2); // no jump back of 0.5 m
  let p = b;
  for (let t = 232; t < 800; t += 16) p = trackFrame(tr, t, 0, 200, 16, { x: p.x, z: p.z, h: p.h });
  expect(p.x).toBeCloseTo(0.5, 2); // settled where it really stopped
});

test('a game changing the delay, or moving the model itself, glides instead of jumping', () => {
  const tr = makeTrack();
  trackReset(tr, { t: 0, x: 0, z: 0, h: 0, vel: 5 });
  for (let t = 100; t <= 1000; t += 100) trackPush(tr, { t, x: t / 200, z: 0, h: 0, vel: 5 });
  const a = trackFrame(tr, 900, 150, 120, 16, null);
  const b = trackFrame(tr, 916, 30, 120, 16, { x: a.x, z: a.z, h: a.h }); // the arena's delay from one frame to the next
  expect(Math.abs(b.x - a.x)).toBeLessThan(0.15);
  const c = trackFrame(tr, 932, 30, 120, 16, { x: b.x + 1, z: 0, h: 0 }); // bumped 1 m aside by a game
  expect(c.x - b.x).toBeGreaterThan(0.7);
  let p = c;
  for (let t = 948; t < 1400; t += 16) p = trackFrame(tr, t, 30, 0, 16, { x: p.x, z: p.z, h: p.h });
  expect(p.x).toBeCloseTo(5, 1); // back on its track (held at the newest sample, x = 5)
});

test('the clock: tied by the least delayed snapshot, jitter measured, offset changes eased', () => {
  const c = makeClock();
  expect(clockNow(c, 0)).toBeNull();
  clockSample(c, 1080, 1000); // 80 ms late
  expect(clockNow(c, 1080)).toBe(1000);
  clockSample(c, 1140, 1100); // 40 ms: a better tie, taken slowly
  const n = clockNow(c, 1150);
  expect(n).toBeGreaterThan(1150 - 80);
  expect(n).toBeLessThan(1150 - 40);
  for (let i = 2; i < 40; i++) clockSample(c, 1000 + i * 100 + 40 + (i % 2) * 60, 1000 + i * 100);
  expect(c.jit).toBeGreaterThan(20);
  expect(playDelay(c)).toBeGreaterThan(PLAY.tickMs + 20);
  // one snapshot a minute late (the network stalled) moves nothing; the clocks moving apart for good is taken at once
  clockSample(c, 70000, 5000);
  expect(c.base).toBeLessThan(1000); // (it crept up a little over the minute)
  for (let i = 0; i < PLAY.resyncAfter; i++) clockSample(c, 80000 + i * 100, 10000 + i * 100);
  expect(Math.abs(clockNow(c, 80500) - (80500 - 70000))).toBeLessThan(2);
});

test('a jump is a step nobody walks or rides in the time since the last sample (a far player at 2 Hz is no jump)', () => {
  const tr = makeTrack();
  trackReset(tr, { t: 0, x: 0, z: 0, h: 0, vel: 11 });
  expect(isJump(tr, { t: 100, x: 3, z: 0 })).toBe(false);
  expect(isJump(tr, { t: 100, x: 6, z: 0 })).toBe(true);    // 6 m in a tick: the server moved them
  expect(isJump(tr, { t: 500, x: 5.8, z: 0 })).toBe(false); // a rider sent at the far rate
  expect(isJump(tr, { t: 500, x: 20, z: 0 })).toBe(true);
  expect(isJump(makeTrack(), { t: 0, x: 50, z: 0 })).toBe(false);
});

test('a player sent less often is played back further back, the delay eased in, and drawn evenly between its samples', () => {
  const tr = makeTrack();
  trackReset(tr, { t: 0, x: 0, z: 0, h: 0, vel: 5 });
  for (let t = 100; t <= 1000; t += 100) trackPush(tr, { t, x: t / 200, z: 0, h: 0, vel: 5 });
  expect(trackDelay(tr, 130, 16)).toBe(130); // every tick: the default
  // Now at 2 Hz (a far player of a crowd)
  for (let t = 1500; t <= 4000; t += 500) trackPush(tr, { t, x: t / 200, z: 0, h: 0, vel: 5 });
  expect(tr.gap).toBeGreaterThan(400);
  const d1 = trackDelay(tr, 130, 16);
  expect(d1).toBeLessThan(140); // eased, never a jump back in time
  let d = d1;
  for (let i = 0; i < 200; i++) d = trackDelay(tr, 130, 16);
  expect(d).toBeGreaterThan(130 + tr.gap - PLAY.tickMs - 1);
  // Drawn at that delay it moves evenly: no stop-and-go between the 2 Hz samples
  let last = null;
  const steps = [];
  for (let now = 4000; now <= 4400; now += 16) {
    const p = trackFrame(tr, now, d, PLAY.extrapMs, 16, null);
    if (last) steps.push(p.x - last.x);
    last = p;
  }
  expect(Math.min(...steps)).toBeGreaterThan(0.07);
  expect(Math.max(...steps)).toBeLessThan(0.09);
});
