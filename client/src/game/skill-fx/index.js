/**
 * Skill effects: the ONE library every mode plays (arena, cloud race, later raid and events). A skill's `vfx` is a
 * recipe drawn in its element at its tier:
 *
 *   playSkillFx({ recipe, element, tier, from, to, dir, r, len, sec, follow, creature, onHit })   (onHit(element, at): at the frame the hit lands)
 *       → { update(dt), dispose(), done }
 *   impact(element, at, size)     the hit of an element where it lands (projectile plays it on arrival)
 *   cast(element, at)             a short charge at the caster (≈ 0.5 s)
 *   statusFx(model, kind, sec)    a library loop over a model for a status (STATUS: burn, freeze, shock, stun…)
 *   preloadSkillFx()              load every library effect the recipes use (a mode with skills starting)
 *   warmSkillFx(list)             … and bake the films of [{ recipe, element }] before their first blow
 *   skillFxStats()                { live, pieces, stage } (the lab)
 *
 * from / to are {x, y, z} (y = the ground there); dir {x, z} (default from → to; else the followed model's facing);
 * r a radius and len a length (m); sec how long a lasting recipe runs (zone, orbit, snare, tornado, dash, surf,
 * wall; one-shots ≤ 1.5 s); follow a model ({ g } or an Object3D) the effect rides with (dash, orbit, snare,
 * surf); creature a model a summon pops in. A recipe outside RECIPES plays `flash`, an unknown element `wind`.
 *
 * Most of what shows is the pixelfx library (vendor/pixelfx) baked into toon-block films and played by
 * game/pixel-fx.js (one draw call for every film); the world-space parts are 3D pieces (world3d.js) in the shared
 * stage (stage.js: one InstancedMesh per shape). Which is which, per recipe and element: skill-fx-rules.js PLAN.
 * Effects step themselves every frame from fx.js updateFx (a ticker) and all go with clearFx (room reset), so the
 * handle's `update` does nothing; `dispose()` ends one early (its pieces shrink away).
 */
import * as THREE from 'three';
import { getEngine } from '../state.js';
import { Settings } from '../settings.js';
import { addFxTicker } from '../fx.js';
import { pixelFx, pixelFxOn, loadPixelFx, warmPixelFxSoon, pixelFxReady } from '../pixel-fx.js';
import { DEFAULT_MPP, aimFrame } from '../pixel-fx-rules.js';
import { spawnPiece, releaseTag, stageStats } from './stage.js';
import { part } from './world3d.js';
import {
  RECIPES, elementOf, planOf, impactPlan, castPlan, filmOptions, allFilmIds, tierOf, tierScale, tierCount, skillBudget,
  recipeSec, flightSec, throwAt, screenDir, TONE, STATUS, ONE_SHOT_SEC,
} from './skill-fx-rules.js';

export { RECIPES, ELEMENTS, STATUS } from './skill-fx-rules.js';

const live = [];
const quality = () => {
  const q = Settings.get('quality');
  return q === 'low' || q === 'medium' ? q : 'high';
};
const calm = () => !!Settings.get('reduceMotion');
const P = o => ({ x: (o && o.x) || 0, y: (o && o.y) || 0, z: (o && o.z) || 0 });
const gOf = m => (m ? (m.isObject3D ? m : m.g || null) : null);

/** Recipes centred on the caster (the rest: on the target point). */
const AT_FROM = new Set(['ring', 'flash', 'cone', 'orbit', 'slash', 'dash']);
/** Default radius of a recipe (m, before the tier). */
const RADIUS = { ring: 3, zone: 2.4, orbit: 1.5, snare: 1, flash: 2.5, tornado: 1.5, summon: 1.4, surf: 1.8, strike: 1.6 };
/** How long a falling film takes to come down. */
const FALL_SEC = 0.42;
/**
 * How far the library's upright sheets lean back towards the camera (pixel-fx `lean`): the game cameras look down
 * steeply (zoo / arena ortho, the cloud race's chase from 9 m up), where an upright sheet reads thin.
 */
export const FILM_LEAN = 0.6;

const _r = new THREE.Vector3(), _u = new THREE.Vector3();
function camAxes() {
  const eng = getEngine();
  _r.set(1, 0, 0); _u.set(0, 1, 0);
  if (eng && eng.camera) { _r.setFromMatrixColumn(eng.camera.matrixWorld, 0); _u.setFromMatrixColumn(eng.camera.matrixWorld, 1); }
  return { right: _r, up: _u };
}
function piecesLive() {
  let n = 0;
  for (const h of live) n += h.tag.live;
  return n;
}

/* ── One effect: its handle and its context ───────────────────────── */

function makeHandle(total) {
  const h = {
    tag: { live: 0 }, t: 0, total, timers: [], movers: [], parts: [], films: [], kids: [], onStep: null, onEnd: null,
    dead: false, finished: false,
    update() { /* stepped by the fx ticker (fx.js updateFx) */ },
    dispose() {
      if (h.dead) return;
      h.dead = true;
      for (const e of h.films) e.stop();
      for (const k of h.kids) k.dispose();
      if (h.onEnd) { h.onEnd(); h.onEnd = null; }
      releaseTag(h.tag, 0.2);
      const i = live.indexOf(h);
      if (i >= 0) live.splice(i, 1);
    },
    get done() { return h.dead || h.finished; },
  };
  return h;
}

/**
 * What world3d.js parts and the film layers measure from: points, direction, sizes, clocks, `spawn` (a stage piece
 * under the skill budget and this effect's tag) and `later` (a timer on the effect's clock).
 */
function makeCtx(o, recipe, el, h) {
  const tier = tierOf(o.tier), ts = o.size || tierScale(tier);
  const followG = gOf(o.follow);
  const from = P(o.from || (followG ? followG.position : null));
  const to = o.to ? P(o.to) : { ...from };
  let dx = o.dir ? o.dir.x : to.x - from.x, dz = o.dir ? o.dir.z : to.z - from.z;
  if (Math.hypot(dx, dz) < 1e-4 && followG) { const a = followG.rotation.y; dx = Math.sin(a); dz = Math.cos(a); }
  if (Math.hypot(dx, dz) < 1e-4) { dx = 1; dz = 0; }
  const dn = Math.hypot(dx, dz);
  const dir = { x: dx / dn, z: dz / dn };
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  // A projectile given `follow` rides that anchor for `sec` (a shot the caller moves: Đua Mây's stones on the
  // road); it lands where the caller says (impact()), so it has no impact of its own
  const riding = recipe === 'projectile' && !!followG;
  const sec = riding ? Math.max(0.2, Math.min(12, +o.sec || ONE_SHOT_SEC)) : recipeSec(recipe, o.sec);
  const q = quality(), rm = calm(), budget = skillBudget(q);
  const followPos = () => (followG ? followG.position : null);
  const flight = riding ? sec : flightSec(dist);
  // The ridden anchor's way (+z turned by rotation.y, as above): a riding body points along it
  const rideDir = () => { const a = followG.rotation.y; return { x: Math.sin(a), z: Math.cos(a) }; };
  return {
    recipe, el, tier, ts, from, to, dir, followG, sec, flight, riding, tone: TONE[el], opts: o,
    len: o.len || (dist > 0.5 ? dist : 6 * ts),
    r: o.r || (RADIUS[recipe] || 1.5) * ts,
    ground: AT_FROM.has(recipe) ? from.y : to.y,
    heading: Math.atan2(dir.z, dir.x),
    center: () => (AT_FROM.has(recipe) ? (followPos() || from) : to),
    target: () => followPos() || (recipe === 'orbit' ? from : to),
    /** Where a moving effect is at t: the thrown thing, the tornado / wave running from → to, the followed model. */
    pos(t) {
      if (riding) { const fp = followG.position, d = rideDir(), k = (t - h.t) * 6; return { x: fp.x + d.x * k, y: fp.y, z: fp.z + d.z * k }; }
      if (recipe === 'projectile') { const p = throwAt(from, to, Math.min(1, t / flight), 0.6); return { x: p.x, y: p.y + 1.0, z: p.z }; }
      const fp = followPos();
      if (fp) return { x: fp.x, y: fp.y + 0.8, z: fp.z };
      const k = Math.min(1, t / sec);
      return { x: from.x + (to.x - from.x) * k, y: from.y + 0.8, z: from.z + (to.z - from.z) * k };
    },
    back: () => ({ x: -dir.x, z: -dir.z }),
    wallWidth: () => o.len || (recipe === 'surf' ? 2 * (o.r || 1.8 * ts) : 4.2 * ts),
    count: base => tierCount(base, tier, q, rm),
    later: (delay, fn) => { h.timers.push({ at: h.t + delay, fn }); },
    spawn: (kind, opts) => (h.dead || piecesLive() >= budget ? null : spawnPiece(kind, { ...opts, tag: h.tag })),
  };
}

/** The screen turn of a film flying along the effect's direction (or straight down for a fall). */
function aimOf(layer, ctx, down) {
  if (!layer.aim) return null;
  const { right, up } = camAxes();
  const s = down ? { u: 0, v: -1 } : screenDir({ x: ctx.dir.x, y: 0, z: ctx.dir.z }, right, up);
  if (layer.aim === 'flip') return { angle: 0, flip: s.u < 0 };
  return aimFrame(s.u, s.v);
}

/** Start one film layer of an effect (several films for spots and walls). */
function startFilm(layer, ctx, h) {
  if (layer.tier && ctx.tier < layer.tier) return;
  const opts = { ...(filmOptions(layer, ctx.el) || {}) };
  const down = layer.at === 'fall';
  const aim = aimOf(layer, ctx, down);
  if (aim) { if (aim.angle) opts.angle = aim.angle; if (aim.flip) opts.flip = true; }
  const fx = Object.keys(opts).length ? opts : null;
  const scale = layer.rpx ? ctx.r / (layer.rpx * DEFAULT_MPP) : (layer.scale || 1) * ctx.ts;
  const y = layer.y || 0;
  const hold = layer.hold === 'sec' ? ctx.sec : layer.hold || 0;
  const play = (x, yy, z, follow) => {
    const e = pixelFx(layer.id, x, yy, z, { fx, scale, span: layer.span || null, speed: layer.speed || null, follow, loop: hold ? true : null, lean: FILM_LEAN });
    if (e) h.films.push(e);
    return e;
  };
  if (layer.at === 'move' || down) {
    const anchor = new THREE.Object3D();
    const p0 = down ? { x: ctx.to.x, y: ctx.ground + 9, z: ctx.to.z } : ctx.pos(0);
    anchor.position.set(p0.x, p0.y + y, p0.z);
    const e = play(p0.x, p0.y + y, p0.z, anchor);
    if (!e) return;
    const t0 = h.t;
    const end = down ? FALL_SEC : ctx.recipe === 'projectile' ? ctx.flight : (hold || ctx.sec);
    h.movers.push(t => {
      const tt = t - t0;
      if (down) { const k = Math.min(1, tt / FALL_SEC); anchor.position.set(ctx.to.x, ctx.ground + 0.3 + 8.7 * (1 - k * k), ctx.to.z); }
      else { const p = ctx.pos(tt); anchor.position.set(p.x, p.y + y, p.z); }
      if (tt >= end) e.stop();
    });
    return;
  }
  const mine = [];
  if (layer.at === 'spots' || layer.at === 'wall') {
    const c = ctx.center(), pts = [];
    if (layer.at === 'spots') {
      const n = Math.min(3, 1 + ctx.tier);
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + 0.4; pts.push({ x: c.x + Math.cos(a) * ctx.r * 0.5, z: c.z + Math.sin(a) * ctx.r * 0.5 }); }
    } else {
      const w = ctx.wallWidth();
      for (const u of [-0.33, 0, 0.33]) pts.push({ x: c.x - ctx.dir.z * u * w, z: c.z + ctx.dir.x * u * w });
    }
    for (const p of pts) { const e = play(p.x, ctx.ground + y, p.z, null); if (e) mine.push(e); }
  } else if ((layer.at === 'target' || layer.at === 'follow') && ctx.followG) {
    const p = ctx.followG.position;
    const e = play(p.x, p.y + y, p.z, ctx.followG);
    if (e) mine.push(e);
  } else if (layer.at === 'front') {
    const f = ctx.followG ? ctx.followG.position : ctx.from, d = 1.7 * ctx.ts;
    const e = play(f.x + ctx.dir.x * d, ctx.from.y + y, f.z + ctx.dir.z * d, null);
    if (e) mine.push(e);
  } else {
    const c = layer.at === 'from' ? ctx.from : ctx.to;
    const e = play(c.x, c.y + y, c.z, null);
    if (e) mine.push(e);
  }
  if (hold) h.timers.push({ at: h.t + hold, fn: () => { for (const e of mine) e.stop(); } });
}

function startPlan(plan, ctx, h) {
  for (const layer of plan.films || []) {
    const go = () => { if (!h.dead) startFilm(layer, ctx, h); };
    if (layer.t) h.timers.push({ at: layer.t, fn: go }); else go();
  }
  for (const name of plan.w3d || []) {
    const u = part(name, ctx);
    if (u) h.parts.push(u);
  }
  live.push(h);
  return h;
}

function step(h, dt) {
  h.t += dt;
  for (let i = h.timers.length - 1; i >= 0; i--) {
    const tm = h.timers[i];
    if (h.t >= tm.at) { h.timers.splice(i, 1); tm.fn(); }
  }
  for (const m of h.movers) m(h.t);
  for (const u of h.parts) u.update(h.t, dt);
  if (h.onStep) h.onStep(h.t);
  if (h.t >= h.total && !h.timers.length) {
    h.finished = true;
    if (h.onEnd) { h.onEnd(); h.onEnd = null; }
    const i = live.indexOf(h);
    if (i >= 0) live.splice(i, 1);
  }
}

addFxTicker({
  busy: () => live.length > 0,
  update(dt) { const d = Math.min(0.05, Math.max(0, dt || 0)); for (const h of [...live]) if (!h.dead) step(h, d); },
  clear() {
    for (const h of live) { h.dead = true; if (h.onEnd) { h.onEnd(); h.onEnd = null; } }
    live.length = 0;
  },
});

/* ── The API ──────────────────────────────────────────────────────── */

export function playSkillFx(o = {}) {
  const recipe = RECIPES.includes(o.recipe) ? o.recipe : 'flash';
  const el = elementOf(o.element);
  const plan = planOf(recipe, el);
  const h = makeHandle(0);
  const ctx = makeCtx(o, recipe, el, h);
  h.total = recipe === 'projectile' ? ctx.flight + 0.05 : Math.max(ctx.sec, 0.3);
  const g = plan.pop ? gOf(o.creature) : null;
  if (g) {
    const s0 = g.scale.clone();
    g.scale.setScalar(0.001);
    h.onStep = t => {
      const k = Math.min(1, Math.max(0, (t - 0.12) / 0.34));
      const b = k >= 1 ? 1 : Math.max(0.001, 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2));
      g.scale.set(s0.x * b, s0.y * b, s0.z * b);
    };
    h.onEnd = () => g.scale.copy(s0);
  }
  startPlan(plan, ctx, h);
  if ((plan.impact && !ctx.riding) || plan.hit !== undefined) {
    const at = { ...ctx.to }, when = plan.impact ? ctx.flight : plan.hit;
    h.timers.push({ at: when, fn: () => {
      if (h.dead) return;
      if (o.onHit) o.onHit(el, at); // the picture of the hit is here: the caller's sound / kick (a library never plays a sound itself: two callers already do)
      h.kids.push(impact(el, at, ctx.ts * (plan.impact ? 1 : 1.25)));
      for (const name of plan.late || []) { const u = part(name, ctx); if (u) h.parts.push(u); }
    } });
  }
  return h;
}

/** An element's hit where it lands. size ~1 (a normal hit) … 1.5 (a big one). */
export function impact(element, at, size = 1) {
  const el = elementOf(element);
  const p = P(at);
  const k = Math.max(0.5, Math.min(2, +size || 1));
  const h = makeHandle(ONE_SHOT_SEC);
  const ctx = makeCtx({ from: p, to: p, tier: 2, size: k, r: 1.6 * k }, 'flash', el, h);
  const plan = impactPlan(el);
  return startPlan({ films: plan.films.map(f => ({ ...f, at: 'from' })), w3d: plan.w3d }, ctx, h);
}

/** A short charge at the caster (≈ 0.5 s): a recoloured library loop and a ground ring. */
export function cast(element, at) {
  const el = elementOf(element);
  const p = P(at);
  const h = makeHandle(0.5);
  const ctx = makeCtx({ from: p, to: p, tier: 2, r: 1.3 }, 'flash', el, h);
  const plan = castPlan(el);
  return startPlan({ films: plan.films.map(f => ({ ...f, at: 'from' })), w3d: plan.w3d }, ctx, h);
}

/** A status loop over a model for sec (STATUS: burn, freeze, shock, stun, slow, blind, poison, haste, shield…). */
export function statusFx(model, kind, sec = 2, height = 1.9) {
  if (kind === 'shield') return shieldFx(model, sec);
  const id = STATUS[kind];
  if (!id || !model) return null;
  if (!pixelFxReady(id)) { loadPixelFx([id]).catch(() => {}); return null; }
  return pixelFxOn(model, id, sec, height);
}

/**
 * A shield over a body (rider + mount): a translucent toon dome that hugs the model and follows it every frame (the
 * stage pieces step after the game's pose, so it never trails), a soft pulse, a pop when it ends. `.pop()` is its
 * block: a flash and burst, then it is gone. size { len, wid, hgt }: metres of the dome (default: a ridden Linh Thú).
 */
export function shieldFx(model, sec = 8, size = null) {
  if (!model || !model.g) return null;
  const h = makeHandle(Math.max(0.3, sec));
  const ctx = makeCtx({ follow: model.g, tier: 2, sec, size: 1, r: 1.5 }, 'snare', 'kim', h);
  ctx.opts = { ...ctx.opts, model, dome: size || {} };
  h.pop = () => { if (!h.dead && h.dome) h.dome.pop(); };
  const u = part('shieldDome', ctx);
  if (u) { h.parts.push(u); h.dome = u; }
  live.push(h);
  return h;
}

/** Load every library effect the recipes use (each its own chunk). Call when a mode with skills starts. */
export function preloadSkillFx() {
  return loadPixelFx(allFilmIds());
}

/**
 * Bake the films of these effects ahead ([{ recipe, element }]), a slice at a time between frames, so neither this
 * (a lobby opening) nor their first play stalls a frame. Films turned along the path bake when first played (their
 * turn depends on the camera).
 */
export async function warmSkillFx(list = []) {
  await preloadSkillFx();
  const want = [], els = new Set();
  for (const { recipe, element } of list) {
    const el = elementOf(element);
    const plan = planOf(recipe, el);
    for (const f of plan.films) if (!f.aim) want.push({ id: f.id, fx: filmOptions(f, el), span: f.span || null });
    els.add(el);
  }
  // every element's landing (impact(): a plan's own impact, and a mode's hits where a shot lands or blows up)
  for (const el of els) for (const f of impactPlan(el).films) want.push({ id: f.id, fx: filmOptions(f, el), span: f.span || null });
  warmPixelFxSoon(want);
}

/** Effects playing, stage pieces they hold, the stage's pieces and meshes (the lab's counter). */
export function skillFxStats() {
  return { live: live.length, pieces: piecesLive(), stage: stageStats() };
}
