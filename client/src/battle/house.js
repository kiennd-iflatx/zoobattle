/**
 * The house the attackers paint: the homestead cabin (game/homestead/cabin.js buildCabin), scaled up and folded into
 * ONE mesh with vertex colours, so the paint is a few vertex colours changed per blow (one draw call, no texture).
 *
 * The cabin's outer shell (four walls with their gables, two roof slopes) is cut into cells of about a metre. Every
 * triangle of the cabin belongs to the cell nearest to it on that shell; the triangles of one cell sit side by side in
 * the buffer, so painting a cell uploads one small range. Coverage = painted area / shell area.
 *   house.paintAt(p, color, amount, kind) → cells painted   (p: a point on or by the house, world)
 *   house.coverage()  0..1     house.flood(t)  the win: every cell bright, a colour wave up the walls
 *   house.surfacePoint(fromX, fromZ, h)   where a beast standing there would hit the wall
 */
import * as THREE from 'three';
import { buildCabin, ROOF } from '../game/homestead/cabin.js';
import { vertexColorMat } from '../engine/kit.js';
import { LAYOUT, PAINT } from './config.js';

const S = LAYOUT.houseScale;
const B = { x: 0, z: 0, w: 7, d: 8, wall: 0.4, height: 3, door: { side: '+x', at: -0.2, w: 1.5 } };
export const HOUSE = {
  hx: (B.w / 2) * S, hz: (B.d / 2) * S, eave: ROOF.eave * S, ridge: (ROOF.eave + ROOF.rise) * S, roofHalf: ROOF.half * S,
};
// what blocks walking: the walls + porch (the porch steps reach ~2.3 m past the east wall)
HOUSE.block = { x1: -HOUSE.hx - 0.3, x2: HOUSE.hx + 2.4, z1: -HOUSE.hz - 0.3, z2: HOUSE.hz + 0.3 };

const _c = new THREE.Color();

export function buildHouse(parent) {
  const cab = buildCabin(B);
  const root = cab.root;
  root.scale.setScalar(S);
  root.updateMatrixWorld(true);
  // ── every opaque triangle of the cabin in world space, with its colour ──
  const tris = [];
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const inRoom = (x, y, z) => Math.abs(x) < HOUSE.hx - 0.42 * S && Math.abs(z) < HOUSE.hz - 0.42 * S && y < B.height * S - 0.05 && y > 0.2;
  root.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || !o.visible) return;
    const m = o.material;
    if (m.transparent || !m.color) return;
    const g = o.geometry, pos = g.attributes.position, col = g.attributes.color, idx = g.index;
    const cnt = idx ? idx.count : pos.count;
    const glow = m.emissive && m.emissiveIntensity > 0.5;
    for (let i = 0; i + 2 < cnt; i += 3) {
      const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
      pa.fromBufferAttribute(pos, ia).applyMatrix4(o.matrixWorld);
      pb.fromBufferAttribute(pos, ib).applyMatrix4(o.matrixWorld);
      pc.fromBufferAttribute(pos, ic).applyMatrix4(o.matrixWorld);
      e1.subVectors(pb, pa); e2.subVectors(pc, pa); n.crossVectors(e1, e2);
      const area = n.length() / 2;
      if (area < 1e-6) continue;
      n.normalize();
      const cx = (pa.x + pb.x + pc.x) / 3, cy = (pa.y + pb.y + pc.y) / 3, cz = (pa.z + pb.z + pc.z) / 3;
      if (n.y < -0.6 && cy < 0.3) continue;            // bottoms on the ground
      if (inRoom(cx, cy, cz)) continue;                // inside the room: never seen
      const cols = [ia, ib, ic].map(k => (col ? [col.getX(k), col.getY(k), col.getZ(k)] : (_c.copy(m.color), [_c.r, _c.g, _c.b])));
      const t = { p: [pa.x, pa.y, pa.z, pb.x, pb.y, pb.z, pc.x, pc.y, pc.z], c: cols, n: [n.x, n.y, n.z], area, cx, cy, cz, glow };
      // the two triangles of one box face go to the same cell (no half-painted faces): the pair's middle decides
      const prev = tris[tris.length - 1];
      if (prev && prev.mesh === o && !prev.paired && prev.n[0] * t.n[0] + prev.n[1] * t.n[1] + prev.n[2] * t.n[2] > 0.995) {
        const A = prev.area + t.area, mx = (prev.cx * prev.area + cx * area) / A, my = (prev.cy * prev.area + cy * area) / A, mz = (prev.cz * prev.area + cz * area) / A;
        prev.cx = t.cx = mx; prev.cy = t.cy = my; prev.cz = t.cz = mz; prev.paired = t.paired = true;
      }
      t.mesh = o;
      tris.push(t);
    }
  });
  for (const t of tris) t.mesh = null;
  // the cabin's own meshes are not drawn: free them
  root.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.userData.shared) { /* geometries may be cached by kit: leave them */ } });

  // ── cells of the shell ──
  const cells = [], byKey = new Map();
  const cellOf = (side, iu, iv) => {
    const k = `${side}|${iu}|${iv}`;
    let c = byKey.get(k);
    if (!c) { c = { key: k, side, iu, iv, tris: [], area: 0, shell: 0, paint: 0, color: null, flash: 0, u: 0, v: 0, x: 0, y: 0, z: 0, start: 0, count: 0 }; byKey.set(k, c); cells.push(c); }
    return c;
  };
  const { hx, hz, eave } = HOUSE;
  for (const t of tris) {
    let side, u, v, size;
    const roofish = t.cy >= eave - 0.2 && t.n[1] > 0.25;
    if (roofish) { side = t.cx >= 0 ? 'roofE' : 'roofW'; u = t.cz; v = Math.abs(t.cx); size = PAINT.roofCell; }
    else if (t.cy > eave - 0.05 && Math.abs(t.n[2]) > 0.6) { side = t.cz >= 0 ? 'S' : 'N'; u = t.cx; v = t.cy; size = PAINT.wallCell; }
    else {
      const ax = Math.abs(t.cx) / hx, az = Math.abs(t.cz) / hz;
      if (t.cx > hx - 0.3 && t.cx > 0 && Math.abs(t.cz) < hz + 0.2) side = 'E';
      else if (ax >= az) side = t.cx >= 0 ? 'E' : 'W'; else side = t.cz >= 0 ? 'S' : 'N';
      u = side === 'E' || side === 'W' ? t.cz : t.cx; v = t.cy; size = PAINT.wallCell;
    }
    const c = cellOf(side, Math.floor(u / size), Math.floor(v / size));
    c.tris.push(t);
    // a face that looks outward is shell (what coverage counts)
    const out = roofish || side === 'E' ? (roofish ? t.n[1] > 0.25 : t.n[0] > 0.5) : side === 'W' ? t.n[0] < -0.5 : side === 'S' ? t.n[2] > 0.5 : t.n[2] < -0.5;
    if (out) c.shell += t.area;
    c.area += t.area;
  }
  // cells too small to see on their own join their nearest neighbour on the same side (no speck can hold the last %)
  for (const c of cells) {
    let sx = 0, sy = 0, sz = 0;
    for (const t of c.tris) { sx += t.cx * t.area; sy += t.cy * t.area; sz += t.cz * t.area; }
    c.x = sx / c.area; c.y = sy / c.area; c.z = sz / c.area;
  }
  const minShell = 0.25 * PAINT.wallCell * PAINT.wallCell;
  for (const c of cells) {
    if (c.shell >= minShell || !c.tris.length) continue;
    let best = null, bd = Infinity;
    for (const o of cells) {
      if (o === c || o.side !== c.side || o.shell < minShell || !o.tris.length) continue;
      const d = (o.x - c.x) ** 2 + (o.y - c.y) ** 2 + (o.z - c.z) ** 2;
      if (d < bd) { bd = d; best = o; }
    }
    if (best) { best.tris.push(...c.tris); best.shell += c.shell; best.area += c.area; c.tris = []; c.shell = 0; c.area = 0; }
  }
  const live = cells.filter(c => c.tris.length);
  // ── one geometry, the triangles cell by cell ──
  const nv = live.reduce((s, c) => s + c.tris.length * 3, 0);
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3);
  const base = new Float32Array(nv * 3);
  let v = 0;
  for (const c of live) {
    c.start = v;
    for (const t of c.tris) {
      for (let k = 0; k < 3; k++) {
        P.set(t.p.slice(k * 3, k * 3 + 3), v * 3); N.set(t.n, v * 3); C.set(t.c[k], v * 3); base.set(t.c[k], v * 3);
        v++;
      }
    }
    c.count = v - c.start;
    c.tris = null;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  const colAttr = new THREE.BufferAttribute(C, 3);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('color', colAttr);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, vertexColorMat());
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.name = 'battle-house';
  parent.add(mesh);
  const total = live.reduce((s, c) => s + c.shell, 0);
  let painted = 0;
  const dirty = new Set();

  function shade(c, k) {
    // the paint over the cell's own colours: its light and dark keep (planks, shingles still read), tinted strongly
    const o = c.start * 3, n3 = c.count * 3, col = c.color, fl = c.flash;
    for (let i = 0; i < n3; i += 3) {
      const r = base[o + i], g = base[o + i + 1], b = base[o + i + 2];
      const lum = 0.55 + 0.45 * Math.min(1.25, (r * 0.3 + g * 0.55 + b * 0.15) / 0.55);
      let R = r + (col.r * lum - r) * k, G = g + (col.g * lum - g) * k, Bb = b + (col.b * lum - b) * k;
      if (fl > 0) { R += (1 - R) * fl; G += (1 - G) * fl; Bb += (1 - Bb) * fl; }
      C[o + i] = R; C[o + i + 1] = G; C[o + i + 2] = Bb;
    }
    dirty.add(c);
  }

  /** Paint `amount` cells (fractions carry over in `carry`) nearest to p on its side, then anywhere near. */
  function paintAt(p, color, amount, side = null) {
    const got = [];
    let n = Math.floor(amount + (Math.random() < amount % 1 ? 1 : 0));
    if (n <= 0) return got;
    const sd = side || sideOf(p);
    const cand = live.filter(c => c.paint < 1);
    if (!cand.length) return got;
    cand.sort((a, b) => score(a, p, sd) - score(b, p, sd));
    for (const c of cand.slice(0, n)) {
      c.paint = 1; c.color = new THREE.Color(color).offsetHSL((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.08);
      c.flash = 1;
      painted += c.shell;
      got.push(c);
    }
    return got;
  }
  const score = (c, p, sd) => {
    const d = Math.hypot(c.x - p.x, (c.y - p.y) * 1.2, c.z - p.z);
    return d + (c.side === sd ? 0 : 3.5) + Math.random() * 0.8;
  };
  function sideOf(p) {
    if (p.y > HOUSE.eave + 0.3) return p.x >= 0 ? 'roofE' : 'roofW';
    const ax = Math.abs(p.x) / (HOUSE.hx + 1), az = Math.abs(p.z) / (HOUSE.hz + 1);
    return ax >= az ? (p.x >= 0 ? 'E' : 'W') : (p.z >= 0 ? 'S' : 'N');
  }

  /** Where a beast at (x, z) whose blow lands at height h hits the house (the nearest point of the walls, or the roof for a flier). */
  function surfacePoint(x, z, h) {
    const bx = Math.max(-HOUSE.hx, Math.min(HOUSE.hx, x)), bz = Math.max(-HOUSE.hz, Math.min(HOUSE.hz, z));
    let px = bx, pz = bz;
    if (Math.abs(x) <= HOUSE.hx && Math.abs(z) <= HOUSE.hz) { px = x; pz = z; }
    return { x: px, y: h, z: pz };
  }
  /** A point on the roof above (x, z) (fliers land on it). */
  function roofY(x, z) {
    const ax = Math.abs(x);
    if (ax > HOUSE.roofHalf || Math.abs(z) > HOUSE.hz + 0.6) return 0;
    return HOUSE.ridge - (HOUSE.ridge - HOUSE.eave) * (ax / HOUSE.roofHalf);
  }

  let floodT = -1;
  function update(dt) {
    for (const c of live) {
      if (c.flash > 0) { c.flash = Math.max(0, c.flash - dt * 3.2); shade(c, 1); }
    }
    if (floodT >= 0) {
      floodT += dt;
      const front = floodT * 4.5; // m/s up the walls
      for (const c of live) {
        const h = c.y + (c.side.startsWith('roof') ? 1.5 : 0);
        const w = Math.max(0, 1 - Math.abs(front - h) / 1.6);
        if (w > 0) { c.flash = Math.max(c.flash, w * 0.65); shade(c, 1); }
      }
    }
    if (dirty.size) {
      colAttr.clearUpdateRanges();
      for (const c of dirty) colAttr.addUpdateRange(c.start * 3, c.count * 3);
      colAttr.needsUpdate = true;
      dirty.clear();
    }
  }
  /** The win: every cell left takes one of the colours already on the house, and a bright wave runs up. */
  function flood(colors) {
    const pal = colors.length ? colors : [0xf26b3a];
    for (const c of live) if (c.paint < 1) { c.paint = 1; c.color = new THREE.Color(pal[Math.floor(Math.random() * pal.length)]); painted += c.shell; shade(c, 1); }
    floodT = 0;
  }
  /** The cells still bare (the climax lights them). */
  const bare = () => live.filter(c => c.paint < 1);
  /** Pulse the bare cells (0..1): the last patches blink white-ish so the eye finds them. */
  function hint(k) {
    for (const c of live) if (c.paint < 1) {
      const o = c.start * 3, n3 = c.count * 3;
      for (let i = 0; i < n3; i++) C[o + i] = base[o + i] + (1 - base[o + i]) * k * 0.45;
      dirty.add(c);
    }
  }
  const coverage = () => Math.min(1, painted / total);
  return { mesh, cells: live, paintAt, coverage, update, flood, bare, hint, surfacePoint, roofY, sideOf, total, smoke: cab.smoke };
}
