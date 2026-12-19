/**
 * Đua Mây làn — the moments drawn round a racer (game/lane-race and the lab play them):
 *   - fireworks: block bursts over a finisher (fx.js sparks with their own light, so they read at night);
 *   - the boost wind: thin cream streaks rushing back past a racer who ran onto a boost pad (boostWind).
 */
import * as THREE from 'three';
import { kit } from '../../engine/kit.js';
import { fxSparks, fxRing, addFxTicker } from '../fx.js';
import { getWorld } from '../state.js';
import { Settings } from '../settings.js';

/** Block fireworks over a finisher at (x, y, z): a few bursts in turn (fewer with reduce motion). */
export function finishFireworks(x, y, z) {
  const n = Settings.get('reduceMotion') ? 1 : 4;
  const colours = [0xffd23f, 0xe86e8f, 0x4fb0e6, 0x6cb33a];
  for (let i = 0; i < n; i++) {
    setTimeout(() => {
      const a = i * 1.7, r = i ? 1.6 : 0;
      fxSparks(x + Math.cos(a) * r, y + 4 + i * 0.6, z + Math.sin(a) * r, { count: 14, color: colours[i % colours.length], speed: 5, up: 3, dur: 1.1, size: 1.6, glow: 0.8 });
    }, i * 260);
  }
  fxRing(x, z, { color: 0xffd23f, from: 0.5, to: 3.2, dur: 0.9, y: y + 0.15 });
}

/* ── The boost wind ───────────────────────────────────────────── */
// Thin cream streaks round a racer who just ran onto a boost pad, flying back past them for a moment (≤ 1 s):
// one InstancedMesh for every racer on the screen, on the world's dynamicRoot, stepped by fx.js (addFxTicker).
const WIND_MAX = 48, WIND_SPAWN_SEC = 0.5, WIND_LIFE = 0.42;
const wind = { im: null, list: [], spawns: [] };
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
function windMesh() {
  const w = getWorld();
  if (!w) return null;
  if (!wind.im) {
    wind.im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 1), kit.toonMat({ color: 0xfff3dc, transparent: true, opacity: 0.85, depthWrite: false }), WIND_MAX);
    wind.im.frustumCulled = false; wind.im.castShadow = false; wind.im.receiveShadow = false;
    wind.im.count = 0;
  }
  if (wind.im.parent !== w.dynamicRoot) w.dynamicRoot.add(wind.im);
  return wind.im;
}
/** Streaks round `model` (a racer: rider + mount) for half a second; `big` = my own racer (more of them). */
export function boostWind(model, big = true) {
  if (!model || !model.g || !windMesh()) return;
  wind.spawns.push({ model, t: 0, acc: 0, rate: (big ? 30 : 12) * (Settings.get('reduceMotion') ? 0.4 : 1) });
}
addFxTicker({
  busy: () => wind.list.length > 0 || wind.spawns.length > 0,
  clear() {
    wind.list.length = 0; wind.spawns.length = 0;
    if (wind.im) { wind.im.count = 0; if (wind.im.parent) wind.im.parent.remove(wind.im); }
  },
  update(dt) {
    if (!wind.im || (!wind.list.length && !wind.spawns.length)) return;
    for (let i = wind.spawns.length - 1; i >= 0; i--) {
      const sp = wind.spawns[i];
      sp.t += dt; sp.acc += dt * sp.rate;
      const g = sp.model.g, h = sp.model.heading !== undefined ? sp.model.heading : g.rotation.y;
      const fx = Math.cos(h), fz = -Math.sin(h); // models face +x, turned by heading
      while (sp.acc >= 1 && wind.list.length < WIND_MAX) {
        sp.acc -= 1;
        const a = Math.random() * Math.PI * 2, side = Math.cos(a) * (0.7 + Math.random() * 0.9), ahead = 0.6 + Math.random() * 1.2;
        wind.list.push({
          x: g.position.x + fx * ahead - fz * side,
          y: g.position.y + 0.5 + (Math.sin(a) * 0.5 + 0.5) * 1.5,
          z: g.position.z + fz * ahead + fx * side,
          vx: -fx * 7, vz: -fz * 7, yaw: Math.atan2(fx, fz), t: 0, len: 0.9 + Math.random() * 0.8,
        });
      }
      if (sp.t >= WIND_SPAWN_SEC) wind.spawns.splice(i, 1);
    }
    let n = 0;
    for (let i = wind.list.length - 1; i >= 0; i--) {
      const s = wind.list[i];
      s.t += dt;
      if (s.t >= WIND_LIFE) { wind.list.splice(i, 1); continue; }
      s.x += s.vx * dt; s.z += s.vz * dt;
      const k = Math.sin(Math.PI * s.t / WIND_LIFE); // grows, then thins away
      _v.set(s.x, s.y, s.z); _e.set(0, s.yaw, 0); _q.setFromEuler(_e); _s.set(k, k, s.len * (0.4 + k));
      wind.im.setMatrixAt(n++, _m4.compose(_v, _q, _s));
    }
    wind.im.count = n;
    wind.im.instanceMatrix.needsUpdate = true;
  },
});
