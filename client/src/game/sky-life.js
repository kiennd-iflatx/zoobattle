/**
 * Sky life — the scenery of the weather and of the night, drawn cheaply (client only, no game rules):
 *  - Fireflies: a permanent night ambience at home and in Sở Thú (not an event): lime lanterns (a bright core in a
 *    soft halo, one billboard each) that orbit and bob in the old Đom Đóm Bí Ẩn way. Off by day and in heavy rain.
 *  - Leaves: while the wind blows (shared/world-clock windAt) a few blocky leaves (notch, stem; colours by season) tumble across the view.
 *  - Storm: in a storm rain (weatherAt().storm) dark cloud billows hang over the far side of the view and a bolt
 *    flashes now and then, thunder a moment later.
 * Every kind is one InstancedMesh, one draw call (fireflies; leaves; clouds), made on first use and kept,
 * nothing is allocated per frame, and each is hidden (count 0, not visible) while it has nothing to show.
 * Numbers: game-data `sky` (per graphics level). Called once per frame by ambience.js.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { wrapNear } from './precip-wrap.js';
import { haloSize, metresPerPixel, leafSeason, LEAF_OUTLINE, LEAF_STEM } from './sky-life-rules.js';
import { Sound } from '../audio/sound.js';

const CFG = () => gameData.sky;
const MAX = { fireflies: 40, leaves: 120, clouds: 16 };
/** A storm cloud is a heap of blocks (one instanced mesh): [dx, dy, dz, size] in cloud widths/heights, and a shade (belly darker, top lighter). */
const PUFFS = [[0, 0, 0, 1, 0.72], [-0.3, 0.42, 0.05, 0.62, 0.95], [0.27, 0.36, -0.05, 0.7, 0.9], [-0.56, -0.06, 0.02, 0.55, 0.78], [0.58, -0.08, 0.04, 0.5, 0.8], [0.02, 0.8, 0, 0.4, 1]];
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

const _o = new THREE.Object3D(), _c = new THREE.Color();
let built = null; // { ffHalo, leaves, clouds, state arrays }

function glowTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.12, 'rgba(255,255,255,1)');
  r.addColorStop(0.26, 'rgba(255,255,255,0.45)');
  r.addColorStop(0.55, 'rgba(255,255,255,0.12)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** The leaf mesh geometry (see LEAF_OUTLINE), scaled to `size` metres, with a vertex shade per point. */
function leafGeo(size) {
  const pos = [], col = [], mid = [0, 0.05, 0.75];
  const put = (x, z, k) => { pos.push(x * size, 0, z * size); col.push(k, k, k); };
  const n = LEAF_OUTLINE.length;
  for (let i = 0; i < n; i++) {
    const a = LEAF_OUTLINE[i], b = LEAF_OUTLINE[(i + 1) % n];
    put(mid[0], mid[1], mid[2]); put(a[0], a[1], a[2]); put(b[0], b[1], b[2]);
  }
  const [p0, p1, p2, p3] = LEAF_STEM;
  for (const q of [p0, p1, p2, p0, p2, p3]) put(q[0], q[1], 0.55);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function inst(geo, mat, n, colours) {
  const im = new THREE.InstancedMesh(geo, mat, n);
  if (colours) for (let i = 0; i < n; i++) im.setColorAt(i, _c.set(colours[i % colours.length]));
  im.castShadow = im.receiveShadow = false;
  im.frustumCulled = false; // instances spread round the camera
  im.count = 0; im.visible = false;
  im.renderOrder = 40;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return im;
}

/** The real places fireflies gather at: lists of {x, z} by source (lamps, a yard's bushes / flower beds / water edges, the Sở Thú's glowing items); a list may keep growing. */
const spotLists = new Map();
export function setSwarmSpots(key, list) { if (list && list.length) spotLists.set(key, list); else spotLists.delete(key); }
const eachSpot = fn => { for (const l of spotLists.values()) for (const p of l) fn(p); };
const _p = new THREE.Vector3();
/** Is the ground point in view (NDC margin `m`: 1 = the screen edge)? */
const inView = (x, z, cam, m) => { _p.set(x, 0.5, z).project(cam); return _p.z < 1 && Math.abs(_p.x) < m && Math.abs(_p.y) < m; };
const spotNear = (x, z, c, reach) => Math.abs(x - c.x) < reach * 1.4 && Math.abs(z - c.z) < reach * 1.4; // still worth keeping
/** Move swarm g to a spot in view that no other swarm holds (falling back to any within `reach` m of the camera target); false when there is none. */
function pickSpot(g, c, reach, S, cam) {
  for (const strict of [true, false]) {
    const ok = p => (strict ? inView(p.x, p.z, cam, 0.9) : Math.abs(p.x - c.x) < reach && Math.abs(p.z - c.z) < reach) && !taken(p, g, S);
    let n = 0;
    eachSpot(p => { if (ok(p)) n++; });
    if (!n) continue;
    let k = Math.floor(Math.random() * n);
    eachSpot(p => { if (ok(p) && k-- === 0) { S.x[g] = p.x; S.z[g] = p.z; } });
    return 1;
  }
  return 0;
}
const taken = (p, g, S) => { for (let h = 0; h < S.on.length; h++) if (h !== g && S.on[h] && Math.abs(S.x[h] - p.x) < 1 && Math.abs(S.z[h] - p.z) < 1) return true; return false; };

function build() {
  const C = CFG(), f = C.fireflies, l = C.leaves;
  const ffHalo = inst(new THREE.PlaneGeometry(f.haloSize, f.haloSize),
    new THREE.MeshBasicMaterial({ map: glowTex(), color: f.haloColour, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), MAX.fireflies);
  const leaves = inst(leafGeo(l.size), new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }), MAX.leaves, l.colours[leafSeason(new Date().getMonth())]);
  const clouds = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x5a6280, transparent: true, opacity: 0, depthWrite: true, fog: false }), MAX.clouds * PUFFS.length, PUFFS.map(p => _c.setScalar(p[4]).getHex())); // (depth write on: overlapping blocks do not darken twice)
  clouds.renderOrder = 5;
  const rand = n => Float32Array.from({ length: n }, Math.random);
  built = {
    ffHalo, leaves, clouds,
    ff: { x: rand(MAX.fireflies), z: rand(MAX.fireflies), ph: rand(MAX.fireflies), r: Float32Array.from({ length: MAX.fireflies }, () => rnd(0.6, 1.5)), w: Float32Array.from({ length: MAX.fireflies }, () => rnd(0.5, 0.9)) },
    lf: { x: rand(MAX.leaves), y: rand(MAX.leaves), z: rand(MAX.leaves), ph: rand(MAX.leaves), spin: Float32Array.from({ length: MAX.leaves }, () => rnd(-6, 6)), fall: rand(MAX.leaves), blow: rand(MAX.leaves), init: false },
    cl: { u: rand(MAX.clouds), v: rand(MAX.clouds), s: Float32Array.from({ length: MAX.clouds }, () => rnd(0.8, 1.5)), y: rand(MAX.clouds) },
    sw: { x: new Float32Array(8), z: new Float32Array(8), age: new Float32Array(8), life: new Float32Array(8), on: new Uint8Array(8) },
    flash: 0, double: 0, nextBolt: 0, thunderAt: -1, t: 0, ffInit: false, clInit: false,
  };
  return built;
}

const levelCount = (table, quality, reduce) => Math.max(0, Math.round((table[quality] != null ? table[quality] : table.medium) * (reduce ? 0.5 : 1)));

/**
 * @param {number} dt seconds
 * @param {THREE.Scene} scene
 * @param {{camera: THREE.Camera}} engine
 * @param {THREE.Vector3} centre the camera's target
 * @param {{ glow: number, rain: number, wind: number, storm: number, night: number, quality: string, reduce: boolean }} s
 *   glow 0..1 how dark enough for fireflies; rain 0..1 rain strength (snow: 0); wind 0..1; storm 0..1 (storm rain strength)
 * @returns {number} the lightning flash 0..1 (the caller lights the sky with it)
 */
export function updateSky(dt, scene, engine, centre, s) {
  const B = built || build();
  const C = CFG(), t = (B.t += dt);
  for (const m of [B.ffHalo, B.leaves, B.clouds]) if (m.parent !== scene) scene.add(m);

  // ── Fireflies ──
  const fc = C.fireflies;
  const glow = s.glow * (1 - Math.min(1, s.rain * 1.4));
  let nf = glow > 0.02 ? Math.min(MAX.fireflies, levelCount(fc.count, s.quality, s.reduce)) : 0;
  B.ffHalo.visible = nf > 0;
  if (nf) {
    const F = B.ff, A = fc.area, [h0, h1] = fc.height, S = B.sw, NG = fc.swarms, strays = Math.round(nf * fc.strayShare);
    if (!B.ffInit) {
      for (let i = 0; i < MAX.fireflies; i++) { F.x[i] = centre.x + (F.x[i] - 0.5) * A; F.z[i] = centre.z + (F.z[i] - 0.5) * A; }
      for (let g = 0; g < NG; g++) { S.age[g] = rnd(0, fc.swarmSec[0]); S.life[g] = rnd(fc.swarmSec[0], fc.swarmSec[1]); S.on[g] = pickSpot(g, centre, fc.reach, S, engine.camera); }
      B.ffInit = true;
    }
    // A swarm lives a while round a real place of the world (a lamp, a bush or flower bed, a pond: setSwarmSpots), then
    // dissolves and re-forms at another one; its fireflies drift over to the new spot, the strays keep to their own corners.
    // With no such place near the camera a swarm stays empty (nothing floats over bare grass).
    for (let g = 0; g < NG; g++) {
      S.age[g] += dt;
      if (S.age[g] > S.life[g] || (S.on[g] && !spotNear(S.x[g], S.z[g], centre, fc.reach))) {
        S.on[g] = pickSpot(g, centre, fc.reach, S, engine.camera);
        S.age[g] = 0; S.life[g] = S.on[g] ? rnd(fc.swarmSec[0], fc.swarmSec[1]) : 1.5; // nothing near: look again soon
      }
    }
    const pull = 1 - Math.exp(-dt * fc.gather);
    const cam = engine.camera, q = cam.quaternion, viewH = (engine.renderer && engine.renderer.domElement && engine.renderer.domElement.clientHeight) || 800;
    let ni = 0;
    for (let i = 0; i < nf; i++) {
      const g = i < strays ? -1 : (i - strays) % NG;
      if (g >= 0 && !S.on[g]) continue;
      F.x[i] = wrapNear(F.x[i], centre.x, A); F.z[i] = wrapNear(F.z[i], centre.z, A);
      if (g >= 0) { F.x[i] += (S.x[g] - F.x[i]) * pull; F.z[i] += (S.z[g] - F.z[i]) * pull; }
      const ang = t * F.w[i] + F.ph[i] * TAU, r = g < 0 ? F.r[i] : F.r[i] * fc.swarmTight;
      const x = F.x[i] + Math.cos(ang) * r, z = F.z[i] + Math.sin(ang) * r;
      let y = h0 + (h1 - h0) * (0.5 + 0.5 * Math.sin(t * 0.9 + F.ph[i] * 9)) + Math.sin(t * 2 + F.ph[i] * 5) * 0.12;
      const k = 0.7 + 0.3 * Math.max(0, Math.sin(t * 3.2 + F.ph[i] * 7)); // the lantern breathes, never goes dark
      const dist = Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z);
      // world-based size held between a pixel floor and cap (the plane's own size is haloSize, so the scale is the ratio)
      const size = haloSize(fc.haloSize * (0.55 + k * 0.45), metresPerPixel(cam, dist, viewH), fc.haloMinPx, fc.haloMaxPx);
      y = Math.max(y, size * 0.5 + 0.03); // the quad never sinks into the ground (it would show cut by a line there)
      _o.position.set(x, y, z); _o.quaternion.copy(q); _o.scale.setScalar(size / fc.haloSize); _o.updateMatrix();
      B.ffHalo.setMatrixAt(ni++, _o.matrix);
    }
    nf = ni;
    B.ffHalo.count = nf;
    B.ffHalo.instanceMatrix.needsUpdate = true;
    B.ffHalo.material.opacity = glow;
  } else B.ffHalo.count = 0;

  // ── Leaves ──
  const lc = C.leaves;
  const nl = s.wind > 0.02 ? Math.round(Math.min(MAX.leaves, levelCount(lc.count, s.quality, s.reduce)) * Math.min(1, s.wind)) : 0;
  B.leaves.visible = nl > 0;
  if (nl) {
    const L = B.lf, A = lc.area, H = lc.height;
    if (!L.init) {
      for (let i = 0; i < MAX.leaves; i++) { L.x[i] = centre.x + (L.x[i] - 0.5) * A; L.z[i] = centre.z + (L.z[i] - 0.5) * A; L.y[i] *= H; }
      L.init = true;
    }
    const gust = 0.75 + 0.25 * Math.sin(t * 0.7);
    for (let i = 0; i < nl; i++) {
      const fall = lc.fall[0] + (lc.fall[1] - lc.fall[0]) * L.fall[i], blow = (lc.blow[0] + (lc.blow[1] - lc.blow[0]) * L.blow[i]) * gust * (0.5 + 0.5 * s.wind);
      let y = L.y[i] - fall * dt;
      if (y < 0.1) y += H;
      L.y[i] = y;
      L.x[i] = wrapNear(L.x[i] + blow * dt, centre.x, A);
      L.z[i] = wrapNear(L.z[i] + Math.sin(t * 0.8 + L.ph[i] * 9) * dt * 1.2, centre.z, A);
      const sw = Math.sin(t * 1.6 + L.ph[i] * 12) * 0.5; // a leaf rises and sinks on the gusts
      _o.position.set(L.x[i], y + sw, L.z[i]);
      _o.rotation.set(t * L.spin[i], L.ph[i] * TAU + t * 0.8, t * L.spin[i] * 0.6);
      _o.scale.setScalar(1); _o.updateMatrix();
      B.leaves.setMatrixAt(i, _o.matrix);
    }
    B.leaves.count = nl;
    B.leaves.instanceMatrix.needsUpdate = true;
    B.leaves.material.color.setScalar(1 - 0.55 * s.night); // dark enough at night not to glow
  } else B.leaves.count = 0;

  // ── Storm: clouds over the far side of the view, a bolt flash, thunder after it ──
  const sc = C.storm;
  const nc = s.storm > 0.02 ? Math.min(MAX.clouds, levelCount(sc.clouds, s.quality, s.reduce)) : 0;
  B.clouds.visible = nc > 0;
  let flash = 0;
  if (nc) {
    const K = B.cl, cam = engine.camera;
    let fx = centre.x - cam.position.x, fz = centre.z - cam.position.z;
    const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl; // the view's forward on the ground
    const rx = -fz, rz = fx, A = sc.area;
    for (let i = 0; i < nc; i++) {
      if (!B.clInit) K.u[i] = (K.u[i] - 0.5) * A; // first frame: spread across the view
      K.u[i] = wrapNear(K.u[i] + (0.5 + K.s[i] * 0.4) * dt, 0, A); // then drift sideways
      const v = sc.reach[0] + K.v[i] * (sc.reach[1] - sc.reach[0]), y = sc.height[0] + K.y[i] * (sc.height[1] - sc.height[0]);
      const w = 13 * K.s[i], h = 2.6 * K.s[i], cx = centre.x + rx * K.u[i] + fx * v, cz = centre.z + rz * K.u[i] + fz * v;
      for (let j = 0; j < PUFFS.length; j++) {
        const P = PUFFS[j], px = P[0] * w, pz = P[2] * w;
        _o.position.set(cx + rx * px + fx * pz, y + P[1] * h * 2.2, cz + rz * px + fz * pz);
        _o.rotation.set(0, Math.atan2(fx, fz), 0); _o.scale.set(w * P[3] * 0.7, h * (0.5 + P[3] * 0.5), w * P[3] * 0.55); _o.updateMatrix();
        B.clouds.setMatrixAt(i * PUFFS.length + j, _o.matrix);
      }
    }
    B.clInit = true;
    B.clouds.count = nc * PUFFS.length;
    B.clouds.instanceMatrix.needsUpdate = true;
    B.clouds.material.opacity = Math.min(sc.opacity, s.storm * 1.2);
    _c.setHex(0x5a6280).multiplyScalar(1 - sc.darkness * 0.5 + 0.5 * B.flash); B.clouds.material.color.copy(_c);

    // lightning: a double flash every few seconds, thunder a little later
    if (B.nextBolt === 0) B.nextBolt = t + rnd(2, 5);
    if (t >= B.nextBolt) {
      B.nextBolt = t + rnd(...sc.lightningEverySec);
      B.flash = 1; B.double = t + 0.14;
      B.thunderAt = t + rnd(...sc.thunderDelaySec);
    }
    if (B.double && t >= B.double) { B.flash = 0.6; B.double = 0; }
    if (B.thunderAt > 0 && t >= B.thunderAt) { B.thunderAt = -1; Sound.play('kart_thunder', { gain: 0.7 }); }
    B.flash = Math.max(0, B.flash - dt * 8); // a short blink
    flash = B.flash * sc.flash * s.storm * (s.reduce ? 0 : s.quality === 'low' ? sc.lowFlash : 1); // reduced motion: none; Low: a faint one
  } else { B.flash = 0; B.nextBolt = 0; B.thunderAt = -1; B.double = 0; B.clouds.count = 0; }
  return flash;
}

/** Drop the meshes with the scene (a test or a restart); the next frame builds them again. */
export function resetSky() {
  if (!built) return;
  for (const m of [built.ffHalo, built.leaves, built.clouds]) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); }
  built = null;
}
