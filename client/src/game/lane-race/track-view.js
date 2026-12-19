/**
 * Đua Mây làn: the road drawn from a shared track (shared/lane-race buildTrack: the server's seed), in the sky over
 * the zoo. Built as if straight (s metres along at z = -s, lane i at x = laneX(i), the rules' height y) and then
 * bent onto the track's path (frameAt: a spiral going down round the zoo, bending both ways, banked into the
 * bends): bend() moves each piece, roadMatrix() places each instance. The height
 * profile, the valleys under the flights (a cooler, darker cloud road: far below), cloud arches over the flight
 * paths, the start and finish arches, cloud islands far below. Kit toon boxes baked by bakeStatic into culled
 * cells (no shadow casters: the group slides under the racers, a treadmill, so the camera and every effect stay
 * by the pack). Obstacles, item boxes (their pixel icon on every face: the player reads what a box gives),
 * seeds and the hazards (storm clouds dropped by the item, a skill's traps) are InstancedMeshes moved here.
 * Built in slices (build(): a generator, one slice per call) so a phone never stalls a frame.
 */
import * as THREE from 'three';
import * as LR from '@shared/lane-race';
import { kit, G, mergeParts, bakeStatic, disposeBaked } from '../../engine/kit.js';
import { C } from '../config.js';
import { drawPixelIcon } from '../../ui/icons.js';

/* ── Colours (warm creams and sand, the zoo's wood and roof red; the valley a cool lavender far below) ── */
export const COL = {
  road: 0xf6e7c8, road2: 0xefd5a4, roadB: 0xf1dfbc, road2B: 0xe9cc97, under: 0x8a6440, rim: 0xe8b04a, rimD: 0xc98f2e, puff: 0xfff6e6, puff2: 0xf3e8d6,
  lump: 0xf4ecde, vroad: 0xb8b3c9, vroad2: 0xaaa5bd, vunder: 0x8e88a3, vrim: 0x9f8fb3,
  hurdle: 0xc8322f, hurdleW: 0xfff3d6, crate: C.WOOD, crateD: C.WOOD_D, crateL: 0xb07a45,
  storm: 0x6f7280, stormD: 0x595c68, bolt: 0xffd23f, pad: 0xe86e8f, padD: 0xb94f6e, seed: 0xffd23f, seedD: 0xc7950f,
  check: 0x33261a, checkW: 0xfff8e7, gold: 0xe8bf4a, boxEdge: 0x4a3320, boxFace: 0xfff8e7,
};
/** The pixel icon of each item box (game-data cloudRace.lane.items): what it gives, at a glance. */
export const ITEM_ICON = { boost: 'lane_boost', bolt: 'bolt', shield: 'shield', magnet: 'lane_magnet', storm: 'lane_storm' };

const SLAB = 2;

/* ── From the straight build to the sky: (s, x, y) of the rules → the world over the zoo ── */
const _F = new THREE.Vector3(), _R = new THREE.Vector3(), _U = new THREE.Vector3(), _N = new THREE.Vector3();
const _B = new THREE.Matrix4(), _X = new THREE.Matrix4(), _p = { x: 0, y: 0, z: 0 };
/** World point of (s, lateral x, height y as the rules have it): the road banked into its bend (flat: not banked). */
export function worldPoint(T, s, x, y, out = {}, flat = false) {
  const f = LR.frameAt(T, s), b = flat ? 0 : f.bank, cb = Math.cos(b), sb = Math.sin(b);
  out.x = f.x - f.tz * cb * x; out.y = f.alt + y + sb * x; out.z = f.z + f.tx * cb * x;
  return out;
}
/**
 * The road's frame at (s, x, y) as a matrix (right, up, back = local x, y, z: a piece built facing -z goes along the
 * road), turned spinY about its up and scaled. pitch: nose up with the road's slope; flat: no bank either.
 */
export function roadMatrix(T, s, x, y, out, spinY = 0, sc = 1, sy = sc, pitch = true, flat = false) {
  const f = LR.frameAt(T, s), b = flat ? 0 : f.bank, cb = Math.cos(b), sb = Math.sin(b);
  _F.set(f.tx, pitch && !flat ? LR.slopeAt(T, s) : 0, f.tz).normalize();
  _R.set(-f.tz * cb, sb, f.tx * cb);
  _U.crossVectors(_R, _F).normalize();
  _R.crossVectors(_F, _U).normalize();
  _B.makeBasis(_R, _U, _N.copy(_F).negate());
  worldPoint(T, s, x, y, _p, flat);
  _B.setPosition(_p.x, _p.y, _p.z);
  if (spinY) _B.multiply(_X.makeRotationY(spinY));
  if (sc !== 1 || sy !== sc) _B.multiply(_X.makeScale(sc, sy, sc));
  return out.copy(_B);
}
const _L = new THREE.Matrix4(), _M = new THREE.Matrix4(), _o = new THREE.Vector3();
/** A piece built straight (at x, y, z = -s, its own turn and size) moved onto the road (userData.flat: no bank). */
function bend(T, m) {
  const s = -m.position.z, flat = !!m.userData.flat;
  _L.compose(_o.set(0, 0, 0), m.quaternion, m.scale);
  roadMatrix(T, s, m.position.x, m.position.y, _M, 0, 1, 1, true, flat).multiply(_L);
  _M.decompose(m.position, m.quaternion, m.scale);
}
const VALLEY_H = -5; // road under this height is a valley road (another tone: far below)

let cloudMats = null;
const cloudMat = c => {
  if (!cloudMats) cloudMats = new Map();
  if (!cloudMats.has(c)) cloudMats.set(c, kit.toonMat({ color: c, emissive: c, emissiveIntensity: 0.38 }));
  return cloudMats.get(c);
};
function proto(key, build) {
  const g = new THREE.Group();
  build(g);
  const m = mergeParts(g, 'lane-race|' + key) || g.children[0];
  return { geo: m.geometry, mat: m.material };
}
const box = (g, w, h, d, color, x, y, z) => kit.mesh(G.box(w, h, d), color, x, y + h / 2, z, g);

/** The material of an item box: its icon on a cream face inside a dark wooden edge (one CanvasTexture). */
const boxMats = new Map();
function boxMat(kind) {
  if (boxMats.has(kind)) return boxMats.get(kind);
  const px = 6, pad = 3 * px, size = 12 * px + pad * 2;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  g.fillStyle = '#4a3320'; g.fillRect(0, 0, size, size);
  g.fillStyle = kind === 'storm' || kind === 'bolt' ? '#f3e8cc' : '#fff8e7'; g.fillRect(px, px, size - 2 * px, size - 2 * px);
  drawPixelIcon(g, ITEM_ICON[kind], pad, pad, px);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  const m = kit.toonMat({ map: tex, flatShading: false, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 });
  boxMats.set(kind, m);
  return m;
}

/**
 * The road of track T. Returns { group, step(), done, … }: call step() until done (each call builds one slice),
 * then use the handles below.
 */
export function trackView(T) {
  const group = new THREE.Group();
  group.name = 'lane-track';
  const R = LR.rng(T.seed ^ 0x5bd1e995);
  const laneX = i => LR.laneX(T, i), hAt = s => LR.hAt(T, s);
  const half = T.half;
  const roadGroup = new THREE.Group();
  group.add(roadGroup);
  const slab = (g, s, x, w, h, len, color, lift = 0) => {
    // every other slab sits a hair higher: the 4 cm where neighbours overlap is never two flat faces in one plane (no z-fight flicker)
    return kit.mesh(G.box(w, h, len), color, x, hAt(s) - h / 2 + lift + (Math.floor(s / SLAB) % 2) * 0.006, -s, g); // bent (slope, bend, bank) in bakeSlice
  };
  const blob = (g, x, y, z, r, color, sx = 1, sy = 1, sz = 1) => {
    const m = kit.mesh(G.dodeca(r), [COL.puff, COL.puff2, COL.lump].includes(color) ? cloudMat(COL.puff) : color, x, y, z, g);
    m.scale.set(sx, sy, sz);
    return m;
  };
  const view = { group, done: false, inst: {}, obsMesh: {}, step: null };
  /** A slice of the road into the road group, baked on its own (one bake of the whole road held a frame ~130 ms). */
  const bakeSlice = g => {
    for (const o of g.children) bend(T, o);
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    roadGroup.add(g);
    bakeStatic(g);
  };

  function* slices() {
    // the road, 64 m a slice: one slab per lane every 2 m (the gap between lanes shows the darker layer: lane lines)
    for (let s0 = -30; s0 < T.length; s0 += 64) {
      const g = new THREE.Group();
      for (let s = s0; s < Math.min(T.length, s0 + 64); s += SLAB) {
        const low = hAt(s) < VALLEY_H;
        const band = Math.floor((s + 1000) / 8) % 2;
        // lanes alternate cream / honey (a lane reads as a lane), a band every 8 m a shade deeper (the road runs by)
        for (let l = 0; l < T.lanes; l++) slab(g, s, laneX(l), T.laneW - 0.22, 0.5, SLAB + 0.04, low ? ((band + l) % 2 ? COL.vroad : COL.vroad2) : l % 2 ? (band ? COL.road2 : COL.road2B) : (band ? COL.road : COL.roadB));
        slab(g, s, 0, half * 2 + 0.2, 0.7, SLAB + 0.04, low ? COL.vunder : COL.under, -0.12);
        for (const side of [-1, 1]) slab(g, s, side * (half + 0.35), 0.7, 0.75, SLAB + 0.04, low ? COL.vrim : Math.floor(s / 4) % 2 ? COL.rim : COL.rimD, 0.18);
        if (s % 4 === 0) {
          const y = hAt(s), air = LR.airAt(T, s), open = !!air;
          for (const side of [-1, 1]) {
            if (!open) blob(g, side * (half + 0.85), y + 0.35, -s, 0.5, (s / 4) % 2 ? COL.puff : COL.puff2, 1.2, 0.7, 1.4);
            if (s % 24 === 0 && !open) blob(g, side * (half + 1.2), y + 0.9, -s, 0.55, COL.puff, 1, 1.2, 1);
          }
          if (s % 8 === 0) blob(g, (R() - 0.5) * half * 1.6, y - 1.5, -s, 1.1 + R() * 0.6, COL.lump, 1.6, 0.7, 1.2);
          // the valley walls: cloud banks rising either side (the drop shows from up on the flight path)
          if (open && s % 12 === 0) for (const side of [-1, 1]) {
            blob(g, side * (half + 2.5 + R() * 2), y + 0.6 + R(), -s, 1.4 + R() * 0.6, COL.puff2, 1.3, 0.9, 1.2);
            if (s % 24 === 0) blob(g, side * (half + 9 + R() * 6), y + 1.5 + R() * 2, -s - 5, 1.8 + R(), COL.puff, 1.4, 0.8, 1.3);
          }
        }
      }
      bakeSlice(g);
      yield;
    }
    const extra = new THREE.Group(); // arches, the start and the finish, the islands below: one more slice
    // flight paths: cloud arches over the path every 34 m (fly through them: the speed shows), never pillars of light
    for (const A of T.airs) {
      for (let s = A.s0 + 18; s < A.s1 - 10; s += 51) {
        const y = LR.yAir(T, A, s);
        for (let k = 0; k <= 10; k++) {
          if (k === 5) continue;
          const a = Math.PI * k / 10;
          blob(extra, Math.cos(a) * (half + 4.5), y - 2.5 + Math.sin(a) * 10.5, -s, 0.5, k % 2 ? COL.puff : COL.puff2, 1.1, 1.1, 0.8);
        }
      }
    }
    // the start and finish arches: chequers across the road and a cloud arch (a gold band at the finish)
    for (const s0 of [8, T.finish]) {
      const y = hAt(s0);
      for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) kit.mesh(G.box(half * 2 / 12, 0.06, 0.8), (i + j) % 2 ? COL.check : COL.checkW, -half + (i + 0.5) * half * 2 / 12, y + 0.03, -s0 - j * 0.8, extra);
      for (let k = 0; k <= 12; k++) {
        const a = Math.PI * k / 12;
        blob(extra, Math.cos(a) * (half + 1.6), y + Math.sin(a) * 7.5, -s0, 0.75, k % 2 ? COL.puff : COL.puff2);
      }
      if (s0 === T.finish) for (let i = 0; i < 10; i++) kit.mesh(G.box(1.2, 0.9, 0.3), i % 2 ? COL.gold : COL.checkW, -5.4 + i * 1.2, y + 7.6, -s0, extra);
    }
    // cloud islands drifting far below and beside (the height shows)
    for (let s = -40; s < T.length + 80; s += 36) {
      for (const side of [-1, 1]) {
        if (R() < 0.35) continue;
        const far = R(), x = side * (20 + far * 40), y = -10 - far * 14, z = -s - R() * 20, r = 2 + R() * 2.5 + far * 2;
        blob(extra, x, y, z, r, COL.puff, 1.6, 0.7, 1.3).userData.flat = true;
        blob(extra, x + r * 0.9, y + 0.5, z + 1, r * 0.7, COL.puff2, 1.4, 0.8, 1.2).userData.flat = true;
      }
    }
    bakeSlice(extra);
    yield;
    instances();
    view.done = true;
  }

  /* ── Obstacles, boxes, seeds, hazards: one InstancedMesh per kind ── */
  const M = new THREE.Matrix4();
  /** An instance at (x, y, z = -s) of the straight build, on the road: turned ry about its up, tipped rx, scaled. */
  function place(mesh, i, x, y, z, rx = 0, ry = 0, sc = 1, sy = sc, pitch = true) {
    roadMatrix(T, -z, x, y, M, ry, sc, sy, pitch);
    if (rx) M.multiply(M2.makeRotationX(rx));
    mesh.setMatrixAt(i, M);
  }
  const M2 = new THREE.Matrix4();
  function instances() {
    const kinds = {
      hurdle: proto('hurdle', g => {
        for (const x of [-1, 1]) box(g, 0.22, 1.0, 0.22, C.WOOD_D, x, 0, 0);
        for (let i = 0; i < 6; i++) box(g, 0.36, 0.32, 0.26, i % 2 ? COL.hurdleW : COL.hurdle, -0.9 + i * 0.36, 0.55, 0);
      }),
      crate: proto('crate', g => {
        box(g, 1.7, 1.1, 1.2, COL.crate, 0, 0, 0);
        box(g, 1.74, 0.14, 1.24, COL.crateD, 0, 0.48, 0);
        box(g, 1.3, 1.0, 1.0, COL.crateL, 0.1, 1.1, 0);
        box(g, 1.34, 0.12, 1.04, COL.crateD, 0.1, 1.55, 0);
        box(g, 0.16, 0.9, 1.26, COL.crateD, -0.6, 0.1, 0);
      }),
      storm: stormProto(),
      pad: proto('pad', g => {
        box(g, 2.1, 0.18, 2.4, COL.padD, 0, 0, 0);
        const m = kit.mesh(G.dodeca(1.0), COL.pad, 0, 0.18, 0, g); m.scale.set(1.0, 0.42, 1.15);
        for (let i = 0; i < 3; i++) box(g, 0.5, 0.08, 0.22, COL.hurdleW, 0, 0.55, 0.5 - i * 0.5);
      }),
      seed: proto('seed', g => {
        kit.mesh(G.ico(0.32), COL.seed, 0, 0, 0, g);
        const m = kit.mesh(G.box(0.16, 0.16, 0.16), COL.seedD, 0, 0.3, 0, g); m.rotation.y = 0.6;
      }),
    };
    view.kinds = kinds;
    const lists = { hurdle: [], crate: [], storm: [], pad: [] };
    for (const o of T.obs) lists[o.type].push(o);
    for (const k of Object.keys(lists)) {
      const list = lists[k];
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(kinds[k].geo, kinds[k].mat, list.length);
      mesh.frustumCulled = false; mesh.castShadow = k !== 'pad'; mesh.receiveShadow = true;
      list.forEach((o, i) => {
        const y = o.type === 'storm' ? LR.stormY(T, o) : hAt(o.s);
        view.obsMesh[o.i] = { mesh, i, x: laneX(o.lane), y, z: -o.s, rx: 0, ry: o.type === 'crate' ? (R() - 0.5) * 0.25 : 0, sc: o.tall ? 1.35 : 1 };
        const b = view.obsMesh[o.i];
        place(mesh, i, b.x, b.y, b.z, b.rx, b.ry, b.sc);
      });
      group.add(mesh);
      view.inst[k] = mesh;
    }
    // seeds
    const seedMesh = new THREE.InstancedMesh(kinds.seed.geo, kinds.seed.mat, Math.max(1, T.seeds.length));
    seedMesh.frustumCulled = false;
    view.seedY = T.seeds.map(sd => LR.seedY(T, sd));
    T.seeds.forEach((sd, i) => place(seedMesh, i, laneX(sd.lane), view.seedY[i], -sd.s));
    group.add(seedMesh);
    view.seedMesh = seedMesh;
    // item boxes, by kind (one material with its icon each)
    view.boxMesh = {};
    const byKind = {};
    for (const b of T.boxes) (byKind[b.kind] = byKind[b.kind] || []).push(b);
    for (const [kind, list] of Object.entries(byKind)) {
      const mesh = new THREE.InstancedMesh(G.box(1.25, 1.25, 1.25), boxMat(kind), list.length);
      mesh.frustumCulled = false; mesh.castShadow = true;
      list.forEach((b, i) => { b._m = { mesh, i }; });
      group.add(mesh);
      view.boxMesh[kind] = mesh;
    }
    // hazards: storm clouds (the item) and traps (a skill) — a small pool each
    const hz = new THREE.InstancedMesh(kinds.storm.geo, kinds.storm.mat, 8);
    hz.frustumCulled = false; hz.count = 0; group.add(hz); view.hzCloud = hz;
    const trap = new THREE.InstancedMesh(G.box(1, 1, 1), kit.toonMat({ color: 0xffffff }), 48);
    trap.frustumCulled = false; trap.count = 0; group.add(trap); view.hzTrap = trap;
  }
  function stormProto() {
    return proto('storm', g => {
      const add = (r, color, x, y, z, sx = 1, sy = 1) => { const m = kit.mesh(G.dodeca(r), color, x, y, z, g); m.scale.set(sx, sy, 1); };
      add(1.0, COL.storm, 0, 0.2, 0, 1.3, 0.85); add(0.75, COL.stormD, -0.8, -0.05, 0.1); add(0.8, COL.storm, 0.8, 0.0, -0.1); add(0.6, COL.stormD, 0.2, 0.75, 0);
      box(g, 0.22, 0.5, 0.22, COL.bolt, -0.15, -1.25, 0.2); box(g, 0.22, 0.45, 0.22, COL.bolt, 0.05, -0.9, 0.2); box(g, 0.2, 0.4, 0.2, COL.bolt, 0.25, -1.6, 0.2);
      box(g, 0.14, 0.14, 0.06, 0x33261a, -0.35, 0.2, 0.95); box(g, 0.14, 0.14, 0.06, 0x33261a, 0.35, 0.2, 0.95); // a cross little face
    });
  }

  const gen = slices();
  view.step = () => { if (!view.done) gen.next(); return view.done; };

  /** An obstacle shrunk away (k 1 = whole, 0 = gone) or a pad squashed (squash > 0). */
  view.setObstacle = (o, k = 1, squash = 0) => {
    const b = view.obsMesh[o.i];
    if (!b) return;
    place(b.mesh, b.i, b.x, b.y, b.z, b.rx, b.ry, b.sc * Math.max(0.0001, k), b.sc * Math.max(0.0001, k) * (1 - squash));
    b.mesh.instanceMatrix.needsUpdate = true;
  };
  /**
   * Per frame near the camera (sCam): seeds spin and bob (taken: a set of indexes, pulled: index → time), boxes
   * spin (a box taken shrinks away until its time back: boxBack(i) → race seconds left, else 0).
   */
  view.frame = (sCam, t, taken, boxBack) => {
    if (!view.done) return;
    const sm = view.seedMesh;
    let dirty = false;
    for (let i = 0; i < T.seeds.length; i++) {
      const sd = T.seeds[i];
      if (sd.s < sCam - 12) continue;
      if (sd.s > sCam + 150) break;
      const gone = taken.has(i);
      place(sm, i, laneX(sd.lane), view.seedY[i] + Math.sin(t * 4 + sd.s) * 0.12, -sd.s, 0, t * 3 + sd.s, gone ? 0.0001 : 1);
      dirty = true;
    }
    if (dirty) sm.instanceMatrix.needsUpdate = true;
    const touched = new Set();
    for (const b of T.boxes) {
      if (b.s < sCam - 12) continue;
      if (b.s > sCam + 160) break;
      const left = boxBack(b.i), k = left > 0.35 ? 0.0001 : left > 0 ? 1 - left / 0.35 : 1;
      place(b._m.mesh, b._m.i, laneX(b.lane), hAt(b.s) + 1.25 + Math.sin(t * 3 + b.s) * 0.15, -b.s, 0.25, t * 1.6 + b.s, Math.max(0.0001, k));
      touched.add(b._m.mesh);
    }
    for (const m of touched) m.instanceMatrix.needsUpdate = true;
  };
  /** The hazards on the road now: [{ kind: 'cloud' | 'trap', s, lane, y, len, color }]. */
  view.hazards = (list, t) => {
    if (!view.done) return;
    let nc = 0, nt = 0;
    for (const z of list) {
      if (z.kind === 'cloud') {
        if (nc >= 8) continue;
        place(view.hzCloud, nc++, laneX(z.lane), z.y + Math.sin(t * 3 + z.id) * 0.2, -z.s, 0, Math.sin(t * 2) * 0.2, 1.15);
      } else if (z.kind === 'trap') {
        if (z.blink) continue;
        // a patch of element-coloured blocks lying across the lane (the skill's own colour)
        const len = z.len || 3, y = hAt(z.s) + 0.12;
        for (let k = 0; k < 6 && nt < 48; k++) {
          const x = laneX(z.lane) + ((k % 3) - 1) * 0.65, zz = -z.s + (Math.floor(k / 3) - 0.5) * len * 0.45;
          place(view.hzTrap, nt, x, y + Math.abs(Math.sin(t * 5 + k)) * 0.12, zz, 0, k + t, 0.42, 0.24);
          view.hzTrap.setColorAt(nt++, new THREE.Color(z.color || 0xffd23f));
        }
      }
    }
    view.hzCloud.count = nc; view.hzCloud.instanceMatrix.needsUpdate = true;
    view.hzTrap.count = nt; view.hzTrap.instanceMatrix.needsUpdate = true;
    if (view.hzTrap.instanceColor) view.hzTrap.instanceColor.needsUpdate = true;
  };
  view.dispose = () => {
    group.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    for (const g of roadGroup.children) disposeBaked(g);
    if (group.parent) group.parent.remove(group);
  };
  return view;
}
