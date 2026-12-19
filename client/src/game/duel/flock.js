/**
 * Crowds (combo-act.js): many small copies of one beast, or of one thing (an egg, a banana), in one or two draw calls: a
 * beast's model as it stands, its parts folded into one mesh, instanced; they hop like toys. Made before they are shown
 * (ready.js), kept until the screen is closed.
 */
import * as THREE from 'three';
import { canMerge, mergeCopies } from '../../engine/kit.js';
import { makeBeast } from './beast.js';
import { prop, isProp } from './props.js';
import { E } from './clock.js';

const MOST = 28, PI = Math.PI, TAU = PI * 2;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const made = new Map(); // id → Flock
/** A repeatable throw of the dice, 0..1. */
const dice = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

class Flock {
  constructor(id) {
    const list = isProp(id) ? thing(id) : beast(id);
    this.list = list.map(({ geometry, material }) => {
      const im = new THREE.InstancedMesh(geometry, material, MOST);
      im.frustumCulled = false; im.castShadow = im.receiveShadow = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return im;
    });
    this.n = 0; this.max = 0;
  }
  open(scene, n) { for (const m of this.list) scene.add(m); this.max = Math.min(MOST, n); this.n = 0; return this; }
  /** One of them: where, the way it looks, how it is tipped, how big. */
  put(x, y, z, turn = 0, tip = 0, size = 1, roll = 0) {
    if (this.n >= MOST) return;
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(roll, turn, tip, 'YXZ')), _s.setScalar(Math.max(0.001, size)));
    for (const m of this.list) m.setMatrixAt(this.n, _m);
    this.n++;
  }
  end() { for (const m of this.list) { m.count = this.n; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); m.instanceMatrix.needsUpdate = true; } this.n = 0; }
  close() { for (const m of this.list) if (m.parent) m.parent.remove(m); }
  free() { this.close(); for (const m of this.list) { m.dispose(); m.geometry.dispose(); } }
}
/** A beast about 1 m long, on its feet, in as few meshes as its materials. */
function beast(id) {
  const b = makeBeast(id, { picture: true }), meshes = [];
  b.fit(1);
  b.body.scale.setScalar(b.unit);
  b.root.updateMatrixWorld(true);
  b.a.g.traverse(o => { if (canMerge(o, true)) { let seen = true; for (let p = o; p; p = p.parent) if (!p.visible) seen = false; if (seen) meshes.push(o); } });
  const out = mergeCopies(meshes, b.root, () => true);
  out.sort((x, y) => y.geometry.attributes.position.count - x.geometry.attributes.position.count);
  for (const m of out.slice(2)) m.geometry.dispose();
  return out.slice(0, 2);
}
function thing(kind) {
  const scene = new THREE.Group(), g = prop(kind, scene), m = g.mesh;
  const geometry = m.geometry.clone();
  g.free();
  return [{ geometry, material: m.material }];
}
/** The crowd of this beast or thing (made now if it was not). */
export function flockOf(id) { let f = made.get(id); if (!f) made.set(id, f = new Flock(id)); return f; }
export const hasFlock = id => made.has(id);
export function freeFlocks() { for (const f of made.values()) f.free(); made.clear(); }

/** Where the ray through a screen spot (-1..1) meets the table, so a path is laid on what is seen, on any screen shape. */
function onTable(cam, nx, ny, out) {
  cam.updateMatrixWorld();
  _p.set(nx, ny, 0.5).unproject(cam).sub(cam.position);
  const t = -cam.position.y / _p.y;
  return out.set(cam.position.x + _p.x * t, 0, cam.position.z + _p.z * t);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** How they move: `f` the crowd, `k` 0..1, `p` the beat's numbers, `act` combo-act.js. */
export const WAYS = {
  /** A stampede from the caller's side over the other's row and away (`across`: along the other's row, from the left). */
  run(f, k, p, act) {
    const me = act.cast.me.home, foe = act.cast.foe.home, dir = foe.z < me.z ? -1 : 1, size = p.size ?? 0.8;
    for (let i = 0; i < f.max; i++) {
      const late = dice(i * 3 + (p.seed || 0)) * 0.34, u = (k - late) / 0.66;
      if (u <= 0 || u >= 1) continue;
      const hop = Math.abs(Math.sin(u * PI * 6 + i * 1.3)), wide = p.wide ?? 4.2, lane = (dice(i * 7 + 1 + (p.seed || 0)) - 0.5) * wide, tip = Math.cos(u * PI * 12 + i * 2.6) * 0.16, s = size * (0.8 + dice(i * 5) * 0.4);
      // across: a line over the board as it is seen (a little down the screen, so they come at the camera), faces
      // three-quarters to the camera, never backs
      if (p.across) {
        const cam = act.show.stage.camera, at = p.at ?? 0, slope = p.slope ?? 0.12, A = onTable(cam, -1.2, at + slope, _a), B = onTable(cam, 1.2, at - slope, _b);
        const turn = -Math.atan2(B.z - A.z, B.x - A.x) - (p.yaw ?? 0.3);
        f.put(A.x + (B.x - A.x) * u, 0.06 + hop * 0.3, A.z + (B.z - A.z) * u + lane * 0.25, turn, tip, s);
      }
      else f.put(lane, 0.06 + hop * 0.3, me.z - dir * 2.6 + dir * u * 8.5, dir < 0 ? PI / 2 : -PI / 2, tip, s);
    }
  },
  /** Out of the sky onto the cards of a group (`onto`), each bouncing once, then they lie there. */
  rain(f, k, p, act) {
    const spots = act.spots(p.onto || 'hits'), wide = p.spread ?? 0.5;
    for (let i = 0; i < f.max; i++) {
      const u = (k - dice(i * 3 + (p.seed || 0)) * 0.55) / 0.4, at = spots[i % spots.length];
      if (u <= 0) continue;
      const fall = Math.min(1, u / 0.55), on = Math.min(1, Math.max(0, (u - 0.55) / 0.45)), gone = k > 0.88 ? (1 - k) / 0.12 : 1;
      f.put(at.x + (dice(i * 7) - 0.5) * 2 * wide, 0.12 + 6 * (1 - E.in(fall)) + E.hop(on) * 0.5, at.z + (dice(i * 11) - 0.5) * 2 * wide, dice(i) * TAU + u * 3, 0, (p.size ?? 1) * gone, (1 - on) * u * 6);
    }
  },
  /** Thrown from the cards that made it onto a group's, one after the other. */
  lob(f, k, p, act) {
    const spots = act.spots(p.onto || 'hits'), me = act.cast.me.home, high = p.high ?? 2.6;
    for (let i = 0; i < f.max; i++) {
      const u = (k - i / f.max * 0.5) / 0.5, at = spots[i % spots.length];
      if (u <= 0 || u >= 1) continue;
      f.put(me.x + (at.x - me.x) * u + (dice(i) - 0.5) * 0.5, 0.3 + E.hop(u) * high, me.z + (at.z - me.z) * u, i + u * 8, u * 9, p.size ?? 1);
    }
  },
  /** On the cards of a group: jumping up and down on them. */
  dance(f, k, p, act) {
    const spots = act.spots(p.onto || 'hits'), s = p.size ?? 0.7;
    for (let i = 0; i < f.max; i++) {
      const at = spots[i % spots.length], u = k * 5 + dice(i), come = Math.min(1, Math.max(0, (k - dice(i * 3) * 0.2) / 0.22)), go = k > 0.85 ? (k - 0.85) / 0.15 : 0, hop = Math.abs(Math.sin(u * PI));
      f.put(at.x + (dice(i * 7) - 0.5) * 1.1, 0.1 + hop * 0.5 + (1 - E.out(come)) * 5 + go * go * 5, at.z + (dice(i * 11) - 0.5) * 1.2, -PI / 2 + (dice(i * 13) - 0.5) * 1.1, Math.sin(u * TAU) * 0.2, s * (0.85 + dice(i * 5) * 0.3)); // (facing the camera, a little each way)
    }
  },
  /** Running in from every edge to the cards of a group, where they stay and roar. */
  pounce(f, k, p, act) {
    const spots = act.spots(p.onto || 'set'), s = p.size ?? 1;
    for (let i = 0; i < f.max; i++) {
      const at = spots[i % spots.length], a = -PI * (0.1 + 0.8 * ((i * 0.618 + 0.3) % 1)), u = Math.min(1, Math.max(0, (k - dice(i * 3) * 0.15) / 0.35)), e = E.out(u), x = at.x + Math.cos(a) * 5 * (1 - e) + Math.cos(a) * 0.5, z = at.z + Math.sin(a) * 4 * (1 - e) + Math.sin(a) * 0.4, rear = u >= 1 ? Math.max(0, Math.sin((k - 0.5) * PI * 2.4)) : 0, go = k > 0.88 ? 1 - (k - 0.88) / 0.12 : 1;
      f.put(x, 0.1 + E.hop(u) * 1.1, z, Math.atan2(Math.sin(a), -Math.cos(a)), rear * 0.5 + (1 - u) * 0.2, s * go);
    }
  },
  /** A swarm round a spot that goes from one group to another. */
  swarm(f, k, p, act) {
    const a = act.spots(p.from || 'set')[0], b = act.spots(p.onto || 'hits')[0], u = E.both(Math.min(1, k * 1.25)), x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
    for (let i = 0; i < f.max; i++) { const w = i * 2.4 + k * 30, r = (p.spread ?? 0.9) * (0.4 + 0.6 * dice(i)); f.put(x + Math.cos(w) * r, 0.7 + Math.sin(k * 40 + i) * 0.3 + (i % 3) * 0.2, z + Math.sin(w) * r, -w - PI / 2, 0, p.size ?? 1.2); }
  },
  /** Round and up, out of the middle, like a fountain. */
  fountain(f, k, p, act) {
    const at = act.cast.me.home;
    for (let i = 0; i < f.max; i++) { const u = (k - i / f.max * 0.4) / 0.6, a = i * 2.4; if (u <= 0 || u >= 1) continue; f.put(at.x + Math.cos(a) * 2.6 * u, 0.2 + E.hop(u) * 3, at.z + Math.sin(a) * 2 * u, a + u * 6, u * 5, p.size ?? 1); }
  },
};
