/**
 * Skill lab effects kit: soft additive / normal sprites (one InstancedMesh per sprite kind), camera-facing ribbons (trails,
 * blades, vines, lightning), ground decals and one temporary light. Built-in materials only (MeshBasic, vertex / instance
 * colour), so the classic and the WebGPU renderer draw them the same and no shader twin is needed.
 * Quality: High all, Medium about half the pieces and no light / decals / second glow layers, Low nothing (the page skips the calls).
 */
import * as THREE from 'three';
import { sprites } from './sprites.js';

const LAYERS = {
  glow: { tex: 'glow', add: true, cap: 360, lift: true },
  flameA: { tex: 'flameA', add: true, cap: 150, lift: true },
  flameB: { tex: 'flameB', add: true, cap: 150, lift: true },
  smoke: { tex: 'smoke', add: false, cap: 150, depth: false, lift: true },
  spark: { tex: 'spark', add: true, cap: 420, stretch: true },
  ring: { tex: 'ring', add: true, cap: 64, lift: true },
  leaf: { tex: 'leaf', add: false, cap: 130, depth: true },
  bubble: { tex: 'bubble', add: true, cap: 90 },
  rock: { tex: 'rock', add: false, cap: 90, depth: true },
  slash: { tex: 'slash', add: true, cap: 24, lift: true },
  rays: { tex: 'rays', add: true, cap: 24, lift: true },
  glyph: { tex: 'glyph', add: true, cap: 6 },
};
const lerp = (a, b, k) => a + (b - a) * k;
const hexCol = h => new THREE.Color(h);

const _right = new THREE.Vector3(), _up = new THREE.Vector3(), _fwd = new THREE.Vector3(), _c = new THREE.Color();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t = new THREE.Vector3();

function ramp(cols, u, out) {
  if (cols.length === 1) return out.copy(cols[0]);
  const f = Math.min(0.9999, u) * (cols.length - 1), i = Math.floor(f);
  return out.copy(cols[i]).lerp(cols[i + 1], f - i);
}

export class VFX {
  /** @param {THREE.Scene} scene @param {THREE.Camera} camera */
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera;
    this.root = new THREE.Group(); this.root.name = 'skill-lab-vfx';
    scene.add(this.root);
    this.quality = 'high';
    this.layers = {};
    const T = sprites();
    const geo = new THREE.PlaneGeometry(1, 1);
    for (const [name, L] of Object.entries(LAYERS)) {
      const mat = new THREE.MeshBasicMaterial({
        map: T[L.tex], transparent: true, depthWrite: !!L.depth, side: THREE.DoubleSide, fog: false,
        blending: L.add ? THREE.AdditiveBlending : THREE.NormalBlending, alphaTest: L.depth ? 0.45 : 0,
      });
      const mesh = new THREE.InstancedMesh(geo, mat, L.cap);
      mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = L.add ? 20 : 18;
      mesh.setColorAt(0, _c.set(1, 1, 1));
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.root.add(mesh);
      this.layers[name] = { ...L, mesh, parts: [] };
    }
    this.fr = { x: 0, z: 0, dx: 1, dz: 0, k: 1, on: false };
    this.ribbons = [new RibbonSet(this.root, T.band, true, 28, 28, 22, this.fr), new RibbonSet(this.root, T.vine, false, 10, 28, 19, this.fr)];
    this.decals = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: T.blot, transparent: true, depthWrite: false, fog: false, opacity: 0 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4; m.position.y = 0.025;
      this.root.add(m);
      this.decals.push({ mesh: m, age: 0, life: 0, size: 1, add: false, free: true });
    }
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: T.cracks, transparent: true, depthWrite: false, fog: false, opacity: 0, blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 5; m.position.y = 0.04;
      this.root.add(m);
      this.decals.push({ mesh: m, age: 0, life: 0, size: 1, add: true, free: true, grow: 0 });
    }
    // the light exists from the start (intensity 0): a changing light count would recompile every material
    this.light = new THREE.PointLight(0xffffff, 0, 10, 1.5);
    this.light.position.set(0, 1.5, 0);
    this.root.add(this.light);
    this.flashes = [];
    this.timers = [];
    this.time = 0;
  }
  setQuality(q) { this.quality = q; }
  /**
   * The effects are written on a board where the attacker stands at the origin and the foe at +x (the lab's board). `setFrame`
   * lays that board on another: origin (x, z), +x along (dx, dz), every length times `k` (the duel table). No arguments: as it was.
   */
  setFrame(x = 0, z = 0, dx = 1, dz = 0, k = 1) { const l = Math.hypot(dx, dz) || 1; Object.assign(this.fr, { x, z, dx: dx / l, dz: dz / l, k, on: !(x === 0 && z === 0 && dx === 1 && dz === 0 && k === 1) }); }
  /** Local (board) to world. */
  wx(x, z) { const f = this.fr; return f.on ? f.x + f.k * (x * f.dx - z * f.dz) : x; }
  wz(x, z) { const f = this.fr; return f.on ? f.z + f.k * (x * f.dz + z * f.dx) : z; }
  /** Back: a world spot as the board sees it. */
  lx(x, z) { const f = this.fr; return f.on ? ((x - f.x) * f.dx + (z - f.z) * f.dz) / f.k : x; }
  lz(x, z) { const f = this.fr; return f.on ? (-(x - f.x) * f.dz + (z - f.z) * f.dx) / f.k : z; }
  /** Draw every material once, with nothing visible, so the first real use never compiles a shader or uploads a sprite in a frame. */
  warm(render) {
    const saved = [];
    const all = [...Object.values(this.layers).map(L => L.mesh), ...this.ribbons.map(r => r.mesh), ...this.decals.map(d => d.mesh)];
    for (const m of all) { saved.push([m, m.visible, m.count]); m.visible = true; if (m.isInstancedMesh) { m.count = 1; m.instanceMatrix.array.fill(0); m.instanceMatrix.needsUpdate = true; } }
    const i = this.light.intensity;
    this.light.intensity = 0.001;
    render();
    this.light.intensity = i;
    for (const [m, v, c] of saved) { m.visible = !!v; if (m.isInstancedMesh) m.count = c; }
  }
  /**
   * Pieces to make for `n` at the current quality: Medium about 35 %, but the landing's own (`vital`) keeps 60 % (the blow is what
   * is looked at; the ambient trails and streams pay the saving). Low none.
   */
  n(n, vital = false) { return this.quality === 'high' ? n : this.quality === 'medium' ? Math.max(1, Math.round(n * (vital ? 0.6 : 0.35))) : 0; }
  get hi() { return this.quality === 'high'; }
  get on() { return this.quality !== 'low'; }

  /**
   * One sprite. o: x y z, vx vy vz, drag (1/s), grav, life (s), s0 s1 (size), rot spin, col (hex or [hex...] over life),
   * fi (fade-in share), hold (share before fading out), stretch (spark length factor), flat (lies on the ground),
   * delay (s), swirl (curl amp, freq), bounce (rocks), floor (stops at y = 0).
   */
  emit(name, o) {
    const L = this.layers[name];
    if (!L || L.parts.length >= (this.quality === 'medium' ? L.cap * 0.5 : L.cap)) return; // (Medium: half the pool, so the overdraw has a ceiling)
    const cols = (Array.isArray(o.col) ? o.col : [o.col ?? 0xffffff]).map(hexCol);
    const f = this.fr, k = f.k, vx = o.vx || 0, vz = o.vz || 0;
    L.parts.push({
      x: this.wx(o.x || 0, o.z || 0), y: (o.y || 0) * k, z: this.wz(o.x || 0, o.z || 0),
      vx: f.on ? k * (vx * f.dx - vz * f.dz) : vx, vy: (o.vy || 0) * k, vz: f.on ? k * (vx * f.dz + vz * f.dx) : vz,
      drag: o.drag || 0, grav: (o.grav || 0) * k, age: -(o.delay || 0), life: o.life || 0.6,
      s0: (o.s0 ?? 0.4) * k, s1: (o.s1 ?? o.s0 ?? 0.4) * k, rot: o.rot || 0, spin: o.spin || 0, cols,
      fi: o.fi ?? 0.12, hold: o.hold ?? 0.3, stretch: o.stretch || 0, flat: !!o.flat,
      swirl: o.swirl || 0, sf: o.sf || 6, ph: Math.random() * 6.28, bounce: o.bounce || 0, floor: !!o.floor, rest: false,
      gain: o.gain ?? 1,
    });
  }
  /** Rings, pulses etc. as sugar over emit. */
  ring(x, z, o = {}) {
    this.emit('ring', { x, y: o.y ?? 0.06, z, flat: !o.upright, s0: o.from ?? 0.3, s1: o.to ?? 3, life: o.life ?? 0.5, col: o.col ?? 0xffffff, fi: 0.04, hold: 0.1, delay: o.delay, rot: o.rot });
  }

  decal(kind, x, z, size, col, life, o = {}) {
    if (!this.hi) return;
    const D = this.decals.find(d => d.free && d.add === (kind === 'cracks'));
    if (!D) return;
    D.free = false; D.age = -(o.delay || 0); D.life = life; D.size = size; D.grow = o.grow ?? 0.35; D.max = o.max ?? (kind === 'cracks' ? 1 : 0.9);
    D.size *= this.fr.k;
    D.mesh.position.x = this.wx(x, z); D.mesh.position.z = this.wz(x, z); D.mesh.rotation.z = o.rot ?? Math.random() * 6.28;
    D.mesh.material.color.set(col);
    D.mesh.visible = false;
  }
  /** A flash of light of the element's colour over the board. */
  flash(col, power, life, x = 0, y = 1.4, z = 0) {
    if (!this.hi) return;
    this.flashes.push({ col, power, life, age: 0, x: this.wx(x, z), y: y * this.fr.k, z: this.wz(x, z) });
  }
  ribbon(spec) {
    if (!this.on) return;
    const set = spec.solid ? this.ribbons[1] : this.ribbons[0];
    set.add(spec);
  }
  /** A jagged bolt from a to b (THREE.Vector3-like), re-struck a few times, with a hot white core. */
  bolt(a, b, o = {}) {
    if (!this.on) return;
    const n = o.n ?? 9, jag = o.jag ?? 0.35, life = o.life ?? 0.28, col = hexCol(o.col ?? 0x9fd8ff), w = o.w ?? 0.2;
    const pts = [];
    const strike = () => {
      pts.length = 0;
      for (let i = 0; i <= n; i++) {
        const u = i / n, e = i === 0 || i === n ? 0 : 1;
        pts.push([
          lerp(a.x, b.x, u) + (Math.random() - 0.5) * jag * e, lerp(a.y, b.y, u) + (Math.random() - 0.5) * jag * e + Math.sin(u * Math.PI) * (o.arc ?? 0),
          lerp(a.z, b.z, u) + (Math.random() - 0.5) * jag * e,
        ]);
      }
    };
    strike();
    let last = 0;
    const path = (u, age, out) => {
      if (age - last > 0.045) { last = age; strike(); }
      const f = u * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
      out.set(lerp(pts[i][0], pts[i + 1][0], k), lerp(pts[i][1], pts[i + 1][1], k), lerp(pts[i][2], pts[i + 1][2], k));
    };
    const fade = age => Math.max(0, 1 - age / life) * (0.75 + 0.25 * Math.sin(age * 90));
    this.ribbon({
      life, seg: n * 2, delay: o.delay, path, width: (u, age) => w * (0.55 + 0.45 * Math.sin(u * Math.PI)) * Math.min(1, 1.6 - age / life),
      col: (u, age, out) => out.copy(col).multiplyScalar(fade(age) * 0.9),
    });
    this.ribbon({
      life, seg: n * 2, delay: o.delay, path, width: (u, age) => w * 0.34 * Math.sin(u * Math.PI * 0.9 + 0.15),
      col: (u, age, out) => out.setRGB(1, 1, 1).multiplyScalar(fade(age)),
    });
  }

  /** Run `fn` after `sec` of effect time (it stops with clear()). */
  later(sec, fn) { this.timers.push({ at: this.time + sec, fn }); }
  update(dt) {
    this.time += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i].at <= this.time) { const f = this.timers[i].fn; this.timers.splice(i, 1); try { f(); } catch (e) { console.error(e); } }
    this.camera.updateMatrixWorld();
    const e = this.camera.matrixWorld.elements;
    _right.set(e[0], e[1], e[2]); _up.set(e[4], e[5], e[6]); _fwd.set(e[8], e[9], e[10]);
    for (const L of Object.values(this.layers)) this._layer(L, dt);
    for (const r of this.ribbons) r.update(dt, this.camera);
    for (const D of this.decals) {
      if (D.free) continue;
      D.age += dt;
      if (D.age < 0) continue;
      const u = D.age / D.life;
      if (u >= 1) { D.free = true; D.mesh.visible = false; D.mesh.material.opacity = 0; continue; }
      D.mesh.visible = true;
      const g = 1 - Math.pow(1 - Math.min(1, D.age / D.grow), 3);
      D.mesh.scale.setScalar(D.size * (0.4 + 0.6 * g));
      D.mesh.material.opacity = D.max * Math.min(1, D.age / 0.06) * (D.add ? Math.max(0, 1 - u * 1.5) : (u < 0.5 ? 1 : 1 - (u - 0.5) * 2));
    }
    // light
    let I = 0, R = 0, G = 0, B = 0, X = 0, Y = 1.4, Z = 0, W = 0;
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const F = this.flashes[i];
      F.age += dt;
      if (F.age >= F.life) { this.flashes.splice(i, 1); continue; }
      const u = F.age / F.life, v = F.power * (u < 0.08 ? u / 0.08 : Math.pow(1 - (u - 0.08) / 0.92, 2));
      _c.set(F.col);
      R += _c.r * v; G += _c.g * v; B += _c.b * v; I += v; X += F.x * v; Y += (F.y - 1.4) * v; Z += F.z * v; W += v;
    }
    this.light.intensity = I * 0.5;
    if (I > 0) {
      const m = Math.max(R, G, B, 1e-4);
      this.light.color.setRGB(R / m, G / m, B / m);
      this.light.position.set(X / W, 1.6, Z / W);
    }
  }
  _layer(L, dt) {
    const mesh = L.mesh, arr = mesh.instanceMatrix.array, carr = mesh.instanceColor.array, P = L.parts;
    let n = 0;
    const camY = this.camera.position.y;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      p.age += dt;
      if (p.age >= p.life) { P[i] = P[P.length - 1]; P.pop(); i--; continue; }
      if (p.age < 0) continue;
      const u = p.age / p.life;
      if (!p.rest) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy *= k; p.vz *= k;
        p.vy -= p.grav * dt;
        if (p.swirl) { // curl: a sideways pull that turns with time
          const s = Math.sin(p.age * p.sf + p.ph) * p.swirl, c = Math.cos(p.age * p.sf * 0.8 + p.ph) * p.swirl;
          p.vx += s * dt; p.vz += c * dt;
        }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.floor && p.y < 0.03) {
          p.y = 0.03;
          if (p.bounce && Math.abs(p.vy) > 0.7) { p.vy = -p.vy * p.bounce; p.vx *= 0.7; p.vz *= 0.7; p.spin *= 0.6; }
          else { p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; if (p.bounce) { p.rest = true; p.spin = 0; } }
        }
      }
      p.rot += p.spin * dt;
      const ease = 1 - (1 - u) * (1 - u);
      let size = lerp(p.s0, p.s1, ease);
      const env = Math.min(1, u / p.fi) * (u > p.hold ? 1 - Math.pow((u - p.hold) / (1 - p.hold), 2) : 1);
      ramp(p.cols, u, _c);
      if (L.add) _c.multiplyScalar(env * p.gain); else size *= Math.min(1, Math.pow(env, 0.55) * 1.2);
      // basis
      let ax, ay, az, bx, by, bz, cx, cy, cz, w = size, h = size;
      if (p.flat) {
        const c = Math.cos(p.rot), s = Math.sin(p.rot);
        ax = c; ay = 0; az = -s; bx = -s; by = 0; bz = -c; cx = 0; cy = 1; cz = 0;
      } else if (L.stretch) {
        const sp = Math.hypot(p.vx, p.vy, p.vz);
        if (sp > 0.05) {
          _a.set(p.vx / sp, p.vy / sp, p.vz / sp);
          _b.set(p.x - this.camera.position.x, p.y - camY, p.z - this.camera.position.z).normalize();
          _t.crossVectors(_a, _b);
          const tl = _t.length();
          if (tl > 0.05) {
            _t.multiplyScalar(1 / tl);
            _b.crossVectors(_a, _t);
            ax = _a.x; ay = _a.y; az = _a.z; bx = _t.x; by = _t.y; bz = _t.z; cx = _b.x; cy = _b.y; cz = _b.z;
            w = size * p.stretch * Math.min(1.8, 0.4 + sp * 0.16); h = size;
          }
        }
      }
      if (ax === undefined) {
        const c = Math.cos(p.rot), s = Math.sin(p.rot);
        ax = _right.x * c + _up.x * s; ay = _right.y * c + _up.y * s; az = _right.z * c + _up.z * s;
        bx = -_right.x * s + _up.x * c; by = -_right.y * s + _up.y * c; bz = -_right.z * s + _up.z * c;
        cx = _fwd.x; cy = _fwd.y; cz = _fwd.z;
      }
      const o = n * 16;
      arr[o] = ax * w; arr[o + 1] = ay * w; arr[o + 2] = az * w; arr[o + 3] = 0;
      arr[o + 4] = bx * h; arr[o + 5] = by * h; arr[o + 6] = bz * h; arr[o + 7] = 0;
      arr[o + 8] = cx; arr[o + 9] = cy; arr[o + 10] = cz; arr[o + 11] = 0;
      arr[o + 12] = p.x; arr[o + 13] = L.lift && !p.flat ? Math.max(p.y, size * 0.5) : p.y; arr[o + 14] = p.z; arr[o + 15] = 1;
      carr[n * 3] = _c.r; carr[n * 3 + 1] = _c.g; carr[n * 3 + 2] = _c.b;
      n++;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
  }
  clear() {
    for (const L of Object.values(this.layers)) { L.parts.length = 0; L.mesh.count = 0; L.mesh.visible = false; }
    for (const r of this.ribbons) r.clear();
    for (const D of this.decals) { D.free = true; D.mesh.visible = false; }
    this.flashes.length = 0; this.timers.length = 0; this.light.intensity = 0;
  }
  /** Take the kit out of its scene (the shared sprite textures stay). */
  dispose() {
    this.clear();
    this.root.removeFromParent();
    this.root.traverse(o => { if (o.isMesh && o.geometry && o.geometry.dispose) { o.geometry.dispose(); if (o.material) o.material.dispose(); } });
  }
  /** Draw calls this kit adds right now. */
  drawn() {
    let n = 0;
    for (const L of Object.values(this.layers)) if (L.mesh.visible) n++;
    for (const r of this.ribbons) if (r.mesh.visible) n++;
    for (const D of this.decals) if (D.mesh.visible) n++;
    return n;
  }
}

/**
 * Camera-facing strips. A ribbon is { life, seg, path(u, age, out), width(u, age), col(u, age, out Color), delay }; u runs 0..1
 * along it. One mesh for all (zero-area triangles for the unused ones).
 */
class RibbonSet {
  constructor(parent, map, add, cap, seg, order, fr) {
    this.fr = fr; this.cap = cap; this.seg = seg; this.list = [];
    const verts = cap * seg * 2;
    this.pos = new Float32Array(verts * 3); this.colr = new Float32Array(verts * 3); const uv = new Float32Array(verts * 2);
    const idx = new Uint16Array(cap * (seg - 1) * 6);
    for (let r = 0; r < cap; r++) {
      for (let i = 0; i < seg; i++) {
        const v = (r * seg + i) * 2;
        uv[v * 2] = i / (seg - 1); uv[v * 2 + 1] = 0; uv[v * 2 + 2] = i / (seg - 1); uv[v * 2 + 3] = 1;
        if (i < seg - 1) {
          const o = (r * (seg - 1) + i) * 6;
          idx[o] = v; idx[o + 1] = v + 1; idx[o + 2] = v + 2; idx[o + 3] = v + 1; idx[o + 4] = v + 3; idx[o + 5] = v + 2;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.colr, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      map, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, alphaTest: add ? 0 : 0.3,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
    parent.add(this.mesh);
    this.pts = Array.from({ length: seg }, () => new THREE.Vector3());
    this.colour = new THREE.Color();
  }
  add(spec) { if (this.list.length < this.cap) this.list.push({ age: -(spec.delay || 0), ...spec }); }
  clear() { this.list.length = 0; this.mesh.visible = false; this.pos.fill(0); this.mesh.geometry.attributes.position.needsUpdate = true; }
  update(dt, camera) {
    if (!this.list.length && !this.dirty) return;
    const seg = this.seg, P = this.pts, fr = this.fr;
    this.pos.fill(0);
    let r = 0;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const R = this.list[k];
      R.age += dt;
      if (R.age >= R.life) this.list.splice(k, 1);
    }
    for (const R of this.list) {
      if (R.age < 0) continue;
      const n = Math.min(seg, R.seg || seg);
      for (let i = 0; i < n; i++) {
        R.path(i / (n - 1), R.age, P[i]);
        if (fr.on) { const q = P[i], lx = q.x, lz = q.z; q.set(fr.x + fr.k * (lx * fr.dx - lz * fr.dz), q.y * fr.k, fr.z + fr.k * (lx * fr.dz + lz * fr.dx)); }
      }
      for (let i = 0; i < seg; i++) {
        const j = Math.min(i, n - 1), u = j / (n - 1);
        const a = P[Math.max(0, j - 1)], b = P[Math.min(n - 1, j + 1)];
        _t.subVectors(b, a);
        _b.subVectors(camera.position, P[j]).normalize();
        _a.crossVectors(_t, _b);
        const l = _a.length();
        if (l < 1e-6) _a.set(0, 0.0001, 0); else _a.multiplyScalar(1 / l);
        const w = R.width(u, R.age) * 0.5 * fr.k;
        R.col(u, R.age, this.colour);
        const o = (r * seg + i) * 6;
        this.pos[o] = P[j].x + _a.x * w; this.pos[o + 1] = P[j].y + _a.y * w; this.pos[o + 2] = P[j].z + _a.z * w;
        this.pos[o + 3] = P[j].x - _a.x * w; this.pos[o + 4] = P[j].y - _a.y * w; this.pos[o + 5] = P[j].z - _a.z * w;
        const cc = this.colour;
        this.colr[o] = this.colr[o + 3] = cc.r; this.colr[o + 1] = this.colr[o + 4] = cc.g; this.colr[o + 2] = this.colr[o + 5] = cc.b;
      }
      r++;
    }
    this.mesh.visible = r > 0;
    this.dirty = r > 0;
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}
