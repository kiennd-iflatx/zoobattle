/**
 * Phong cách "Xa Xỉ" (game-data flair.items with `luxe: true`, priced
 * 40M–150M): the most expensive looks of the game, made to be shown off. Gold, platinum and gems in the luxe
 * metal shader (luxe-metal.js: stepped studio reflection, dark edges, a shine sweep, a warm light at night),
 * readable from the game's camera on a phone. One class each:
 *
 *   luxeCrown   Vương Miện Kim Cương  a tall imperial crown sitting on the hair (two arches, an orb and a big
 *                                     diamond on top, ruby / sapphire / emerald on the band, pearls on the points);
 *                                     arrives dropping from the sky with a spin and a bounce; a gem flashes now and then
 *   luxeWings   Cánh Vàng Ròng        two big wings of layered gold feathers (coverts, secondaries, primaries on a
 *                                     folding wrist): folded on the back when still, spread and beating when walking,
 *                                     hard when running or in the air; gold dust falls on each downstroke; now and then
 *                                     a still wearer stretches them open; they burst open on arrival
 *   luxeCoins   Mưa Vàng              thick gold coins with a square hole circling on two tilted rings, flipping; faster
 *                                     and trailing when walking; every few seconds one jumps over the head in an arc
 *                                     and lands with a jingle
 *   luxeCarpet  Thảm Đỏ Hoàng Gia     a red carpet with gold borders, a medallion and tassels unrolls in front of the
 *                                     feet (a roll running out ahead) when put on and each time the wearer stops; walking,
 *                                     it rolls up and a short red-carpet trail is laid under the steps, gold sparkles
 *
 * Body axes (onModel): +x forward, −x back, z sideways, y up. Low quality: fewer particles and coins; reduced motion
 * (this.calm): slower, no jumps or stretches. Sounds and the shared entrance go through luxeHooks (luxe-moments.js).
 */
import * as THREE from 'three';
import { kit, B, add, G } from '../../engine/kit.js';
import { FlairEffect, Flair } from './flair.js';
import { TAU, ease, back, sparkleBurst, hullGeo, hullMat } from './flair-kit.js';
import { POOLS } from './flair-effects.js';
import { toyGeo, toyMat, mat, fxMesh, fxInstanced, backOut, Motion, LIFT } from './look-kit.js';
import { PALETTE as P, luxeGeo, metalMat, luxeHooks } from './luxe-metal.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const grow = (S, k, f = 0.5) => Math.max(0.001, k * (1 + (S - 1) * f));
const clamp01 = u => Math.min(1, Math.max(0, u));
const VELVET = 0x7a1022, VELVET_D = 0x560a18, ERMINE = 0xf2ece0;

/** A diamond (octahedron, taller than wide) or any mesh, coloured, scaled, placed: merged later. */
function gem(g, r, c, x, y, z, sy = 1.3, kind = 'oct') {
  const m = new THREE.Mesh(kind === 'oct' ? new THREE.OctahedronGeometry(r, 0) : new THREE.IcosahedronGeometry(r, 0), kit.mat(c));
  m.position.set(x, y, z); m.scale.set(1, sy, 1); g.add(m);
  return m;
}
/** A box turned by ry about y (radial pieces of a ring). */
function rb(w, h, d, c, x, y, z, ry, g) { const m = B(w, h, d, c, x, y, z, g); m.rotation.y = ry; return m; }

/** The halo shell: back faces of a slightly bigger copy, so the glow shows only round the edges (never over the part). */
const rimMat = key => mat('luxe.rim.' + key, () => hullMat(0xffd27a, 0.022, 0.3));

/* ══ Vương Miện Kim Cương ═══════════════════════════════════════ */
const R = 0.25; // the band's radius
const CROWN = () => luxeGeo('crown', g => {
  // the band: eight sides, a dark lip below, a bright lip above
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU, len = 2 * R * Math.tan(Math.PI / 8) + 0.012, x = Math.cos(a), z = Math.sin(a);
    rb(0.06, 0.13, len, P.gold.mid, x * R, 0.02, z * R, -a, g);
    rb(0.08, 0.035, len + 0.012, P.gold.deep, x * (R + 0.008), 0, z * (R + 0.008), -a, g);
    rb(0.075, 0.03, len + 0.01, P.gold.hi, x * (R + 0.006), 0.15, z * (R + 0.006), -a, g);
    // points: tall ones on the four sides, short ones between; a pearl on each
    const tall = i % 2 === 0, px = x * R, pz = z * R;
    if (tall) {
      rb(0.1, 0.1, 0.1, P.gold.mid, px, 0.17, pz, -a, g);
      rb(0.075, 0.08, 0.075, P.gold.hi, px, 0.26, pz, -a, g);
      rb(0.05, 0.06, 0.05, P.gold.hi, px, 0.33, pz, -a, g);
      gem(g, 0.042, P.pearl.hi, px, 0.43, pz, 1, 'ico');
    } else {
      rb(0.08, 0.07, 0.08, P.gold.lo, px, 0.17, pz, -a, g);
      gem(g, 0.035, P.pearl.mid, px, 0.28, pz, 1, 'ico');
    }
    // gems on the band: a big one on each side, little diamonds between
    const gx = x * (R + 0.04), gz = z * (R + 0.04);
    if (tall) gem(g, 0.05, [P.ruby.mid, P.sapphire.mid, P.emerald.mid, P.sapphire.mid][i / 2], gx, 0.085, gz, 1.25).scale.x = 0.7;
    else gem(g, 0.03, P.diamond.hi, gx, 0.085, gz, 1.2);
  }
  // two arches over the top, crossing; pearls along them
  for (const axis of [0, 1]) {
    for (let k = 1; k < 8; k++) {
      const u = k / 8, a = Math.PI * u, r = R - 0.03, along = -Math.cos(a) * r, y = 0.16 + Math.sin(a) * 0.22;
      const m = B(axis ? 0.07 : 0.065, 0.06, axis ? 0.065 : 0.07, P.gold.mid, axis ? 0 : along, y, axis ? along : 0, g);
      if (axis) m.rotation.x = -(a - Math.PI / 2) * 0.9; else m.rotation.z = (a - Math.PI / 2) * 0.9;
      if (k % 2 === 0) gem(g, 0.022, P.pearl.hi, axis ? 0 : along, y + 0.055, axis ? along : 0, 1, 'ico');
    }
  }
  // the orb and the big diamond on top
  gem(g, 0.075, P.gold.hi, 0, 0.45, 0, 1, 'ico');
  B(0.12, 0.03, 0.12, P.gold.deep, 0, 0.39, 0, g);
  B(0.05, 0.06, 0.05, P.gold.mid, 0, 0.5, 0, g);
  gem(g, 0.075, P.diamond.mid, 0, 0.62, 0, 1.4);
});
// The velvet cap inside the band, an ermine rim (cloth: the plain toy material)
const CAP = () => toyGeo('luxe-crown-cap', g => {
  B(0.44, 0.12, 0.44, VELVET, 0, 0.03, 0, g);
  B(0.34, 0.08, 0.34, VELVET, 0, 0.15, 0, g);
  B(0.2, 0.05, 0.2, VELVET_D, 0, 0.23, 0, g);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + TAU / 16; B(0.05, 0.05, 0.05, ERMINE, Math.cos(a) * (R - 0.02), 0.0, Math.sin(a) * (R - 0.02), g); }
});
// where the gems flash (crown coordinates)
const CROWN_GEMS = [[R + 0.04, 0.085, 0], [0, 0.085, R + 0.04], [-(R + 0.04), 0.085, 0], [0, 0.085, -(R + 0.04)], [0, 0.64, 0], [0, 0.64, 0], [R, 0.43, 0], [0, 0.43, R], [-R, 0.43, 0], [0, 0.43, -R]];
const HAT_TOP = { hat_gold_top: 2.26 };

class LuxeCrownEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const head = this.onModel();
    this.g = new THREE.Group(); head.add(this.g);
    this.crown = fxMesh(CROWN(), metalMat(0.7, 0.3), this.g);
    fxMesh(CAP(), toyMat('luxeCap', 0x1a0408), this.g);
    this.rim = fxMesh(mat('luxe.crownHull', () => hullGeo(CROWN())), rimMat('crown'), this.g);
    this.rim.renderOrder = 2;
    this.glint = this.shared('sparkGold', POOLS.sparkGold); this.dust = this.shared('goldSpark', POOLS.goldSpark);
    this.drop = 1; this.next = 1; this.spun = 0;
  }
  /** Where the crown sits: on the hair, or on top of a hat. */
  seatY() {
    const L = this.model.look || {}, hat = this.model._outfitData && this.model._outfitData.hat;
    if (hat && HAT_TOP[hat]) return HAT_TOP[hat];
    return L.cap || L.hatOn ? 1.93 : 1.8;
  }
  at3(x, y, z) { this.g.updateWorldMatrix(true, false); return this.g.localToWorld(_p.set(x, y, z)).toArray(); }
  update(dt, t, k) {
    this.drop = Math.min(1, this.drop + dt / (this.calm ? 0.5 : 0.9));
    const world = this.S > 1.2, S = grow(this.S, k, 0.55) * (world ? 1.08 : 0.9); // the bag preview frames it close: a little smaller
    // falls from the sky with a turn, lands with a squash and a little bounce
    const u = this.drop, fall = 1 - ease(Math.min(1, u / 0.6)), land = u > 0.6 ? Math.sin((u - 0.6) / 0.4 * Math.PI) * (1 - u) : 0;
    const ring = R * S, lift = Math.max(0, 0.29 - ring) * 1.1; // a small crown sits higher, on the hair
    this.g.position.y = this.seatY() + lift + fall * (world ? 1.2 : 0.5) + land * 0.25;
    this.g.rotation.y = fall * TAU * (this.calm ? 0.25 : 1);
    const sq = u > 0.6 && u < 0.75 ? 1 - Math.sin((u - 0.6) / 0.15 * Math.PI) * 0.2 : 1;
    this.g.scale.set(S * (2 - sq), S * sq, S * (2 - sq));
    if (u >= 0.6 && !this.spun) { this.spun = 1; if (this.burstNow) { sparkleBurst(this.dust, ...this.at3(0, 0.2, 0), this.low ? 8 : 18, 1.4); luxeHooks.sfx('luxe_crown', this.model.g.position); } }
    this.rim.material.opacity = (0.16 + 0.1 * Math.sin(t * 2.2)) * k;
    // a gem flashes: a big four-ray glint, now and then
    if (t > this.next && k > 0.6 && u >= 1) {
      this.next = t + (this.low ? 1.8 : 0.9) + Math.random() * 1.1;
      const p = CROWN_GEMS[(Math.random() * CROWN_GEMS.length) | 0];
      this.glint.emit(...this.at3(p[0], p[1] + 0.03, p[2]), { size: 0.34 + Math.random() * 0.18, life: 0.55, shape: 'twinkle', spin: 1.5 });
    }
  }
  burst() { this.drop = 0; this.spun = 0; this.burstNow = true; luxeHooks.entrance(this.model); }
}
Flair.define('luxeCrown', LuxeCrownEffect);

/* ══ Cánh Vàng Ròng ════════════════════════════════════════════ */
/**
 * One feather hanging from (0, y0, z0) along the wing (z = side × along), `len` long, fanned `ang` radians
 * towards the tip: a gold blade, a darker shaft down its middle standing out on both faces, a narrower point.
 */
function feather(g, side, x, y0, z0, len, wid, ang, body, tip) {
  const dy = -Math.cos(ang), dz = Math.sin(ang) * side, rx = -side * ang;
  const put = (w, h, d, c, f) => { const m = B(w, h, d, c, x, 0, 0, g); m.position.set(x, y0 + dy * len * f, z0 + dz * len * f); m.rotation.x = rx; return m; };
  put(0.03, len * 0.84, wid, body, 0.42);
  put(0.024, len * 0.22, wid * 0.62, tip, 0.9);
  put(0.042, len * 0.8, 0.02, P.gold.deep, 0.44);
}
/** The inner half of a wing (shoulder to wrist), one side: the arm, a row of coverts, five secondaries. */
const WING_IN = side => luxeGeo('wingIn' + side, g => {
  const L = 0.42;
  B(0.08, 0.09, L + 0.04, P.gold.deep, 0, -0.045, side * L / 2, g);
  B(0.06, 0.04, L, P.gold.hi, 0.012, 0.03, side * L / 2, g);
  for (let i = 0; i < 5; i++) feather(g, side, -0.015, -0.03, side * (0.06 + i * 0.085), 0.56 - i * 0.025, 0.11, 0.04 + i * 0.03, i % 2 ? P.gold.mid : P.gold.lo, P.gold.hi);
  for (let i = 0; i < 6; i++) feather(g, side, 0.03, 0.0, side * (0.04 + i * 0.07), 0.2, 0.09, 0.05, i % 2 ? P.gold.hi : P.gold.mid, P.gold.hi);
});
/** The outer half (wrist to tip): six primaries fanning out, longer towards the tip, coverts over their roots. */
const WING_OUT = side => luxeGeo('wingOut' + side, g => {
  const L = 0.4;
  B(0.07, 0.08, L, P.gold.deep, 0, -0.04, side * L / 2, g);
  B(0.05, 0.035, L - 0.04, P.gold.hi, 0.012, 0.025, side * L / 2, g);
  for (let i = 0; i < 6; i++) feather(g, side, -0.02, -0.03, side * (0.03 + i * 0.07), 0.5 + i * 0.06, 0.1, 0.2 + i * 0.14, i % 2 ? P.gold.mid : P.gold.lo, P.gold.hi);
  for (let i = 0; i < 5; i++) feather(g, side, 0.025, 0.0, side * (0.03 + i * 0.07), 0.17, 0.08, 0.15 + i * 0.08, P.gold.hi, P.gold.hi);
  gem(g, 0.04, P.ruby.mid, 0.03, 0.01, side * 0.02, 1, 'ico'); // a ruby at the wrist
});

const SWEEP = 0.45; // the spread wings' sweep back (rad)
class LuxeWingsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const body = this.onModel();
    const m = metalMat(1.1, 1.7);
    this.pair = [1, -1].map(side => {
      const sh = new THREE.Group(); sh.rotation.order = 'YXZ';
      sh.position.set(-0.24 - backOut(this.model), 1.34, side * 0.1); body.add(sh);
      fxMesh(WING_IN(side), m, sh);
      const wr = new THREE.Group(); wr.rotation.order = 'YXZ'; wr.position.set(0, 0, side * 0.42); sh.add(wr);
      fxMesh(WING_OUT(side), m, wr);
      return { side, sh, wr };
    });
    this.dust = this.shared('goldSpark', POOLS.goldSpark); this.glint = this.shared('sparkGold', POOLS.sparkGold);
    this.motion = new Motion(); this.vy = 0; this.lastY = null;
    this.spread = 0; this.phase = 0; this.prevS = 0; this.open = 1; this.stretch = 0; this.nextStretch = 4 + Math.random() * 3;
  }
  update(dt, t, k) {
    const mo = this.motion.update(this.root.position, dt), y = this.root.position.y;
    if (this.lastY !== null && dt > 0) this.vy += ((y - this.lastY) / dt - this.vy) * Math.min(1, dt * 8);
    this.lastY = y;
    const air = Math.abs(this.vy) > 0.8, run = mo.speed > 2.6, walk = mo.speed > 0.35;
    // still: folded on the back; now and then a stretch (open, one big beat, fold); arriving: burst open
    this.open = Math.min(1, this.open + dt / 1.6);
    if (!walk && !air && !this.calm) { this.nextStretch -= dt; if (this.nextStretch <= 0) { this.stretch = 1; this.nextStretch = 7 + Math.random() * 5; } }
    this.stretch = Math.max(0, this.stretch - dt / 2.2);
    const show = Math.max(this.open < 1 ? Math.sin(this.open * Math.PI) * 1.2 : 0, Math.sin(this.stretch * Math.PI) * 1.1);
    const want = clamp01(Math.max(walk ? 1 : 0, air ? 1 : 0, show));
    this.spread += (want - this.spread) * Math.min(1, dt * (want > this.spread ? 6 : 3));
    const amp = (air || run ? 0.62 : walk ? 0.34 : 0.5 * show) * (this.calm ? 0.5 : 1);
    const rate = (air || run ? 10 : walk ? 6 : 4.5) * (this.calm ? 0.6 : 1);
    this.phase += dt * rate;
    const s = Math.sin(this.phase), f = this.spread;
    const S = grow(this.S, k, 0.55) * 1.08;
    for (const w of this.pair) {
      w.sh.scale.setScalar(S);
      // still: held half open behind the shoulders, the tips over the head, the hands folded back a little (seen from
      // the front as two gold fans); spread: out to the sides, lifted, beating; the hand follows a beat late
      // a wing is a hanging curtain (the y-z plane): turned about 0.45 rad either way the two make a V, so from the front, the back
      // and the side each of them keeps well over half its width in view (at 0.28 one was a thin line from the side)
      w.sh.rotation.y = -w.side * (0.8 * (1 - f) + SWEEP * f);
      w.sh.rotation.x = -w.side * ((0.45 + 0.04 * Math.sin(t * 1.3)) * (1 - f) + (0.3 + amp * s) * f);
      w.wr.rotation.y = -w.side * (0.6 * (1 - f) + 0.12 * f);
      w.wr.rotation.x = -w.side * (0.22 * (1 - f) + amp * 0.55 * Math.sin(this.phase - 0.9) * f);
    }
    // gold dust off the wing tips on each downstroke
    if (f > 0.5 && this.prevS > 0 && s <= 0 && k > 0.5) {
      const h = this.model.heading || 0, n = this.low ? 2 : 5, span = 0.85 * S;
      for (const side of [1, -1]) for (let i = 0; i < n; i++) {
        const bx = -Math.cos(h) * 0.35 + Math.sin(h) * side * span * (0.6 + Math.random() * 0.4), bz = Math.sin(h) * 0.35 + Math.cos(h) * side * span * (0.6 + Math.random() * 0.4);
        this.dust.emit(...this.at(bx, 0.9 + Math.random() * 0.5, bz), { vy: -0.5 - Math.random() * 0.4, vx: (Math.random() - 0.5) * 0.4, vz: (Math.random() - 0.5) * 0.4, size: 0.035 + Math.random() * 0.03, life: 0.9 + Math.random() * 0.4, spin: 4, grav: 0.6 });
      }
      if (run || air || show > 0.6) luxeHooks.sfx('luxe_flap', this.model.g.position);
    }
    this.prevS = s;
  }
  burst() { this.open = 0; luxeHooks.entrance(this.model); }
}
Flair.define('luxeWings', LuxeWingsEffect);

/* ══ Mưa Vàng ══════════════════════════════════════════════════ */
// A thick gold coin standing up (face along z): a dark rim, the face, a raised ring, a square hole
const COIN = () => luxeGeo('coin', g => {
  const turn = m => { m.rotation.x = Math.PI / 2; return m; };
  turn(add(G.cyl(0.13, 0.13, 0.036, 8), P.gold.lo, 0, 0, 0, g)).rotation.y = Math.PI / 8;
  turn(add(G.cyl(0.112, 0.112, 0.048, 8), P.gold.mid, 0, 0, 0, g)).rotation.y = Math.PI / 8;
  turn(add(G.cyl(0.07, 0.07, 0.058, 8), P.gold.hi, 0, 0, 0, g)).rotation.y = Math.PI / 8;
  B(0.045, 0.045, 0.064, 0x3a2008, 0, -0.0225, 0, g); // the hole
  for (const [x, y] of [[0, 0.088], [0, -0.088], [0.088, 0], [-0.088, 0]]) B(0.022, 0.022, 0.056, P.gold.hi, x, y - 0.011, 0, g); // four characters
});
class LuxeCoinsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    this.n = this.low ? 7 : 12;
    this.coins = fxInstanced(COIN(), metalMat(0.3, 0.9), this.n + 1, this.onRoot()); // the last one is the jumper
    this.glint = this.shared('sparkGold', POOLS.sparkGold); this.dust = this.shared('goldSpark', POOLS.goldSpark);
    this.motion = new Motion();
    this.pop = 1; this.next = 0; this.spin = 0; this.ang = 0;
    this.hop = null; this.nextHop = 2 + Math.random() * 2;
  }
  update(dt, t, k) {
    this.pop = Math.min(1, this.pop + dt / 0.8);
    const mo = this.motion.update(this.root.position, dt), moving = clamp01(mo.speed / 2.2);
    const S = grow(this.S, k, 0.6) * 1.1, wide = this.wide;
    const sp = (this.calm ? 0.5 : 1) * (0.9 + 1.6 * moving);
    this.ang += dt * sp;
    // trail: coins lag behind the walk, more the higher they fly
    const tx = -mo.vx * 0.12, tz = -mo.vz * 0.12;
    const open = back(this.pop);
    for (let i = 0; i < this.n; i++) {
      const A = i < Math.ceil(this.n * 0.6), m = A ? Math.ceil(this.n * 0.6) : this.n - Math.ceil(this.n * 0.6), j = A ? i : i - Math.ceil(this.n * 0.6);
      const a = (A ? this.ang : -this.ang * 0.8 + 0.4) + j / m * TAU, r = (A ? 0.66 : 0.56) * wide * open;
      const tilt = A ? 0.32 : -0.26, y0 = A ? 1.15 : 0.6;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, y = y0 + Math.sin(a) * r * Math.sin(tilt) + 0.05 * Math.sin(t * 3 + i);
      const lag = (y / 1.6);
      _q.setFromEuler(_e.set(0, -a + t * (this.calm ? 2 : 4.5) + i, 0.2 * Math.sin(t * 2 + i)));
      const s = S * (0.25 + 0.75 * open);
      _m.compose(_p.set(x + tx * lag, y, z + tz * lag), _q, _s.set(s, s, s));
      this.coins.setMatrixAt(i, _m);
    }
    // the jumper: up over the head from one side to the other, spinning fast; a jingle where it lands
    if (!this.hop && !this.calm && k > 0.8) { this.nextHop -= dt; if (this.nextHop <= 0) { const a = Math.random() * TAU; this.hop = { u: 0, a }; this.nextHop = 2.6 + Math.random() * 2.4; } }
    if (this.hop) {
      const H = this.hop; H.u += dt / 1.05;
      const u = H.u, r = 0.62 * wide, x = Math.cos(H.a) * r * (1 - 2 * u), z = Math.sin(H.a) * r * (1 - 2 * u), y = 0.7 + Math.sin(u * Math.PI) * 1.75;
      _q.setFromEuler(_e.set(u * 14, H.a, 0));
      _m.compose(_p.set(x, y, z), _q, _s.setScalar(S * 1.15));
      this.coins.setMatrixAt(this.n, _m);
      if (!H.top && u > 0.5) { H.top = 1; this.glint.emit(...this.at(x, y + 0.05, z), { size: 0.4, life: 0.5, shape: 'twinkle', spin: 1.5 }); }
      if (u >= 1) { this.hop = null; sparkleBurst(this.dust, ...this.at(x, 0.7, z), this.low ? 4 : 8, 0.9); luxeHooks.sfx('luxe_jingle', this.model.g.position); }
    } else { _m.makeScale(0, 0, 0); this.coins.setMatrixAt(this.n, _m); }
    this.coins.instanceMatrix.needsUpdate = true;
    if (t > this.next && k > 0.6) {
      this.next = t + (this.low ? 0.9 : 0.45);
      const a = this.ang + Math.random() * TAU, r = 0.64 * wide;
      this.glint.emit(...this.at(Math.cos(a) * r, 0.6 + Math.random() * 0.8, Math.sin(a) * r), { size: 0.26 + Math.random() * 0.12, life: 0.45, shape: 'twinkle', spin: 1 });
    }
  }
  burst() {
    this.pop = 0; luxeHooks.entrance(this.model);
    sparkleBurst(this.dust, ...this.at(0, 1.0, 0), this.low ? 8 : 16, 1.6);
  }
  dispose() { this.coins.dispose(); super.dispose(); }
}
Flair.define('luxeCoins', LuxeCoinsEffect);

/* ══ Thảm Đỏ Hoàng Gia ═════════════════════════════════════════ */
const SLIM = 0.3; // below this unroll the cloth narrows with its length
const CL = 1.7, CW = 0.92, BACK = 0.5;
/** The cloth's full size (metres) and the roll's radius, for the parts check (the jest geometry is a stand-in). */
export const CARPET_SIZE = { length: CL, width: CW, roll: 0.11 }; // carpet length (along the facing), width; how far it starts behind the feet
// The cloth, laid from x = 0 (behind the heels) to x = CL: red with a darker band inside the border
const CLOTH = () => toyGeo('luxe-carpet-cloth', g => {
  B(CL, 0.022, CW, 0x8a1424, CL / 2, 0, 0, g);
  B(CL - 0.2, 0.026, CW - 0.2, 0x5e0c18, CL / 2, 0, 0, g);
  B(CL - 0.28, 0.03, CW - 0.28, 0x9a1a28, CL / 2, 0, 0, g);
  for (let i = 0; i < 5; i++) B(0.1, 0.032, CW - 0.4, 0x84141f, 0.35 + i * 0.25, 0, 0, g); // a woven pattern
});
// The gold: borders, corner pieces, the medallion, tassels at both ends
const CARPET_GOLD = () => luxeGeo('carpet', g => {
  for (const s of [1, -1]) {
    B(CL, 0.034, 0.06, P.gold.lo, CL / 2, 0, s * (CW / 2 - 0.04), g);
    B(CL - 0.24, 0.036, 0.025, P.gold.mid, CL / 2, 0, s * (CW / 2 - 0.12), g);
    for (const e of [0.05, CL - 0.05]) { B(0.08, 0.04, 0.08, P.gold.hi, e, 0, s * (CW / 2 - 0.05), g); }
  }
  for (const e of [0.04, CL - 0.04]) B(0.05, 0.034, CW, P.gold.lo, e, 0, 0, g);
  for (let i = 0; i < 9; i++) { const z = (i - 4) * (CW - 0.1) / 8; B(0.11, 0.02, 0.035, P.gold.lo, -0.05, 0, z, g); B(0.11, 0.02, 0.035, P.gold.lo, CL + 0.05, 0, z, g); }
  const mx = CL * 0.55;
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; rb(0.06, 0.04, 0.12, P.gold.mid, mx + Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17, -a, g); }
  gem(g, 0.07, P.ruby.mid, mx, 0.03, 0, 0.5);
  for (const dx of [-0.42, 0.42]) gem(g, 0.035, P.gold.hi, mx + dx, 0.02, 0, 0.5);
});
// The roll that runs ahead while it unrolls (along z: the width)
const ROLL = () => luxeGeo('carpet-roll', g => {
  const turn = m => { m.rotation.x = Math.PI / 2; return m; };
  turn(add(G.cyl(0.1, 0.1, CW - 0.02, 8), 0x8a1424, 0, 0, 0, g));
  turn(add(G.cyl(0.11, 0.11, 0.05, 8), P.gold.mid, 0, 0, CW / 2 - 0.02, g));
  turn(add(G.cyl(0.11, 0.11, 0.05, 8), P.gold.mid, 0, 0, -CW / 2 + 0.02, g));
});
// A short piece of carpet laid under a step of the trail (lies along x)
const TRAIL = { geo: null };
const STRIDE = 0.55;
const CARPET_POOLS = {
  trail: () => ({ geo: TRAIL.geo || (TRAIL.geo = toyGeo('luxe-carpet-trail', g => {
    B(0.5, 0.02, 0.5, 0x8a1424, 0, 0, 0, g); B(0.5, 0.026, 0.05, 0xc8901c, 0, 0, 0.22, g); B(0.5, 0.026, 0.05, 0xc8901c, 0, 0, -0.22, g);
    B(0.12, 0.028, 0.12, P.gold.mid, 0, 0, 0, g);
  })), mat: toyMat('luxeTrail', 0x1a0606), n: 160 }),
};

class LuxeCarpetEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    this.g = this.onRoot();
    this.lay = new THREE.Group(); this.g.add(this.lay);
    this.cloth = fxMesh(CLOTH(), toyMat('luxeCarpet', 0x200808), this.lay);
    this.gold = fxMesh(CARPET_GOLD(), metalMat(0.4, 2.3), this.lay);
    this.roll = fxMesh(ROLL(), metalMat(0.3, 0.2), this.g);
    this.trail = this.shared('luxeTrail', CARPET_POOLS.trail); this.glint = this.shared('sparkGold', POOLS.sparkGold);
    this.motion = new Motion(); this.acc = 0; this.side = 1;
    this.u = 0; this.want = 1; this.still = 0; this.yaw = this.model.heading || 0; this.next = 0;
  }
  update(dt, t, k) {
    const mo = this.motion.update(this.model.g.position, dt), s0 = this.root.scale.x || 1;
    const moving = mo.speed > 0.5;
    this.still = moving ? 0 : this.still + dt;
    // walking: rolled up, a trail under the steps; stopped a moment: unrolls ahead of the feet
    if (moving && this.want) { this.want = 0; }
    if (!moving && !this.want && this.still > 0.35) { this.want = 1; this.yaw = this.model.heading || 0; luxeHooks.sfx('luxe_unroll', this.model.g.position); }
    this.u += (this.want ? dt / (this.calm ? 0.5 : 0.85) : -dt / 0.22);
    this.u = clamp01(this.u);
    const S = grow(this.S, k, 0.35), u = this.want ? ease(this.u) : this.u;
    this.g.rotation.y = this.yaw;
    this.lay.position.set(-BACK * S, 0, 0);
    // the cloth is never a bar: while it is short (u < SLIM) it is narrow too, so the shape keeps its proportions, and below 3% it is not drawn
    // (a cloth squeezed along x only, left at the stop's heading while the wearer walks off, is a red stick with gold tips: owner 13-12 and 14-12)
    const slim = Math.min(1, u / SLIM);
    this.lay.scale.set(Math.max(0.001, u) * S, 1, S * Math.max(0.2, slim));
    this.lay.visible = u > 0.03;
    const unrolling = !!this.want && this.u < 1; // (a real boolean: three.js draws everything whose `visible` is not strictly false, and `0 && x` is 0)
    this.roll.visible = !!(unrolling && this.lay.visible); // (never the roll alone: a red rod with gold ends)
    if (this.roll.visible) {
      const rr = (1 - u) * 0.9 + 0.35;
      this.roll.position.set((-BACK + CL * u) * S, 0.1 * rr * S, 0);
      this.roll.scale.set(rr * S, rr * S, S * Math.max(0.2, slim)); // (the roll is as long as the cloth is wide)
      this.roll.rotation.z = -u * 9;
    }
    // the trail: a piece of carpet under each step, gold sparkles on it
    this.acc += mo.d;
    if (moving && k > 0.3 && this.acc >= STRIDE * s0) {
      this.acc = 0; this.side = -this.side;
      const p = this.root.position, d = mo.dir;
      this.trail.emit(p.x, p.y + LIFT * 0.5, p.z, { flat: true, ry: -d, size: 1.15 * s0, life: 1.3, shape: 'hold' });
      if (Math.random() < (this.low ? 0.4 : 0.85)) this.glint.emit(p.x + (Math.random() - 0.5) * 0.4, p.y + 0.12, p.z + (Math.random() - 0.5) * 0.4, { size: 0.24, life: 0.45, shape: 'twinkle', spin: 1 });
    }
    // gold glints running along the borders while it lies there
    if (!moving && this.u >= 1 && t > this.next && k > 0.6) {
      this.next = t + (this.low ? 0.9 : 0.4);
      const along = (-BACK + Math.random() * CL) * S, across = (Math.random() < 0.5 ? 1 : -1) * (CW / 2 - 0.05) * S, c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
      this.glint.emit(...this.at(along * c + across * sn, 0.1, -along * sn + across * c), { size: 0.22 + Math.random() * 0.1, life: 0.5, shape: 'twinkle', spin: 1 });
    }
  }
  burst() { this.u = 0; this.want = 1; this.yaw = this.model.heading || 0; luxeHooks.entrance(this.model); luxeHooks.sfx('luxe_unroll', this.model.g.position); }
}
Flair.define('luxeCarpet', LuxeCarpetEffect);
