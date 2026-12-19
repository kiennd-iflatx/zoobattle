/**
 * The effects of the Phong cách looks (game-data flair.items), one class each, registered with
 * Flair.define. Prototyped in the Phòng Thử Đồ lab (client/fx-lab.html). Layered like premium cosmetics:
 * one clear main shape, a quieter second layer, small twinkles; gentle motion. Toon boxes and low-poly
 * shapes, plus the soft style (canvas-drawn glow and sparkle sprites, the glow hull, the sheen shader).
 * Caching: shapes are made once per module; materials of the meshes once per look (shared by every
 * wearer: their glow pulses together); particles go into the scene's shared pools (flair-kit.js Stage),
 * one draw call per kind of particle however many characters wear the look. Fading in and out is by
 * size, so nothing per wearer needs its own material — but the body looks (viền, ánh kim), whose
 * shader takes per-wearer values.
 */
import * as THREE from 'three';
import { kit } from '../../engine/kit.js';
import { FlairEffect, Flair } from './flair.js';
import {
  TAU, GOLD, GOLD_D, CREAM, PINK, WHITE, glowMat, softMat, ease, back, voxels, starGeo, DIAMOND, QUAD, HEART,
  GLOW_TEX, SPARKLE_TEX, texMat, sparkleBurst, bodyMeshes, hullGeo, hullMat,
} from './flair-kit.js';

/* Shared shapes for this file (made once) */
const TORUS = new THREE.TorusGeometry(0.27, 0.04, 6, 22), TORUS_GLOW = new THREE.TorusGeometry(0.27, 0.1, 6, 22);
const RING_A = new THREE.RingGeometry(0.72, 0.78, 48).rotateX(-Math.PI / 2), RING_B = new THREE.RingGeometry(0.96, 0.99, 48).rotateX(-Math.PI / 2);
const GLYPH = voxels([
  ...Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return [Math.cos(a) * 0.87, 0, Math.sin(a) * 0.87, 0.1, 0.01, 0.1]; }),
  ...Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU; return [Math.cos(a) * 0.6, 0.01, Math.sin(a) * 0.6, 0.07, 0.02, 0.07]; }),
]);
const STAR = starGeo(0.15, 0.065, 0.05), STAR_GLOW = starGeo(0.24, 0.1, 0.01);
const NOTE = voxels([[0, 0, 0, 0.11, 0.08, 0.04], [0.045, 0.13, 0, 0.022, 0.24, 0.03], [0.08, 0.22, 0, 0.07, 0.03, 0.03]]);
const TWIN = voxels([[0, 0, 0, 0.1, 0.07, 0.04], [0.16, 0, 0, 0.1, 0.07, 0.04], [0.04, 0.12, 0, 0.02, 0.22, 0.03], [0.2, 0.12, 0, 0.02, 0.22, 0.03], [0.12, 0.23, 0, 0.18, 0.035, 0.03]]);
const FEATHER = voxels([[0, 0.45, 0, 0.022, 0.9, 0.17], [0, 0.93, 0, 0.022, 0.1, 0.11]]);
const BLADE = voxels([[0, 0.38, 0, 0.07, 0.62, 0.02], [0, 0.72, 0, 0.04, 0.08, 0.02]]), HILT = voxels([[0, 0.05, 0, 0.22, 0.04, 0.05], [0, -0.06, 0, 0.04, 0.18, 0.04], [0, -0.17, 0, 0.07, 0.05, 0.05]]), EDGE = voxels([[0, 0.4, 0, 0.14, 0.72, 0.03]]);
/** A petal: tapered at both ends, widest a little past the middle, cupped and curling up at the tip (6 vertices, 4 triangles). */
const PETAL = (() => {
  const v = [[0.005, 0, 0], [0.04, 0.004, 0.032], [0.04, 0.004, -0.032], [0.09, 0.014, 0.036], [0.09, 0.014, -0.036], [0.15, 0.036, 0]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
  g.computeVertexNormals();
  return g;
})();
const COIN = new THREE.CylinderGeometry(0.1, 0.1, 0.025, 10).rotateX(Math.PI / 2);
const FLY = voxels([[0, 0, 0, 0.06, 0.05, 0.08]]), FLY_WING = voxels([[0, 0.03, 0.03, 0.05, 0.01, 0.06], [0, 0.03, -0.03, 0.05, 0.01, 0.06]]);
const BUBBLE = new THREE.IcosahedronGeometry(1, 1);
const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const LEAF = new THREE.BoxGeometry(0.1, 0.01, 0.05);
const _o = new THREE.Object3D();
/** Materials made once per look and shared by every wearer (never freed: a handful for the session). */
const MATS = new Map();
const mat = (key, make) => { let m = MATS.get(key); if (!m) { m = make(); MATS.set(key, m); } return m; };
/**
 * A glow round a solid part, not over it: only the far side of the bigger glow shell is drawn, so where the part
 * stands in front of it the depth test hides it and the light shows only round the edges. Glow drawn over a
 * light part (white feathers, a pale blade) washed it out to one flat white shape.
 */
const haloMat = (color, opacity) => { const m = glowMat(color, opacity); m.side = THREE.BackSide; return m; };
/** Shared particle pools of the scene, by kind (box-looks.js reuses some). */
export const POOLS = {
  mote: () => ({ geo: QUAD, mat: texMat(GLOW_TEX, 0xffe7a0, 0.9), n: 400, opts: { billboard: true } }),
  goldSpark: () => ({ geo: DIAMOND, mat: glowMat(GOLD, 0.9), n: 300 }),
  creamTrail: () => ({ geo: DIAMOND, mat: glowMat(CREAM, 0.85), n: 600 }),
  iceTrail: () => ({ geo: DIAMOND, mat: glowMat(0xbfeaff, 0.8), n: 500 }),
  fireStar: () => ({ geo: DIAMOND, mat: glowMat(WHITE, 0.95), n: 500, opts: { colors: true } }),
  fireTrail: () => ({ geo: DIAMOND, mat: glowMat(0xffe9a0, 0.8), n: 200 }),
  fume: () => ({ geo: QUAD, mat: texMat(GLOW_TEX, 0x9bd04a, 0.5), n: 150, opts: { billboard: true } }),
  feather: () => ({ geo: LEAF, mat: softMat(0xfffaf0, 0.9), n: 80 }),
  sparkWhite: () => ({ geo: QUAD, mat: texMat(SPARKLE_TEX, 0xfff4d0), n: 300, opts: { billboard: true } }),
  sparkGold: () => ({ geo: QUAD, mat: texMat(SPARKLE_TEX, 0xffd060), n: 250, opts: { billboard: true } }),
  pinkSpark: () => ({ geo: DIAMOND, mat: glowMat(0xffb3c8, 0.9), n: 300 }),
  heartPink: () => ({ geo: HEART, mat: kit.toonMat({ color: PINK, emissive: 0x4a0a1c }), n: 150 }),
  heartRed: () => ({ geo: HEART, mat: kit.toonMat({ color: 0xe8404f, emissive: 0x400810 }), n: 80 }),
  bubble: () => ({ geo: BUBBLE, mat: softMat(WHITE, 0.35), n: 200, opts: { colors: true } }),
  bubbleShine: () => ({ geo: QUAD, mat: texMat(GLOW_TEX, WHITE, 0.9), n: 200, opts: { billboard: true } }),
};

/* ── Trên đầu ─────────────────────────────────────────────────── */

// Hào quang thánh: a golden halo over the head, a turning ground glyph, motes of light rising
class HaloEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const head = this.onModel(), feet = this.onGround();
    this.gold = mat('halo.gold', () => kit.toonMat({ color: GOLD, emissive: 0x6a4a00 }));
    this.glow = mat('halo.glow', () => glowMat(GOLD, 0.35));
    this.halo = new THREE.Group(); head.add(this.halo);
    const r = new THREE.Mesh(TORUS, this.gold); r.rotation.x = Math.PI / 2; this.halo.add(r);
    const rg = new THREE.Mesh(TORUS_GLOW, this.glow); rg.rotation.x = Math.PI / 2; this.halo.add(rg);
    this.gm = mat('halo.glyph', () => glowMat(GOLD, 0.5));
    this.glyph = new THREE.Group(); this.glyph.position.y = 0.05; feet.add(this.glyph);
    this.glyph.add(new THREE.Mesh(RING_A, this.gm), new THREE.Mesh(RING_B, this.gm));
    this.dashes = new THREE.Mesh(GLYPH, this.gm); this.glyph.add(this.dashes);
    this.motes = this.shared('mote', POOLS.mote);
    this.sparks = this.shared('goldSpark', POOLS.goldSpark);
    this.drop = 1; this.next = 0;
  }
  update(dt, t, k, camera) {
    this.drop = Math.min(1, this.drop + dt / 0.55);
    this.halo.position.y = 2.08 + 0.04 * Math.sin(t * 2) + (1 - back(this.drop)) * 1.4;
    this.halo.rotation.y = t * 0.8;
    this.halo.scale.setScalar(Math.max(0.001, k * (1 + (this.S - 1) * 0.5)));
    this.glow.opacity = 0.3 + 0.1 * Math.sin(t * 5);
    this.glyph.rotation.y = t * 0.35; this.dashes.rotation.y = -t * 0.8;
    this.glyph.scale.setScalar(Math.max(0.001, 0.6 + 0.4 * ease(this.drop)) * k);
    if (t > this.next && k > 0.2) {
      this.next = t + (this.low ? 0.16 : 0.09);
      const a = Math.random() * TAU, r = 0.6 + Math.random() * 0.35;
      this.motes.emit(...this.at(Math.cos(a) * r, 0.1, Math.sin(a) * r), { vy: 0.35 + Math.random() * 0.35, size: (0.1 + Math.random() * 0.08) * k, life: 1.8 + Math.random() * 0.8, shape: 'twinkle' });
    }
  }
  burst() { this.drop = 0; setTimeout(() => this.alive && sparkleBurst(this.sparks, ...this.at(0, 2.05, 0), 14, 1.2), 450); }
}
Flair.define('halo', HaloEffect);

// Nốt nhạc: voxel notes bouncing round the head to a beat
class NotesEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    const mats = [0x3f9be0, 0xe8503a, 0x6cc04a, 0x9a6bd6].map(c => mat('note.' + c, () => kit.toonMat({ color: c })));
    this.notes = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(i % 2 ? TWIN : NOTE, mats[i % 4]); g.add(m); return { m, ph: i / 6 * TAU }; });
    this.pop = 1;
  }
  update(dt, t, k) {
    this.pop = Math.min(1, this.pop + dt / 0.5);
    for (const n of this.notes) {
      const a = t * 0.9 + n.ph, beat = Math.abs(Math.sin(t * 5 + n.ph * 2));
      n.m.position.set(Math.cos(a) * 0.62, 1.55 + beat * 0.18 + 0.1 * Math.sin(n.ph * 3), Math.sin(a) * 0.62);
      n.m.rotation.set(0, -a + Math.PI / 2, Math.sin(t * 5 + n.ph) * 0.3);
      n.m.scale.setScalar(Math.max(0.001, this.S * k * back(this.pop) * (1 + beat * 0.12)));
    }
  }
  burst() { this.pop = 0; }
}
Flair.define('notes', NotesEffect);

// Pháo hoa mini: little rockets popping into stars over the head
class FireworksEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.stars = this.shared('fireStar', POOLS.fireStar);
    this.trail = this.shared('fireTrail', POOLS.fireTrail);
    const rm = mat('fireworks.rocket', () => glowMat(CREAM, 0.95));
    this.rockets = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(DIAMOND, rm); m.scale.set(0.04, 0.1, 0.04); m.visible = false; g.add(m); return { m, t: 9 }; });
    this.next = 0;
  }
  launch() {
    const r = this.rockets.find(q => q.t > 0.65);
    if (!r) return;
    const a = Math.random() * TAU, d = 0.5 + Math.random() * 0.5;
    Object.assign(r, { t: 0, x: Math.cos(a) * d, z: Math.sin(a) * d, top: 2.9 + Math.random() * 0.8, color: [0xffd23f, 0xf2668b, 0x5fd0ff, 0x8fe06a, 0xc79bff][Math.floor(Math.random() * 5)] });
    r.m.visible = true;
  }
  update(dt, t, k) {
    if (t > this.next && k > 0.3) { this.next = t + (this.low ? 1.3 : 0.8); this.launch(); }
    for (const r of this.rockets) {
      if (!r.m.visible) continue;
      r.t += dt;
      const u = Math.min(1, r.t / 0.6);
      r.m.position.set(r.x * (1 - u * 0.5), 0.3 + (r.top - 0.3) * ease(u), r.z * (1 - u * 0.5));
      this.trail.emit(...this.at(r.m.position.x, r.m.position.y, r.m.position.z), { size: 0.025, life: 0.3 });
      if (u >= 1) {
        r.m.visible = false;
        const n = this.low ? 12 : 20;
        for (let i = 0; i < n; i++) {
          const a = i / n * TAU, e = (Math.random() - 0.5) * 1.4, v = 1.4 + Math.random() * 0.3;
          this.stars.emit(...this.at(r.m.position.x, r.m.position.y, r.m.position.z), { vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.sin(a) * Math.cos(e) * v, size: 0.05, life: 0.9, grav: 1.2, color: r.color });
        }
      }
    }
  }
  burst() { this.launch(); setTimeout(() => this.alive && this.launch(), 150); }
}
Flair.define('fireworks', FireworksEffect);

// Ruồi bâu (bất ổn): flies buzzing round the head, a whiff of green
class FliesEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    const black = mat('flies.body', () => kit.toonMat({ color: 0x24262b })), wing = mat('flies.wing', () => softMat(0xdfe9f2, 0.6));
    this.flies = Array.from({ length: 4 }, (_, i) => { const f = new THREE.Group(); f.add(new THREE.Mesh(FLY, black), new THREE.Mesh(FLY_WING, wing)); g.add(f); return { f, ph: i * 1.7, sp: 2.5 + i * 0.7 }; });
    this.fumes = this.shared('fume', POOLS.fume);
    this.next = 0;
  }
  update(dt, t, k, camera) {
    for (const q of this.flies) {
      const a = t * q.sp + q.ph;
      q.f.position.set(Math.cos(a) * 0.45 + Math.sin(t * 7 + q.ph) * 0.08, 1.75 + Math.sin(t * 5 + q.ph) * 0.15, Math.sin(a * 1.3) * 0.45);
      q.f.rotation.y = -a; q.f.children[1].rotation.x = Math.sin(t * 60) * 0.4;
      q.f.scale.setScalar(Math.max(0.001, this.S * 1.3 * k));
    }
    if (t > this.next && k > 0.3) { this.next = t + (this.low ? 0.35 : 0.2); const a = Math.random() * TAU; this.fumes.emit(...this.at(Math.cos(a) * 0.35, 0.4 + Math.random() * 0.8, Math.sin(a) * 0.35), { vy: 0.35, size: 0.35 * k, life: 1.4, shape: 'pop' }); }
  }
}
Flair.define('flies', FliesEffect);

/* ── Sau lưng ─────────────────────────────────────────────────── */

// Cánh ánh sáng: wings of light feathers on the back, a slow beat, a feather drifting down now and then
class WingsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const body = this.onModel(), feet = this.onRoot();
    this.outer = mat('wings.outer', () => haloMat(0xffe9a8, 0.55)); const inner = mat('wings.inner', () => kit.toonMat({ color: 0xfff6ea }));
    this.wings = [1, -1].map(side => {
      const wg = new THREE.Group(); wg.position.set(-0.2, 1.15, side * 0.1); body.add(wg); // at the shoulder blades
      const fan = new THREE.Group(); wg.add(fan);
      [[0.55, 1.62], [0.8, 1.42], [0.95, 1.22], [0.85, 1.02], [0.62, 0.82], [0.42, 0.62]].forEach(([len, ang], i) => {
        const f = new THREE.Mesh(FEATHER, inner); f.scale.set(1, len, 1.1); f.rotation.set(side * ang, 0, 0.3); f.position.x = -i * 0.012; fan.add(f);
        const fi = new THREE.Mesh(FEATHER, this.outer); fi.scale.set(1.4, len * 1.06, 1.5); fi.rotation.copy(f.rotation); fi.position.x = f.position.x - 0.02; fan.add(fi);
      });
      return { wg, fan, side };
    });
    this.fall = this.shared('feather', POOLS.feather);
    this.open = 1; this.next = 1;
  }
  update(dt, t, k) {
    this.open = Math.min(1, this.open + dt / 0.6);
    const beat = 0.12 * Math.sin(t * 3.2);
    for (const w of this.wings) { w.fan.rotation.x = -w.side * (1 - back(this.open)) * 1.1 - w.side * beat; w.wg.scale.setScalar(Math.max(0.001, k * (1 + (this.S - 1) * 0.6))); }
    this.outer.opacity = 0.45 + 0.12 * Math.sin(t * 4);
    if (t > this.next && k > 0.5) {
      this.next = t + (this.low ? 1.4 : 0.8);
      const h = this.model.heading || 0, side = Math.random() < 0.5 ? 1 : -1;
      const bx = -Math.cos(h) * 0.35, bz = Math.sin(h) * 0.35;
      this.fall.emit(...this.at(bx + Math.sin(h) * side * 0.5, 1.6, bz + Math.cos(h) * side * 0.5), { vy: -0.35, size: 1, life: 2.2, spin: 2, sway: 0.4 });
    }
  }
  burst() { this.open = 0; }
}
Flair.define('wings', WingsEffect);

/* ── Quanh người ──────────────────────────────────────────────── */

// Kiếm bay: four light swords circling, blades leading, a fading trail
class SwordsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    const blade = mat('swords.blade', () => kit.toonMat({ color: 0xdfeaf2, emissive: 0x24384a })), hilt = mat('swords.hilt', () => kit.toonMat({ color: GOLD_D })), edge = mat('swords.edge', () => haloMat(0x9fe0ff, 0.45));
    this.swords = Array.from({ length: 4 }, (_, i) => { const s = new THREE.Group(); s.add(new THREE.Mesh(BLADE, blade), new THREE.Mesh(HILT, hilt), new THREE.Mesh(EDGE, edge)); g.add(s); return { s, ph: i / 4 * TAU }; });
    this.trail = this.shared('iceTrail', POOLS.iceTrail);
    this.rise = 1; this.next = 0;
  }
  update(dt, t, k) {
    this.rise = Math.min(1, this.rise + dt / 0.8);
    for (const sw of this.swords) {
      const a = t * 1.6 + sw.ph, R = 1.05 * ease(this.rise);
      sw.s.position.set(Math.cos(a) * R, 1.15 + 0.12 * Math.sin(t * 2.5 + sw.ph) + (1 - ease(this.rise)) * 1.5, Math.sin(a) * R);
      sw.s.rotation.set(0, -a, 0); sw.s.rotateX(-Math.PI / 2); sw.s.rotateY(Math.sin(t * 4 + sw.ph) * 0.15);
      sw.s.scale.setScalar(Math.max(0.001, this.S * k));
    }
    if (t > this.next && k > 0.3) { this.next = t + (this.low ? 0.07 : 0.035); for (const sw of this.swords) this.trail.emit(...this.at(sw.s.position.x, sw.s.position.y, sw.s.position.z), { size: 0.035, life: 0.35 }); }
  }
  burst() { this.rise = 0; }
}
Flair.define('swords', SwordsEffect);

// Vòng sao: five golden stars circling the chest, twinkling, a fine trail behind each
class StarsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    const gold = mat('stars.gold', () => kit.toonMat({ color: GOLD, emissive: 0x5a3c00 })); this.glow = mat('stars.glow', () => glowMat(GOLD, 0.3));
    this.stars = Array.from({ length: 5 }, (_, i) => { const s = new THREE.Group(); s.add(new THREE.Mesh(STAR, gold), new THREE.Mesh(STAR_GLOW, this.glow)); g.add(s); return { s, ph: i / 5 * TAU }; });
    this.trail = this.shared('creamTrail', POOLS.creamTrail);
    this.spread = 1; this.next = 0;
  }
  update(dt, t, k) {
    this.spread = Math.min(1, this.spread + dt / 0.7);
    const R = 0.82 * back(this.spread);
    for (const st of this.stars) {
      const a = t * 1.3 + st.ph + (1 - this.spread) * 4;
      st.s.position.set(Math.cos(a) * R, 1.15 + 0.22 * Math.sin(t * 2 + st.ph * 2), Math.sin(a) * R);
      st.s.rotation.y = -a + t * 3;
      st.s.scale.setScalar(Math.max(0.001, this.S * k * (0.9 + 0.15 * Math.sin(t * 9 + st.ph * 3))));
    }
    if (t > this.next && k > 0.2) { this.next = t + (this.low ? 0.08 : 0.04); for (const st of this.stars) this.trail.emit(...this.at(st.s.position.x, st.s.position.y, st.s.position.z), { size: 0.03, life: 0.45 }); }
  }
  burst() { this.spread = 0; }
}
Flair.define('stars', StarsEffect);

// Lấp lánh: lens-flare sparkles popping round the body, soft motes drifting up
class SparkleEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    this.white = this.shared('sparkWhite', POOLS.sparkWhite);
    this.gold = this.shared('sparkGold', POOLS.sparkGold);
    this.motes = this.shared('mote', POOLS.mote);
    this.next = 0; this.nextM = 0;
  }
  spark(big) {
    const a = Math.random() * TAU, r = 0.3 + Math.random() * 0.35, y = 0.2 + Math.random() * 1.8;
    (Math.random() < 0.6 ? this.white : this.gold).emit(...this.at(Math.cos(a) * r, y, Math.sin(a) * r), { size: (big ? 0.55 : 0.32) + Math.random() * 0.25, life: 0.45 + Math.random() * 0.3, shape: 'twinkle', spin: 1 });
  }
  update(dt, t, k) {
    if (t > this.next && k > 0.2) { this.next = t + (this.low ? 0.12 : 0.07) / k; this.spark(false); }
    if (t > this.nextM && k > 0.2) { this.nextM = t + (this.low ? 0.15 : 0.08); const a = Math.random() * TAU, r = 0.35 + Math.random() * 0.45; this.motes.emit(...this.at(Math.cos(a) * r, 0.1 + Math.random() * 0.6, Math.sin(a) * r), { vy: 0.4 + Math.random() * 0.4, size: 0.12 + Math.random() * 0.12, life: 1.4 + Math.random(), shape: 'twinkle' }); }
  }
  burst() { for (let i = 0; i < 12; i++) setTimeout(() => this.alive && this.spark(true), i * 35); }
}
Flair.define('softSparkle', SparkleEffect);

// Trái tim bay: little voxel hearts floating up, swaying, popping into sparkles
class HeartsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    this.sp = this.shared('pinkSpark', POOLS.pinkSpark);
    this.pop = (x, y, z) => sparkleBurst(this.sp, x, y, z, 5, 0.8); // world coordinates already
    this.pink = this.shared('heartPink', POOLS.heartPink);
    this.red = this.shared('heartRed', POOLS.heartRed);
    this.next = 0;
  }
  heart() {
    const a = Math.random() * TAU, r = 0.45 + Math.random() * 0.45;
    (Math.random() < 0.7 ? this.pink : this.red).emit(...this.at(Math.cos(a) * r, 0.4 + Math.random() * 0.8, Math.sin(a) * r), { vy: 0.75, size: 0.8 + Math.random() * 0.5, life: 1.6 + Math.random() * 0.7, shape: 'pop', sway: 0.3, upright: true, onDeath: this.pop });
  }
  update(dt, t, k) {
    if (t > this.next && k > 0.2) { this.next = t + (this.low ? 0.45 : 0.28); this.heart(); }
  }
  burst() { for (let i = 0; i < 6; i++) setTimeout(() => this.alive && this.heart(), i * 60); }
}
Flair.define('hearts', HeartsEffect);

// Bong bóng: soap bubbles rising and swaying, pastel tints
class BubblesEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    this.bubbles = this.shared('bubble', POOLS.bubble);
    this.shine = this.shared('bubbleShine', POOLS.bubbleShine);
    this.next = 0;
  }
  bubble() {
    const a = Math.random() * TAU, r = 0.4 + Math.random() * 0.5, s = 0.09 + Math.random() * 0.09, life = 1.8 + Math.random();
    const c = [0xffb3c8, 0xb3e5ff, 0xd4b3ff, 0xfff0a0, 0xb3ffd0][Math.floor(Math.random() * 5)];
    const o = { vy: 1.2, size: s, life, shape: 'pop', sway: 0.25, upright: true };
    const p = this.bubbles.emit(...this.at(Math.cos(a) * r, 0.3, Math.sin(a) * r), { ...o, color: c });
    this.shine.emit(p.x - s * 0.35, p.y + s * 0.4, p.z, { ...o, size: s * 0.6, ph: p.ph }); // sways with it
  }
  update(dt, t, k) {
    if (t > this.next && k > 0.2) { this.next = t + (this.low ? 0.4 : 0.22); this.bubble(); }
  }
  burst() { for (let i = 0; i < 7; i++) setTimeout(() => this.alive && this.bubble(), i * 50); }
}
Flair.define('bubbles', BubblesEffect);

// Lốc cánh hoa: petals spiralling up round the body (one instanced mesh, coloured per petal)
class PetalsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    const n = this.low ? 18 : 34;
    this.mesh = new THREE.InstancedMesh(PETAL, mat('petalsShaped', () => { const m = kit.toonMat({ color: WHITE, flatShading: false, emissive: 0x4a3a40 }); m.side = THREE.DoubleSide; return m; }), n);
    this.mesh.frustumCulled = false; g.add(this.mesh);
    const cols = [0xf7a8c4, 0xffffff, 0xffd3e0, 0xffe9a0].map(c => new THREE.Color(c));
    this.petals = Array.from({ length: n }, (_, i) => { this.mesh.setColorAt(i, cols[i % 4]); return { u: i / n, a0: Math.random() * TAU, sp: 0.28 + Math.random() * 0.12, tumble: Math.random() * 6 }; });
    this.blowT = 9;
  }
  update(dt, t, k) {
    this.blowT += dt;
    const blow = Math.max(0, 1 - this.blowT / 0.7);
    this.petals.forEach((p, i) => {
      p.u = (p.u + p.sp * dt) % 1;
      const a = p.a0 + p.u * TAU * 2.2 + t * 1.6, r = (0.95 - 0.45 * p.u) * (1 + blow * 1.2);
      _o.position.set(Math.cos(a) * r, p.u * 2.5 + this.dropY, Math.sin(a) * r);
      const fl = this.calm ? 0.5 : 1; // flutter: each petal flips over and rocks as it swirls
      _o.rotation.set(Math.sin(t * 2.6 * fl + p.tumble) * 1.2, a + Math.sin(t * 1.7 * fl + p.tumble * 2) * 0.5, t * 1.4 * fl + p.tumble);
      _o.scale.setScalar(Math.max(0.001, this.S * k * 1.25 * Math.min(1, p.u * 8) * Math.min(1, (1 - p.u) * 6)));
      _o.updateMatrix(); this.mesh.setMatrixAt(i, _o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  burst() { this.blowT = 0; }
  dispose() { this.mesh.dispose(); super.dispose(); }
}
Flair.define('petals', PetalsEffect);

// Mưa tiền: gold coins raining down, bouncing, spinning (one instanced mesh)
class CoinsEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    const n = this.low ? 10 : 20;
    this.mesh = new THREE.InstancedMesh(COIN, mat('coins', () => kit.toonMat({ color: GOLD, emissive: 0x5a3c00 })), n);
    this.mesh.frustumCulled = false; g.add(this.mesh);
    this.coins = Array.from({ length: n }, () => ({ age: 9, y: 0, vy: 0, bounced: 0 }));
    this.next = 0;
  }
  drop() {
    const c = this.coins.find(q => q.age > 1.6);
    if (!c) return;
    const a = Math.random() * TAU, r = Math.random() * 1.3;
    Object.assign(c, { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 3 + Math.random(), vy: 0, bounced: 0, age: 0, spin: 6 + Math.random() * 6, rx: 0, ry: 0 });
  }
  update(dt, t, k) {
    if (t > this.next && k > 0.3) { this.next = t + (this.low ? 0.16 : 0.08); this.drop(); }
    this.coins.forEach((c, i) => {
      if (c.age > 1.6) { _o.scale.setScalar(0); _o.updateMatrix(); this.mesh.setMatrixAt(i, _o.matrix); return; }
      c.age += dt; c.vy -= 9 * dt; c.y += c.vy * dt;
      if (c.y < 0.06) { c.y = 0.06; c.vy = c.bounced++ < 1 ? -c.vy * 0.45 : 0; }
      c.ry += c.spin * dt; c.rx = c.bounced > 1 ? Math.PI / 2 : c.rx + c.spin * 0.5 * dt;
      _o.position.set(c.x, c.y + this.dropY, c.z); _o.rotation.set(c.rx, c.ry, 0); _o.scale.setScalar(Math.max(0.001, this.S * k)); _o.updateMatrix();
      this.mesh.setMatrixAt(i, _o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  burst() { for (let i = 0; i < 10; i++) setTimeout(() => this.alive && this.drop(), i * 25); }
  dispose() { this.mesh.dispose(); super.dispose(); }
}
Flair.define('coins', CoinsEffect);

/* ── Viền người (the soft style on the body itself) ───────────── */

/** Hangs extra meshes on each body mesh; rebuilds them when the body is rebuilt (clothes changed). */
class BodyEffect extends FlairEffect {
  constructor(ctx) { super(ctx); this.hung = []; this.sig = ''; this.check = 0; this.hang(); }
  signature() { return bodyMeshes(this.model).map(m => m.id).join(','); }
  hang() {
    this.unhang();
    this.sig = this.signature();
    for (const m of bodyMeshes(this.model)) for (const x of this.meshesFor(m)) { x.userData.fx = true; m.add(x); this.hung.push(x); }
  }
  unhang() { this.hung.forEach(x => x.parent && x.parent.remove(x)); this.hung = []; }
  meshesFor(/* mesh */) { return []; }
  update(dt) { this.check -= dt; if (this.check <= 0) { this.check = 0.5; if (this.signature() !== this.sig) this.hang(); } }
  dispose() { this.unhang(); super.dispose(); }
}

// Viền sáng vàng: the body glows along its outline, breathing
class RimEffect extends BodyEffect {
  mats() { if (!this.inner) { this.inner = this.keep(hullMat(0xffc93a, 0.03 * this.S, 0.55)); this.outer = this.keep(hullMat(0xffc93a, 0.075 * this.S, 0.22)); } }
  meshesFor(m) {
    this.mats();
    const g = hullGeo(m.geometry);
    return (this.low ? [this.inner] : [this.inner, this.outer]).map(mat => { const h = new THREE.Mesh(g, mat); h.renderOrder = 2; return h; });
  }
  update(dt, t, k) {
    super.update(dt);
    this.mats();
    const b = 0.75 + 0.25 * Math.sin(t * 3);
    this.inner.opacity = 0.55 * k * b; this.outer.opacity = 0.24 * k * b;
    this.outer.userData.push.value = (0.07 + 0.015 * Math.sin(t * 3)) * this.S;
  }
}
Flair.define('rim', RimEffect);

// Viền cầu vồng: the outline glow cycling through the rainbow
class RimRainbowEffect extends RimEffect {
  constructor(ctx) { super(ctx); this.c = new THREE.Color(); }
  update(dt, t, k) {
    super.update(dt, t, k);
    this.c.setHSL((t * 0.25) % 1, 0.85, 0.6); this.inner.color.copy(this.c);
    this.c.offsetHSL(0.12, 0, 0); this.outer.color.copy(this.c);
    this.inner.opacity = 0.6 * k; this.outer.opacity = 0.26 * k;
  }
}
Flair.define('rimRainbow', RimRainbowEffect);

// Ánh kim lướt: a band of light sweeping up the clothes like silk catching the sun
class SheenEffect extends BodyEffect {
  meshesFor(m) {
    this.makeMat();
    // A pixel-skinned body (person-skin.js) has see-through pixels: the band skips them like the body does
    const cut = !!(m.material.map && m.material.alphaTest && m.geometry.attributes.uv);
    const s = new THREE.Mesh(m.geometry, cut ? this.cutMat(m.material.map) : this.mat); s.renderOrder = 3;
    return [s];
  }
  cutMat(map) {
    if (!this.cut) {
      this.cut = this.keep(this.mat.clone());
      this.cut.uniforms = this.mat.uniforms; // one set of uniforms drives both
      this.cut.uniforms.uMap = { value: map };
      this.cut.defines = { CUT: 1 };
    }
    return this.cut;
  }
  makeMat() {
    if (!this.mat) {
      this.mat = this.keep(new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uK: { value: 1 }, uBase: { value: 0 }, uColor: { value: new THREE.Color(0xfff1c0) }, uMap: { value: null } },
        vertexShader: `varying vec3 vW;
          #ifdef CUT
          varying vec2 vUv;
          #endif
          void main() {
            #ifdef CUT
            vUv = uv;
            #endif
            vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float uTime; uniform float uK; uniform float uBase; uniform vec3 uColor; varying vec3 vW;
          #ifdef CUT
          uniform sampler2D uMap; varying vec2 vUv;
          #endif
          void main() {
            #ifdef CUT
            if (texture2D(uMap, vUv).a < 0.5) discard;
            #endif
            float p = (vW.y - uBase) + (vW.x + vW.z) * 0.25;
            float c = mod(uTime * 1.25, 3.4) - 0.7;
            float b = 1.0 - smoothstep(0.0, 0.16, abs(p - c));
            b += 0.35 * (1.0 - smoothstep(0.0, 0.05, abs(p - c - 0.24)));
            gl_FragColor = vec4(uColor * b * uK, b * uK);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        userData: { nodeLook: 'flairSheen' }, // its WebGPU twin: engine/gpu/shader-looks.js
      }));
    }
  }
  update(dt, t, k) {
    super.update(dt);
    this.makeMat();
    this.mat.uniforms.uTime.value = t; this.mat.uniforms.uK.value = k; this.mat.uniforms.uBase.value = this.model.g.position.y;
  }
}
Flair.define('sheen', SheenEffect);

/* ── Dưới chân ────────────────────────────────────────────────── */

// Quầng sáng: a soft pool of light on the ground, breathing, a ring of little sparkles turning in it
class GroundGlowEffect extends FlairEffect {
  constructor(ctx) {
    super(ctx);
    const g = this.onRoot();
    this.mat = this.keep(new THREE.MeshBasicMaterial({ map: GLOW_TEX, color: 0xffcf4a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.disc = new THREE.Mesh(PLANE, this.mat); this.disc.position.y = 0.08; g.add(this.disc);
    this.ring = new THREE.Group(); g.add(this.ring);
    const sm = mat('ground.sparkle', () => texMat(SPARKLE_TEX, 0xfff0c0, 0.9));
    this.dots = Array.from({ length: 8 }, (_, i) => { const s = new THREE.Mesh(QUAD, sm); const a = i / 8 * TAU; s.position.set(Math.cos(a) * 0.9, 0.15, Math.sin(a) * 0.9); this.ring.add(s); return { s, ph: i }; });
    this.grow = 1;
  }
  update(dt, t, k, camera) {
    this.grow = Math.min(1, this.grow + dt / 0.5);
    this.disc.scale.setScalar(Math.max(0.001, (2.2 + 0.25 * Math.sin(t * 2.5)) * this.S * k * ease(this.grow)));
    this.mat.opacity = 0.7 * k;
    this.ring.rotation.y = t * 0.6;
    for (const d of this.dots) { d.s.scale.setScalar(Math.max(0.001, this.S * k * (0.18 + 0.12 * Math.sin(t * 6 + d.ph)))); if (camera) d.s.quaternion.copy(camera.quaternion); }
  }
  burst() { this.grow = 0; }
}
Flair.define('groundGlow', GroundGlowEffect);
