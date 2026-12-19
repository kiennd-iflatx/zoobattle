/**
 * Linh Thú auras: the effects of the design page sample/wireframe.html (`fxParts` / `drawFx`) in 3D,
 * round a creature on the ground. In the creature's own units (the page's: a creature is 10–18 long),
 * the floor at y = 0; the caller scales and places the group.
 *   - the rank's ground: 4 soft discs that breathe, its ring (a second one for Sử thi / Huyền thoại),
 *     a turning dashed ring, ripples running out; Huyền thoại adds ticks, rings rising and 24 light pillars
 *   - the element: 14 particles (Kim diamonds circling, Mộc leaves spiralling up, Thủy bubbles, Hỏa
 *     embers, Thổ stones floating round) and its ground pieces (Kim spikes, Mộc sprouts, Hỏa flames,
 *     Thổ slabs, Thủy drops), plus a Kim glint running round the ring and Thủy ripples
 *   - the rank's stars twinkling and motes rising (none for Hiếm)
 * Every piece is an instance of a few shared shapes: on the main screen ONE InstancedMesh per shape for every
 * aura together (the stage below), in a preview scene one per shape and creature. Light pieces are additive:
 * their colour × alpha is the fade. Off the stage when the creature leaves the scene.
 *
 *   makeAura({ el, rank, rad, h, seed, level })   → THREE.Group with .step(T)
 *   level: 0 = the ring and discs only, 0.5 = those and a few motes, 1 = half the particles, 2 = everything
 */
import * as THREE from 'three';
import { kit } from '../engine/kit.js';
import { getEngine, getWorld } from './state.js';
import { onSceneRender, hookScene } from './scene-hooks.js';

export const RANK_COLOR = { rare: '#4aa3ff', epic: '#b57bff', legendary: '#ffc23a' };
const LV = { rare: 0, epic: 1, legendary: 2 };
const TAU = Math.PI * 2;
// The aura runs slower than the page draws it (× the clock): slow and majestic, not busy
const TEMPO = 0.45;

/* ── shared shapes (never disposed) ── */
const flat = g => { g.rotateX(-Math.PI / 2); return g; };
const RING = flat(new THREE.RingGeometry(0.975, 1, 64));
const BOX = new THREE.BoxGeometry(1, 1, 1);
const GEM = new THREE.OctahedronGeometry(0.6, 0);
const FLAME = new THREE.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0);
// a light pillar / stem: base at 0, fading to black at the top (additive: black adds nothing)
const PILLAR = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) > 0.5 ? 0 : 1; c.push(k, k, k); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
})();
const addMat = (key, o = {}) => kit.customMat('spirit-aura|' + key, () => new THREE.MeshBasicMaterial({
  color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, ...o,
}));
const solidMat = () => kit.customMat('spirit-aura|solid', () => kit.toonMat({ color: 0xffffff }));

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/*
 * Drawing: every aura on the main screen shares ONE InstancedMesh per shape (auraStage below): 7 draw calls for a
 * crowd of Linh Thú, not 7 each, and an aura off camera or hidden costs nothing on the GPU. Each aura writes its pieces
 * in its own space (put); once a frame, just before the main scene is drawn (its world matrices final), the stage
 * places the auras in view into the shared meshes (one matrix product per piece). An aura in another scene (a
 * preview) keeps InstancedMeshes of its own, as before.
 */
/** An aura out of view works its pieces out once every this many steps (it shows them only when back in view). */
const OFF_EVERY = 12;
const SHAPE_KEYS = ['disc', 'ring', 'dash', 'gem', 'flame', 'pillar', 'solid'];
const MAX = [1, 14, 52, 60, 14, 32, 24]; // instances per aura and shape
// the rank's four soft discs, one inside the other, as ONE disc of four steps (4, 3, 2, 1 × the colour from the
// middle out): the same light added up, one layer to fill instead of four (they covered 1.9× its area)
const DISC4 = (() => {
  const pos = [], col = [], seg = 40;
  const at = (r, a) => [Math.cos(a) * r, 0, -Math.sin(a) * r];
  for (let k = 1; k <= 4; k++) {
    const r0 = (k - 1) / 4, r1 = k / 4, c = 5 - k;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
      const q = [at(r0, a0), at(r1, a0), at(r1, a1), at(r0, a1)];
      for (const v of r0 ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[1], q[2]]) { pos.push(...v); col.push(c, c, c); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
})();
const geoOf = k => [DISC4, RING, BOX, GEM, FLAME, PILLAR, BOX][k];
const matOf = k => [() => addMat('disc4', { vertexColors: true }), () => addMat('ring'), () => addMat('dash'), () => addMat('gem'),
  () => addMat('flame'), () => addMat('pillar', { vertexColors: true }), solidMat][k]();

/** One shape's pieces of one aura, in the aura's own space: fill with put() each step, then end(). */
/** A colour string's THREE.Color, parsed once (put() runs for every piece of every aura each frame: `_c.set('#…')` parsed the string each time). */
const colours = new Map();
const colourOf = c => (typeof c !== 'string' ? c : colours.get(c) || (colours.set(c, new THREE.Color(c)), colours.get(c)));
class Pool {
  constructor(k) { this.k = k; this.max = MAX[k]; this.m = new Float32Array(this.max * 16); this.c = new Float32Array(this.max * 3); this.n = 0; this.count = 0; }
  put(x, y, z, sx, sy, sz, col, al = 1, ry = 0, rx = 0, rz = 0) {
    if (this.n >= this.max || al <= 0.01) return;
    _p.set(x, y, z); _s.set(sx, sy, sz); _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ'));
    _m.compose(_p, _q, _s).toArray(this.m, this.n * 16);
    _c.copy(colourOf(col)).multiplyScalar(Math.min(1, al)).toArray(this.c, this.n * 3);
    this.n++;
  }
  end() { this.count = this.n; this.n = 0; }
}

/** An aura drawn outside the main scene (a preview): InstancedMeshes of its own, filled from its pools. */
function flushLocal(aura) {
  if (!aura.local) {
    aura.local = aura.pools.map(p => {
      const m = new THREE.InstancedMesh(geoOf(p.k), matOf(p.k), p.max);
      m.frustumCulled = false; m.castShadow = false; m.renderOrder = 2;
      m.setColorAt(0, _c.set(0));
      aura.root.add(m);
      return m;
    });
  }
  aura.pools.forEach((p, i) => {
    const m = aura.local[i];
    m.instanceMatrix.array.set(p.m.subarray(0, p.count * 16));
    m.instanceColor.array.set(p.c.subarray(0, p.count * 3));
    m.count = p.count;
    m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
  });
}
function dropLocal(aura) {
  if (!aura.local) return;
  for (const m of aura.local) { aura.root.remove(m); m.dispose(); }
  aura.local = null;
}

/* ── The shared stage ── */
const auraStage = { auras: new Set(), meshes: null, cap: 0, frame: 0 };
const _fr = new THREE.Frustum(), _pv = new THREE.Matrix4(), _sph = new THREE.Sphere();
/** The stage's meshes, room for `cap` pieces per shape (grown by doubling, never shrunk). */
function stageMeshes(cap) {
  const S = auraStage;
  if (S.meshes && S.cap >= cap) return S.meshes;
  const old = S.meshes;
  S.cap = Math.max(cap, S.cap * 2, 256);
  S.meshes = SHAPE_KEYS.map((name, k) => {
    const m = new THREE.InstancedMesh(geoOf(k), matOf(k), S.cap);
    m.name = 'spirit-aura:' + name;
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.renderOrder = 2;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, _c.set(0));
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.userData.fx = true;
    return m;
  });
  if (old) for (const m of old) { if (m.parent) m.parent.remove(m); m.dispose(); }
  return S.meshes;
}
/** world (column-major 16) × local (16 at o) → out at oo */
function mul(out, oo, w, l, o) {
  for (let c = 0; c < 16; c += 4) {
    const l0 = l[o + c], l1 = l[o + c + 1], l2 = l[o + c + 2], l3 = l[o + c + 3];
    out[oo + c] = w[0] * l0 + w[4] * l1 + w[8] * l2 + w[12] * l3;
    out[oo + c + 1] = w[1] * l0 + w[5] * l1 + w[9] * l2 + w[13] * l3;
    out[oo + c + 2] = w[2] * l0 + w[6] * l1 + w[10] * l2 + w[14] * l3;
    out[oo + c + 3] = w[3] * l0 + w[7] * l1 + w[11] * l2 + w[15] * l3;
  }
}
/** Drawn on the main screen: every parent visible, up to the scene. */
function shownIn(root, scene) {
  let o = root;
  for (; o.parent; o = o.parent) if (!o.visible) return false;
  return o === scene;
}
/** Just before the main scene is drawn (world matrices final): the auras in view into the shared meshes. */
const inView = [];
/** (a screen of its own with a stand-in engine, `ownAuras`, calls it itself as its scene is drawn: game/duel/stage.js) */
export function drawAuras(scene, camera) {
  const S = auraStage, eng = getEngine(), w = getWorld();
  if (!eng || camera !== eng.camera || !w || !w.dynamicRoot) return;
  if (!S.auras.size && !S.meshes) return;
  S.frame++;
  _fr.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  // the auras to draw, and the room they need per shape
  const counts = [0, 0, 0, 0, 0, 0, 0];
  inView.length = 0;
  for (const a of S.auras) {
    // out of the scene: off the stage (back on it, or on its own meshes, at its next step)
    if (!a.root.parent) { S.auras.delete(a); a.shared = false; continue; }
    if (!shownIn(a.root, scene)) continue;
    const W = a.root.matrixWorld.elements;
    _sph.center.set(W[12], W[13], W[14]);
    _sph.radius = a.reach * Math.hypot(W[0], W[1], W[2]);
    if (!_fr.intersectsSphere(_sph)) continue;
    inView.push(a);
    a.seen = S.frame;
    for (const p of a.pools) counts[p.k] += p.count;
  }
  const ms = stageMeshes(Math.max(...counts));
  for (const m of ms) if (m.parent !== w.dynamicRoot) { if (m.parent) m.parent.remove(m); w.dynamicRoot.add(m); }
  counts.fill(0);
  for (const a of inView) {
    const W = a.root.matrixWorld.elements;
    for (const p of a.pools) {
      const k = p.k, n = p.count;
      if (!n) continue;
      const im = ms[k].instanceMatrix.array;
      for (let i = 0; i < n; i++) mul(im, (counts[k] + i) * 16, W, p.m, i * 16);
      ms[k].instanceColor.array.set(p.c.subarray(0, n * 3), counts[k] * 3);
      counts[k] += n;
    }
  }
  inView.length = 0;
  ms.forEach((m, k) => {
    const n = counts[k];
    m.count = n;
    m.visible = n > 0;
    if (!n) return;
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
    m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, n * 3); m.instanceColor.needsUpdate = true;
  });
}
onSceneRender((renderer, scene, camera) => drawAuras(scene, camera));

/** The stage's meshes (made now if need be): fx-warm.js compiles their materials at world load. */
export function auraWarmers() { return stageMeshes(0); }

/** The page's seeded random: the same creature always scatters its pieces the same way. */
const rnOf = sd => i => { const v = Math.sin(i * 127.1 + sd * 311.7) * 43758.5453; return v - Math.floor(v); };

export function makeAura({ el, rank, rad, h, seed = 1, level = 2 }) {
  const root = new THREE.Group();
  root.name = 'spirit-aura';
  const lv = LV[rank] || 0, rc = RANK_COLOR[rank] || RANK_COLOR.rare, rn = rnOf(seed);
  const all = level >= 2, some = level >= 1, N = all ? 14 : some ? 7 : 0;
  const pools = SHAPE_KEYS.map((_, k) => new Pool(k));
  const [disc, ring, dash, glow, fire, beam, solid] = pools;
  // how far its pieces reach from its middle (its own units): the stage's view test
  const aura = { root, pools, reach: Math.max(rad * 1.25, h * 1.35), shared: false, local: null, seen: -9, skip: 0 };
  const on = (t, r) => [Math.cos(t) * r, Math.sin(t) * r];
  const W = 0.05 * rad; // a line's width on the ground

  root.step = T0 => {
    // on the stage but out of view (off camera, hidden): its pieces are not drawn, so they are worked out only now and
    // then (OFF_EVERY steps), never every frame; back in view they are worked out again at once
    if (aura.shared && auraStage.frame - aura.seen > 1 && ++aura.skip < OFF_EVERY) return;
    aura.skip = 0;
    const T = T0 * TEMPO;
    const br = 1 + 0.035 * Math.sin(T * 2.2), pulse = 0.6 + 0.3 * Math.sin(T * 2.2);
    // the rank's ground: soft discs (one disc of four steps: DISC4), the ring, the inner ring
    disc.put(0, 0.02, 0, rad * br, 1, rad * br, rc, 0.07 + 0.03 * pulse);
    const rr = (r, y = 0.03, al = 1, col = rc) => ring.put(0, y, 0, r, 1, r, col, al);
    rr(rad * br, 0.04, pulse);
    if (lv) rr(rad * 0.8 * br, 0.04, 0.45 * pulse);
    // ripples running out from the middle (one more per rank)
    for (let i = 0; i < lv + 1; i++) { const u = (T * 0.45 + i / (lv + 1)) % 1; rr(rad * (0.15 + u * 0.95), 0.05, (1 - u) * 0.65); }
    // the dashed ring turning (faster for a higher rank): 20 dashes at 1.1 rad
    const off = T * [10, 18, 30][lv] / (rad * 1.1 * 12);
    for (let i = 0; i < 20; i++) {
      const t = i / 20 * TAU - off, [x, z] = on(t, rad * 1.1);
      dash.put(x, 0.05, z, W * 0.8, W * 0.3, rad * 1.1 * TAU / 20 * 0.36, rc, 0.7, -t);
    }
    if (lv === 2) {
      // ticks turning just inside the ring, rings rising round the creature, the light pillars
      for (let i = 0; i < 12; i++) {
        const t = T * 0.7 + i / 12 * TAU + 0.11, [x, z] = on(t, rad * 0.9);
        dash.put(x, 0.06, z, W * 1.3, W * 0.4, rad * 0.9 * 0.22, rc, 0.8, -t);
      }
      for (let i = 0; i < 3; i++) { const u = (T * 0.35 + i / 3) % 1; rr(rad * (0.95 - 0.15 * u), u * h * 1.1, Math.sin(u * Math.PI) * 0.35); }
      if (some) for (let i = 0; i < 24; i++) {
        const t = i / 24 * TAU, [x, z] = on(t, rad), hh = h * (0.7 + 0.3 * Math.sin(T * 2 + i));
        beam.put(x, 0, z, W * 0.45, hh, W * 0.45, rc, 0.16 * (0.7 + 0.3 * Math.sin(T * 3 + i)), -t);
      }
    }
    // the element's ground marks
    if (el === 'kim') for (let i = 0; i < 10; i++) { // a glint running round the ring
      const t = T * 2.4 + i * 0.07, [x, z] = on(t, rad * br);
      dash.put(x, 0.07, z, W * 1.6, W * 0.5, rad * 0.08, '#ffffff', 0.9 * (1 - i / 12), -t);
    }
    if (el === 'thuy') for (let i = 0; i < 3; i++) { const u = (T * 0.8 + i / 3) % 1; rr(rad * (0.1 + u * 0.7), 0.06, (1 - u) * 0.7, '#8fd8ff'); }
    const mote = i => {
      const u = (T * 0.15 + rn(i + 500)) % 1, th = rn(i + 600) * TAU;
      glow.put(Math.cos(th) * rad * 0.95, u * h * 1.3, Math.sin(th) * rad * 0.95, ...sz3(0.14), rc, Math.sin(u * Math.PI));
    };
    if (!some) { if (level > 0) for (let i = 0; i < 5; i++) mote(i); done(); return; }

    // the element's ground pieces (the page's "V")
    if (el === 'kim') for (let i = 0; i < 6; i++) {
      const t = i / 6 * TAU + T * 0.3, k = 0.5 + 0.5 * Math.sin(T * 3 + i * 1.3), [x, z] = on(t, rad * 1.02), hh = 0.25 + 0.6 * k;
      beam.put(x, 0, z, 0.1, hh * 1.4, 0.1, '#e8eef8', 0.5 + 0.5 * k);
      glow.put(x, hh, z, 0.22, 0.32, 0.22, '#ffffff', 0.5 + 0.5 * k, T * 2);
    }
    if (el === 'moc') for (let i = 0; i < 8; i++) {
      const t = i / 8 * TAU + 0.3, k = 0.5 + 0.5 * Math.sin(T * 1.6 + i * 0.9), [x, z] = on(t, rad * 1.02), hh = 0.2 + 0.7 * k;
      solid.put(x, hh / 2, z, 0.07, hh, 0.07, '#4cae58');
      solid.put(x, hh, z, 0.34, 0.06, 0.16, '#a8e85a', 1, -t, 0, Math.sin(T * 2 + i) * 0.6);
    }
    if (el === 'hoa') for (let i = 0; i < 14; i++) {
      const t = i / 14 * TAU, k = 0.5 + 0.5 * Math.sin(T * 7 + i * 2.3) * Math.sin(T * 3.1 + i), [x, z] = on(t, rad * 1.02);
      fire.put(x, 0, z, 0.32, 0.25 + 0.75 * k, 0.32, i % 2 ? '#ffb02e' : '#ff5a1e', 0.85, t);
    }
    if (el === 'tho') for (let i = 0; i < 8; i++) {
      const t = i / 8 * TAU + 0.2, k = Math.sin(T * 1.8 + i * 0.8), [x, z] = on(t, rad * 1.04), lift = 0.15 + 0.35 * (0.5 + 0.5 * k);
      solid.put(x, lift, z, 0.34, 0.22, 0.3, i % 2 ? '#a87a48' : '#7a5a34', 1, i, 0.2 * Math.sin(i), 0.2 * Math.cos(i));
    }
    if (el === 'thuy') for (let i = 0; i < 6; i++) {
      const t = i / 6 * TAU + T * 0.4, u = (T * 1.2 + i / 6) % 1, [x, z] = on(t, rad * 1.02);
      glow.put(x, Math.sin(u * Math.PI) * 0.9, z, 0.18, 0.26, 0.18, '#bfeaff', Math.sin(u * Math.PI));
    }

    // the element's 14 particles
    for (let i = 0; i < N; i++) {
      const r1 = rn(i), r2 = rn(i + 50), r3 = rn(i + 99);
      if (el === 'kim') {
        const th = T * 1.1 + i / N * TAU;
        glow.put(Math.cos(th) * rad, h * (0.2 + 0.65 * r1) + Math.sin(T * 2 + i) * 0.2, Math.sin(th) * rad, ...sz3(0.2 + 0.1 * r2), i % 3 ? '#dfe7f5' : '#ffffff', 0.55 + 0.45 * Math.sin(T * 5 + i), T * 3 + i);
      } else if (el === 'moc') {
        const u = (T * 0.18 + r1) % 1, th = T * 0.9 + i * 1.7, rr2 = rad * (0.6 + 0.4 * r2), s = 0.26 * Math.sin(u * Math.PI);
        solid.put(Math.cos(th) * rr2, u * h * 1.1, Math.sin(th) * rr2, s * 1.6, s * 0.2, s * 0.7, i % 2 ? '#5fd06a' : '#a8e85a', 1, th * 2, 0.4, 0.3);
      } else if (el === 'thuy') {
        const u = (T * 0.22 + r1) % 1, s = 0.1 + 0.16 * u;
        glow.put((r2 * 2 - 1) * rad * 0.9 + Math.sin(T * 2 + i) * 0.15, u * h * 1.1, (r3 * 2 - 1) * rad * 0.9, ...sz3(s * 1.6), '#8fd8ff', Math.sin(u * Math.PI) * 0.7, T + i);
      } else if (el === 'hoa') {
        const u = (T * 0.45 + r1) % 1;
        glow.put((r2 * 2 - 1) * rad * 0.8 + Math.sin(T * 4 + i) * 0.25, u * h * 1.2, (r3 * 2 - 1) * rad * 0.8, ...sz3(0.18 * (1 - u) + 0.05), ['#ffe27a', '#ffb02e', '#ff5a1e'][i % 3], 1 - u, T * 4 + i);
      } else {
        const th = T * 0.5 + i / N * TAU, rr2 = rad * (0.9 + 0.15 * r2), s = 0.16 + 0.14 * r3;
        solid.put(Math.cos(th) * rr2, 0.2 + r1 * h * 0.4 + Math.sin(T * 1.5 + i) * 0.12, Math.sin(th) * rr2, s, s * 0.8, s, i % 2 ? '#c89a5a' : '#8a6a3a', 1, T + i, i, 0);
      }
    }
    // the rank's stars and motes
    const ns = all ? [4, 7, 12][lv] : [2, 4, 6][lv], nm = all ? [0, 6, 10][lv] : [0, 3, 5][lv];
    for (let i = 0; i < ns; i++) {
      const tw = Math.sin(T * 3 + i * 2.1);
      if (tw < 0.25) continue;
      const s = 0.32 * tw;
      glow.put((rn(i + 200) * 2 - 1) * rad, rn(i + 300) * h * 1.1, (rn(i + 400) * 2 - 1) * rad, s * 0.3, s * 1.2, s * 0.3, rc, tw, T);
      glow.put((rn(i + 200) * 2 - 1) * rad, rn(i + 300) * h * 1.1, (rn(i + 400) * 2 - 1) * rad, s * 1.2, s * 0.3, s * 0.3, rc, tw, T);
    }
    for (let i = 0; i < nm; i++) mote(i);
    done();
  };
  // the pieces are written: on the main screen the stage draws them, elsewhere the aura's own meshes
  function done() {
    pools.forEach(p => p.end());
    if (!aura.shared) {
      let top = root;
      while (top.parent) top = top.parent;
      const eng = getEngine();
      if (eng && top === eng.scene && (eng.ownAuras || hookScene())) {
        aura.shared = true;
        auraStage.auras.add(aura);
        dropLocal(aura);
      }
    }
    if (!aura.shared) flushLocal(aura);
  }
  // the creature left the scene for good: off the stage, its own instance buffers (if any) freed
  root.free = () => { auraStage.auras.delete(aura); aura.shared = false; dropLocal(aura); };
  return root;
}
const sz3 = s => [s, s, s];
