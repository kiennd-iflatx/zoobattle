/**
 * The 3D pieces of every Linh Thú ride wake (spirit-fx/ride-trail.js) and every skill effect's world-space part
 * (skill-fx/world3d.js: ground rings and patches, walls, spikes, vines, orbiting stones and swords, the tornado's
 * body, the surf wave): ONE InstancedMesh per shape for all of them together, so eight riders and three skills
 * cost the same draw calls as one (only the shapes in use are drawn). Low-poly toon shapes with their tones baked in vertex colours: a leaf folded on its
 * midrib, a sprout, a bubble with its glint, a tongue of flame, a crystal, a four-point star, a coin, a dust puff,
 * plus flat ground marks (a ripple ring, a scorch). No lights: a hot piece lights itself by its `heat` (the
 * pixel-fx way), and at night every piece glows a little (the Xa Xỉ night uniform, set by ambience.js). The night
 * glow round the brightest pieces is a back-face shell (flair-effects.js haloMat), never a lamp or a disc.
 *
 * Steps once a frame through fx.js `addFxTicker` (updateFx), emptied by clearFx (room reset).
 *
 *   spawnPiece(kind, o)    o: { own, x, y, z, vx, vy, vz, rx, ry, rz, spin: [x, y, z], sx, sy, sz, life, grav, drag,
 *                          floor, bounce, color, heat (self-light; below 0 = not even the night glow: dust),
 *                          alpha, halo (shell size × the piece, night only), reach (false: a ground mark, no
 *                          distance fade), move: 'fall'|'leaf'|'rise'|'still',
 *                          shape: 'life'|'sprout'|'crack'|'ring'|'scorch'|'flame'|'twinkle'|'pop'|'grow'|'hold',
 *                          bill, onEnd, script(q, dt) (replaces the motion: a skill places its pieces itself),
 *                          quat (a THREE.Quaternion the script keeps: turns the piece instead of rx/ry/rz),
 *                          tag (a skill's counter { live }: its pieces, for the budget) }
 *   releaseOwner(own)      a wake that stopped: its pieces shrink away fast
 *   stageStats()           { pieces, meshes } (the labs' counter)
 */
import * as THREE from 'three';
import { kit } from '../../engine/kit.js';
import { getWorld, getEngine } from '../state.js';
import { addFxTicker } from '../fx.js';
import { LUXE_U } from '../flair/luxe-metal.js';
import { trailLife, trailReach, sproutRise, crackOpen } from '../spirit-fx/spirit-fx-rules.js';

/** Instances per shape (all riders together). Past it a new piece is skipped, never an old one cut. */
const CAP = 512;
/** Night self-light of every piece (×its colour) and the extra a hot piece gets by day / by night. */
export const NIGHT_BASE = 0.38, HEAT_DAY = 0.45, HEAT_NIGHT = 1.0;
/** The halo shell's opacity at full night (none by day: a glow by daylight is a blob). */
const HALO_NIGHT = 0.42;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qz = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _o = new THREE.Vector3();
const _c = new THREE.Color();
const _z = new THREE.Vector3(0, 0, 1);

/* ── Shapes (unit size, flat shaded, vertex colours = tones the instance colour multiplies) ── */

/** Triangles [[x,y,z]×3, tone] into a non-indexed geometry with a colour per triangle. */
function tris(list) {
  const pos = [], col = [];
  for (const [a, b, c, tone] of list) {
    pos.push(...a, ...b, ...c);
    const t = Array.isArray(tone) ? tone : [tone, tone, tone];
    for (let i = 0; i < 3; i++) col.push(...t);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Colour every face of a geometry by its normal: `toneOf(nx, ny, nz)` → a tone (number or [r, g, b]). */
function toned(geo, toneOf) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const n = g.attributes.normal, col = [];
  for (let i = 0; i < n.count; i += 3) {
    const nx = (n.getX(i) + n.getX(i + 1) + n.getX(i + 2)) / 3;
    const ny = (n.getY(i) + n.getY(i + 1) + n.getY(i + 2)) / 3;
    const nz = (n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2)) / 3;
    const t = toneOf(nx, ny, nz);
    const c = Array.isArray(t) ? t : [t, t, t];
    for (let k = 0; k < 3; k++) col.push(...c);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Boxes [w, h, d, x, y, z, tone, ry?] merged, each one its own tone. */
function boxes(list) {
  const parts = list.map(([w, h, d, x, y, z, tone, ry = 0]) => {
    const b = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    if (ry) b.rotateY(ry);
    b.translate(x, y, z);
    const t = Array.isArray(tone) ? tone : [tone, tone, tone], col = [];
    for (let i = 0; i < b.attributes.position.count; i++) col.push(...t);
    b.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    b.deleteAttribute('uv');
    return b;
  });
  const out = mergeAll(parts);
  out.computeVertexNormals();
  return out;
}

function mergeAll(parts) {
  let n = 0;
  for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array, o * 3);
    col.set(p.attributes.color.array, o * 3);
    o += p.attributes.position.count;
    p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * A leaf 1 m long along x (stem at -0.5, tip at +0.5), folded up along its midrib: the two halves catch the
 * light differently (two tones), the raised rib shows as a lighter line.
 */
function leafGeo() {
  const S = [-0.5, 0, 0], T = [0.5, 0.03, 0];
  const R1 = [-0.18, 0.07, 0], R2 = [0.18, 0.06, 0];
  const L1 = [-0.2, -0.02, 0.27], L2 = [0.16, -0.03, 0.22];
  const D1 = [-0.2, -0.02, -0.27], D2 = [0.16, -0.03, -0.22];
  const light = 1.0, dark = 0.74, rib = 1.32;
  const ribW = 0.022;
  return mergeAll([
    tris([
      [S, R1, L1, light], [R1, R2, L1, light], [L1, R2, L2, light], [L2, R2, T, light],
      [S, D1, R1, dark], [R1, D1, R2, dark], [D1, D2, R2, dark], [D2, T, R2, dark],
      // the rib: a thin raised ridge from the stem to near the tip
      [[-0.5, 0.012, ribW], [0.42, 0.075, 0], [-0.5, 0.012, -ribW], rib],
      [[-0.5, 0.012, -ribW], [0.42, 0.075, 0], [-0.5, 0.012, ribW], rib],
    ]),
    boxes([[0.16, 0.035, 0.035, -0.56, 0, 0, 0.62]]), // the stalk
  ]);
}

/** A sprout 1 m tall: a stalk and two leaves opening to the sides (rises with sproutRise). */
function sproutGeo() {
  const leaf = side => {
    const z = side * 0.02;
    const B = [0, 0.86, z], M = [0.1 * side, 1.02, 0.2 * side], O = [0.04 * side, 0.92, 0.42 * side], I = [-0.07 * side, 1.02, 0.18 * side];
    const top = side > 0 ? 1.08 : 0.86, under = side > 0 ? 0.8 : 0.66;
    return tris([[B, M, O, top], [B, O, I, under], [B, O, M, top], [B, I, O, under]]);
  };
  return mergeAll([
    boxes([[0.07, 0.9, 0.07, 0, 0.45, 0, 0.7], [0.12, 0.08, 0.12, 0, 0.04, 0, 0.55]]),
    leaf(1), leaf(-1),
  ]);
}

/**
 * A tongue of flame 1 m tall from its base: a centre tongue of stacked, narrowing, turned blocks (red → orange →
 * yellow → pale tip) and two small side tongues, so a lick reads as fire and not a spike.
 */
function flameGeo() {
  const R = [0.91, 0.38, 0.24], O = [1.0, 0.56, 0.2], Y = [1.0, 0.78, 0.24], P = [1.0, 0.94, 0.6], q = Math.PI / 4;
  return boxes([
    [0.7, 0.36, 0.7, 0, 0.18, 0, R, q],
    [0.5, 0.32, 0.5, 0.04, 0.5, 0.02, O, q + 0.35],
    [0.32, 0.26, 0.32, 0.08, 0.78, 0.04, Y, q + 0.7],
    [0.15, 0.16, 0.15, 0.11, 0.98, 0.05, P, q + 1.0],
    // side tongues
    [0.32, 0.3, 0.32, 0.3, 0.2, 0.18, O, 0.3],
    [0.17, 0.2, 0.17, 0.34, 0.44, 0.2, Y, 0.7],
    [0.28, 0.24, 0.28, -0.26, 0.16, -0.22, O, 0.5],
    [0.14, 0.16, 0.14, -0.29, 0.36, -0.24, Y, 0.9],
  ]);
}

/** A four-point star in the xy plane (billboarded), a thin slab: long points the star's colour, the notches lighter. */
function starGeo() {
  const pts = [], d = 0.05;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.16 : 0.5;
    pts.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
  }
  const list = [];
  for (let i = 0; i < 8; i++) {
    const a = pts[i], b = pts[(i + 1) % 8], tone = i % 2 ? 1.18 : 0.92;
    list.push([[0, 0, d], a, b, tone], [[0, 0, -d], b, a, tone]);
  }
  return tris(list);
}

/** A lumpy rock 1 m across: a dodecahedron pushed in and out per corner (fixed, not random), lit top-left. */
function rockGeo() {
  const g = new THREE.DodecahedronGeometry(0.5, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.84 + 0.3 * Math.abs(Math.sin(x * 12.9 + y * 7.3 + z * 4.1));
    p.setXYZ(i, x * k, y * k * 0.86, z * k);
  }
  return toned(g, (x, y) => (y > 0.45 ? 1.12 : y < -0.4 ? 0.66 : x < 0 ? 0.95 : 0.8));
}

/** A spike 1 m tall from its base: five faces, the lit ones lighter, a pale tip. */
function spikeGeo() {
  const g = new THREE.ConeGeometry(0.5, 1, 5, 2);
  g.translate(0, 0.5, 0);
  return toned(g, (x, y, z) => (y > 0.75 ? 1.2 : x + z * 0.4 < 0 ? 1.0 : 0.72));
}

/** A blade 1 m long along +y with its guard and hilt (kim's swords): its own colours, the instance colour white. */
function swordGeo() {
  const steel = [0.93, 0.92, 0.88], edge = [1.08, 1.06, 1.0], gold = [1.0, 0.78, 0.22], grip = [0.45, 0.24, 0.12];
  return boxes([
    [0.16, 0.7, 0.04, 0, 0.45, 0, steel],
    [0.06, 0.7, 0.05, 0.05, 0.45, 0, edge],
    [0.1, 0.12, 0.04, 0, 0.86, 0, steel, Math.PI / 4],
    [0.36, 0.06, 0.08, 0, 0.07, 0, gold],
    [0.07, 0.2, 0.07, 0, -0.06, 0, grip],
    [0.1, 0.06, 0.1, 0, -0.18, 0, gold],
  ]);
}

/** A thorny vine segment 1 m long along +y: the stem and two hooked thorns. */
function vineGeo() {
  const stem = [0.42, 0.62, 0.24], light = [0.56, 0.8, 0.3], thorn = [0.95, 0.88, 0.62];
  return boxes([
    [0.2, 1.02, 0.2, 0, 0.5, 0, stem],
    [0.08, 1.02, 0.08, -0.07, 0.5, 0.07, light],
    [0.06, 0.2, 0.06, 0.14, 0.32, 0, thorn, 0.7],
    [0.06, 0.2, 0.06, -0.13, 0.72, 0.04, thorn, -0.7],
  ]);
}

/** A petal: a flat kite, pink, double sided. */
function petalGeo() {
  return tris([
    [[-0.5, 0, 0], [0, 0.02, 0.32], [0.5, 0, 0], 1.0], [[-0.5, 0, 0], [0.5, 0, 0], [0, 0.02, -0.32], 0.82],
  ]);
}

/** A crack on the ground: six jagged rays from a centre (flat, a ground mark), 1 m across. */
function crackGeo() {
  const list = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + (i % 2) * 0.3;
    const mid = 0.22 + (i % 3) * 0.05, w = 0.05;
    const c = Math.cos(a), s = Math.sin(a), bc = Math.cos(a + 0.5), bs = Math.sin(a + 0.5);
    const p0 = [-s * w, 0, c * w], p1 = [s * w, 0, -c * w];
    const m = [c * mid + bc * 0.06, 0, s * mid + bs * 0.06], tip = [c * 0.5, 0, s * 0.5];
    list.push([p0, m, p1, 1], [m, tip, [m[0] + s * 0.03, 0, m[2] - c * 0.03], 1]);
  }
  const g = tris(list);
  g.rotateY(0.2);
  return g;
}

/** A frost star on the ground: a hexagon and six spokes, 1 m across. */
function frostGeo() {
  const list = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, b = (i + 1) / 6 * Math.PI * 2;
    list.push([[0, 0, 0], [Math.cos(b) * 0.24, 0, Math.sin(b) * 0.24], [Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24], 0.85]);
    const c = Math.cos(a), s = Math.sin(a), w = 0.05;
    list.push([[-s * w, 0, c * w], [c * 0.5, 0, s * 0.5], [s * w, 0, -c * w], 1.15]);
  }
  return tris(list);
}

/**
 * One metre of a wave's crest along x: a rising face that curls over at the top, a foam lip; its back slopes down.
 * Stepped blocks (the toon way), not a smooth tube.
 */
function waveGeo() {
  const deep = [0.62, 0.8, 1.0], face = [0.82, 0.93, 1.05], light = [1.0, 1.04, 1.1], foam = [1.25, 1.25, 1.25];
  return boxes([
    [1.02, 0.4, 0.9, 0, 0.2, -0.1, deep],
    [1.02, 0.4, 0.62, 0, 0.6, -0.02, face],
    [1.02, 0.34, 0.42, 0, 0.96, 0.08, light],
    [1.02, 0.22, 0.4, 0, 1.22, 0.24, foam],
    [1.02, 0.16, 0.24, 0, 1.12, 0.46, foam],
  ]);
}

const SHAPES = {
  rock:   { make: rockGeo },
  spike:  { make: spikeGeo },
  sword:  { make: swordGeo },
  vine:   { make: vineGeo },
  petal:  { make: petalGeo, side: THREE.DoubleSide },
  wave:   { make: waveGeo },
  // see-through: an ice block round a snared racer, its faces a little lighter on top
  glass:  { make: () => toned(new THREE.BoxGeometry(1, 1, 1), (x, y) => (y > 0.5 ? 1.25 : Math.abs(x) > 0.5 ? 1.05 : 0.9)), alpha: true },
  crack:  { make: crackGeo, alpha: true, side: THREE.DoubleSide, ground: true },
  frost:  { make: frostGeo, alpha: true, side: THREE.DoubleSide, ground: true },
  leaf:   { make: leafGeo, side: THREE.DoubleSide },
  sprout: { make: sproutGeo, side: THREE.DoubleSide },
  flame:  { make: flameGeo },
  star:   { make: starGeo, side: THREE.DoubleSide },
  // a gem: upper facets lighter (crystals, glints, pollen, droplets)
  gem:    { make: () => toned(new THREE.OctahedronGeometry(0.5, 0), (x, y) => (y > 0 ? (x > 0 ? 1.18 : 1.0) : 0.72)) },
  // a bubble: round enough, one bright facet group high on the camera side, a darker belly
  bubble: { make: () => toned(new THREE.IcosahedronGeometry(0.5, 1), (x, y, z) => {
    const k = -x * 0.35 + y * 0.75 + z * 0.55;
    return k > 0.92 ? [1.5, 1.45, 1.4] : k > 0.78 ? 1.18 : y < -0.55 ? 0.78 : 1.0;
  }), alpha: true },
  coin:   { make: () => toned(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 8).rotateX(Math.PI / 2), (x, y, z) => (Math.abs(z) > 0.9 ? 1.05 : 0.7)) },
  puff:   { make: () => toned(new THREE.DodecahedronGeometry(0.5, 0), (x, y) => (y > 0.3 ? 1.08 : y < -0.3 ? 0.8 : 0.94)) },
  box:    { make: () => toned(new THREE.BoxGeometry(1, 1, 1), (x, y) => (y > 0.5 ? 1.1 : Math.abs(x) > 0.5 ? 0.92 : 0.8)) },
  ring:   { make: () => toned(new THREE.RingGeometry(0.78, 1, 18).rotateX(-Math.PI / 2), () => 1), alpha: true, side: THREE.DoubleSide, ground: true },
  scorch: { make: () => toned(new THREE.CircleGeometry(1, 7).rotateX(-Math.PI / 2), () => 1), alpha: true, ground: true },
};

/* ── Materials ──────────────────────────────────────────────────── */

const mats = {};
function pieceMat(alpha, side) {
  const key = (alpha ? 'a' : 's') + (side || 0);
  if (mats[key]) return mats[key];
  const m = kit.toonMat({ color: 0xffffff, vertexColors: true, side: side || THREE.FrontSide });
  if (alpha) { m.transparent = true; m.depthWrite = false; }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLuxNight = LUXE_U.uLuxNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float heat;\nattribute float alpha;\nvarying float vHeat;\nvarying float vAlpha;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvHeat = heat;\n\tvAlpha = alpha;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHeat;\nvarying float vAlpha;\nuniform float uLuxNight;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.a *= vAlpha;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
	totalEmissiveRadiance += diffuseColor.rgb * max( 0.0, vHeat * mix( ${HEAT_DAY.toFixed(2)}, ${HEAT_NIGHT.toFixed(2)}, uLuxNight ) + uLuxNight * ${NIGHT_BASE.toFixed(2)} );`);
  };
  m.customProgramCacheKey = () => 'spirit-trail-' + key;
  mats[key] = m;
  return m;
}
/** The halo: back faces of a bigger shell, additive (flair-effects.js haloMat); opacity follows the night. */
let haloMaterial = null;
function haloMat() {
  if (!haloMaterial) {
    haloMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    });
  }
  return haloMaterial;
}

/* ── Pools ──────────────────────────────────────────────────────── */

const pools = new Map(); // kind → { mesh, list, heat, alpha, ground }
let haloPool = null;
let root = null;

function attr(geo, name) {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1);
  a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute(name, a);
  return a;
}

function makeMesh(geo, mat, order) {
  const mesh = new THREE.InstancedMesh(geo, mat, CAP);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, _c.set(0xffffff));
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.renderOrder = order;
  mesh.name = 'spirit-trail';
  return mesh;
}

function ensureRoot() {
  const w = getWorld();
  if (!w || !w.dynamicRoot) return null;
  if (root && root.parent !== w.dynamicRoot) { if (root.parent) root.parent.remove(root); w.dynamicRoot.add(root); }
  if (!root) { root = new THREE.Group(); root.name = 'spirit-trails'; w.dynamicRoot.add(root); }
  return root;
}

function pool(kind) {
  let p = pools.get(kind);
  if (p) return p;
  if (!ensureRoot()) return null;
  const S = SHAPES[kind] || SHAPES.box;
  const geo = S.make();
  const heat = attr(geo, 'heat'), alpha = attr(geo, 'alpha');
  const mesh = makeMesh(geo, pieceMat(!!S.alpha, S.side), S.ground ? 2 : S.alpha ? 4 : 3);
  root.add(mesh);
  p = { mesh, list: [], heat, alpha, ground: !!S.ground };
  pools.set(kind, p);
  return p;
}

function halos() {
  if (haloPool) return haloPool;
  if (!ensureRoot()) return null;
  const geo = new THREE.IcosahedronGeometry(0.5, 0);
  const mesh = makeMesh(geo, haloMat(), 5);
  root.add(mesh);
  haloPool = { mesh };
  return haloPool;
}

/* ── Pieces ─────────────────────────────────────────────────────── */

/** One piece of a wake. Returns it (or null when the shape's pool is full or there is no world). */
export function spawnPiece(kind, o = {}) {
  const p = pool(kind);
  if (!p || p.list.length >= CAP) return null;
  const s = o.s || 0.2;
  const spin = o.spin || [0, 0, 0];
  const piece = {
    kind, own: o.own || null,
    x: o.x || 0, y: o.y || 0, z: o.z || 0,
    vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0,
    rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0,
    wx: spin[0], wy: spin[1], wz: spin[2],
    sx: o.sx || s, sy: o.sy || s, sz: o.sz || s,
    age: 0, life: o.life || 0.8,
    grav: o.grav ?? 0, drag: o.drag ?? 0, floor: o.floor ?? null, bounce: o.bounce || 0,
    color: o.color ?? 0xffffff, heat: o.heat || 0, alpha: o.alpha ?? 1, halo: o.halo || 0,
    move: o.move || 'fall', shape: o.shape || 'life', bill: !!o.bill,
    ph: o.ph ?? Math.random() * 6.28, sway: o.sway || 0, onEnd: o.onEnd || null, reach: o.reach !== false,
    script: o.script || null, quat: o.quat || null, tag: o.tag || null, user: o.user || null,
  };
  p.list.push(piece);
  if (piece.own) piece.own.live++;
  if (piece.tag) piece.tag.live++;
  return piece;
}

/** A wake that stopped (the rider got off, went out of sight): its pieces shrink away within a third of a second. */
export function releaseOwner(own) {
  if (!own) return;
  own.gone = true;
  for (const p of pools.values()) for (const q of p.list) if (q.own === own) q.life = Math.min(q.life, q.age + 0.3);
}

function stepPiece(q, dt) {
  if (q.script) { q.script(q, dt); return; }
  if (q.move === 'still') return;
  if (q.move === 'leaf') {
    // a leaf: falls slowly with a top speed, sways side to side, tumbles
    q.vy = Math.max(-0.75, q.vy - q.grav * dt);
    const k = Math.exp(-q.drag * dt);
    q.vx *= k; q.vz *= k;
    const sway = Math.sin(q.age * 5.2 + q.ph) * q.sway;
    q.x += (q.vx + sway * Math.cos(q.ph)) * dt;
    q.z += (q.vz + sway * Math.sin(q.ph)) * dt;
    q.y += q.vy * dt;
    q.rx += q.wx * dt;
    q.ry += q.wy * dt;
    q.rz = Math.sin(q.age * 4.4 + q.ph) * 0.85;
  } else {
    q.vy -= q.grav * dt;
    if (q.drag) { const k = Math.exp(-q.drag * dt); q.vx *= k; q.vz *= k; if (q.move === 'rise') q.vy *= k; }
    const wob = q.sway ? Math.sin(q.age * 7 + q.ph) * q.sway : 0;
    q.x += (q.vx + wob) * dt;
    q.y += q.vy * dt;
    q.z += (q.vz + wob * 0.6) * dt;
    q.rx += q.wx * dt; q.ry += q.wy * dt; q.rz += q.wz * dt;
  }
  if (q.floor !== null && q.y < q.floor) {
    q.y = q.floor;
    if (q.bounce && Math.abs(q.vy) > 0.7) { q.vy = -q.vy * q.bounce; q.vx *= 0.6; q.vz *= 0.6; q.wx *= 0.6; }
    else { q.vy = 0; q.vx *= 0.7; q.vz *= 0.7; q.wx *= 0.5; q.wz *= 0.5; q.rx = Math.round(q.rx / Math.PI) * Math.PI * 0.98; }
  }
}

/** Size share (and alpha share) of a piece this frame. */
function sizeOf(q) {
  const u = q.age / q.life;
  let k = 1, a = 1, sx = 1, sy = 1, sz = 1;
  switch (q.shape) {
    case 'sprout': { const r = sproutRise(u); sy = r; sx = sz = Math.min(1, r * 1.6); break; }
    case 'crack': { const r = crackOpen(u); sx = r; sz = r > 0 ? 1 : 0; break; }
    case 'ring': k = 0.35 + 0.9 * u; a = (1 - u) * (1 - u); break;
    case 'scorch': k = u < 0.1 ? 0.5 + 5 * u : 1; a = u > 0.35 ? 1 - (u - 0.35) / 0.65 : 1; break;
    case 'flame': {
      k = trailLife(q.age, q.life, 0.55);
      const f = Math.sin(q.age * 31 + q.ph) * 0.14;
      sx = sz = 1 - f; sy = 1 + f * 1.4 + u * 0.35;
      break;
    }
    case 'swell': k = trailLife(q.age, q.life, 0.4) * (0.65 + 0.75 * u); break;
    // a skill's piece: pops in over 0.12 s, holds, shrinks over its last fifth
    case 'grow': { const a0 = Math.min(1, q.age / 0.12); k = (a0 < 1 ? a0 * (1 + 0.25 * Math.sin(a0 * Math.PI)) : 1) * (u > 0.8 ? (1 - u) / 0.2 : 1); break; }
    // full size from the start (the script sizes it), gone over the last tenth
    case 'hold': k = u > 0.9 ? (1 - u) / 0.1 : 1; break;
    case 'twinkle': k = trailLife(q.age, q.life, 0.4) * (0.75 + 0.35 * Math.abs(Math.sin(q.age * 13 + q.ph))); break;
    case 'pop': {
      if (u > 0.82) { const p = (u - 0.82) / 0.18; k = p < 0.4 ? 1 + p * 0.6 : (1 - p) / 0.6 * 1.24; } else k = trailLife(q.age, q.life, 0.01);
      break;
    }
    default: k = trailLife(q.age, q.life);
  }
  // the wake thins out behind the tail and is gone past TRAIL.maxM
  if (q.reach && q.own && !q.own.gone) {
    const r = trailReach(Math.hypot(q.x - q.own.tx, q.z - q.own.tz));
    k *= r;
    if (r <= 0) q.age = Math.max(q.age, q.life - 0.001);
  }
  return { k, a, sx, sy, sz };
}

/** Only what is written goes up to the GPU (a pool has room for hundreds, an effect is a dozen). */
function upload(a, n) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; }

function update(dt) {
  if (!root) return;
  const step = Math.min(0.05, Math.max(0, dt || 0));
  const eng = getEngine();
  const camQ = eng && eng.camera ? eng.camera.quaternion : null;
  const night = LUXE_U.uLuxNight.value || 0;
  const hp = haloPool;
  let nh = 0;
  const showHalo = night > 0.08;
  for (const [, p] of pools) {
    const L = p.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i];
      q.age += step;
      if (q.age >= q.life) {
        if (q.onEnd) q.onEnd(q);
        if (q.own) q.own.live--;
        if (q.tag) q.tag.live--;
        L[i] = L[L.length - 1]; L.pop();
        continue;
      }
      stepPiece(q, step);
    }
    const mesh = p.mesh, heat = p.heat.array, alpha = p.alpha.array;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const q = L[i];
      const z = sizeOf(q);
      if (z.k <= 0.002) continue;
      _p.set(q.x, q.y, q.z);
      if (q.quat) _q.copy(q.quat);
      else if (q.bill && camQ) { _q.copy(camQ); _qz.setFromAxisAngle(_z, q.rz); _q.multiply(_qz); }
      else { _e.set(q.rx, q.ry, q.rz); _q.setFromEuler(_e); }
      _s.set(Math.max(0.001, q.sx * z.k * z.sx), Math.max(0.001, q.sy * z.k * z.sy), Math.max(0.001, q.sz * z.k * z.sz));
      mesh.setMatrixAt(n, _m.compose(_p, _q, _s));
      mesh.setColorAt(n, _c.setHex(q.color));
      heat[n] = q.heat;
      alpha[n] = q.alpha * z.a;
      n++;
      if (showHalo && q.halo && hp && nh < CAP) {
        const h = q.halo * z.k;
        _s.set(q.sx * h, q.sy * h, q.sz * h);
        // flames and spikes grow from their base: the shell sits round their middle, along the piece's own axis
        // (a lance flying flat or an icicle pointing down keeps its glow on it, not a slab floating above)
        if (p === pools.get('flame') || p === pools.get('spike')) _p.add(_o.set(0, q.sy * z.k * z.sy * 0.5, 0).applyQuaternion(_q));
        hp.mesh.setMatrixAt(nh, _m.compose(_p, _q, _s));
        hp.mesh.setColorAt(nh, _c.setHex(q.color));
        nh++;
      }
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n) { upload(mesh.instanceMatrix, n * 16); upload(mesh.instanceColor, n * 3); upload(p.heat, n); upload(p.alpha, n); }
  }
  if (!hp && showHalo) halos();
  if (haloPool) {
    const m = haloPool.mesh;
    m.count = nh;
    m.visible = nh > 0;
    haloMat().opacity = HALO_NIGHT * Math.min(1, night * 1.2);
    if (nh) { upload(m.instanceMatrix, nh * 16); upload(m.instanceColor, nh * 3); }
  }
}

function busy() {
  for (const p of pools.values()) if (p.list.length) return true;
  return false;
}

/** Leaving the room: every piece goes, the meshes are freed (made again on the next ride). */
function clear() {
  for (const p of pools.values()) {
    for (const q of p.list) { if (q.own) q.own.live = 0; if (q.tag) q.tag.live = 0; }
    if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
    p.mesh.geometry.dispose();
    p.mesh.dispose();
  }
  pools.clear();
  if (haloPool) { haloPool.mesh.geometry.dispose(); haloPool.mesh.dispose(); haloPool = null; }
  if (root && root.parent) root.parent.remove(root);
  root = null;
}

addFxTicker({ busy, update, clear });

/** Pieces of one skill (or wake) that ends early: gone within `sec`. */
export function releaseTag(tag, sec = 0.25) {
  if (!tag) return;
  for (const p of pools.values()) for (const q of p.list) if (q.tag === tag) q.life = Math.min(q.life, q.age + sec);
}

/**
 * Stand-ins drawn with every material of the stage (instanced, coloured per instance, as the pools): fx-warm.js
 * compiles them at world load so the first skill never compiles in a frame.
 */
export function stageWarmers() {
  const geo = SHAPES.box.make(), out = [];
  for (const n of ['heat', 'alpha']) geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); // as the pools (a WebGPU pipeline knows its attributes)
  const keys = new Set();
  for (const S of Object.values(SHAPES)) {
    const k = (S.alpha ? 'a' : 's') + (S.side || 0);
    if (keys.has(k)) continue;
    keys.add(k);
    out.push(new THREE.InstancedMesh(geo, pieceMat(!!S.alpha, S.side), 1));
  }
  out.push(new THREE.InstancedMesh(geo, haloMat(), 1));
  for (const m of out) m.setColorAt(0, _c.set(0xffffff));
  return out;
}

/** Pieces alive and meshes drawn (the labs' counter). */
export function stageStats() {
  let pieces = 0, meshes = 0;
  for (const p of pools.values()) { pieces += p.list.length; if (p.mesh.visible) meshes++; }
  if (haloPool && haloPool.mesh.visible) meshes++;
  return { pieces, meshes };
}

