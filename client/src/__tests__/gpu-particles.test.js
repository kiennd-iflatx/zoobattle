import { KINDS, REC, Slots, packRecord, particleAt, chipFall, easeOut, popShrink, streakAt, CHIP_FLOOR, CHIP_BOUNCE } from '../game/gpu-particles-rules.js';
import fs from 'fs';
import path from 'path';

const rec = o => { const a = new Float32Array(REC); packRecord(a, 0, o); return Array.from(a); };
const near = (a, b, tol) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);

describe('gpu particle records', () => {
  it('pack five vec4 per particle at its slot', () => {
    const a = new Float32Array(REC * 3);
    packRecord(a, 2, { x: 1, y: 2, z: 3, t0: 4, vx: 5, vy: 6, vz: 7, dur: 8, r: 0.1, g: 0.2, b: 0.3, a: 0.9, d: [9, 10], e: [11] });
    const o = 2 * REC;
    expect(Array.from(a.slice(o, o + 4))).toEqual([1, 2, 3, 4]);
    expect(Array.from(a.slice(o + 4, o + 8))).toEqual([5, 6, 7, 8]);
    expect(a[o + 11]).toBeCloseTo(0.9);
    expect(Array.from(a.slice(o + 12, o + 20))).toEqual([9, 10, 0, 0, 11, 0, 0, 0]);
    expect(Array.from(a.slice(0, REC)).every(v => v === 0)).toBe(true); // other slots untouched
  });
});

describe('gpu particle slots', () => {
  it('take the lowest free slot; the draw ends at the highest live one', () => {
    const s = new Slots(8);
    expect(s.take(0, 1)).toBe(0); expect(s.take(0, 0.5)).toBe(1); expect(s.take(0, 2)).toBe(2);
    expect(s.settle(0.1)).toBe(3);
    expect(s.settle(1.5)).toBe(3);   // slot 2 still lives: 0 and 1 are holes
    expect(s.take(1.5, 3)).toBe(0); // the first hole
    expect(s.settle(2.5)).toBe(1);   // only slot 0 left
    expect(s.settle(3)).toBe(0);
    expect(s.busy(3)).toBe(false);
  });
  it('full: the particle that ends first is cut, never a new one refused', () => {
    const s = new Slots(3);
    s.take(0, 5); s.take(0, 2); s.take(0, 9);
    expect(s.take(1, 4)).toBe(1);
  });
  it('a ring with a delay waits: its slot is held from now', () => {
    const s = new Slots(2);
    s.take(0, 1.5); // starts at 0.5, ends at 1.5
    expect(s.take(0.2, 1)).toBe(1);
    expect(s.busy(1.2)).toBe(true);
  });
});

describe('gpu particle motion = the old per-frame stepping (fx.js, spirit-summon.js)', () => {
  const dt = 1 / 60;
  it('ring: eases from → to, fades from its alpha', () => {
    const r = rec({ x: 1, y: 0.15, z: 2, dur: 0.6, a: 0.9, d: [0.3, 1.6] });
    expect(particleAt(KINDS.ring, r, -0.01)).toBeNull();
    expect(particleAt(KINDS.ring, r, 0.61)).toBeNull();
    const m = particleAt(KINDS.ring, r, 0.3);
    near(m.s, 0.3 + 1.3 * easeOut(0.5), 1e-6); near(m.alpha, 0.45, 1e-6);
  });
  it('puff: slows to a stop over its life, swells, fades', () => {
    const o = { x: 0, y: 0.4, z: 0, vx: 1.2, vy: 0.3, vz: -0.5, dur: 0.7, a: 0.95, d: [0.12, 0.4, 1.5, 0.7], e: [0.2] };
    const r = rec(o);
    // the old loop: x += vx·dt·slow (slow after t += dt), y += vy·dt, rotation.y += spin·dt
    let x = o.x, y = o.y, z = o.z, ry = 0.2, t = 0;
    for (let i = 0; i < 30; i++) {
      t += dt; const slow = 1 - Math.min(1, t / o.dur);
      x += o.vx * dt * slow; y += o.vy * dt; z += o.vz * dt * slow; ry += 1.5 * dt;
    }
    const m = particleAt(KINDS.puff, r, t);
    near(m.x, x, 0.02); near(m.y, y, 1e-4); near(m.z, z, 0.01); near(m.ry, ry, 1e-4); near(m.rx, 0.7, 1e-6);
    const slow = 1 - t / o.dur;
    near(m.s, 0.12 + 0.28 * (1 - slow * slow), 1e-5); near(m.alpha, 0.95 * Math.pow(slow, 1.4), 1e-5);
  });
  it('spark: falls with gravity, never below its floor, shrinks over its last 30 %', () => {
    const o = { x: 0, y: 1, z: 0, vx: 2, vy: 2.5, vz: 1, dur: 0.6, d: [1.2, 6, 0.3, 0.4], e: [0, 0.05] };
    const r = rec(o);
    let vy = o.vy, y = o.y, x = 0, t = 0;
    for (let i = 0; i < 20; i++) { t += dt; vy -= 9 * dt; x += o.vx * dt; y = Math.max(0.05, y + vy * dt); }
    const m = particleAt(KINDS.spark, r, t);
    near(m.x, x, 1e-4); near(m.y, y, 0.03); near(m.rx, 0.3 + 6 * t, 1e-4);
    expect(particleAt(KINDS.spark, r, 0.59).y).toBeGreaterThanOrEqual(0.05);
    near(particleAt(KINDS.spark, r, 0.3).s, 1.2, 1e-6);
    near(particleAt(KINDS.spark, r, 0.54).s, 1.2 * (1 - (0.9 - 0.7) / 0.3), 1e-4);
  });
  it('chip: falls, bounces off the floor (0.35 up, 0.6 sideways) and rests', () => {
    const o = { y0: 1.2, vy: 2, vx: 1.5, g: 6 };
    // the old loop (spirit-summon.js Particles): vy += grav·dt; move; under the floor → vy ·= −0.35, vx ·= 0.6
    let y = o.y0, vy = o.vy, vx = o.vx, x = 0, t = 0;
    const trace = [];
    for (let i = 0; i < 90; i++) {
      t += dt; vy -= o.g * dt; x += vx * dt; y += vy * dt;
      if (y < CHIP_FLOOR) { y = CHIP_FLOOR; vy *= -CHIP_BOUNCE; vx *= 0.6; }
      trace.push([t, x, y]);
    }
    for (const [tt, xx, yy] of trace.filter((_, i) => i % 15 === 14)) {
      const f = chipFall(o.y0, o.vy, o.g, tt);
      near(f.y, yy, 0.06); near(o.vx * f.h, xx, 0.06);
    }
    expect(chipFall(o.y0, o.vy, o.g, 9).y).toBe(CHIP_FLOOR);
  });
  it('confetti: no gravity, sways by the integral of the old sway speed', () => {
    const o = { x: 0, y: 5, z: 0, vx: 0, vy: -1, vz: 0, dur: 2.5, d: [0.1, 6, 0, 0], e: [0, 0.8, 1.3, 0] };
    const r = rec(o);
    let x = 0, life = o.dur, t = 0;
    for (let i = 0; i < 60; i++) { t += dt; life -= dt; x += Math.sin(life * 6 + 1.3) * 0.8 * dt; }
    const m = particleAt(KINDS.chip, r, t);
    near(m.x, x, 0.01); near(m.y, 5 - t, 1e-4);
  });
});

describe('swirl and streak (skill-fx/vfx-play.js code-name effects)', () => {
  it('swirl: goes round its point, radius r0 → r1 eased out, rising; pops in and shrinks away', () => {
    const r = rec({ x: 1, y: 0.2, z: -1, vy: 1.5, dur: 1, a: 1, d: [0.12, 1.2, 0.4, 6], e: [0.5, 3] });
    expect(particleAt(KINDS.swirl, r, -0.01)).toBeNull();
    const u = 0.4, m = particleAt(KINDS.swirl, r, u), ang = 0.5 + 6 * u, rr = 1.2 + (0.4 - 1.2) * easeOut(u);
    near(m.x, 1 + Math.cos(ang) * rr, 1e-6); near(m.z, -1 + Math.sin(ang) * rr, 1e-6); near(m.y, 0.2 + 1.5 * u, 1e-6);
    near(m.s, 0.12, 1e-6);
    near(particleAt(KINDS.swirl, r, 0.05).s, 0.12 * popShrink(0.05), 1e-6);
    expect(popShrink(0.05)).toBeLessThan(0.5);
    expect(particleAt(KINDS.swirl, r, 0.99).s).toBeLessThan(0.01);
  });
  it('streak, ease 1: slows to a stop at A + B·dur/2, points along B, shortens as it slows', () => {
    const r = rec({ x: 0, y: 1, z: 0, vx: 4, vy: 0, vz: -2, dur: 0.5, a: 1, d: [0.05, 0.6], e: [0, 0, 1] });
    const end = streakAt(r, 0.5);
    near(end.x, 4 * 0.25, 1e-6); near(end.z, -2 * 0.25, 1e-6);
    const m = streakAt(r, 0.1), n = Math.hypot(4, 2);
    near(m.dx, 4 / n, 1e-6); near(m.dz, -2 / n, 1e-6);
    expect(streakAt(r, 0.4).len).toBeLessThan(streakAt(r, 0.1).len);
    near(streakAt(r, 0.49).len, 0.6 * 0.3, 0.01);
  });
  it('streak, ease 0: flies with its gravity, points down its fall, never under its floor', () => {
    const r = rec({ x: 0, y: 2, z: 0, vx: 1, vy: 0, vz: 0, dur: 1, a: 1, d: [0.05, 0.6], e: [3, 0.05, 0] });
    const m = streakAt(r, 0.5);
    near(m.x, 0.5, 1e-6); near(m.y, 2 - 1.5 * 0.25, 1e-6);
    expect(m.dy).toBeLessThan(0);
    expect(streakAt(r, 0.99).y).toBeGreaterThanOrEqual(0.05);
    expect(particleAt(KINDS.streak, r, 0.5).s).toBeCloseTo(0.05);
  });
  it('the shaders have both kinds: the GLSL pose and the WebGPU twin', () => {
    const src = f => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');
    const glsl = src('game/gpu-particles.js'), tsl = src('engine/gpu/looks.js');
    expect(glsl).toMatch(/GP_KIND == \$\{KINDS\.swirl\}/);
    expect(glsl).toMatch(/GP_KIND == \$\{KINDS\.streak\}/);
    expect(tsl).toMatch(/kind === GP_KINDS\.swirl/);
    expect(tsl).toMatch(/kind === GP_KINDS\.streak/);
  });
});
