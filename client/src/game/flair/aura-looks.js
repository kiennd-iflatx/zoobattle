/**
 * Phong cách "Viền người" and "Quanh người" looks of the second wave (game-data flair.items, slots
 * body and aura), one class each:
 *
 *   rimFire      Viền lửa         the outline flickers orange, flame tongues lick up the body   hull + shared
 *   rimZap       Viền điện giật   a crackling blue outline, little bolts jumping on the body;
 *                                 now and then a big zap                                    hull + 1 + shared
 *   rimIce       Viền băng        a cold blue outline, ice glints, snowflakes drifting down   hull + shared
 *   butterflies  Bướm bay quanh   butterflies fluttering round; now and then one lands on the head   2 calls
 *   fishSwim     Cá bơi vòng quanh little fish swimming round as if under water, bubbles; one
 *                                 leaps over the head now and then                               1 call
 *   bees         Đàn ong          a swarm that chases its owner (it lags behind when they walk,
 *                                 circles the head when they stop, dives at them now and then)    2 calls
 *   mapleLeaves  Lá phong rơi     maple leaves falling and tumbling round, a gust whirls some up  shared 1
 *
 * The viền looks hang one glow hull on each body mesh (look-kit.js HullEffect): one draw call per body
 * part, like the gold viền's inner shell. Orbits widen with the body shape (part 'aura').
 */
import * as THREE from 'three';
import { kit, B } from '../../engine/kit.js';
import { Flair, FlairEffect } from './flair.js';
import { TAU, back, ease, glowMat } from './flair-kit.js';
import { POOLS } from './flair-effects.js';
import { POOL2 } from './back-looks.js';
import { FEET_POOLS } from './feet-looks.js';
import { toyGeo, toyMat, leafGeo, leafMat, mat, fxInstanced, HullEffect } from './look-kit.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _x = new THREE.Vector3(1, 0, 0), _zA = new THREE.Vector3(0, 0, 1), _q3 = new THREE.Quaternion();
const pick = list => list[Math.floor(Math.random() * list.length)];

/* ══ Viền người ═══════════════════════════════════════════════════ */

// Viền lửa: the outline flickers like a flame; tongues of fire lick up the body, embers float off
class RimFireEffect extends HullEffect {
  constructor(ctx) { super(ctx, 0xff5a1a, 0.05, 0.6); this.flames = this.shared('ember', POOL2.ember); this.next = 0; }
  update(dt, t, k) {
    super.update(dt);
    const f = this.calm ? 0.85 + 0.1 * Math.sin(t * 3) : 0.75 + 0.2 * Math.sin(t * 17) * Math.sin(t * 7.3) + 0.08 * Math.sin(t * 31);
    this.glow(k, f, 1 + (this.calm ? 0 : 0.25 * Math.sin(t * 11)));
    if (t > this.next && k > 0.3) {
      this.next = t + (this.low ? 0.07 : 0.035);
      const at = this.onBody(0.1, 1.7);
      this.flames.emit(...at, { vy: 1.1 + Math.random() * 0.5, size: 0.06 + Math.random() * 0.04, stretch: 2.2, life: 0.4 + Math.random() * 0.2, color: pick([0xff8a2a, 0xffb43a, 0xff5a2a, 0xffd23f]), upright: true });
    }
  }
}
Flair.define('rimFire', RimFireEffect);

// Viền điện giật: a blue outline that crackles; little bolts jump on and off the body
const ZAP = () => { const g = new THREE.BufferGeometry(); const pts = [[0, 0], [0.06, -0.07], [-0.02, -0.12], [0.05, -0.2], [0, -0.26]]; const pos = [];
  for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], w = 0.018; pos.push(x0 - w, y0, 0, x0 + w, y0, 0, x1 + w, y1, 0, x0 - w, y0, 0, x1 + w, y1, 0, x1 - w, y1, 0); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g; };
let ZAP_GEO = null;
class RimZapEffect extends HullEffect {
  constructor(ctx) {
    super(ctx, 0x3fa0ff, 0.045, 0.6);
    const g = this.onRoot();
    this.n = this.low ? 2 : 4;
    this.bolts = fxInstanced(ZAP_GEO || (ZAP_GEO = ZAP()), mat('zap.bolt', () => glowMat(0xfff2b0, 1)), this.n, g);
    this.list = Array.from({ length: this.n }, () => ({ life: 0, wait: Math.random() * 0.3 }));
    this.white = this.shared('sparkWhite', POOLS.sparkWhite);
    this.f = 1; this.ft = 0; this.big = 0; this.nextBig = 5 + Math.random() * 4;
  }
  update(dt, t, k, camera) {
    super.update(dt);
    this.ft -= dt;
    if (this.ft <= 0) { this.ft = this.calm ? 0.2 : 0.05 + Math.random() * 0.06; this.f = this.calm ? 0.9 : 0.5 + Math.random() * 0.8; }
    this.big = Math.max(0, this.big - dt);
    if (!this.calm && t > this.nextBig && k > 0.9) { // ZẸT! every bolt at once, the outline flares
      this.nextBig = t + 5 + Math.random() * 5; this.big = 0.4;
      for (let i = 0; i < (this.low ? 4 : 8); i++) this.white.emit(...this.onBody(), { size: 0.35 + Math.random() * 0.3, life: 0.35, shape: 'twinkle', spin: 2 });
    }
    this.glow(k, this.f + this.big * 2, 1 + this.big);
    const S = Math.max(0.001, k * this.S);
    this.list.forEach((b, i) => {
      b.life -= dt;
      if (b.life <= 0) {
        b.wait -= dt;
        if (b.wait <= 0 || this.big > 0) { // a new bolt somewhere on the body
          const a = Math.random() * TAU, y = 0.3 + Math.random() * 1.5, r = (y > 1.3 ? 0.27 : 0.38) * this.wide;
          Object.assign(b, { life: 0.08 + Math.random() * 0.08, wait: (this.calm ? 0.4 : 0.08) + Math.random() * 0.3, x: Math.cos(a) * r, y, z: Math.sin(a) * r, roll: Math.random() * TAU, flip: Math.random() < 0.5 ? 1 : -1 });
        }
      }
      const on = b.life > 0;
      if (on && camera) { _q.copy(camera.quaternion); _q2.setFromAxisAngle(_zA, b.roll); _q.multiply(_q2); }
      _m.compose(_p.set(b.x || 0, b.y || 0, b.z || 0), _q, _s.set(on ? S * b.flip : 0.0001, on ? S : 0.0001, S));
      this.bolts.setMatrixAt(i, _m);
    });
    this.bolts.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.bolts.dispose(); super.dispose(); }
}
Flair.define('rimZap', RimZapEffect);

// Viền băng: a still, cold outline shimmering slowly; ice glints on the body, snowflakes drift down
const SNOW = () => toyGeo('snowflake', g => { for (let i = 0; i < 3; i++) B(0.14, 0.02, 0.025, 0xffffff, 0, 0, 0, g).rotation.y = i * Math.PI / 3; B(0.04, 0.03, 0.04, 0xeaf8ff, 0, 0, 0, g); });
const SNOW_POOL = () => ({ geo: SNOW(), mat: toyMat('snow', 0x30485a), n: 200 });
class RimIceEffect extends HullEffect {
  constructor(ctx) { super(ctx, 0xa8e4ff, 0.05, 0.55); this.glints = this.shared('sparkWhite', POOLS.sparkWhite); this.snow = this.shared('snow', SNOW_POOL); this.mist = this.shared('iceTrail', POOLS.iceTrail); this.next = 0; this.nextS = 0; }
  update(dt, t, k) {
    super.update(dt);
    this.glow(k, 0.85 + 0.15 * Math.sin(t * 1.5));
    if (t > this.next && k > 0.3) { this.next = t + (this.low ? 0.3 : 0.16); this.glints.emit(...this.onBody(), { size: 0.22 + Math.random() * 0.15, life: 0.5, shape: 'twinkle', spin: 1 }); }
    if (t > this.nextS && k > 0.3) {
      this.nextS = t + (this.low ? 0.45 : 0.22);
      const a = Math.random() * TAU, r = (0.35 + Math.random() * 0.45) * this.wide;
      this.snow.emit(...this.at(Math.cos(a) * r, 2 + Math.random() * 0.4, Math.sin(a) * r), { vy: -0.45, size: 0.9 + Math.random() * 0.5, life: 3.6, shape: 'hold', sway: 0.35, spin: 1.2 });
      if (!this.low) this.mist.emit(...this.at(Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3), { vy: 0.1, size: 0.035, life: 0.8 });
    }
  }
}
Flair.define('rimIce', RimIceEffect);

/* ══ Quanh người ══════════════════════════════════════════════════ */

// Bướm bay quanh: butterflies on wandering loops; now and then one settles on the head a moment
const BWING = () => toyGeo('bf-wing', g => { B(0.13, 0.012, 0.12, 0xffffff, 0.02, 0, 0.075, g); B(0.09, 0.012, 0.08, 0xffffff, -0.06, 0, 0.05, g); B(0.04, 0.014, 0.04, 0x3a2a20, 0.04, 0, 0.1, g); B(0.03, 0.014, 0.03, 0xfff6d0, -0.06, 0, 0.07, g); });
const BBODY = () => toyGeo('bf-body', g => { B(0.12, 0.03, 0.03, 0x3a2a20, 0, 0, 0, g); B(0.03, 0.04, 0.035, 0x3a2a20, 0.07, 0.005, 0, g); });
const BF_COLS = [0x5fb8e8, 0xf2c335, 0xf2668b, 0xe8862e, 0xc79bff];
class ButterfliesEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.n = this.low ? 3 : 5;
    this.wingsM = fxInstanced(BWING(), toyMat('bfWing', 0x14100c), this.n * 2, g);
    this.bodies = fxInstanced(BBODY(), toyMat('bfBody', 0x0a0806), this.n, g);
    this.flies = Array.from({ length: this.n }, (_, i) => {
      _c.setHex(BF_COLS[i % BF_COLS.length]); this.wingsM.setColorAt(i * 2, _c); this.wingsM.setColorAt(i * 2 + 1, _c);
      return { ph: i / this.n * TAU, sp: (0.7 + Math.random() * 0.4) * (i % 2 ? 1 : -1), hy: Math.random() * 6, land: 0, x: 0, y: 1, z: 0 };
    });
    this.wingsM.instanceColor.needsUpdate = true;
    this.spread = 1; this.nextLand = 4 + Math.random() * 4;
  }
  update(dt, t, k) {
    this.spread = Math.min(1, this.spread + dt / 0.8);
    const S = Math.max(0.001, k * this.S * 1.6), headY = 1.95 + (this.model.anchors ? this.model.anchors.headDy : 0) + (this.model.hairLift || 0);
    if (!this.calm && t > this.nextLand) { this.nextLand = t + 7 + Math.random() * 5; this.flies[Math.floor(Math.random() * this.n)].land = 2.6; }
    this.flies.forEach((f, i) => {
      const a = t * f.sp * (this.calm ? 0.6 : 1) + f.ph, R = (0.75 + 0.15 * Math.sin(t * 0.8 + f.hy)) * back(this.spread);
      let x = Math.cos(a) * R, y = 1.0 + 0.45 * Math.sin(t * 0.7 + f.hy) + 0.06 * Math.sin(t * 9 + i), z = Math.sin(a) * R;
      let yaw = f.sp > 0 ? -a - Math.PI / 2 : -a + Math.PI / 2, flap = 0.2 + 0.9 * Math.abs(Math.sin(t * (this.calm ? 8 : 15) + i));
      if (f.land > 0) { // settles on the head, wings slowly opening and closing
        f.land -= dt;
        const w = Math.min(1, Math.min(2.6 - f.land, f.land) / 0.5);
        x += (0.04 * (i % 2 ? 1 : -1) - x) * ease(w); y += (headY - y) * ease(w); z += (0 - z) * ease(w);
        flap = flap * (1 - w) + w * (0.6 + 0.5 * Math.sin(t * 2.5));
      }
      _q.setFromEuler(_e.set(0, yaw, 0));
      _m.compose(_p.set(x, y, z), _q, _s.set(S, S, S)); this.bodies.setMatrixAt(i, _m);
      for (const side of [0, 1]) {
        _q2.setFromAxisAngle(_x, side ? Math.PI + flap : -flap);
        _m.compose(_p, _q3.copy(_q).multiply(_q2), _s); this.wingsM.setMatrixAt(i * 2 + side, _m);
      }
    });
    this.bodies.instanceMatrix.needsUpdate = true; this.wingsM.instanceMatrix.needsUpdate = true;
  }
  burst() { this.spread = 0; }
  dispose() { this.wingsM.dispose(); this.bodies.dispose(); super.dispose(); }
}
Flair.define('butterflies', ButterfliesEffect);

// Cá bơi vòng quanh: fish circling at different depths, wiggling, blowing bubbles; one leaps now and then
const FISH = () => toyGeo('aura-fish', g => {
  B(0.22, 0.13, 0.07, 0xffffff, 0, -0.065, 0, g);                   // body (tinted per fish)
  B(0.08, 0.1, 0.075, 0xf0f0f0, 0.08, -0.05, 0, g);                 // face
  B(0.03, 0.13, 0.075, 0x5a5a5a, -0.02, -0.065, 0, g);              // a dark band
  B(0.06, 0.16, 0.02, 0xb8b8b8, -0.14, -0.08, 0, g);                // tail
  B(0.08, 0.04, 0.02, 0xb8b8b8, 0, 0.06, 0, g);                     // top fin
  for (const z of [0.038, -0.038]) { B(0.03, 0.03, 0.01, 0x1d1d1d, 0.09, 0, z, g); B(0.012, 0.012, 0.01, 0xffffff, 0.1, 0.012, z * 1.05, g); }
});
const FISH_COLS = [0xf08a2c, 0x3f8fd8, 0xf2c335, 0xf2668b, 0x5fc0a0];
class FishSwimEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.n = this.low ? 3 : 5;
    this.mesh = fxInstanced(FISH(), toyMat('auraFish', 0x141010), this.n, g);
    this.fish = Array.from({ length: this.n }, (_, i) => {
      this.mesh.setColorAt(i, _c.setHex(FISH_COLS[i % FISH_COLS.length]));
      return { ph: i / this.n * TAU, dir: i % 2 ? 1 : -1, r: 0.72 + (i % 3) * 0.12, y: 0.55 + i * 0.22, sp: 0.9 + Math.random() * 0.4, jump: -1 };
    });
    this.mesh.instanceColor.needsUpdate = true;
    this.bubbles = this.shared('bubble', POOLS.bubble); this.drops = this.shared('splashDrop', FEET_POOLS.splashDrop);
    this.spread = 1; this.next = 0; this.nextJump = 5 + Math.random() * 4;
  }
  splash(x, y, z) { for (let i = 0; i < (this.low ? 2 : 4); i++) { const a = Math.random() * TAU; this.drops.emit(...this.at(x, y, z), { vx: Math.cos(a) * 0.6, vy: 1, vz: Math.sin(a) * 0.6, size: 0.7, life: 0.45, grav: 7 }); } }
  update(dt, t, k) {
    this.spread = Math.min(1, this.spread + dt / 0.7);
    const S = Math.max(0.001, k * this.S * 1.45);
    if (!this.calm && t > this.nextJump && k > 0.9) { this.nextJump = t + 6 + Math.random() * 5; const f = this.fish[Math.floor(Math.random() * this.n)]; if (f.jump < 0) f.jump = 0; }
    this.fish.forEach((f, i) => {
      const a = (t * f.sp * (this.calm ? 0.6 : 1) + f.ph) * f.dir, R = f.r * back(this.spread);
      let y = f.y + 0.06 * Math.sin(t * 1.6 + i), pitch = 0;
      if (f.jump >= 0) { // leaps up over the head and dives back to its circle
        const u = f.jump / 1.1; f.jump += dt;
        if (f.jump === dt) this.splash(Math.cos(a) * R, y, Math.sin(a) * R);
        y += Math.sin(Math.PI * Math.min(1, u)) * (2.3 - f.y); pitch = Math.cos(Math.PI * Math.min(1, u)) * 0.9;
        if (u >= 1) { f.jump = -1; this.splash(Math.cos(a) * R, y, Math.sin(a) * R); }
      }
      const yaw = (f.dir > 0 ? -a - Math.PI / 2 : -a + Math.PI / 2) + Math.sin(t * 10 + i) * 0.22;
      _q.setFromEuler(_e.set(0, yaw, pitch, 'YXZ'));
      _m.compose(_p.set(Math.cos(a) * R, y, Math.sin(a) * R), _q, _s.set(S, S, S));
      this.mesh.setMatrixAt(i, _m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (t > this.next && k > 0.4) {
      this.next = t + (this.low ? 0.6 : 0.3);
      const f = this.fish[Math.floor(Math.random() * this.n)], a = (t * f.sp + f.ph) * f.dir;
      this.bubbles.emit(...this.at(Math.cos(a) * f.r, f.y + 0.05, Math.sin(a) * f.r), { vy: 0.7, size: 0.05 + Math.random() * 0.04, life: 1.2, shape: 'pop', sway: 0.2, upright: true, color: 0xcfeeff });
    }
  }
  burst() { this.spread = 0; }
  dispose() { this.mesh.dispose(); super.dispose(); }
}
Flair.define('fishSwim', FishSwimEffect);

// Đàn ong: a swarm that chases its owner (lags behind, catches up, circles the head, dives now and then)
const BEE = () => toyGeo('bee', g => {
  B(0.12, 0.08, 0.08, 0xf2c335, 0, -0.04, 0, g);
  for (const x of [-0.015, 0.025]) B(0.02, 0.085, 0.085, 0x24262b, x, -0.0425, 0, g);
  B(0.04, 0.06, 0.06, 0x24262b, 0.07, -0.03, 0, g);                 // head
  B(0.03, 0.02, 0.02, 0x24262b, -0.07, -0.01, 0, g);                // stinger
});
const BEE_WING = () => toyGeo('bee-wing', g => { B(0.05, 0.01, 0.07, 0xffffff, 0, 0.005, 0.04, g); B(0.05, 0.01, 0.07, 0xffffff, 0, 0.005, -0.04, g); });
class BeesEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.n = this.low ? 4 : 7;
    this.bees = fxInstanced(BEE(), toyMat('bee', 0x1a1404), this.n, g);
    this.wingsM = fxInstanced(BEE_WING(), mat('bee.wing', () => kit.toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x202428 })), this.n, g);
    this.list = Array.from({ length: this.n }, (_, i) => ({ ph: i * 1.9, sp: 3 + Math.random() * 3, r: 0.2 + Math.random() * 0.18 }));
    const p = this.root.position; this.c = new THREE.Vector3(p.x - 1.2, p.y + 2.2, p.z); // they come in from the side
    this.dive = -1; this.nextDive = 5 + Math.random() * 4;
  }
  update(dt, t, k) {
    const p = this.root.position, headY = 2.05 + (this.model.anchors ? this.model.anchors.headDy : 0);
    if (!this.calm && t > this.nextDive && k > 0.9) { this.nextDive = t + 6 + Math.random() * 5; this.dive = 0; }
    let ty = headY;
    if (this.dive >= 0) { this.dive += dt; ty = headY - 0.9 * Math.sin(Math.PI * Math.min(1, this.dive / 0.7)); if (this.dive > 0.7) this.dive = -1; }
    const chase = Math.min(1, dt * (this.dive >= 0 ? 6 : 1.6)); // slow to follow: they trail behind a walker
    this.c.x += (p.x - this.c.x) * chase; this.c.z += (p.z - this.c.z) * chase; this.c.y += (p.y + ty - this.c.y) * Math.min(1, dt * 3);
    const S = Math.max(0.001, k * this.S * 1.2), w = this.wide;
    this.list.forEach((b, i) => {
      const a = t * b.sp + b.ph, r = b.r * (this.calm ? 0.8 : 1);
      const x = (this.c.x - p.x) / w + Math.cos(a) * r + 0.05 * Math.sin(t * 13 + i), y = this.c.y - p.y + Math.sin(a * 1.7) * 0.15, z = (this.c.z - p.z) / w + Math.sin(a) * r;
      _q.setFromEuler(_e.set(0, -a - Math.PI / 2 + 0.3 * Math.sin(t * 11 + i), 0));
      _m.compose(_p.set(x, y, z), _q, _s.set(S, S, S)); this.bees.setMatrixAt(i, _m);
      _m.compose(_p, _q, _s.set(S, S * (0.4 + 0.6 * Math.abs(Math.sin(t * 70 + i))), S)); this.wingsM.setMatrixAt(i, _m);
    });
    this.bees.instanceMatrix.needsUpdate = true; this.wingsM.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.bees.dispose(); this.wingsM.dispose(); super.dispose(); }
}
Flair.define('bees', BeesEffect);

// Lá phong rơi: maple leaves falling round the person, tumbling; a gust whirls a handful up
/** A maple leaf (pointing +x): a big middle lobe, two wide side lobes, two small lower lobes, shallow notches, a short stalk; the tips curl up a little (15 triangles; was 72). */
const MAPLE = () => {
  const up = [[0.17, 0, 0.03], [0.1, 0.05, 0.01], [0.075, 0.045, 0], [0.1, 0.13, 0.025], [0.04, 0.085, 0], [-0.01, 0.12, 0.02], [-0.02, 0.04, 0], [-0.16, 0.012, 0]];
  const pts = up.concat(up.slice(1).reverse().map(([x, z, y]) => [x, -z, y]));
  return leafGeo('maple2', pts, [0.03, 0, -0.005]);
};
const MAPLE_POOL = () => ({ geo: MAPLE(), mat: leafMat('maple2', 0x1a0c04), n: 300, opts: { colors: true } });
const MAPLE_COLS = [0xb8281f, 0xc8322f, 0xd9582a, 0xe8862e, 0xf2a830, 0xf2c335];
class MapleLeavesEffect extends FlairEffect {
  constructor(ctx) { super(ctx); this.leaves = this.shared('maple', MAPLE_POOL); this.next = 0; this.nextGust = 4 + Math.random() * 4; }
  leaf(x, y, z, o = {}) { this.leaves.emit(x, y, z, { vy: -0.55, size: 1 + Math.random() * 0.4, life: (y - this.root.position.y) / 0.55 * 1.05, shape: 'hold', sway: 0.6, spin: 1.3 + Math.random(), color: pick(MAPLE_COLS), ...o }); }
  update(dt, t, k) {
    if (t > this.next && k > 0.3) {
      this.next = t + (this.low ? 0.32 : 0.17);
      const a = Math.random() * TAU, r = 0.3 + Math.random() * 0.7;
      this.leaf(...this.at(Math.cos(a) * r, 2.3 + Math.random() * 0.5, Math.sin(a) * r));
    }
    if (!this.calm && t > this.nextGust && k > 0.9) { // a gust: leaves whirl up from the feet
      this.nextGust = t + 6 + Math.random() * 5;
      for (let i = 0; i < (this.low ? 4 : 8); i++) { const a = i / 8 * TAU, [x, y, z] = this.at(Math.cos(a) * 0.5, 0.15, Math.sin(a) * 0.5); this.leaves.emit(x, y, z, { vx: -Math.sin(a) * 1.4, vy: 1.6, vz: Math.cos(a) * 1.4, grav: 1.2, size: 1.1, life: 1.6, shape: 'hold', spin: 4, color: pick(MAPLE_COLS) }); }
    }
  }
  burst() { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; this.leaf(...this.at(Math.cos(a) * 0.6, 1.8 + Math.random() * 0.6, Math.sin(a) * 0.6)); } }
}
Flair.define('mapleLeaves', MapleLeavesEffect);
