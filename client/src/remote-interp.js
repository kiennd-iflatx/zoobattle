/**
 * Snapshot interpolation for other players (pure; multiplayer.js draws every remote model with it).
 *
 * Snapshots come at 10 Hz and never evenly (the network bunches them, a player's own report is 0-70 ms
 * older than the tick that carries it). Easing a model towards its latest report turns that unevenness
 * into speed pulses: a rival running steadily lurched forward on each packet and slowed between them.
 * Instead each remote keeps a short buffer of timed samples and is drawn where it was at one playback
 * time that runs smoothly with the clock:
 *
 *   - the clock: `serverMs` of each snapshot against its arrival. The least delayed snapshot ties the two
 *     clocks (a decaying minimum), late ones measure the jitter; the playback offset follows it at most
 *     `slew` fast, so a better route never makes anyone jump.
 *   - a sample's time is the snapshot's `ms` minus its `age` (when the player's report was true, server
 *     input-clock.js): a walk reported unevenly is drawn evenly.
 *   - playback = server now − delay. The default delay covers one tick and the jitter seen, so a model
 *     is drawn between two samples it already has; a game may ask for less (the arena: blows are judged
 *     on server positions) and the model then runs on past its newest sample along its last speed.
 *   - every jump of the drawn curve (a guess put right by the next sample, a change of delay, a game
 *     that moved the model itself) is kept as an offset that fades in `errTauMs`, never shown at once.
 *
 * Times are ms; positions metres; headings radians.
 */

export const PLAY = {
  tickMs: 100,       // one server tick between two snapshots
  keepMs: 1500,      // samples kept per remote
  jitterMaxMs: 250,  // the default delay never grows past tickMs + this
  marginMs: 15,      // over the tick and the jitter seen
  extrapMs: 200,     // the default playback may run past the newest sample this far (a late snapshot; 120 hitched twice as often under 200 ms spikes)
  stillVel: 0.05,    // a sample this slow stands: nothing runs on past it
  holdGapMs: 150,    // a mover after a longer silence stood still until one tick before it moved
  segMaxMs: 700,     // samples further apart than this give no speed to run on with (far players come at 2 Hz: 500 ms)
  fadeMs: 250,       // past extrapMs the run-on slows to a stop over about this long, never stops dead (a stall
                     // of the network, a far player's 2 Hz: a hard stop there read as "stands still, then goes")
  runSpanMs: 200,    // the run-on speed is measured over the samples of the last this many ms (one jerky tick misleads less)
  errTauMs: 120,     // a jump of the drawn curve fades in this
  slew: 0.05,        // the playback offset moves at most 5% of the time passed (runs 0.95×-1.05×)
  creep: 0.005,      // the clock tie may grow 5 ms per s (a route that became slower is learnt)
  jitUp: 0.25,       // the jitter estimate rises fast on a late snapshot…
  jitDown: 0.01,     // …and comes down slowly (it tracks a high percentile)
  resyncMs: 1000,    // the offset that far off is taken at once (clocks moved apart)…
  resyncAfter: 5,    // …once this many snapshots in a row say so
  jumpM: 4,          // a step this long between two samples 100 ms apart is a jump (the server moved them), not a walk…
  maxSpeed: 12,      // …plus what the fastest (a rider, 11.6 m/s) covers in the time between them (a far player's 2 Hz)
  gapEase: 0.3,      // how fast a remote's sample spacing estimate follows (a crowd sends far players less often)
  gapSlew: 0.2,      // a remote's own delay moves at most 20% of the time passed (a player going far plays back 0.8×)
};

const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

/* ── The clock ────────────────────────────────────────────────── */

export function makeClock() { return { base: null, baseAt: 0, off: null, jit: 0, lastLocal: null, delay: null, over: 0 }; }

/** A snapshot stamped `serverMs` (server clock) arrived at `localMs` (this page's clock). */
export function clockSample(c, localMs, serverMs) {
  if (!(typeof serverMs === 'number' && isFinite(serverMs))) return;
  const d = localMs - serverMs;
  c.base = c.base === null ? d : Math.min(c.base + Math.max(0, localMs - c.baseAt) * PLAY.creep, d);
  c.baseAt = localMs;
  // Snapshot after snapshot a second or more late: the clocks moved apart (a machine asleep, another server)
  c.over = d - c.base > PLAY.resyncMs ? c.over + 1 : 0;
  if (c.over >= PLAY.resyncAfter) { c.base = d; c.jit = 0; c.over = 0; }
  const late = d - c.base;
  c.jit += (late - c.jit) * (late > c.jit ? PLAY.jitUp : PLAY.jitDown);
  if (c.off === null) c.off = c.base;
}

/** The server time this page plays back from at `localMs` (null before the first snapshot). Once a frame. */
export function clockNow(c, localMs) {
  if (c.off === null) return null;
  const dt = c.lastLocal === null ? 0 : Math.max(0, localMs - c.lastLocal);
  c.lastLocal = localMs;
  const gap = c.base - c.off, step = PLAY.slew * dt;
  if (Math.abs(gap) > PLAY.resyncMs) c.off = c.base;
  else c.off += Math.max(-step, Math.min(step, gap));
  // The default delay follows the jitter as slowly (a late snapshot never makes everyone step back)
  const want = playDelay(c);
  c.delay = c.delay === null ? want : c.delay + Math.max(-step, Math.min(step, want - c.delay));
  return localMs - c.off;
}

/** The default playback delay wanted now: one tick and the jitter seen, so a model is drawn between samples it has. */
export const playDelay = (c) => PLAY.tickMs + Math.min(PLAY.jitterMaxMs, Math.max(0, c.jit)) + PLAY.marginMs;
/** The default playback delay in use (playDelay, eased at `slew` by clockNow). */
export const clockDelay = (c) => (c.delay === null ? playDelay(c) : c.delay);

/* ── One remote ───────────────────────────────────────────────── */

export function makeTrack() {
  return { s: [], ex: 0, ez: 0, eh: 0, at: null, drawn: null, gap: null, dly: null };
}

/**
 * True when `smp` lands too far from the newest sample for anyone to have walked or ridden there in the time
 * between them (the server moved them: a game's start grid, back from hiding): drawn there at once, no glide.
 */
export function isJump(tr, smp) {
  const last = trackLast(tr);
  if (!last) return false;
  const sec = Math.min(1, Math.max(0, smp.t - last.t) / 1000);
  return Math.hypot(smp.x - last.x, smp.z - last.z) >= PLAY.jumpM + PLAY.maxSpeed * sec;
}

/**
 * This remote's playback delay: the default `base` (one tick + jitter) when its samples come every tick; a
 * player of a crowd sent at a lower rate (mid / far tiers, every 200-500 ms) is drawn that much further back,
 * so it is still drawn between two samples it has instead of guessing ahead and stopping. The change runs
 * in slowly (gapSlew), never as a jump.
 */
export function trackDelay(tr, base, dtMs) {
  const gap = tr.gap === null ? PLAY.tickMs : tr.gap;
  const want = base + Math.max(0, gap - PLAY.tickMs);
  if (tr.dly === null) tr.dly = want;
  else { const step = PLAY.gapSlew * Math.max(0, dtMs); tr.dly += Math.max(-step, Math.min(step, want - tr.dly)); }
  return tr.dly;
}

/**
 * Where the track was at playback time T: between the two samples around it, or past the newest one
 * along the last speed for at most `extrapMs` (never past a standing sample). { x, z, h, vel, ahead }
 */
export function trackAt(tr, T, extrapMs = PLAY.extrapMs) {
  const s = tr.s, n = s.length;
  if (!n) return null;
  const b = s[n - 1];
  if (T >= b.t) {
    // The speed to run on with: over the last `runSpan` ms of samples (one segment at least)
    let j = n - 2;
    while (j > 0 && b.t - s[j - 1].t <= PLAY.runSpanMs && s[j - 1].vel >= PLAY.stillVel) j--;
    const a = j >= 0 ? s[j] : null;
    const lim = Math.max(0, extrapMs), over = T - b.t - lim;
    let run = Math.min(T - b.t, lim);
    if (over > 0 && lim > 0 && PLAY.fadeMs > 0) run = lim + PLAY.fadeMs * (1 - Math.exp(-over / PLAY.fadeMs));
    if (!a || run <= 0 || b.vel < PLAY.stillVel || b.t - a.t > PLAY.segMaxMs || b.t <= a.t) return { x: b.x, z: b.z, h: b.h, vel: b.vel, ahead: 0 };
    const k = run / (b.t - a.t);
    return { x: b.x + (b.x - a.x) * k, z: b.z + (b.z - a.z) * k, h: b.h, vel: b.vel, ahead: run };
  }
  if (T <= s[0].t) return { x: s[0].x, z: s[0].z, h: s[0].h, vel: s[0].vel, ahead: 0 };
  let i = n - 2;
  while (i > 0 && s[i].t > T) i--;
  const p = s[i], q = s[i + 1], k = (T - p.t) / (q.t - p.t);
  return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, h: p.h + wrap(q.h - p.h) * k, vel: p.vel + (q.vel - p.vel) * k, ahead: 0 };
}

/** Start over from one sample (a teleport, back in view, first seen): drawn there at once. */
export function trackReset(tr, smp) {
  tr.s.length = 0;
  tr.s.push({ ...smp });
  tr.ex = tr.ez = tr.eh = 0;
  tr.drawn = null;
}

/**
 * A new sample { t, x, z, h, vel }. Out of order ones are put just after the newest; a mover after a
 * silence stood still until one tick before; the curve as last drawn does not jump (the change fades).
 */
export function trackPush(tr, smp) {
  const s = tr.s, last = s[s.length - 1];
  const at = tr.at;
  const before = at ? trackAt(tr, at.T, at.extrap) : null;
  const t = last ? Math.max(smp.t, last.t + 1) : smp.t;
  // How often this one's samples come while it moves (a crowd's far players: less often than every tick)
  if (last && last.vel >= PLAY.stillVel && smp.vel >= PLAY.stillVel && t - last.t <= PLAY.segMaxMs) {
    const sp = Math.max(PLAY.tickMs, t - last.t);
    tr.gap = tr.gap === null ? sp : tr.gap + (sp - tr.gap) * PLAY.gapEase;
  }
  if (last && last.vel < PLAY.stillVel && t - last.t > PLAY.holdGapMs) s.push({ ...last, t: t - PLAY.tickMs });
  s.push({ t, x: smp.x, z: smp.z, h: smp.h, vel: smp.vel });
  while (s.length > 2 && s[s.length - 1].t - s[1].t > PLAY.keepMs) s.shift();
  if (before) {
    const after = trackAt(tr, at.T, at.extrap);
    tr.ex += before.x - after.x; tr.ez += before.z - after.z; tr.eh += wrap(before.h - after.h);
  }
}

/** The newest sample, or null. */
export const trackLast = (tr) => (tr.s.length ? tr.s[tr.s.length - 1] : null);

/**
 * This frame's spot of a remote: { x, z, h, vel }. `now` = the playback clock (server ms), `delay` and
 * `extrapMs` the game's (or the defaults), `dtMs` the frame, `here` = where the model stands now ({ x, z, h }:
 * something else moved it since the last frame — a chain, a bump — and it glides back from there).
 */
export function trackFrame(tr, now, delay, extrapMs, dtMs, here) {
  if (!tr.s.length) return null;
  const T = now - delay;
  // What was left of earlier jumps fades by this frame; the jumps found now start fading from the next one
  const f = Math.exp(-Math.max(0, dtMs) / PLAY.errTauMs);
  tr.ex *= f; tr.ez *= f; tr.eh *= f;
  if (Math.abs(tr.ex) < 1e-4) tr.ex = 0;
  if (Math.abs(tr.ez) < 1e-4) tr.ez = 0;
  if (Math.abs(tr.eh) < 1e-4) tr.eh = 0;
  // A new delay or run-on (a game started or ended): the spot at the old one fades into the new one
  if (tr.at && (tr.at.delay !== delay || tr.at.extrap !== extrapMs)) {
    const was = trackAt(tr, now - tr.at.delay, tr.at.extrap), will = trackAt(tr, T, extrapMs);
    tr.ex += was.x - will.x; tr.ez += was.z - will.z; tr.eh += wrap(was.h - will.h);
  }
  if (here && tr.drawn) {
    const dx = here.x - tr.drawn.x, dz = here.z - tr.drawn.z, dh = wrap((here.h || 0) - (tr.drawn.h || 0));
    if (Math.abs(dx) + Math.abs(dz) > 1e-4) { tr.ex += dx; tr.ez += dz; }
    if (Math.abs(dh) > 1e-4) tr.eh += dh;
  }
  const p = trackAt(tr, T, extrapMs);
  tr.at = { T, delay, extrap: extrapMs };
  const out = { x: p.x + tr.ex, z: p.z + tr.ez, h: wrap(p.h + tr.eh), vel: p.vel, ahead: p.ahead };
  tr.drawn = { x: out.x, z: out.z, h: out.h };
  return out;
}

/** After the caller moved the drawn spot itself (a fence clamp): the next frame starts from there. */
export function trackDrawn(tr, x, z, h) { if (tr.drawn) { tr.drawn.x = x; tr.drawn.z = z; if (h !== undefined) tr.drawn.h = h; } }
