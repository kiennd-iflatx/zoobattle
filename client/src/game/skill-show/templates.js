/**
 * The ten motion templates (dive, charge, slash, breath, stomp, whip, wave, beam, powerup, summon) and the ordinary hit.
 * A template turns a look (parts.js lookOf) into a show: `{ moves, fx, hits, end, aim }`, times in ms from the press.
 *   moves  the duel's own MOVES played on the beast (moves.js)      fx    `[at, (V, ctx) => …]` effect parts (parts.js, recipes.js)
 *   hits   where the blow lands: tier (hit / skill / big → hit-stop, shake, number), damage, power, the foe's reaction
 * Tiers scale through `L.T` (size, count, light, duration, hit). `small` is the beast's scale in the fight (grow moves).
 */
import * as THREE from 'three';
import { FX } from './recipes.js';
import { bit, propBit, propPuff, mouth, gatherFx, trailFx, impactFx, streamFx, blade, lash, rain, rnd, clamp, V3, TAU } from './parts.js';

const WHITE = new THREE.Color(1, 1, 1), BLACK = new THREE.Color(0, 0, 0);
const hit = (L, at, extra = {}) => ({ at, tier: L.T.hit, dmg: L.T.dmg, power: L.T.power, ...(L.T.thrown ? { move: 'thrown' } : {}), ...extra });
const light = (L, at, dmg, n = 1) => ({ at, tier: 'hit', dmg: Math.max(4, Math.round(dmg / n)) });

export const TEMPLATES = {
  /** Up into the air, then a dive onto the foe along a streak of light. */
  dive(L) {
    const hi = 1.9 + 0.35 * L.T.k;
    return {
      moves: [
        { at: 120, what: 'crouch', p: { ms: 330, back: 0.15 } }, { at: 450, what: 'lift', p: { ms: 360, high: hi, turns: 0 } },
        { at: 810, what: 'dash', p: { ms: 290, to: [0.64, 0, 0], high: 0.05 } }, { at: 1260, what: 'home', p: { ms: 460 } },
      ],
      fx: [
        [120, gatherFx(L)], [450, trailFx(L, 700, { w: 1, y: 0.55 })],
        [800, (V, c) => { // the streak the dive falls along
          const F = c.F;
          V.ribbon({ life: 0.4, seg: 16, solid: false, path: (u, age, out) => out.set(F.x * (0.25 + 0.7 * u), hi + 0.5 - (hi + 0.1) * u, 0), width: (u, age) => 0.5 * L.T.k * u * Math.max(0, 1 - age / 0.4), col: (u, age, out) => out.setHex(L.acc.col).lerp(WHITE, 1 - u).multiplyScalar(Math.max(0, 1 - age / 0.38)) });
        }],
        [1070, impactFx(L)],
      ],
      hits: [hit(L, 1075)], end: 1900, aim: { x: 0.55 },
    };
  },
  /** A short crouch, then a ram: a wide trail, ground dust, a shock line at the foe. */
  charge(L) {
    return {
      moves: [{ at: 120, what: 'crouch', p: { ms: 330, back: 0.35 } }, { at: 470, what: 'dash', p: { ms: 330, to: [0.72, 0, 0], high: 0.05 } }, { at: 1000, what: 'home', p: { ms: 520 } }],
      fx: [
        [120, gatherFx(L)], [470, trailFx(L, 360, { w: 1.5, twin: 0.45, rate: 5 })],
        [470, (V, c) => c.loop(340, () => { const P = c.A.root.position; V.emit('smoke', { x: P.x - 0.5, y: 0.2, z: P.z + rnd(-0.5, 0.5), vx: rnd(-2, -0.5), vy: 0.4, drag: 1.5, s0: 0.4, s1: 1.4 * L.T.k, life: 0.7, col: [0xcdb088, 0x8a7656], spin: 1, hold: 0.25 }); })],
        [790, (V, c) => { // a line of shock across the foe
          const F = c.F;
          V.emit('ring', { x: F.x - 0.5, y: 0.9, z: F.z, s0: 0.3, s1: 3.6 * L.T.k, life: 0.35, col: [0xffffff, L.acc.col], fi: 0.03, hold: 0.1, gain: 0.9 });
          impactFx(L, 1.05)(V, c);
        }],
      ],
      hits: [hit(L, 800)], end: 1650, aim: { x: 0.6 },
    };
  },
  /** A dash through the foe and strokes of light across it: one to four by tier. */
  slash(L) {
    const n = L.T.k < 0.8 ? 1 : L.T.k < 1 ? 2 : L.T.k < 1.2 ? 3 : 4, angs = [0.7, -0.55, 1.55, -1.1];
    return {
      moves: [{ at: 120, what: 'crouch', p: { ms: 330, back: 0.3 } }, { at: 470, what: 'dash', p: { ms: 330, to: 'behind' } }, { at: 1050, what: 'home', p: { ms: 480 } }],
      fx: [
        [120, gatherFx(L)], [470, trailFx(L, 360, { w: 0.9, rate: 4 })],
        ...angs.slice(0, n).map((a, i) => [720 + i * 55, (V, c) => blade(V, L, c.F, a, L.T.k * (1 + i * 0.04), 0)]),
        [720 + n * 55 + 20, impactFx(L, 0.85, { props: 8 })],
      ],
      hits: [...Array.from({ length: n - 1 }, (_, i) => light(L, 735 + i * 55, L.T.dmg * 0.6, n)), hit(L, 735 + (n - 1) * 55 + 20)], end: 1750, aim: { x: 0.55 },
    };
  },
  /** A roar and a stream of the element thrown from the mouth. */
  breath(L) {
    const ms = Math.round(420 * L.T.dur);
    return {
      moves: [{ at: 120, what: 'roar', p: { ms: 640 } }, { at: 700, what: 'jab', p: { ms: 300, n: 1, far: 0.5, deep: 0.4 } }],
      fx: [[100, gatherFx(L)], [690, streamFx(L, ms, { rate: 5, s: 1.1 })], [690 + 300, impactFx(L, 0.9)], [690 + 420, (V, c) => {
        const F = c.F; V.decal('blot', F.x, F.z, 3 * L.T.k, L.pal.decal, 2.4, { max: 0.55 });
      }]],
      hits: [light(L, 900, 6), hit(L, 990)], end: 1850 + (ms - 420), aim: { x: 0.5 },
    };
  },
  /** A roar, a leap, a landing that cracks the ground; the element rises out of the cracks. */
  stomp(L) {
    return {
      moves: [{ at: 120, what: 'roar', p: { ms: 700 } }, { at: 840, what: 'leap', p: { ms: 440, to: [0.55, 0, 0], high: 2 + 0.3 * L.T.k, turns: 0 } }, { at: 1700, what: 'home', p: { ms: 480 } }],
      fx: [
        [100, gatherFx(L)],
        [1270, (V, c) => {
          const F = c.F, k = L.T.k;
          V.decal('cracks', F.x * 0.9, F.z, 7 * k, L.acc.col, 1.6, { grow: 0.28, max: 1 });
          for (let i = 0, n = V.n(Math.round(9 * L.T.n)); i < n; i++) { // geysers of the element along the cracks
            const a = (i / n) * TAU + rnd(-0.2, 0.2), r = rnd(0.5, 2.4) * k, x = F.x * 0.9 + Math.cos(a) * r, z = Math.sin(a) * r;
            for (let j = 0; j < 3; j++) bit(V, L.el, x, 0.1, z, rnd(-0.4, 0.4), rnd(4.5, 8) * k, rnd(-0.4, 0.4), 0.9 * k, i * 0.012 + j * 0.03);
          }
          V.emit('ring', { x: F.x * 0.9, y: 0.07, z: F.z, flat: true, s0: 0.3, s1: 7 * k, life: 0.6, col: [0xffffff, L.acc.col], fi: 0.03, hold: 0.1 });
          impactFx(L, 0.9)(V, c);
        }],
      ],
      hits: [hit(L, 1290, { move: 'thrown' })], shakeAt: [{ at: 1270, amt: 0.08 * L.T.k }], end: 2200, aim: { x: 0.5 },
    };
  },
  /** Tendrils (vines, water arms, flame whips, chains, stone roots) lash out and wind round the foe. */
  whip(L) {
    const n = L.T.k < 0.8 ? 2 : L.T.k < 1 ? 3 : L.T.k < 1.2 ? 4 : 5;
    const S = {
      moc: { solid: true, base: 0x2c6a22, tip: 0x9ae04e, w: 0.36 }, thuy: { solid: false, base: 0x2a8acf, tip: 0xeafaff, w: 0.55 }, hoa: { solid: false, base: 0xc02a10, tip: 0xfff0b0, w: 0.5 },
      kim: { solid: false, base: 0x7ab0ff, tip: 0xffffff, w: 0.22 }, tho: { solid: true, base: 0x6a4a28, tip: 0xd8b070, w: 0.46 },
    }[L.el];
    return {
      moves: [{ at: 120, what: 'roar', p: { ms: 640 } }, { at: 700, what: 'jab', p: { ms: 300, n: 1, far: 0.5, deep: 0.4 } }],
      fx: [[100, gatherFx(L)], [560, (V, c) => { for (let i = 0; i < n; i++) lash(V, c, L, { ...S, side: i % 2 ? 1 : -1, delay: i * 0.07, life: 1.1, arc: rnd(0.6, 1.3), climb: rnd(0.8, 1.2) }); propPuff(V, L, c.A.root.position.x + 0.5, 0.3, 0, 8, 1.4); }], [930, impactFx(L, 0.95)]],
      hits: [light(L, 800, 8), hit(L, 930)], end: 1850, aim: { x: 0.5 },
    };
  },
  /** A dash that sweeps through the foe leaving a wide ribbon of the element and its spray. */
  wave(L) {
    return {
      moves: [{ at: 120, what: 'crouch', p: { ms: 330, back: 0.3 } }, { at: 460, what: 'dash', p: { ms: 420, to: 'behind', turns: L.el === 'thuy' ? 1 : 0 } }, { at: 1000, what: 'home', p: { ms: 520 } }],
      fx: [
        [100, gatherFx(L)], [460, trailFx(L, 520, { w: 1.6, twin: 0.5, y: 0.45, rate: 5, wob: true })],
        [700, (V, c) => c.loop(260, () => { const P = c.A.root.position; for (let i = 0, n = V.n(5); i < n; i++) { const s = i % 2 ? 1 : -1; bit(V, L.el, P.x - 0.2, P.y + 0.3, P.z + s * 0.4, rnd(-2.5, 0.5), rnd(1.4, 3.6), s * rnd(1, 3), 0.9 * L.T.k); } propBit(V, L, P.x, P.y + 0.4, P.z, -1, 1, 0, 1); })],
        [850, impactFx(L, 1)],
      ],
      hits: [hit(L, 850)], end: 1750, aim: { x: 0.5 },
    };
  },
  /** A charged ray from the mouth, held for a beat: a core, a halo, particles riding it and flickering at the foe. */
  beam(L) {
    const ms = Math.round(520 * L.T.dur), t0 = 650;
    return {
      moves: [{ at: 120, what: 'crouch', p: { ms: 330, back: 0.3 } }, { at: 300, what: 'roar', p: { ms: 520 + ms * 0.5 } }],
      fx: [
        [100, gatherFx(L)],
        [t0, (V, c) => {
          const w = 0.9 * L.T.k, A = mouth(c), F = c.F, life = ms / 1000;
          const core = (u, age, out) => out.setHex(L.pal.core).lerp(WHITE, 0.4).multiplyScalar(Math.min(1, age / 0.06) * Math.min(1, (life - age) / 0.12));
          const halo = (u, age, out) => out.setHex(L.acc.col).lerp(BLACK, 0.25 * u).multiplyScalar(0.85 * Math.min(1, age / 0.06) * Math.min(1, (life - age) / 0.12));
          const path = (u, age, out) => out.set(A.x + (F.x - 0.45 - A.x) * clamp(u * (age / 0.12 + 0.01)), A.y + (F.y + 0.6 - A.y) * u * 0.9 + Math.sin(u * 12 - age * 30) * 0.05 * u, 0);
          V.ribbon({ life, seg: 18, solid: false, path, width: (u, age) => w * (0.9 + 0.2 * Math.sin(age * 55)) * Math.min(1, age / 0.06), col: halo });
          V.ribbon({ life, seg: 18, solid: false, path, width: (u, age) => w * 0.38 * (0.9 + 0.2 * Math.sin(age * 70)), col: core });
          V.emit('glow', { x: A.x, y: A.y, z: A.z, s0: 0.7 * L.T.k, s1: 2 * L.T.k, life: life, col: [L.pal.core, L.acc.col], gain: 0.9, fi: 0.15, hold: 0.7 });
          V.flash(L.acc.col, 2 * L.T.light, life, (A.x + F.x) / 2, 1.2, 0);
        }],
        [t0 + 80, streamFx(L, ms - 80, { rate: 3, spread: 0.12, s: 0.9 })],
        [t0 + 160, (V, c) => c.loop(ms - 200, () => { const F = c.F; for (let i = 0, n = V.n(2); i < n; i++) { const a = rnd(0, TAU); bit(V, L.el, F.x - 0.4, 0.6 + rnd(-0.2, 0.4), rnd(-0.3, 0.3), Math.cos(a) * 2, rnd(1, 3.5), Math.sin(a) * 2, 0.9 * L.T.k); } if (L.el === 'kim' && Math.random() < 0.3) V.bolt(V3(F.x - 0.3, 1.3, 0), V3(F.x + rnd(-1.3, 1.3), 0.1, rnd(-1.3, 1.3)), { n: 6, jag: 0.5, w: 0.3, col: 0xcfe8ff, life: 0.25 }); })],
        [t0 + ms, impactFx(L, 1)],
      ],
      hits: [light(L, t0 + 150, 6), light(L, t0 + 150 + ms * 0.45, 8), hit(L, t0 + ms)], end: t0 + ms + 900, aim: { x: 0.5 },
    };
  },
  /** The beast grows and gathers power, then a shock ring rolls out across the table to the foe. */
  powerup(L, o = {}) {
    const s = o.small || 1;
    return {
      moves: [{ at: 120, what: 'grow', p: { ms: 420, to: 1.3 * s } }, { at: 560, what: 'roar', p: { ms: 520 } }, { at: 1500, what: 'grow', p: { ms: 300, to: 1 } }],
      fx: [
        [100, gatherFx(L)],
        [150, (V, c) => c.loop(520, () => { const P = c.A.root.position; for (let i = 0, n = V.n(3); i < n; i++) { const a = rnd(0, TAU), r = rnd(0.5, 1.3); bit(V, L.el, P.x + Math.cos(a) * r, 0.1, P.z + Math.sin(a) * r, 0, rnd(2.5, 5) * L.T.k, 0, 0.9); } propBit(V, L, P.x, 0.2, P.z, 0, 0, 0, 1); })],
        [560, (V, c) => {
          const P = c.A.root.position, F = c.F, k = L.T.k;
          for (let i = 0; i < 3; i++) V.emit('ring', { x: P.x, y: 0.07, z: P.z, flat: true, s0: 0.5, s1: (5 + i) * k, life: 0.55 + i * 0.1, col: [0xffffff, L.acc.col], fi: 0.03, hold: 0.1, delay: i * 0.08, gain: 0.9 });
          V.emit('glow', { x: P.x, y: 0.9, z: P.z, s0: 1, s1: 4.4 * k, life: 0.4, col: [L.pal.core, L.acc.col], fi: 0.05, hold: 0.1, gain: 0.8 });
          let t = 0;
          let f = 0;
          c.loop(300, dt => { t += dt; const x = P.x + (F.x - 0.6 - P.x) * clamp(t / 0.3); for (let i = 0, n = V.n(4); i < n; i++) bit(V, L.el, x, rnd(0.1, 1.2), rnd(-1.2, 1.2), rnd(1, 4), rnd(0, 2), rnd(-1, 1), 0.9 * k); if (f++ % 2) return; V.emit('ring', { x, y: 0.9, z: 0, s0: 0.3, s1: 1.6 * k, life: 0.18, col: [0xffffff, L.acc.col], fi: 0.05, hold: 0.1, gain: 0.7 }); });
          V.flash(L.acc.col, 2.4 * L.T.light, 0.7, P.x, 1.2, P.z);
        }],
        [900, impactFx(L, 0.9)],
      ],
      hits: [hit(L, 910)], end: 2000, aim: { x: 0.4 },
    };
  },
  /** A sigil under the foe and the element falls out of the sky on it: more pieces at higher tiers. */
  summon(L) {
    const n = Math.round(5 + 5 * L.T.k * L.T.k), T0 = 560, span = 340;
    const landAt = [T0 + 420, T0 + 420 + span * 0.5, T0 + 420 + span];
    return {
      moves: [{ at: 100, what: 'roar', p: { ms: 480 } }, { at: 560, what: 'jab', p: { ms: 260, n: 1, far: 0.4, deep: 0.3 } }],
      fx: [
        [100, gatherFx(L)],
        [200, (V, c) => {
          const F = c.F, life = 1.3 * L.T.dur;
          V.emit('glyph', { x: F.x, y: 0.05, z: F.z, flat: true, s0: 1.4, s1: 4.2 * L.T.k, rot: 0, spin: 1.3, life, col: [0xffffff, L.acc.col, L.pal.mid], fi: 0.25, hold: 0.7, gain: 1.1 });
          V.emit('glyph', { x: F.x, y: 0.06, z: F.z, flat: true, s0: 0.9, s1: 2.8 * L.T.k, rot: 1, spin: -2, life, col: [L.pal.core, L.pal.hot], fi: 0.3, hold: 0.65, gain: 0.8 });
          c.loop(life * 1000, () => { for (let i = 0, m = V.n(2); i < m; i++) { const a = rnd(0, TAU), r = rnd(0.4, 1.8) * L.T.k; bit(V, L.el, F.x + Math.cos(a) * r, 0.1, Math.sin(a) * r, 0, rnd(1.5, 3.5), 0, 0.7); } });
          V.flash(L.acc.col, 1.6 * L.T.light, 1, F.x, 1.5, F.z);
        }],
        [T0, (V, c) => rain(V, c, L, n, 0, span)],
        [landAt[2] + 40, impactFx(L, 1.05)],
      ],
      hits: [light(L, landAt[0], 8), light(L, landAt[1], 8), hit(L, landAt[2] + 40)], end: landAt[2] + 1000, aim: { x: 0.6 },
    };
  },
  /** An ordinary beast's light attack: a quick lunge and the element's small hit. */
  basic(L) {
    return {
      moves: [{ at: 60, what: 'crouch', p: { ms: 200, back: 0.12 } }, { at: 260, what: 'dash', p: { ms: 220, to: [0.7, 0, 0], high: 0.05 } }, { at: 620, what: 'home', p: { ms: 320 } }],
      fx: [[260, trailFx(L, 220, { w: 0.55, rate: 2 })], [455, impactFx(L, 0.55, { props: 4 })]],
      hits: [hit(L, 460)], end: 1050, aim: { x: 0.55 },
    };
  },
};
void FX;
