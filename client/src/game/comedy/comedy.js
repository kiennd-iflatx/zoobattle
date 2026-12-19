/**
 * Comedy library (client only): short, silly, network-ready gags on the zoo's own models.
 *
 *   Comedy.slap(attacker, victim, opts)        an animal (or a person) slaps a player: wind-up, BỐP!, a red
 *                                               print, coins out of the pocket, a dizzy spin, birds, back up
 *   Comedy.punish(type, player, opts) → handle  a looping Án Phạt scene (cage, sweep, tickle, smack, tomato,
 *                                               dance) until handle.stop() (then the release stagger + TRUY NÃ)
 *   Comedy.gag(type, player, opts)              a thief's failure: drop, goose, net, trampoline, fan
 *   Comedy.release(player, opts)                the shared staggering way out
 *   Comedy.play(descriptor, env)                the same from a serializable descriptor (comedy-rules.js)
 *
 * Each gag is a Scene: a timeline in real seconds (Comedy.timeScale slows them all), props it builds
 * and frees, actors it owns (the executioner animal, passers-by), and poses it layers on models it does
 * not own (comedy-rig.js: one-frame layer, the game's own pose stays the base). Frame order:
 * comedyFrameStart() before the game poses its models, updateComedy(dt) after (multiplayer.js after
 * the remote smoothing; the lab page the same). opts common to all: { seed, words (false: no comic
 * words), quiet (no sound), commit (false: a gag that moves the victim puts it back), t (start this
 * far in: late joiners), onEnd }.
 */
import * as THREE from 'three';
import { getWorld } from '../state.js';
import { Sound } from '../../audio/sound.js';
import { t as tr, hasText } from '../../i18n.js';
import { sfxText } from '../../ui/sfx-text.js';
import { fxImpact, fxStars, fxPuffs, fxRing, fxSparks } from '../fx.js';
import { AnimalAI, PersonAI } from '../ai.js';
import { animalModel } from '../mounts.js';
import { personModel, randomLook } from '../world.js';
import { slapBeats, slapKindOf, SLAP_WORD, spinAngle, wobble, ease, pulse, clamp01, crossed, rng, lerp, TAU, normalize, startOffset, coinCount } from './comedy-rules.js';
import { beginLayer, endLayer, layered, posePerson, poseBeast, needHead, put, bump, headOf } from './comedy-rig.js';
import { dizzyBirds, printOn, updateComedyFx, comedyFxBusy, clearComedyFx, coinSpill, fxBudget } from './comedy-fx.js';
import { dropProp } from './comedy-props.js';
import { emitCoins, defaultCoinEmitter } from './coin-hook.js';

defaultCoinEmitter((x, y, z, amount, o) => coinSpill(x, y, z, coinCount(amount, fxBudget().coins), o.dir));

const scenes = new Set();
const commits = [];
const busyOf = new Map(); // model → scene (one gag per model at a time)
export const Comedy = { timeScale: 1 };

/* ── Scene ────────────────────────────────────────────────────── */
/**
 * A scene: spec { name, victim, x, z, h, loop?, total?, opts, step(s, t, t0, dt), end?(s) }.
 * s.root is a group at (x, z) turned h (props in local coordinates, +x ahead); s.beast / s.person
 * make owned actors posed every frame; s.local(lx, lz) gives world coordinates.
 */
export function makeScene(spec) {
  const w = getWorld();
  if (!w) return null;
  const o = spec.opts || {};
  if (spec.victim) { const old = busyOf.get(spec.victim); if (old) old.finish(true); }
  const root = new THREE.Group();
  root.position.set(spec.x || 0, 0, spec.z || 0);
  root.rotation.y = spec.h || 0;
  w.dynamicRoot.add(root);
  const s = {
    ...spec, opts: o, t: o.t || 0, root, props: [], beasts: [], people: [], done: false, stopping: -1, w: 1,
    /** Where a camera that wants to frame the gag looks (app.viewFocus for the local victim): closer = zoom factor. */
    focus: spec.focus || { x: spec.x || 0, y: 1, z: spec.z || 0, closer: 1.4 },
    rnd: rng(o.seed || Math.floor(Math.random() * 1e9)),
    local(lx, lz, out = { x: 0, z: 0 }) {
      const c = Math.cos(this.h || 0), sn = Math.sin(this.h || 0);
      out.x = (this.x || 0) + lx * c + lz * sn; out.z = (this.z || 0) - lx * sn + lz * c;
      return out;
    },
    own(p) { if (p) this.props.push(p); return p; },
    /** An animal of `species` owned by the scene, at local (lx, lz), facing local heading lh. */
    beast(species, lx, lz, lh = 0, scale = 1) {
      const a = animalModel(species, scale);
      if (!a) return null;
      a.lx = lx; a.lz = lz; a.lh = lh; a.vel = 0; a.y0 = 0;
      w.dynamicRoot.add(a.g);
      this.beasts.push(a);
      placeActor(this, a);
      return a;
    },
    /** A person owned by the scene (passers-by): a random look unless given. */
    person(lx, lz, lh = 0, look = null) {
      const m = Object.assign(personModel(look || randomLook()), {
        sp: { y: 0 }, r: 0.36, heading: 0, vel: 0, stride: 0, amp: 0, state: 'stand', act: null, posture: null, place: null,
        overlay: null, tempItem: null, carry: null, seat: null, groundY: 0, ph: Math.random() * 6,
      });
      m.lx = lx; m.lz = lz; m.lh = lh;
      w.dynamicRoot.add(m.g);
      this.people.push(m);
      placeActor(this, m);
      return m;
    },
    say(model, text, tone = 'sun', height) { if (o.words !== false && model) sfxText(model, hasText(text) ? tr(text) : text, tone, height); },
    sound(name, arg) { if (!o.quiet) Sound.at(name, this.x || 0, this.z || 0, arg); },
    call(species) { if (!o.quiet) Sound.animalAt(species, this.x || 0, this.z || 0); },
    /** Stop a looping scene: it plays its way out (props pop away, the release), then ends. */
    stop(release = true) { if (this.stopping < 0 && !this.done) { this.stopping = this.t; this.releaseAfter = release; } },
    finish(now = false) { if (!this.done) { this.done = true; endScene(this, now); } },
  };
  if (spec.victim) busyOf.set(spec.victim, s);
  scenes.add(s);
  return s;
}
function placeActor(s, a) {
  const p = s.local(a.lx, a.lz);
  a.g.position.x = p.x; a.g.position.z = p.z;
  a.heading = (s.h || 0) + a.lh;
  if (a.sp) a.sp.y = a.y0 || 0;
}
function endScene(s, now) {
  if (s.end) s.end(s, now);
  dropProp(s.props); s.props.length = 0;
  for (const a of [...s.beasts, ...s.people]) a.g.parent && a.g.parent.remove(a.g);
  s.beasts.length = 0; s.people.length = 0;
  dropProp(s.root);
  if (s.victim && busyOf.get(s.victim) === s) busyOf.delete(s.victim);
  if (s.commitOff && s.victim && s.opts.commit !== false) commits.push({ g: s.victim.g, dx: s.commitOff.x, dz: s.commitOff.z });
  scenes.delete(s);
  if (s.opts.onEnd) try { s.opts.onEnd(s); } catch (_) { /* the caller's problem */ }
}

/** Handle given back to callers. */
const handleOf = s => (s
  ? { stop: release => s.stop(release), finish: () => s.finish(true), get playing() { return !s.done; }, focus: () => s.focus, scene: s }
  : { stop() {}, finish() {}, playing: false, focus: () => null, scene: null });

/* ── Frame ────────────────────────────────────────────────────── */
/** Before the game's poses: put back last frame's layered values, apply moves of gags just ended. */
export function comedyFrameStart() {
  if (!layered() && !commits.length) return;
  beginLayer();
  endLayer();
  for (const c of commits) { c.g.position.x += c.dx; c.g.position.z += c.dz; }
  commits.length = 0;
}
export const comedyBusy = () => scenes.size > 0 || comedyFxBusy() || layered();
/** Is `model` in a gag now (an integration can hold the local player's input while true)? */
export const inGag = model => busyOf.has(model);

/** After the game's poses (and remote smoothing): advance every gag, pose, effects. dt in real seconds. */
export function updateComedy(dt) {
  beginLayer();
  const k = Comedy.timeScale;
  for (const s of [...scenes]) {
    const t0 = s.t, step = dt * k;
    s.t += step;
    const sdt = step;
    for (const a of s.beasts) {
      placeActor(s, a);
      AnimalAI.pose(a, sdt, s.t);
    }
    for (const m of s.people) { placeActor(s, m); PersonAI.pose(m, sdt, s.t); }
    let alive = true;
    try { alive = s.step(s, s.t, t0, sdt) !== false; } catch (e) { alive = false; if (typeof console !== 'undefined') console.error('[comedy]', s.name, e); }
    if (!alive || (s.total && !s.loop && s.t >= s.total)) s.finish();
  }
  endLayer();
  updateComedyFx(dt * Math.max(0.05, k));
}
/** Leaving a room: every gag ends at once, nothing stays. */
export function clearComedy() {
  for (const s of [...scenes]) s.finish(true);
  beginLayer(); endLayer();
  commits.length = 0;
  clearComedyFx();
}

/* ── Helpers for scenes ───────────────────────────────────────── */
const v3 = new THREE.Vector3();
/** World point of a person's face (for impacts and splats). */
export function facePoint(m, out = v3) {
  const h = headOf(m);
  m.g.updateWorldMatrix(true, false);
  out.set(0.3, h.y / (m.g.scale.y || 1), 0);
  return m.g.localToWorld(out);
}
const headingTo = (dx, dz) => Math.atan2(-dz, dx);
const _box = new THREE.Box3();
/** How far a model's nose reaches in front of its feet (m; models face +x), measured once. */
export function frontOf(a) {
  if (a._front == null) {
    const q = a.g.rotation.y, p = a.g.position.clone();
    a.g.rotation.y = 0; a.g.position.set(0, 0, 0); a.g.updateMatrixWorld(true);
    _box.setFromObject(a.g);
    a._front = Math.max(0.3, _box.max.x);
    a.g.rotation.y = q; a.g.position.copy(p); a.g.updateMatrixWorld(true);
  }
  return a._front;
}
const R = (s, a, b) => a + s.rnd() * (b - a);
export { R as rand, headingTo };

/* ── Slap ─────────────────────────────────────────────────────── */
/** Attacker poses for each slap kind: wind-up and strike (comedy-rig.js animal / person pose). */
const SLAP_POSE = {
  paw: { wind: { tip: 0.55, legs: [2.0, 0.3, 0, 0], head: 0.25, spin: -0.6, sq: -0.06 }, strike: { tip: 0.2, legs: [-0.5, 0, 0, 0], head: -0.15, spin: 0.55, sq: 0.08 } },
  trunk: { wind: { head: 0.45, trunk: 1.6, spin: -0.8, tip: 0.12 }, strike: { head: -0.25, trunk: -0.7, spin: 0.7, sq: 0.06 } },
  flipper: { wind: { wings: [2.4, 0.5], spin: -0.8, tip: 0.18, sq: -0.14, head: 0.3, lift: 0.12 }, strike: { wings: [0.3, 0], spin: 0.8, sq: 0.12, head: -0.2 } },
  tail: { wind: { spin: Math.PI * 0.8, tail: -1.4, head: 0.2, sq: -0.05 }, strike: { spin: Math.PI * 1.25, tail: 1.3, sq: 0.06 } },
  head: { wind: { head: 0.9, headX: -0.3, tip: -0.15, sq: -0.1 }, strike: { head: -1.1, headX: 0.45, tip: 0.12, sq: 0.08 } },
  hand: { wind: { arms: [0.3, 0], out: [1.9, 0.2], spin: -0.7, lean: -0.1 }, strike: { arms: [1.5, 0], out: [0.6, 0.2], spin: 0.65, lean: 0.12 } },
};
const isPerson = m => !!(m && m.arms && m.look);

/**
 * attacker: an animal model (zoo animal, a mount, an owned beast) or a person; victim: a person.
 * opts: { coins, kind (override), side (+1 / -1: which cheek), seed, words, quiet, commit, knock, onHit,
 *   fling: { x, z, water } — the blow sends the victim flying in an arc to that point (into the pen), it lands
 *   (ỊCH! / ÙM! in water), sees birds there and hops back out: all on the one-frame layer, nothing committed }.
 */
function slap(attacker, victim, opts = {}) {
  if (!attacker || !victim || !victim.g) return handleOf(null);
  const calm = fxBudget().calm, tl = slapBeats(calm);
  const person = isPerson(attacker);
  const kind = opts.kind || slapKindOf({ person, trunk: attacker.trunk, flippers: attacker.flippers, wings: attacker.wings, legs: attacker.legs, tail: attacker.tail, type: attacker.type });
  const ap = attacker.g.position, vp = victim.g.position;
  const dx0 = vp.x - ap.x, dz0 = vp.z - ap.z, d = Math.hypot(dx0, dz0) || 1;
  const dir = { x: dx0 / d, z: dz0 / d };
  const face = headingTo(dir.x, dir.z);           // attacker → victim
  const spinDir = opts.side || 1;
  // opts.knock = metres the victim is pushed away (0: spins on the spot, nothing moves, nothing is committed)
  const knock = typeof opts.knock === 'number' ? Math.max(0, opts.knock) : calm ? 0.3 : 0.75;
  needHead(victim);
  const fl = opts.fling && Number.isFinite(opts.fling.x) && Number.isFinite(opts.fling.z) ? opts.fling : null;
  const flDx = fl ? fl.x - vp.x : 0, flDz = fl ? fl.z - vp.z : 0, flD = Math.hypot(flDx, flDz);
  const flPeak = 1.4 + flD * 0.3; // the arc's height over its middle
  let hit = false;
  const s = makeScene({
    name: 'slap', victim, x: vp.x, z: vp.z, h: face, total: tl.total, opts,
    step(s, t, t0) {
      const b = tl.at(t), P = SLAP_POSE[kind];
      // the attacker turns to the victim during 'eye', then winds up, strikes, holds the follow-through, gloats
      const turnK = b.id === 'eye' ? ease.inOut(b.k) : 1;
      const want = face - (attacker.heading || 0);
      const turn = Math.atan2(Math.sin(want), Math.cos(want)) * turnK;
      let A = null;
      if (b.id === 'wind') A = scale(P.wind, ease.out(b.k));
      else if (b.id === 'hold') A = scale(P.wind, 1 + Math.sin(b.k * Math.PI) * 0.06);
      else if (b.id === 'strike') A = mix(P.wind, P.strike, ease.in(b.k));
      else if (b.id === 'stop') A = P.strike;
      else if (b.id === 'spin') A = mix(P.strike, gloat(kind, t), ease.inOut(clamp01(b.k * 1.6)));
      else if (b.id === 'dizzy' || b.id === 'up') A = scale(gloat(kind, t), b.id === 'up' ? 1 - b.k : 1);
      const L = kind === 'head' ? 0.55 : 0.3;
      const lunge = b.id === 'strike' ? L * b.k : b.id === 'stop' ? L : b.id === 'spin' ? L * (1 - ease.inOut(b.k)) : b.id === 'wind' || b.id === 'hold' ? -0.12 * ease.out(Math.min(1, b.k * 2)) : 0;
      const AP = { ...(A || {}), spin: ((A && A.spin) || 0) + turn, dx: dir.x * lunge, dz: dir.z * lunge };
      if (person) posePerson(attacker, AP); else poseBeast(attacker, AP);

      // the victim
      const V = fl ? victimFlingPose(b, t, spinDir, calm, flDx, flDz, flPeak) : victimSlapPose(b, t, spinDir, calm);
      const kb = fl ? 0 : b.id === 'spin' ? knock * ease.out(b.k) : b.id === 'dizzy' || b.id === 'up' ? knock : 0;
      V.dx = (V.dx || 0) + dir.x * kb; V.dz = (V.dz || 0) + dir.z * kb;
      posePerson(victim, V);
      if (fl && crossed(tl.start('dizzy'), t0, t)) {
        // the landing in the pen
        fxRing(fl.x, fl.z, { color: fl.water ? 0x9fd8f5 : 0xffffff, from: 0.3, to: 2.0, dur: 0.5 });
        fxPuffs(fl.x, fl.z, { count: 8, y: 0.12, spread: 1.0, color: fl.water ? 0xd8f0fb : 0xd9c3a0, rise: 0.6, dur: 0.6 });
        if (fl.water) fxSparks(fl.x, 0.3, fl.z, { count: 12, color: 0x8fd0f0, speed: 3, up: 3.2 });
        s.say(victim, fl.water ? 'play-b-fx.splash' : 'play-b-fx.thud', fl.water ? 'water' : 'roof', 2.2);
        s.sound(fl.water ? 'splash' : 'thud');
      }
      if (fl && crossed(tl.start('up'), t0, t)) s.sound('boing', { gain: 0.6 });

      // moments
      if (t0 <= 0.02 && t > 0.02) s.say(victim, 'play-b-fx.ha', 'sun', 2.4);
      if (crossed(tl.start('wind'), t0, t)) { s.sound('whoosh', { gain: 0.5 }); }
      if (crossed(tl.start('strike'), t0, t)) s.sound('whoosh');
      if (!hit && t >= tl.start('stop')) {
        hit = true;
        const f = facePoint(victim);
        fxImpact(f.x, f.y, f.z, { dir, size: 0.9, big: true });
        fxRing(vp.x, vp.z, { color: 0xffffff, from: 0.3, to: 1.5, dur: 0.45 });
        fxPuffs(vp.x, vp.z, { count: 5, y: 0.15, spread: 0.7, dir, rise: 0.4, dur: 0.5 });
        s.say(victim, opts.word || SLAP_WORD[kind], 'roof', 2.5);
        s.sound('slap'); s.sound('bonk', { gain: 0.6 });
        printOn(victim, kind === 'hand' ? 'hand' : kind, tl.total - t + 2.5, -spinDir);
        if (opts.coins > 0) emitCoins(vp.x, 1.0 * (victim.g.scale.y || 1), vp.z, opts.coins, { dir, model: victim });
        if (opts.coins > 0) s.sound('spill');
        if (opts.onHit) opts.onHit();
      }
      if (crossed(tl.start('spin'), t0, t)) s.sound('whirl');
      if (crossed(tl.start('spin'), t0, t) && fl) s.say(victim, 'play-b-fx.aaa', 'sun', 2.6);
      if (crossed(tl.start('dizzy'), t0, t)) {
        const sec = tl.beats.find(x => x.id === 'dizzy').sec + 0.3;
        dizzyBirds(victim, sec); fxStars(victim, sec, headOf(victim).top + 0.35);
        s.sound('tweet'); s.sound('dizzy');
      }
      if (crossed(tl.start('dizzy') + 0.25, t0, t) && !person) s.say(attacker, 'play-b-fx.hu', 'leaf', 2.2);
      if (crossed(tl.start('up') + 0.12, t0, t)) s.sound('pop', { gain: 0.5 });
      return true;
    },
  });
  if (s && opts.commit !== false && knock > 0) s.commitOff = { x: dir.x * knock, z: dir.z * knock };
  if (s) s.focus = fl ? { x: (vp.x + fl.x) / 2, y: 1.2, z: (vp.z + fl.z) / 2, closer: 1.1 } : { x: (ap.x + vp.x) / 2, y: 1, z: (ap.z + vp.z) / 2, closer: 1.5 };
  return handleOf(s);
}
/** The attacker after the blow: chin up, a little bounce, tail going. */
function gloat(kind, t) {
  const bob = Math.abs(Math.sin(t * 7)) * 0.06;
  if (kind === 'hand') return { arms: [0.2, 0.2], out: [0.6, 0.6], lift: bob, lean: -0.08 };
  return { head: 0.35, lift: bob, tail: Math.sin(t * 14) * 0.6, tip: 0.05 };
}
const scale = (P, k) => { const o = {}; for (const [key, v] of Object.entries(P)) o[key] = Array.isArray(v) ? v.map(x => x * k) : v * k; return o; };
const mix = (A, B, k) => {
  const o = {};
  for (const key of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const a = A[key], b = B[key];
    if (Array.isArray(a) || Array.isArray(b)) { const x = a || [], y = b || []; o[key] = Array.from({ length: Math.max(x.length, y.length) }, (_, i) => lerp(x[i] || 0, y[i] || 0, k)); }
    else o[key] = lerp(a || 0, b || 0, k);
  }
  return o;
};
export { scale as scalePose, mix as mixPoses };

/** The slapped person's pose at beat b. */
function victimSlapPose(b, t, sd, calm) {
  switch (b.id) {
    case 'eye': return { sq: -0.05 * ease.out(b.k), arms: [0.3, 0.3], out: [0.25, 0.25], head: { nod: 0.15 * b.k } };
    case 'wind': case 'hold': return { sq: 0.05, arms: [0.55, 0.55], out: [0.35, 0.35], lean: -0.06, head: { nod: 0.15, yaw: 0.25 * sd } };
    case 'strike': return { sq: 0.05, arms: [0.6, 0.6], out: [0.4, 0.4], head: { yaw: -0.4 * sd * b.k } };
    case 'stop': return { sq: -0.12, lean: -0.12, roll: 0.18 * sd, arms: [1.2, 0.9], out: [0.9, 1.3], legs: [0.3, -0.2], head: { yaw: -1.0 * sd, tilt: 0.3 * sd } };
    case 'spin': {
      const a = spinAngle(b.k, calm ? 1 : 3) * sd, hop = Math.sin(Math.min(1, b.k / 0.35) * Math.PI) * (calm ? 0.1 : 0.35);
      const fade = 1 - ease.inOut(b.k);
      return { spin: a, lift: hop, roll: 0.25 * sd * fade, lean: -0.1 * fade, arms: [1.0 * fade + 0.3, 1.0 * fade + 0.3], out: [1.3, 1.3], legs: [0.6 * fade, -0.3 * fade], legOut: [0.3 * fade, 0.1], head: { yaw: -0.5 * sd * fade, tilt: 0.3 * fade } };
    }
    case 'dizzy': {
      const wb = wobble(t, calm ? 0.06 : 0.16), lol = Math.sin(t * 4.4);
      return { roll: wb.roll, lean: wb.lean, sq: 0.04, arms: [0.25 + Math.sin(t * 5) * 0.2, 0.25 - Math.sin(t * 5) * 0.2], out: [0.55, 0.55], legs: [Math.sin(t * 6) * 0.15, -Math.sin(t * 6) * 0.15], legOut: [0.12, 0.12], head: { tilt: lol * 0.35, nod: -0.15 + Math.cos(t * 4.4) * 0.1 } };
    }
    case 'up': {
      const k = b.k, shake = k < 0.55 ? Math.sin(k * 60) * 0.5 * (1 - k / 0.55) : 0;
      return { sq: -0.08 * pulse(k, 0.6), arms: [0.2 * (1 - k), 0.2 * (1 - k)], out: [0.5 * (1 - k), 0.5 * (1 - k)], head: { yaw: shake } };
    }
  }
  return {};
}

/**
 * A slap that sends the victim flying (opts.fling): up to the blow as a plain slap, then 'spin' is the flight
 * (a high arc to the pen, cartwheeling), 'dizzy' sits in the pen with the birds, 'up' hops back over the fence.
 */
function victimFlingPose(b, t, sd, calm, dx, dz, peak) {
  if (b.id !== 'spin' && b.id !== 'dizzy' && b.id !== 'up') return victimSlapPose(b, t, sd, calm);
  if (b.id === 'spin') {
    const k = ease.inOut(b.k), arc = 4 * b.k * (1 - b.k);
    return { dx: dx * k, dz: dz * k, lift: arc * peak, spin: spinAngle(b.k, calm ? 1 : 2) * sd, roll: Math.sin(b.k * Math.PI) * (calm ? 0.4 : 1.1) * sd,
      lean: -0.2, arms: [2.6, 2.6], out: [1.4, 1.4], legs: [0.8 * Math.sin(t * 20), -0.8 * Math.sin(t * 20)], legOut: [0.4, 0.4], head: { tilt: 0.4 * sd } };
  }
  if (b.id === 'dizzy') {
    const V = victimSlapPose(b, t, sd, calm), land = Math.max(0, 1 - b.k / 0.18); // squashed flat on landing
    return { ...V, dx, dz, sq: (V.sq || 0) - 0.3 * land };
  }
  const k = ease.inOut(b.k), back = 1 - k, arc = 4 * b.k * (1 - b.k);
  return { dx: dx * back, dz: dz * back, lift: arc * Math.min(2.2, peak * 0.7), sq: -0.15 * pulse(b.k, 0.1), arms: [1.4 * arc, 1.4 * arc], out: [0.6, 0.6], legs: [0.6 * arc, 0.6 * arc] };
}

/**
 * Play a descriptor (comedy-rules.js normalize). env: { modelOf(id) → model, now (server ms) }.
 * A slap by an animal the client does not have (`species` only) brings its own, in front of the victim.
 */
function play(desc, env = {}) {
  const d = normalize(desc);
  if (!d) return handleOf(null);
  const off = startOffset(d, env.now);
  if (off.skip) return handleOf(null);
  const modelOf = env.modelOf || (() => null);
  const victim = modelOf(d.victim);
  if (!victim) return handleOf(null);
  const base = { seed: d.seed, t: off.t, coins: d.coins, x: d.x, z: d.z, h: d.h, to: d.to, hat: d.hat, species: d.species, ...(env.opts || {}) };
  if (d.kind === 'slap') {
    let by = d.by !== undefined ? modelOf(d.by) : null;
    if (!by && d.species) {
      const vp = victim.g.position, h = d.h !== undefined ? d.h : (victim.heading || 0);
      const host = makeScene({ name: 'slap-host', x: vp.x, z: vp.z, h, total: slapBeats().total + 0.4, opts: {}, step: () => true });
      if (!host) return handleOf(null);
      by = host.beast(d.species, 1.3, 0, Math.PI);
      if (!by) { host.finish(true); return handleOf(null); }
      by.lx = frontOf(by) + 0.45; // its nose just short of the victim
    }
    return slap(by, victim, base);
  }
  return handleOf(null);
}

Object.assign(Comedy, { slap, play, clear: clearComedy, busy: inGag });

/* small shared bits for the scene files */
export { fxPuffs, fxRing, fxStars, fxImpact, dizzyBirds, put, bump, posePerson, poseBeast, needHead, headOf, ease, pulse, clamp01, crossed, lerp, TAU, wobble, spinAngle, R as rnd, handleOf };
