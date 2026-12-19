/**
 * Phong cách "Sau lưng" looks of the third wave (game-data flair.items, slot wing), one class each:
 *
 *   balloons      Chùm bóng bay    three balloons on strings tied to the back, bobbing, leaning back when running
 *   propeller     Chong chóng      a backpack with a propeller on top; spins faster the faster the owner moves
 *   wingsFairy    Cánh tiên        four pastel wings that flutter fast, glitter falling from them
 *   wingsPhoenix  Cánh phượng hoàng feathers fading from gold to red, now and then a flap that throws embers (earned: Linh Thú collection)
 *
 * Body axes (onModel): +x forward, −x back, z sideways, y up. Shapes merged once, materials once per look; particles from the shared pools.
 * `low` = fewer particles, `calm` = slower.
 */
import * as THREE from 'three';
import { kit, B, add, G } from '../../engine/kit.js';
import { Flair, FlairEffect } from './flair.js';
import { TAU, back } from './flair-kit.js';
import { POOLS } from './flair-effects.js';
import { BackWings, POOL2 } from './back-looks.js';
import { toyGeo, toyMat, mat, fxMesh, fxInstanced, backOut, Motion } from './look-kit.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const grow = (S, k, f = 0.6) => Math.max(0.001, k * (1 + (S - 1) * f));

/* ── Chùm bóng bay ────────────────────────────────────────────── */
const BALLOON = () => toyGeo('balloon', g => { add(G.dodeca(0.17), 0xffffff, 0, 0.17, 0, g); B(0.05, 0.04, 0.05, 0xdddddd, 0, -0.01, 0, g); B(0.03, 0.03, 0.03, 0xffffff, 0.07, 0.24, 0.07, g); });
const STRING = new THREE.BoxGeometry(0.012, 1, 0.012).translate(0, 0.5, 0);
const BALLOON_COLS = [0xe8404f, 0xf6d04a, 0x4f9ae8];
class BalloonsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx); this.size = 1.4;
    const body = this.onModel();
    this.top = new THREE.Group(); this.top.position.set(-0.26 - backOut(this.model), 0.95, 0); body.add(this.top);
    this.n = this.low ? 2 : 3;
    this.balls = fxInstanced(BALLOON(), toyMat('balloon', 0x30303a), this.n, this.top);
    BALLOON_COLS.slice(0, this.n).forEach((c, i) => this.balls.setColorAt(i, _c.setHex(c)));
    this.balls.instanceColor.needsUpdate = true;
    this.strings = fxInstanced(STRING, mat('balloon.string', () => kit.toonMat({ color: 0xf4f1ea })), this.n, this.top);
    this.motion = new Motion(); this.lean = 0; this.pop = 0;
  }
  update(dt, t, k) {
    this.pop = Math.min(1, this.pop + dt / 0.6);
    const run = Math.min(1, this.motion.update(this.model.g.position, dt).speed / 4);
    this.lean += (run - this.lean) * Math.min(1, dt * 4);
    const S = grow(this.S, k) * this.size * back(this.pop), sw = this.calm ? 0.4 : 1;
    for (let i = 0; i < this.n; i++) {
      const side = (i - (this.n - 1) / 2) * 0.28, len = 0.85 + i * 0.12;
      _a.set(0, 0, side * 0.2 * S); // where the string is tied
      _b.set(-0.12 - 0.5 * this.lean + 0.04 * Math.sin(t * 1.3 * sw + i), len * S * (1 - 0.25 * this.lean) + 0.04 * Math.sin(t * 1.9 * sw + i * 2), side * S + 0.05 * Math.sin(t * 1.1 * sw + i * 1.7));
      _d.copy(_b).sub(_a); const l = _d.length();
      _q.setFromUnitVectors(_up, _d.normalize());
      _m.compose(_a, _q, _s.set(1, l, 1)); this.strings.setMatrixAt(i, _m);
      _q.setFromEuler(_e.set(0.1 * Math.sin(t * 2 + i), 0, -0.2 * this.lean));
      _m.compose(_b, _q, _s.set(S, S, S)); this.balls.setMatrixAt(i, _m);
    }
    this.balls.instanceMatrix.needsUpdate = true; this.strings.instanceMatrix.needsUpdate = true;
  }
  burst() { this.pop = 0; }
  dispose() { this.balls.dispose(); this.strings.dispose(); super.dispose(); }
}
Flair.define('balloons', BalloonsEffect);

/* ── Chong chóng ──────────────────────────────────────────────── */
const PACK = () => toyGeo('prop-pack', g => {
  B(0.2, 0.34, 0.34, 0xe8a02a, 0, 0, 0, g); B(0.22, 0.06, 0.36, 0xb8741a, 0, -0.16, 0, g); B(0.22, 0.05, 0.36, 0xc4501e, 0, 0.1, 0, g);
  B(0.05, 0.16, 0.05, 0x6b7280, 0, 0.25, 0, g); B(0.09, 0.05, 0.09, 0xd8483c, 0, 0.35, 0, g);
});
const BLADE = () => toyGeo('prop-blade', g => { B(0.07, 0.025, 0.74, 0x3a8ad8, 0, 0, 0, g); B(0.74, 0.025, 0.07, 0xf6d04a, 0, 0.005, 0, g); });
class PropellerEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx); this.size = 1.6;
    const body = this.onModel();
    this.top = new THREE.Group(); this.top.position.set(-0.3 - backOut(this.model), 1.0, 0); body.add(this.top);
    fxMesh(PACK(), toyMat('prop', 0x241608), this.top);
    this.blade = new THREE.Group(); this.blade.position.y = 0.4; this.top.add(this.blade);
    fxMesh(BLADE(), toyMat('propb', 0x0c1824), this.blade);
    this.wind = this.shared('sparkWhite', POOLS.sparkWhite);
    this.motion = new Motion(); this.spin = 0; this.speed = 2; this.pop = 0; this.next = 0;
  }
  update(dt, t, k) {
    this.pop = Math.min(1, this.pop + dt / 0.5);
    const mo = this.motion.update(this.model.g.position, dt), target = (this.calm ? 3 : 6) + Math.min(1, mo.speed / 4) * (this.calm ? 12 : 26);
    this.speed += (target - this.speed) * Math.min(1, dt * 3);
    this.spin += this.speed * dt;
    this.blade.rotation.y = this.spin;
    this.top.scale.setScalar(grow(this.S, k) * this.size * back(this.pop));
    if (this.speed > 18 && t > this.next && k > 0.7) { this.next = t + (this.low ? 0.3 : 0.14); const a = Math.random() * TAU; this.wind.emit(...this.blade.localToWorld(_p.set(Math.cos(a) * 0.33, 0.02, Math.sin(a) * 0.33)).toArray(), { size: 0.12, life: 0.3, vy: 0.3 }); }
  }
  burst() { this.pop = 0; this.speed = 30; }
}
Flair.define('propeller', PropellerEffect);

/* ── Cánh tiên ────────────────────────────────────────────────── */
const FAIRY = sign => toyGeo('fairy' + sign, g => {
  const pane = (zc, w, y, h, rim, fill) => { B(0.03, h, w, rim, 0, y, zc * sign, g); B(0.045, h - 0.06, w - 0.06, fill, 0, y + 0.03, zc * sign, g); };
  pane(0.22, 0.34, 0.2, 0.5, 0xbfa8ff, 0xe6dcff);   // upper
  pane(0.33, 0.2, 0.52, 0.2, 0xbfa8ff, 0xd8f0ff);   // its tip
  pane(0.14, 0.24, -0.16, 0.34, 0xffb0d8, 0xffe0f0); // lower
  for (const [z, y] of [[0.34, 0.2], [0.18, -0.1]]) B(0.055, 0.045, 0.045, 0xffffff, 0, y, z * sign, g);
});
class FairyWingsEffect extends BackWings {
  constructor(ctx) {
    super(ctx);
    this.wings(FAIRY, toyMat('fairy', 0x3a2a4a), 1.06);
    this.dust = this.shared('sparkWhite', POOLS.sparkWhite); this.next = 0; this.motion = new Motion();
  }
  update(dt, t, k) {
    this.open = Math.min(1, this.open + dt / 0.5);
    const run = Math.min(1, this.motion.update(this.model.g.position, dt).speed / 4), sp = this.calm ? 6 : 14 + run * 6;
    this.pose(0.25 + 0.45 * Math.abs(Math.sin(t * sp)), k, 1.35);
    this.body.position.y = 0.03 * Math.sin(t * 3); // a hover
    if (t > this.next && k > 0.5) {
      this.next = t + (this.low ? 0.4 : 0.18);
      const h = this.model.heading || 0, side = Math.random() < 0.5 ? 1 : -1;
      this.dust.emit(...this.at(-Math.cos(h) * 0.45 + Math.sin(h) * side * 0.5, 1.2 + Math.random() * 0.4, Math.sin(h) * 0.45 + Math.cos(h) * side * 0.5), { vy: -0.25, size: 0.2, life: 1, shape: 'twinkle', sway: 0.25 });
    }
  }
}
Flair.define('wingsFairy', FairyWingsEffect);

/* ── Cánh phượng hoàng ────────────────────────────────────────── */
const FIRE_COLS = [0xffe45e, 0xffc22e, 0xff9a2a, 0xff6a2a, 0xe83a2a, 0xa8201e];
const PHOENIX = sign => toyGeo('phoenix' + sign, g => {
  FIRE_COLS.forEach((c, i) => {
    const A = 0.5 - i * 0.2, len = 0.72 - i * 0.05;
    const f = B(0.03, 0.1, len, c, 0, Math.sin(A) * len / 2 - 0.02 * i, Math.cos(A) * len / 2 * sign, g); f.rotation.x = -A * sign;
    const tip = B(0.035, 0.06, 0.1, 0xfff2b0, 0, Math.sin(A) * len - 0.02 * i, Math.cos(A) * len * sign, g); tip.rotation.x = -A * sign;
  });
  B(0.05, 0.08, 0.3, 0x7a1a14, 0, 0.02, 0.15 * sign, g);
});
class PhoenixWingsEffect extends BackWings {
  constructor(ctx) {
    super(ctx);
    this.wings(PHOENIX, toyMat('phoenix', 0x3a1204), 1.05);
    this.embers = this.shared('ember', POOL2.ember); this.next = 0; this.flap = 9; this.every = 4;
  }
  update(dt, t, k) {
    this.open = Math.min(1, this.open + dt / 0.6);
    this.flap += dt;
    const ph = this.flap < 0.8 ? this.flap / 0.8 : 1, beat = this.flap < 0.8 ? Math.sin(ph * Math.PI) : 0, glide = this.calm ? 0.3 : 0.25 + 0.04 * Math.sin(t * 1.4);
    this.pose(glide + 0.6 * beat, k, 1.15);
    if (!this.calm && this.flap > this.every && k > 0.9) { this.flap = 0; this.every = 4 + Math.random() * 3; } // a big flap now and then
    if (t > this.next && k > 0.5) {
      this.next = t + (this.low ? 0.5 : (beat > 0.2 ? 0.05 : 0.22));
      const h = this.model.heading || 0, side = Math.random() < 0.5 ? 1 : -1;
      this.embers.emit(...this.at(-Math.cos(h) * 0.35 + Math.sin(h) * side * (0.3 + Math.random() * 0.6), 1.0 + Math.random() * 0.5, Math.sin(h) * 0.35 + Math.cos(h) * side * (0.3 + Math.random() * 0.6)), { vy: 0.5, vx: (Math.random() - 0.5) * 0.3, size: 0.03, life: 0.7, grav: -0.3, color: FIRE_COLS[Math.floor(Math.random() * 4)] });
    }
  }
  burst() { super.burst(); this.flap = 0; }
}
Flair.define('wingsPhoenix', PhoenixWingsEffect);
