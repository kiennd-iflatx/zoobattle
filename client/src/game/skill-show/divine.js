/**
 * The five Thần Thú summons, bespoke scenes built from the same parts as the templates: the sky takes the element's colour
 * (`c.sky`), a sigil opens, the beast rises, grows to a giant and strikes; each element adds its own storm (steel blades and arcs,
 * a vine dragon column, a tidal wall with rain, a phoenix sweep, a boulder rain with a golden beam). Tier = 'divine'.
 * Times in ms from the press; the double cut-in band plays over the first moments.
 */
import { FX, trail, helix } from './recipes.js';
import { bit, propBit, gatherFx, impactFx, blade, lash, rain, rnd, clamp, V3, TAU } from './parts.js';

const hit = (L, at) => ({ at, tier: 'big', dmg: L.T.dmg, power: L.T.power, move: 'thrown' });
/** A sigil of the element's colours under the beast, with its bits spiralling up. */
const sigil = (L, ms) => (V, c) => {
  const P = c.A.root.position;
  V.emit('glyph', { x: P.x, y: 0.05, z: P.z, flat: true, s0: 2.2, s1: 6.8, rot: 0, spin: 1.1, life: ms / 1000, col: [0xffffff, L.acc.col, L.pal.mid], fi: 0.2, hold: 0.7, gain: 1.1 });
  V.emit('glyph', { x: P.x, y: 0.06, z: P.z, flat: true, s0: 1.4, s1: 4.4, rot: 1, spin: -1.8, life: ms / 1000, col: [L.pal.core, L.pal.hot], fi: 0.25, hold: 0.65, gain: 0.8 });
  V.emit('ring', { x: P.x, y: 0.07, z: P.z, flat: true, s0: 0.5, s1: 7, life: 0.7, col: L.pal.ring, fi: 0.04, hold: 0.1 });
  c.loop(ms, () => { for (let i = 0, n = V.n(3); i < n; i++) { const a = rnd(0, TAU), r = rnd(0.5, 3); bit(V, L.el, P.x + Math.cos(a) * r, 0.1, P.z + Math.sin(a) * r, -Math.sin(a) * 1.2, rnd(2.5, 5.5), Math.cos(a) * 1.2, 1); } });
  V.flash(L.acc.col, 2.4 * L.T.light, 1.2, P.x, 2, P.z);
};
/** A huge soft halo of rays behind the foe: the giant's shadow on the sky. */
const halo = (L, ms) => (V, c) => {
  const F = c.F;
  V.emit('rays', { x: F.x, y: 3.2, z: F.z, s0: 6, s1: 9, rot: 0, spin: 0.3, life: ms / 1000, col: [L.pal.mid, L.acc.col], fi: 0.25, hold: 0.6, gain: 0.55 });
  V.emit('glow', { x: F.x, y: 3, z: F.z, s0: 5, s1: 9, life: ms / 1000, col: [L.acc.col, L.pal.dark], fi: 0.3, hold: 0.6, gain: 0.5 });
};
const SKY = { kim: 0x161c34, moc: 0x0f2c18, thuy: 0x0a1c3a, hoa: 0x3a1010, tho: 0x2c1c0c };

/** The shared frame: rise, grow giant, roar, dash through, home. `scene` adds each element's own parts. */
function frame(L, small, scene) {
  return {
    summon: true, wide: true, dim: [200, 2600],
    moves: [
      { at: 200, what: 'rise', p: { ms: 700 } }, { at: 900, what: 'grow', p: { ms: 380, to: 1.55 * small } }, { at: 1250, what: 'roar', p: { ms: 520 } },
      { at: 1700, what: 'dash', p: { ms: 340, to: [0.62, 0, 0], high: 0.4 } }, { at: 2300, what: 'home', p: { ms: 520 } },
    ],
    sky: { col: SKY[L.el], at: 150, back: 2500 },
    fx: [[130, sigil(L, 1700)], [700, halo(L, 1900)], ...scene].sort((a, b) => a[0] - b[0]),
    hits: [hit(L, 1960)], end: 3000, aim: { x: 0.45 },
  };
}

export const DIVINE = {
  /** Kim: a night of steel; the tiger strikes through with five blades and arcs of lightning. */
  kim(L, o = {}) {
    return frame(L, o.small || 1, [
      [1700, (V, c) => trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.8, c.A.root.position.z), { life: 0.9, follow: 0.34, n: 22, w: 2, hot: 0xffffff, cool: 0x6aa0ff })],
      [1900, (V, c) => { [0.7, -0.6, 1.5, -1.2, 0.2].forEach((a, i) => blade(V, L, c.F, a, 1.5 + i * 0.05, i * 0.06)); }],
      [1960, (V, c) => { const F = c.F; for (let i = 0, n = V.n(9); i < n; i++) V.bolt(V3(F.x + rnd(-2, 2), 5, rnd(-2, 2)), V3(F.x + rnd(-1.6, 1.6), 0.1, rnd(-1.6, 1.6)), { n: 8, jag: 0.7, w: 0.4, col: 0xcfe8ff, life: 0.4, delay: rnd(0, 0.3) }); impactFx(L, 1.4)(V, c); }],
    ]);
  },
  /** Moc: green dusk; roots and vines erupt from the ground, a column of leaves winds round the foe. */
  moc(L, o = {}) {
    return frame(L, o.small || 1, [
      [1250, (V, c) => { for (let i = 0; i < (V.hi ? 6 : 4); i++) lash(V, c, L, { solid: true, base: 0x2c6a22, tip: 0x9ae04e, w: 0.55, side: i % 2 ? 1 : -1, delay: i * 0.08, life: 1.2, arc: rnd(0.8, 1.6), climb: rnd(1, 1.6) }); }],
      [1700, (V, c) => { for (let i = 0; i < 3; i++) helix(V, c.F.x, c.F.z, { life: 1, delay: i * 0.06, r0: 0.5, r1: 2.3, h: 5, y0: 0.05, turns: 1.6, w: 0.9, hot: 0xf4ffd0, cool: 0x4a9a2a, dir: i % 2 ? -1 : 1, spin: 6 }); }],
      [1960, (V, c) => { for (let i = 0, n = V.n(40); i < n; i++) bit(V, 'moc', c.F.x + rnd(-1.5, 1.5), rnd(0.5, 3), rnd(-1.5, 1.5), rnd(-3, 3), rnd(1, 5), rnd(-3, 3), 1.3); impactFx(L, 1.4)(V, c); }],
    ]);
  },
  /** Thuy: a stormy blue sky and rain; a tidal wall rolls over the table and crashes on the foe. */
  thuy(L, o = {}) {
    return frame(L, o.small || 1, [
      [400, (V, c) => c.loop(2200, () => { for (let i = 0, n = V.n(7); i < n; i++) V.emit('spark', { x: rnd(-1, 5.5), y: 6.5, z: rnd(-3, 3), vx: -0.8, vy: -13, s0: 0.1, s1: 0.06, stretch: 3, life: 0.5, col: [0xffffff, 0x7fd0ff], hold: 1, fi: 0.02 }); })],
      [1700, (V, c) => {
        trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.9, c.A.root.position.z), { life: 1, follow: 0.34, n: 24, w: 2.6, hot: 0xeafaff, cool: 0x1f78c8, wob: true });
        for (let i = 0; i < 3; i++) trail(V, p => p.set(c.A.root.position.x, c.A.root.position.y + 0.3 + i * 0.4, c.A.root.position.z + (i - 1) * 0.9), { life: 0.9, follow: 0.34, n: 20, w: 1.2, hot: 0xffffff, cool: 0x3a98e0 });
      }],
      [1960, (V, c) => { const F = c.F; for (let i = 0; i < 4; i++) helix(V, F.x, F.z, { life: 1, delay: i * 0.05, r0: 0.4, r1: 2.4, h: 4, y0: 0.05, turns: 1.1, w: 1, hot: 0xffffff, cool: 0x2a8acf, dir: i % 2 ? -1 : 1, spin: 7 }); impactFx(L, 1.4)(V, c); }],
    ]);
  },
  /** Hoa: a red sunset; the phoenix sweeps across the board on a great wing of flame and burns the foe. */
  hoa(L, o = {}) {
    return frame(L, o.small || 1, [
      [1700, (V, c) => { FX['summon.sweep'](V, c, { ms: 420 }); }],
      [1700, (V, c) => c.loop(900, () => { for (let i = 0, n = V.n(2); i < n; i++) V.emit('flameB', { x: rnd(0, 4.4), y: rnd(0, 2.5), z: rnd(-2, 2), vy: rnd(0.5, 2), s0: 0.9, s1: 1.8, life: 0.8, swirl: 4, col: [0xfff2c0, 0xff7a20, 0x701808], fi: 0.1, hold: 0.25 }); })],
      [1960, (V, c) => { const F = c.F; for (let i = 0, n = V.n(30); i < n; i++) propBit(V, L, F.x + rnd(-1.5, 1.5), 0.5, rnd(-1.5, 1.5), rnd(-2, 2), rnd(0, 3), rnd(-2, 2), 1.3); impactFx(L, 1.5)(V, c); }],
    ]);
  },
  /** Tho: an amber sky; boulders and a golden beam fall from it and the whole ground quakes. */
  tho(L, o = {}) {
    return frame(L, o.small || 1, [
      [1250, (V, c) => rain(V, c, L, 22, 0, 900)],
      [1700, (V, c) => {
        const F = c.F, life = 0.5;
        V.ribbon({ life, seg: 14, solid: false, path: (u, age, out) => out.set(F.x - 0.2, 7 * (1 - u), 0), width: (u, age) => 1.6 * Math.min(1, age / 0.1) * Math.max(0, 1 - age / life), col: (u, age, out) => out.setHex(0xffd060).multiplyScalar(Math.min(1, age / 0.08) * Math.max(0, 1 - age / life)) });
        V.emit('glow', { x: F.x, y: 0.3, z: 0, s0: 1, s1: 5, life: 0.6, col: [0xffffff, 0xe09030], fi: 0.1, hold: 0.3 });
      }],
      [1960, (V, c) => { impactFx(L, 1.5)(V, c); FX['earth.quake'](V, c, { k: 1, xk: 0.5 }); }],
    ]);
  },
};
void gatherFx; void clamp; void helix;
