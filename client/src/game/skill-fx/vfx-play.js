/**
 * Plays a code-name effect (skill-fx/vfx-names.js: `hoa.impact.3`, `common.heal`…) with the libraries the game
 * already has, so a beast's skill or the battle only names it:
 *
 *   playVfx(name, { from, to, at, model, dir, scale })   → { name, sec, stop(), done } (null for an unknown name)
 *       from: the caster's feet {x, y, z} · to: the target's feet · at: one spot (both, when from / to are left out)
 *       model: a body ({ g } or an Object3D) a cast / loop / status plays on (it may move: a loop follows it)
 *       dir {x, z}: the way a hit pushes (default from → to) · scale: × every size (a big beast)
 *   preloadVfx()      load and bake ahead the pixel films the names use (a mode starting) · vfxFilmIds()
 *   vfxStats()        { live, pieces: { pool: drawn } } · vfxCost()  ms spent here since the last call (the lab's meter)
 *
 * What draws: gpu-particles.js pools (ring, puff, spark, sparkGlow, chip, swirl, streak: one draw call per pool for
 * every effect, written once when an effect starts and moved by the vertex shader, nothing per piece per frame),
 * fx.js fxImpact (the shared blow pool, recoloured per element), pixel-fx.js films (one block mesh; medium quality up)
 * and fx.js stars. No mesh, material or draw call of its own. Counts scale with Settings.qualityProfile().vfx (low
 * 0.35, medium 0.75, high 1; reduce motion 0.35 at most). Delayed parts (a splash, a film, a loop's bursts) wait on
 * fx.js's ticker (stepped by updateFx inside the frame hooks): no frame loop of its own.
 */
import { Settings } from '../settings.js';
import { getWorld } from '../state.js';
import { addFxTicker, fxImpact, fxStars } from '../fx.js';
import { spawnParticle, gpStats } from '../gpu-particles.js';
import { pixelFx, loadPixelFx, warmPixelFxSoon } from '../pixel-fx.js';
import { RAMP, impactPlan, filmOptions } from './skill-fx-rules.js';
import { FILM_LEAN } from './index.js';
import { vfxLayers, parseVfx, travelSec, vfxSec, LOOK, SKILL_EL, VFX_NAMES, MAX_SEC } from './vfx-names.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const level = () => { const q = Settings.get('quality'); return q === 'low' || q === 'medium' ? q : 'high'; };
const share = () => {
  const s = (Settings.qualityProfile() || {}).vfx || 1;
  return Settings.get('reduceMotion') ? Math.min(s, 0.35) : s;
};
const P = o => ({ x: (o && o.x) || 0, y: (o && o.y) || 0, z: (o && o.z) || 0 });
const gOf = m => (m ? (m.isObject3D ? m : m.g || null) : null);
const rgbs = new Map(); // a colour's [r, g, b] (0..1), made once per colour
const rgb = hex => { let c = rgbs.get(hex); if (!c) { c = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]; rgbs.set(hex, c); } return c; };

let costMs = 0;
const live = [];

/* ── Pieces (each a record in a shared pool) ──────────────────────── */

// `keep`: a count that stands at every level (the blow drawn from particles stands in for one whole splash)
function count(l) { return l.keep ? l.n : Math.max(1, Math.round((l.n || 1) * share())); }
function colorOf(l, i) { const c = l.colors || [l.color]; return rgb(c[i % c.length]); }

function ring(p, l, k) {
  const [r, g, b] = rgb(l.color);
  spawnParticle('ring', { x: p.x, y: p.y + 0.12, z: p.z, t0: l.t, dur: l.dur, r, g, b, a: 0.9, d: [l.from * k, l.to * k, l.width] });
}

function puffs(p, l, k, ctx) {
  const n = count(l), sp = (l.spread || 1) * k;
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i);
    let a = (i / n) * TAU + rnd(0, 0.6);
    if (l.mode === 'back') a = Math.atan2(-ctx.dir.z, -ctx.dir.x) + rnd(-0.8, 0.8);
    const c = Math.cos(a), s = Math.sin(a), y = p.y + (l.y || 0) + rnd(0, 0.3);
    const s1 = (l.size || 0.35) * k * rnd(0.8, 1.2);
    let x = p.x + c * 0.15 * sp, z = p.z + s * 0.15 * sp, vx = c * sp * rnd(0.8, 1.6), vz = s * sp * rnd(0.8, 1.6);
    let vy = (l.rise || 0.5) * rnd(0.5, 1.2);
    if (l.mode === 'up') { vx *= 0.25; vz *= 0.25; }
    if (l.mode === 'in') { // start out, drawn in to a stop at the middle (a puff reaches A + B·dur/2)
      x = p.x + c * sp * 1.3; z = p.z + s * sp * 1.3; vx = -c * sp * 2.6 / l.dur; vz = -s * sp * 2.6 / l.dur;
    }
    if (l.mode === 'sink') { vx *= 0.3; vz *= 0.3; vy = (l.rise || -0.4) * rnd(0.7, 1.2); }
    spawnParticle('puff', {
      x, y, z, t0: l.t + rnd(0, 0.08), vx, vy, vz, dur: l.dur * rnd(0.85, 1), r, g, b, a: 0.95,
      d: [s1 * 0.35, s1, rnd(-2, 2), rnd(0, 3)], e: [rnd(0, 3)],
    });
  }
}

function sparks(p, l, k) {
  const n = count(l);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i), a = (i / n) * TAU + rnd(0, 0.5), sp = (l.speed || 2) * k * rnd(0.6, 1.2);
    spawnParticle(l.glow ? 'sparkGlow' : 'spark', {
      x: p.x, y: p.y + (l.y || 0), z: p.z, t0: l.t + rnd(0, 0.06), vx: Math.cos(a) * sp, vy: (l.up || 2) * rnd(0.5, 1.1), vz: Math.sin(a) * sp,
      dur: l.dur * rnd(0.8, 1), r, g, b, a: 1, d: [(l.size || 0.7) * k, rnd(-10, 10), rnd(0, 3), rnd(0, 3)], e: [l.glow || 0, p.y + 0.05],
    });
  }
}

function chips(p, l, k) {
  const n = count(l);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i), a = rnd(0, TAU), sp = (l.speed || 1) * rnd(0.4, 1);
    spawnParticle('chip', {
      x: p.x + Math.cos(a) * 0.1, y: p.y + (l.y || 0), z: p.z + Math.sin(a) * 0.1, t0: l.t + rnd(0, 0.08),
      vx: Math.cos(a) * sp, vy: (l.up || 2) * rnd(0.6, 1.15), vz: Math.sin(a) * sp, dur: l.dur * rnd(0.8, 1), r, g, b, a: 1,
      d: [(l.size || 0.15) * k * rnd(0.75, 1.25), rnd(-9, 9), rnd(0, 3), rnd(0, 3)], e: [l.grav || 0, l.sway ? l.sway * rnd(0.6, 1.2) : 0, rnd(0, TAU), rnd(0, 3)],
    });
  }
}

function swirl(p, l, k) {
  const n = count(l), turn = (l.turn || 5) * (Math.random() < 0.5 ? 1 : -1);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i);
    spawnParticle('swirl', {
      x: p.x, y: p.y + (l.y || 0), z: p.z, t0: l.t + rnd(0, l.stagger || 0), vy: (l.rise || 0) * rnd(0.7, 1.3), dur: l.dur * rnd(0.85, 1),
      r, g, b, a: 1, d: [(l.size || 0.12) * k * rnd(0.8, 1.2), l.r0 * k * rnd(0.85, 1.15), l.r1 * k * rnd(0.85, 1.15), turn * rnd(0.8, 1.2)],
      e: [(i / n) * TAU + rnd(0, 0.5), rnd(-6, 6)],
    });
  }
}

/** Streaks: 'in' drawn to the middle, 'out' thrown out, 'up' rising round the body, 'down' falling on it, 'side' swept round. */
function streaks(p, l, k) {
  const n = count(l), reach = (l.reach || 1.5) * k, y0 = p.y + (l.y || 0);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i), a = (i / n) * TAU + rnd(0, 0.6), c = Math.cos(a), s = Math.sin(a);
    const dur = l.dur * rnd(0.85, 1.1), t0 = l.t + rnd(0, l.stagger || 0.04), d = [(l.width || 0.05) * rnd(0.8, 1.2), (l.len || 0.6) * k * rnd(0.8, 1.2)];
    let rec;
    if (l.mode === 'in' || l.mode === 'out') {
      const up = rnd(-0.25, 0.75), h = Math.sqrt(1 - up * up), dx = c * h, dy = up, dz = s * h, v = reach * 2 / dur;
      rec = l.mode === 'in'
        ? { x: p.x + dx * reach, y: y0 + dy * reach * 0.6, z: p.z + dz * reach, vx: -dx * v, vy: -dy * v * 0.6, vz: -dz * v }
        : { x: p.x + dx * 0.2, y: y0 + dy * 0.2, z: p.z + dz * 0.2, vx: dx * v, vy: dy * v * 0.6, vz: dz * v };
      rec.e = [0, 0, 1];
    } else if (l.mode === 'up') {
      const rr = reach * rnd(0.5, 1);
      rec = { x: p.x + c * rr, y: y0, z: p.z + s * rr, vx: 0, vy: rnd(3.2, 4.6) * k, vz: 0, e: [0, 0, 1] };
    } else if (l.mode === 'down') {
      const rr = reach * rnd(0.2, 1);
      rec = { x: p.x + c * rr, y: y0 + rnd(0, 0.6), z: p.z + s * rr, vx: 0, vy: -rnd(2.5, 3.5), vz: 0, e: [3, p.y + 0.05, 0] };
    } else { // side: swept round the middle
      const rr = reach * rnd(0.25, 0.5), v = reach * 2 / dur;
      rec = { x: p.x + c * rr, y: y0 + rnd(-0.3, 0.4), z: p.z + s * rr, vx: -s * v, vy: 0, vz: c * v, e: [0, 0, 1] };
    }
    spawnParticle('streak', { ...rec, t0, dur, r, g, b, a: 1, d });
  }
}

/** A travel's body: pieces flying from → to together (stretched along the flight); `rock`: lobbed and bouncing. */
function body(ctx, l, k) {
  const { from, to } = ctx, fly = ctx.fly, n = l.rock ? l.n : count(l);
  const dx = to.x - from.x, dz = to.z - from.z, dist = Math.hypot(dx, dz) || 1, px = -dz / dist, pz = dx / dist;
  for (let i = 0; i < n; i++) {
    const [r, g, b] = colorOf(l, i), off = (l.side || 0) + rnd(-1, 1) * (l.spread || 0), up = rnd(-1, 1) * (l.spread || 0);
    const x = from.x + px * off, z = from.z + pz * off, y = from.y + (l.y || 0.9) + up, lag = i * 0.03;
    if (l.rock) {
      const G = 14, T = fly, vy = (0.02 - y + 0.5 * G * T * T) / T;
      spawnParticle('chip', { x, y, z, t0: lag, vx: dx / T, vy, vz: dz / T, dur: T + 0.45, r, g, b, a: 1, d: [l.width * rnd(0.7, 1.2), rnd(-8, 8), rnd(0, 3), rnd(0, 3)], e: [G, 0, 0, rnd(0, 3)] });
    } else {
      spawnParticle('streak', { x, y, z, t0: lag, vx: dx / fly, vy: (to.y - from.y) / fly, vz: dz / fly, dur: fly * 1.1, r, g, b, a: 1, d: [l.width * rnd(0.8, 1.15), l.len * rnd(0.8, 1.1)], e: [0, -50, 0] });
    }
  }
}

/** A travel's trail: pieces left along the path as the body passes (each starts when the body is there). */
function trail(ctx, l, k) {
  const { from, to } = ctx, fly = ctx.fly, n = count(l);
  for (let i = 0; i < n; i++) {
    const u = (i + rnd(0.2, 0.8)) / n, t0 = u * fly;
    const p = { x: from.x + (to.x - from.x) * u + rnd(-0.12, 0.12), y: from.y + (to.y - from.y) * u, z: from.z + (to.z - from.z) * u + rnd(-0.12, 0.12) };
    const one = { ...l, n: 1, t: t0, dur: l.life, y: (l.y || 0.9) + rnd(-0.12, 0.12) };
    if (l.piece === 'puff') puffs(p, { ...one, spread: 0.25, rise: 0.4, mode: 'out', colors: [l.colors[i % l.colors.length]] }, k, ctx);
    else if (l.piece === 'spark' || l.piece === 'sparkGlow') sparks(p, { ...one, colors: [l.colors[i % l.colors.length]], speed: 0.7, up: 1, glow: l.piece === 'sparkGlow' ? 0.5 : 0 }, k);
    else if (l.piece === 'chip') chips(p, { ...one, colors: [l.colors[i % l.colors.length]], speed: 0.5, up: 0.6, grav: 2.5, sway: 2 }, k);
    else if (l.piece === 'swirl') swirl(p, { ...one, colors: [l.colors[i % l.colors.length]], r0: 0.2, r1: 0.5, turn: 9, rise: 0.4 }, k);
    else if (l.piece === 'streak') streaks(p, { ...one, colors: [l.colors[i % l.colors.length]], mode: 'out', width: l.size, len: 0.35, reach: 0.5 }, k);
  }
}

/* ── Films, splash, stars (from medium quality up; low draws only the pools) ── */

function film(p, l, k, ctx, h) {
  if (level() === 'low') return;
  const el = SKILL_EL[ctx.el] || 'wind', follow = l.at === 'model' ? ctx.g : null;
  const list = l.id === 'impact' ? impactPlan(el).films.map(f => ({ ...f, scale: (f.scale || 1) * l.scale })) : [l];
  for (const f of list) {
    const fx = l.id === 'impact' ? filmOptions(f, el) : (l.pal ? { palette: RAMP[LOOK[ctx.el].film] } : null);
    const e = pixelFx(f.id, p.x, p.y + (f.y || 0), p.z, { fx, scale: (f.scale || 1) * k, span: f.span || null, follow, loop: l.hold ? true : null, lean: FILM_LEAN });
    if (e && l.hold) h.timers.push({ at: h.t + l.hold, fn: () => e.stop() });
  }
}

/**
 * The blow at low quality: the shared blow pool builds each splash's facets on the CPU when it starts (a few ms on an
 * old tablet), so low draws it from the particle pools instead: rays thrown out and a few lumps in the splash's tones.
 */
function lowSplash(p, l, ctx, ramps) {
  const outer = ramps ? ramps.outer : [0xff9440, 0xe8622a], mid = ramps ? ramps.mid : [0xffe27a, 0xffc02e], s = l.size / 0.75;
  const y = (l.y || 0.8) * ctx.k;
  streaks(p, { t: 0, dur: 0.26, n: l.big ? 7 : 5, keep: true, colors: [mid[0], outer[0], outer[1]], mode: 'out', width: 0.11 * s, len: 0.5 * s, reach: 1.1 * s, y }, ctx.k);
  sparks(p, { t: 0, dur: 0.4, n: 3, keep: true, colors: [outer[0], mid[1]], speed: 2.2 * s, up: 2.2, size: 1.3 * s, glow: 0, y }, ctx.k);
}

/* ── One effect ───────────────────────────────────────────────────── */

const where = (ctx, at) => {
  if (at === 'caster') return ctx.from;
  if (at === 'target') return ctx.to;
  if (at === 'model' && ctx.g) return P(ctx.g.position);
  return ctx.to;
};

/** Draw a list of layers from now (each starts `l.t` s later: the pools take the delay, the rest waits on a timer). */
function draw(list, ctx, h) {
  const k = ctx.k;
  for (const l of list) {
    const p = where(ctx, l.at);
    switch (l.k) {
      case 'ring': ring(p, l, k); break;
      case 'puffs': puffs(p, l, k, ctx); break;
      case 'sparks': sparks(p, l, k); break;
      case 'chips': chips(p, l, k); break;
      case 'swirl': swirl(p, l, k); break;
      case 'streaks': streaks(p, l, k); break;
      case 'body': body(ctx, l, k); break;
      case 'trail': trail(ctx, l, k); break;
      // the rest waits for its time on the ticker (they cannot be told to start later)
      case 'splash': case 'film': case 'stars':
        if (l.t > 0) h.timers.push({ at: h.t + l.t, fn: () => drawNow(l, ctx, h) }); else drawNow(l, ctx, h);
        break;
      case 'emit':
        for (let t = l.t || 0; t <= (l.t || 0) + l.sec + 1e-6; t += l.every) h.timers.push({ at: h.t + t, fn: () => draw(l.layers, ctx, h) });
        break;
      default: break;
    }
  }
}
function drawNow(l, ctx, h) {
  const p = where(ctx, l.at);
  if (l.k === 'splash') {
    const look = LOOK[ctx.el], ramps = l.ordinary || !look ? null : look.ramps;
    if (level() === 'low' || l.lite) lowSplash(p, l, ctx, ramps);
    else fxImpact(p.x, p.y + (l.y || 0.8) * ctx.k, p.z, { dir: ctx.dir, size: l.size * ctx.k, big: !!l.big, ramps });
  } else if (l.k === 'film') film(p, l, ctx.k, ctx, h);
  else if (l.k === 'stars') {
    if (ctx.g && ctx.model && ctx.model.g) fxStars(ctx.model, l.sec, 1.3 * ctx.k + 0.4);
    else if (level() !== 'low') pixelFx('stunned', p.x, p.y + 1, p.z, { scale: ctx.k, lean: FILM_LEAN });
  }
}

export function playVfx(name, o = {}) {
  const t0 = performance.now();
  const v = parseVfx(name), list = v && vfxLayers(v.name);
  if (!list || !getWorld()) return null;
  const g = gOf(o.model);
  const mp = g ? P(g.position) : null;
  const at = o.at ? P(o.at) : null;
  const from = o.from ? P(o.from) : mp || at || { x: 0, y: 0, z: 0 };
  const to = o.to ? P(o.to) : at || mp || from;
  let dx = o.dir ? o.dir.x : to.x - from.x, dz = o.dir ? o.dir.z : to.z - from.z;
  const dn = Math.hypot(dx, dz);
  if (dn < 1e-4) { dx = 1; dz = 0; } else { dx /= dn; dz /= dn; }
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const ctx = {
    el: v.el || 'hoa', from, to, g, model: o.model && o.model.g ? o.model : null, dir: { x: dx, z: dz },
    k: Math.max(0.3, Math.min(3, +o.scale || 1)), fly: travelSec(dist, v.tier || 2),
  };
  const h = {
    name: v.name, t: 0, timers: [], sec: Math.min(MAX_SEC, vfxSec(v.name, dist)), dead: false,
    stop() { h.dead = true; h.timers.length = 0; const i = live.indexOf(h); if (i >= 0) live.splice(i, 1); },
    get done() { return h.dead || (h.t >= h.sec && !h.timers.length); },
  };
  draw(list, ctx, h);
  live.push(h);
  costMs += performance.now() - t0;
  return h;
}

addFxTicker({
  busy: () => live.length > 0,
  update(dt) {
    if (!live.length) return;
    const t0 = performance.now(), d = Math.min(0.1, Math.max(0, dt || 0));
    for (let i = live.length - 1; i >= 0; i--) {
      const h = live[i];
      h.t += d;
      for (let j = h.timers.length - 1; j >= 0; j--) {
        const tm = h.timers[j];
        if (h.t >= tm.at) { h.timers.splice(j, 1); tm.fn(); }
      }
      if (h.t >= h.sec && !h.timers.length) { h.dead = true; live.splice(i, 1); }
    }
    costMs += performance.now() - t0;
  },
  clear() { for (const h of live) h.dead = true; live.length = 0; },
});

/** Every pixel film a code name can play (preloadVfx loads them). */
export function vfxFilmIds() {
  const ids = new Set(['stunned']);
  const walk = list => { for (const l of list) { if (l.k === 'emit') walk(l.layers); if (l.k === 'film') { if (l.id === 'impact') for (const el of Object.values(SKILL_EL)) for (const f of impactPlan(el).films) ids.add(f.id); else ids.add(l.id); } } };
  for (const n of VFX_NAMES) walk(vfxLayers(n));
  return [...ids];
}
/**
 * Load the pixel films the names use and bake them ahead, off the frame (pixel-fx warmPixelFxSoon), each with the
 * options it plays with: a film baked on its first play stalls that frame (tens of ms on an old tablet).
 */
export async function preloadVfx() {
  await loadPixelFx(vfxFilmIds());
  const want = [{ id: 'stunned' }];
  const walk = (list, el) => {
    for (const l of list) {
      if (l.k === 'emit') walk(l.layers, el);
      if (l.k === 'film' && l.id !== 'impact') want.push({ id: l.id, fx: l.pal ? { palette: RAMP[LOOK[el].film] } : null, span: null });
    }
  };
  for (const n of VFX_NAMES) walk(vfxLayers(n), parseVfx(n).el || 'hoa');
  warmPixelFxSoon(want);
}

/** Effects playing and the pieces each pool draws now (the lab). */
export function vfxStats() { return { live: live.length, pieces: gpStats() }; }
/** Milliseconds this module spent (starting effects, stepping their timers) since the last call. */
export function vfxCost() { const ms = costMs; costMs = 0; return ms; }
