/**
 * Phong cách "Trên đầu" looks of the third wave (game-data flair.items, slot head), one class each:
 *
 *   sprout       Mầm cây       a green sprout that grows, gets watered by a drop of its own, wilts, regrows
 *   catEars      Tai mèo       two ginger ears, a twitch now and then and a tiny "meo" sparkle
 *   devilHorns   Sừng tiểu quỷ little red horns, a puff of ember from the tips every so often
 *   miniUfo      Đĩa bay mini  a saucer hovering over the head; its beam blinks on and lifts sparkles
 *   rainbowArc   Cầu vồng nhỏ  a little rainbow arch with a cloud puff on each end, swaying
 *   starCrown    Vương miện sao a gold band with five stars circling, sparkles (earned: level 60)
 *
 * Head looks hang at standard heights (head top 1.86 m); the base class lifts them onto a shaped head (part 'head').
 * Shapes are merged once (toyGeo), materials once, particles from the scene's shared pools. `low` = fewer, `calm` = slower.
 */
import * as THREE from 'three';
import { kit, B, add, G } from '../../engine/kit.js';
import { FlairEffect, Flair } from './flair.js';
import { TAU, GOLD, back, starGeo, sparkleBurst, glowMat } from './flair-kit.js';
import { POOLS } from './flair-effects.js';
import { POOL2 } from './back-looks.js';
import { FEET_POOLS } from './feet-looks.js';
import { toyGeo, toyMat, mat, fxMesh, fxInstanced, Motion } from './look-kit.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const grow = (S, k, f = 0.5) => Math.max(0.001, k * (1 + (S - 1) * f));

/* ── Mầm cây ──────────────────────────────────────────────────── */
const SPROUT = () => toyGeo('sprout', g => {
  B(0.05, 0.2, 0.05, 0x5aa83a, 0, 0.1, 0, g);
  const l = B(0.2, 0.04, 0.1, 0x7ccf4a, 0.1, 0.22, 0, g); l.rotation.z = 0.35;
  const r = B(0.2, 0.04, 0.1, 0x4f9a2e, -0.1, 0.2, 0, g); r.rotation.z = -0.35;
  B(0.07, 0.07, 0.07, 0x7ccf4a, 0, 0.27, 0, g);
});
class SproutEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx); this.size = 1.7; // drawn a little big: the game camera is far
    const head = this.onModel();
    this.g = new THREE.Group(); this.g.position.set(-0.02, 1.84, 0); head.add(this.g);
    fxMesh(SPROUT(), toyMat('sprout', 0x0c1a06), this.g);
    this.drops = this.shared('splashDrop', FEET_POOLS.splashDrop); this.sparks = this.shared('sparkWhite', POOLS.sparkWhite);
    this.cycle = Math.random() * 10; this.dropped = false; this.pop = 0;
  }
  update(dt, t, k) {
    this.pop = Math.min(1, this.pop + dt / 0.5);
    this.cycle = (this.cycle + dt * (this.calm ? 0.6 : 1)) % 10; // 0-3 grows, 3-4 water, 4-7 full, 7-9 wilts, 9-10 shrinks to a bud
    const c = this.cycle;
    const h = c < 3 ? 0.35 + 0.65 * (c / 3) : c < 9 ? 1 : 1 - 0.6 * (c - 9), droop = c > 7 && c < 9 ? (c - 7) / 2 : 0;
    this.g.scale.set(grow(this.S, k) * this.size * back(this.pop), grow(this.S, k) * this.size * back(this.pop) * Math.max(0.2, h), grow(this.S, k) * this.size * back(this.pop));
    this.g.rotation.z = droop * 0.7 + 0.05 * Math.sin(t * 1.6);
    if (c > 3 && c < 3.2 && !this.dropped && k > 0.5) { // a drop falls from nowhere on the sprout, a sparkle: it perks up
      this.dropped = true;
      const p = this.g.localToWorld(_p.set(0, 0.7, 0)).toArray();
      this.drops.emit(p[0], p[1], p[2], { vy: -1.2, size: 0.5, life: 0.5, grav: 4 });
      sparkleBurst(this.sparks, p[0], p[1] - 0.45, p[2], this.low ? 2 : 4, 0.6);
    } else if (c < 3 || c > 3.5) this.dropped = false;
  }
  burst() { this.pop = 0; this.cycle = 0.5; }
}
Flair.define('sprout', SproutEffect);

/* ── Tai mèo ──────────────────────────────────────────────────── */
const CAT_EAR = () => toyGeo('cat-ear', g => {
  B(0.14, 0.12, 0.05, 0xe8a458, 0, 0.06, 0, g); B(0.09, 0.1, 0.05, 0xe8a458, 0, 0.16, 0, g); B(0.04, 0.06, 0.05, 0xe8a458, 0, 0.23, 0, g);
  B(0.07, 0.1, 0.02, 0xf4a6b8, 0.03, 0.1, 0, g); B(0.04, 0.06, 0.02, 0xf4a6b8, 0.03, 0.17, 0, g);
});
class CatEarsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx); this.size = 1.8; // drawn a little big: the game camera is far
    const head = this.onModel(), m = toyMat('cat', 0x24160a);
    this.ears = [1, -1].map(side => { const g = new THREE.Group(); g.position.set(0.03, 1.8, side * 0.2); g.rotation.x = side * 0.32; head.add(g); fxMesh(CAT_EAR(), m, g); return { g, side }; });
    this.sparks = this.shared('sparkWhite', POOLS.sparkWhite);
    this.pop = 0; this.next = 1 + Math.random() * 2; this.twitch = 0; this.who = 0;
  }
  update(dt, t, k) {
    this.pop = Math.min(1, this.pop + dt / 0.45);
    if (t > this.next && k > 0.9) { this.next = t + 2 + Math.random() * 4; this.twitch = 0.3; this.who = Math.random() < 0.5 ? 1 : -1; if (!this.calm && Math.random() < 0.3) this.sparks.emit(...this.ears[0].g.localToWorld(_p.set(0.2, 0.3, 0)).toArray(), { size: 0.3, life: 0.6, shape: 'twinkle' }); }
    this.twitch = Math.max(0, this.twitch - dt);
    const S = grow(this.S, k) * this.size * back(this.pop);
    for (const e of this.ears) { e.g.scale.setScalar(S); e.g.rotation.x = e.side * (0.32 + (this.twitch > 0 && e.side === this.who ? Math.sin(this.twitch * 60) * 0.18 : 0)); }
  }
  burst() { this.pop = 0; }
}
Flair.define('catEars', CatEarsEffect);

/* ── Sừng tiểu quỷ ────────────────────────────────────────────── */
const DEVIL_HORN = () => toyGeo('devil-horn', g => {
  B(0.1, 0.1, 0.1, 0xb01e2a, 0, 0.05, 0, g); const a = B(0.08, 0.12, 0.08, 0xd8303c, 0.01, 0.15, 0, g); a.rotation.z = -0.25;
  const b = B(0.06, 0.1, 0.06, 0xe8505a, 0.045, 0.25, 0, g); b.rotation.z = -0.55; B(0.04, 0.06, 0.04, 0xffb0a0, 0.1, 0.3, 0, g);
});
class DevilHornsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx); this.size = 1.6; // drawn a little big: the game camera is far
    const head = this.onModel(), m = toyMat('devil', 0x2a0608);
    this.horns = [1, -1].map(side => { const g = new THREE.Group(); g.position.set(0.02, 1.8, side * 0.2); g.rotation.x = side * 0.28; head.add(g); fxMesh(DEVIL_HORN(), m, g); return g; });
    this.embers = this.shared('ember', POOL2.ember);
    this.next = 1; this.pop = 0;
  }
  update(dt, t, k) {
    this.pop = Math.min(1, this.pop + dt / 0.5);
    const S = grow(this.S, k) * this.size * back(this.pop);
    this.horns.forEach((g, i) => { g.scale.setScalar(S); g.rotation.x = (i ? -1 : 1) * (0.28 + 0.03 * Math.sin(t * 2 + i)); });
    if (t > this.next && k > 0.7) {
      this.next = t + (this.low ? 1.2 : 0.55) * (this.calm ? 2 : 1);
      const g = this.horns[Math.random() < 0.5 ? 0 : 1], p = g.localToWorld(_p.set(0.12, 0.34, 0)).toArray();
      this.embers.emit(p[0], p[1], p[2], { vy: 0.7, vx: (Math.random() - 0.5) * 0.3, size: 0.03, life: 0.5, grav: -0.5, color: Math.random() < 0.5 ? 0xff8a2a : 0xffd23f });
    }
  }
  burst() { this.pop = 0; }
}
Flair.define('devilHorns', DevilHornsEffect);

/* ── Đĩa bay mini ─────────────────────────────────────────────── */
const UFO = () => toyGeo('mini-ufo', g => {
  add(G.cyl(0.3, 0.32, 0.06, 10), 0x9aa3b4, 0, 0, 0, g); add(G.cyl(0.18, 0.3, 0.07, 10), 0xc4ccd8, 0, 0.065, 0, g);
  add(G.cyl(0.12, 0.17, 0.04, 10), 0x6b7488, 0, -0.045, 0, g);
  add(G.dodeca(0.13), 0x8fe8f0, 0, 0.17, 0, g);
  [0, 1, 2, 3, 4, 5].forEach(i => { const a = i * TAU / 6; B(0.05, 0.04, 0.05, i % 2 ? 0xffd23f : 0xff6a8a, Math.cos(a) * 0.26, 0.04, Math.sin(a) * 0.26, g); });
});
const BEAM = new THREE.CylinderGeometry(0.1, 0.34, 0.5, 10, 1, true).translate(0, -0.3, 0);
class MiniUfoEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx); this.size = 1.5; // drawn a little big: the game camera is far
    const head = this.onRoot();
    this.g = new THREE.Group(); this.g.position.y = 2.38; head.add(this.g);
    this.ship = fxMesh(UFO(), toyMat('ufo', 0x10161e), this.g);
    this.beam = fxMesh(BEAM, mat('ufo.beam', () => glowMat(0x9fffd0, 0.22)), this.g); this.beam.visible = false;
    this.sparks = this.shared('sparkWhite', POOLS.sparkWhite);
    this.motion = new Motion(); this.lag = new THREE.Vector2(); this.next = 2 + Math.random() * 2; this.on = -1; this.drop = 0;
  }
  update(dt, t, k) {
    const mo = this.motion.update(this.root.position, dt);
    const lx = Math.max(-0.4, Math.min(0.4, -mo.vx * 0.1)), lz = Math.max(-0.4, Math.min(0.4, -mo.vz * 0.1));
    this.lag.x += (lx - this.lag.x) * Math.min(1, dt * 3); this.lag.y += (lz - this.lag.y) * Math.min(1, dt * 3);
    this.drop = Math.min(1, this.drop + dt / 0.7);
    const hv = (this.model.anchors ? this.model.anchors.headDy : 0) + (this.model.hairLift || 0);
    this.g.position.set(this.lag.x, 2.38 + hv + 0.05 * Math.sin(t * 1.8) + (1 - back(this.drop)) * 0.8, this.lag.y);
    this.g.rotation.set(0.1 * Math.sin(t * 1.3), t * (this.calm ? 0.6 : 1.4), 0.1 * Math.cos(t * 1.1));
    this.g.scale.setScalar(grow(this.S, k) * this.size);
    if (!this.calm && t > this.next && k > 0.9) { this.next = t + 5 + Math.random() * 4; this.on = 0; }
    if (this.on >= 0) {
      this.on += dt; const u = this.on / 1.6;
      this.beam.visible = u < 1; this.beam.material.opacity = 0.14 + 0.1 * Math.sin(t * 18);
      this.beam.rotation.y = -this.g.rotation.y; // the beam stays still while the ship turns
      if (u < 1 && Math.random() < dt * 14) { const p = this.g.localToWorld(_p.set((Math.random() - 0.5) * 0.3, -0.5, (Math.random() - 0.5) * 0.3)).toArray(); this.sparks.emit(p[0], p[1], p[2], { vy: 0.7, size: 0.2, life: 0.5, shape: 'twinkle' }); }
      if (u >= 1) { this.on = -1; this.beam.visible = false; }
    }
  }
  burst() { this.drop = 0; this.next = 0.8; }
}
Flair.define('miniUfo', MiniUfoEffect);

/* ── Cầu vồng nhỏ ─────────────────────────────────────────────── */
const BANDS = [0xe8404f, 0xf08a2c, 0xf6d04a, 0x5cb85c, 0x4f9ae8, 0x8a5ad8];
const ARC = () => toyGeo('rainbow-arc', g => {
  BANDS.forEach((c, i) => {
    const r = 0.44 - i * 0.05;
    for (let j = 0; j <= 10; j++) { const a = j / 10 * Math.PI; const b = B(0.06, 0.07, 0.07, c, 0, Math.sin(a) * r, -Math.cos(a) * r, g); b.rotation.x = a; }
  });
  [-1, 1].forEach(s => [[0, 0, 0.15], [0, 0.07, 0.05], [0.0, 0.0, -0.08]].forEach(([x, y, z]) => add(G.dodeca(0.1), 0xffffff, x, y - 0.02, s * 0.44 + z * s, g)));
});
class RainbowArcEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx); this.size = 1.2; // drawn a little big: the game camera is far
    const head = this.onModel();
    this.g = new THREE.Group(); this.g.position.set(0, 1.98, 0); head.add(this.g);
    fxMesh(ARC(), toyMat('rainbow', 0x201a10), this.g);
    this.sparks = this.shared('sparkWhite', POOLS.sparkWhite); this.next = 0; this.pop = 0;
  }
  update(dt, t, k) {
    this.pop = Math.min(1, this.pop + dt / 0.6);
    this.g.scale.setScalar(grow(this.S, k) * this.size * back(this.pop) * 1.1);
    this.g.rotation.y = (this.calm ? 0.25 : 0.55) * Math.sin(t * 0.8);
    this.g.position.y = 1.98 + 0.03 * Math.sin(t * 1.9);
    if (t > this.next && k > 0.8) { this.next = t + (this.low ? 0.7 : 0.35); const a = Math.random() * Math.PI, r = 0.3 + Math.random() * 0.15; this.sparks.emit(...this.g.localToWorld(_p.set(0, Math.sin(a) * r, -Math.cos(a) * r)).toArray(), { size: 0.22, life: 0.5, shape: 'twinkle' }); }
  }
  burst() { this.pop = 0; }
}
Flair.define('rainbowArc', RainbowArcEffect);

/* ── Vương miện sao ───────────────────────────────────────────── */
const BAND = () => toyGeo('star-band', g => { for (let i = 0; i < 10; i++) { const a = i * TAU / 10; B(0.08, 0.07, 0.1, i % 2 ? 0xe0a81f : GOLD, Math.cos(a) * 0.29, 0, Math.sin(a) * 0.29, g).rotation.y = -a; } });
const CSTAR = starGeo(0.1, 0.045, 0.035);
class StarCrownEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx); this.size = 1.25; // drawn a little big: the game camera is far
    const head = this.onModel();
    this.g = new THREE.Group(); this.g.position.set(-0.02, 1.9, 0); head.add(this.g);
    fxMesh(BAND(), toyMat('starband', 0x3a2a00), this.g);
    this.stars = fxInstanced(CSTAR, mat('starcrown.star', () => kit.toonMat({ color: GOLD, emissive: 0x7a5400 })), 5, this.g);
    this.sparks = this.shared('sparkGold', POOLS.sparkGold); this.next = 0; this.pop = 0;
  }
  update(dt, t, k) {
    this.pop = Math.min(1, this.pop + dt / 0.6);
    const S = grow(this.S, k) * this.size * back(this.pop), sp = this.calm ? 0.5 : 1.1;
    this.g.scale.setScalar(S);
    for (let i = 0; i < 5; i++) {
      const a = t * sp + i * TAU / 5;
      _q.setFromEuler(_e.set(0, t * 2 + i, 0.15 * Math.sin(t * 3 + i)));
      _m.compose(_p.set(Math.cos(a) * 0.3, 0.2 + 0.05 * Math.sin(t * 2.5 + i * 1.3), Math.sin(a) * 0.3), _q, _s.set(1, 1, 1));
      this.stars.setMatrixAt(i, _m);
    }
    this.stars.instanceMatrix.needsUpdate = true;
    if (t > this.next && k > 0.8) { this.next = t + (this.low ? 0.6 : 0.3); const a = Math.random() * TAU; this.sparks.emit(...this.g.localToWorld(_p.set(Math.cos(a) * 0.34, 0.25, Math.sin(a) * 0.34)).toArray(), { size: 0.2, life: 0.5, shape: 'twinkle' }); }
  }
  burst() { this.pop = 0; setTimeout(() => this.alive && sparkleBurst(this.sparks, ...this.g.localToWorld(_p.set(0, 0.2, 0)).toArray(), this.low ? 6 : 12, 1.2), 350); }
  dispose() { this.stars.dispose(); super.dispose(); }
}
Flair.define('starCrown', StarCrownEffect);
