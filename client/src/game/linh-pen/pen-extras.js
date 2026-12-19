/**
 * What makes the Chuồng Linh Thú pen worth showing off, kept apart from the pen's own drawing (./pen-cozy.js):
 *  - the coin chest at the gate: an open wooden chest whose gold rises with how full the owner's chest is (a visitor sees it half full), a gentle sparkle when it is full;
 *  - the coins the Linh Thú of the pen lay: every 4-6 s each one pops a small gold block that floats up and fades (one shared InstancedMesh,
 *    only while the pen is in the camera's view, none on low quality or with reduced motion). No text, nothing in the middle of the screen.
 * Pen-local metres (the pen's root scales them). penExtras({ world, herd, pen, toWorld }) → { tick(now, dt, mine), rejar(), dispose() }.
 */
import * as THREE from 'three';
import { B, kit, add, G, mergeParts } from '../../engine/kit.js';
import { getEngine } from '../state.js';
import { Settings } from '../settings.js';
import { fxSparks, fxPuffs } from '../fx.js';
import { PenCue } from './pen-cue.js';
import { HW, HD, GATE, GATE_AT } from './pen-cozy.js';

const LAY_MIN = 4, LAY_SPAN = 2, RISE = 1.1, LIFE = 1.0, MAX_COINS = 8,  VISIT_FRAC = 0.4;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };

let coinMesh = null;
/** A short upright cylinder (10 sides): its groups are rim, top face, bottom face. */
function coinGeometry() { const g = new THREE.CylinderGeometry(0.27, 0.27, 0.09, 12); g.rotateX(Math.PI / 2); return g; }
/** The one shared mesh of the laid coins (a short round gold coin: bright faces, darker rim, standing and spinning), built when first needed. */
function coins(world) {
  if (!coinMesh) {
    coinMesh = new THREE.InstancedMesh(coinGeometry(), [kit.customMat('penCoinRim', () => kit.toonMat({ color: 0xc7950f, emissive: 0x8a5a00, emissiveIntensity: 0.3 })), kit.customMat('penCoin', () => kit.toonMat({ color: 0xffd23f, emissive: 0xffb800, emissiveIntensity: 0.4 })), kit.customMat('penCoin', () => kit.toonMat({ color: 0xffd23f, emissive: 0xffb800, emissiveIntensity: 0.4 }))], MAX_COINS);
    coinMesh.castShadow = false; coinMesh.frustumCulled = false; coinMesh.name = 'penCoins'; coinMesh.count = 0; coinMesh.visible = false;
  }
  if (coinMesh.parent !== world.dynamicRoot) world.dynamicRoot.add(coinMesh);
  return coinMesh;
}

export function penExtras({ world, herd, pen, toWorld }) {
  const fly = []; // { x, y, z, t0, spin }
  const next = new Map(); // animal id → the time (s) its next coin pops
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), one = new THREE.Vector3(), frustum = new THREE.Frustum(), box = new THREE.Box3(), pv = new THREE.Matrix4();
  let jarKit = null, lidG = null, burstAt = -1, burstSize = 0, gold = null, top = null, frac = 0, want = VISIT_FRAC, viewAt = 0, seen = false, checkAt = 0, sparkAt = 0;

  /** The Rương Xu at the gate (the pen's own jar group carries it: the tap, the jiggle and the heap use that group): its old body is hidden, an always-open wooden chest with gold bands and corners
   *  stands in, its lid tipped back; the gold in it rises with the fullness (a few coins at the bottom, a heap, full: coins over the rim and some spilled on the ground, the pen-world heap).
   *  The chest faces the gate side (-x of the pen). */
  function rejar() {
    const jar = pen().jar;
    for (const c of jar.children) if (c.name !== 'penHeap') c.visible = false;
    if (jarKit) jarKit.removeFromParent();
    jar.position.set(GATE_AT.x + 0.5, 0.05, GATE_AT.z + GATE / 2 + 0.75);
    jarKit = new THREE.Group(); jar.add(jarKit);
    const W = 0x8a5530, WD = 0x6b3f22, GOLD = 0xffd23f, GD = 0xe0a81f;
    B(0.52, 0.08, 0.76, WD, 0, 0, 0, jarKit); // (x = depth, z = width: the front looks to -x) the floor of the chest
    for (const sx of [-1, 1]) B(0.05, 0.36, 0.76, W, sx * 0.235, 0, 0, jarKit); // front and back boards
    for (const sz of [-1, 1]) B(0.52, 0.36, 0.05, W, 0, 0, sz * 0.355, jarKit); // the sides: open on top, the coins show
    B(0.44, 0.01, 0.66, 0x3a2414, 0, 0.08, 0, jarKit); // the dark floor under the coins
    for (const y of [0.16, 0.26]) B(0.53, 0.015, 0.77, WD, 0, y, 0, jarKit); // plank lines
    for (const z of [-0.2, 0.2]) B(0.56, 0.38, 0.1, GD, 0, 0, z, jarKit); // two gold straps round it
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(0.12, 0.4, 0.12, GOLD, sx * 0.25, 0, sz * 0.37, jarKit); // gold corners
    B(0.06, 0.1, 0.14, GOLD, -0.285, 0.2, 0, jarKit); // the lock plate
    mergeParts(jarKit, 'penChest');
    // the lid stands open behind: boards with two gold straps, tipped back about the rear edge
    lidG = new THREE.Group(); lidG.position.set(0.26, 0.37, 0); lidG.rotation.z = -1.95; jarKit.add(lidG);
    B(0.52, 0.09, 0.76, W, -0.26, 0, 0, lidG); for (const z of [-0.2, 0.2]) B(0.54, 0.11, 0.1, GD, -0.26, -0.005, z, lidG); B(0.5, 0.01, 0.7, 0x3a2414, -0.26, 0.0, 0, lidG);
    for (const sx of [-1, 1]) B(0.12, 0.13, 0.12, GOLD, -0.26 + sx * 0.25, -0.01, 0.37, lidG), B(0.12, 0.13, 0.12, GOLD, -0.26 + sx * 0.25, -0.01, -0.37, lidG);
    mergeParts(lidG, 'penChestLid');
    const mat = kit.customMat('penHeap', () => kit.toonMat({ color: 0xffd23f, emissive: 0xffb800, emissiveIntensity: 0.35 }));
    gold = add(G.box(0.44, 1, 0.66), GOLD, 0, 0.09, 0, jarKit); gold.material = mat; gold.castShadow = false; // the coins in it (their level; a heap inside the chest casts no shadow of its own)
    top = add(G.cone(0.42, 1, 4), GOLD, 0, 0.37, 0, jarKit); top.material = mat; top.castShadow = false; top.rotation.y = Math.PI / 4; top.scale.set(0.9, 1, 1.2); // the mound over the rim
    place(frac, true);
  }
  function place(f, force) {
    if (!gold) return;
    f = Math.max(0, Math.min(1, f));
    const h = 0.03 + Math.min(1, f / 0.5) * 0.24; // (empty: a few coins on the floor; half: level with the rim, so the camera sees the heap)
    gold.scale.y = h; gold.position.y = 0.09 + h / 2;
    const m = Math.max(0, (f - 0.5) / 0.5) * 0.2; // (the mound over the rim, from half on)
    top.scale.y = Math.max(0.001, m); top.position.y = 0.36; top.visible = m > 0.01;
    gold.visible = !!(f > 0.005 || force);
    const glowing = f >= 0.98 && Settings.get('quality') === 'high' && !Settings.get('reduceMotion');
    gold.material.emissiveIntensity = glowing ? 0.7 : 0.35;
  }
  rejar();

  /** The Gom Xèng show on the chest: the lid is flung open and bounces back, the chest squashes and stretches (damped), a puff and gold sparks (size 0 small .. 2 big; none on Thấp / reduced motion: the lid only nods). */
  const LID_REST = -1.95, BURST_SEC = 0.8;
  function lidTick(u) {
    if (!lidG || !jarKit) { burstAt = -1; return; }
    if (u >= BURST_SEC) { burstAt = -1; lidG.rotation.z = LID_REST; jarKit.scale.set(1, 1, 1); return; }
    const amp = Settings.get('reduceMotion') ? 0.25 : 1, k = Math.max(0, u - 0.1);
    lidG.rotation.z = LID_REST - amp * (u < 0.1 ? 0.95 * (u / 0.1) * (2 - u / 0.1) : 0.95 * Math.exp(-6.5 * k) * Math.cos(17 * k));
    const sq = u < 0.07 ? -u / 0.07 : Math.exp(-7 * (u - 0.07)) * Math.cos(24 * (u - 0.07)); // squash first (down), then stretch (up), settling
    jarKit.scale.set(1 + 0.1 * -sq * amp, 1 + 0.2 * sq * amp, 1 + 0.1 * -sq * amp);
  }
  function burst(size = 0) {
    burstAt = performance.now() / 1000; burstSize = size;
    if (!jarKit || Settings.get('reduceMotion') || Settings.get('quality') === 'low') return;
    const p = jarKit.getWorldPosition(pos), high = Settings.get('quality') === 'high';
    fxPuffs(p.x, p.z, { count: high ? 8 : 5, y: 0.5, spread: 0.45, color: 0xfff1c9, dur: 0.55, rise: 0.9 });
    fxSparks(p.x, p.y + 0.5, p.z, { count: size >= 2 ? 22 : size >= 1 ? 12 : 6, color: 0xffd23f, speed: 2.2 + size, up: 3 + size * 0.6, dur: 0.7, size: 0.9, min: 3 });
    if (size >= 2 && high) fxSparks(p.x, p.y + 0.7, p.z, { count: 14, color: 0xfff3b0, speed: 1.4, up: 4.4, dur: 0.9, size: 0.7, glow: 1, min: 3 });
  }

  function inView() {
    const eng = getEngine();
    if (!eng) return false;
    const c = eng.camera; c.updateMatrixWorld();
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const a = toWorld(-HW - 1, -HD - 1), b2 = toWorld(HW + 1, HD + 1);
    box.min.set(Math.min(a.x, b2.x), -0.5, Math.min(a.z, b2.z)); box.max.set(Math.max(a.x, b2.x), 3, Math.max(a.z, b2.z));
    return frustum.intersectsBox(box);
  }

  return {
    /** Every frame (the pen's hook): the gold follows the jar; the coins pop and fly while the pen is in view. */
    tick(now, dt, mine) {
      const t = now / 1000, calm = Settings.get('reduceMotion'), low = Settings.get('quality') === 'low';
      if (burstAt >= 0) lidTick(t - burstAt);
      if (now > checkAt) {
        checkAt = now + 700;
        const c = mine ? PenCue.get() : null;
        want = c ? c.jar.frac : VISIT_FRAC;
        seen = inView();
      }
      if (Math.abs(want - frac) > 0.002) { frac += (want - frac) * Math.min(1, dt * 3); place(frac); }
      if (seen && want >= 0.98 && !calm && Settings.get('quality') === 'high' && t > sparkAt) { sparkAt = t + 2.6; const p = jarKit.getWorldPosition(pos); fxSparks(p.x, p.y + 0.9, p.z, { count: 3, color: 0xffe27a, speed: 0.5, up: 1.1, dur: 0.9, size: 0.7, min: 2 }); }
      if (low || calm) { if (fly.length) fly.length = 0; if (coinMesh && coinMesh.parent) coinMesh.visible = false; return; }
      if (seen) for (const [id, a] of herd) { // each Linh Thú lays on its own beat (4-6 s, different for each)
        let n = next.get(id);
        if (n === undefined) { n = t + hash(id) * LAY_SPAN + 1; next.set(id, n); }
        if (t >= n && fly.length < MAX_COINS && a.g && a.g.visible) {
          const p = a.g.position, hgt = (a.g.userData.coinTop = a.g.userData.coinTop || new THREE.Box3().setFromObject(a.g).max.y - p.y);
          fly.push({ x: p.x, y: p.y + Math.min(hgt, 2) + 0.1, z: p.z, t0: t, spin: hash(id + fly.length) * 6 });
          next.set(id, t + LAY_MIN + hash(id + Math.floor(t)) * LAY_SPAN);
        }
      }
      if (!fly.length && !(coinMesh && coinMesh.visible)) return;
      const mesh = coins(world);
      let k = 0;
      for (let i = fly.length - 1; i >= 0; i--) if (t - fly[i].t0 > LIFE) fly.splice(i, 1);
      for (const c of fly) {
        const u = (t - c.t0) / LIFE, up = 1 - (1 - u) * (1 - u), s = u < 0.7 ? 1 : Math.max(0.01, (1 - u) / 0.3);
        pos.set(c.x, c.y + up * RISE, c.z); e.set(0.2, c.spin + u * 9, 0); q.setFromEuler(e); one.setScalar(s);
        m4.compose(pos, q, one); mesh.setMatrixAt(k++, m4);
      }
      mesh.count = k; mesh.visible = k > 0; mesh.instanceMatrix.needsUpdate = true;
    },
    rejar,
    burst,
    dispose() {
      fly.length = 0;
      if (coinMesh) { coinMesh.visible = false; coinMesh.count = 0; }
    },
  };
}
