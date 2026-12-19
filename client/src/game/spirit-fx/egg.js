/**
 * Eggs of the Linh Thú, drawn with spiritEgg() from spirit-egg.js.
 *
 *   eggDrop(pos)              falls from the sky, BỘP, two bounces, block dust. Handle.egg is the egg.
 *   eggCrack(egg, stage)      stage 1..3: shake, glowing cracks, shell chips. `egg` is a spiritEgg().
 *   eggFakeHatch(egg)         a dud: smoke, an embarrassed wobble, "HỤT…".
 *   eggHatchBurst(pos, element)  the real hatch, in that element's colours.
 *
 * eggDrop(pos, { egg, scale, onLand, sky, fall }) may drive an egg the caller owns (kept on dispose) at a bigger size.
 * Each returns { update(dt), dispose(), done }. The egg mesh stays until dispose()
 * so a later crack can use the same egg.
 */
import { B } from '../../engine/kit.js';
import { spiritEgg } from '../spirit-egg.js';
import { makeBurst, fxParent, fxTune } from './burst.js';
import { say, blip, wordAt } from './present.js';
import {
  elementLook, particleCount, EGG_DROP, eggDropPose, crackPose, shardCount, hatchBurstPose, hatchCount,
} from './spirit-fx-rules.js';

function point(pos) {
  return { x: (pos && pos.x) || 0, y: (pos && pos.y) || 0, z: (pos && pos.z) || 0 };
}
const rnd = (a, b) => a + Math.random() * (b - a);

function dust(burst, x, z, y, n, color) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2);
    const sp = rnd(1.4, 3.2);
    burst.spawn('box', {
      x, y: y + 0.05, z,
      vx: Math.cos(a) * sp, vy: rnd(1.4, 3.2), vz: Math.sin(a) * sp,
      sx: rnd(0.1, 0.2), sy: rnd(0.08, 0.16), sz: rnd(0.1, 0.2),
      life: rnd(0.45, 0.75), grav: 14, bounce: 0.25, floor: y + 0.02, spin: rnd(-10, 10),
      color: i % 2 ? color : 0xf3e0b0, unlit: true, // full colour at night too
    });
  }
}

function live(step, cleanup) {
  let dead = false, finished = false;
  return {
    update(dt) {
      if (dead || finished) return;
      if (step(Math.min(0.05, Math.max(0, dt || 0)))) finished = true;
    },
    dispose() {
      if (dead) return;
      dead = true;
      cleanup();
    },
    get done() { return dead || finished; },
  };
}

/** An egg falls onto `pos` ({x, y, z}). */
export function eggDrop(pos, opts = {}) {
  const p0 = point(pos);
  const parent = fxParent();
  if (!parent) return live(() => true, () => {});
  const D = { ...EGG_DROP, sky: opts.sky || EGG_DROP.sky, fall: opts.fall || EGG_DROP.fall }; // a longer fall from higher up opens a moment
  const own = !opts.egg;
  const egg = opts.egg || spiritEgg('legendary');
  if (own) parent.add(egg.g);
  const burst = makeBurst(parent, { cap: 64 });
  const ring = burst.ring(0xffd23f);
  const glow = burst.wash(0xfff3c4);
  const base = opts.scale || egg.look.scale;
  const big = base / egg.look.scale; // words ride higher on a bigger egg
  let t = 0, said = false, dust1 = false, dust2 = false, landed = false;
  const handle = live(dt => {
    t += dt;
    const p = eggDropPose(t, D);
    const sq = p.squash || 0;
    egg.g.position.set(p0.x, p0.y + p.y, p0.z);
    egg.g.rotation.set(0, p.spin || 0, 0);
    egg.g.scale.set(base * (1 + sq * 0.55), Math.max(0.2, base * (1 - sq)), base * (1 + sq * 0.55));
    const tune = fxTune();
    // (by the phase, not by a 34 ms window: a slow frame skips a window, and the scenario waited for this landing forever)
    if (p.phase !== 'fall' && !landed) { landed = true; if (opts.onLand) opts.onLand(); }
    if (p.phase !== 'fall' && !dust1) {
      dust1 = true;
      dust(burst, p0.x, p0.z, p0.y, particleCount(12, tune.quality, tune.reduceMotion), 0xd9a85a);
      blip('thud');
    } else if (p.phase !== 'fall' && p.phase !== 'bounce1' && !dust2) {
      dust2 = true;
      dust(burst, p0.x, p0.z, p0.y, particleCount(6, tune.quality, tune.reduceMotion), 0xc89346);
      blip('pop');
    }
    if (p.word && !said) { said = true; say(egg, p.word, 'roof', egg.top * big + 0.6); }
    const hit = p.phase === 'bounce1' ? 1 - Math.min(1, (t - 0.42) / 0.34) : 0;
    ring.set(p0.x, p0.z, 0.55 + (1 - Math.max(0, hit)) * 1.5, hit * 0.85, p0.y + 0.08);
    glow.set(p0.x, p0.z, 0.85 + hit * 0.7, hit * 0.16, p0.y + 0.05);
    burst.update(dt);
    return p.done;
  }, () => {
    burst.dispose();
    if (own && egg.g.parent) egg.g.parent.remove(egg.g);
  });
  handle.egg = egg;
  return handle;
}

const CRACK_WORD = [null, 'play-b-fx.rac', 'play-b-fx.rang', 'play-b-fx.tach'];

/** Dark seams on the shell. The built-in glow cracks are the same gold as a legendary egg, so they vanish. Kit boxes: remove only, do not dispose. */
function crackMarks(egg, stage) {
  const parent = egg.body || egg.g;
  const marks = [];
  const n = 1 + stage * 2;
  for (let i = 0; i < n; i++) {
    const a = 0.5 + i * 0.38;
    const h = 0.2 + (i % 3) * 0.07;
    const m = B(0.06, h, 0.035, i % 2 ? 0x2a2018 : 0x4a3424, Math.cos(a) * 0.41, 0.16 + (i % 4) * 0.11, Math.sin(a) * 0.41, parent);
    m.rotation.y = -a + Math.PI / 2;
    m.rotation.z = i % 2 ? 0.75 : -0.5;
    m.rotation.x = (i % 3 - 1) * 0.3;
    m.castShadow = false;
    marks.push(m);
  }
  return marks;
}

/** Shake `egg` (a spiritEgg) and throw chips. stage is 1, 2 or 3. */
export function eggCrack(egg, stage = 1) {
  const s = stage < 1 ? 1 : stage > 3 ? 3 : stage | 0;
  if (!egg || !egg.g) return live(() => true, () => {});
  const parent = fxParent(egg.g.parent);
  if (!parent) return live(() => true, () => {});
  const burst = makeBurst(parent, { cap: 48 });
  const tune = fxTune();
  const wp = egg.g.position;
  const marks = egg.tier === 'dawn' ? [] : crackMarks(egg, s); // (the dawn egg's own seams of light show on its cream shell)
  let t = 0, flung = false, said = false;
  const baseY = egg.g.rotation.y;
  const sc = egg.look ? egg.g.scale.y / egg.look.scale : 1;
  return live(dt => {
    t += dt;
    const p = crackPose(s, t, tune.reduceMotion);
    egg.g.rotation.z = p.shake;
    egg.g.rotation.y = baseY + p.yaw;
    if (egg.cracks) egg.cracks(p.cracks);
    if (!flung) {
      flung = true;
      const n = shardCount(s, tune.quality, tune.reduceMotion);
      const shell = egg.look ? egg.look.base : 0xf3eee6;
      const glow = egg.look ? egg.look.glow : 0xfff3c4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        burst.spawn(i % 3 === 0 ? 'shard' : 'box', {
          x: wp.x + Math.cos(a) * 0.28, y: wp.y + 0.35 + (i % 3) * 0.08, z: wp.z + Math.sin(a) * 0.28,
          vx: Math.cos(a) * rnd(1.6, 3.4), vy: rnd(2.2, 4.2), vz: Math.sin(a) * rnd(1.6, 3.4),
          sx: rnd(0.1, 0.18), sy: rnd(0.06, 0.12), sz: rnd(0.08, 0.14),
          life: rnd(0.55, 0.9), grav: 12, bounce: 0.3, floor: wp.y + 0.02, spin: rnd(-12, 12),
          color: i % 2 ? shell : glow,
        });
      }
      blip(s === 3 ? 'crunch' : 'pop');
    }
    if (!said && t > 0.05) { said = true; say(egg, CRACK_WORD[s], 'sun', (egg.top || 0.8) * sc + 0.45); }
    burst.update(dt);
    return p.done;
  }, () => {
    burst.dispose();
    for (const m of marks) if (m.parent) m.parent.remove(m);
    egg.g.rotation.z = 0;
    egg.g.rotation.y = baseY;
  });
}

export const HATCH_TINT = {
  kim: [0xffd23f, 0xfff6d0, 0xc7950f, 0xfff8e7],
  moc: [0x5fa836, 0xc6e87a, 0x7dce4a, 0xfff8e7],
  tho: [0xd9a85a, 0xf3e0b0, 0xc4843a, 0xffe0a8],
  thuy: [0x4fa9df, 0xc8ecff, 0x7ec8ef, 0xffffff],
  hoa: [0xe8603c, 0xffd23f, 0xffb15a, 0xfff3c4],
};

/** The hatch itself: shell chunks, an element ring on the grass, blocks shooting up. Same scale as the summon ceremony. */
export function eggHatchBurst(pos, element = 'kim') {
  const p0 = point(pos);
  const parent = fxParent();
  if (!parent) return live(() => true, () => {});
  const look = elementLook(element);
  const burst = makeBurst(parent, { cap: 160 });
  const ring = burst.ring(element === 'kim' ? 0xffd23f : look.color);
  const ring2 = burst.ring(0xfff6e4);
  const tune = fxTune();
  let t = 0, popped = false;
  let tag = null;
  const tints = HATCH_TINT[element] || HATCH_TINT.kim;
  return live(dt => {
    t += dt;
    const p = hatchBurstPose(t);
    if (p.pop && !popped) {
      popped = true;
      const n = hatchCount(element, tune.quality, tune.reduceMotion);
      // Cream shell chunks, unlit so night does not turn them grey. No halo: a big BackSide
      // shell reads as a pyramid sitting in the ring.
      const shellsN = Math.max(6, Math.round(n * 0.4));
      for (let i = 0; i < shellsN; i++) {
        const a = (i / shellsN) * Math.PI * 2;
        const speed = rnd(2.2, 4.2);
        burst.spawn('shard', {
          x: p0.x, y: p0.y + 0.4, z: p0.z,
          vx: Math.cos(a) * speed, vy: rnd(4.2, 7.2), vz: Math.sin(a) * speed,
          sx: rnd(0.62, 1.05), sy: rnd(0.28, 0.48), sz: rnd(0.48, 0.82),
          life: 1.15, grav: 8, bounce: 0.32, floor: p0.y + 0.06, spin: rnd(-7, 7),
          color: i % 2 ? 0xfff4dc : 0xe4cfa6, unlit: true,
        });
        if (i % 2 === 0) {
          burst.spawn('box', {
            x: p0.x, y: p0.y + 0.55, z: p0.z,
            vx: Math.cos(a + 0.4) * speed * 0.55, vy: rnd(5, 8), vz: Math.sin(a + 0.4) * speed * 0.55,
            s: rnd(0.28, 0.48), life: 0.95, grav: 6, spin: rnd(-8, 8),
            color: tints[i % tints.length], unlit: true,
          });
        }
      }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd(-0.15, 0.15);
        const up = rnd(4.2, 7.4);
        const tint = tints[i % tints.length];
        const speed = rnd(1.4, 3.6);
        if (element === 'moc') {
          burst.spawn('leaf', {
            x: p0.x, y: p0.y + 0.45, z: p0.z,
            vx: Math.cos(a) * speed, vy: up * 0.55, vz: Math.sin(a) * speed,
            sx: rnd(0.55, 0.95), sy: 0.08, sz: rnd(0.28, 0.46),
            life: rnd(1, 1.35), grav: 2.2, flutter: 0.8, spin: rnd(-5, 5),
            color: tint, unlit: true,
          });
        } else if (element === 'thuy') {
          burst.spawn('bubble', {
            x: p0.x, y: p0.y + 0.4, z: p0.z,
            vx: Math.cos(a) * speed * 0.7, vy: rnd(2.4, 5), vz: Math.sin(a) * speed * 0.7,
            s: rnd(0.32, 0.58), life: rnd(0.95, 1.3), grav: -0.15, pop: true,
            color: tint, unlit: true,
          });
        } else if (element === 'hoa') {
          burst.spawn('flame', {
            x: p0.x, y: p0.y + 0.3, z: p0.z,
            vx: Math.cos(a) * speed, vy: up, vz: Math.sin(a) * speed,
            sx: rnd(0.36, 0.62), sy: rnd(0.7, 1.2), sz: rnd(0.36, 0.62),
            life: rnd(0.85, 1.15), grav: 5.5, spin: rnd(-4, 4),
            color: tint, unlit: true,
          });
        } else if (element === 'tho') {
          burst.spawn('box', {
            x: p0.x, y: p0.y + 0.25, z: p0.z,
            vx: Math.cos(a) * speed, vy: rnd(3.2, 5.6), vz: Math.sin(a) * speed,
            sx: rnd(0.32, 0.55), sy: rnd(0.24, 0.42), sz: rnd(0.3, 0.5),
            life: rnd(0.9, 1.2), grav: 9, bounce: 0.28, floor: p0.y + 0.04, spin: rnd(-7, 7),
            color: tint, unlit: true,
          });
        } else {
          burst.spawn('gem', {
            x: p0.x, y: p0.y + 0.4, z: p0.z,
            vx: Math.cos(a) * speed, vy: up * 0.75, vz: Math.sin(a) * speed,
            s: rnd(0.32, 0.55), life: rnd(0.9, 1.25), grav: 3.2, spin: rnd(-9, 9),
            color: tint, unlit: true,
          });
        }
        if (i % 2 === 0) {
          burst.spawn('box', {
            x: p0.x, y: p0.y + 0.5, z: p0.z,
            vx: Math.cos(a) * speed * 0.45, vy: up * 0.85, vz: Math.sin(a) * speed * 0.45,
            s: rnd(0.22, 0.4), life: rnd(0.7, 1), grav: 2.4, spin: rnd(-6, 6),
            color: tints[(i + 1) % tints.length], additive: true,
          });
        }
      }
      blip(element === 'hoa' ? 'firework' : 'poof');
    }
    if (p.word && !tag) tag = wordAt(parent, p0.x, p0.y + 2.15, p0.z, look.word, look.tone === 'sun' ? 'roof' : look.tone, 0.35, '3.4rem');
    const fade = Math.max(0, p.fade);
    // Open fast, so the ring is already wide when the shell is still in the air.
    const open = Math.min(1, p.k / 0.28);
    ring.set(p0.x, p0.z, 2.2 + open * 4.6, fade * 0.95, p0.y + 0.08);
    ring2.set(p0.x, p0.z, 0.9 + open * 2.8, fade * 0.8, p0.y + 0.12);
    burst.update(dt);
    return p.done;
  }, () => {
    burst.dispose();
    if (tag && tag.parent) tag.parent.remove(tag);
  });
}
