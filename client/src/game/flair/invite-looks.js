/**
 * Phong cách looks had only by inviting friends (game-data flair.items, source "invite", unlock.invites):
 *
 *   friendRing  Vòng Tay Bạn Bè  little block people holding hands in a ring round the wearer, hopping
 *                                as it turns                                                         2 calls
 *   friendKite  Diều Bạn Bè      a block kite on a string over the back, a tail of bows waving; it
 *                                trails further back while running                                   3 calls
 *
 * The two plates (Đôi Bạn, Thủ Lĩnh Hội Bạn) are name tag styles (styles/hud/nametags.css).
 * Body axes (onModel): +x forward, −x back, z sideways, y up. B(w, h, d, colour, x, y, z) stands on y.
 */
import * as THREE from 'three';
import { B } from '../../engine/kit.js';
import { FlairEffect, Flair } from './flair.js';
import { TAU, back } from './flair-kit.js';
import { toyGeo, toyMat, fxMesh, fxInstanced, backOut, Motion } from './look-kit.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

/* ── Vòng Tay Bạn Bè ─────────────────────────────────────────── */
// One little person facing out (+x), arms out along z to the neighbours' hands. The shirt is a separate
// white mesh tinted per person; the rest (skin, hair, legs) keeps its own colours.
const KID = () => toyGeo('ring-kid', g => {
  B(0.05, 0.09, 0.03, 0x2f7fb8, 0, 0, 0.03, g); B(0.05, 0.09, 0.03, 0x2f7fb8, 0, 0, -0.03, g); // legs
  B(0.1, 0.1, 0.1, 0xf2c9a0, 0, 0.2, 0, g);                 // head
  B(0.11, 0.035, 0.11, 0x6b4423, -0.005, 0.29, 0, g);       // hair
  B(0.02, 0.02, 0.02, 0x33261a, 0.05, 0.25, 0.025, g); B(0.02, 0.02, 0.02, 0x33261a, 0.05, 0.25, -0.025, g); // eyes
  B(0.035, 0.03, 0.42, 0xf2c9a0, 0, 0.15, 0, g);            // arms, hand in hand
});
const SHIRT = () => toyGeo('ring-shirt', g => { B(0.08, 0.11, 0.12, 0xffffff, 0, 0.08, 0, g); });
const SHIRTS = [0xd8483c, 0x4fb0e6, 0xffd23f, 0x6cb33a, 0x9a6bd6, 0xf28a2e];

class FriendRingEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.n = this.low ? 4 : 6;
    this.kids = fxInstanced(KID(), toyMat('ringKid'), this.n, g);
    this.shirts = fxInstanced(SHIRT(), toyMat('ringShirt'), this.n, g);
    for (let i = 0; i < this.n; i++) this.shirts.setColorAt(i, _c.setHex(SHIRTS[i % SHIRTS.length]));
    this.shirts.instanceColor.needsUpdate = true;
    this.spread = 1;
  }
  update(dt, t, k) {
    this.spread = Math.min(1, this.spread + dt / 0.8);
    const S = Math.max(0.001, k * this.S * 1.5);
    const R = 0.62 * back(this.spread) + 0.05, turn = t * (this.calm ? 0.35 : 0.7);
    for (let i = 0; i < this.n; i++) {
      const a = turn + i / this.n * TAU;
      const hop = this.calm ? 0 : Math.abs(Math.sin(t * 5 + (i % 2) * Math.PI)) * 0.05;
      _q.setFromEuler(_e.set(0, -a, (i % 2 ? 1 : -1) * 0.06 * Math.sin(t * 5)));
      _m.compose(_p.set(Math.cos(a) * R, 0.5 + hop, Math.sin(a) * R), _q, _s.set(S, S, S));
      this.kids.setMatrixAt(i, _m);
      this.shirts.setMatrixAt(i, _m);
    }
    this.kids.instanceMatrix.needsUpdate = true; this.shirts.instanceMatrix.needsUpdate = true;
  }
  burst() { this.spread = 0; }
  dispose() { this.kids.dispose(); this.shirts.dispose(); super.dispose(); }
}
Flair.define('friendRing', FriendRingEffect);

/* ── Diều Bạn Bè ─────────────────────────────────────────────── */
// The kite faces back (−x): a diamond (a square turned 45° about x), two crossed sticks, a little face
const KITE = () => toyGeo('friend-kite', g => {
  const d = new THREE.Group(); d.rotation.x = Math.PI / 4; g.add(d);
  B(0.03, 0.42, 0.42, 0xffd23f, 0, -0.21, 0, d);   // the sail
  B(0.035, 0.21, 0.21, 0xd8483c, 0, -0.21, 0.105, d); // a red quarter
  B(0.035, 0.21, 0.21, 0x4fb0e6, 0, 0, -0.105, d);  // a blue quarter
  B(0.045, 0.6, 0.025, 0x8a5530, 0, -0.3, 0, g);   // sticks
  B(0.045, 0.025, 0.6, 0x8a5530, 0, 0.02, 0, g);
  B(0.05, 0.04, 0.04, 0x33261a, -0.02, 0.06, 0.07, g); B(0.05, 0.04, 0.04, 0x33261a, -0.02, 0.06, -0.07, g); // eyes
  B(0.05, 0.03, 0.1, 0xe86e8f, -0.02, -0.04, 0, g); // smile
});
const BOW = () => toyGeo('kite-bow', g => { B(0.03, 0.05, 0.07, 0xe86e8f, 0, -0.025, 0.04, g); B(0.03, 0.05, 0.07, 0xe86e8f, 0, -0.025, -0.04, g); B(0.035, 0.035, 0.035, 0xd8483c, 0, -0.0175, 0, g); });
const STRING = new THREE.BoxGeometry(0.012, 1, 0.012).translate(0, 0.5, 0);
const BOWS = 5;

class FriendKiteEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    this.body = this.onModel();
    this.kite = fxMesh(KITE(), toyMat('kite'), this.body);
    this.string = fxMesh(STRING, toyMat('kiteString', 0x2a2014), this.body);
    this.bows = fxInstanced(BOW(), toyMat('kiteBow'), this.low ? 3 : BOWS, this.body);
    this.motion = new Motion(); this.trail = 0; this.rise = 1;
  }
  update(dt, t, k) {
    const run = Math.min(1, this.motion.update(this.model.g.position, dt).speed / 4);
    this.trail += (run - this.trail) * Math.min(1, dt * 2);
    this.rise = Math.min(1, this.rise + dt / 0.9);
    const S = Math.max(0.001, k * this.S), sp = this.calm ? 0.5 : 1;
    const out = backOut(this.model);
    // the kite: up and behind, swaying; further back and lower while running
    const kx = -0.75 - out - 0.55 * this.trail, ky = 1.25 + 0.95 * back(this.rise) - 0.25 * this.trail;
    const kz = Math.sin(t * 1.3 * sp) * 0.18, bob = Math.sin(t * 2.1 * sp) * 0.06;
    this.kite.position.set(kx, ky + bob, kz);
    this.kite.rotation.set(Math.sin(t * 1.7 * sp) * 0.25, 0, -0.35 - 0.3 * this.trail);
    this.kite.scale.setScalar(S);
    // the string from the shoulders to the kite's foot
    _a.set(-0.2 - out, 1.25, 0.05);
    _b.set(kx, ky + bob - 0.3 * S, kz);
    const len = _b.distanceTo(_a);
    this.string.position.copy(_a);
    this.string.quaternion.setFromUnitVectors(_up, _p.subVectors(_b, _a).normalize());
    this.string.scale.set(S, len, S);
    // the tail of bows hangs from the kite's foot, waving
    const n = this.bows.count;
    for (let i = 0; i < n; i++) {
      const u = (i + 1) / n;
      _p.set(kx - 0.05 - 0.12 * u * (1 + this.trail), ky + bob - (0.32 + 0.16 * i) * S, kz + Math.sin(t * 4 * sp - i * 0.9) * 0.08 * u);
      _q.setFromEuler(_e.set(Math.sin(t * 4 * sp - i) * 0.4, 0, 0));
      _m.compose(_p, _q, _s.set(S, S, S));
      this.bows.setMatrixAt(i, _m);
    }
    this.bows.instanceMatrix.needsUpdate = true;
  }
  burst() { this.rise = 0; }
  dispose() { this.bows.dispose(); super.dispose(); }
}
Flair.define('friendKite', FriendKiteEffect);
