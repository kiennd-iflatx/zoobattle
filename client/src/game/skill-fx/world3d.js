/**
 * The world-space half of the skill effects: the parts that must lie in the world (ground rings, cracks and
 * patches on the road, rising spikes and walls, vines from the road, orbiting stones and swords, the surf wave, a
 * thrown rock, the tornado's foot). Everything is a piece of the shared stage (stage.js: one InstancedMesh per
 * shape for every effect and ride wake, toon shapes with baked tones, self-lit by `heat`, a back-face halo shell
 * at night). The pixel films that play over them are skill-fx/index.js's.
 *
 *   part(name, ctx) → null | { update(t, dt) }   ctx: see index.js `makeCtx`
 *
 * Every piece goes through ctx.spawn (budget + the skill's tag), so a skill that ends early takes its pieces
 * with it (releaseTag) and no skill can flood the stage.
 */
import * as THREE from 'three';
import { orbitSpot, throwAt } from './skill-fx-rules.js';

const TAU = Math.PI * 2;
/** Thrown bodies read at the game camera only past a metre or so: their size over the skill's tier scale. */
const BODY = 1.5;
/** Light puffs of a spell (wind, mist) glow a little at night; grey or brown dust keeps heat -1 and stays dark. */
const AIR = 0.3;
const rnd = (a, b) => a + Math.random() * (b - a);
const _up = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();

/** Turn a piece so its +y runs along (dx, dy, dz). */
function align(q, dx, dy, dz) {
  _v.set(dx, dy, dz);
  if (_v.lengthSq() < 1e-8) _v.set(0, 1, 0);
  _v.normalize();
  q.setFromUnitVectors(_up, _v);
  return q;
}
const ease = k => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.pow(1 - k, 3));
const back = k => { const c = 1.9; const u = Math.min(1, Math.max(0, k)) - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
/** Rise, hold, sink: 0..1 height share of something that pops out of the ground and goes back at its end. */
function riseHold(age, life, up = 0.22, down = 0.25) {
  if (age < up) return back(age / up);
  if (age > life - down) return Math.max(0, (life - age) / down);
  return 1;
}

/* ── Ground marks ─────────────────────────────────────────────── */

function mark(ctx, kind, x, z, size, color, { life = 1.4, alpha = 0.85, heat = 0, shape = 'scorch', ry = rnd(0, TAU), y } = {}) {
  return ctx.spawn(kind, {
    x, y: (y ?? ctx.ground) + 0.05, z, sx: size, sy: 1, sz: size, ry, life, color, alpha, heat, shape, move: 'still', reach: false,
  });
}
function ringOut(ctx, x, z, r, color, life = 0.7, heat = 0.5) {
  return ctx.spawn('ring', { x, y: ctx.ground + 0.08, z, sx: r, sy: 1, sz: r, life, color, heat, shape: 'ring', move: 'still', reach: false });
}
function puffs(ctx, x, z, n, color, { speed = 3, up = 0.8, size = 0.5, life = 0.8, y } = {}) {
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rnd(-0.2, 0.2), v = speed * rnd(0.7, 1.1);
    ctx.spawn('puff', {
      x: x + Math.cos(a) * 0.3, y: (y ?? ctx.ground) + 0.25, z: z + Math.sin(a) * 0.3,
      vx: Math.cos(a) * v, vy: up * rnd(0.6, 1.3), vz: Math.sin(a) * v, drag: 3.2,
      s: size * rnd(0.8, 1.2), life: life * rnd(0.85, 1.1), color, heat: -1, shape: 'swell', move: 'rise', spin: [0, rnd(-2, 2), 0],
    });
  }
}
function chips(ctx, kind, x, y, z, n, colors, { speed = 4, up = 4, size = 0.22, life = 0.8, grav = 14, heat = 0 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), v = speed * rnd(0.4, 1);
    ctx.spawn(kind, {
      x, y: y + 0.2, z, vx: Math.cos(a) * v, vy: up * rnd(0.6, 1.2), vz: Math.sin(a) * v, grav, floor: ctx.ground + 0.08, bounce: 0.3,
      s: size * rnd(0.7, 1.3), life: life * rnd(0.8, 1.15), color: colors[i % colors.length], heat, spin: [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)],
    });
  }
}

/**
 * Ice as a few small blocks lying on the ground (never a crystal bigger than a hand: the old frost drew 0.5-0.9 m
 * spikes and a 2.6 m blob that hid a rider): the toon boxes of game/fx.js shards, in the stage's one box mesh.
 */
const ICE = [0xdcf6ff, 0x9ee4ff, 0xffffff, 0xbfeaff];
function iceShards(ctx, x, z, n, spread) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), d = rnd(0.15, 1) * spread, w = rnd(0.12, 0.2) * Math.min(1.3, ctx.ts), h = rnd(0.1, 0.24) * Math.min(1.3, ctx.ts);
    ctx.spawn('box', { x: x + Math.cos(a) * d, y: ctx.ground + 0.04, z: z + Math.sin(a) * d, sx: w, sy: h, sz: w, ry: rnd(0, TAU), life: rnd(0.9, 1.3), color: ICE[i % ICE.length], alpha: 0.95, heat: 0.35, halo: 1.2, shape: 'hold', reach: false });
  }
}

/* ── Spikes, vines ────────────────────────────────────────────── */

/** A spike out of the ground at (x, z), height h, leaning `lean` radians toward heading a, after `delay`. */
function spike(ctx, x, z, h, w, color, { delay = 0, life = 1.2, lean = 0, a = 0, heat = 0, halo = 0 } = {}) {
  const q = new THREE.Quaternion();
  align(q, Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean));
  return ctx.spawn('spike', {
    x, y: ctx.ground, z, sx: w, sy: h, sz: w, life: life + delay, color, heat, halo, quat: q, shape: 'hold', reach: false,
    script(p) {
      const age = p.age - delay;
      const k = age < 0 ? 0 : riseHold(age, life, 0.16, 0.22);
      p.sy = Math.max(0.001, h * k);
      p.sx = p.sz = Math.max(0.001, w * Math.min(1, k * 1.4));
      if (age >= 0 && age < 0.04 && !p.user) { p.user = 1; chips(ctx, 'rock', x, ctx.ground, z, 2, [ctx.tone.dark, ctx.tone.main], { size: 0.16, speed: 2.5, up: 3.5, life: 0.6 }); }
    },
  });
}

/**
 * A vine rising from (x, z): `n` segments along a curling arc toward heading a, `len` metres, growing over `grow`
 * s, holding, then sinking back. Leaves pop at the joints.
 */
function vine(ctx, x, z, len, a, { delay = 0, life = 1.3, curl = 1.2, n = 5, width = 1, leaves = true } = {}) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, bend = curl * u * u;
    pts.push({ x: x + Math.cos(a) * Math.sin(bend) * u * len * 0.6, y: ctx.ground + Math.cos(bend * 0.8) * u * len, z: z + Math.sin(a) * Math.sin(bend) * u * len * 0.6 });
  }
  for (let i = 0; i < n; i++) {
    const A = pts[i], Bq = pts[i + 1];
    const q = new THREE.Quaternion();
    align(q, Bq.x - A.x, Bq.y - A.y, Bq.z - A.z);
    const span = Math.hypot(Bq.x - A.x, Bq.y - A.y, Bq.z - A.z);
    const w = (0.22 - i * 0.025) * width * 2.2;
    ctx.spawn('vine', {
      x: A.x, y: A.y, z: A.z, sx: w, sy: span, sz: w, quat: q, color: 0xffffff, life: life + delay, shape: 'hold', reach: false,
      script(p) {
        const age = p.age - delay;
        const k = age < 0 ? 0 : Math.min(1, Math.max(0, (riseHold(age, life, 0.3, 0.3) * n - i)));
        p.sy = Math.max(0.001, span * k);
        p.sx = p.sz = k > 0 ? w : 0.001;
      },
    });
    if (leaves && i % 2 === 1) {
      ctx.spawn('leaf', {
        x: Bq.x, y: Bq.y, z: Bq.z, s: 0.32 * width * 1.5, sy: 0.32 * width, life: life + delay - 0.05, color: i % 4 === 1 ? ctx.tone.light : ctx.tone.main,
        ry: a + (i % 4 === 1 ? 1.2 : -1.2), rz: 0.5, shape: 'hold', reach: false,
        script(p) {
          const age = p.age - delay - (i + 1) / n * 0.3;
          const k = age < 0 ? 0 : riseHold(age, life - (i + 1) / n * 0.3, 0.12, 0.25);
          p.sx = 0.001 + 0.5 * width * k; p.sz = 0.001 + 0.3 * width * k; p.sy = 0.001 + 0.3 * width * k;
          p.ry += 0.02;
        },
      });
    }
  }
  // a little puff of soil where it comes out
  ctx.later(delay, () => puffs(ctx, x, z, 3, 0x8c5a2e, { speed: 1.4, size: 0.32, life: 0.5 }));
}

/* ── Lines along the cast (cones, tornado paths) ──────────────── */

function along(ctx, n, fn) {
  const { from, dir, len } = ctx;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, d = u * len;
    fn(from.x + dir.x * d, from.z + dir.z * d, u, i);
  }
}

/* ── Parts ────────────────────────────────────────────────────── */

const PARTS = {
  ring(ctx) {
    const c = ctx.center();
    ringOut(ctx, c.x, c.z, ctx.r * 1.05, ctx.tone.glow, 0.75, 0.7);
    ctx.later(0.1, () => ringOut(ctx, c.x, c.z, ctx.r * 0.75, ctx.tone.light, 0.6, 0.5));
  },
  crack(ctx) {
    const c = ctx.center();
    mark(ctx, 'crack', c.x, c.z, 2.4 * ctx.ts * Math.max(0.6, ctx.r / 2.5), ctx.el === 'kim' ? 0x3a2a10 : 0x3a2616, { alpha: 0.9 });
    if (ctx.el === 'kim') mark(ctx, 'crack', c.x, c.z, 1.6 * ctx.ts, ctx.tone.glow, { alpha: 0.85, heat: 1, life: 0.6 });
  },
  scorch(ctx) {
    const c = ctx.center();
    mark(ctx, 'scorch', c.x, c.z, 1.1 * ctx.ts, 0x4a3a2c, { alpha: 0.38, life: 1.5 });
    mark(ctx, 'crack', c.x, c.z, 1.6 * ctx.ts, 0xff8a2a, { alpha: 0.9, heat: 1, life: 0.9 });
  },
  frost(ctx) {
    const c = ctx.center();
    mark(ctx, 'frost', c.x, c.z, 1.5 * ctx.ts, 0xdcf6ff, { alpha: 0.7, heat: 0.35, life: 1.5 });
    iceShards(ctx, c.x, c.z, ctx.count(9), 1.1 * ctx.ts);
  },
  sparkBurst(ctx) {
    const c = ctx.center();
    chips(ctx, 'star', c.x, ctx.ground + 0.6, c.z, ctx.count(12), [0xffd23f, 0xfff6cc, 0xffffff], { speed: 5, up: 5, size: 0.38 * ctx.ts, life: 0.55, heat: 1, grav: 9 });
    ringOut(ctx, c.x, c.z, 1.8 * ctx.ts, 0xffd23f, 0.45, 1);
  },
  dustRing(ctx) {
    const c = ctx.center();
    puffs(ctx, c.x, c.z, ctx.count(8), ctx.el === 'wind' ? 0xeef2f6 : 0xd9c3a0, { speed: 4 * ctx.ts, size: 0.55 * ctx.ts, life: 0.8 });
  },
  splashRing(ctx) {
    const c = ctx.center();
    ringOut(ctx, c.x, c.z, 1.6 * ctx.ts, 0xc8ecff, 0.7, 0.3);
    chips(ctx, 'gem', c.x, ctx.ground + 0.3, c.z, ctx.count(8), [0x7fd0ff, 0xdcf6ff], { speed: 3, up: 5, size: 0.2, life: 0.7, heat: 0.3 });
  },
  leafRing(ctx) {
    const c = ctx.center();
    for (let i = 0, n = ctx.count(9); i < n; i++) {
      const a = i / n * TAU;
      ctx.spawn('leaf', { x: c.x, y: ctx.ground + 0.9, z: c.z, vx: Math.cos(a) * 3.5, vy: rnd(2, 3.5), vz: Math.sin(a) * 3.5, grav: 3, drag: 2.5, sway: 0.6,
        s: 0.42 * ctx.ts, sy: 0.42 * ctx.ts, life: 1.1, color: i % 2 ? ctx.tone.light : ctx.tone.main, move: 'leaf', spin: [rnd(-4, 4), rnd(-4, 4), 0] });
    }
  },
  vines(ctx) {
    const c = ctx.center();
    const n = ctx.count(5);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rnd(-0.3, 0.3), d = rnd(0.2, 0.9) * ctx.r * 0.6;
      vine(ctx, c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, rnd(1.4, 2.2) * ctx.ts, a, { delay: i * 0.05, life: ctx.sec - 0.1, curl: rnd(0.8, 1.6) });
    }
  },
  scorchLine(ctx) {
    along(ctx, ctx.count(5), (x, z, u, i) => ctx.later(u * 0.4, () => {
      mark(ctx, 'scorch', x, z, (0.6 + u * 0.7) * ctx.ts, 0x4a3a2c, { alpha: 0.35, life: 1.2 });
      ctx.spawn('flame', { x, y: ctx.ground, z, s: 0.5 * ctx.ts, sy: 0.9 * ctx.ts, life: 0.9, color: i % 2 ? 0xffc23d : 0xff8a2a, heat: 1, halo: 1.6, shape: 'flame', move: 'still', reach: false });
    }));
  },
  frostLine(ctx) {
    along(ctx, ctx.count(5), (x, z, u, i) => ctx.later(u * 0.4, () => {
      mark(ctx, 'frost', x, z, (0.6 + u * 0.6) * ctx.ts, 0xdcf6ff, { alpha: 0.7, heat: 0.3, life: 1.3 });
      iceShards(ctx, x, z, 3, 0.5 * ctx.ts);
    }));
  },
  dustLine(ctx) {
    along(ctx, ctx.count(5), (x, z, u) => ctx.later(u * 0.35, () => puffs(ctx, x, z, 2, ctx.el === 'wind' ? 0xeef2f6 : 0xd9c3a0, { speed: 1.5, size: 0.5 * ctx.ts, life: 0.8 })));
  },
  vineLine(ctx) {
    along(ctx, ctx.count(4), (x, z, u, i) => vine(ctx, x, z, (1.0 + u * 0.8) * ctx.ts, ctx.heading + (i % 2 ? 1.2 : -1.2), { delay: u * 0.45, life: 1.0, curl: 1.4, n: 4 }));
  },
  spikeLine(ctx) {
    along(ctx, ctx.count(6), (x, z, u, i) => {
      const side = (i % 2 ? 1 : -1) * 0.35 * ctx.ts;
      spike(ctx, x - ctx.dir.z * side, z + ctx.dir.x * side, (0.9 + u * 1.0) * ctx.ts, (0.45 + u * 0.25) * ctx.ts, i % 2 ? ctx.tone.main : ctx.tone.light,
        { delay: u * 0.4, life: 0.9, lean: 0.35, a: ctx.heading });
    });
  },
  spikeRing(ctx) {
    const c = ctx.center(), n = ctx.count(9);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, rr = ctx.r * 0.75;
      spike(ctx, c.x + Math.cos(a) * rr, c.z + Math.sin(a) * rr, rnd(0.7, 1.1) * ctx.ts, 0.45 * ctx.ts, i % 2 ? ctx.tone.main : ctx.tone.light,
        { delay: 0.06 + i * 0.015, life: 0.8, lean: 0.4, a });
    }
  },
  sproutRing(ctx) {
    const c = ctx.center(), n = ctx.count(10);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, rr = ctx.r * rnd(0.4, 0.9);
      ctx.later(i * 0.04, () => ctx.spawn('sprout', { x: c.x + Math.cos(a) * rr, y: ctx.ground, z: c.z + Math.sin(a) * rr, s: 0.6 * ctx.ts, sy: 0.7 * ctx.ts, life: 1.2,
        color: i % 2 ? ctx.tone.main : ctx.tone.light, ry: rnd(0, TAU), shape: 'sprout', move: 'still', reach: false, heat: 0.15 }));
    }
  },
  puffRing(ctx) {
    const c = ctx.center();
    puffs(ctx, c.x, c.z, ctx.count(10), 0xf4f8fa, { speed: ctx.r * 1.8, size: 0.6 * ctx.ts, life: 0.75, up: 0.4 });
  },
  patch(ctx) {
    const c = ctx.center();
    const T = ctx.tone;
    const col = { hoa: 0x4a2014, thuy: 0xc8ecff, kim: 0xffe08a, moc: 0x5f8a2e, tho: 0x6e4826, wind: 0xe8eef4 }[ctx.el];
    const heat = { hoa: 0.5, thuy: 0.25, kim: 0.6, moc: 0, tho: 0, wind: 0 }[ctx.el];
    // wind lays no disc on the ground (a pale disc under grey puffs read as rocks on a plate): only the edge rings
    if (ctx.el !== 'wind') mark(ctx, ctx.el === 'thuy' ? 'frost' : 'scorch', c.x, c.z, ctx.r * (ctx.el === 'thuy' ? 2.1 : 1), col, { alpha: ctx.el === 'thuy' ? 0.8 : 0.6, heat, life: ctx.sec });
    ringOut(ctx, c.x, c.z, ctx.r, T.glow, 0.6, 0.6);
    // the patch's edge, held for the whole zone: a ring that breathes
    ctx.spawn('ring', { x: c.x, y: ctx.ground + 0.07, z: c.z, sx: ctx.r, sy: 1, sz: ctx.r, life: ctx.sec, color: T.glow, heat: 0.6, alpha: 0.7, move: 'still', reach: false, shape: 'hold',
      script(p) { const s = ctx.r * (0.97 + 0.03 * Math.sin(p.age * 6)); p.sx = p.sz = s; } });
  },
  flames(ctx) {
    const c = ctx.center();
    let acc = 0;
    return {
      update(t, dt) {
        if (t > ctx.sec - 0.3) return;
        acc += dt * ctx.count(14);
        while (acc >= 1) {
          acc--;
          const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * ctx.r * 0.9;
          ctx.spawn('flame', { x: c.x + Math.cos(a) * d, y: ctx.ground, z: c.z + Math.sin(a) * d, s: rnd(0.35, 0.6) * ctx.ts, sy: rnd(0.6, 1.2) * ctx.ts, life: rnd(0.5, 0.8),
            color: Math.random() < 0.5 ? 0xffc23d : 0xff8a2a, heat: 1, halo: 1.5, shape: 'flame', move: 'still', reach: false, ry: rnd(0, TAU) });
          if (Math.random() < 0.3) ctx.spawn('box', { x: c.x + Math.cos(a) * d, y: ctx.ground + 0.5, z: c.z + Math.sin(a) * d, vx: rnd(-0.5, 0.5), vy: rnd(1.5, 2.5), vz: rnd(-0.5, 0.5), drag: 1,
            s: 0.1, life: 0.7, color: 0xffe26b, heat: 1, move: 'rise', spin: [4, 4, 0] });
        }
      },
    };
  },
  iceSpikes(ctx) {
    const c = ctx.center(), n = ctx.count(8);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * ctx.r * 0.85;
      spike(ctx, c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, rnd(0.7, 1.4) * ctx.ts, rnd(0.3, 0.45) * ctx.ts, i % 3 ? 0xbfeaff : 0xffffff,
        { delay: i * 0.05, life: ctx.sec - 0.2, lean: rnd(0.1, 0.45), a, heat: 0.35, halo: 1.4 });
    }
  },
  sparkField(ctx) {
    const c = ctx.center();
    let acc = 0;
    return {
      update(t, dt) {
        if (t > ctx.sec - 0.2) return;
        acc += dt * ctx.count(18);
        while (acc >= 1) {
          acc--;
          const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * ctx.r;
          ctx.spawn('star', { x: c.x + Math.cos(a) * d, y: ctx.ground + rnd(0.2, 1.0), z: c.z + Math.sin(a) * d, s: rnd(0.3, 0.55) * ctx.ts, life: 0.3, color: Math.random() < 0.5 ? 0xffd23f : 0xfff6cc,
            heat: 1, halo: 1.6, bill: true, shape: 'twinkle', move: 'still', reach: false });
        }
      },
    };
  },
  rocksHop(ctx) {
    const c = ctx.center(), n = ctx.count(7);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), d = rnd(0.2, 1) * ctx.r * 0.8;
      ctx.later(rnd(0, 0.5), () => ctx.spawn('rock', { x: c.x + Math.cos(a) * d, y: ctx.ground + 0.1, z: c.z + Math.sin(a) * d, vx: rnd(-1, 1), vy: rnd(3, 5.5), vz: rnd(-1, 1), grav: 14,
        floor: ctx.ground + 0.15, bounce: 0.45, s: rnd(0.3, 0.5) * ctx.ts, life: 1.1, color: i % 2 ? ctx.tone.main : 0x938c7c, spin: [rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)] }));
    }
  },
  /*
   * A zone of wind: swirling air, not things on the ground. Pale curved streaks (thin rods along arcs) spin round the
   * centre and climb as they go, fading in at the bottom and out at the top; leaves and light dust are lifted and
   * carried round with them. Light colours that light themselves a little, so no face goes grey in its own shade.
   */
  windSwirl(ctx) {
    const c = ctx.center(), R = ctx.r, ts = ctx.ts;
    const arcs = ctx.count(6), segs = 5, span = 1.7;
    const fadeIn = a => Math.min(1, a / 0.25), fadeOut = a => Math.min(1, Math.max(0, (ctx.sec - a) / 0.3));
    for (let i = 0; i < arcs; i++) {
      const r0 = R * (0.42 + 0.5 * ((i * 0.618) % 1)), ph = i / arcs, a0 = i / arcs * TAU, w = 3.6 + (i % 3) * 0.6;
      const lift = h => ctx.ground + 0.2 + h * 2.1 * ts, rad = h => r0 * (0.7 + 0.45 * h);
      for (let j = 0; j < segs; j++) {
        const q = new THREE.Quaternion(), thick = 0.2 * ts * (1 - j * 0.15);
        ctx.spawn('box', { x: 0, y: 1e4, z: 0, sx: thick, sy: 0.3, sz: thick, quat: q, life: ctx.sec, color: j < 2 ? 0xffffff : 0xeaf4fb, heat: 0.6, shape: 'hold', reach: false,
          script(p) {
            const h = (p.age * 0.5 + ph) % 1, k = Math.min(1, Math.sin(h * Math.PI) * 1.6) * fadeIn(p.age) * fadeOut(p.age);
            const r = rad(h), y = lift(h), base = a0 + p.age * w;
            const t0 = base - j * span / segs, t1 = base - (j + 1) * span / segs;
            const x0 = c.x + Math.cos(t0) * r, z0 = c.z + Math.sin(t0) * r, x1 = c.x + Math.cos(t1) * r, z1 = c.z + Math.sin(t1) * r;
            const dy = -0.1 * ts; // the tail a little lower: the streak climbs as it turns
            p.x = (x0 + x1) / 2; p.z = (z0 + z1) / 2; p.y = y + dy * (j + 0.5);
            align(q, x0 - x1, -dy, z0 - z1);
            p.sy = Math.max(0.001, Math.hypot(x0 - x1, z0 - z1) * 1.1 * k);
            p.sx = p.sz = Math.max(0.001, thick * k);
          } });
      }
      // a soft puff at the head of the streak: the gust itself
      ctx.spawn('puff', { x: 0, y: 1e4, z: 0, s: 0.4 * ts, life: ctx.sec, color: 0xffffff, heat: 0.5, shape: 'hold', reach: false,
        script(p) {
          const h = (p.age * 0.5 + ph) % 1, k = Math.min(1, Math.sin(h * Math.PI) * 1.6) * fadeIn(p.age) * fadeOut(p.age), a = a0 + p.age * w + 0.12;
          p.x = c.x + Math.cos(a) * rad(h); p.z = c.z + Math.sin(a) * rad(h); p.y = lift(h) + 0.05;
          p.sx = Math.max(0.001, 0.5 * ts * k); p.sy = p.sz = Math.max(0.001, 0.36 * ts * k); p.ry = -a - Math.PI / 2;
        } });
    }
    // leaves and bits lifted and carried round, tumbling: flat chips of the box pool (warm colours: green leaves
    // vanish on grass; no leaf pool of its own, so the zone keeps its draw calls)
    const nl = ctx.count(7), leafCol = [0xe2c25a, 0xf0a040, 0x86c84e, 0xd8733a];
    for (let i = 0; i < nl; i++) {
      const q = new THREE.Quaternion(), ph = (i * 0.37) % 1, rr = R * (0.35 + 0.55 * ((i * 0.53) % 1)), a0 = i / nl * TAU;
      ctx.spawn('box', { x: 0, y: 1e4, z: 0, s: 0.3 * ts, life: ctx.sec, color: leafCol[i % 4], heat: 0.2, quat: q, shape: 'hold', reach: false,
        script(p) {
          const h = (p.age * 0.42 + ph) % 1, k = Math.min(1, Math.sin(h * Math.PI) * 2.2) * fadeIn(p.age) * fadeOut(p.age), a = a0 + p.age * 4.2;
          p.x = c.x + Math.cos(a) * rr * (0.7 + 0.5 * h); p.z = c.z + Math.sin(a) * rr * (0.7 + 0.5 * h); p.y = ctx.ground + 0.25 + h * 2.4 * ts;
          _e.set(p.age * 7 + i, -a, Math.sin(p.age * 9 + i) * 0.9); q.setFromEuler(_e);
          const z = Math.max(0.001, k);
          p.sx = 0.34 * ts * z; p.sy = 0.05 * ts * z; p.sz = 0.22 * ts * z;
        } });
    }
    // light dust whipped round the rim
    let acc = 0;
    return { update(t, dt) {
      if (t > ctx.sec - 0.3) return;
      acc += dt * ctx.count(16);
      while (acc >= 1) {
        acc--;
        const a = rnd(0, TAU), r = R * rnd(0.75, 1.0), v = 3.4 * ts;
        ctx.spawn('puff', { x: c.x + Math.cos(a) * r, y: ctx.ground + 0.15, z: c.z + Math.sin(a) * r, vx: -Math.sin(a) * v, vy: rnd(0.6, 1.4), vz: Math.cos(a) * v, drag: 2.2,
          s: rnd(0.3, 0.48) * ts, life: rnd(0.45, 0.65), color: Math.random() < 0.5 ? 0xf4eee0 : 0xffffff, heat: 0.4, shape: 'swell', move: 'rise', reach: false });
      }
    } };
  },
  puffSwirl(ctx) {
    const n = ctx.count(9);
    for (let i = 0; i < n; i++) {
      ctx.spawn('puff', { x: 0, y: 0, z: 0, s: rnd(0.45, 0.7) * ctx.ts, life: ctx.sec, color: i % 2 ? 0xf4f8fa : 0xdfe6ee, heat: AIR, shape: 'grow', reach: false,
        script(p) {
          const c = ctx.target(), o = orbitSpot(i, n, ctx.r * 0.55 * (0.8 + 0.2 * Math.sin(p.age * 3 + i)), p.age * 4.5, p.age);
          p.x = c.x + o.x; p.z = c.z + o.z; p.y = ctx.ground + 0.3 + (i % 3) * 0.45 + o.bob;
        } });
    }
  },
  rock(ctx) {
    const { from, to } = ctx;
    const fly = ctx.flight;
    ctx.spawn('rock', { x: from.x, y: from.y, z: from.z, s: 0.8 * ctx.ts, life: fly + 0.02, color: ctx.tone.main, shape: 'hold', reach: false,
      script(p) {
        const at = ctx.riding ? ctx.pos(p.age) : throwAt(from, to, p.age / fly, 1.6);
        p.x = at.x; p.y = at.y; p.z = at.z;
        p.rx += 0.25; p.rz += 0.17;
        if (Math.random() < 0.5) ctx.spawn('puff', { x: at.x, y: at.y, z: at.z, s: 0.3 * ctx.ts, life: 0.45, color: 0xd9c3a0, heat: -1, shape: 'swell', move: 'still', reach: false });
      } });
  },
  leafTrail(ctx) {
    let acc = 0;
    return {
      update(t, dt) {
        if (t > ctx.sec) return;
        acc += dt * 22;
        while (acc >= 1) {
          acc--;
          const p = ctx.pos(t);
          ctx.spawn(Math.random() < 0.3 ? 'petal' : 'leaf', { x: p.x, y: p.y + rnd(-0.2, 0.3), z: p.z, vx: rnd(-1, 1), vy: rnd(0, 1), vz: rnd(-1, 1), grav: 2, drag: 2, sway: 0.5,
            s: 0.3 * ctx.ts, sy: 0.3 * ctx.ts, life: 0.8, color: Math.random() < 0.3 ? 0xec8ab0 : Math.random() < 0.5 ? ctx.tone.light : ctx.tone.main, move: 'leaf', spin: [rnd(-5, 5), rnd(-5, 5), 0] });
        }
      },
    };
  },

  /* orbit: things circling the caster (or `follow`) for sec */
  orbitFlames(ctx) { orbit(ctx, 'flame', i => ({ s: 0.5, sy: 0.95, color: i % 2 ? 0xffc23d : 0xff8a2a, heat: 1, halo: 1.7 })); },
  orbitIce(ctx) { orbit(ctx, 'spike', i => ({ s: 0.32, sy: 0.9, color: i % 2 ? 0xbfeaff : 0xffffff, heat: 0.35, halo: 1.5, point: true })); },
  orbitSwords(ctx) { orbit(ctx, 'sword', () => ({ s: 1.1, sy: 1.1, color: 0xffffff, heat: 0.25, halo: 1.25, point: true })); },
  orbitLeaves(ctx) { orbit(ctx, 'leaf', i => ({ s: 0.65, sy: 0.45, color: i % 2 ? ctx.tone.light : ctx.tone.main, flutter: true })); },
  orbitRocks(ctx) { orbit(ctx, 'rock', i => ({ s: 0.6, sy: 0.6, color: i % 2 ? ctx.tone.main : 0x938c7c, tumble: true })); },
  orbitPuffs(ctx) { orbit(ctx, 'puff', i => ({ s: 0.55, sy: 0.55, color: i % 2 ? 0xf4f8fa : 0xdfe6ee, heat: AIR })); },

  /* dash wakes: behind the moving model, for sec */
  wakeFire(ctx) { return wake(ctx, (x, z, h) => {
    ctx.spawn('flame', { x, y: ctx.ground, z, s: 0.45 * ctx.ts, sy: 0.8 * ctx.ts, life: 0.55, color: Math.random() < 0.5 ? 0xffc23d : 0xff8a2a, heat: 1, halo: 1.5, shape: 'flame', move: 'still', reach: false, ry: h });
    if (Math.random() < 0.35) mark(ctx, 'scorch', x, z, 0.6 * ctx.ts, 0x4a3a2c, { alpha: 0.32, life: 0.9 });
  }); },
  wakeWater(ctx) { return wake(ctx, (x, z) => {
    if (Math.random() < 0.4) ringOut(ctx, x, z, 0.9 * ctx.ts, 0xc8ecff, 0.6, 0.2);
    ctx.spawn('gem', { x, y: ctx.ground + 0.3, z, vx: rnd(-1.5, 1.5), vy: rnd(2, 3.5), vz: rnd(-1.5, 1.5), grav: 10, s: 0.16, life: 0.5, color: 0x9ee4ff, heat: 0.3 });
  }); },
  wakeSpark(ctx) { return wake(ctx, (x, z) => {
    ctx.spawn('star', { x: x + rnd(-0.3, 0.3), y: ctx.ground + rnd(0.3, 1.2), z: z + rnd(-0.3, 0.3), s: 0.4 * ctx.ts, life: 0.3, color: Math.random() < 0.5 ? 0xffd23f : 0xfff6cc, heat: 1, halo: 1.5, bill: true, shape: 'twinkle', move: 'still', reach: false });
    if (Math.random() < 0.3) mark(ctx, 'crack', x, z, 0.8 * ctx.ts, 0xffd23f, { alpha: 0.85, heat: 1, life: 0.45 });
  }); },
  wakeLeaf(ctx) { return wake(ctx, (x, z) => {
    ctx.spawn(Math.random() < 0.3 ? 'petal' : 'leaf', { x, y: ctx.ground + rnd(0.3, 0.9), z, vx: rnd(-1, 1), vy: rnd(0.5, 1.5), vz: rnd(-1, 1), grav: 2, drag: 2, sway: 0.5,
      s: 0.32, sy: 0.32, life: 0.8, color: Math.random() < 0.25 ? 0xec8ab0 : Math.random() < 0.5 ? ctx.tone.light : ctx.tone.main, move: 'leaf', spin: [rnd(-5, 5), rnd(-5, 5), 0] });
  }); },
  wakeDust(ctx) { return wake(ctx, (x, z) => puffs(ctx, x, z, 1, ctx.el === 'wind' ? 0xeef2f6 : 0xd9c3a0, { speed: 0.6, size: 0.5 * ctx.ts, life: 0.6, up: 0.6 })); },

  /* walls across the line at `to`, standing for sec */
  wallRock(ctx) { wall(ctx, (x, z, i, n, h, delay) => {
    ctx.spawn('box', { x, y: ctx.ground, z, sx: 0.7 * ctx.ts, sy: h, sz: 0.75 * ctx.ts, ry: ctx.heading + rnd(-0.15, 0.15), life: ctx.sec + delay, color: i % 2 ? ctx.tone.main : 0x938c7c, shape: 'hold', reach: false,
      script: rising(ctx, h, delay) });
    ctx.spawn('rock', { x, y: ctx.ground, z, s: 0.62 * ctx.ts, life: ctx.sec + delay, color: ctx.tone.light, shape: 'hold', reach: false, ry: rnd(0, TAU),
      script: rising(ctx, h, delay, 0.75) });
  }); },
  wallIce(ctx) { wall(ctx, (x, z, i, n, h, delay) => {
    ctx.spawn('glass', { x, y: ctx.ground, z, sx: 0.78 * ctx.ts, sy: h, sz: 0.7 * ctx.ts, ry: ctx.heading, life: ctx.sec + delay, color: 0xbfeaff, alpha: 0.72, heat: 0.3, shape: 'hold', reach: false,
      script: rising(ctx, h, delay) });
    spike(ctx, x, z, h * 1.25, 0.42 * ctx.ts, 0xffffff, { delay, life: ctx.sec, lean: rnd(-0.2, 0.2), a: ctx.heading, heat: 0.35, halo: 1.4 });
  }); },
  wallSwords(ctx) { wall(ctx, (x, z, i, n, h, delay) => {
    const q = new THREE.Quaternion();
    align(q, Math.cos(ctx.heading) * 0.25 * (i % 2 ? 1 : -1), -1, Math.sin(ctx.heading) * 0.25 * (i % 2 ? 1 : -1));
    const y0 = ctx.ground + h + 4;
    ctx.spawn('sword', { x, y: y0, z, s: 1.6 * ctx.ts, sy: 1.6 * ctx.ts, quat: q, life: ctx.sec + delay, color: 0xffffff, heat: 0.25, halo: 1.2, shape: 'hold', reach: false,
      script(p) {
        const age = p.age - delay;
        const k = age < 0 ? 0 : Math.min(1, age / 0.18);
        p.y = age < 0 ? 1e4 : y0 + (ctx.ground + 1.1 * ctx.ts - y0) * k * k;
        if (k >= 1 && !p.user) { p.user = 1; chips(ctx, 'star', x, ctx.ground + 0.2, z, 3, [0xffd23f, 0xfff6cc], { size: 0.25, speed: 2.5, up: 2.5, life: 0.4, heat: 1 }); mark(ctx, 'crack', x, z, 0.9, 0x3a2a10, { life: ctx.sec }); }
      } });
  }, 5); },
  wallVines(ctx) { wall(ctx, (x, z, i, n, h, delay) => {
    vine(ctx, x, z, h * 1.25, ctx.heading + (i % 2 ? 0.6 : -0.6) + Math.PI / 2, { delay, life: ctx.sec, curl: 0.6, n: 4, width: 1.2 });
  }, 6); },
  wallFire(ctx) {
    let acc = 0;
    const w = ctx.wallWidth();
    return { update(t, dt) {
      if (t > ctx.sec - 0.25) return;
      acc += dt * ctx.count(26);
      while (acc >= 1) {
        acc--;
        const u = rnd(-0.5, 0.5), c = ctx.center();
        const x = c.x - ctx.dir.z * u * w, z = c.z + ctx.dir.x * u * w;
        ctx.spawn('flame', { x, y: ctx.ground, z, s: rnd(0.45, 0.7) * ctx.ts, sy: rnd(1.1, 2.0) * ctx.ts * (1 - Math.abs(u) * 0.6), life: rnd(0.45, 0.7),
          color: Math.random() < 0.5 ? 0xffc23d : 0xff8a2a, heat: 1, halo: 1.5, shape: 'flame', move: 'still', reach: false, ry: rnd(0, TAU) });
      }
    } };
  },
  wallPuffs(ctx) { wall(ctx, (x, z, i, n, h, delay) => {
    for (let k = 0; k < 3; k++) ctx.spawn('puff', { x, y: ctx.ground + 0.4 + k * 0.6, z, s: 0.8 * ctx.ts, life: ctx.sec + delay, color: k % 2 ? 0xf4f8fa : 0xdfe6ee, heat: AIR, shape: 'hold', reach: false,
      script(p) { const age = p.age - delay; const s = age < 0 ? 0.001 : 0.8 * ctx.ts * riseHold(age, ctx.sec, 0.2, 0.3); p.sx = p.sy = p.sz = s; p.ry += 0.05; p.x = x + Math.sin(p.age * 5 + k) * 0.15; } });
  }); },

  /* snares round the target (follow, or `to`) */
  vineWrap(ctx) {
    const n = ctx.count(4);
    for (let i = 0; i < n; i++) {
      const segs = 6, life = ctx.sec;
      for (let s = 0; s < segs; s++) {
        const q = new THREE.Quaternion();
        ctx.spawn('vine', { x: 0, y: 0, z: 0, sx: 0.26, sy: 0.5, sz: 0.26, quat: q, color: 0xffffff, life, shape: 'hold', reach: false,
          script(p) {
            const c = ctx.target(), r = 0.65 * ctx.ts;
            const a0 = i / n * TAU + s * 0.75, a1 = a0 + 0.75, y0 = s * 0.28, y1 = y0 + 0.28;
            const grow = Math.min(1, Math.max(0, riseHold(p.age, life, 0.35, 0.3) * segs - s));
            const x0 = c.x + Math.cos(a0) * r, z0 = c.z + Math.sin(a0) * r, x1 = c.x + Math.cos(a1) * r, z1 = c.z + Math.sin(a1) * r;
            p.x = x0; p.y = ctx.ground + y0; p.z = z0;
            align(q, x1 - x0, y1 - y0, z1 - z0);
            p.sy = Math.max(0.001, Math.hypot(x1 - x0, y1 - y0, z1 - z0) * grow);
            p.sx = p.sz = grow > 0 ? 0.26 : 0.001;
          } });
      }
    }
    PARTS.vines({ ...ctx, r: 1.6 * ctx.ts, center: ctx.target });
  },
  iceBlock(ctx) {
    const s = 1.6 * ctx.ts;
    ctx.spawn('glass', { x: 0, y: 0, z: 0, sx: s, sy: s * 1.25, sz: s, life: ctx.sec, color: 0xbfeaff, alpha: 0.5, heat: 0.3, halo: 1.08, shape: 'hold', reach: false,
      script(p) { const c = ctx.target(), k = riseHold(p.age, ctx.sec, 0.18, 0.12); p.x = c.x; p.z = c.z; p.y = ctx.ground + s * 0.62 * k; p.sy = Math.max(0.001, s * 1.25 * k); p.ry = 0.3; } });
    const c = ctx.target();
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU;
      spike(ctx, c.x + Math.cos(a) * s * 0.62, c.z + Math.sin(a) * s * 0.62, rnd(0.6, 1.0) * ctx.ts, 0.3 * ctx.ts, 0xffffff, { life: ctx.sec, lean: 0.5, a, heat: 0.35, halo: 1.4 });
    }
    mark(ctx, 'frost', c.x, c.z, 3.2 * ctx.ts, 0xdcf6ff, { alpha: 0.8, heat: 0.3, life: ctx.sec });
    ctx.later(ctx.sec - 0.1, () => { const e = ctx.target(); chips(ctx, 'gem', e.x, ctx.ground + 0.6, e.z, ctx.count(10), [0xdcf6ff, 0x9ee4ff, 0xffffff], { speed: 4, up: 5, size: 0.3, life: 0.7, heat: 0.3 }); });
  },
  /**
   * A protective dome round a body and its mount (ctx.opts.model; size { len, wid, hgt }): one 'bubble' piece set from
   * the model's own place every frame, a slow pulse, a ground ring under it; `pop()` flashes it out with a burst.
   */
  shieldDome(ctx) {
    const m = ctx.opts.model, D = ctx.opts.dome || {};
    const len = D.len || 3.6, wid = D.wid || 2.4, hgt = D.hgt || 2.8;
    const tint = 0x8fd4ff;
    let popAt = -1;
    const base = () => {
      const g = m.g.position, a = m._mount, ay = a ? a.g.position : null;
      const x = ay ? (g.x + ay.x) / 2 : g.x, z = ay ? (g.z + ay.z) / 2 : g.z;
      return { x, z, y: m.groundY !== undefined ? m.groundY : (ay ? ay.y : g.y - 0.9) };
    };
    const heading = () => (m.heading !== undefined ? m.heading : m.g.rotation.y);
    const dome = ctx.spawn('bubble', { x: 0, y: 1e4, z: 0, sx: len, sy: hgt, sz: wid, life: ctx.sec, color: tint, alpha: 0.22, heat: 0.5, halo: 1.05, shape: 'hold', reach: false,
      script(p) {
        const b = base(), k = Math.min(1, p.age / 0.2), pulse = Math.sin(p.age * 5);
        const pop = popAt < 0 ? 0 : Math.min(1, (p.age - popAt) / 0.22);
        const s = (0.6 + 0.4 * ease(k)) * (1 + 0.025 * pulse) * (1 + pop * 0.35);
        p.x = b.x; p.z = b.z; p.y = b.y + hgt * 0.42 * s; p.ry = heading();
        p.sx = len * s; p.sy = hgt * s; p.sz = wid * s;
        p.alpha = (0.2 + 0.06 * pulse) * (1 - pop) + (popAt >= 0 && pop < 0.3 ? 0.3 : 0);
        if (popAt >= 0 && pop >= 1) p.life = p.age + 0.001;
      } });
    const ring = ctx.spawn('ring', { x: 0, y: 1e4, z: 0, sx: len * 0.55, sy: 1, sz: len * 0.55, life: ctx.sec, color: tint, alpha: 0.6, heat: 0.6, shape: 'hold', reach: false,
      script(p) { const b = base(); p.x = b.x; p.z = b.z; p.y = b.y + 0.08; p.sx = p.sz = len * (0.5 + 0.03 * Math.sin(p.age * 5)); } });
    ctx.later(Math.max(0.1, ctx.sec - 0.15), () => { const b = base(); chips(ctx, 'gem', b.x, b.y + hgt * 0.5, b.z, ctx.count(8), [0xdff4ff, tint, 0xffffff], { speed: 3, up: 2, size: 0.22, life: 0.5, heat: 0.4 }); });
    return {
      update() { /* the pieces step themselves */ },
      pop() {
        if (popAt >= 0 || !dome) return;
        popAt = dome.age;
        const b = base();
        chips(ctx, 'gem', b.x, b.y + hgt * 0.5, b.z, ctx.count(14), [0xdff4ff, tint, 0xffffff], { speed: 6, up: 3, size: 0.3, life: 0.6, heat: 0.5 });
        ringOut(ctx, b.x, b.z, len * 0.8, 0xdff4ff, 0.45, 0.8);
        if (ring) ring.life = Math.min(ring.life, ring.age + 0.2);
      },
    };
  },
  cage(ctx) {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const q = new THREE.Quaternion();
      ctx.spawn('sword', { x: 0, y: 1e4, z: 0, s: 1.5 * ctx.ts, sy: 1.5 * ctx.ts, quat: q, life: ctx.sec, color: 0xffffff, heat: 0.3, halo: 1.2, shape: 'hold', reach: false,
        script(p) {
          const c = ctx.target(), a = i / n * TAU + 0.2, r = 1.0 * ctx.ts;
          const delay = i * 0.04, k = Math.min(1, Math.max(0, (p.age - delay) / 0.16));
          p.x = c.x + Math.cos(a) * r; p.z = c.z + Math.sin(a) * r;
          p.y = p.age < delay ? 1e4 : ctx.ground + 1.3 * ctx.ts + (1 - k * k) * 5;
          align(q, -Math.cos(a) * 0.18, -1, -Math.sin(a) * 0.18);
        } });
    }
    const c = ctx.target();
    ctx.later(0.3, () => { ringOut(ctx, c.x, c.z, 1.4 * ctx.ts, 0xffd23f, 0.6, 0.8); mark(ctx, 'crack', c.x, c.z, 2.4 * ctx.ts, 0xffd23f, { heat: 1, alpha: 0.8, life: ctx.sec - 0.3 }); });
  },
  jaws(ctx) {
    const c = ctx.target(), n = ctx.count(8);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, r = 1.0 * ctx.ts;
      spike(ctx, c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, rnd(1.1, 1.5) * ctx.ts, 0.5 * ctx.ts, i % 2 ? ctx.tone.main : ctx.tone.light,
        { delay: i * 0.02, life: ctx.sec, lean: 0.55, a: a + Math.PI });
    }
    mark(ctx, 'crack', c.x, c.z, 3 * ctx.ts, 0x3a2616, { life: ctx.sec });
  },
  flameRing(ctx) {
    let acc = 0;
    return { update(t, dt) {
      if (t > ctx.sec - 0.25) return;
      acc += dt * ctx.count(20);
      while (acc >= 1) {
        acc--;
        const c = ctx.target(), a = rnd(0, TAU), r = 1.1 * ctx.ts;
        ctx.spawn('flame', { x: c.x + Math.cos(a) * r, y: ctx.ground, z: c.z + Math.sin(a) * r, s: 0.45 * ctx.ts, sy: rnd(0.8, 1.3) * ctx.ts, life: 0.5,
          color: Math.random() < 0.5 ? 0xffc23d : 0xff8a2a, heat: 1, halo: 1.5, shape: 'flame', move: 'still', reach: false });
      }
    } };
  },

  /* surf: a wave crest rolling from → to over sec, the rider (follow) on it */
  wave(ctx) {
    const col = { thuy: 0x4fa9df, hoa: 0xe8603c, tho: 0xb8834c, moc: 0x5fa836, kim: 0xe2b23a, wind: 0xe8eef4 }[ctx.el];
    const heat = { thuy: 0.1, hoa: 0.8, tho: 0, moc: 0, kim: 0.35, wind: 0 }[ctx.el];
    const n = Math.max(3, Math.round(ctx.wallWidth() / 1.0));
    const w = ctx.wallWidth();
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0 : i / (n - 1) - 0.5;
      ctx.spawn('wave', { x: 0, y: 0, z: 0, sx: w / n * 1.05, sy: 1.3 * ctx.ts * (1 - Math.abs(u) * 0.7), sz: 1.4 * ctx.ts, life: ctx.sec, color: col, heat, halo: heat > 0.3 ? 1.08 : 0,
        ry: ctx.heading + Math.PI / 2, shape: 'grow', reach: false,
        script(p) {
          const c = ctx.pos(p.age);
          p.x = c.x - ctx.dir.z * u * w + ctx.dir.x * 0.2; p.z = c.z + ctx.dir.x * u * w + ctx.dir.z * 0.2;
          p.y = ctx.ground - 0.1 + Math.sin(p.age * 9 + i) * 0.06;
        } });
    }
    let acc = 0;
    return { update(t, dt) {
      if (t > ctx.sec - 0.1) return;
      acc += dt * ctx.count(26);
      const c = ctx.pos(t);
      while (acc >= 1) {
        acc--;
        const u = rnd(-0.5, 0.5);
        const x = c.x - ctx.dir.z * u * w, z = c.z + ctx.dir.x * u * w;
        const foam = ctx.el === 'thuy' || ctx.el === 'wind';
        ctx.spawn(foam ? 'puff' : ctx.el === 'hoa' ? 'flame' : ctx.el === 'moc' ? 'leaf' : 'rock', {
          x, y: ctx.ground + 1.2 * ctx.ts, z, vx: ctx.dir.x * 2 + rnd(-0.6, 0.6), vy: rnd(1, 2.4), vz: ctx.dir.z * 2 + rnd(-0.6, 0.6), grav: foam ? 3 : 9, drag: 1.5,
          s: rnd(0.25, 0.42) * ctx.ts, sy: rnd(0.25, 0.42) * ctx.ts, life: 0.55, color: foam ? 0xffffff : ctx.el === 'hoa' ? 0xffc23d : ctx.tone.light, heat: ctx.el === 'hoa' ? 1 : foam ? -1 : 0,
          shape: foam ? 'swell' : 'life', move: ctx.el === 'moc' ? 'leaf' : 'fall', spin: [rnd(-5, 5), rnd(-5, 5), 0],
        });
        if (ctx.el === 'thuy' && Math.random() < 0.5) ctx.spawn('gem', { x, y: ctx.ground + 1.1 * ctx.ts, z, vx: ctx.dir.x * 3 + rnd(-1, 1), vy: rnd(2, 4), vz: ctx.dir.z * 3 + rnd(-1, 1), grav: 10, s: 0.18, life: 0.5, color: 0x9ee4ff, heat: 0.3 });
      }
    } };
  },

  /* tornado foot: a ring and debris whirling round the moving funnel */
  swirl(ctx) {
    const n = ctx.count(10);
    const kinds = { hoa: 'flame', thuy: 'gem', tho: 'rock', moc: 'leaf', kim: 'star', wind: 'leaf' };
    for (let i = 0; i < n; i++) {
      const kind = i % 3 === 0 ? 'box' : kinds[ctx.el];
      ctx.spawn(kind, { x: 0, y: 0, z: 0, s: (kind === 'box' ? 0.22 : 0.36) * ctx.ts, sy: (kind === 'box' ? 0.22 : 0.36) * ctx.ts, life: ctx.sec, color: kind === 'box' ? 0x8c5a2e : ctx.tone.light,
        heat: ctx.el === 'hoa' || ctx.el === 'kim' ? 1 : 0, halo: ctx.el === 'kim' ? 1.4 : 0, bill: kind === 'star', shape: 'grow', reach: false,
        script(p) {
          const c = ctx.pos(p.age), h = ((p.age * 0.9 + i / n) % 1);
          const o = orbitSpot(i, n, funnelR(h, ctx.ts) * 1.25 + 0.35 * ctx.ts, p.age * (5 - h * 2), p.age);
          p.x = c.x + o.x; p.z = c.z + o.z; p.y = ctx.ground + 0.2 + h * FUNNEL.h * ctx.ts;
          p.rx += 0.2; p.ry += 0.3;
        } });
    }
    ctx.spawn('ring', { x: 0, y: 0, z: 0, sx: 1.6 * ctx.ts, sy: 1, sz: 1.6 * ctx.ts, life: ctx.sec, color: ctx.tone.light, heat: 0.3, alpha: 0.7, move: 'still', reach: false, shape: 'hold',
      script(p) { const c = ctx.pos(p.age); p.x = c.x; p.z = c.z; p.y = ctx.ground + 0.07; const s = 1.6 * ctx.ts * (0.92 + 0.08 * Math.sin(p.age * 14)); p.sx = p.sz = s; } });
    let acc = 0;
    return { update(t, dt) {
      if (t > ctx.sec - 0.2) return;
      acc += dt * 10;
      const c = ctx.pos(t);
      while (acc >= 1) { acc--; puffs(ctx, c.x, c.z, 1, ctx.el === 'tho' ? 0xd9c3a0 : 0xeef2f6, { speed: 2.5, size: 0.45 * ctx.ts, life: 0.6, up: 0.5 }); }
    } };
  },

  /* ── projectiles: a body flying along the throw, a trail behind ── */
  fireBall(ctx) {
    const ts = ctx.ts * BODY;
    return flying(ctx, [
      { kind: 'puff', o: { s: 0.62 * ts, color: 0xffe26b, heat: 1, halo: 1.6 }, spin: 9 },
      { kind: 'puff', o: { s: 0.86 * ts, color: 0xff8a2a, heat: 1, halo: 1.35 }, spin: -6 },
      ...[0, 1, 2].map(i => ({ kind: 'flame', o: { sx: (0.62 - i * 0.12) * ts, sy: (1.3 - i * 0.25) * ts, sz: (0.62 - i * 0.12) * ts, color: i ? 0xf2561d : 0xff8a2a, heat: 1, halo: 1.5 },
        back: 0.25 + i * 0.32, tail: true, side: (i - 1) * 0.18 })),
    ], { rate: 46, emit(c, v) {
      const r = Math.random();
      if (r < 0.55) ctx.spawn('flame', { x: c.x + rnd(-0.2, 0.2), y: c.y + rnd(-0.2, 0.2), z: c.z + rnd(-0.2, 0.2), vy: rnd(0.4, 1.2), drag: 2, s: rnd(0.3, 0.5) * ts, sy: rnd(0.5, 0.8) * ts,
        life: rnd(0.3, 0.45), color: r < 0.25 ? 0xffc23d : 0xf2561d, heat: 1, halo: 1.4, shape: 'flame', move: 'rise' });
      else if (r < 0.8) ctx.spawn('puff', { x: c.x - v.x * 0.1, y: c.y, z: c.z - v.z * 0.1, vy: rnd(0.6, 1.2), drag: 1.5, s: rnd(0.32, 0.5) * ts, life: 0.6, color: 0x8a7e86, heat: -1, shape: 'swell', move: 'rise' });
      else ctx.spawn('box', { x: c.x, y: c.y, z: c.z, vx: rnd(-1.5, 1.5), vy: rnd(0.5, 2.5), vz: rnd(-1.5, 1.5), grav: 4, s: 0.1 * ts, life: 0.5, color: 0xffe26b, heat: 1, spin: [6, 6, 0] });
    } });
  },
  iceLance(ctx) {
    const ts = ctx.ts * BODY;
    return flying(ctx, [
      { kind: 'spike', o: { sx: 0.55 * ts, sy: 2.0 * ts, sz: 0.55 * ts, color: 0xdcf6ff, heat: 0.45, halo: 1.12 }, point: true, back: 1.0 },
      { kind: 'spike', o: { sx: 0.3 * ts, sy: 1.1 * ts, sz: 0.3 * ts, color: 0x9ee4ff, heat: 0.45 }, point: true, back: 1.5, roll: 0.8 },
      { kind: 'gem', o: { s: 0.5 * ts, color: 0xffffff, heat: 0.6, halo: 1.3 }, back: 0.95, spin: 8 },
    ], { rate: 34, emit(c) {
      if (Math.random() < 0.6) ctx.spawn('gem', { x: c.x + rnd(-0.2, 0.2), y: c.y + rnd(-0.2, 0.2), z: c.z + rnd(-0.2, 0.2), vy: rnd(-0.6, 0.4), grav: 3, s: rnd(0.12, 0.22) * ts, life: 0.45,
        color: Math.random() < 0.5 ? 0xdcf6ff : 0x9ee4ff, heat: 0.5, spin: [8, 8, 0] });
      else ctx.spawn('puff', { x: c.x, y: c.y, z: c.z, s: 0.3 * ts, life: 0.4, color: 0xf0fbff, heat: AIR, shape: 'swell', move: 'still' });
    } });
  },
  bladeDisc(ctx) {
    const ts = ctx.ts * BODY, gold = ctx.el === 'kim';
    return flying(ctx, [0, 1, 2, 3].map(i => ({ kind: 'sword', o: { s: 1.05 * ts, sy: 1.05 * ts, color: gold ? 0xffe08a : 0xffffff, heat: 0.45, halo: 1.25 },
      wheel: i / 4 * TAU })).concat([{ kind: 'gem', o: { s: 0.45 * ts, color: gold ? 0xffd23f : 0xf4f8fa, heat: 0.9, halo: 1.5 }, spin: 10 }]),
    { rate: 30, emit(c) {
      ctx.spawn('star', { x: c.x + rnd(-0.3, 0.3), y: c.y + rnd(-0.3, 0.3), z: c.z + rnd(-0.3, 0.3), s: rnd(0.25, 0.4) * ts, life: 0.35, color: gold ? (Math.random() < 0.5 ? 0xffd23f : 0xfff6cc) : 0xffffff,
        heat: 1, halo: 1.5, bill: true, shape: 'twinkle', move: 'still' });
    } });
  },
  seedPod(ctx) {
    const ts = ctx.ts * BODY;
    return flying(ctx, [
      { kind: 'gem', o: { s: 0.62 * ts, color: 0x86c84e, heat: 0.35, halo: 1.3 }, spin: 7 },
      ...[0, 1, 2, 3, 4].map(i => ({ kind: i % 2 ? 'leaf' : 'petal', o: { s: 0.5 * ts, sy: 0.38 * ts, color: i % 2 ? 0x5fa836 : 0xec8ab0, heat: 0.1 }, orbit: { i, n: 5, r: 0.55 * ts, w: 14 } })),
    ], { rate: 0, emit() {} });
  },
  windBall(ctx) {
    const ts = ctx.ts * BODY;
    return flying(ctx, [0, 1, 2, 3, 4, 5].map(i => ({ kind: 'puff', o: { s: (0.42 + (i % 2) * 0.16) * ts, color: i % 2 ? 0xffffff : 0xdfe6ee, heat: AIR }, orbit: { i, n: 6, r: 0.5 * ts, w: 16 } })),
      { rate: 28, emit(c) {
        ctx.spawn('puff', { x: c.x + rnd(-0.25, 0.25), y: c.y + rnd(-0.2, 0.2), z: c.z + rnd(-0.25, 0.25), s: rnd(0.25, 0.4) * ts, life: 0.45, color: 0xf4f8fa, heat: AIR, shape: 'swell', move: 'still' });
        if (Math.random() < 0.3) ctx.spawn('leaf', { x: c.x, y: c.y, z: c.z, vx: rnd(-2, 2), vy: rnd(0, 2), vz: rnd(-2, 2), drag: 2, grav: 2, sway: 0.5, s: 0.25 * ts, sy: 0.25 * ts, life: 0.6, color: 0x86c84e, move: 'leaf', spin: [5, 5, 0] });
      } });
  },

  /* ── strikes from the sky at `to` ── */
  bolt(ctx) {
    const c = ctx.to, top = ctx.ground + 11;
    const flash = (delay, w) => ctx.later(delay, () => {
      const pts = zigzag({ x: c.x + rnd(-1.5, 1.5), y: top, z: c.z + rnd(-1.5, 1.5) }, { x: c.x, y: ctx.ground, z: c.z }, 9, 0.9 * ctx.ts);
      chain(ctx, pts, { w: w * ctx.ts, life: 0.22, color: 0xfff0a0, heat: 1, halo: 1.9 });
      // a fork or two off the main bolt
      for (let b = 0; b < 2; b++) {
        const k = 2 + Math.floor(Math.random() * 4), p = pts[k];
        chain(ctx, zigzag(p, { x: p.x + rnd(-2.2, 2.2), y: p.y - rnd(1.8, 3), z: p.z + rnd(-2.2, 2.2) }, 4, 0.5), { w: w * 0.6 * ctx.ts, life: 0.18, color: 0xffd23f, heat: 1, halo: 1.6 });
      }
    });
    flash(0, 0.3); flash(0.12, 0.22); flash(0.26, 0.16);
    ctx.later(0.02, () => {
      chips(ctx, 'star', c.x, ctx.ground + 0.2, c.z, ctx.count(10), [0xffd23f, 0xfff6cc], { speed: 5, up: 5, size: 0.3 * ctx.ts, life: 0.5, heat: 1, grav: 10 });
      ringOut(ctx, c.x, c.z, 2.2 * ctx.ts, 0xffd23f, 0.5, 1);
    });
  },
  /*
   * A meteor coming in at a slant (from behind the caster's side, ~50° down), a flaming rock: a few tongues of fire
   * licking back off it, a short broken trail of embers and smoke puffs that are dragged along and fall behind (the
   * trail never reaches a third of the fall: no column of fire), its shadow growing on the ground, then the impact.
   */
  meteor(ctx) {
    const c = ctx.to, fall = 0.5, ts = ctx.ts;
    const px = -ctx.dir.z, pz = ctx.dir.x; // across the cast: the meteor comes from the caster's side, a little aside
    const sx = c.x - ctx.dir.x * 5.5 + px * 2.2, sz = c.z - ctx.dir.z * 5.5 + pz * 2.2, sy = ctx.ground + 8;
    const ey = ctx.ground + 0.45;
    // nearly steady speed (a little faster at the end): a slow start would bunch the trail into a clump up high
    const kAt = t => { const u = Math.min(1, t / fall); return u * (0.75 + 0.25 * u); };
    const at = k => ({ x: sx + (c.x - sx) * k, y: sy + (ey - sy) * k, z: sz + (c.z - sz) * k });
    const L = Math.hypot(c.x - sx, ey - sy, c.z - sz), vx = (c.x - sx) / L, vy = (ey - sy) / L, vz = (c.z - sz) / L;
    const speed = L / fall;
    // the shadow it throws on the ground where it will land
    ctx.spawn('scorch', { x: c.x, y: ctx.ground + 0.05, z: c.z, sx: 0.2, sy: 1, sz: 0.2, life: fall, color: 0x2e2a26, alpha: 0.32, shape: 'hold', move: 'still', reach: false,
      script(p) { const s = (0.25 + 0.85 * kAt(p.age)) * ts; p.sx = p.sz = s; } });
    ctx.spawn('rock', { x: sx, y: sy, z: sz, s: 1.4 * ts, life: fall, color: 0x5a3426, heat: 0.6, halo: 1.2, shape: 'hold', reach: false,
      script(p) { const q = at(kAt(p.age)); p.x = q.x; p.y = q.y; p.z = q.z; p.rx += 0.3; p.rz += 0.2; } });
    // fire licking back off the rock: tongues turned against the flight, a little apart
    for (let i = 0; i < 3; i++) {
      const q = new THREE.Quaternion();
      align(q, -vx, -vy, -vz);
      const side = (i - 1) * 0.34 * ts, back = (0.2 + (i === 1 ? 0 : 0.14)) * ts;
      ctx.spawn('flame', { x: sx, y: sy, z: sz, sx: (i === 1 ? 1.15 : 0.8) * ts, sy: (i === 1 ? 2.1 : 1.4) * ts, sz: (i === 1 ? 1.15 : 0.8) * ts, quat: q, life: fall,
        color: i === 1 ? 0xffa02a : 0xf2561d, heat: 1, halo: 1.3, shape: 'flame', reach: false,
        script(p) { const o = at(kAt(p.age)); p.x = o.x - vx * back + px * side; p.y = o.y - vy * back; p.z = o.z - vz * back + pz * side; } });
    }
    let acc = 0, gap = 0;
    return { update(t, dt) {
      if (t > fall - 0.03) return;
      acc += dt * 44;
      const o = at(kAt(t));
      while (acc >= 1) {
        acc--;
        // a broken trail: now and then a beat with nothing
        if (gap > 0) { gap--; continue; }
        if (Math.random() < 0.18) { gap = 1; continue; }
        // dragged along at most of the meteor's speed, slowing down: it falls behind and is gone in a fraction of a second
        const drag = { vx: vx * speed * 0.62, vy: vy * speed * 0.62, vz: vz * speed * 0.62, drag: 4 };
        if (Math.random() < 0.62) {
          ctx.spawn('flame', { x: o.x + rnd(-0.35, 0.35) * ts, y: o.y + rnd(-0.1, 0.4) * ts, z: o.z + rnd(-0.35, 0.35) * ts, ...drag, s: rnd(0.32, 0.5) * ts, sy: rnd(0.5, 0.75) * ts,
            life: rnd(0.16, 0.24), color: Math.random() < 0.5 ? 0xffc23d : 0xff8a2a, heat: 1, shape: 'flame', move: 'rise', reach: false });
        } else {
          ctx.spawn('puff', { x: o.x - vx * 0.4 * ts, y: o.y - vy * 0.4 * ts + 0.15, z: o.z - vz * 0.4 * ts, ...drag, s: rnd(0.42, 0.62) * ts, life: rnd(0.2, 0.28),
            color: 0x7a6e70, heat: -1, shape: 'life', move: 'rise', reach: false });
        }
      }
      if (t + dt > fall - 0.03) { rocksHopAt(ctx, c, 6); puffs(ctx, c.x, c.z, ctx.count(6), 0x8a7e76, { speed: 4 * ts, size: 0.55 * ts, life: 0.6, up: 0.6 }); }
    } };
  },
  icicle(ctx) {
    const c = ctx.to, fall = 0.38, h = 2.4 * ctx.ts;
    const q = new THREE.Quaternion();
    align(q, 0, -1, 0);
    ctx.spawn('spike', { x: c.x, y: ctx.ground + 10, z: c.z, sx: 0.8 * ctx.ts, sy: h, sz: 0.8 * ctx.ts, quat: q, life: 0.75, color: 0xdcf6ff, heat: 0.45, halo: 1.12, shape: 'hold', reach: false,
      script(p) {
        const k = Math.min(1, p.age / fall);
        p.y = ctx.ground + h * 0.85 + (10 - h * 0.85) * (1 - k * k);
        if (p.age > 0.62 && !p.user) {
          p.user = 1; p.life = p.age + 0.01;
          chips(ctx, 'gem', c.x, ctx.ground + h * 0.5, c.z, ctx.count(14), [0xdcf6ff, 0x9ee4ff, 0xffffff], { speed: 4.5, up: 5, size: 0.3 * ctx.ts, life: 0.7, heat: 0.4 });
        }
      } });
    ctx.later(fall, () => {
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU + rnd(-0.3, 0.3), d = rnd(0.6, 1.2) * ctx.ts;
        spike(ctx, c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, rnd(0.6, 1.0) * ctx.ts, 0.32 * ctx.ts, 0xbfeaff, { life: 0.9, lean: 0.55, a, heat: 0.35, halo: 1.4 });
      }
      ringOut(ctx, c.x, c.z, 2 * ctx.ts, 0xdcf6ff, 0.55, 0.4);
    });
  },
  earthSpikes(ctx) {
    const c = ctx.to;
    spike(ctx, c.x, c.z, 2.6 * ctx.ts, 1.05 * ctx.ts, ctx.tone.main, { life: 1.2, lean: 0.08, a: ctx.heading });
    const n = ctx.count(7);
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rnd(-0.2, 0.2), d = rnd(0.8, 1.3) * ctx.ts;
      spike(ctx, c.x + Math.cos(a) * d, c.z + Math.sin(a) * d, rnd(1.1, 1.7) * ctx.ts, rnd(0.5, 0.7) * ctx.ts, i % 2 ? ctx.tone.light : 0x938c7c,
        { delay: 0.05 + i * 0.025, life: 1.1, lean: rnd(0.35, 0.6), a });
    }
    rocksHopAt(ctx, c, 5);
  },
  downdraft(ctx) {
    const c = ctx.to, n = ctx.count(12), fall = 0.3;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, r0 = rnd(1.4, 2.4) * ctx.ts, y0 = ctx.ground + rnd(4, 6.5);
      ctx.spawn('puff', { x: 0, y: 0, z: 0, s: rnd(0.55, 0.85) * ctx.ts, life: fall + 0.05, color: i % 2 ? 0xffffff : 0xdfe6ee, heat: AIR, shape: 'hold', reach: false,
        script(p) { const k = Math.min(1, p.age / fall), r = r0 * (1 - k * 0.8), aa = a + k * 2.5; p.x = c.x + Math.cos(aa) * r; p.z = c.z + Math.sin(aa) * r; p.y = y0 + (ctx.ground + 0.3 - y0) * k * k; } });
    }
    ctx.later(fall, () => {
      puffs(ctx, c.x, c.z, ctx.count(12), 0xf4f8fa, { speed: 6 * ctx.ts, size: 0.7 * ctx.ts, life: 0.7, up: 0.3 });
      ringOut(ctx, c.x, c.z, 2.6 * ctx.ts, 0xffffff, 0.6, 0.2);
      for (let i = 0; i < 6; i++) ctx.spawn('leaf', { x: c.x, y: ctx.ground + 0.5, z: c.z, vx: rnd(-5, 5), vy: rnd(2, 4), vz: rnd(-5, 5), drag: 2, grav: 3, sway: 0.6, s: 0.3 * ctx.ts, sy: 0.3 * ctx.ts, life: 0.9, color: 0x86c84e, move: 'leaf', spin: [5, 5, 0] });
    });
  },

  /* ── cones: from the caster along dir for ~1 s ── */
  coneFlames(ctx) { return stream(ctx, 1.0, 44, (o, k) => {
    ctx.spawn('flame', { ...o, s: (0.35 + k * 0.4) * ctx.ts, sy: (0.6 + k * 0.6) * ctx.ts, color: k < 0.3 ? 0xffe26b : k < 0.6 ? 0xffa02a : 0xf2561d, heat: 1, halo: 1.45, shape: 'swell', move: 'fall', drag: 1.2, life: 0.55 });
    if (Math.random() < 0.18) ctx.spawn('puff', { ...o, s: 0.45 * ctx.ts, color: 0x8a7e86, heat: -1, shape: 'swell', move: 'rise', drag: 1.5, life: 0.7 });
  }); },
  coneIce(ctx) { return stream(ctx, 1.0, 36, (o) => {
    const q = new THREE.Quaternion();
    align(q, o.vx, o.vy, o.vz);
    if (Math.random() < 0.55) ctx.spawn('spike', { ...o, quat: q, sx: 0.22 * ctx.ts, sy: rnd(0.55, 0.9) * ctx.ts, sz: 0.22 * ctx.ts, color: Math.random() < 0.5 ? 0xdcf6ff : 0x9ee4ff, heat: 0.45, halo: 1.35, life: 0.5, drag: 0.6 });
    else ctx.spawn('puff', { ...o, s: 0.42 * ctx.ts, color: 0xf0fbff, heat: AIR, shape: 'swell', drag: 1.5, life: 0.55 });
  }); },
  coneBolt(ctx) {
    // tier 1 one bolt a flash, tier 2 a fan of two, tier 3 of three, spread over the cone and flickering
    const { from, dir } = ctx, len = Math.min(ctx.len, 7 * ctx.ts), fan = ctx.tier, spread = 0.52;
    const s = { x: from.x + dir.x * 0.8, y: from.y + 1.0, z: from.z + dir.z * 0.8 };
    for (let f = 0; f < 6; f++) ctx.later(f * 0.09, () => {
      for (let b = 0; b < fan; b++) {
        const mid = fan === 1 ? 0 : (b / (fan - 1) - 0.5) * spread * (fan === 2 ? 0.75 : 1);
        const a = ctx.heading + mid + rnd(-0.12, 0.12) * (fan === 1 ? 2.5 : 1);
        const reach = len * (b === Math.floor(fan / 2) ? 1 : rnd(0.78, 0.95));
        const e = { x: from.x + Math.cos(a) * reach, y: from.y + rnd(0.4, 1.2), z: from.z + Math.sin(a) * reach };
        const pts = zigzag(s, e, 8, 0.6 * ctx.ts);
        chain(ctx, pts, { w: (fan > 1 && b !== Math.floor(fan / 2) ? 0.19 : 0.24) * ctx.ts, life: 0.12, color: 0xfff0a0, heat: 1, halo: 1.8 });
        if (Math.random() < 0.7) {
          const k = 3 + Math.floor(Math.random() * 4), p = pts[k];
          chain(ctx, zigzag(p, { x: p.x + rnd(-1.5, 1.5), y: p.y + rnd(-0.6, 0.6), z: p.z + rnd(-1.5, 1.5) }, 3, 0.35), { w: 0.13 * ctx.ts, life: 0.1, color: 0xffd23f, heat: 1, halo: 1.5 });
        }
        ctx.spawn('star', { x: e.x, y: e.y, z: e.z, s: 0.55 * ctx.ts, life: 0.2, color: 0xfff6cc, heat: 1, halo: 1.6, bill: true, shape: 'twinkle', move: 'still' });
      }
    });
  },
  coneLeaves(ctx) { return stream(ctx, 0.9, 30, (o) => {
    ctx.spawn(Math.random() < 0.3 ? 'petal' : 'leaf', { ...o, s: 0.42 * ctx.ts, sy: 0.32 * ctx.ts, color: Math.random() < 0.25 ? 0xec8ab0 : Math.random() < 0.5 ? ctx.tone.light : ctx.tone.main,
      move: 'leaf', sway: 0.4, drag: 0.8, life: 0.6, spin: [rnd(-6, 6), rnd(-6, 6), 0] });
  }); },
  coneRocks(ctx) { return stream(ctx, 0.8, 22, (o) => {
    ctx.spawn('rock', { ...o, vy: rnd(1, 3), grav: 9, floor: ctx.ground + 0.15, bounce: 0.35, s: rnd(0.3, 0.5) * ctx.ts, color: Math.random() < 0.5 ? ctx.tone.main : 0x938c7c, life: 0.7, spin: [rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)] });
  }); },
  coneGust(ctx) { return stream(ctx, 1.0, 34, (o, k) => {
    if (Math.random() < 0.8) ctx.spawn('puff', { ...o, s: (0.35 + k * 0.4) * ctx.ts, color: Math.random() < 0.5 ? 0xffffff : 0xdfe6ee, heat: AIR, shape: 'swell', drag: 1.0, life: 0.55 });
    else ctx.spawn('leaf', { ...o, s: 0.3 * ctx.ts, sy: 0.3 * ctx.ts, color: 0x86c84e, move: 'leaf', sway: 0.5, drag: 0.8, life: 0.6, spin: [6, 6, 0] });
  }); },

  /* ── a front sweeping out from the centre to r (rings) ── */
  wavefront(ctx) {
    const c = ctx.center(), go = 0.42;
    let acc = 0;
    return { update(t, dt) {
      if (t > go) return;
      acc += dt * ctx.count(70);
      const R = ctx.r * ease(t / go);
      while (acc >= 1) {
        acc--;
        const a = rnd(0, TAU), x = c.x + Math.cos(a) * R, z = c.z + Math.sin(a) * R, out = { vx: Math.cos(a) * 1.5, vz: Math.sin(a) * 1.5 };
        switch (ctx.el) {
          case 'hoa': ctx.spawn('flame', { x, y: ctx.ground, z, s: 0.5 * ctx.ts, sy: rnd(0.8, 1.3) * ctx.ts, life: 0.5, color: Math.random() < 0.5 ? 0xffc23d : 0xf2561d, heat: 1, halo: 1.5, shape: 'flame', move: 'still', reach: false }); break;
          case 'thuy': spike(ctx, x, z, rnd(0.5, 0.9) * ctx.ts, 0.26 * ctx.ts, Math.random() < 0.5 ? 0xbfeaff : 0xffffff, { life: 0.7, lean: 0.5, a, heat: 0.4, halo: 1.4 }); break;
          case 'kim': ctx.spawn('star', { x, y: ctx.ground + rnd(0.2, 0.8), z, s: 0.45 * ctx.ts, life: 0.3, color: Math.random() < 0.5 ? 0xffd23f : 0xfff6cc, heat: 1, halo: 1.6, bill: true, shape: 'twinkle', move: 'still' }); break;
          case 'moc': ctx.spawn('leaf', { x, y: ctx.ground + 0.4, z, ...out, vy: rnd(1.5, 3), grav: 3, drag: 2, sway: 0.5, s: 0.38 * ctx.ts, sy: 0.3 * ctx.ts, life: 0.7, color: Math.random() < 0.5 ? ctx.tone.light : ctx.tone.main, move: 'leaf', spin: [5, 5, 0] }); break;
          case 'tho': ctx.spawn('rock', { x, y: ctx.ground + 0.1, z, ...out, vy: rnd(2, 4), grav: 14, floor: ctx.ground + 0.15, bounce: 0.3, s: rnd(0.25, 0.42) * ctx.ts, life: 0.6, color: Math.random() < 0.5 ? ctx.tone.main : 0x938c7c, spin: [6, 6, 6] }); break;
          default: ctx.spawn('puff', { x, y: ctx.ground + 0.3, z, ...out, drag: 2, s: rnd(0.4, 0.6) * ctx.ts, life: 0.5, color: 0xf4f8fa, heat: AIR, shape: 'swell' });
        }
      }
    } };
  },

  /*
   * The tornado's body, a funnel that runs from → to: narrow at the foot, flaring wide at the top (FUNNEL), levels of
   * pieces stretched along the way they whirl (a band, not a ball) turning faster low down, and three or four broken
   * spiral streaks (thin rods) climbing round its outside. Separate pieces with air between them: never a tube.
   */
  funnel(ctx) {
    const L = 7, per = Math.max(3, ctx.count(6)), ts = ctx.ts, H = FUNNEL.h * ts;
    const look = {
      wind: [['puff', 0xffffff, 0.35], ['puff', 0xe4edf4, 0.35]],
      hoa: [['puff', 0xff8a2a, 1], ['flame', 0xffc23d, 1], ['puff', 0xf2561d, 1], ['puff', 0x8a7e86, -1]],
      thuy: [['puff', 0xdcf6ff, 0.35], ['puff', 0x9ee4ff, 0.2], ['gem', 0xffffff, 0.4]],
      tho: [['puff', 0xd9b88c, 0.1], ['puff', 0xb8834c, 0], ['rock', 0x938c7c, 0]],
      moc: [['leaf', 0x86c84e, 0], ['puff', 0xe8f4d8, 0.35], ['leaf', 0x5fa836, 0]],
      kim: [['puff', 0xfff0c0, 0.35], ['puff', 0xffe08a, 0.2], ['star', 0xffd23f, 1]],
    }[ctx.el];
    const sway = (age, u) => Math.sin(age * 3) * 0.4 * u * ts;
    for (let j = 0; j < L; j++) {
      const u = j / (L - 1), n = Math.max(3, Math.round(per * (0.45 + 0.8 * u)));
      for (let i = 0; i < n; i++) {
        const [kind, color, heat] = look[(i + j) % look.length];
        const big = (0.3 + 0.34 * u) * ts, band = kind === 'puff' || kind === 'rock';
        ctx.spawn(kind, { x: 0, y: 1e4, z: 0, sx: band ? big * 1.9 : big, sy: kind === 'flame' ? big * 1.5 : band ? big * 0.7 : big, sz: big, life: ctx.sec, color, heat,
          halo: heat > 0.5 ? 1.4 : 0, bill: kind === 'star', shape: 'grow', reach: false,
          script(p) {
            const c = ctx.pos(p.age);
            const r = funnelR(u, ts) * (1 + 0.08 * Math.sin(p.age * 5 + j));
            const a = i / n * TAU + j * 0.55 + p.age * (10 - u * 4.5);
            p.x = c.x + Math.cos(a) * r + sway(p.age, u); p.z = c.z + Math.sin(a) * r; p.y = ctx.ground + 0.15 + u * H;
            // turned along the whirl, leaning with the climb
            if (band) { p.ry = -a - Math.PI / 2; p.rz = 0.3; p.rx = 0; } else { p.ry = -a; p.rx += 0.05; }
          } });
      }
    }
    // spiral streaks: thin rods along helices round the outside, broken into dashes that climb
    const S = Math.min(4, ctx.count(3)), M = 8, streakCol = { wind: 0xa9c4d8, hoa: 0xffe26b, thuy: 0x3a8bd8, tho: 0x8c5a2e, moc: 0x3f7420, kim: 0xe2b23a }[ctx.el];
    for (let st = 0; st < S; st++) {
      for (let m = 0; m < M; m++) {
        const q = new THREE.Quaternion(), thick = 0.14 * ts;
        ctx.spawn('box', { x: 0, y: 1e4, z: 0, sx: thick, sy: 0.3, sz: thick, quat: q, life: ctx.sec, color: streakCol, heat: ctx.el === 'hoa' || ctx.el === 'kim' ? 0.9 : 0.3, shape: 'hold', reach: false,
          script(p) {
            const c = ctx.pos(p.age), u0 = m / M, u1 = (m + 0.8) / M;
            const at = uu => {
              const a = st / S * TAU + uu * 2.3 * Math.PI + p.age * 8, r = funnelR(uu, ts) * 1.14 + 0.1 * ts;
              return { x: c.x + Math.cos(a) * r + sway(p.age, uu), y: ctx.ground + 0.15 + uu * H, z: c.z + Math.sin(a) * r };
            };
            const A = at(u0), Bq = at(u1);
            // the dash shows while a wave climbing the strand passes it
            const w = ((u0 - p.age * 0.9 + st * 0.31) % 1 + 1) % 1, k = w < 0.5 ? Math.sin(w / 0.5 * Math.PI) : 0;
            const grow = Math.min(1, p.age / 0.2) * Math.min(1, Math.max(0, (ctx.sec - p.age) / 0.25));
            p.x = (A.x + Bq.x) / 2; p.y = (A.y + Bq.y) / 2; p.z = (A.z + Bq.z) / 2;
            align(q, Bq.x - A.x, Bq.y - A.y, Bq.z - A.z);
            p.sy = Math.max(0.001, Math.hypot(Bq.x - A.x, Bq.y - A.y, Bq.z - A.z) * k * grow);
            p.sx = p.sz = k * grow > 0.02 ? thick * (0.6 + 0.4 * k) : 0.001;
          } });
      }
    }
  },

  /* ── a slash: pieces sweeping an arc in front of the caster ── */
  arc(ctx) {
    const c = ctx.from, R = 1.7 * ctx.ts, sweep = 0.2, n = ctx.count(12);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), a = ctx.heading + (u - 0.5) * 2.4;
      ctx.later(u * sweep, () => {
        const x = c.x + Math.cos(a) * R, z = c.z + Math.sin(a) * R, y = c.y + 0.7 + u * 0.6;
        const q = new THREE.Quaternion();
        align(q, -Math.sin(a), 0.15, Math.cos(a)); // along the swing
        switch (ctx.el) {
          case 'kim': ctx.spawn('sword', { x, y, z, s: 1.0 * ctx.ts, sy: 1.0 * ctx.ts, quat: q, life: 0.32, color: 0xffe08a, heat: 0.5, halo: 1.3, shape: 'swell', move: 'still' });
            ctx.spawn('star', { x, y: y + 0.3, z, s: 0.4 * ctx.ts, life: 0.25, color: 0xfff6cc, heat: 1, halo: 1.5, bill: true, shape: 'twinkle', move: 'still' }); break;
          case 'hoa': ctx.spawn('flame', { x, y: y - 0.4, z, s: 0.55 * ctx.ts, sy: 1.1 * ctx.ts, life: 0.4, color: i % 2 ? 0xffc23d : 0xf2561d, heat: 1, halo: 1.5, shape: 'flame', move: 'still' }); break;
          case 'thuy': ctx.spawn('spike', { x, y, z, sx: 0.3 * ctx.ts, sy: 0.9 * ctx.ts, sz: 0.3 * ctx.ts, quat: q, life: 0.35, color: i % 2 ? 0xdcf6ff : 0x9ee4ff, heat: 0.45, halo: 1.35, shape: 'swell', move: 'still' }); break;
          case 'moc': ctx.spawn(i % 3 ? 'leaf' : 'petal', { x, y, z, vx: Math.cos(a) * 2, vz: Math.sin(a) * 2, vy: 1, drag: 2, s: 0.5 * ctx.ts, sy: 0.38 * ctx.ts, life: 0.5, color: i % 3 ? ctx.tone.main : 0xec8ab0, move: 'leaf', sway: 0.4, spin: [6, 6, 0] }); break;
          case 'tho': ctx.spawn('rock', { x, y: y - 0.3, z, vx: Math.cos(a) * 2.5, vy: 2.5, vz: Math.sin(a) * 2.5, grav: 12, floor: ctx.ground + 0.15, bounce: 0.3, s: 0.42 * ctx.ts, life: 0.6, color: i % 2 ? ctx.tone.main : 0x938c7c, spin: [6, 6, 6] }); break;
          default: ctx.spawn('puff', { x, y, z, vx: Math.cos(a) * 2, vz: Math.sin(a) * 2, drag: 2, s: 0.45 * ctx.ts, life: 0.4, color: 0xf4f8fa, heat: AIR, shape: 'swell' });
        }
      });
    }
  },

  /* ── a zone of lightning: small bolts falling at random spots for sec ── */
  boltRain(ctx) {
    const c = ctx.center();
    let acc = 0;
    return { update(t, dt) {
      if (t > ctx.sec - 0.2) return;
      acc += dt * 4 * ctx.tier;
      while (acc >= 1) {
        acc--;
        const a = rnd(0, TAU), d = Math.sqrt(Math.random()) * ctx.r * 0.9, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
        chain(ctx, zigzag({ x: x + rnd(-0.6, 0.6), y: ctx.ground + 5, z: z + rnd(-0.6, 0.6) }, { x, y: ctx.ground, z }, 6, 0.45), { w: 0.16 * ctx.ts, life: 0.14, color: 0xfff0a0, heat: 1, halo: 1.7 });
        ringOut(ctx, x, z, 0.8 * ctx.ts, 0xffd23f, 0.35, 1);
      }
    } };
  },
};

/** The tornado's shape: its height (m × tier scale) and its radius at a share u (0 foot … 1 top) of it. */
const FUNNEL = { h: 4.2, foot: 0.22, top: 2.1, flare: 1.8 };
function funnelR(u, ts) { return (FUNNEL.foot + (FUNNEL.top - FUNNEL.foot) * Math.pow(Math.max(0, Math.min(1, u)), FUNNEL.flare)) * ts; }

/** Rocks jumping out of the ground round point c. */
function rocksHopAt(ctx, c, n) {
  for (let i = 0, m = ctx.count(n); i < m; i++) {
    const a = rnd(0, TAU);
    ctx.spawn('rock', { x: c.x + Math.cos(a) * 0.4, y: ctx.ground + 0.2, z: c.z + Math.sin(a) * 0.4, vx: Math.cos(a) * rnd(2, 4), vy: rnd(3, 6), vz: Math.sin(a) * rnd(2, 4), grav: 14,
      floor: ctx.ground + 0.15, bounce: 0.4, s: rnd(0.28, 0.45) * ctx.ts, life: 0.9, color: i % 2 ? ctx.tone.main : 0x938c7c, spin: [rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)] });
  }
}

/**
 * A body flying along ctx.pos until the flight ends. Each piece: { kind, o (spawn options), back (m behind the
 * head), side, point (its +y along the flight), tail (its +y against the flight: flames), spin (rad/s about y),
 * wheel (blades spinning flat round the head), orbit { i, n, r, w } (circling the head), roll }; `trail.emit(head,
 * velocity)` `trail.rate` times a second.
 */
function flying(ctx, pieces, trail) {
  const fly = ctx.flight;
  const dirAt = t => {
    const a = ctx.pos(Math.max(0, t - 0.02)), b = ctx.pos(Math.min(fly, t + 0.02));
    const v = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, n = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / n, y: v.y / n, z: v.z / n };
  };
  for (const P of pieces) {
    const q = new THREE.Quaternion();
    const turned = P.point || P.tail || P.wheel !== undefined;
    ctx.spawn(P.kind, { ...P.o, x: 0, y: 1e4, z: 0, quat: turned ? q : null, life: fly + 0.02, shape: P.kind === 'flame' ? 'flame' : 'hold', reach: false,
      script(p) {
        const t = Math.min(p.age, fly), c = ctx.pos(t), d = dirAt(t);
        const back = P.back || 0, side = P.side || 0;
        p.x = c.x - d.x * back - d.z * side; p.y = c.y - d.y * back; p.z = c.z - d.z * back + d.x * side;
        if (P.point) align(q, d.x, d.y, d.z);
        else if (P.tail) align(q, -d.x, -d.y + 0.25, -d.z);
        else if (P.wheel !== undefined) { const a = P.wheel + p.age * 22; align(q, Math.cos(a), 0, Math.sin(a)); }
        if (P.orbit) {
          const o = orbitSpot(P.orbit.i, P.orbit.n, P.orbit.r, p.age * P.orbit.w, p.age);
          p.x += o.x; p.z += o.z; p.y += o.bob * 2;
        }
        if (P.spin) p.ry += P.spin * 0.016;
      } });
  }
  let acc = 0;
  return { update(t, dt) {
    if (t > fly || !trail.rate) return;
    acc += dt * trail.rate;
    while (acc >= 1) { acc--; trail.emit(ctx.pos(t), dirAt(t)); }
  } };
}

/** Points of a jagged line from a to b: n steps, each nudged sideways up to `jit` m (the ends stay put). */
function zigzag(a, b, n, jit) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, j = i === 0 || i === n ? 0 : jit;
    pts.push({ x: a.x + (b.x - a.x) * u + rnd(-j, j), y: a.y + (b.y - a.y) * u + rnd(-j, j) * 0.4, z: a.z + (b.z - a.z) * u + rnd(-j, j) });
  }
  return pts;
}
/** Thin boxes along a polyline (a lightning bolt: jagged, never a tube), self-lit, gone in `life`. */
function chain(ctx, pts, { w, life, color, heat, halo }) {
  for (let i = 0; i < pts.length - 1; i++) {
    const A = pts[i], Bq = pts[i + 1], q = new THREE.Quaternion();
    align(q, Bq.x - A.x, Bq.y - A.y, Bq.z - A.z);
    const len = Math.hypot(Bq.x - A.x, Bq.y - A.y, Bq.z - A.z);
    ctx.spawn('box', { x: (A.x + Bq.x) / 2, y: (A.y + Bq.y) / 2, z: (A.z + Bq.z) / 2, sx: w, sy: len + w, sz: w, quat: q, life, color, heat, halo, shape: 'hold', move: 'still', reach: false });
  }
}
/** A stream of pieces from the caster's mouth along dir, spreading in a cone, for `sec`: emit(spawnOptions, k). */
function stream(ctx, sec, rate, emit) {
  let acc = 0;
  const speed = Math.max(6, Math.min(12, ctx.len * 1.6));
  return { update(t, dt) {
    if (t > sec) return;
    acc += dt * ctx.count(rate);
    const f = ctx.followG ? ctx.followG.position : ctx.from;
    while (acc >= 1) {
      acc--;
      const a = ctx.heading + rnd(-0.32, 0.32), v = speed * rnd(0.8, 1.1), k = Math.random();
      emit({ x: f.x + ctx.dir.x * 0.9, y: ctx.from.y + 1.0, z: f.z + ctx.dir.z * 0.9, vx: Math.cos(a) * v, vy: rnd(-0.4, 0.8), vz: Math.sin(a) * v, reach: false }, k);
    }
  } };
}

/**
 * Things circling the target for sec, all of one shape (one draw call): `n` by tier (4 / 7 / 10), bigger at a higher
 * tier; from tier 2 two rings, the outer one low and wide, the inner one higher and turning the other way; each
 * piece trails one or two smaller copies of itself, so the circling reads as motion at the game camera.
 */
function orbit(ctx, kind, look) {
  const n = [4, 7, 10][ctx.tier - 1], big = [1, 1.15, 1.3][ctx.tier - 1];
  const rings = ctx.tier >= 2 ? 2 : 1;
  const inner = rings === 2 ? Math.floor(n / 3) : 0, outer = n - inner;
  for (let i = 0; i < n; i++) {
    const L = look(i);
    // blades and shards pointing out stay single (copies behind them read as a spiky burst, not a turn)
    const tails = L.point ? 0 : Math.min(2, ctx.count(2));
    const isIn = i >= outer, slot = isIn ? i - outer : i, of = isIn ? inner : outer;
    const rK = isIn ? 0.62 : 1, yK = isIn ? 0.62 : 0, w = isIn ? -4.2 : 3.2, sK = big * (isIn ? 0.85 : 1);
    for (let k = 0; k <= tails; k++) {
      const q = new THREE.Quaternion(), shrink = 1 - 0.28 * k, lag = k * 0.3 * Math.sign(w);
      const s = L.s * ctx.ts * sK * shrink, sy = L.sy * ctx.ts * sK * shrink;
      ctx.spawn(kind, { x: 0, y: 1e4, z: 0, sx: s, sy, sz: s, life: ctx.sec, color: L.color, heat: L.heat || 0, halo: k ? 0 : L.halo || 0, quat: L.point || L.flutter || L.tumble ? q : null,
        shape: kind === 'flame' ? 'flame' : 'grow', reach: false,
        script(p) {
          const c = ctx.target(), r = ctx.r * rK;
          const o = orbitSpot(slot, of, r * Math.min(1, p.age / 0.25 + 0.3), p.age * w - lag, p.age);
          p.x = c.x + o.x; p.z = c.z + o.z; p.y = ctx.ground + (1.0 + yK) * ctx.ts + o.bob;
          if (L.point) align(q, Math.cos(o.a), 0.35, Math.sin(o.a)); // blades and shards point outward, a little up
          else if (L.flutter) { _e.set(Math.sin(p.age * 6 + i) * 0.6, -o.a, 0.4); q.setFromEuler(_e); }
          else if (L.tumble) { _e.set(p.age * 3 + i, p.age * 2, 0); q.setFromEuler(_e); }
        } });
    }
  }
}
const _e = new THREE.Euler();

/** A wake behind the moving thing (follow model, or the from → to path) for sec: emit(x, z, heading). */
function wake(ctx, emit) {
  let acc = 0;
  return { update(t, dt) {
    if (t > ctx.sec) return;
    acc += dt * ctx.count(26);
    while (acc >= 1) {
      acc--;
      const p = ctx.pos(t), b = ctx.back(t);
      emit(p.x + b.x * 0.9 + rnd(-0.35, 0.35), p.z + b.z * 0.9 + rnd(-0.35, 0.35), ctx.heading);
    }
  } };
}

/** Pieces across the line at the wall's centre: build(x, z, i, n, height, delay). */
function wall(ctx, build, count = 7) {
  const n = ctx.count(count), w = ctx.wallWidth(), c = ctx.center();
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : i / (n - 1) - 0.5;
    const h = (1.5 + 0.6 * Math.cos(u * Math.PI)) * ctx.ts;
    build(c.x - ctx.dir.z * u * w, c.z + ctx.dir.x * u * w, i, n, h, Math.abs(u) * 0.2);
  }
  puffs(ctx, c.x, c.z, ctx.count(6), 0xd9c3a0, { speed: 2, size: 0.55 * ctx.ts, life: 0.7 });
}
/** A script that raises a piece out of the ground to height h (its base at ground), holds, sinks. */
function rising(ctx, h, delay, top = 0) {
  return (p) => {
    const age = p.age - delay;
    const k = age < 0 ? 0 : riseHold(age, ctx.sec, 0.22, 0.3);
    if (top) { p.y = ctx.ground + (h * top) * k; return; }
    p.sy = Math.max(0.001, h * k);
    p.y = ctx.ground + p.sy * 0.5;
  };
}

export const PART_NAMES = Object.keys(PARTS);
export function part(name, ctx) {
  const fn = PARTS[name];
  if (!fn) { console.warn('skill-fx: no 3D part', name); return null; }
  return fn(ctx) || null;
}
