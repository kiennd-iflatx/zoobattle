/**
 * The hatch show: an egg hatches right where it lies, and the Linh Thú steps out from there.
 *
 *   playHatch(egg, o) → { skip(), done: Promise }   `egg` is a spiritEgg() already in the world (the pen's nest egg, the newcomer's egg)
 *     o.at       { x, y, z } world spot of the egg's foot       o.size    the egg's world scale (its foot to its top is 0.92 × this)   o.grow  how much bigger it swells (1.4)
 *     o.element  the Linh Thú's element (colour of the puff)     o.beast() the animal that comes out (the pen's), polled until it exists; hidden until the pop
 *     o.out      { x, z } where it lands (default: where the egg was)    o.noBeast  no animal comes out (it waits in the yard)
 *     o.onLand(an), o.onEnd(), o.focus (an app.viewFocus held for the show), o.tapSkip (a tap anywhere ends it), o.card() (a banner shown with the beast)
 *
 * ~2.2 s: the egg wobbles harder and harder and cracks in three stages (dark seams, chips, a rising glow), is drawn tall for a breath, pops
 * (shell pieces fall, a flash and puff in the element's colour, sparkles; a rarer egg shows more: spirit-fx-rules HATCH_TIER), and the Linh Thú
 * leaps out small, lands with a squash and hops once. Timing: spirit-fx-rules.js hatchShowPose / beastOutPose (jest).
 * Graphics: fxTune() (Thấp: few pieces, no halo, no flash; reduced motion: no tilt). Plain boxes and unlit/additive basic materials, no shader
 * (so no WebGPU twin); all pieces live in one burst that goes with the show.
 */
import { makeBurst, fxParent, fxTune } from './burst.js';
import { B } from '../../engine/kit.js';
import { HATCH_TINT } from './egg.js';
import {
  elementLook, particleCount, hatchShowPose, beastOutPose, hatchTierLevel, HATCH_SHOW, BEAST_OUT_SEC, TAU, lerp, clamp01,
} from './spirit-fx-rules.js';
import { Sound } from '../../audio/sound.js';
import { onFrame } from '../frame-hooks.js';
import { getEngine } from '../state.js';
import { app } from '../player.js';
import { fxPuffs } from '../fx.js';

const rnd = (a, b) => a + Math.random() * (b - a);
/** The egg's radius at height y (spirit-egg.js eggR: the lathe's profile, 0.92 high). */
const shellR = y => { const t = Math.min(1, Math.max(0, y / 0.92)); return 0.36 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.62) * (1.04 - 0.1 * t); };
/** Thin dark zigzag seams on the shell (kit boxes on the egg's body: removed, never disposed): `n` new cracks, each of three short pieces. */
function seams(egg, from, n) {
  const body = egg.body || egg.g, out = [];
  for (let i = 0; i < n; i++) {
    const a = from * 1.9 + i * 2.4 + 0.4, y0 = 0.62 - ((from + i) % 4) * 0.12, dir = i % 2 ? 1 : -1;
    for (let j = 0; j < 3; j++) {
      const y = y0 - j * 0.09, r = shellR(y) + 0.012, aa = a + dir * (j % 2 ? 0.07 : -0.03);
      const m = B(0.034, 0.11, 0.022, j === 1 ? 0x2a2018 : 0x4a3424, Math.cos(aa) * r, y, Math.sin(aa) * r, body);
      m.rotation.y = -aa + Math.PI / 2; m.rotation.z = (j % 2 ? 0.55 : -0.55) * dir; m.castShadow = false;
      out.push(m);
    }
  }
  return out;
}
const RAINBOW = [0xff6a6a, 0xffb347, 0xffe066, 0x8fe05a, 0x5fc8ff, 0xb08cff];

/** The egg part: wobble, cracks, pop. Returns { update(dt), dispose(), done, popped } or null with no world. */
function eggShow(egg, o) {
  const parent = fxParent();
  if (!parent || !egg || !egg.g) return null;
  const tune = fxTune(), low = tune.quality === 'low', calm = tune.reduceMotion, at = o.at;
  const grow = o.grow || 1.4, size = (o.size || egg.g.scale.x || 1) * (1 + (grow - 1) * 0.6), hw = 0.92 * size, rad = 0.36 * size; // (it swells as it nears the pop: a small egg on a nest still reads)
  const fxk = Math.max(0.6, Math.min(2.4, size / 0.95)), V = 0.7 + 0.3 * fxk;
  const lvl = hatchTierLevel(egg.tier), L = egg.look || {};
  const tints = HATCH_TINT[o.element] || HATCH_TINT.kim, look = elementLook(o.element);
  const burst = makeBurst(parent, { cap: 96 });
  const ring = burst.ring(look.color), ring2 = burst.ring(0xfff6e4);
  const halo = low ? null : burst.halo(L.glow || 0xfff3c4), wash = low ? null : burst.wash(tints[1]);
  const s0 = egg.g.scale.clone(), y0 = egg.g.position.y;
  const marks = [];
  let t = 0, stage = 0, popped = false, popAt = 0, soundDone = false;
  const lead = 0.03 + Sound.atPeak('egg_pop') / 1000; // (the crack of the pop sound lands ~30 ms in; a recorded one would start earlier)
  const chips = (n, up) => {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU);
      burst.spawn(i % 3 === 0 ? 'shard' : 'box', {
        x: at.x + Math.cos(a) * rad * 0.8, y: at.y + hw * rnd(0.3, 0.7), z: at.z + Math.sin(a) * rad * 0.8,
        vx: Math.cos(a) * rnd(0.8, 1.8) * V, vy: rnd(1.6, 2.8) * up, vz: Math.sin(a) * rnd(0.8, 1.8) * V,
        s: rnd(0.07, 0.12) * fxk, life: 0.7, grav: 12, bounce: 0.3, floor: at.y + 0.02, spin: rnd(-10, 10),
        color: i % 2 ? (L.base || 0xf3eee6) : (L.glow || 0xfff3c4), unlit: true,
      });
    }
  };
  function pop() {
    popped = true; popAt = t;
    egg.g.visible = false;
    for (const m of marks) if (m.parent) m.parent.remove(m);
    marks.length = 0;
    const q = tune.quality, n = (b) => particleCount(Math.round(b), q, calm);
    const cx = at.x, cy = at.y + hw * 0.5, cz = at.z;
    // the shell: chunks that fly out and fall back, bouncing on the ground
    const shells = n(7 + 3 * lvl);
    for (let i = 0; i < shells; i++) {
      const a = (i / shells) * TAU + rnd(-0.3, 0.3), sp = rnd(1.3, 3) * V, s = rnd(0.18, 0.32) * fxk;
      burst.spawn('shard', {
        x: cx, y: at.y + hw * rnd(0.25, 0.75), z: cz, vx: Math.cos(a) * sp, vy: rnd(3, 5.4) * V, vz: Math.sin(a) * sp,
        sx: s, sy: s * 0.9, sz: s * 0.8, life: 1.1, grav: 14, bounce: 0.3, floor: at.y + 0.03, spin: rnd(-9, 9),
        color: i % 3 === 0 ? (L.spot || 0xfff4dc) : i % 3 === 1 ? (L.base || 0xf3eee6) : 0xfff4dc, unlit: true,
      });
    }
    // a soft puff in the element's colour
    const puffs = n(4 + 2 * lvl);
    for (let i = 0; i < puffs; i++) {
      const a = (i / puffs) * TAU + rnd(-0.3, 0.3), sp = rnd(0.9, 2.1) * V, base = rnd(0.26, 0.4) * fxk;
      burst.spawn('puff', {
        x: cx + Math.cos(a) * rad * 0.4, y: at.y + hw * rnd(0.2, 0.5), z: cz + Math.sin(a) * rad * 0.4,
        vx: Math.cos(a) * sp, vy: rnd(0.5, 1.5), vz: Math.sin(a) * sp, s: base * 0.4, life: rnd(0.6, 0.85), unlit: true,
        color: i % 3 === 0 ? tints[1] : tints[0], user: base,
        script: (p, dt) => { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 0.93; p.vz *= 0.93; const s = p.user * (0.4 + 1.1 * Math.sqrt(p.age / p.life)); p.sx = p.sy = p.sz = s; },
      });
    }
    // sparkles, more of them for a rarer egg; epic and legendary add gems, a legendary one in every colour
    const sparks = n(8 * lvl);
    for (let i = 0; i < sparks; i++) {
      const a = rnd(0, TAU), sp = rnd(0.8, 3) * V;
      burst.spawn('box', {
        x: cx, y: cy, z: cz, vx: Math.cos(a) * sp, vy: rnd(1.8, 4.8) * V, vz: Math.sin(a) * sp,
        s: rnd(0.07, 0.14) * fxk, life: rnd(0.75, 1.25), grav: 4, spin: rnd(-8, 8), color: i % 4 === 3 ? 0xffffff : tints[i % tints.length], additive: true,
      });
    }
    if (lvl >= 1.8) {
      const gems = n(2.2 * lvl);
      for (let i = 0; i < gems; i++) {
        const a = (i / gems) * TAU + rnd(-0.3, 0.3), sp = rnd(1, 2.4) * V;
        burst.spawn('gem', {
          x: cx, y: cy, z: cz, vx: Math.cos(a) * sp, vy: rnd(3, 5.4) * V, vz: Math.sin(a) * sp,
          s: rnd(0.14, 0.22) * fxk, life: rnd(1, 1.35), grav: 3.4, spin: rnd(-9, 9), color: lvl >= 2.4 ? RAINBOW[i % RAINBOW.length] : tints[i % tints.length], unlit: true,
        });
      }
    }
  }
  return {
    get popped() { return popped; },
    get done() { return popped && t >= popAt + HATCH_SHOW.after; },
    update(dt) {
      t += dt;
      const p = hatchShowPose(t, calm);
      if (!popped) {
        egg.g.rotation.z = p.rz; egg.g.rotation.x = p.rx;
        const gk = 1 + (grow - 1) * p.glow;
        egg.g.scale.set(s0.x * p.sx * gk, s0.y * p.sy * gk, s0.z * p.sx * gk);
        egg.g.position.y = y0 + p.lift;
        egg.hatching(p.glow);
        egg.update(t, !calm);
        while (stage < p.stage) {
          stage++;
          egg.cracks(stage / 3);
          marks.push(...seams(egg, marks.length, low ? 1 : 1 + stage));
          chips(low ? 2 : 2 + stage * 2, 1);
          Sound.play('egg_crack', { k: stage / 3 });
        }
        if (!soundDone && t >= HATCH_SHOW.wobble - lead) { soundDone = true; Sound.play('egg_pop', { tier: lvl >= 2.4 ? 3 : lvl >= 1.8 ? 2 : 1 }); }
        if (halo) halo.set(at.x, at.y + hw * 0.5, at.z, rad * (1.3 + 0.12 * Math.sin(t * 18) * p.glow), 0.11 * p.glow * (calm ? 0.6 : 1));
        if (t >= HATCH_SHOW.wobble) pop();
      }
      if (popped) {
        const k = t - popAt, u = clamp01(k / HATCH_SHOW.after), flash = Math.max(0, 1 - k / 0.22);
        if (halo) halo.set(at.x, at.y + hw * 0.5, at.z, rad * (1.4 + 0.9 * Math.min(1, k / 0.22)), 0.18 * flash * flash);
        if (wash) wash.set(at.x, at.z, (0.7 + 1.0 * Math.min(1, k / 0.5)) * Math.max(0.9, fxk), 0.12 * Math.max(0, 1 - k / 0.6), at.y + 0.05);
        const open = Math.min(1, k / 0.3), fade = Math.max(0, 1 - u * 1.15);
        ring.set(at.x, at.z, (0.45 + open * (0.85 + 0.35 * lvl)) * Math.max(0.9, fxk), fade * 0.9, at.y + 0.08);
        const k2 = k - 0.1;
        if (lvl >= 1.8 && k2 > 0) ring2.set(at.x, at.z, (0.3 + Math.min(1, k2 / 0.4) * (0.7 + 0.3 * lvl)) * Math.max(0.9, fxk), Math.max(0, 1 - k2 / 0.7) * 0.8, at.y + 0.1);
        else ring2.set(at.x, at.z, 0.5, 0, at.y + 0.1);
      }
      burst.update(dt);
    },
    dispose() {
      burst.dispose();
      for (const m of marks) if (m.parent) m.parent.remove(m);
      egg.g.rotation.set(0, egg.g.rotation.y, 0);
    },
  };
}

/** Plays the whole show; the promise resolves when it ends or is skipped. */
export function playHatch(egg, o = {}) {
  const sh = eggShow(egg, o);
  if (!sh) { if (o.onEnd) o.onEnd(); return { skip() {}, done: Promise.resolve() }; }
  const tune = fxTune(), at = o.at, out = o.out || { x: at.x, z: at.z };
  let bo = null, an = null, gaveUp = !!o.noBeast, waited = 0, fin = false, after = 0, cardEl = null, ownT = 0;
  let resolve; const done = new Promise(r => { resolve = r; });
  const focus = o.focus || null;
  if (focus) app.viewFocus = focus;

  function startOut(a) {
    const base = a.g.scale.clone(), p = a.g.position, eye = getEngine() && getEngine().camera ? getEngine().camera.position : null;
    a.g.visible = true; a.state = 'idle'; a.timer = BEAST_OUT_SEC + 0.6; a.stuck = 0;
    p.x = at.x; p.z = at.z;
    if (eye) a.heading = a.g.rotation.y = Math.atan2(-(eye.z - p.z), eye.x - p.x); // (facing the camera, as the newcomer's neighbour)
    const b = { an: a, base, t: 0, landed: false, done: false,
      update(dt) {
        this.t += dt;
        const q = beastOutPose(this.t, tune.reduceMotion);
        a.g.position.x = lerp(at.x, out.x, q.move); a.g.position.z = lerp(at.z, out.z, q.move);
        a.g.scale.set(base.x * q.gx, base.y * q.gy, base.z * q.gx);
        a.hopLift = q.lift;
        if (q.landed && !this.landed) {
          this.landed = true;
          Sound.play('beast_land');
          fxPuffs(out.x, out.z, { count: 5, y: 0.15, base: at.y, spread: 0.5, dur: 0.5 });
          if (o.onLand) o.onLand(a);
        }
        if (q.done) this.end();
      },
      end() { if (this.done) return; this.done = true; a.g.scale.copy(base); a.hopLift = 0; a.g.visible = true; a.g.position.x = out.x; a.g.position.z = out.z; },
    };
    if (o.card) cardEl = o.card();
    return b;
  }

  function finish() {
    if (fin) return;
    fin = true;
    off();
    sh.dispose();
    if (bo) bo.end();
    else if (an && !bo) { an.g.visible = true; an.g.position.x = out.x; an.g.position.z = out.z; }
    if (o.removeEgg !== false && egg.g.parent) egg.g.parent.remove(egg.g);
    if (cardEl) cardEl.remove();
    if (focus && app.viewFocus === focus) app.viewFocus = null;
    window.removeEventListener('pointerdown', onTap, true);
    if (o.onEnd) o.onEnd();
    resolve();
  }
  const onTap = e => { if (ownT > 0.25 && !(e.target && e.target.closest && e.target.closest('.panel'))) finish(); };
  if (o.tapSkip) window.addEventListener('pointerdown', onTap, true);

  const off = onFrame('hatchShow', dt => {
    dt = Math.min(0.05, Math.max(0, dt)); ownT += dt;
    if (!gaveUp && !bo) {
      an = o.beast ? o.beast() : null;
      if (an && !sh.popped) an.g.visible = false; // (the Linh Thú is inside: seen only after the pop)
    }
    sh.update(dt);
    if (sh.popped && !bo && !gaveUp) {
      if (an) bo = startOut(an);
      else if ((waited += dt) > HATCH_SHOW.wait) gaveUp = true;
    }
    if (bo && !bo.done) bo.update(dt);
    if (bo && bo.done) after += dt;
    if (sh.done && (gaveUp || (bo && bo.done && after >= (o.card ? 1.4 : 0)))) finish();
  });
  return { skip: finish, done };
}
