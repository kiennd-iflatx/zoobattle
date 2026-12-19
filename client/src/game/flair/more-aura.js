/**
 * Phong cách "Quanh người" looks of the third wave (game-data flair.items, slot aura), one class each:
 *
 *   fireflies     Đom đóm        green-gold fireflies drifting round, blinking on and off     1 call + shared
 *   snowfall      Tuyết rơi      a small personal snowfall; now and then a snowball puff      shared 1 + 1
 *   ghosts        Ma nhỏ         three tiny blushing ghosts orbit; one now and then goes "BOO"  1 call
 *   shootingStars Sao băng       little stars streak across above the head, leaving gold dust  shared 1 + 1
 *
 * Orbits widen with the body shape (part 'aura'); `low` = fewer, `calm` = slower.
 */
import * as THREE from 'three';
import { kit, B } from '../../engine/kit.js';
import { Flair, FlairEffect } from './flair.js';
import { TAU, back, starGeo, GOLD, canvasTex, texMat } from './flair-kit.js';
import { POOLS } from './flair-effects.js';
import { toyGeo, toyMat, fxInstanced, mat } from './look-kit.js';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

/* ── Đom đóm ──────────────────────────────────────────────────── */
/** A tiny dot of light: a bright warm core in a soft round halo (drawn once, 32 px). */
const FLY_TEX = canvasTex(32, (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,230,1)'); r.addColorStop(0.18, 'rgba(255,255,200,0.95)'); r.addColorStop(0.45, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
});
/** Three crossed soft quads (6 triangles): a round dot from any side without turning to the camera. */
let flyGeo = null;
const FLY = () => {
  if (flyGeo) return flyGeo;
  const h = 0.5, pos = [], uv = [], idx = [];
  const quad = (a, b, c, d) => { const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  quad([-h, -h, 0], [h, -h, 0], [h, h, 0], [-h, h, 0]);
  quad([0, -h, -h], [0, -h, h], [0, h, h], [0, h, -h]);
  quad([-h, 0, -h], [h, 0, -h], [h, 0, h], [-h, 0, h]);
  flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); flyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); flyGeo.setIndex(idx);
  return flyGeo;
};
const flyMat = () => mat('fireflyDot', () => texMat(FLY_TEX, 0xd6f25c, 1));
class FirefliesEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.n = this.low ? 3 : 5;
    this.bugs = fxInstanced(FLY(), flyMat(), this.n, g);
    this.list = Array.from({ length: this.n }, (_, i) => ({ ph: i * 1.7, sp: 0.5 + Math.random() * 0.5, r: 0.6 + Math.random() * 0.5, y: 0.5 + Math.random() * 1.4, blink: Math.random() * 6 }));
    this.glow = this.shared('mote', POOLS.mote); this.next = 0; this.spread = 0;
  }
  update(dt, t, k) {
    this.spread = Math.min(1, this.spread + dt / 0.8);
    const sp = this.calm ? 0.5 : 1, w = this.wide;
    this.list.forEach((f, i) => {
      const a = t * f.sp * sp + f.ph, r = f.r * back(this.spread) * w;
      const on = 0.5 + 0.5 * Math.sin(t * 1.6 * sp + f.blink), S = Math.max(0.001, k * this.S * 0.26 * (0.35 + 0.95 * on * on)); // a gentle blink: the dot swells and fades (a dot is 0.26 m at most)
      _q.setFromEuler(_e.set(0, -a, 0));
      _m.compose(_p.set(Math.cos(a) * r, f.y + 0.12 * Math.sin(a * 2.3), Math.sin(a) * r), _q, _s.set(S, S, S));
      this.bugs.setMatrixAt(i, _m); this.bugs.setColorAt(i, _c.setScalar(0.25 + 0.75 * on));
      if (!this.low && on > 0.97 && t > this.next && k > 0.5) { this.next = t + (this.low ? 0.5 : 0.25); this.glow.emit(...this.at(Math.cos(a) * r, f.y, Math.sin(a) * r), { size: 0.18, life: 0.7, shape: 'twinkle' }); }
    });
    this.bugs.instanceMatrix.needsUpdate = true; if (this.bugs.instanceColor) this.bugs.instanceColor.needsUpdate = true;
  }
  dispose() { this.bugs.dispose(); super.dispose(); }
}
Flair.define('fireflies', FirefliesEffect);

/* ── Tuyết rơi ────────────────────────────────────────────────── */
const FLAKE = () => toyGeo('snowfall-flake', g => { B(0.12, 0.03, 0.03, 0xffffff, 0, 0, 0, g); B(0.03, 0.03, 0.12, 0xffffff, 0, 0, 0, g); B(0.05, 0.04, 0.05, 0xdff3ff, 0, 0, 0, g); });
const BALL = () => toyGeo('snowfall-ball', g => { B(0.1, 0.1, 0.1, 0xffffff, 0, 0, 0, g); B(0.06, 0.06, 0.06, 0xdff3ff, 0.03, 0.04, 0.03, g); });
const SNOW_POOLS = {
  flake: () => ({ geo: FLAKE(), mat: toyMat('snowfall', 0x30485a), n: 160 }),
  ball: () => ({ geo: BALL(), mat: toyMat('snowball', 0x30485a), n: 40 }),
};
class SnowfallEffect extends FlairEffect {
  constructor(ctx) { super(ctx); this.flakes = this.shared('snowfallFlake', SNOW_POOLS.flake); this.balls = this.shared('snowfallBall', SNOW_POOLS.ball); this.puff = this.shared('sparkWhite', POOLS.sparkWhite); this.next = 0; this.nextBall = 3 + Math.random() * 3; }
  update(dt, t, k) {
    if (t > this.next && k > 0.3) {
      this.next = t + (this.low ? 0.3 : 0.14);
      const a = Math.random() * TAU, r = (0.2 + Math.random() * 0.8) * this.wide;
      this.flakes.emit(...this.at(Math.cos(a) * r, 2.5 + Math.random() * 0.3, Math.sin(a) * r), { vy: -0.55, size: 0.9 + Math.random() * 0.5, life: 4.2, shape: 'hold', sway: 0.4, spin: 1.5 });
    }
    if (!this.calm && t > this.nextBall && k > 0.9) { // a snowball drops on the head: pof
      this.nextBall = t + 6 + Math.random() * 5;
      const [x, y, z] = this.at(0, 2.6, 0);
      this.balls.emit(x, y, z, { vy: -1.2, grav: 3, size: 1.3, life: 0.5, shape: 'hold', spin: 3, onDeath: (px, py, pz) => { for (let i = 0; i < (this.low ? 3 : 6); i++) this.puff.emit(px, this.root.position.y + 1.95, pz, { vx: (Math.random() - 0.5) * 1.2, vy: 0.5 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 1.2, size: 0.25, life: 0.5, shape: 'twinkle' }); } });
    }
  }
}
Flair.define('snowfall', SnowfallEffect);

/* ── Ma nhỏ ───────────────────────────────────────────────────── */
const GHOST = () => toyGeo('ghost', g => {
  B(0.2, 0.2, 0.2, 0xf4f6ff, 0, 0.06, 0, g); B(0.22, 0.1, 0.22, 0xf4f6ff, 0, 0.2, 0, g);
  for (const z of [-0.07, 0, 0.07]) B(0.18, 0.06, 0.06, 0xf4f6ff, 0, 0, z, g); // ragged hem
  for (const z of [-0.06, 0.06]) { B(0.02, 0.05, 0.035, 0x24262b, 0.115, 0.17, z, g); B(0.02, 0.025, 0.04, 0xf2668b, 0.115, 0.12, z * 1.7, g); }
  B(0.02, 0.025, 0.05, 0x24262b, 0.115, 0.1, 0, g);
});
class GhostsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.n = this.low ? 2 : 3;
    this.ghosts = fxInstanced(GHOST(), toyMat('ghost', 0x20243a), this.n, g);
    this.boo = 0; this.nextBoo = 3 + Math.random() * 3; this.who = 0; this.spread = 0;
    this.wisp = this.shared('sparkWhite', POOLS.sparkWhite);
  }
  update(dt, t, k) {
    this.spread = Math.min(1, this.spread + dt / 0.7);
    this.boo = Math.max(0, this.boo - dt / 0.6);
    if (!this.calm && t > this.nextBoo && k > 0.9) { this.nextBoo = t + 5 + Math.random() * 5; this.boo = 1; this.who = Math.floor(Math.random() * this.n); }
    const sp = this.calm ? 0.45 : 0.9, w = this.wide;
    for (let i = 0; i < this.n; i++) {
      const a = t * sp + i * TAU / this.n, pop = i === this.who ? Math.sin(Math.PI * this.boo) : 0, r = (0.78 - 0.3 * pop) * back(this.spread) * w;
      const S = Math.max(0.001, k * this.S * 1.1 * (1 + 0.5 * pop));
      _q.setFromEuler(_e.set(0, -a - Math.PI / 2 + 0.2 * Math.sin(t * 2 + i), 0.12 * Math.sin(t * 3 + i)));
      _m.compose(_p.set(Math.cos(a) * r, 1.15 + 0.1 * i + 0.08 * Math.sin(t * 2.4 + i * 2) + 0.2 * pop, Math.sin(a) * r), _q, _s.set(S, S, S));
      this.ghosts.setMatrixAt(i, _m);
    }
    this.ghosts.instanceMatrix.needsUpdate = true;
  }
  burst() { this.spread = 0; }
  dispose() { this.ghosts.dispose(); super.dispose(); }
}
Flair.define('ghosts', GhostsEffect);

/* ── Sao băng ─────────────────────────────────────────────────── */
const STAR_POOL = () => ({ geo: starGeo(0.1, 0.045, 0.04), mat: kit.toonMat({ color: GOLD, emissive: 0x7a5400 }), n: 40 });
class ShootingStarsEffect extends FlairEffect {
  constructor(ctx) { super(ctx); this.stars = this.shared('shootStar', STAR_POOL); this.dust = this.shared('goldSpark', POOLS.goldSpark); this.next = 0.3; this.trail = []; }
  update(dt, t, k) {
    if (t > this.next && k > 0.3) { // a star streaks across the sky above the head, leaving dust
      this.next = t + (this.calm ? 2.2 : 1.1) * (this.low ? 1.6 : 1);
      const a = Math.random() * TAU, d = 0.9 + Math.random() * 0.4, [x, y, z] = this.at(Math.cos(a) * d, 2.9 + Math.random() * 0.5, Math.sin(a) * d), sp = 2.4;
      const vx = -Math.cos(a) * sp, vz = -Math.sin(a) * sp, p = this.stars.emit(x, y, z, { vx, vy: -1.4, vz, size: 2.4, life: 0.9, shape: 'hold', spin: 6 });
      this.trail.push({ p, vx, vz, left: 0.9 });
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const s = this.trail[i]; s.left -= dt;
      if (s.left <= 0 || !s.p.alive) { this.trail.splice(i, 1); continue; }
      this.dust.emit(s.p.x, s.p.y, s.p.z, { size: 0.03, life: 0.45, vy: -0.1, spin: 3 });
    }
  }
}
Flair.define('shootingStars', ShootingStarsEffect);
