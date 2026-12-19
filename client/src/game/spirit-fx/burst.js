/**
 * One short effect's particles: one InstancedMesh per shape (toon, or additive for the night glow).
 * A ground ring, a flat additive wash, and a BackSide halo live on the same group.
 * dispose() frees geometries and materials this burst created. Shared kit materials are never
 * used, so freeing them cannot blank the zoo. The halo stays small: a big one reads as a gem.
 */
import * as THREE from 'three';
import { kit } from '../../engine/kit.js';
import { getWorld } from '../state.js';
import { Settings } from '../settings.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function makeGeo(kind) {
  if (kind === 'gem') return new THREE.OctahedronGeometry(0.55, 0);
  if (kind === 'leaf') return new THREE.BoxGeometry(1, 0.16, 0.62);
  if (kind === 'bubble') return new THREE.IcosahedronGeometry(0.5, 0);
  if (kind === 'flame') { const g = new THREE.ConeGeometry(0.42, 1, 5); g.translate(0, 0.5, 0); return g; }
  if (kind === 'puff') return new THREE.DodecahedronGeometry(0.55, 0);
  if (kind === 'shard') return new THREE.BoxGeometry(1, 0.42, 0.58);
  return new THREE.BoxGeometry(1, 1, 1);
}

/** Where a burst should live: the world's dynamic root, or `fallback` (a model already in the scene). */
export function fxParent(fallback) {
  const w = getWorld();
  if (w && w.dynamicRoot) return w.dynamicRoot;
  return fallback || null;
}

/**
 * Graphics level from Settings 'quality' (low / medium / high)
 * and reduceMotion. Pass the result into the pure counters in spirit-fx-rules.js.
 */
export function fxTune() {
  const quality = Settings.get('quality') === 'low' ? 'low' : Settings.get('quality') === 'medium' ? 'medium' : 'high'; // (the quality table has no particle count any more)
  return { quality, reduceMotion: !!Settings.get('reduceMotion'), particles: quality === 'high' ? 1600 : quality === 'medium' ? 800 : 300 };
}

/**
 * parent: Object3D. cap: instances per shape (one effect never needs many).
 * Returns { spawn, update, dispose, busy, ring, wash, halo, root }.
 */
export function makeBurst(parent, { cap = 72 } = {}) {
  const root = new THREE.Group();
  root.name = 'spirit-fx';
  if (parent) parent.add(root);
  const pools = new Map();
  const owned = [];
  let dead = false;

  function pool(kind, mode) {
    const key = kind + '|' + mode;
    let p = pools.get(key);
    if (p) return p;
    const geo = makeGeo(kind);
    // unlit: full colour day and night (the hatch ceremony's boxes). add: a glow, no lamp.
    const mat = mode === 'add'
      ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
      : mode === 'unlit'
        ? new THREE.MeshBasicMaterial({ color: 0xffffff })
        : kit.toonMat({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, _c.set(0xffffff));
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = mode === 'toon' ? 3 : 4;
    root.add(mesh);
    p = { mesh, mat, geo, list: [] };
    pools.set(key, p);
    owned.push(p);
    return p;
  }

  /**
   * One piece. kind: box | gem | leaf | bubble | flame | puff | shard.
   * additive: a glow (night). unlit: full colour with the lights off (a hatch, a trail).
   * Returns the piece so a caller can script it (`script(p, dt)` replaces physics).
   */
  function spawn(kind, o = {}) {
    if (dead) return null;
    const mode = o.additive ? 'add' : o.unlit ? 'unlit' : 'toon';
    const p = pool(kind || 'box', mode);
    if (p.list.length >= cap) p.list.shift();
    const s = o.s || 0.16;
    const piece = {
      x: o.x || 0, y: o.y || 0, z: o.z || 0,
      vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0,
      rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0,
      sx: o.sx || s, sy: o.sy || s, sz: o.sz || s,
      spin: o.spin || 0, spinY: o.spinY || 0,
      age: 0, life: o.life || 0.8,
      grav: o.grav ?? 9, drag: o.drag || 0, flutter: o.flutter || 0, ph: o.ph || Math.random() * 6.28,
      floor: o.floor === undefined ? null : o.floor, bounce: o.bounce || 0,
      color: o.color ?? 0xffffff, pop: !!o.pop, script: o.script || null, user: o.user || null,
    };
    p.list.push(piece);
    return piece;
  }

  function update(dt) {
    if (dead) return;
    const step = Math.min(0.05, Math.max(0, dt));
    for (const p of pools.values()) {
      const L = p.list;
      for (let i = L.length - 1; i >= 0; i--) {
        const q = L[i];
        q.age += step;
        if (q.age >= q.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
        if (q.script) q.script(q, step);
        else {
          q.vy -= q.grav * step;
          if (q.drag) { const k = Math.exp(-q.drag * step); q.vx *= k; q.vz *= k; }
          const sway = q.flutter ? Math.sin(q.age * 7 + q.ph) * q.flutter : 0;
          q.x += (q.vx + sway) * step;
          q.y += q.vy * step;
          q.z += (q.vz + sway * 0.55) * step;
          q.rx += q.spin * step;
          q.ry += (q.spinY || q.spin * 0.6) * step;
          if (q.floor !== null && q.y < q.floor) {
            q.y = q.floor;
            if (q.bounce && Math.abs(q.vy) > 0.8) { q.vy = -q.vy * q.bounce; q.vx *= 0.65; q.vz *= 0.65; }
            else { q.vy = 0; q.vx *= 0.8; q.vz *= 0.8; }
          }
        }
      }
      const mesh = p.mesh;
      for (let i = 0; i < L.length; i++) {
        const q = L[i];
        const u = q.age / q.life;
        let k = u > 0.7 ? (1 - u) / 0.3 : 1;
        if (q.pop && u > 0.68) {
          const p = (u - 0.68) / 0.32;
          k = p < 0.28 ? 1 + p * 2.4 : Math.max(0, (1 - p) / 0.72) * 1.7;
        }
        _p.set(q.x, q.y, q.z);
        _e.set(q.rx, q.ry, q.rz);
        _q.setFromEuler(_e);
        _s.set(Math.max(0.001, q.sx * k), Math.max(0.001, q.sy * k), Math.max(0.001, q.sz * k));
        mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
        mesh.setColorAt(i, _c.setHex(q.color));
      }
      mesh.count = L.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  function busy() {
    for (const p of pools.values()) if (p.list.length) return true;
    return false;
  }

  /** A flat ring on the ground (not a light pillar). scale 1 = about a metre across. */
  function ring(color = 0xffd23f) {
    const geo = new THREE.RingGeometry(0.82, 1, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.08;
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    root.add(mesh);
    owned.push({ geo, mat, mesh });
    return {
      mesh,
      set(x, z, scale, opacity, y = 0.08) {
        mesh.position.set(x, y, z);
        mesh.scale.setScalar(Math.max(0.001, scale));
        mat.opacity = Math.max(0, opacity);
        mesh.visible = opacity > 0.02;
      },
    };
  }

  /**
   * A flat puddle of light on the grass (additive, eight sides). Night can see it; day stays faint.
   * Opacity is capped so it cannot become a glowing blob.
   */
  function wash(color = 0xffd23f) {
    const geo = new THREE.CircleGeometry(1, 8);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.05;
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    mesh.visible = false;
    root.add(mesh);
    owned.push({ geo, mat, mesh });
    return {
      mesh,
      set(x, z, scale, opacity, y = 0.05) {
        mesh.position.set(x, y, z);
        mesh.scale.setScalar(Math.max(0.001, scale));
        mat.opacity = Math.max(0, Math.min(0.2, opacity));
        mesh.visible = opacity > 0.02;
      },
    };
  }

  /** A low-poly shell of light, drawn from the inside. Keep the scale under about half a metre. */
  function halo(color = 0xffd23f) {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.visible = false;
    root.add(mesh);
    owned.push({ geo, mat, mesh });
    return {
      mesh,
      set(x, y, z, scale, opacity) {
        mesh.position.set(x, y, z);
        mesh.scale.setScalar(Math.max(0.001, scale));
        mat.opacity = Math.max(0, opacity);
        mesh.visible = opacity > 0.02;
      },
    };
  }

  function dispose() {
    if (dead) return;
    dead = true;
    if (root.parent) root.parent.remove(root);
    for (const p of owned) {
      if (p.geo) p.geo.dispose();
      if (p.mat) p.mat.dispose();
      if (p.mesh && p.mesh.dispose) p.mesh.dispose();
    }
    owned.length = 0;
    pools.clear();
  }

  return { spawn, update, dispose, busy, ring, wash, halo, root };
}
