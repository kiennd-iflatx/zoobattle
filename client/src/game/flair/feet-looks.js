/**
 * Phong cách "Dưới chân" looks (game-data flair.items, slot feet), one class each. All but the cloud
 * answer the wearer's real steps (look-kit.js StepEffect: on foot and on a mount, where the ground
 * under the mount is the "feet" and strides grow with it); what they leave lies on the ground in the
 * scene's shared pools (one draw call per kind for every wearer) and shrinks away.
 *
 *   flowerSteps  Hoa nở theo bước   a flower pops open at each footfall               shared: 2
 *   splashSteps  Vũng nước          a puddle under the feet, a splash ring + drops     own 1, shared: 2
 *   pawPrints    Dấu chân thú       paw prints left and right; now and then a duck's   shared: 2
 *   cloudWalk    Đi trên mây bông   a fluffy cloud to stand on, puffs left behind      own 1, shared: 1
 *   noteSteps    Nốt nhạc           each step lights a piano key and pops a note       shared: 2
 *   frostSteps   Bước chân đóng băng each step freezes a snowflake patch, ice chips    shared: 2
 */
import * as THREE from 'three';
import { kit, B, add, G } from '../../engine/kit.js';
import { Flair, FlairEffect } from './flair.js';
import { TAU, ease, back, softMat } from './flair-kit.js';
import { POOLS } from './flair-effects.js';
import { toyGeo, toyMat, fxMesh, StepEffect, Motion, LIFT } from './look-kit.js';

const pick = list => list[Math.floor(Math.random() * list.length)];

/* ── Shapes on the ground (lying flat, +x = the way the walker went) ── */
const FLOWER = () => toyGeo('step-flower', g => {
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; B(0.11, 0.03, 0.08, 0xffffff, Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08, g).rotation.y = -a; }
  B(0.08, 0.04, 0.08, 0xffffff, 0, 0, 0, g);
});
const FLOWER_MID = () => toyGeo('step-flower-mid', g => { B(0.07, 0.05, 0.07, 0xffd23f, 0, 0.01, 0, g); B(0.12, 0.012, 0.05, 0x5fa836, -0.13, 0, 0.04, g).rotation.y = 0.5; });
const PAW = () => toyGeo('step-paw', g => {
  B(0.12, 0.02, 0.13, 0x6b3f22, -0.02, 0, 0, g);
  for (const [x, z] of [[0.08, -0.07], [0.11, -0.025], [0.11, 0.025], [0.08, 0.07]]) B(0.045, 0.02, 0.04, 0x6b3f22, x, 0, z, g);
});
const DUCK = () => toyGeo('step-duck', g => {
  B(0.06, 0.02, 0.05, 0xe8862e, -0.03, 0, 0, g);
  for (const a of [-0.55, 0, 0.55]) B(0.16, 0.02, 0.04, 0xe8862e, Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07, g).rotation.y = -a;
});
const KEY = () => toyGeo('step-key', g => { B(0.34, 0.02, 0.16, 0xfff6e6, 0, 0, 0, g); B(0.2, 0.03, 0.08, 0x24262b, 0.07, 0, 0.09, g); B(0.36, 0.015, 0.18, 0x6b3f22, 0, -0.01, 0, g); });
const NOTE = () => toyGeo('step-note', g => { B(0.11, 0.08, 0.04, 0xffffff, 0, 0, 0, g); B(0.025, 0.24, 0.035, 0xffffff, 0.045, 0.02, 0, g); B(0.07, 0.035, 0.035, 0xffffff, 0.075, 0.22, 0, g); });
const FLAKE = () => toyGeo('step-flake', g => {
  for (let i = 0; i < 3; i++) B(0.2, 0.012, 0.2, 0x8fd4f0, 0, 0, 0, g).rotation.y = i * Math.PI / 6; // a round frost patch
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; B(0.44, 0.03, 0.045, 0xffffff, 0, 0.01, 0, g).rotation.y = a; // the flake's arms, little twigs at the ends
    for (const e of [1, -1]) B(0.1, 0.03, 0.035, 0xeaf8ff, Math.cos(a) * 0.16 * e, 0.01, -Math.sin(a) * 0.16 * e, g).rotation.y = a + Math.PI / 2; }
  B(0.09, 0.04, 0.09, 0xc4ebf8, 0, 0.01, 0, g);
});
const RING = new THREE.RingGeometry(0.2, 0.25, 20).rotateX(-Math.PI / 2);
const DROP = new THREE.OctahedronGeometry(0.05, 0);
const PUFF = new THREE.DodecahedronGeometry(0.5, 0);
const ICE = new THREE.OctahedronGeometry(0.05, 0).scale(0.7, 1.6, 0.7);

export const FEET_POOLS = {
  flower: () => ({ geo: FLOWER(), mat: toyMat('flower', 0x1a1010), n: 260, opts: { colors: true } }),
  flowerMid: () => ({ geo: FLOWER_MID(), mat: toyMat('flowerMid', 0x1a1406), n: 260 }),
  paw: () => ({ geo: PAW(), mat: toyMat('paw', 0x0a0604), n: 240 }),
  duck: () => ({ geo: DUCK(), mat: toyMat('duck', 0x1a0c02), n: 40 }),
  splashRing: () => ({ geo: RING, mat: softMat(0xcfeeff, 0.85), n: 120 }),
  splashDrop: () => ({ geo: DROP, mat: kit.toonMat({ color: 0x8fd0f4, emissive: 0x0c2a44 }), n: 300 }),
  cloudPuff: () => ({ geo: PUFF, mat: kit.toonMat({ color: 0xffffff, emissive: 0x30343a }), n: 200 }),
  key: () => ({ geo: KEY(), mat: toyMat('key', 0x141414), n: 200 }),
  note: () => ({ geo: NOTE(), mat: toyMat('note', 0x101010), n: 160, opts: { colors: true } }),
  flake: () => ({ geo: FLAKE(), mat: toyMat('flake', 0x203848), n: 240 }),
  ice: () => ({ geo: ICE, mat: kit.toonMat({ color: 0xc4ebf8, emissive: 0x284858 }), n: 240 }),
};
const FLOWER_COLS = [0xf2668b, 0xffffff, 0xc79bff, 0xffb43a, 0xff8aa8, 0x8fc7ff];
const NOTE_COLS = [0x3f9be0, 0xe8503a, 0x6cc04a, 0x9a6bd6, 0xf2b52e];

// Hoa nở theo bước: a little flower pops open where each foot lands (standing: one now and then)
class FlowerStepsEffect extends StepEffect {
  constructor(ctx) { super(ctx); this.petals = this.shared('flower', FEET_POOLS.flower); this.mids = this.shared('flowerMid', FEET_POOLS.flowerMid); this.sp = this.shared('pinkSpark', POOLS.pinkSpark); }
  flower(x, y, z, s, big = 1) {
    const o = { size: s * big * (0.9 + Math.random() * 0.3), life: 2.6 + Math.random() * 0.6, shape: 'bloom', flat: true, ry: Math.random() * TAU };
    this.petals.emit(x, y, z, { ...o, color: pick(FLOWER_COLS) });
    this.mids.emit(x, y + 0.005, z, o);
  }
  step(x, y, z, dir, s, moving) {
    this.flower(x, y, z, s, moving ? 1 : 0.8);
    if (moving && !this.low && Math.random() < 0.3) this.sp.emit(x, y + 0.1, z, { vy: 0.6, size: 0.035, life: 0.6, spin: 5 });
  }
  burst() { const p = this.root.position; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; this.flower(p.x + Math.cos(a) * 0.55, p.y + LIFT, p.z + Math.sin(a) * 0.55, this.root.scale.x); } }
}
Flair.define('flowerSteps', FlowerStepsEffect);

// Vũng nước: a puddle follows the feet; every step splashes (a ring spreads, drops fly)
class SplashStepsEffect extends StepEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.puddle = fxMesh(PUDDLE(), toyMat('puddle', 0x0c2236), g); this.puddle.position.y = LIFT - 0.01;
    this.puddle.receiveShadow = true; // the wearer's shadow falls on the puddle: without it the puddle hides the shadow and the person looks afloat
    this.rings = this.shared('splashRing', FEET_POOLS.splashRing); this.drops = this.shared('splashDrop', FEET_POOLS.splashDrop);
    this.grow = 1;
  }
  step(x, y, z, dir, s, moving) {
    this.rings.emit(x, y + 0.01, z, { size: s * (moving ? 1.6 : 1.1), life: 0.6, shape: 'grow', flat: true, ry: 0 });
    const n = moving ? (this.low ? 3 : 6) : 2;
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 0.6 + Math.random() * 0.8; this.drops.emit(x, y + 0.05, z, { vx: Math.cos(a) * v, vy: 1.6 + Math.random(), vz: Math.sin(a) * v, size: s * (0.7 + Math.random() * 0.5), life: 0.55, grav: 9, spin: 6 }); }
  }
  tick(dt, t, k) {
    this.grow = Math.min(1, this.grow + dt / 0.5);
    const w = this.calm ? 0 : 0.04 * Math.sin(t * 3);
    this.puddle.scale.set(Math.max(0.001, k * ease(this.grow) * (1 + w) * this.S), 1, Math.max(0.001, k * ease(this.grow) * (1 - w) * this.S));
  }
  burst() { this.grow = 0; }
}
// The puddle: a rough round of flat boxes, two blues and a light glint
const PUDDLE = () => toyGeo('puddle', g => {
  B(0.95, 0.01, 0.6, 0x4fa9df, 0, 0, 0, g); B(0.6, 0.01, 0.95, 0x4fa9df, 0, 0, 0, g); B(0.78, 0.012, 0.78, 0x5fb8e8, 0, 0, 0, g).rotation.y = Math.PI / 4;
  B(0.5, 0.014, 0.4, 0x7fcaf0, 0.08, 0, -0.05, g); B(0.16, 0.016, 0.06, 0xe8f6ff, -0.14, 0, 0.18, g); B(0.06, 0.016, 0.06, 0xe8f6ff, 0.0, 0, 0.18, g);
});
Flair.define('splashSteps', SplashStepsEffect);

// Dấu chân thú: paw prints, left and right, that stay a while; every so often a duck's print instead
class PawPrintsEffect extends StepEffect {
  constructor(ctx) { super(ctx); this.paws = this.shared('paw', FEET_POOLS.paw); this.ducks = this.shared('duck', FEET_POOLS.duck); this.n = 0; }
  step(x, y, z, dir, s, moving) {
    if (!moving && this.n % 2) { this.n++; return; } // standing: fewer
    const duck = ++this.n % 9 === 0 || (this.n % 9 === 1 && this.n > 1); // two duck prints in a row: a duck walked by?
    (duck ? this.ducks : this.paws).emit(x, y, z, { size: s * (duck ? 1.2 : 1.15), life: 3.8, shape: 'bloom', flat: true, ry: -dir + (Math.random() - 0.5) * 0.2 });
  }
}
Flair.define('pawPrints', PawPrintsEffect);

// Đi trên mây bông: a soft cloud under the feet that bobs; walking leaves puffs of cloud behind
const CLOUD = () => toyGeo('cloud-walk', g => {
  [[0, 0.08, 0, 0.32, 0xffffff], [0.3, 0.06, 0.12, 0.24, 0xffffff], [-0.28, 0.06, -0.1, 0.26, 0xffffff], [0.05, 0.05, -0.32, 0.22, 0xf4f8fc], [-0.08, 0.05, 0.32, 0.22, 0xf4f8fc],
    [0.2, 0.18, -0.12, 0.2, 0xffffff], [-0.15, 0.17, 0.15, 0.2, 0xffffff], [0, -0.04, 0, 0.36, 0xb7cfe8]] // (a blue-grey belly, so it reads as a cloud and not a cream blob on sand)
    .forEach(([x, y, z, r, c]) => add(G.dodeca(r), c, x, y, z, g));
  add(G.cyl(0.46, 0.46, 0.02, 10), 0x93a9bd, 0, -0.12, 0, g); // its shadow on the ground, a little way below
});
class CloudWalkEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.cloud = fxMesh(CLOUD(), toyMat('cloudWalk', 0x30343a), g);
    this.puffs = this.shared('cloudPuff', FEET_POOLS.cloudPuff);
    this.sp = this.shared('sparkWhite', POOLS.sparkWhite);
    this.motion = new Motion(); this.grow = 1; this.next = 0;
  }
  update(dt, t, k) {
    const p = this.root.position, s = this.root.scale.x || 1, mo = this.motion.update(p, dt);
    this.grow = Math.min(1, this.grow + dt / 0.6);
    const bob = this.calm ? 0 : 0.03 * Math.sin(t * 2.2);
    this.cloud.position.y = 0.14 + bob;
    this.cloud.rotation.y = t * 0.2;
    this.cloud.scale.set(Math.max(0.001, k * back(this.grow) * this.S), Math.max(0.001, k * back(this.grow) * this.S * 0.8), Math.max(0.001, k * back(this.grow) * this.S));
    if (mo.speed > 0.4 && t > this.next && k > 0.5) { // a puff left behind
      this.next = t + (this.low ? 0.16 : 0.08);
      const a = Math.random() * TAU;
      this.puffs.emit(p.x - Math.cos(mo.dir) * 0.35 * s + Math.cos(a) * 0.15 * s, p.y + 0.12, p.z - Math.sin(mo.dir) * 0.35 * s + Math.sin(a) * 0.15 * s, { vy: 0.15, size: s * (0.22 + Math.random() * 0.12), life: 0.9, shape: 'pop' });
    } else if (mo.speed <= 0.4 && t > this.next && k > 0.5 && !this.low) { // standing: a twinkle on the cloud
      this.next = t + 0.6;
      const a = Math.random() * TAU;
      this.sp.emit(p.x + Math.cos(a) * 0.4 * s, p.y + 0.3, p.z + Math.sin(a) * 0.4 * s, { size: 0.3, life: 0.6, shape: 'twinkle', spin: 1 });
    }
  }
  burst() { this.grow = 0; }
}
Flair.define('cloudWalk', CloudWalkEffect);

// Nốt nhạc: each step lights up a piano key on the ground and pops a coloured note up
class NoteStepsEffect extends StepEffect {
  constructor(ctx) { super(ctx); this.keys = this.shared('key', FEET_POOLS.key); this.notes = this.shared('note', FEET_POOLS.note); this.ring = this.shared('splashRing', FEET_POOLS.splashRing); }
  step(x, y, z, dir, s, moving) {
    this.keys.emit(x, y, z, { size: s, life: moving ? 1.4 : 1, shape: 'bloom', flat: true, ry: -dir + Math.PI / 2 });
    if (moving || Math.random() < 0.6) this.notes.emit(x, y + 0.25, z, { vy: 1.1, size: s * 1.1, life: 1.2, shape: 'pop', sway: 0.35, upright: true, color: pick(NOTE_COLS) });
  }
}
Flair.define('noteSteps', NoteStepsEffect);

// Bước chân đóng băng: every step freezes a snowflake patch; ice chips jump off it
class FrostStepsEffect extends StepEffect {
  constructor(ctx) { super(ctx); this.flakes = this.shared('flake', FEET_POOLS.flake); this.ice = this.shared('ice', FEET_POOLS.ice); this.mist = this.shared('iceTrail', POOLS.iceTrail); }
  step(x, y, z, dir, s, moving) {
    this.flakes.emit(x, y, z, { size: s * (moving ? 1 : 0.8), life: 2.8, shape: 'bloom', flat: true, ry: Math.random() * TAU });
    const n = moving ? (this.low ? 2 : 4) : 1;
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU; this.ice.emit(x, y + 0.05, z, { vx: Math.cos(a) * 0.7, vy: 1.4 + Math.random() * 0.6, vz: Math.sin(a) * 0.7, size: s * (0.8 + Math.random() * 0.5), life: 0.6, grav: 7, spin: 7 }); }
    if (!this.low) this.mist.emit(x, y + 0.15, z, { vy: 0.3, size: 0.04, life: 0.7 });
  }
}
Flair.define('frostSteps', FrostStepsEffect);
