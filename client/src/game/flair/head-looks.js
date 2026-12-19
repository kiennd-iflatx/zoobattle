/**
 * Phong cách "Trên đầu" looks of the second wave (game-data flair.items, slot head), one class each:
 *
 *   bulb         Bóng đèn ý tưởng  a bulb over the head: dim, then "ting!" it lights up with a flash;
 *                                  now and then it flickers like a bad bulb                    3 calls
 *   dizzyBirds   Chim choáng       little birds and stars circling the head, like after a bump  2 calls
 *   bunnyEars    Tai thỏ           two ears, one standing and twitching, one floppy             2 calls
 *   unicornHorn  Sừng kỳ lân       a pastel spiral horn with a soft glow, sparkles at the tip    2 calls
 *   rainCloud    Mây mưa bất ổn    a grey cloud that rains on its owner only, trailing a little
 *                                  behind; now and then a tiny zap (and a puff of soot)        2 calls
 *
 * Head looks hang at standard heights (head top 1.86 m) and are lifted onto the shaped head by the
 * base class (part 'head'); game-data `lift` raises the name tag over the tall ones.
 */
import * as THREE from 'three';
import { kit, B, add, G } from '../../engine/kit.js';
import { FlairEffect, Flair } from './flair.js';
import { TAU, GOLD, ease, back, starGeo, sparkleBurst } from './flair-kit.js';
import { POOLS } from './flair-effects.js';
import { POOL2 } from './back-looks.js';
import { FEET_POOLS } from './feet-looks.js';
import { toyGeo, toyMat, mat, haloMat, fxMesh, fxInstanced, Motion } from './look-kit.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const grow = (S, k, f = 0.5) => Math.max(0.001, k * (1 + (S - 1) * f));

/* ── Bóng đèn ý tưởng ────────────────────────────────────────── */
const BULB_BASE = () => toyGeo('bulb-base', g => {
  B(0.14, 0.05, 0.14, 0x9aa3ab, 0, -0.02, 0, g); B(0.12, 0.03, 0.12, 0x6b7280, 0, 0.03, 0, g); B(0.12, 0.04, 0.12, 0x9aa3ab, 0, 0.06, 0, g);
  B(0.06, 0.04, 0.06, 0x4a4a52, 0, -0.06, 0, g);
});
const GLASS = new THREE.DodecahedronGeometry(0.17, 0).translate(0, 0.24, 0);
const GLASS_HALO = new THREE.DodecahedronGeometry(0.27, 0).translate(0, 0.24, 0);
class BulbEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const head = this.onModel();
    this.g = new THREE.Group(); this.g.position.y = 2.12; head.add(this.g);
    fxMesh(BULB_BASE(), toyMat('bulb', 0x101010), this.g);
    this.off = mat('bulb.off', () => kit.toonMat({ color: 0xf6eab0, emissive: 0x2a2408 }));
    this.on = mat('bulb.on', () => kit.toonMat({ color: GOLD, emissive: 0x9a7400 }));
    this.glass = fxMesh(GLASS, this.off, this.g);
    this.halo = fxMesh(GLASS_HALO, mat('bulb.halo', () => haloMat(0xffd860, 0.5)), this.g);
    this.sparks = this.shared('goldSpark', POOLS.goldSpark); this.flash = this.shared('sparkGold', POOLS.sparkGold);
    this.lit = 0; this.nextIdea = 1.5 + Math.random() * 3; this.drop = 1; this.pop = 0;
  }
  idea() {
    this.lit = 1.5; this.pop = 1;
    const at = this.worldOf();
    this.flash.emit(...at, { size: 1.1, life: 0.5, shape: 'twinkle', spin: 1 });
    sparkleBurst(this.sparks, ...at, this.low ? 6 : 10, 1.3);
  }
  worldOf() { this.g.updateWorldMatrix(true, false); return this.g.localToWorld(_p.set(0, 0.24, 0)).toArray(); }
  update(dt, t, k) {
    this.drop = Math.min(1, this.drop + dt / 0.5);
    if (t > this.nextIdea && k > 0.9) { this.nextIdea = t + 3 + Math.random() * 4; this.idea(); }
    this.lit -= dt; this.pop = Math.max(0, this.pop - dt / 0.35);
    // a bad bulb: while lit it sometimes stutters off for a blink
    const stutter = !this.calm && this.lit > 0 && this.lit < 1.2 && Math.sin(t * 31) > 0.82;
    const on = this.lit > 0 && !stutter;
    this.glass.material = on ? this.on : this.off;
    this.halo.visible = !!on;
    this.halo.scale.setScalar(1 + 0.08 * Math.sin(t * 9));
    this.g.scale.setScalar(grow(this.S, k) * (1 + 0.25 * Math.sin(Math.PI * this.pop)));
    this.g.position.y = 2.12 + 0.04 * Math.sin(t * 2) + (1 - back(this.drop)) * 0.8;
    this.g.rotation.z = (this.calm ? 0.03 : 0.08) * Math.sin(t * 1.6);
  }
  burst() { this.drop = 0; this.nextIdea = 0; }
}
Flair.define('bulb', BulbEffect);

/* ── Chim choáng ─────────────────────────────────────────────── */
const BIRD = () => toyGeo('dizzy-bird', g => {
  B(0.14, 0.1, 0.1, 0xf2c335, 0, 0, 0, g);                          // body (facing +x)
  B(0.1, 0.09, 0.09, 0xf6d04a, 0.08, 0.06, 0, g);                   // head
  B(0.05, 0.03, 0.04, 0xe8862e, 0.15, 0.08, 0, g);                  // beak
  for (const z of [0.046, -0.046]) { B(0.035, 0.035, 0.01, 0x1d1d1d, 0.1, 0.1, z, g); B(0.07, 0.02, 0.06, 0xd39a1e, -0.02, 0.07, z * 1.6, g); } // spiral eyes (crosses) and wings
  B(0.06, 0.03, 0.06, 0xd39a1e, -0.09, 0.05, 0, g);                 // tail
});
const DSTAR = starGeo(0.08, 0.035, 0.03);
class DizzyBirdsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const head = this.onRoot();
    this.n = this.low ? 2 : 3;
    this.birds = fxInstanced(BIRD(), toyMat('dizzy', 0x1a1406), this.n, head);
    this.stars = fxInstanced(DSTAR, mat('dizzy.star', () => kit.toonMat({ color: GOLD, emissive: 0x5a3c00 })), this.n, head);
    this.spin = 1;
  }
  update(dt, t, k) {
    this.spin = Math.min(1, this.spin + dt / 0.6);
    const sp = this.calm ? 1.2 : 2.6, S = grow(this.S, k), R = 0.42 * back(this.spin), tilt = 0.18 * Math.sin(t * 1.3);
    for (let i = 0; i < this.n; i++) {
      for (const [im, off] of [[this.birds, 0], [this.stars, Math.PI / this.n]]) {
        const a = t * sp + i * TAU / this.n + off, y = 2.02 + Math.sin(a) * tilt * R + (im === this.birds ? 0.05 * Math.abs(Math.sin(t * 8 + i)) : 0);
        _q.setFromEuler(_e.set(0, im === this.birds ? -a - Math.PI / 2 : t * 3, im === this.birds ? 0.2 * Math.sin(t * 8 + i) : 0));
        _m.compose(_p.set(Math.cos(a) * R, y, Math.sin(a) * R), _q, _s.set(S, S, S));
        im.setMatrixAt(i, _m);
      }
    }
    this.birds.instanceMatrix.needsUpdate = true; this.stars.instanceMatrix.needsUpdate = true;
  }
  burst() { this.spin = 0; }
  dispose() { this.birds.dispose(); this.stars.dispose(); super.dispose(); }
}
Flair.define('dizzyBirds', DizzyBirdsEffect);

/* ── Tai thỏ ─────────────────────────────────────────────────── */
// An ear from its root up: white outside, pink inside facing forward (+x); the floppy one folds over
const EAR = () => toyGeo('bunny-ear', g => { B(0.06, 0.4, 0.12, 0xffffff, 0, 0, 0, g); B(0.02, 0.3, 0.07, 0xf7a8c4, 0.03, 0.05, 0, g); B(0.05, 0.06, 0.1, 0xffffff, 0, 0.38, 0, g); });
const EAR_FLOP = () => toyGeo('bunny-ear-flop', g => {
  B(0.06, 0.22, 0.12, 0xffffff, 0, 0, 0, g); B(0.02, 0.18, 0.07, 0xf7a8c4, 0.03, 0.03, 0, g);
  const tip = B(0.06, 0.22, 0.11, 0xffffff, 0.08, 0.15, 0, g); tip.rotation.z = -1.1;
  const pink = B(0.02, 0.16, 0.06, 0xf7a8c4, 0.1, 0.18, 0, g); pink.rotation.z = -1.1;
});
class BunnyEarsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const head = this.onModel(), m = toyMat('bunny', 0x1c1418);
    this.ears = [[EAR, 0.12, 0.12], [EAR_FLOP, -0.12, -0.2]].map(([geo, z, roll]) => {
      const g = new THREE.Group(); g.position.set(-0.03, 1.78, z); head.add(g); fxMesh(geo(), m, g); return { g, roll };
    });
    this.pop = 1; this.twitch = 0; this.next = 1; this.motion = new Motion();
  }
  update(dt, t, k) {
    this.pop = Math.min(1, this.pop + dt / 0.5);
    const run = Math.min(1, this.motion.update(this.model.g.position, dt).speed / 4);
    if (!this.calm && t > this.next) { this.next = t + 1.5 + Math.random() * 3; this.twitch = 0.35; }
    this.twitch = Math.max(0, this.twitch - dt);
    const tw = this.twitch > 0 ? Math.sin(this.twitch * 50) * 0.15 : 0, S = grow(this.S, k) * back(this.pop);
    this.ears.forEach((e, i) => {
      e.g.scale.setScalar(Math.max(0.001, S));
      e.g.rotation.set(e.roll + (i ? 0.08 * Math.sin(t * 2.2) : tw), 0, -0.1 - run * 0.5 * (i ? 1.4 : 1)); // running: blown back
    });
  }
  burst() { this.pop = 0; }
}
Flair.define('bunnyEars', BunnyEarsEffect);

/* ── Sừng kỳ lân ─────────────────────────────────────────────── */
const HORN_COLS = [0xffb3c8, 0xffd3a0, 0xfff0a0, 0xc8f0b0, 0xb3e0ff, 0xd4b3ff, 0xfff6e6];
const HORN = () => toyGeo('unicorn-horn', g => {
  B(0.16, 0.04, 0.16, 0xf2c335, 0, 0, 0, g);                       // gold ring at the root
  HORN_COLS.forEach((c, i) => { const w = 0.12 - i * 0.014; B(w, 0.07, w, c, 0, 0.04 + i * 0.065, 0, g).rotation.y = i * 0.45; });
  B(0.025, 0.06, 0.025, 0xf2c335, 0, 0.49, 0, g);                  // the tip
});
class UnicornHornEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const head = this.onModel();
    this.g = new THREE.Group(); this.g.position.set(0.2, 1.7, 0); this.g.rotation.z = -0.55; head.add(this.g); // on the forehead, leaning forward
    const geo = HORN();
    fxMesh(geo, toyMat('horn', 0x2a2030), this.g);
    this.halo = fxMesh(geo, mat('horn.halo', () => haloMat(0xff9ad0, 0.3)), this.g); this.halo.scale.set(1.5, 1.08, 1.5);
    this.white = this.shared('sparkWhite', POOLS.sparkWhite); this.pink = this.shared('pinkSpark', POOLS.pinkSpark); this.trail = this.shared('creamTrail', POOLS.creamTrail);
    this.grow = 1; this.next = 0; this.motion = new Motion();
  }
  tip() { this.g.updateWorldMatrix(true, false); return this.g.localToWorld(_p.set(0, 0.52, 0)).toArray(); }
  update(dt, t, k) {
    this.grow = Math.min(1, this.grow + dt / 0.6);
    const run = this.motion.update(this.model.g.position, dt).speed > 0.5;
    const hs = grow(this.S, k) * 1.5; this.g.scale.set(hs, hs * back(this.grow), hs);
    this.halo.material.opacity = 0.24 + 0.08 * Math.sin(t * 3);
    if (t > this.next && k > 0.5) {
      this.next = t + (this.low ? 0.5 : 0.28);
      const at = this.tip();
      if (Math.random() < 0.5) this.white.emit(at[0] + (Math.random() - 0.5) * 0.2, at[1] + Math.random() * 0.15, at[2] + (Math.random() - 0.5) * 0.2, { size: 0.3 + Math.random() * 0.2, life: 0.5, shape: 'twinkle', spin: 1 });
      if (run) this.trail.emit(...at, { size: 0.035, life: 0.6 }); // a fine trail when running
    }
  }
  burst() { this.grow = 0; setTimeout(() => this.alive && sparkleBurst(this.pink, ...this.tip(), this.low ? 6 : 12, 1.2), 400); }
}
Flair.define('unicornHorn', UnicornHornEffect);

/* ── Mây mưa bất ổn ──────────────────────────────────────────── */
const CLOUD = () => toyGeo('rain-cloud', g => {
  [[0, 0, 0, 0.22, 0x9aa3ab], [0.2, -0.03, 0.08, 0.16, 0x9aa3ab], [-0.2, -0.02, -0.06, 0.17, 0x8c949c], [0.04, 0.09, -0.12, 0.15, 0xaab2b9], [-0.06, 0.1, 0.12, 0.15, 0xaab2b9], [0, -0.1, 0, 0.2, 0x737b83]]
    .forEach(([x, y, z, r, c]) => add(G.dodeca(r), c, x, y, z, g));
});
const BOLT = () => toyGeo('rain-bolt', g => { [[0, 0, 0.0], [0.05, -0.11, 0.0], [-0.02, -0.22, 0], [0.04, -0.33, 0]].forEach(([x, y]) => B(0.05, 0.13, 0.05, 0xffd23f, x, y - 0.13, 0, g)); });
const RAIN = new THREE.BoxGeometry(0.022, 0.11, 0.022);
const RAIN_POOL = () => ({ geo: RAIN, mat: kit.toonMat({ color: 0x6fb8e8, emissive: 0x0c2a44 }), n: 300 });
const CLOUD_Y = 2.42, HEAD_Y = 1.9;
class RainCloudEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.g = new THREE.Group(); this.g.position.y = CLOUD_Y; g.add(this.g);
    this.dull = toyMat('rainCloud', 0x101418);
    this.lightning = mat('rainCloud.flash', () => kit.toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x8a8060 }));
    this.cloud = fxMesh(CLOUD(), this.dull, this.g);
    this.bolt = fxMesh(BOLT(), mat('rainCloud.bolt', () => kit.toonMat({ color: GOLD, emissive: 0xaa8800 })), this.g); this.bolt.position.y = -0.12; this.bolt.visible = false;
    this.rain = this.shared('rain', RAIN_POOL); this.drops = this.shared('splashDrop', FEET_POOLS.splashDrop); this.soot = this.shared('soot', POOL2.soot);
    this.splash = (x, y, z) => { if (!this.low && Math.random() < 0.5) this.drops.emit(x, y, z, { vx: (Math.random() - 0.5) * 1.2, vy: 0.8, vz: (Math.random() - 0.5) * 1.2, size: 0.45, life: 0.3, grav: 8 }); };
    this.motion = new Motion(); this.lag = new THREE.Vector2(); this.next = 0; this.zap = -1; this.nextZap = 5 + Math.random() * 5; this.drop = 1;
  }
  update(dt, t, k) {
    const mo = this.motion.update(this.root.position, dt);
    // it trails a little behind when the owner walks, then catches up over the head
    const lx = Math.max(-0.45, Math.min(0.45, -mo.vx * 0.12)), lz = Math.max(-0.45, Math.min(0.45, -mo.vz * 0.12));
    this.lag.x += (lx - this.lag.x) * Math.min(1, dt * 3); this.lag.y += (lz - this.lag.y) * Math.min(1, dt * 3);
    this.drop = Math.min(1, this.drop + dt / 0.6);
    this.g.position.set(this.lag.x, CLOUD_Y + 0.05 * Math.sin(t * 1.7) + (1 - ease(this.drop)) * 0.8, this.lag.y);
    this.g.scale.setScalar(grow(this.S, k) * (0.6 + 0.4 * back(this.drop)));
    if (t > this.next && k > 0.6) { // rain on its owner's head, nowhere else
      this.next = t + (this.low ? 0.07 : 0.035);
      const a = Math.random() * TAU, r = Math.random() * 0.2, p = this.root.position, fy = (this.model.anchors ? this.model.anchors.headDy : 0) + (this.model.hairLift || 0);
      const x = p.x + this.lag.x + Math.cos(a) * r, z = p.z + this.lag.y + Math.sin(a) * r, y0 = p.y + fy + this.g.position.y - 0.15;
      this.rain.emit(x, y0, z, { vy: -3.2, vx: -this.lag.x * 2, vz: -this.lag.y * 2, size: 1, life: Math.max(0.05, (y0 - p.y - fy - HEAD_Y) / 3.2), shape: 'hold', upright: true, onDeath: this.splash });
    }
    // a tiny zap now and then: the bolt blinks twice, the cloud lights up, a puff of soot on the head
    if (!this.calm && t > this.nextZap && k > 0.9) { this.nextZap = t + 6 + Math.random() * 6; this.zap = 0; }
    if (this.zap >= 0) {
      this.zap += dt;
      const on = (this.zap < 0.08) || (this.zap > 0.16 && this.zap < 0.26);
      this.bolt.visible = !!on; this.cloud.material = on ? this.lightning : this.dull;
      this.bolt.scale.set(1, (CLOUD_Y - HEAD_Y - 0.15) / this.g.scale.x / 0.46, 1); // reaches down to the hair
      if (this.zap > 0.2 && !this.sooted) { this.sooted = true; const p = this.root.position; for (let i = 0; i < (this.low ? 2 : 4); i++) this.soot.emit(p.x + (Math.random() - 0.5) * 0.2, p.y + HEAD_Y + 0.05 + (this.model.anchors ? this.model.anchors.headDy : 0), p.z + (Math.random() - 0.5) * 0.2, { vy: 0.5, size: 0.16, life: 0.8, shape: 'pop' }); }
      if (this.zap > 0.3) { this.zap = -1; this.sooted = false; this.bolt.visible = false; this.cloud.material = this.dull; }
    }
  }
  burst() { this.drop = 0; }
}
Flair.define('rainCloud', RainCloudEffect);
