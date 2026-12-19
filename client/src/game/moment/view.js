/**
 * The picture of a Sở Thú moment (server/src/moment; loaded when the first one starts). Everything is drawn from what the server
 * says four times a second and smoothed per frame, nothing is allocated per frame:
 *   penguin    the line of penguins (the zoo's own animal models, posed as a mount is)
 *   banana     the monkeys, and the peels as one instanced mesh
 *   elephant   water drops (one instanced mesh, a fixed pool) thrown from the fence to whoever stands in reach
 *   fireflies  the swarm's spots, glowing sparks of the shared particle pool
 * Sounds are the ones the game already has (cheer, pop, splash). Models and meshes are taken down when the moment ends.
 */
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { getWorld } from '../state.js';
import { animalModel, poseAnimal } from '../mounts.js';
import { onFrame } from '../frame-hooks.js';
import { fxSparks, fxRing } from '../fx.js';
import { Sound } from '../../audio/sound.js';
import { kit, vertexColorMat } from '../../engine/kit.js';
import { facing, turnToward } from './facing.js';

const TURN = 9;          // per second: how fast a walker turns to its way
const SMOOTH = 8;        // per second: how fast a drawn thing follows the server's last place
const DROPS = 28;        // the spray's pool
const PEELS = 10;
let cur = null;          // the moment drawn now: { kind, models: [], peels, drops, off, … }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
const geo = {};

/** A banana peel as ONE merged geometry with vertex colours (about a foot and a half across): a short curved centre with its dark stem,
 *  four floppy petals splayed on the ground, each with a brown tip. */
function peelGeometry() {
  const parts = [], M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion();
  const box = (w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.deleteAttribute('uv');
    M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(M);
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  };
  const Y = 0xf6d33a, Y2 = 0xe3b21c, TIP = 0x7a4a1c, STEM = 0x4e3010;
  // the centre: two short boxes tilted into a shallow arch, the stem stub sticking up at one end
  box(0.16, 0.1, 0.2, Y, 0, 0.07, -0.1, 0.35, 0, 0);
  box(0.16, 0.1, 0.2, Y, 0, 0.07, 0.1, -0.35, 0, 0);
  box(0.09, 0.14, 0.09, STEM, 0, 0.17, -0.2, 0.2, 0, 0);
  // four floppy petals: flat, a little drooped at the outer end, each with a brown tip
  for (let i = 0; i < 4; i++) {
    const a = 0.5 + i * Math.PI / 2 + (i % 2) * 0.25, cs = Math.cos(a), sn = Math.sin(a), len = i % 2 ? 0.26 : 0.32;
    const r = 0.1 + len / 2, rt = 0.1 + len + 0.05;
    box(len, 0.045, 0.2, i % 2 ? Y2 : Y, cs * r, 0.04, sn * r, 0, -a, -0.18);
    box(0.1, 0.05, 0.17, TIP, cs * rt, 0.025, sn * rt, 0, -a, -0.3);
  }
  const g = BufferGeometryUtils.mergeGeometries(parts);
  parts.forEach(q => q.dispose());
  return g;
}

function crewOf(species, n, scale) {
  const w = getWorld(), out = [];
  for (let i = 0; i < n; i++) {
    const a = animalModel(species, scale);
    if (!a) break;
    a.g.visible = false; w.dynamicRoot.add(a.g);
    out.push({ a, x: 0, z: 0, tx: 0, tz: 0, h: 0, vel: 0, seen: false, ph: i * 1.3 });
  }
  return out;
}
const aim = (c, x, z) => { c.tx = x; c.tz = z; if (!c.seen) { c.x = x; c.z = z; c.seen = true; c.a.g.visible = true; } };

/** One frame of a crew: each follows its target and faces the way it goes. */
function walkCrew(crew, dt, now, waddle) {
  const k = Math.min(1, dt * SMOOTH);
  for (const c of crew) {
    if (!c.seen) continue;
    const dx = (c.tx - c.x) * k, dz = (c.tz - c.z) * k, d = Math.hypot(dx, dz);
    c.x += dx; c.z += dz;
    c.vel = dt > 0 ? Math.min(6, d / dt) : 0;
    if (c.vel > 0.15) c.h = turnToward(c.h, facing(0, 0, dx, dz, c.h), Math.min(1, dt * TURN));
    poseAnimal(c.a, c.x, c.z, c.h, c.vel, dt, now / 1000);
    if (waddle) { // penguins roll side to side about their forward axis
      c.a.g.rotation.order = 'YXZ';
      c.a.g.rotation.x = c.vel > 0.15 ? Math.sin(now / 1000 * 9 + c.ph) * 0.14 : 0;
    }
  }
}

function instanced(w, geometry, color, n) {
  const im = new THREE.InstancedMesh(geometry, kit.mat(color), n);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0;
  w.dynamicRoot.add(im);
  return im;
}

const KINDS = {
  penguin: {
    start(d, w) { const s = { crew: crewOf('penguin', d.n || 6, 1) }; return s; },
    upd(s, d) { if (d.m) s.crew.forEach((c, i) => { if (d.m[i * 2] !== undefined) aim(c, d.m[i * 2], d.m[i * 2 + 1]); }); },
    frame(s, dt, now) { walkCrew(s.crew, dt, now, true); },
  },
  banana: {
    start(d, w) {
      geo.peel = geo.peel || peelGeometry();
      const peels = instanced(w, geo.peel, 0xffffff, PEELS);
      peels.material = vertexColorMat().clone(); // lit toon, vertex colours; a slight own glow keeps it seen at night
      peels.material.emissive.set(0x4a3a08);
      return { crew: crewOf('monkey', 3, 1), peels, ids: [], pts: [], glow: 0 };
    },
    upd(s, d) {
      if (d.mk) s.crew.forEach((c, i) => { if (d.mk[i * 2] !== undefined) aim(c, d.mk[i * 2], d.mk[i * 2 + 1]); });
      if (!d.pl) return;
      const n = Math.min(PEELS, d.pl.length / 3);
      for (const id of s.ids) if (!d.pl.some((v, j) => j % 3 === 0 && v === id)) { const old = s.last && s.last.get(id); if (old) { fxSparks(old[0], 0.3, old[1], { count: 6, color: 0xf2c94c, speed: 2, up: 2 }); Sound.at('pop', old[0], old[1], { gain: 0.5 }); } }
      s.ids.length = 0; s.last = new Map(); s.pts.length = 0;
      for (let i = 0; i < n; i++) {
        const id = d.pl[i * 3], x = d.pl[i * 3 + 1], z = d.pl[i * 3 + 2];
        s.ids.push(id); s.last.set(id, [x, z]); s.pts.push([x, z, id]);
      }
      s.peels.count = n;
    },
    /** The peels lie on the ground (each turned its own way), a soft ring and a glint under them keep them seen, by day and night. */
    frame(s, dt, now) {
      walkCrew(s.crew, dt, now);
      const t = now / 1000;
      for (let i = 0; i < s.pts.length; i++) {
        const p = s.pts[i];
        _e.set(0, p[2] * 1.7, 0); _q.setFromEuler(_e);
        _m.compose(_p.set(p[0], 0.02, p[1]), _q, _s.set(1.15, 1.15, 1.15));
        s.peels.setMatrixAt(i, _m);
      }
      s.peels.instanceMatrix.needsUpdate = true;
      s.glow -= dt;
      if (s.glow <= 0) {
        s.glow = 0.45;
        for (const p of s.pts) { fxSparks(p[0], 0.35, p[1], { count: 1, color: 0xfff0a0, speed: 0.4, up: 0.9, dur: 0.9, size: 0.7, glow: 1, min: 1 }); }
        if (s.pts.length) { const p = s.pts[Math.floor(t * 2) % s.pts.length]; fxRing(p[0], p[1], { color: 0xffe24a, from: 0.3, to: 0.9, dur: 0.8 }); }
      }
    },
    stop(s, w) { w.dynamicRoot.remove(s.peels); s.peels.material.dispose(); s.peels.dispose(); },
  },
  elephant: {
    start(d, w) {
      geo.drop = geo.drop || new THREE.BoxGeometry(0.14, 0.14, 0.14);
      const s = { c: d.c, reach: d.reach, rect: d.r, drops: instanced(w, geo.drop, 0x6ec6ff, DROPS), p: new Float32Array(DROPS * 7), next: 0, targets: [], emit: 0, snd: 0 };
      s.drops.count = DROPS;
      for (let i = 0; i < DROPS; i++) { s.p[i * 7 + 6] = -1; _m.makeScale(0, 0, 0); s.drops.setMatrixAt(i, _m); }
      return s;
    },
    upd(s, d) { s.targets = d.h || []; },
    frame(s, dt, now) {
      s.emit -= dt;
      if (s.emit <= 0 && s.targets.length) {
        s.emit = 0.09;
        const j = Math.floor(Math.random() * (s.targets.length / 2)), tx = s.targets[j * 2], tz = s.targets[j * 2 + 1];
        const dx = tx - s.c[0], dz = tz - s.c[1], d = Math.hypot(dx, dz) || 1, r = s.rect;
        const hx = (r[2] - r[0]) / 2, hz = (r[3] - r[1]) / 2, edge = Math.min(hx / (Math.abs(dx / d) || 1e-3), hz / (Math.abs(dz / d) || 1e-3));
        const i = s.next; s.next = (s.next + 1) % DROPS;
        const sx = s.c[0] + dx / d * edge, sz = s.c[1] + dz / d * edge, T = 0.7;
        s.p.set([sx, 1.9, sz, (tx - sx) / T, 0, (tz - sz) / T, 0], i * 7); // pos, velocity (vy set below), age
        s.p[i * 7 + 4] = (0.5 - 1.9 + 4.9 * T * T) / T;
      }
      let live = false;
      for (let i = 0; i < DROPS; i++) {
        const o = i * 7;
        if (s.p[o + 6] < 0 && s.p[o + 1] === 0) continue;
        s.p[o + 6] += dt;
        s.p[o + 4] -= 9.8 * dt;
        s.p[o] += s.p[o + 3] * dt; s.p[o + 1] += s.p[o + 4] * dt; s.p[o + 2] += s.p[o + 5] * dt;
        const dead = s.p[o + 1] < 0.1 || s.p[o + 6] > 1.5;
        if (dead) { if (s.p[o + 1] < 0.4) fxSparks(s.p[o], 0.2, s.p[o + 2], { count: 2, color: 0x9fdcff, speed: 1.2, up: 1.2, dur: 0.4, min: 1 }); s.p[o + 1] = 0; s.p[o + 6] = -1; _m.makeScale(0, 0, 0); }
        else { _m.makeTranslation(s.p[o], s.p[o + 1], s.p[o + 2]); live = true; }
        s.drops.setMatrixAt(i, _m);
      }
      s.drops.instanceMatrix.needsUpdate = live || s.drops.instanceMatrix.needsUpdate;
      s.snd -= dt;
      if (s.targets.length && s.snd <= 0) { s.snd = 2.2; Sound.at('splash', s.c[0], s.c[1], { gain: 0.5 }); }
    },
    stop(s, w) { w.dynamicRoot.remove(s.drops); s.drops.dispose(); },
  },
  fireflies: {
    start() { return { spots: [], glow: 0 }; },
    upd(s, d) {
      if (!d.sp) return;
      const now = new Map();
      for (let i = 0; i < d.sp.length; i += 3) now.set(d.sp[i], [d.sp[i + 1], d.sp[i + 2]]);
      for (const [id, p] of s.spots) if (!now.has(id)) { fxSparks(p[0], 1, p[1], { count: 14, color: 0xffe27a, speed: 2.5, up: 2, glow: 1 }); fxRing(p[0], p[1], { color: 0xffe27a, to: 2, dur: 0.7 }); Sound.at('pop', p[0], p[1], { gain: 0.5 }); }
      s.spots = now;
    },
    frame(s, dt) {
      s.glow -= dt;
      if (s.glow > 0) return;
      s.glow = 0.35;
      for (const p of s.spots.values()) fxSparks(p[0], 0.8 + Math.random() * 0.8, p[1], { count: 2, color: 0xffe27a, speed: 0.4, up: 0.3, dur: 1.1, size: 0.8, glow: 1, min: 1 });
    },
  },
};

function stop() {
  if (!cur) return;
  const w = getWorld(), k = KINDS[cur.kind];
  cur.off();
  if (w) { if (k.stop) k.stop(cur.s, w); for (const c of cur.s.crew || []) w.dynamicRoot.remove(c.a.g); }
  cur = null;
}

/** Where the moment is happening (its centre, else its first crew member): the place its sounds come from. */
function spot() {
  const s = cur && cur.s;
  if (!s) return null;
  if (s.c) return s.c;
  const c = s.crew && s.crew.find(m => m.seen);
  return c ? [c.x, c.z] : null;
}

/** MSG.MOMENT of the room. */
export function moment(d) {
  const w = getWorld();
  if (d.op === 'end') { const at = spot(); stop(); if (at) Sound.at('cheer', at[0], at[1], { gain: 0.3 }); return; }
  if (d.op === 'joined') { Sound.play('cheer', { gain: 0.6 }); return; }
  if (!w || !w.dynamicRoot || !KINDS[d.kind]) return;
  if (d.op === 'start') {
    stop();
    const k = KINDS[d.kind], s = k.start(d, w);
    cur = { kind: d.kind, s, off: onFrame('moment', (dt, now) => { if (cur) k.frame(cur.s, Math.min(dt, 0.1), now); }) };
  }
  if (cur && cur.kind === d.kind) KINDS[d.kind].upd(cur.s, d);
  if (d.op === 'start') { const at = spot(); if (at) Sound.at('cheer', at[0], at[1], { gain: 0.25 }); }
}

/** A new room: whatever was drawn goes. */
export function reset() { stop(); }
