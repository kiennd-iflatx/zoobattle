/**
 * Phong cách "Sau lưng" looks (game-data flair.items, slot wing), one class each, Flair.define'd:
 *
 *   wingsButterfly  Cánh bướm          painted wings that flutter and glide, pollen sparkles       2 calls
 *   wingsBat        Cánh dơi           leathery wings that beat in jerks; now and then a baby bat
 *                                      flies off the back                                           2 calls
 *   wingsDragon     Cánh rồng con      little green wings and back spikes; the baby dragon
 *                                      hiccups a puff of smoke and embers                           3 calls
 *   cape            Áo choàng siêu nhân a red cape that hangs while standing, streams back running     3 calls
 *   jetpack         Ba lô tên lửa      two rockets: a flicker standing, long flames and smoke
 *                                      running, a cough of black smoke now and then                 3 calls
 *   foxTails        Đuôi cáo thần      a fan of fluffy fox tails swaying, blue fox-fire at the tips   1 call
 *   turtleShell     Mai rùa            a shell on the back; stand still and a tiny turtle peeks out  2 calls
 *
 * Body axes (onModel): +x forward, −x back, z sideways, y up. Shapes merged once, materials once per
 * look; particles in the scene's shared pools. Low quality: fewer parts and particles; reduced motion
 * (this.calm): slower beats, no hiccups or coughs.
 */
import * as THREE from 'three';
import { kit, B, add, G } from '../../engine/kit.js';
import { FlairEffect, Flair } from './flair.js';
import { TAU, GOLD, ease, back, GLOW_TEX, texMat, glowMat, DIAMOND, QUAD, starGeo } from './flair-kit.js';
import { POOLS } from './flair-effects.js';
import { toyGeo, toyMat, mat, fxMesh, fxInstanced, backOut, Motion } from './look-kit.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
const grow = (S, k, f = 0.6) => Math.max(0.001, k * (1 + (S - 1) * f));

export const POOL2 = {
  smoke: () => ({ geo: QUAD, mat: new THREE.MeshBasicMaterial({ map: GLOW_TEX, color: 0xd9d2c6, transparent: true, opacity: 0.75, depthWrite: false }), n: 300, opts: { billboard: true } }),
  soot: () => ({ geo: QUAD, mat: new THREE.MeshBasicMaterial({ map: GLOW_TEX, color: 0x3a3632, transparent: true, opacity: 0.8, depthWrite: false }), n: 80, opts: { billboard: true } }),
  ember: () => ({ geo: DIAMOND, mat: glowMat(0xffffff, 0.95), n: 300, opts: { colors: true } }),
  foxfire: () => ({ geo: QUAD, mat: texMat(GLOW_TEX, 0x9fd4ff, 0.9), n: 120, opts: { billboard: true } }),
  miniBat: () => ({ geo: toyGeo('mini-bat', g => { B(0.07, 0.06, 0.07, 0x3a2a44, 0, 0, 0, g); B(0.04, 0.012, 0.2, 0x4a3058, 0, 0.04, 0.12, g); B(0.04, 0.012, 0.2, 0x4a3058, 0, 0.04, -0.12, g); B(0.02, 0.02, 0.02, 0xe8503a, 0.035, 0.04, 0.02, g); }), mat: toyMat('miniBat', 0x1a1020), n: 30 }),
};

/* ── Wing shapes (one side; the other side mirrored: sign = ±1 along z) ── */
// A butterfly wing: a big painted upper wing and a smaller lower one, a dark rim, cream dots
const BUTTERFLY = sign => toyGeo('bfly' + sign, g => {
  const pane = (zc, w, y, h, rim, fill) => { B(0.03, h, w, rim, 0, y, zc * sign, g); B(0.045, h - 0.07, w - 0.07, fill, 0, y + 0.035, zc * sign, g); };
  pane(0.3, 0.48, 0.02, 0.44, 0x3a2a20, 0xf08a2c);        // upper wing
  pane(0.42, 0.3, 0.42, 0.16, 0x3a2a20, 0xf2a33a);        // its outer lobe
  pane(0.2, 0.32, -0.34, 0.36, 0x3a2a20, 0xf2c335);       // lower wing
  for (const [z, y] of [[0.5, 0.5], [0.52, 0.32], [0.46, 0.08], [0.32, -0.28]]) B(0.055, 0.05, 0.05, 0xfff6d0, 0, y, z * sign, g);
  B(0.05, 0.3, 0.04, 0x5a3a24, 0, 0.12, 0.2 * sign, g);  // a vein
});
// A membrane wing (bat, dragon): an arm bone along the top, finger bones, scalloped panels between them
const MEMBRANE = (key, sign, c) => toyGeo(key + sign, g => {
  const len = c.len, n = 3, top = c.top; // the arm runs `top` over the hinge: just over the shoulders, the panels hang down the back
  B(0.06, 0.06, len, c.bone, 0, top, len / 2 * sign, g);                     // the arm
  B(0.07, 0.09, 0.06, c.claw, 0, top + 0.03, (len + 0.02) * sign, g);               // the thumb claw
  for (let i = 0; i < n; i++) {
    const z0 = 0.05 + i * (len - 0.05) / n, w = (len - 0.05) / n, h = c.drop[i];
    B(0.03, h, w, c.skin, 0, top - h, (z0 + w / 2) * sign, g);               // panel
    B(0.035, h * 0.55, w * 0.5, c.skin2, 0, top - h * 0.7, (z0 + w * 0.3) * sign, g); // a darker fold in it
    B(0.045, h + 0.06, 0.035, c.bone, 0, top - h - 0.06, (z0 + w) * sign, g);  // finger bone, its tip below the panel
  }
});
const BAT = { len: 0.74, top: 0.22, bone: 0x2a1d33, claw: 0xe8dcc0, skin: 0x6a4282, skin2: 0x553470, drop: [0.5, 0.42, 0.3] };
const DRAGON = { len: 0.5, top: 0.2, bone: 0x2f6b25, claw: 0xf2c335, skin: 0x6cbf3a, skin2: 0x4f9a2c, drop: [0.34, 0.3, 0.22] };
const SPIKES = () => toyGeo('dragon-spikes', g => {
  [[1.42, 0.12], [1.2, 0.15], [0.98, 0.13], [0.78, 0.1]].forEach(([y, h]) => { B(0.08, h, 0.05, 0xe8862e, -0.02, y, 0, g); B(0.05, h * 0.5, 0.04, 0xf2c335, -0.035, y + h, 0, g); });
});

/** Two wings on the back: hinge groups at the shoulder blades, one mesh each. */
export class BackWings extends FlairEffect {
  wings(geo, m, y = 1.3) {
    const body = this.onModel();
    this.body = body;
    this.pair = [1, -1].map(side => { const wg = new THREE.Group(); wg.position.set(-0.22 - backOut(this.model), y, side * 0.07); body.add(wg); fxMesh(geo(side), m, wg); return { wg, side }; });
    this.open = 1;
  }
  /** Spread angle a (radians back from flat-open), sizes. */
  pose(a, k, size = 1) {
    for (const w of this.pair) { w.wg.scale.setScalar(grow(this.S, k) * size); w.wg.rotation.y = -w.side * (a + (1 - back(this.open)) * 1.2); } // a = 0: spread flat to the sides
  }
  burst() { this.open = 0; }
}

// Cánh bướm: flutters a few beats, glides, flutters again; pollen sparkles drift off the tips
class ButterflyWingsEffect extends BackWings {
  constructor(ctx) {
    super(ctx);
    this.wings(BUTTERFLY, toyMat('bfly', 0x1c1006), 1.02); // the body of the wings on the upper back, the top lobe just over the shoulders
    this.pollen = this.shared('goldSpark', POOLS.goldSpark);
    this.next = 0;
  }
  update(dt, t, k) {
    this.open = Math.min(1, this.open + dt / 0.6);
    const sp = this.calm ? 4 : 9, glide = Math.sin(t * 0.9) > 0.55; // a glide now and then: wings held wide
    const a = glide ? 0.35 + 0.05 * Math.sin(t * 2) : 0.25 + 0.6 * Math.abs(Math.sin(t * sp));
    this.pose(a, k);
    if (t > this.next && k > 0.5) {
      this.next = t + (this.low ? 0.5 : 0.25);
      const h = this.model.heading || 0, side = Math.random() < 0.5 ? 1 : -1;
      this.pollen.emit(...this.at(-Math.cos(h) * 0.4 + Math.sin(h) * side * 0.55, 1.15 + Math.random() * 0.4, Math.sin(h) * 0.4 + Math.cos(h) * side * 0.55), { vy: -0.15, size: 0.035, life: 1.2, spin: 4, sway: 0.3 });
    }
  }
}
Flair.define('wingsButterfly', ButterflyWingsEffect);

// Cánh dơi: beats in sharp jerks (down fast, up slow); a baby bat flaps off the back now and then
class BatWingsEffect extends BackWings {
  constructor(ctx) {
    super(ctx);
    this.wings(side => MEMBRANE('bat', side, BAT), toyMat('bat', 0x1a1020), 1.08); // arm at 1.30 (the shoulders), panels down to the waist
    this.bats = this.shared('miniBat', POOL2.miniBat);
    this.next = 3;
  }
  update(dt, t, k) {
    this.open = Math.min(1, this.open + dt / 0.5);
    const ph = (t * (this.calm ? 0.8 : 1.4)) % 1, beat = ph < 0.25 ? ease(ph / 0.25) : 1 - ease((ph - 0.25) / 0.75);
    this.pose(0.15 + 0.75 * beat, k);
    if (!this.calm && t > this.next && k > 0.9) {
      this.next = t + 5 + Math.random() * 6;
      const h = this.model.heading || 0, a = h + Math.PI + (Math.random() - 0.5);
      this.bats.emit(...this.at(-Math.cos(h) * 0.3, 1.6, Math.sin(h) * 0.3), { vx: Math.cos(a) * 0.9, vy: 1.3, vz: -Math.sin(a) * 0.9, size: 1, life: 1.8, sway: 1.2, upright: true, shape: 'hold' });
    }
  }
}
Flair.define('wingsBat', BatWingsEffect);

// Cánh rồng con: small wings flapping eagerly, spikes down the back; hiccups a puff of smoke and embers
class DragonWingsEffect extends BackWings {
  constructor(ctx) {
    super(ctx);
    const m = toyMat('dragon', 0x0c1a06);
    this.wings(side => MEMBRANE('dragon', side, DRAGON), m, 1.12);
    this.spikes = fxMesh(SPIKES(), m, this.body); this.spikes.position.x = -0.18 - backOut(this.model);
    this.smoke = this.shared('smoke', POOL2.smoke); this.embers = this.shared('ember', POOL2.ember);
    this.next = 4; this.hic = 9;
  }
  update(dt, t, k) {
    this.open = Math.min(1, this.open + dt / 0.5);
    this.hic += dt;
    const hard = this.hic < 0.5 ? 1 : 0, sp = this.calm ? 3 : hard ? 18 : 7;
    this.pose(0.2 + (0.45 + 0.3 * hard) * Math.abs(Math.sin(t * sp)), k, 0.9);
    this.spikes.scale.setScalar(grow(this.S, k, 0.3));
    if (!this.calm && t > this.next && k > 0.9) { // "hức!": the little dragon hiccups
      this.next = t + 4 + Math.random() * 4; this.hic = 0;
      const h = this.model.heading || 0, fx = Math.cos(h), fz = -Math.sin(h);
      const at = this.at(fx * 0.35, 1.72 + (this.model.anchors ? this.model.anchors.headDy : 0), fz * 0.35);
      for (let i = 0; i < (this.low ? 3 : 5); i++) this.smoke.emit(at[0] + fx * i * 0.08, at[1] + i * 0.04, at[2] + fz * i * 0.08, { vx: fx * 0.6, vy: 0.5, vz: fz * 0.6, size: 0.22 + i * 0.05, life: 0.9, shape: 'pop' });
      for (let i = 0; i < (this.low ? 4 : 8); i++) { const a = Math.random() * TAU; this.embers.emit(...at, { vx: fx * 1.4 + Math.cos(a) * 0.5, vy: 0.6 + Math.random(), vz: fz * 1.4 + Math.sin(a) * 0.5, size: 0.035, life: 0.6, grav: 2, spin: 8, color: i % 2 ? 0xffb43a : 0xff6a2a }); }
    }
  }
}
Flair.define('wingsDragon', DragonWingsEffect);

/* ── Áo choàng siêu nhân ─────────────────────────────────────── */
const CAPE_N = 7, CAPE_SEG = 0.16;
const CAPE_GEO = new THREE.BoxGeometry(0.03, CAPE_SEG + 0.01, 0.62).translate(0, -CAPE_SEG / 2, 0); // a strip, hung from its top edge
const CLASP = () => toyGeo('cape-clasp', g => { for (const z of [0.25, -0.25]) { B(0.09, 0.09, 0.09, GOLD, 0, 0, z, g); B(0.05, 0.05, 0.05, 0xe0a81f, 0.03, 0.02, z, g); } });
const EMBLEM = starGeo(0.12, 0.05, 0.03);
class CapeEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const body = this.onModel();
    this.top = new THREE.Group(); this.top.position.set(-0.2 - backOut(this.model), 1.3, 0); body.add(this.top);
    this.strips = fxInstanced(CAPE_GEO, mat('cape.red', () => toonRed()), CAPE_N, this.top);
    fxMesh(CLASP(), toyMat('cape', 0x2a1a00), this.top).position.x = 0.04;
    this.emblem = fxMesh(EMBLEM, mat('cape.star', () => toonGold()), this.top);
    this.motion = new Motion(); this.lift = 0; this.unroll = 1;
  }
  update(dt, t, k) {
    const run = Math.min(1, this.motion.update(this.model.g.position, dt).speed / 4);
    this.lift += (run - this.lift) * Math.min(1, dt * 3);
    this.unroll = Math.min(1, this.unroll + dt / 0.5);
    const S = grow(this.S, k, 0.5), sp = this.calm ? 4 : 9;
    let x = 0, y = 0, ang = 0;
    for (let i = 0; i < CAPE_N; i++) {
      const u = i / (CAPE_N - 1);
      // standing: hangs, a gentle sway; running: streams back, waves running down it
      ang = (0.08 + this.lift * (0.6 + 0.35 * u)) + Math.sin(t * sp - i * 0.9) * (0.04 + 0.12 * this.lift) * u;
      const wide = 1 + 0.35 * u;
      _q.setFromEuler(_e.set(0, 0, -ang)); // tips the strip back (−x) round the z axis
      _m.compose(_p.set(x, y, 0), _q, _s.set(1, ease(this.unroll), wide));
      this.strips.setMatrixAt(i, _m);
      x -= Math.sin(ang) * CAPE_SEG * ease(this.unroll); y -= Math.cos(ang) * CAPE_SEG * ease(this.unroll);
      if (i === 1) { this.emblem.position.set(x - 0.025, y + 0.05, 0); this.emblem.rotation.set(0, -Math.PI / 2, ang); }
    }
    this.strips.instanceMatrix.needsUpdate = true;
    this.top.scale.setScalar(S);
  }
  burst() { this.unroll = 0; }
  dispose() { this.strips.dispose(); super.dispose(); }
}
const toonRed = () => kit.toonMat({ color: 0xc8322f, emissive: 0x2a0606 });
const toonGold = () => kit.toonMat({ color: GOLD, emissive: 0x4a3400 });
Flair.define('cape', CapeEffect);

/* ── Ba lô tên lửa ───────────────────────────────────────────── */
const JETPACK = () => toyGeo('jetpack', g => {
  for (const z of [0.13, -0.13]) {
    add(G.cyl(0.1, 0.1, 0.5, 8), 0xc8322f, 0, 0.25, z, g);           // the tank
    add(G.cone(0.1, 0.16, 8), 0xe0e3e6, 0, 0.58, z, g);              // its nose
    B(0.18, 0.05, 0.18, 0xf2c335, 0, 0.32, z, g);                    // a yellow band
    add(G.cyl(0.06, 0.09, 0.1, 8), 0x4a4a52, 0, -0.05, z, g);        // the nozzle
    B(0.02, 0.14, 0.12, 0x9aa3ab, -0.02, 0.02, z * 1.9, g);          // a fin
  }
  B(0.12, 0.34, 0.16, 0x6b7280, 0.04, 0.08, 0, g);                   // the frame between
  B(0.04, 0.05, 0.05, 0x5fd06a, -0.04, 0.4, 0, g);                   // a green "on" light
});
const FLAME = new THREE.ConeGeometry(0.075, 0.4, 6).rotateX(Math.PI).translate(0, -0.2, 0);
class JetpackEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const body = this.onModel();
    this.pack = new THREE.Group(); this.pack.position.set(-0.32 - backOut(this.model), 0.92, 0); body.add(this.pack);
    fxMesh(JETPACK(), toyMat('jetpack', 0x1a0c08), this.pack);
    this.flames = fxInstanced(FLAME, mat('jet.flame', () => glowMat(0xffa63a, 0.85)), 2, this.pack);
    this.cores = fxInstanced(FLAME, mat('jet.core', () => glowMat(0xffe7a0, 0.95)), 2, this.pack);
    this.smoke = this.shared('smoke', POOL2.smoke); this.soot = this.shared('soot', POOL2.soot); this.embers = this.shared('ember', POOL2.ember);
    this.motion = new Motion(); this.thrust = 0; this.next = 0; this.cough = 0; this.nextCough = 6 + Math.random() * 6;
  }
  update(dt, t, k) {
    const run = Math.min(1, this.motion.update(this.model.g.position, dt).speed / 3.5);
    this.thrust += (run - this.thrust) * Math.min(1, dt * 4);
    this.cough = Math.max(0, this.cough - dt);
    const off = this.cough > 0.15 && this.cough < 0.6; // the engine chokes
    if (!this.calm && t > this.nextCough && k > 0.9) {
      this.nextCough = t + 8 + Math.random() * 7; this.cough = 0.8;
      for (const z of [0.13, -0.13]) { const [x, y, zz] = this.worldOf(0, -0.15, z); for (let i = 0; i < (this.low ? 2 : 4); i++) this.soot.emit(x, y, zz, { vx: (Math.random() - 0.5) * 0.6, vy: 0.4 + i * 0.15, vz: (Math.random() - 0.5) * 0.6, size: 0.18 + i * 0.05, life: 1, shape: 'pop' }); }
    }
    const S = grow(this.S, k, 0.5);
    this.pack.scale.setScalar(S);
    const fl = off ? 0 : (0.35 + 0.9 * this.thrust) * (0.85 + 0.15 * Math.sin(t * 40));
    [this.flames, this.cores].forEach((im, j) => {
      for (let i = 0; i < 2; i++) { _m.compose(_p.set(0, -0.1, i ? -0.13 : 0.13), _q.identity(), _s.set(j ? 0.55 : 1, Math.max(0.001, fl * (j ? 0.6 : 1)), j ? 0.55 : 1)); im.setMatrixAt(i, _m); }
      im.instanceMatrix.needsUpdate = true;
    });
    if (t > this.next && k > 0.4 && !off) {
      this.next = t + (this.low ? 0.12 : 0.06) / (0.3 + this.thrust);
      const z = Math.random() < 0.5 ? 0.13 : -0.13, [x, y, zz] = this.worldOf(0, -0.15 - fl * 0.35, z);
      if (this.thrust > 0.25) this.smoke.emit(x, y, zz, { vy: -0.2, vx: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3, size: 0.16 + 0.12 * this.thrust, life: 0.9, shape: 'pop' });
      this.embers.emit(x, y, zz, { vy: -0.8, vx: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 0.6, size: 0.03, life: 0.35, grav: -1, color: Math.random() < 0.5 ? 0xffd23f : 0xff8a2a });
    }
  }
  worldOf(x, y, z) { this.pack.updateWorldMatrix(true, false); return this.pack.localToWorld(_v.set(x, y, z)).toArray(); }
  burst() { this.thrust = 1; }
  dispose() { this.flames.dispose(); this.cores.dispose(); super.dispose(); }
}
Flair.define('jetpack', JetpackEffect);

/* ── Đuôi cáo thần ───────────────────────────────────────────── */
// One tail from its root up along +y: a thin root swelling into a big fluffy teardrop, curving back (−x),
// a darker band on its back, a soft white tip that is one rounded lump (not fingers)
const TAIL = () => toyGeo('fox-tail', g => {
  [[0, 0.0, 0.09, 0.1, 0xc4622d], [-0.03, 0.08, 0.17, 0.12, 0xe8862e], [-0.07, 0.18, 0.26, 0.16, 0xe8862e], [-0.1, 0.32, 0.3, 0.16, 0xf09a3e], [-0.11, 0.46, 0.28, 0.12, 0xf09a3e]]
    .forEach(([x, y, w, h, c]) => B(w, h, w * 0.85, c, x, y, 0, g));
  B(0.06, 0.3, 0.2, 0xc4622d, -0.25, 0.22, 0, g);                    // the darker back of the tail
  B(0.26, 0.12, 0.24, 0xffffff, -0.11, 0.56, 0, g); B(0.18, 0.08, 0.16, 0xffffff, -0.1, 0.66, 0, g); // white tip
});
class FoxTailsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const body = this.onModel();
    this.base = new THREE.Group(); this.base.position.set(-0.2 - backOut(this.model) * 0.5, 0.72, 0); body.add(this.base);
    this.n = this.low ? 5 : 7;
    this.mesh = fxInstanced(TAIL(), toyMat('fox', 0x1c0e04), this.n, this.base);
    this.fire = this.shared('foxfire', POOL2.foxfire);
    this.spread = 1; this.next = 0;
  }
  /** Where tail i points: a fan behind, leaning back. */
  aim(i, t) {
    const c = this.n > 1 ? -1 + 2 * i / (this.n - 1) : 0, sw = (this.calm ? 0.06 : 0.14) * Math.sin(t * 1.8 + i * 0.9);
    return { roll: c * 0.85 * back(this.spread) + sw, pitch: -0.45 + 0.1 * Math.abs(c) + 0.06 * Math.sin(t * 1.3 + i) }; // a wide fan rising behind, leaning back
  }
  update(dt, t, k) {
    this.spread = Math.min(1, this.spread + dt / 0.7);
    const S = grow(this.S, k, 0.5) * 1.05;
    for (let i = 0; i < this.n; i++) {
      const a = this.aim(i, t);
      _q.setFromEuler(_e.set(a.roll, 0, -a.pitch, 'XZY'));
      _m.compose(_p.set(-(i % 2) * 0.02, 0, 0), _q, _s.set(S, S, S));
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (t > this.next && k > 0.5) { // fox-fire: a soft blue flame drifting up from a tip
      this.next = t + (this.low ? 0.7 : 0.35);
      const i = Math.floor(Math.random() * this.n), a = this.aim(i, t);
      _q.setFromEuler(_e.set(a.roll, 0, -a.pitch, 'XZY'));
      _v.set(-0.1, 0.72, 0).applyQuaternion(_q).multiplyScalar(S);
      this.base.updateWorldMatrix(true, false);
      const w = this.base.localToWorld(_v).toArray();
      this.fire.emit(...w, { vy: 0.45, size: 0.16, life: 1.1, shape: 'twinkle', sway: 0.2 });
    }
  }
  burst() { this.spread = 0; }
  dispose() { this.mesh.dispose(); super.dispose(); }
}
Flair.define('foxTails', FoxTailsEffect);

/* ── Mai rùa ─────────────────────────────────────────────────── */
// The shell from the back (x = 0 against the body, out along −x): rim, three domed layers, light plates
const SHELL = () => toyGeo('turtle-shell', g => {
  B(0.08, 0.72, 0.62, 0xd9c78a, -0.04, 0.0, 0, g);                   // the cream rim against the back
  B(0.1, 0.66, 0.56, 0x4f7a2a, -0.12, 0.03, 0, g);
  B(0.1, 0.54, 0.44, 0x5a8a34, -0.2, 0.09, 0, g);
  B(0.07, 0.36, 0.28, 0x6a9a3c, -0.27, 0.18, 0, g);
  for (const [y, z] of [[0.18, 0], [0.42, 0.13], [0.42, -0.13], [0.17, 0.2], [0.17, -0.2], [0.3, 0]]) B(0.03, 0.12, 0.12, 0x8fbf4a, -0.255 - (z === 0 ? 0.06 : 0), y, z, g); // the plates
});
const PEEKER = () => toyGeo('turtle-head', g => {
  B(0.16, 0.13, 0.15, 0x7aa84a, 0, 0, 0, g);
  B(0.1, 0.06, 0.12, 0x8fbf4a, 0.05, -0.02, 0, g);
  for (const z of [0.05, -0.05]) { B(0.03, 0.04, 0.03, 0x1d1d1d, 0.075, 0.07, z, g); B(0.02, 0.015, 0.015, 0xffffff, 0.085, 0.09, z + 0.008, g); }
  B(0.03, 0.015, 0.06, 0x3a2a20, 0.085, 0.015, 0, g);
});
class TurtleShellEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const body = this.onModel();
    this.shell = new THREE.Group(); this.shell.position.set(-0.18 - backOut(this.model), 0.72, 0); body.add(this.shell);
    const m = toyMat('turtle', 0x0e1606);
    fxMesh(SHELL(), m, this.shell);
    this.peek = new THREE.Group(); this.shell.add(this.peek);
    this.head = fxMesh(PEEKER(), m, this.peek);
    this.motion = new Motion(); this.still = 0; this.out = 0; this.drop = 1; this.look = 0;
  }
  update(dt, t, k) {
    const sp = this.motion.update(this.model.g.position, dt).speed;
    this.still = sp > 0.3 ? 0 : this.still + dt;
    const want = this.still > 2.5 && this.still % 9 < 6 ? 1 : 0; // peeks out a while, hides, peeks again
    this.out += ((want ? 1 : 0) - this.out) * Math.min(1, dt * (want ? 3 : 8));
    this.drop = Math.min(1, this.drop + dt / 0.5);
    this.look = Math.sin(t * (this.calm ? 0.6 : 1.4)) * 0.9;
    this.shell.scale.setScalar(grow(this.S, k, 0.5) * back(this.drop));
    this.shell.rotation.x = sp > 0.3 ? 0.06 * Math.sin(t * 9) : 0; // wobbles as they walk
    // the head pops out over the top of the shell, turned out to the back, looking left and right
    this.peek.position.set(-0.16 - 0.06 * this.out, 0.6 + 0.12 * this.out, 0);
    this.peek.rotation.set(0, Math.PI + this.look * this.out, 0);
    this.head.scale.setScalar(Math.max(0.001, this.out));
    this.head.visible = this.out > 0.02;
  }
  burst() { this.drop = 0; this.still = 2.5; }
}
Flair.define('turtleShell', TurtleShellEffect);
