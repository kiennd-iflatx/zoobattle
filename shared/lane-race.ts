/**
 * Đua Mây làn (FEATURES.cloudRace, game-data `cloudRace.lane`) — the lane race's rules, ONE set for the server
 * (server/src/lane-race: Thú máy, shots, strikes, items, places), the account bots (bots/play-people.js)
 * and the client (its own racer, predicted: client/src/game/lane-race). The one source: lane-race.js only re-exports
 * it for require. Pure: no clock, no Math.random (a seeded rng where a choice is made).
 *
 * The track (buildTrack(L, seed)): a new one every race from the seed the server picks. One straight cloud road,
 * s = metres along it, LANES lanes across (x = laneX(lane)), a height profile (hills, rollers, two kicker ramps that
 * launch everyone into an AIR section: a flight path over a deep valley; whoever is hit up there falls into the
 * valley road and climbs out slower), obstacle rows (hurdle: jump or switch lane; crates: switch lane; storm
 * clouds in the air; a bounce pad before a crate wall), seed lines (charge the skill, show a free lane) and item
 * boxes (each shows what it gives: boost, bolt, shield, magnet, storm).
 *
 * A racer (newRacer) runs forward on its own and is in one of four modes: ground, air (a jump, a pad, a pop off a
 * crest), glide (an air section; a jump is a small hop), fall (knocked out of the sky). stepRacer moves it one
 * step and pushes what happened to `out` ({ e: 'jump' | 'pad' | 'launch' | 'touchdown' | 'land' | 'pop' | 'bump' |
 * 'near' | 'seed' | 'box' | 'hazard' | 'finish', … }). Hits from others (a thrown skill, a strike, the bolt
 * item) go through hitRacer: blocked by a shield, missed while invulnerable, a fall in the air, else slowed by the
 * hit kind's numbers (game-data cloudRace.hits). The skill is the racer's Linh Thú skill of the Kho Chiêu (racerCard),
 * folded to a lane act by skillUse (throw, strike, trap, wave, dash).
 * Times are race seconds (0 = the green light), distances metres.
 */

export const MODES = ['ground', 'air', 'glide', 'fall'];
export const ITEM_KINDS = ['boost', 'bolt', 'shield', 'magnet', 'storm'];
export const LANE_ACTS = ['throw', 'strike', 'trap', 'wave', 'dash'];
// the rows (a row, lane by lane: . free  h hurdle (jump)  c crates (switch lane)) and every number of the track's shape and of the
// collision geometry are game-data cloudRace.lane `shape` / `hit` (L), never written here
const clamp = (v: any, a: any, b: any) => (v < a ? a : v > b ? b : v);
const ease = (k: any) => k * k * (3 - 2 * k);

/** Deterministic random 0..1 (mulberry32). */
export function rng(seed: any) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const span = (R: any, a: any) => a[0] + R() * (a[1] - a[0]);

/* ── Track ─────────────────────────────────────────────────────── */

/** The lane's middle x (m), lane 0 on the left. */
export function laneX(T: any, i: any) { return (i - (T.lanes - 1) / 2) * T.laneW; }

/** Road height at s: eased between points (hills), linear into a point marked lin (a ramp keeps a sharp lip). */
export function hAt(T: any, s: any) {
  const P = T.pts;
  if (s <= P[0][0]) return P[0][1];
  let lo = 0, hi = P.length - 1;
  if (s >= P[hi][0]) return P[hi][1];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m][0] <= s) lo = m; else hi = m; }
  const a = P[lo], b = P[hi], u = (s - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * (b[2] ? u : ease(u));
}
export function slopeAt(T: any, s: any) { return hAt(T, s + 0.5) - hAt(T, s - 0.5); }
export function airAt(T: any, s: any) {
  for (const A of T.airs) if (s >= A.s0 && s < A.s1) return A;
  return null;
}
/** The flight path's height over an air section at s. */
export function yAir(T: any, A: any, s: any) {
  const u = clamp((s - A.s0) / (A.s1 - A.s0), 0, 1);
  return hAt(T, A.s0) + (hAt(T, A.s1) - hAt(T, A.s0)) * u + A.arc * Math.sin(Math.PI * u) + A.wave * Math.sin(4 * Math.PI * u) * Math.sin(Math.PI * u);
}
/** A storm cloud obstacle's middle height. */
export function stormY(T: any, o: any) { const A = airAt(T, o.s) || T.airs[0]; return yAir(T, A, o.s) + 0.9; }
/** A seed's height: on the road, over a pad's arc, or on the flight path. */
export function seedY(T: any, sd: any) {
  if (sd.y === 'air') { const A = airAt(T, sd.s); return (A ? yAir(T, A, sd.s) : hAt(T, sd.s)) + 1.0; }
  if (sd.y === 'jump') return hAt(T, sd.s) + 2.2 + Math.sin((sd.s % 14) / 14 * Math.PI) * 1.2;
  return hAt(T, sd.s) + 0.9;
}

/**
 * A whole track from a seed: the height profile (pieces in an order the seed picks), the air sections, obstacle
 * rows, seed lines, pad walls and item box rows. Same seed, same track, on every machine.
 * @returns {{ seed, lanes, laneW, half, finish, length, pts, airs, obs, seeds, boxes }}
 */
export function buildTrack(L: any, seed: any) {
  const R = rng(seed), TK = L.track, IT = L.items, SH = L.shape, SA = SH.air;
  const T: any = { seed: seed >>> 0, lanes: L.lanes, laneW: L.laneW, half: L.lanes * L.laneW / 2, finish: TK.finish, length: TK.finish + 220, pts: [], airs: [], obs: [], seeds: [], boxes: [] };
  const pts = T.pts;
  const pt = (s: any, h: any, lin: any = false) => { pts.push(lin ? [Math.round(s * 10) / 10, h, 1] : [Math.round(s * 10) / 10, h]); };
  let s = TK.start;
  pt(0, 0); pt(s, 0);
  const ground: any[] = [];  // [from, to] where obstacle rows go
  const padsAt: any[] = [];  // a pad row then a crate wall
  const hill = (h: any, len: any) => { pt(s + len / 2, h); pt(s + len, 0); s += len; };
  const rollers = () => { const k = SH.rollers.k.base + R() * SH.rollers.k.span; for (const [dx, h, scaled] of SH.rollers.peaks) pt(s + dx, scaled ? h * k : h); s += SH.rollers.peaks[SH.rollers.peaks.length - 1][0]; };
  const padZone = () => { pt(s + SH.padZone.len, 0); padsAt.push(s + SH.padZone.wallAt); s += SH.padZone.len; };
  const flat = (len: any) => { pt(s + len, 0); s += len; };
  const air = (maxLen: any) => {
    pt(s + SA.ramp, SA.lip, true);                         // the ramp, a sharp lip
    const s0 = s + SA.ramp, len = Math.min(maxLen, span(R, TK.airLen)), s1 = s0 + len;
    const deep = span(R, TK.valley);
    pt(s0 + SA.valleyIn, deep); pt(s1 - SA.valleyOut, deep); pt(s1, SA.exitH); pt(s1 + SA.runOut, 0);
    T.airs.push({ s0, s1, arc: Math.round(span(R, TK.arc) * 10) / 10, mult: Math.round(span(R, TK.airMult) * 100) / 100, wave: T.airs.length ? SA.wave2 : 0 });
    s = s1 + SA.runOut;
  };
  // A: the first stretch (a hill, then flat); air 1; B: rollers and a pad wall (order by seed); air 2; C: a hill, the downhill to the line
  let g0 = s;
  const F1 = SH.first;
  if (R() < 0.5) { hill(span(R, F1.hill), F1.hillLen.base + R() * F1.hillLen.span); flat(F1.flat); } else { flat(F1.altFlat); hill(span(R, F1.hill), F1.altHillLen); flat(F1.altFlatAfter); }
  ground.push([g0 + F1.ground[0], s - F1.ground[1]]);
  air(TK.airLen[1]);
  g0 = s;
  if (R() < 0.5) { rollers(); padZone(); } else { padZone(); rollers(); }
  flat(SH.mid.flat);
  ground.push([g0 + SH.mid.ground[0], s - SH.mid.ground[1]]);
  const air2Max = Math.max(TK.airLen[0], TK.finish - SA.gapToFinish - (s + SA.ramp));
  air(air2Max);
  g0 = s;
  const left = TK.finish - s;
  const FN = SH.finish;
  if (left > FN.long) { flat(Math.min(FN.flat, left - FN.long)); hill(span(R, FN.hill), FN.hillLen); padZone(); }
  else if (left > FN.mid) { hill(span(R, FN.midHill), FN.midHillLen); }
  const sDown = Math.max(s + 10, TK.finish - FN.downFrom);
  pt(sDown, 0); pt(TK.finish + FN.after[0], FN.after[1]); pt(T.length + FN.tail[0], FN.tail[1]);
  ground.push([g0 + FN.ground[0], TK.finish - FN.ground[1]]);

  // obstacle rows on the ground; some rows are item box rows instead (2–3 boxes, the other lanes free)
  const rows: any[] = [], RA = SH.rowsAt, SL = SH.seedLine;
  for (const [a, b] of ground) {
    let x = a + RA.from;
    while (x < b - RA.to) {
      if (padsAt.some((p: any) => Math.abs(p - x) < RA.padClear)) { x += RA.padSkip; continue; }
      rows.push(x);
      x += span(R, TK.rowGap);
    }
  }
  const nBox = Math.round(span(R, IT.rows));
  const boxRows = new Set();
  for (let k = 0; k < nBox && rows.length > RA.minRows; k++) {
    // spread over the race, never the first two rows (the warning row and the one after)
    const i = clamp(RA.skipFirst + Math.floor(((k + RA.boxSpread[0] + R() * RA.boxSpread[1]) / nBox) * (rows.length - RA.skipFirst)), RA.skipFirst, rows.length - 1);
    boxRows.add(i);
  }
  const kinds = Object.keys(IT.odds).filter((k: any) => ITEM_KINDS.includes(k));
  const total = kinds.reduce((n: any, k: any) => n + IT.odds[k], 0);
  const pickKind = () => { let u = R() * total; for (const k of kinds) { u -= IT.odds[k]; if (u < 0) return k; } return kinds[0]; };
  const seedLine = (at: any, lane: any, n: any, y: any = null, gap: any = SL.gap) => { for (let i = 0; i < n; i++) T.seeds.push({ s: at + i * gap, lane, y }); };
  rows.forEach((x: any, i: any) => {
    if (boxRows.has(i)) {
      const n = Math.round(span(R, IT.perRow)), lanes = new Set(), got = new Set();
      while (lanes.size < n) lanes.add(Math.floor(R() * T.lanes));
      for (const l of lanes) {
        let k = pickKind();
        for (let t = 0; t < RA.retry && got.has(k); t++) k = pickKind();  // a row shows different things
        got.add(k);
        T.boxes.push({ s: x, lane: l, kind: k });
      }
      return;
    }
    const pat = i === 0 ? SH.warnRow : SH.rows[Math.floor(R() * SH.rows.length)]; // the first row is off the path: it only warns
    for (let l = 0; l < T.lanes; l++) {
      const k = pat[l];
      if (k === 'h') T.obs.push({ s: x, lane: l, type: 'hurdle' });
      else if (k === 'c') T.obs.push({ s: x, lane: l, type: 'crate' });
    }
    const free = [...pat].map((k: any, l: any) => (k === '.' ? l : -1)).filter((l: any) => l >= 0);
    if (free.length && R() < TK.seedLine) seedLine(x - SL.before, free[Math.floor(R() * free.length)], SL.n);
  });
  for (const p of padsAt) {
    const lane = 1 + Math.floor(R() * (T.lanes - 2));
    for (let l = 0; l < T.lanes; l++) T.obs.push(l === lane ? { s: p, lane: l, type: 'pad' } : { s: p, lane: l, type: 'crate' });
    for (let l = 0; l < T.lanes; l++) T.obs.push({ s: p + SL.padWall, lane: l, type: 'crate', tall: true });
    seedLine(p + SL.padAt, lane, SL.padN, 'jump', SL.padGap);
  }
  for (const A of T.airs) {
    let x = A.s0 + SH.storms.from;
    while (x < A.s1 - SH.storms.to) {
      const k = 1 + (R() < SH.storms.second ? 1 : 0);
      const taken = new Set();
      while (taken.size < k) taken.add(Math.floor(R() * T.lanes));
      for (const l of taken) T.obs.push({ s: x, lane: l, type: 'storm' });
      const free = [...Array(T.lanes).keys()].filter((l: any) => !taken.has(l));
      seedLine(x - SL.airBefore, free[Math.floor(R() * free.length)], SL.airN, 'air', SL.airGap);
      x += SH.storms.gap + Math.floor(R() * SH.storms.gapSpan);
    }
  }
  T.path = buildPath(L, TK, T, rng((seed ^ 0x2545f491) >>> 0));
  T.obs.sort((a: any, b: any) => a.s - b.s || a.lane - b.lane);
  T.seeds.sort((a: any, b: any) => a.s - b.s || a.lane - b.lane);
  T.boxes.sort((a: any, b: any) => a.s - b.s || a.lane - b.lane);
  T.obs.forEach((o: any, i: any) => { o.i = i; });
  T.seeds.forEach((o: any, i: any) => { o.i = i; });
  T.boxes.forEach((o: any, i: any) => { o.i = i; });
  return T;
}

/* ── Where the road is over the zoo (the look only: the rules live in s and the lane) ── */

/**
 * The road's middle line in the sky: a spiral going down round the zoo (centre 0, 0), its radius waving (seeded) so it bends left and right; the altitude falls from alt[0] at the start to
 * alt[1] at the finish (a dive: each turn passes over the next one, well clear). Sampled every `step` m as plain
 * numbers: x, z, the unit tangent tx, tz, the curvature k (1/m, + = bending to the racer's right: the right of a way (tx, tz) is (-tz, tx)).
 */
function buildPath(L: any, TK: any, T: any, R: any) {
  const PS = L.shape.pathShape, step = PS.step, P = TK.path, len = T.length + 80;
  const n1 = PS.turns1, a1 = span(R, P.wave1), p1 = R() * PS.phase; // three waves a turn, deep enough to bend the other way
  const n2 = PS.turns2Base + Math.floor(R() * PS.turns2Extra), a2 = span(R, P.wave2), p2 = R() * PS.phase;
  const rad = (th: any) => P.radius + a1 * Math.sin(n1 * th + p1) + a2 * Math.sin(n2 * th + p2);
  const xs = [], zs = [];
  let th = PS.th0, px = rad(th) * Math.cos(th), pz = rad(th) * Math.sin(th), acc = 0, next = 0;
  xs.push(round3(px)); zs.push(round3(pz)); next += step;
  while (next <= len) {
    th += PS.dth;
    const r = rad(th), x = r * Math.cos(th), z = r * Math.sin(th);
    acc += Math.hypot(x - px, z - pz);
    px = x; pz = z;
    if (acc >= next) { xs.push(round3(x)); zs.push(round3(z)); next += step; }
  }
  const n = xs.length, tx = [], tz = [], k = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const dx = xs[b] - xs[a], dz = zs[b] - zs[a], d = Math.hypot(dx, dz) || 1;
    tx.push(round3(dx / d)); tz.push(round3(dz / d));
  }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2);
    const h0 = Math.atan2(tz[a], tx[a]), h1 = Math.atan2(tz[b], tx[b]);
    let dh = h1 - h0;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    k.push(Math.round(dh / Math.max(step, (b - a) * step) * 1e5) / 1e5);
  }
  return { step, x: xs, z: zs, tx, tz, k, alt: P.alt, bankK: P.bankK, bankMax: P.bankMax };
}
const round3 = (v: any) => Math.round(v * 1000) / 1000;

/**
 * The road at s: { x, z (the middle line), tx, tz (the way ahead), k (curvature), bank (rad, the road rolls into a
 * bend: the outer edge up), alt (m over the zoo: the road's height hAt is on top of it) }. Before the start it
 * runs straight back along the first tangent.
 */
export function frameAt(T: any, s: any) {
  const P = T.path, n = P.x.length;
  const f = s / P.step;
  const out: any = { x: 0, z: 0, tx: 1, tz: 0, k: 0, bank: 0, alt: 0 };
  if (f <= 0) {
    out.x = P.x[0] + P.tx[0] * s; out.z = P.z[0] + P.tz[0] * s; out.tx = P.tx[0]; out.tz = P.tz[0]; out.k = 0;
  } else {
    const i = Math.min(n - 2, Math.floor(f)), u = Math.min(1, f - i);
    out.x = P.x[i] + (P.x[i + 1] - P.x[i]) * u; out.z = P.z[i] + (P.z[i + 1] - P.z[i]) * u;
    const tx = P.tx[i] + (P.tx[i + 1] - P.tx[i]) * u, tz = P.tz[i] + (P.tz[i + 1] - P.tz[i]) * u, d = Math.hypot(tx, tz) || 1;
    out.tx = tx / d; out.tz = tz / d; out.k = P.k[i] + (P.k[i + 1] - P.k[i]) * u;
  }
  out.bank = clamp(-out.k * P.bankK, -P.bankMax, P.bankMax); // + rolls the right edge up (a left bend)
  // an even descent (each turn the same height over the next), on past the line for the run-out
  out.alt = P.alt[0] + (P.alt[1] - P.alt[0]) * Math.max(0, s) / T.finish;
  return out;
}

/* ── Racers ────────────────────────────────────────────────────── */

/**
 * A racer at (lane, s). form: its share of the top speed (racerCard form);
 * el: the skill's library element (for looks); use: laneUse of its skill.
 */
export function newRacer(L: any, T: any, o: any) {
  const lane = clamp(o.lane | 0, 0, T.lanes - 1), s = o.s || 0;
  return {
    s, lane, x: laneX(T, lane), y: hAt(T, s), vy: 0, v: 0, mode: 'ground', hopY: 0, hopV: 0,
    form: o.form || 1, use: o.use || null, el: o.el || null,
    hitUntil: -1, hitMult: 1, invUntil: -1, zoomUntil: -1, boostUntil: -1, boostMult: 1, shieldUntil: -1, magnetUntil: -1,
    landSlow: -1, charge: L.skill.start, finished: false, finishT: 0, jumpBuf: -1, turn: 0,
    obsI: 0, seedI: 0, boxI: 0, seeds: 0, fallFrom: null,
  };
}
/** The base speed at race time t (rises from v0 to v1). */
export function vBase(L: any, t: any) { const S = L.speed; return S.v0 + (S.v1 - S.v0) * clamp(t, 0, S.rampSec) / S.rampSec; }

/** A press: 'left' | 'right' (one lane) or 'jump'. Pushes { e: 'lane' | 'wall' | 'jump' } to out. */
export function press(L: any, T: any, r: any, cmd: any, t: any, out: any) {
  if (cmd === 'left' || cmd === 'right') {
    if (r.finished && t > r.finishT + 0.5) return;
    const d = cmd === 'left' ? -1 : 1;
    const want = clamp(r.lane + d, 0, T.lanes - 1);
    if (want === r.lane) { if (out) out.push({ e: 'wall', d }); return; }
    r.turn = d; r.lane = want;
    if (out) out.push({ e: 'lane', d });
  } else if (cmd === 'jump') {
    const M = L.move;
    if (r.mode === 'ground') { r.mode = 'air'; r.vy = M.jumpV + Math.max(0, slopeAt(T, r.s) * r.v); if (out) out.push({ e: 'jump' }); }
    else if (r.mode === 'glide' && r.hopY <= 0.01) { r.hopV = M.hopV; if (out) out.push({ e: 'jump', hop: true }); }
    else r.jumpBuf = t;                                    // pressed a moment early: jumps on landing
  }
}

/** This racer's speed multiplier from what holds it now (hits, a landing, a near miss, a boost, done). */
export function speedNow(L: any, T: any, r: any, t: any) {
  let vb = vBase(L, t) * r.form;
  const A = airAt(T, r.s);
  if (r.mode === 'glide' && A) vb *= A.mult;
  else if (r.mode === 'ground') vb *= clamp(1 - L.speed.slopeK * slopeAt(T, r.s), L.speed.slopeMin, L.speed.slopeMax);
  if (t < r.hitUntil) vb *= r.hitMult;
  if (t < r.landSlow) vb *= L.hit.landSlow;
  if (t < r.zoomUntil) vb *= L.hit.nearMult;
  if (t < r.boostUntil) vb *= r.boostMult;
  if (r.finished) vb *= L.speed.finished;
  return vb;
}

/** Knocked out of the sky: falls into the valley road (slow until it lands, then landSlow). */
export function knockDown(L: any, r: any, t: any) {
  r.mode = 'fall'; r.vy = L.hit.fallVy; r.hopY = 0; r.hopV = 0;
  r.hitUntil = t + L.hit.fallSec; r.hitMult = L.hit.fallMult;
  r.fallFrom = r.s;
}
/** High enough off the road that a hit drops it (gliding, or a big jump / pad arc). */
export function aloft(L: any, T: any, r: any) { return r.mode === 'glide' || (r.mode === 'air' && r.y - hAt(T, r.s) > L.hit.airM); }

/**
 * A hit from someone else (a skill, a strike, the bolt, a storm cloud): 'blocked' (a shield took it: the shield is
 * spent), 'miss' (still invulnerable after the last one), 'fall' (in the air: down into the valley) or 'hit'
 * (slowed by kind's numbers, cloudRace.hits; sec = the skill's own seconds for it). force: the server already decided (the victim's own screen applies it).
 */
export function hitRacer(L: any, T: any, H: any, r: any, kind: any, t: any, force: any = false, sec: any = 0) {
  if (r.finished) return 'miss';
  if (t < r.shieldUntil) { r.shieldUntil = -1; r.invUntil = t + L.hit.invSec * L.hit.shieldInvMult; return 'blocked'; }
  if (!force && t < r.invUntil) return 'miss';
  r.invUntil = t + L.hit.invSec;
  if (aloft(L, T, r)) { knockDown(L, r, t); return 'fall'; }
  const K = H[kind] || H.spin;
  r.hitUntil = t + (sec > 0 ? Math.min(L.hit.secMax, sec) : K.sec); r.hitMult = Math.max(L.hit.multFloor, K.mult); r.v *= Math.max(L.hit.keepFloor, K.keep); // sec: the skill's own seconds (laneUse hitSec), else the kind's
  r.boostUntil = Math.min(r.boostUntil, t);
  return 'hit';
}

/** An item box's effect on its taker (boost, shield, magnet; bolt and storm act on others: the server's part). */
export function applyItem(L: any, r: any, kind: any, t: any) {
  const I = L.items[kind];
  if (!I) return;
  if (kind === 'boost') { r.boostUntil = t + I.sec; r.boostMult = I.mult; }
  else if (kind === 'shield') r.shieldUntil = t + I.sec;
  else if (kind === 'magnet') r.magnetUntil = t + I.sec;
}
/** The dash of a dash skill: a boost (its rams are the server's). */
export function applyDash(L: any, r: any, t: any) { r.boostUntil = t + L.skill.dashSec; r.boostMult = L.skill.dashMult; }

/**
 * One step of a racer (dt ≤ 1/30 s). hz: hazards on the road now ([{ id, kind: 'cloud' | 'trap', s, lane, y?, len?,
 * hit }], the server's list), each hits a racer once (r.hz remembers). Pushes events to out.
 */
export function stepRacer(L: any, T: any, H: any, r: any, t: any, dt: any, out: any, hz: any) {
  if (t < 0) return;
  const M = L.move, HI = L.hit;
  const vb = speedNow(L, T, r, t) * (r.rubber || 1);
  r.v += (vb - r.v) * (1 - Math.exp(-dt * (r.v < vb ? L.speed.accel : L.speed.decel)));
  const s0 = r.s;
  r.s += r.v * dt;
  const tx = laneX(T, r.lane);
  r.x += (tx - r.x) * (1 - Math.exp(-dt / M.laneSec));
  if (Math.abs(tx - r.x) < 0.05) r.turn = 0;
  if (!r.finished) r.charge = Math.min(1, r.charge + dt / L.skill.fillSec);

  const A1 = airAt(T, r.s);
  if (r.mode !== 'fall' && r.mode !== 'glide' && A1 && s0 < A1.s0 + 0.01 && r.s >= A1.s0) { r.mode = 'glide'; r.hopY = 0; r.hopV = 0; out.push({ e: 'launch' }); }
  if (r.mode === 'ground') {
    const hy = hAt(T, r.s);
    const yb = r.y + r.vy * dt - M.grav * dt * dt;
    if (yb > hy + 0.05 && r.vy > 0.5) { r.mode = 'air'; r.y = yb; r.vy -= M.grav * dt; out.push({ e: 'pop' }); }
    else { r.vy = (hy - r.y) / Math.max(1e-3, dt); r.y = hy; }
    if (r.jumpBuf > 0 && t - r.jumpBuf < M.bufferSec) { r.jumpBuf = -1; press(L, T, r, 'jump', t, out); }
  } else if (r.mode === 'air' || r.mode === 'fall') {
    r.vy -= M.grav * dt;
    r.y += r.vy * dt;
    const hy = hAt(T, r.s);
    if (r.y <= hy) {
      const hard = r.mode === 'fall' || r.vy < -14, wasFall = r.mode === 'fall';
      r.y = hy; r.vy = slopeAt(T, r.s) * r.v; r.mode = 'ground';
      if (wasFall) { r.hitUntil = -1; r.landSlow = t + HI.landSec; r.fallFrom = null; }
      out.push({ e: 'land', hard });
    }
  } else if (r.mode === 'glide') {
    if (!A1) { r.mode = 'ground'; r.y = hAt(T, r.s); r.vy = 0; out.push({ e: 'touchdown' }); }
    else {
      r.hopV -= M.grav * M.hopGrav * dt; r.hopY = Math.max(0, r.hopY + r.hopV * dt);
      if (r.hopY <= 0 && r.hopV < 0) r.hopV = 0;
      r.y = yAir(T, A1, r.s) + r.hopY;
      if (r.jumpBuf > 0 && t - r.jumpBuf < M.bufferSec && r.hopY <= 0.01) { r.jumpBuf = -1; press(L, T, r, 'jump', t, out); }
    }
  }
  obstacles(L, T, r, s0, t, out);
  seedsAndBoxes(L, T, r, s0, t, out);
  if (hz && hz.length) hazards(L, T, H, r, s0, t, out, hz);
  if (!r.finished && r.s >= T.finish) { r.finished = true; r.finishT = t; out.push({ e: 'finish' }); }
}

function bump(L: any, T: any, r: any, t: any, o: any, out: any) {
  if (t < r.invUntil) return false;
  if (t < r.shieldUntil) { r.shieldUntil = -1; r.invUntil = t + L.hit.invSec * L.hit.shieldInvMult; out.push({ e: 'blocked', o: o.i }); return false; }
  r.invUntil = t + L.hit.invSec;
  if (r.mode === 'glide') { knockDown(L, r, t); out.push({ e: 'bump', o: o.i, fall: true }); return true; }
  r.hitUntil = t + L.hit.bumpSec; r.hitMult = L.hit.bumpMult; r.v *= L.hit.bumpKeep;
  r.boostUntil = Math.min(r.boostUntil, t);
  out.push({ e: 'bump', o: o.i });
  return true;
}
function near(L: any, r: any, t: any, o: any, out: any) { r.zoomUntil = t + L.hit.nearSec; out.push({ e: 'near', o: o.i }); }

function obstacles(L: any, T: any, r: any, s0: any, t: any, out: any) {
  const O = T.obs, HI = L.hit;
  while (r.obsI < O.length && O[r.obsI].s <= r.s) {
    const o = O[r.obsI++];
    if (o.s <= s0) continue;
    const dx = Math.abs(r.x - laneX(T, o.lane));
    const clear = r.y - hAt(T, o.s);
    if (o.type === 'pad') {
      if (dx < HI.pad.dx && (r.mode === 'ground' || (r.mode === 'air' && clear < HI.pad.clear))) {
        r.mode = 'air'; r.vy = L.move.padV; r.zoomUntil = t + HI.pad.zoomSec;
        out.push({ e: 'pad', o: o.i });
      }
      continue;
    }
    if (o.type === 'storm') {
      if (r.mode !== 'glide') continue;
      const dy = Math.abs(r.y + HI.bodyLift - stormY(T, o));
      if (dx < HI.half && dy < HI.storm.dy) bump(L, T, r, t, o, out);
      else if (dx < HI.near && dy < HI.storm.nearDy) near(L, r, t, o, out);
      continue;
    }
    if (r.mode === 'fall') continue;
    const tall = o.type === 'crate' ? (o.tall ? HI.tall.crateTall : HI.tall.crate) : HI.tall.hurdle;
    if (dx < HI.half && clear < tall) bump(L, T, r, t, o, out);
    else if (dx < HI.half && clear < tall + HI.tall.overPad) near(L, r, t, o, out);   // just over it
    else if (dx < HI.near && dx >= HI.half && clear < tall && o.type === 'crate') near(L, r, t, o, out);
  }
}

function seedsAndBoxes(L: any, T: any, r: any, s0: any, t: any, out: any) {
  const S = T.seeds, mag = t < r.magnetUntil ? L.items.magnet.lanes : -1;
  while (r.seedI < S.length && S[r.seedI].s <= r.s + L.hit.seed.window) {
    const sd = S[r.seedI++];
    if (sd.s <= s0 - L.hit.seed.window) continue;
    const reach = mag >= 0 ? Math.abs(sd.lane - r.lane) <= mag : Math.abs(r.x - laneX(T, sd.lane)) < L.hit.seed.dx && Math.abs(r.y + L.hit.bodyLift - seedY(T, sd)) < L.hit.seed.dy;
    if (!reach) continue;
    if (!r.finished) r.charge = Math.min(1, r.charge + L.skill.seedFill);
    r.seeds++;
    out.push({ e: 'seed', i: sd.i, pull: mag >= 0 && Math.abs(r.x - laneX(T, sd.lane)) >= L.hit.seed.dx });
  }
  const B = T.boxes;
  while (r.boxI < B.length && B[r.boxI].s <= r.s) {
    const b = B[r.boxI++];
    if (b.s <= s0 || r.mode === 'fall') continue;
    if (Math.abs(r.x - laneX(T, b.lane)) < L.hit.box.dx && r.y - hAt(T, b.s) < L.hit.box.dy) out.push({ e: 'box', i: b.i, kind: b.kind });
  }
}

/** Hazards on the road (a storm cloud from the item, a skill's trap): each hits a racer once. */
function hazards(L: any, T: any, H: any, r: any, s0: any, t: any, out: any, hz: any) {
  for (const z of hz) {
    if (r.hzDone && r.hzDone.includes(z.id)) continue;
    const len = z.len || L.hit.hazard.len;
    if (r.s < z.s - len / 2 || s0 > z.s + len / 2) continue;
    if (Math.abs(r.x - laneX(T, z.lane)) >= L.hit.half) continue;
    if (z.kind === 'cloud' && Math.abs(r.y + L.hit.bodyLift - z.y) > L.hit.hazard.cloudDy) continue;
    if (z.kind === 'trap' && r.y - hAt(T, z.s) > L.hit.hazard.trapClear) continue;     // jumped over it
    (r.hzDone = r.hzDone || []).push(z.id);
    if (r.hzDone.length > 12) r.hzDone.shift();
    const res = hitRacer(L, T, H, r, z.hit || 'shock', t, false, z.hitSec || 0);
    out.push({ e: 'hazard', id: z.id, res, kind: z.hit || 'shock' });
  }
}

/** Places: the finished in their order, then by distance. Each { s, finished, finishT }. */
export function ranking(list: any) {
  return list.slice().sort((a: any, b: any) => (a.finished && b.finished ? a.finishT - b.finishT : a.finished ? -1 : b.finished ? 1 : b.s - a.s));
}

/* ── The skill on the lanes ────────────────────────────────────── */

const ACT_OF: any = { shot: 'throw', orbit: 'throw', strike: 'strike', flash: 'strike', zone: 'trap', cone: 'wave', ring: 'wave', dash: 'dash', boost: 'dash' };
/**
 * A skill's act on the lanes, from its road act (skillUse: the skill's shape): throw (thrown at the racer ahead
 * along their lane), strike (falls on the lane the racer ahead is in, after warnSec), trap (lies on the road in
 * front of the racer ahead), wave (everyone near, lanes ±1), dash (a burst that rams whoever is in my lane).
 * hit: the race hit kind (cloudRace.hits). null = a plain throw.
 */
export function laneUse(U: any) {
  if (!U) return { id: null, act: 'throw', hit: 'spin', element: null, vfx: null, tier: 1 };
  const act = ACT_OF[U.act] || 'throw';
  return { id: U.id, act, hit: U.hit || (act === 'dash' ? 'bump' : 'spin'), element: U.element || null, vfx: U.vfx || null, tier: U.tier || 1, ...(U.hitSec ? { hitSec: U.hitSec } : {}) };
}

/** The road act of a library skill's shape (its `race.act` wins). */
const SHAPE_ACT: any = { projectile: 'shot', strike: 'strike', sector: 'cone', circle: 'ring', zone: 'zone', dash: 'dash', orbit: 'orbit', summon: 'shot' };

/**
 * The race's hit of a library skill's foe effects (game-data cloudRace.hits): freeze → freeze, shock → shock,
 * blind → blind, toss or stun → toss, knock → bump, damage → spin, burn → singe, slow → slow. Strongest first.
 */
export function raceHitOf(foe: any): string | null {
  const F = foe || {};
  if (F.freeze) return 'freeze';
  if (F.shock) return 'shock';
  if (F.blind) return 'blind';
  if (F.toss || F.stun) return 'toss';
  if (F.knock) return 'bump';
  if (F.dmg) return 'spin';
  if (F.burn) return 'singe';
  if (F.slow || F.weak) return 'slow';
  return null;
}

/**
 * THE lane use of a library skill (shared/skill-lib: a Linh Thú's kit skill): its road act from its shape (or its
 * own `race` block), its hit kind (race.hit, else from its foe effects; a flash always blinds) and the hit's seconds
 * when it names them, folded to a lane act by laneUse. No skill = a plain throw.
 */
export function skillUse(sk: any) {
  if (!sk || !sk.shape) return laneUse(null);
  const R = sk.race || {}, F = sk.foe || {};
  const act = R.act || SHAPE_ACT[sk.shape.type] || 'boost';
  let hit = R.hit || raceHitOf(F);
  let hitSec = R.hitSec || (hit === 'blind' ? (Number.isFinite(F.blind) ? F.blind : 2) : 0);
  if (act === 'flash') { hit = 'blind'; hitSec = hitSec || (Number.isFinite(F.blind) ? F.blind : 2); }
  return laneUse({ id: sk.id, element: sk.element, vfx: sk.vfx, tier: sk.tier || 1, act, hit, hitSec });
}

/**
 * A Linh Thú's seat in the lane race (game-data cloudRace.spirits): `form` = its share of the top speed (its rank:
 * only `rarityGap` of its spirits.ride.byRarity ratio over a Hiếm's; its way: ways.<way>.top), `skill` = its
 * creature card's kit skill (`kit.ult`, else the first), else its element's signature skill (elements.<element>
 * .skill). A borrowed one runs as a Hiếm with its element's skill.
 * `own` = { speed, stars } (Đua Mây at Sở Thú: the creature card's race.speed and the owner's stars): then `form` comes
 * from that SPEED instead of the rank (cloudRace.spirits.speed: ± gap round the middle of its range, + star a star).
 */
export function racerCard(C: any, SP: any, id: string, borrowed = false, kit: any = null, own: any = null) {
  const S = (SP.species && SP.species[id]) || {}, R = C.spirits, by = SP.ride.byRarity;
  const rarity = borrowed ? 'rare' : S.rarity || 'rare';
  const W = R.ways[S.way || 'walk'] || R.ways.walk;
  const V = R.speed, sp = !borrowed && own && V && Number.isFinite(own.speed) ? own.speed : null;
  const form = sp !== null
    ? (1 + V.gap * (sp - (V.range[0] + V.range[1]) / 2) / ((V.range[1] - V.range[0]) / 2) + V.star * (Math.max(1, own.stars || 1) - 1)) * (W.top || 1)
    : (1 + R.rarityGap * ((by[rarity] || by.rare) / by.rare - 1)) * (W.top || 1);
  const k = borrowed ? null : kit;
  let skill = null;
  if (k && (k.ult || (Array.isArray(k.skills) && k.skills[0]))) skill = k.ult || k.skills[0];
  else { const E = S.element && R.elements[S.element]; skill = (E && E.skill) || null; }
  return { form, skill };
}

/** The racer `r` would aim at: the nearest ahead within range, its own lane or next to it first (list of racers). */
export function targetOf(L: any, list: any, r: any) {
  let best: any = null, bd = 1e9;
  for (const o of list) {
    if (o === r || o.finished || o.left) continue;
    const ds = o.s - r.s;
    if (ds < 2 || ds > L.skill.range) continue;
    const d = ds + Math.abs(o.lane - r.lane) * L.skill.laneCost;
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
/** The nearest racer behind within range (a trap with nobody ahead is dropped for them). */
export function behindOf(L: any, list: any, r: any) {
  let best: any = null, bd = 1e9;
  for (const o of list) {
    if (o === r || o.finished || o.left) continue;
    const ds = r.s - o.s;
    if (ds < 2 || ds > L.skill.range) continue;
    if (ds < bd) { bd = ds; best = o; }
  }
  return best;
}

/** Who a wave reaches: racers within waveM, lanes ±1, the nearest waveMax of them. */
export function waveVictims(L: any, list: any, r: any) {
  const S = L.skill;
  return list.filter((o: any) => o !== r && !o.finished && !o.left && Math.abs(o.s - r.s) < S.waveM && Math.abs(o.lane - r.lane) <= 1)
    .sort((a: any, b: any) => Math.abs(a.s - r.s) - Math.abs(b.s - r.s)).slice(0, S.waveMax);
}

/** A thrown skill: flies along the lane its target held when thrown, faster than its thrower. */
/**
 * A thrown skill. Its victim is locked when thrown (tgt: the nearest valid racer in the aim, targetOf; none = a
 * miss that flies straight on and fades): it chases that racer and only that one, and lives until it gets there
 * (homeLife at most).
 */
export function newShot(L: any, id: any, by: any, tgt: any, U: any) {
  return { id, by: by.id, el: U.element, sk: U.id, hit: U.hit, ...(U.hitSec ? { hitSec: U.hitSec } : {}), s: by.s + 1, x: by.x, y: by.y + 1.2, v: Math.max(0, by.v) + L.skill.speed, lane: tgt ? tgt.lane : by.lane, tgt: tgt ? tgt.id : null, age: 0, life: tgt ? L.skill.homeLife : L.skill.life };
}
/**
 * One step of a thrown skill: it flies on, its way bending to its victim's lane and height wherever they go.
 * Returns its victim when it gets to them (shot.done), else null; a shot with no victim (or whose victim is out of
 * the race) touches nobody and is done when its life is over. list: the racers ({ id, s, x, y, lane, finished }).
 */
export function stepShot(L: any, T: any, sh: any, dt: any, list: any) {
  sh.age += dt;
  sh.s += sh.v * dt;
  let tg: any = null;
  if (sh.tgt != null) for (const o of list) if (o.id === sh.tgt && !o.finished && !o.left) { tg = o; break; }
  if (tg) sh.lane = tg.lane;
  sh.x += ((tg ? tg.x : laneX(T, sh.lane)) - sh.x) * (1 - Math.exp(-dt * 9));
  const wantY = tg ? tg.y + 1.0 : sh.y;
  sh.y += (wantY - sh.y) * (1 - Math.exp(-dt * 8));
  if (tg && sh.s >= tg.s - 0.6) { sh.s = tg.s - 0.6; sh.done = true; return tg; }
  if (sh.age > sh.life) sh.done = true;
  return null;
}
/** A shot's victim jumped it: up off the road (a jump or a pad) as it arrives, not gliding (that is the flight). */
export function jumpedOver(L: any, T: any, r: any) { return r.mode === 'air' && r.y - hAt(T, r.s) > L.hit.jumpedOverM; }

/* ── Bots: read the next obstacles like a person (a reaction time, some misses) ── */

/** A bot's brain from its skill (0..1) and the seeded rng. */
export function makeBrain(L: any, skill: any, R: any) {
  const B = L.bots;
  return { react: B.react - (1 - skill) * B.reactSlow, miss: (1 - skill) * B.miss, nextMove: 0, nextWander: 1 + R() * 2, nextSkill: 2 + R() * 4, seen: -1, skip: false, plan: null };
}
function solidIn(T: any, r: any, lane: any, a: any, b: any, jumping: any) {
  const O = T.obs;
  for (let i = Math.max(0, r.obsI - 2); i < O.length; i++) {
    const o = O[i];
    if (o.s < a) continue;
    if (o.s > b) break;
    if (o.lane !== lane || o.type === 'pad') continue;
    if (o.type === 'hurdle' && jumping) continue;
    return o;
  }
  return null;
}
function padAhead(T: any, r: any, range: any) {
  const O = T.obs;
  for (let i = r.obsI; i < O.length; i++) {
    const o = O[i];
    if (o.s > r.s + range) break;
    if (o.type === 'pad') return o;
  }
  return null;
}
function boxAhead(T: any, r: any, range: any) {
  const B = T.boxes;
  for (let i = r.boxI; i < B.length; i++) {
    const b = B[i];
    if (b.s > r.s + range) break;
    if (b.s > r.s + 4) return b;
  }
  return null;
}
/**
 * A bot's choices this step: pushes 'left' / 'right' / 'jump' / 'skill' to cmds. people: the racers a person rides
 * (a bot aims at them a little more often, atPerson). R: the seeded rng.
 */
export function botThink(L: any, T: any, r: any, B: any, t: any, list: any, R: any, cmds: any) {
  if (t < 0 || r.finished || r.mode === 'fall') return;
  const look = r.v * B.react;
  const pad = r.mode === 'ground' ? padAhead(T, r, look + 25) : null;
  if (pad) {
    if (r.lane !== pad.lane && t > B.nextMove) { cmds.push(pad.lane < r.lane ? 'left' : 'right'); B.nextMove = t + 0.22; }
  } else {
    const glide = r.mode === 'glide';
    const o = solidIn(T, r, r.lane, r.s + 1, r.s + look, false);
    if (o && o.i !== B.seen) {
      B.seen = o.i;
      B.skip = R() < B.miss;
      B.plan = o.type === 'hurdle' && R() < L.bots.jump ? 'jump' : 'move';
    }
    if (o && !B.skip && t > B.nextMove) {
      if (B.plan === 'jump' && o.type === 'hurdle') {
        if (o.s - r.s < r.v * 0.3 && r.mode === 'ground') cmds.push('jump');
      } else {
        const opts = [r.lane - 1, r.lane + 1, r.lane - 2, r.lane + 2].filter((l: any) => l >= 0 && l < T.lanes);
        const free = opts.filter((l: any) => !solidIn(T, r, l, o.s - 6, o.s + 4, false) && (Math.abs(l - r.lane) === 1 || !solidIn(T, r, r.lane + Math.sign(l - r.lane), r.s, o.s, false)));
        if (free.length) { cmds.push(free[0] < r.lane ? 'left' : 'right'); B.nextMove = t + 0.2; }
        else if (o.type === 'hurdle' && r.mode === 'ground' && o.s - r.s < r.v * 0.3) cmds.push('jump');
        else if (glide && r.hopY <= 0.01 && o.s - r.s < r.v * 0.35) cmds.push('jump');
      }
    }
    // drift towards a box or a seed line now and then (only into a lane that is clear for a while)
    if (!o && t > B.nextWander) {
      B.nextWander = t + 1.5 + R() * 3;
      const bx = boxAhead(T, r, 45);
      let sd: any = null;
      if (!bx) for (let i = r.seedI; i < T.seeds.length; i++) { const x = T.seeds[i]; if (x.s > r.s + 50) break; if (x.s > r.s + 8) { sd = x; break; } }
      const want = bx ? bx.lane : sd ? sd.lane : Math.floor(R() * T.lanes);
      if (want !== r.lane) {
        const l = r.lane + Math.sign(want - r.lane);
        if (!solidIn(T, r, l, r.s, r.s + look + 10, false)) { cmds.push(want < r.lane ? 'left' : 'right'); B.nextMove = t + 0.2; }
      }
    }
  }
  // the skill: used when full, a little later than it could (people wait for a good moment)
  if (r.charge >= 1 && t > B.nextSkill) {
    const U = r.use || { act: 'throw' };
    let go = false;
    if (U.act === 'throw' || U.act === 'strike' || U.act === 'trap') go = !!targetOf(L, list, r) || (U.act === 'trap' && !!behindOf(L, list, r));
    else if (U.act === 'wave') go = waveVictims(L, list, r).length > 0;
    else go = !!targetOf(L, list, r) || R() < 0.3;
    if (go) { cmds.push('skill'); B.nextSkill = t + span(R, L.bots.skillWait); }
    else B.nextSkill = t + 0.6;
  }
}

/* ── One timeline, two machines: the server runs every racer; a screen predicts its own and is put right ── */

/** The fields of a racer's state that the rules move (what a snapshot keeps and a tick sends a screen of its own). */
export const FULL = ['s', 'lane', 'x', 'y', 'vy', 'v', 'mode', 'hopY', 'hopV', 'hitUntil', 'hitMult', 'invUntil', 'zoomUntil', 'boostUntil',
  'boostMult', 'shieldUntil', 'magnetUntil', 'landSlow', 'charge', 'finished', 'finishT', 'jumpBuf', 'turn', 'obsI', 'seedI', 'boxI', 'seeds'];
/** A copy of a racer's state (restoreRacer puts it back). */
export function snapRacer(r: any) {
  const o: any = {};
  for (const k of FULL) o[k] = r[k];
  o.fallFrom = r.fallFrom; o.hzDone = r.hzDone ? r.hzDone.slice() : null;
  return o;
}
export function restoreRacer(r: any, o: any) {
  for (const k of FULL) r[k] = o[k];
  r.fallFrom = o.fallFrom; r.hzDone = o.hzDone ? o.hzDone.slice() : null;
}
/** A racer's state as numbers (in a tick, for its own screen): mode as its index, finished as 0/1. */
export function packRacer(r: any) {
  return FULL.map((k: any) => (k === 'mode' ? MODES.indexOf(r.mode) : k === 'finished' ? (r.finished ? 1 : 0) : r[k]));
}
export function unpackRacer(r: any, a: any) {
  FULL.forEach((k: any, i: any) => { r[k] = k === 'mode' ? MODES[a[i]] || 'ground' : k === 'finished' ? !!a[i] : a[i]; });
}
/**
 * A moment of a racer's timeline, applied again when the timeline runs again: a press ({ c: 'left' | 'right' |
 * 'jump' }), the skill used ({ skill: true, dash }), a hit the server decided ({ hit: kind, res: hit | fall | blocked }).
 */
export function applyEntry(L: any, T: any, H: any, r: any, e: any, t: any) {
  if (e.c) press(L, T, r, e.c, t, null);
  else if (e.skill) { r.charge = 0; if (e.dash) applyDash(L, r, t); }
  else if (e.hit) {
    if (e.res === 'blocked') r.shieldUntil = -1;
    else if (e.res === 'fall' && aloft(L, T, r)) knockDown(L, r, t);
    else hitRacer(L, T, H, r, e.hit, t, true, e.sec || 0);
  }
}
/**
 * Run a racer's timeline again from a snapshot taken at `from` (a step boundary) up to `to`, on the same grid of
 * `dt` steps, each logged moment (sorted by t) applied at the start of its step. each(t, out): before a step
 * (out null: keep a snapshot) and after it (out: the step's events).
 */
export function replay(L: any, T: any, H: any, r: any, from: any, to: any, dt: any, log: any, hz: any, each: any) {
  let t = from, i = 0;
  while (i < log.length && log[i].t < from - dt / 2) i++;
  const out: any[] = [];
  while (t < to - dt / 2) {
    if (each) each(t, null);
    while (i < log.length && log[i].t < t + dt / 2) applyEntry(L, T, H, r, log[i++], t);
    out.length = 0;
    stepRacer(L, T, H, r, t, dt, out, hz);
    t += dt;
    if (each) each(t, out);
  }
  return t;
}

