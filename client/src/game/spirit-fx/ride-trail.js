/**
 * rideTrail(root, element, { beast, move, len, density, size }) — the element wake behind a ridden Linh Thú.
 *
 * Short and dense right behind the tail, thinning out and gone about 3.4 m back (TRAIL in spirit-fx-rules.js),
 * whatever the speed. It beats with the beast: a burst once per stride of a walker (the ground marks on
 * alternate feet), once per wing beat / wave of a flier, swimmer, dragon or serpent (both a stretch of road, so
 * a faster ride beats faster); a light stream runs between beats. Slow = little,
 * full pace = a lot, standing still = nothing.
 *
 *   Mộc   real leaves (folded on the midrib, two tones) tumbling down slowly, sprouts pushing out of the
 *         ground at the steps and sinking back, a little glinting pollen
 *   Thủy  round bubbles with a glint that pop into droplets, a ripple ring spreading on the ground
 *   Hỏa   tongues of flame (red → orange → yellow blocks) licking up, embers flying, a scorch that fades
 *   Kim   spinning crystals, four-point stars, now and then a coin bouncing, a slim streak of light following
 *   Thổ   rolling dust puffs, pebbles bouncing, a little crack under each step that heals again
 *
 * Every piece lives in the shared pools of trail-stage.js (one InstancedMesh per shape for all riders).
 * maxPiece: no piece bigger than this many metres (the lane race: 0.5). `beast` is the mount (its `sp.y` is the ground); `move` its way of moving (species-spirit.js
 * spiritMove); `len` its body length in metres (spiritDims). Without them it guesses (a 2 m walker).
 */
import * as THREE from 'three';
import { spawnPiece, releaseOwner } from './trail-stage.js';
import { fxTune } from './burst.js';
import {
  TRAIL, trailPace, beatsCrossed, beatLength, beatPieces, streamStep, trailCap,
} from './spirit-fx-rules.js';

const _v = new THREE.Vector3();
const WALKERS = new Set(['walk', 'waddle']);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = list => list[(Math.random() * list.length) | 0];

const LEAF = [0x5fa836, 0x6fbf3e, 0x478f2b, 0x8fd14f, 0x5fa836, 0xb9d85a];
const BUBBLE = [0x4fa9df, 0x5bb8ee, 0x3f9ad6, 0x7cc8f2];
const EMBER = [0xffb15a, 0xffd23f, 0xff8a3c];
const DUST = [0xc9a56a, 0xb88f58, 0xd4b07a, 0xa87e4c];
const PEBBLE = [0x8c5a2e, 0x938c7c, 0xa27a4a];
const GEM = [0xffd23f, 0xffe48a, 0xf2eee2, 0xe8b830];

export function rideTrail(root, element = 'kim', { beast = null, move = 'walk', len = 2, density = 1, size = 1, maxPiece = Infinity } = {}) {
  // density (0..1): the share of pieces made; size: their size share (a game with the lens close behind the beast
  // asks for less: the Đua Mây lane race draws mine small and light)
  const put = (kind, o) => {
    if (density < 1 && Math.random() > density) return null;
    if (size !== 1) { if (o.s) o.s *= size; if (o.sx) o.sx *= size; if (o.sy) o.sy *= size; if (o.sz) o.sz *= size; }
    if (maxPiece < Infinity) for (const k of ['s', 'sx', 'sy', 'sz']) if (o[k] > maxPiece) o[k] = maxPiece; // a game's cap on one piece (metres)
    return spawnPiece(kind, o);
  };
  const walker = WALKERS.has(move);
  const bodyLen = Math.max(0.8, len || 2);
  // one beat per stride of a walker (its legs swing too fast at a ride to follow each foot), per wing beat of the rest
  const beatLen = beatLength(bodyLen) * (walker ? 1.15 : 1);
  // owner record the stage reads: where the tail is now (the wake fades by distance from it)
  const own = { tx: 0, tz: 0, live: 0, gone: false };
  let hasPrev = false, px = 0, pz = 0;
  let fx = 1, fz = 0;            // forward (unit, ground plane)
  let phase = 0, dist = 0;       // the beat phase: the distance gone over the beat length × π
  let side = 1;                  // footfalls alternate left / right
  let beatN = 0;
  let stream = 0;
  let lastTail = null;           // Kim's streak: the last streak point
  let dead = false;

  function update(dt) {
    if (dead || !root) return;
    root.getWorldPosition(_v);
    const step = Math.max(0, Math.min(0.1, dt || 0));
    let speed = 0;
    if (hasPrev && step > 0) {
      const dx = _v.x - px, dz = _v.z - pz, d = Math.hypot(dx, dz);
      speed = d / step;
      if (d > 4) speed = 0; // a teleport, not a dash
      else {
        dist += d;
        if (d > 1e-4) { const k = Math.min(1, step * 14); fx += (dx / d - fx) * k; fz += (dz / d - fz) * k; const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n; }
      }
    }
    px = _v.x; pz = _v.z; hasPrev = true;
    const ground = beast && beast.sp ? beast.sp.y || 0 : 0;
    const hover = Math.max(0, _v.y - ground);
    const tailBack = bodyLen * TRAIL.tailGap;
    const tx = _v.x - fx * tailBack, tz = _v.z - fz * tailBack;
    own.tx = tx; own.tz = tz;

    const tune = fxTune();
    const pace = trailPace(speed);
    if (!(pace > 0)) { lastTail = null; stream = 0; return; }
    if (own.live >= trailCap(tune.quality, tune.reduceMotion)) return;

    const prevPhase = phase;
    phase = dist / beatLen * Math.PI;
    const beats = beatsCrossed(prevPhase, phase);
    const ctx = { x: _v.x, z: _v.z, tx, tz, fx, fz, ground, hover, speed, pace, tune, bodyLen };
    for (let i = 0; i < beats; i++) { side = -side; beatN++; beat(ctx); }
    const s = streamStep(STREAM[element] || 8, pace, step, stream, tune.quality, tune.reduceMotion);
    stream = s.acc;
    for (let i = 0; i < s.emit; i++) flow(ctx);
    if (element === 'kim' && density >= 1) streak(ctx);
  }

  /* where things come off: the tail (at body height) and the feet (on the ground) */
  const bodyY = c => c.ground + c.hover + Math.min(1.25, Math.max(0.45, c.bodyLen * 0.28));
  function atTail(c, spread = 0.35, back = 0) {
    const sx = -c.fz, sz = c.fx, o = rnd(-spread, spread);
    return { x: c.tx - c.fx * back + sx * o, z: c.tz - c.fz * back + sz * o };
  }
  /** A footfall: the hind foot of this side for a walker, the ground under the tail for the rest. */
  function atFoot(c) {
    const sx = -c.fz, sz = c.fx, half = Math.min(0.5, c.bodyLen * 0.14);
    const back = walker ? -c.bodyLen * 0.12 : 0.2;
    return { x: c.tx - c.fx * back + sx * half * side, z: c.tz - c.fz * back + sz * half * side };
  }
  /** Carried along a little by the beast, then left behind: the wake hugs it. */
  const carry = (c, k) => ({ vx: c.fx * c.speed * k, vz: c.fz * c.speed * k });
  /** A ground mark plays its whole life (rise, hold, go) before the beast is a wake's length away. */
  const markLife = (c, life) => Math.max(0.32, Math.min(life, (TRAIL.maxM - 0.6) / Math.max(1, c.speed)));
  /** A ground mark only every other beat for a beast in the air (it does not tread). */
  const treads = c => walker || c.hover < 0.25 || beatN % 2 === 0;

  function beat(c) {
    const { quality, reduceMotion } = c.tune;
    const n = base => beatPieces(base, c.pace, quality, reduceMotion);
    if (element === 'moc') {
      for (let i = 0; i < n(7); i++) leaf(c);
      if (treads(c)) sprout(c);
    } else if (element === 'thuy') {
      for (let i = 0; i < n(5); i++) bubble(c);
      if (treads(c)) ripple(c);
    } else if (element === 'hoa') {
      for (let i = 0; i < n(6); i++) flame(c);
      if (treads(c)) scorch(c);
    } else if (element === 'tho') {
      for (let i = 0; i < n(7); i++) puff(c);
      for (let i = 0; i < n(3); i++) pebble(c);
      if (treads(c)) crack(c);
    } else {
      for (let i = 0; i < n(4); i++) crystal(c);
      for (let i = 0; i < n(2); i++) star(c);
      if (Math.random() < 0.3 + 0.3 * c.pace) coin(c);
    }
  }

  function flow(c) {
    if (element === 'moc') pollen(c);
    else if (element === 'hoa') ember(c);
    else if (element === 'thuy') droplet(c, atTail(c, 0.3), bodyY(c) - 0.2, 0.6);
    else if (element === 'tho') { const p = atFoot(c); dustBit(c, p); }
    else glint(c);
  }

  /* ── Mộc ── */
  function leaf(c) {
    const p = atTail(c, 0.6, rnd(-0.2, 0.3));
    const s = rnd(0.48, 0.66);
    put('leaf', {
      own, x: p.x, y: bodyY(c) + rnd(-0.15, 0.3), z: p.z,
      ...carry(c, rnd(0.6, 0.75)), vy: rnd(0.4, 1.1),
      sx: s, sy: s, sz: s * rnd(0.9, 1.1),
      rx: rnd(0, 6.28), ry: rnd(0, 6.28), spin: [rnd(-7, 7), rnd(-3, 3), 0],
      life: rnd(1.0, 1.4), grav: 1.6, drag: 0.9, sway: rnd(0.4, 0.8),
      move: 'leaf', color: pick(LEAF), floor: c.ground + 0.03,
    });
  }
  function sprout(c) {
    const p = atFoot(c), h = rnd(0.42, 0.6);
    put('sprout', {
      own, x: p.x, y: c.ground, z: p.z, sx: h, sy: h, sz: h, ry: rnd(0, 6.28),
      life: markLife(c, rnd(0.8, 1.0)), reach: false, move: 'still', shape: 'sprout', color: pick([0x7dce4a, 0x8fd14f, 0x6fbf3e]),
    });
  }
  function pollen(c) {
    const p = atTail(c, 0.5, rnd(-0.1, 0.4));
    put('gem', {
      own, x: p.x, y: bodyY(c) + rnd(-0.3, 0.4), z: p.z,
      ...carry(c, 0.68), vy: rnd(0.15, 0.5), s: rnd(0.09, 0.13),
      spin: [0, rnd(4, 9), 0], life: rnd(0.6, 0.9), drag: 1.1, sway: 0.25,
      move: 'rise', shape: 'twinkle', color: pick([0xfff3a0, 0xe8f7a0, 0xffffff]), heat: 0.9, halo: 2.2,
    });
  }

  /* ── Thủy ── */
  function bubble(c) {
    const p = atTail(c, 0.45, rnd(-0.1, 0.3));
    const s = rnd(0.26, 0.46);
    put('bubble', {
      own, x: p.x, y: bodyY(c) + rnd(-0.35, 0.15), z: p.z,
      ...carry(c, rnd(0.6, 0.72)), vy: rnd(0.35, 0.9), s,
      ry: rnd(0, 6.28), life: rnd(0.65, 1.0), drag: 1.0, sway: 0.18,
      move: 'rise', shape: 'pop', color: pick(BUBBLE), alpha: 0.8, heat: 0.1, halo: 1.22,
      onEnd: q => { for (let i = 0; i < 3; i++) droplet(c, q, q.y, 1.6); },
    });
  }
  function droplet(c, p, y, kick) {
    const a = rnd(0, 6.28), v = rnd(0.5, 1.2) * kick;
    put('gem', {
      own, x: p.x, y, z: p.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(0.6, 1.6),
      sx: 0.09, sy: 0.15, sz: 0.09, life: rnd(0.35, 0.5), grav: 9, floor: c.ground + 0.02,
      color: 0x4fa9df, heat: 0.2,
    });
  }
  function ripple(c) {
    const p = atFoot(c);
    put('ring', {
      own, x: p.x, y: c.ground + 0.05, z: p.z, s: rnd(0.75, 1.0),
      life: markLife(c, rnd(0.7, 0.9)), reach: false, move: 'still', shape: 'ring', color: 0xc8ecff, alpha: 0.85, heat: 0.5,
    });
  }

  /* ── Hỏa ── */
  function flame(c) {
    const p = atTail(c, 0.5, rnd(-0.35, 0.2));
    const w = rnd(0.34, 0.5);
    put('flame', {
      own, x: p.x, y: c.ground + c.hover * 0.7 + rnd(0, 0.25), z: p.z,
      ...carry(c, rnd(0.62, 0.75)), vy: rnd(0.6, 1.2),
      sx: w, sy: w * rnd(1.4, 1.9), sz: w, ry: rnd(0, 6.28), spin: [0, rnd(-3, 3), 0],
      life: rnd(0.4, 0.6), drag: 1.2, move: 'rise', shape: 'flame',
      color: 0xffffff, heat: 0.85, halo: 1.35,
    });
  }
  function ember(c) {
    const p = atTail(c, 0.45, rnd(-0.1, 0.4));
    const s = rnd(0.08, 0.12);
    put('box', {
      own, x: p.x, y: c.ground + c.hover * 0.7 + rnd(0.2, 0.8), z: p.z,
      ...carry(c, 0.65), vy: rnd(1.0, 2.0), s, spin: [rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)],
      life: rnd(0.55, 0.85), drag: 1.1, sway: 0.35, move: 'rise', shape: 'twinkle',
      color: pick(EMBER), heat: 1, halo: 2.4,
    });
  }
  function scorch(c) {
    const p = atFoot(c);
    put('scorch', {
      own, x: p.x, y: c.ground + 0.04, z: p.z, s: rnd(0.36, 0.5), ry: rnd(0, 6.28),
      life: markLife(c, rnd(0.8, 1.0)), reach: false, move: 'still', shape: 'scorch', color: 0x3a2418, alpha: 0.55,
    });
    // a few sparks where it struck
    for (let i = 0; i < 2; i++) put('box', {
      own, x: p.x, y: c.ground + 0.08, z: p.z, vx: rnd(-0.8, 0.8), vz: rnd(-0.8, 0.8), vy: rnd(1.2, 2.2),
      s: 0.06, life: 0.4, grav: 5, color: 0xffd23f, heat: 1, halo: 2.2, shape: 'twinkle',
    });
  }

  /* ── Kim ── */
  function crystal(c) {
    const p = atTail(c, 0.5, rnd(-0.1, 0.35));
    const s = rnd(0.16, 0.26);
    put('gem', {
      own, x: p.x, y: bodyY(c) + rnd(-0.2, 0.35), z: p.z,
      ...carry(c, rnd(0.6, 0.72)), vy: rnd(0.4, 1.0),
      sx: s, sy: s * 1.9, sz: s, spin: [rnd(-2, 2), rnd(7, 12), rnd(-2, 2)],
      life: rnd(0.65, 0.9), grav: 1.6, drag: 1.0, color: pick(GEM), heat: 0.55, halo: 1.6,
    });
  }
  function star(c) {
    const p = atTail(c, 0.55, rnd(0, 0.5));
    put('star', {
      own, x: p.x, y: bodyY(c) + rnd(-0.1, 0.5), z: p.z,
      ...carry(c, 0.7), vy: rnd(0.1, 0.4), s: rnd(0.38, 0.55),
      rz: rnd(-0.3, 0.3), life: rnd(0.45, 0.6), drag: 1.1, bill: true, shape: 'twinkle', move: 'rise',
      color: pick([0xfff6d0, 0xffd23f]), heat: 0.85, halo: 1.15,
    });
  }
  function coin(c) {
    const p = atTail(c, 0.3);
    put('coin', {
      own, x: p.x, y: bodyY(c), z: p.z,
      ...carry(c, 0.35), vy: rnd(1.6, 2.4), s: 0.32, ry: rnd(0, 6.28),
      spin: [rnd(10, 16), 0, 0], life: 0.85, grav: 9, floor: c.ground + 0.04, bounce: 0.45,
      color: 0xffd23f, heat: 0.35, halo: 1.4,
    });
  }
  function glint(c) {
    const p = atTail(c, 0.6, rnd(0, 0.6));
    put('gem', {
      own, x: p.x, y: bodyY(c) + rnd(-0.3, 0.5), z: p.z, ...carry(c, 0.7), vy: rnd(0.1, 0.4),
      s: rnd(0.08, 0.12), spin: [0, 9, 0], life: rnd(0.4, 0.6), drag: 1.1, move: 'rise', shape: 'twinkle',
      color: pick([0xfff6d0, 0xffe48a]), heat: 0.8, halo: 1.8,
    });
  }
  /** A slim line of light from the tail: one short block per frame along the way just travelled. */
  function streak(c) {
    const y = bodyY(c) + 0.05;
    const cur = { x: c.tx, z: c.tz };
    if (lastTail) {
      const dx = cur.x - lastTail.x, dz = cur.z - lastTail.z, d = Math.hypot(dx, dz);
      if (d > 0.04 && d < 2.5) {
        put('box', {
          own, x: (cur.x + lastTail.x) / 2, y, z: (cur.z + lastTail.z) / 2,
          sx: d + 0.06, sy: 0.08, sz: 0.08, ry: Math.atan2(-dz, dx),
          life: 0.3, move: 'still', color: 0xffe48a, heat: 0.75, halo: 2.0,
        });
      }
    }
    lastTail = cur;
  }

  /* ── Thổ ── */
  function puff(c) {
    const p = Math.random() < 0.5 ? atFoot(c) : atTail(c, 0.5, rnd(0, 0.4));
    const s = rnd(0.45, 0.7);
    const out = rnd(-1, 1);
    put('puff', {
      own, x: p.x, y: c.ground + 0.15, z: p.z,
      vx: c.fx * c.speed * 0.5 - c.fz * out * 0.7, vz: c.fz * c.speed * 0.5 + c.fx * out * 0.7, vy: rnd(0.25, 0.6),
      s, rx: rnd(0, 3), ry: rnd(0, 3), spin: [rnd(-2, 2), rnd(-2, 2), 0],
      life: rnd(0.6, 0.85), drag: 1.4, move: 'rise', shape: 'swell', color: pick(DUST), heat: -0.12,
    });
  }
  function dustBit(c, p) {
    put('puff', {
      own, x: p.x + rnd(-0.2, 0.2), y: c.ground + 0.1, z: p.z + rnd(-0.2, 0.2),
      ...carry(c, 0.5), vy: rnd(0.2, 0.4), s: rnd(0.22, 0.34), life: rnd(0.4, 0.55), drag: 1.4, move: 'rise', color: pick(DUST), heat: -0.12,
    });
  }
  function pebble(c) {
    const p = atFoot(c), a = rnd(0, 6.28), v = rnd(0.4, 1.0);
    put('box', {
      own, x: p.x, y: c.ground + 0.08, z: p.z,
      vx: Math.cos(a) * v + c.fx * c.speed * 0.15, vz: Math.sin(a) * v + c.fz * c.speed * 0.15, vy: rnd(1.6, 2.6),
      s: rnd(0.1, 0.15), spin: [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)],
      life: rnd(0.6, 0.8), grav: 13, floor: c.ground + 0.05, bounce: 0.4, color: pick(PEBBLE),
    });
  }
  function crack(c) {
    const p = atFoot(c), n = 3 + ((Math.random() * 2) | 0), a0 = rnd(0, 6.28), life = markLife(c, rnd(0.75, 0.9));
    // the trodden patch the crack opens in (lighter earth, so the dark lines read)
    put('scorch', {
      own, x: p.x, y: c.ground + 0.015, z: p.z, s: rnd(0.34, 0.44), ry: rnd(0, 6.28),
      life, reach: false, move: 'still', shape: 'scorch', color: 0x9a6b3a, alpha: 0.8, heat: -0.15,
    });
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * 6.28 + rnd(-0.3, 0.3), l = rnd(0.4, 0.62);
      put('box', {
        own, x: p.x + Math.cos(a) * l * 0.5, y: c.ground + 0.02, z: p.z - Math.sin(a) * l * 0.5,
        sx: l, sy: 0.02, sz: 0.11, ry: a, life, heat: -0.3, reach: false, move: 'still', shape: 'crack', color: i % 2 ? 0x3a2410 : 0x4a2f18,
      });
    }
  }

  function dispose() {
    if (dead) return;
    dead = true;
    releaseOwner(own);
  }

  return { update, dispose, get done() { return dead; } };
}

/** Pieces a second of steady stream gives at full pace (between beats). */
const STREAM = { moc: 18, thuy: 8, hoa: 26, tho: 12, kim: 18 };
