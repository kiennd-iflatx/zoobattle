/**
 * Walk trail: flat chevrons lying on the ground along the rest of a walk the player started by a tap
 * (AutoWalk.route), flowing towards the target, with a ring and a bouncing arrow on it.
 * One InstancedMesh of chevrons + a ring + an arrow = 3 draw calls, plain MeshBasicMaterial, nothing
 * allocated per frame; hidden (and free) when nobody walks this way.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getWorld } from './state.js';
import { app } from './player.js';
import { AutoWalk } from './auto-walk.js';

const MAX = 40;        // chevrons
const SPACING = 0.9;   // m between two
const FLOW = 0.9;      // m/s they drift towards the target
const LIFT = 0.1;      // m over the ground
const NEAR = 0.7;      // none closer to the walker than this (fades in up to 1.5)
const END_GAP = 0.9;   // none closer to the target than this
const DARK = 0xd9c9a0, SUN = 0xfff0b8; // pale cream: the edge is barely darker than the fill

const paint = (g, hex) => {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
/** A flat polygon (x, z pairs as triangles) at height y. */
const flat = (tris, y, k = 1) => {
  const g = new THREE.BufferGeometry(), p = [];
  for (const [x, z] of tris) p.push((x + 0.05) * k - 0.05, y, z * k);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return g;
};
// A chevron pointing +X: two arms
const T = [0.26, 0], R = [-0.10, 0.28], Rb = [-0.20, 0.28], N = [0.14, 0], Lb = [-0.20, -0.28], L = [-0.10, -0.28];
const CHEV = [T, R, Rb, T, Rb, N, T, N, Lb, T, Lb, L];

const chevGeo = mergeGeometries([paint(flat(CHEV, 0, 1.1), DARK), paint(flat(CHEV, 0.012, 1), SUN)]);
const ringGeo = mergeGeometries([
  paint(new THREE.RingGeometry(0.95, 1.05, 32).rotateX(-Math.PI / 2), DARK),
  paint(new THREE.RingGeometry(0.84, 0.95, 32).rotateX(-Math.PI / 2).translate(0, 0.012, 0), SUN),
]);
const arrowGeo = mergeGeometries([
  paint(new THREE.ConeGeometry(0.34, 0.5, 4).rotateX(Math.PI).translate(0, 0.25, 0).scale(1.1, 1.1, 1.1), DARK),
  paint(new THREE.ConeGeometry(0.34, 0.5, 4).rotateX(Math.PI).translate(0, 0.25, 0), SUN),
].map(g => g.toNonIndexed()));

const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const chevrons = new THREE.InstancedMesh(chevGeo, mat, MAX);
const ring = new THREE.Mesh(ringGeo, mat);
const arrow = new THREE.Mesh(arrowGeo, mat);
for (const m of [chevrons, ring, arrow]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 2; }
chevrons.count = 0;
const group = new THREE.Group();
group.add(chevrons, ring, arrow);
group.visible = false;

let clock = 0;
const mArr = chevrons.instanceMatrix.array;

/** Call once a frame with the real seconds passed. */
export function updateWalkTrail(dt) {
  const route = AutoWalk.route, world = getWorld(), me = app.player;
  if (!route || !route.tapped || !world || !me || app.screen !== 'game') { group.visible = false; return; }
  if (group.parent !== world.dynamicRoot) world.dynamicRoot.add(group);
  group.visible = true;
  clock += dt;
  const gy = (x, z) => (world.lifts.length ? world.liftAt(x, z) : 0) + LIFT;

  const path = route.path, p = me.g.position, tgt = route.target;
  let i = Math.max(1, AutoWalk.leg);
  // The remaining polyline: me → path[i] → … → last. Total length first.
  let total = 0, px = p.x, pz = p.z;
  for (let j = i; j < path.length; j++) { total += Math.hypot(path[j].x - px, path[j].z - pz); px = path[j].x; pz = path[j].z; }

  // Walk the polyline once, dropping a chevron every SPACING (drifting by FLOW)
  const shift = (clock * FLOW) % SPACING;
  const end = Math.min(total - END_GAP, (MAX - 1) * SPACING + shift);
  let n = 0, ax = p.x, az = p.z, segStart = 0, j = i;
  let bx = path[j].x, bz = path[j].z, segLen = Math.hypot(bx - ax, bz - az);
  for (let s = shift; s <= end && n < MAX; s += SPACING) {
    while (s > segStart + segLen && j < path.length - 1) { segStart += segLen; ax = bx; az = bz; j++; bx = path[j].x; bz = path[j].z; segLen = Math.hypot(bx - ax, bz - az); }
    const f = segLen > 1e-6 ? Math.min(1, Math.max(0, (s - segStart) / segLen)) : 0;
    const x = ax + (bx - ax) * f, z = az + (bz - az) * f;
    const dx = bx - ax, dz = bz - az;
    const th = -Math.atan2(dz, dx);
    const grow = 1.2 * Math.min(1, Math.max(0, (s - NEAR) / 0.8)) * Math.min(1, Math.max(0, (end - s) / 6 + 0.1));
    const c = Math.cos(th) * grow, sn = Math.sin(th) * grow, o = n * 16;
    mArr[o] = c; mArr[o + 1] = 0; mArr[o + 2] = -sn; mArr[o + 3] = 0;
    mArr[o + 4] = 0; mArr[o + 5] = grow; mArr[o + 6] = 0; mArr[o + 7] = 0;
    mArr[o + 8] = sn; mArr[o + 9] = 0; mArr[o + 10] = c; mArr[o + 11] = 0;
    mArr[o + 12] = x; mArr[o + 13] = gy(x, z); mArr[o + 14] = z; mArr[o + 15] = 1;
    n++;
  }
  chevrons.count = n;
  chevrons.visible = n > 0;
  chevrons.instanceMatrix.needsUpdate = true;

  const ty = gy(tgt.x, tgt.z);
  const pulse = 1 + 0.08 * Math.sin(clock * 5);
  ring.visible = true; arrow.visible = true;
  ring.position.set(tgt.x, ty, tgt.z); ring.scale.set(pulse * 0.7, 1, pulse * 0.7);
  arrow.position.set(tgt.x, ty + 0.5 + 0.22 * Math.abs(Math.sin(clock * 4)), tgt.z);
  arrow.rotation.y = clock * 1.5;
}
