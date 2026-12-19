import * as THREE from 'three';
import { C, VENDOR_LOOK } from './config.js';
import { t, shownLabel } from '../i18n.js';
import { TAU, hash01, pickBy, toWorld, rotatedRect, headingTo } from './util.js';
import { kit, B, grp, add, limb, G } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { personModel } from './world.js';
import { waterBox, waterDisc, WATER_SHALLOW } from './water.js';

/* ==========================================================================
 * 6. BUILDERS — hàm dựng dùng chung
 * ========================================================================== */
const quadLegs = (g, fx, fz, w, h, m) => [[fx, fz], [fx, -fz], [-fx, fz], [-fx, -fz]].map(([a, b]) => limb(g, a, b, w, h, m));
const pairZ = (z, fn) => [z, -z].forEach(fn);

function slab(x1, z1, x2, z2, top, grass = C.GRASS, dirt = C.DIRT) {
  const w = x2 - x1, d = z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  B(w, 0.35, d, grass, cx, top - 0.35, cz);
  B(w - 0.08, 0.9, d - 0.08, dirt, cx, top - 1.25, cz);
}
function patch(w, d, c, x, z, y = 0) { B(w, 0.04, d, c, x, y, z); }

const DEFAULT_FENCE = 'wood';
/** Một cạnh rào từ (x1,z1) tới (x2,z2) theo kiểu `style` (id của defineFence). */
function fence(x1, z1, x2, z2, y, parent, style = DEFAULT_FENCE) {
  const f = Registry.fences.get(style) || Registry.fences.get(DEFAULT_FENCE);
  const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(len / f.spacing)), ang = Math.atan2(-dz, dx);
  for (let i = 0; i <= n; i++) f.post(parent, x1 + dx * i / n, y, z1 + dz * i / n);
  f.rail(parent, {
    x1, z1, x2, z2, cx: (x1 + x2) / 2, cz: (z1 + z2) / 2, len, ang, n, y,
    segments(fn) { for (let i = 0; i < n; i++) fn(x1 + dx * (i + 0.5) / n, z1 + dz * (i + 0.5) / n, len / n, i); }
  });
}
function fenceLoop(x1, z1, x2, z2, y, parent, style) {
  fence(x1, z1, x2, z1, y, parent, style); fence(x2, z1, x2, z2, y, parent, style);
  fence(x2, z2, x1, z2, y, parent, style); fence(x1, z2, x1, z1, y, parent, style);
}

/* Trees are low-poly: a tapered trunk and a crown of faceted lumps in a few greens, lighter on top. */
const LEAF_HI = 0x78c043, LEAF_LO = 0x3a7a26;
const GREENS = [LEAF_HI, C.LEAF, C.LEAF2, LEAF_LO];
const ACACIA_GREENS = [0x9bc44c, 0x84b03e, 0x6c9a33, 0x5a852b];
const JUNGLE_GREENS = [0x4fae5a, 0x3a9448, 0x2f7d3e, 0x256a33];
/** A stable [0,1) number for a spot on the map, so a tree looks the same every time. */
const spotRand = (x, z) => k => hash01(Math.round(x * 10), Math.round(z * 10), k);

/** One faceted lump. Every lump shares one geometry (so they batch); size and facets come from scale and turn. */
function blob(g, c, x, y, z, rx, ry = rx * 0.8, rz = rx, turn = 0) {
  const m = add(G.ico(1), c, x, y, z, g);
  m.scale.set(rx, ry, rz); m.rotation.y = turn;
  return m;
}
/** Trunk with a flared foot; `h` is where the crown starts. */
function trunk(g, h, r, c = C.TRUNK) {
  add(G.cyl(r * 0.72, r, h, 6), c, 0, h / 2, 0, g);
  add(G.cyl(r, r * 1.45, 0.3, 6), c, 0, 0.15, 0, g);
}
/**
 * Crown lumps: chunky irregular gems of 14 faces, about one unit wide and tall. A wide uneven ring of
 * four corners, a smaller ring of four turned against it for the sloping top, and a point underneath;
 * no lump is symmetric. A few fixed shapes are shared by all trees.
 */
const GEMS = [0, 1, 2, 3].map(seed => {
  const rnd = n => hash01(seed * 7 + 3, n * 13 + 5, 91);
  const ringOf = (turn, radius, y, n0) => [0, 1, 2, 3].map(i => {
    const a = (i + turn + (rnd(n0 + i) - 0.5) * 0.4) / 4 * TAU, r = radius * (0.8 + rnd(n0 + 10 + i) * 0.4);
    return [Math.cos(a) * r, y + (rnd(n0 + 20 + i) - 0.5) * 0.22, Math.sin(a) * r];
  });
  const low = ringOf(0, 1.0, -0.1, 0), up = ringOf(0.5, 0.66, 0.4, 40).map(([x, y, z]) => [x + 0.12, y, z - 0.08]);
  const bottom = [(rnd(80) - 0.5) * 0.3, -0.5, (rnd(81) - 0.5) * 0.3];
  const pos = [];
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    pos.push(...bottom, ...low[i], ...low[n], ...up[i], ...low[n], ...low[i], ...low[n], ...up[i], ...up[n]);
  }
  pos.push(...up[0], ...up[2], ...up[1], ...up[0], ...up[3], ...up[2]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
});
/** Crown of three or four large lumps of uneven size, set unevenly around the trunk. `tones` = [light, mid, dark, darkest]. */
function crown(g, y, r, k, tones = GREENS) {
  const [hi, mid, dark] = tones;
  // The biggest lump sits on the trunk; the others lean on it, so the crown reads as one mass
  const lumps = [[0, 0.1, 0, 1.0, mid], [0.2, 0.62, -0.15, 0.72, hi], [0.62, -0.05, 0.3, 0.78, dark]];
  if (k(12) < 0.6) lumps.push([-0.58, 0.05, -0.32, 0.7, mid]);
  lumps.forEach(([dx, dy, dz, f, c], i) => {
    const j = n => k(n + i * 7) - 0.5;
    const m = add(GEMS[Math.floor(k(60 + i) * GEMS.length)], c, (dx + j(20) * 0.16) * r, y + (dy + j(21) * 0.12) * r, (dz + j(22) * 0.16) * r, g);
    const w = f * r * (1 + j(23) * 0.3);
    m.scale.set(w * (1 + j(24) * 0.3), w * (1.3 + j(25) * 0.25), w * (1 + j(26) * 0.3));
    m.rotation.set(j(27) * 0.4, k(40 + i) * TAU, j(28) * 0.4);
  });
}

/**
 * The tree both the savanna and the parks use: a slender forked trunk under three wide pads, each a
 * darker underside and a lighter top. `thick` scales the height of every pad.
 */
function padTree(x, z, s, y, tones, thick) {
  const k = spotRand(x, z), g = grp(x, y, z, k(1) * TAU, s);
  trunk(g, 2.2, 0.26);
  B(0.24, 1.7, 0.24, C.TRUNK, 0.55, 1.75, 0, g).rotation.z = -0.65;
  B(0.22, 1.5, 0.22, C.TRUNK, -0.45, 1.9, 0.15, g).rotation.z = 0.55;
  const [hi, mid, dark, low] = tones, lift = (thick - 1) * 0.22;
  [[1.25, 3.3, 0, 1.75, 1.35, mid, low], [-1.05, 3.2, 0.3, 1.45, 1.2, dark, low], [0.1, 3.95, -0.25, 1.5, 1.25, hi, mid]].forEach(([px, py, pz, rx, rz, top, under], i) => {
    const cy = py + lift * (i === 2 ? 2.2 : 1);
    blob(g, under, px, cy - 0.16 * thick, pz, rx * 0.86, 0.26 * thick, rz * 0.86, k(40 + i) * 3);
    blob(g, top, px, cy + 0.08 * thick, pz, rx, 0.34 * thick, rz, k(50 + i) * 3);
  });
}
/** Savanna tree: flat pads in yellow-green. */
function acacia(x, z, s = 1, y = 0) { padTree(x, z, s, y, ACACIA_GREENS, 1); }
/** Park and forest tree: the acacia's design with taller pads, in leaf green. */
function roundTree(x, z, s = 1, y = 0) { padTree(x, z, s, y, GREENS, 2.3); }
/** A clump of two or three lumps. */
function bush(x, z, s = 1, y = 0) {
  const k = spotRand(x, z), g = grp(x, y, z, k(1) * TAU, s);
  blob(g, C.BUSH, 0, 0.45, 0, 0.72, 0.56, 0.68, k(2) * 3);
  blob(g, C.LEAF2, 0.5, 0.32, 0.18, 0.46, 0.38, 0.44, k(3) * 3);
  blob(g, LEAF_HI, -0.3, 0.62, -0.2, 0.4, 0.3, 0.38, k(4) * 3);
}
function rock(x, z, s, y = 0) {
  const m = add(G.dodeca(0.8), C.ROCK, x, y + 0.35 * s, z);
  m.scale.set(s * 1.2, s * 0.75, s); m.rotation.y = Math.random() * 3;
}
/** Bụi cỏ 3 lá: mỗi lá xoay quanh GỐC và xòe ngọn ra ngoài (hình chữ V). */
function grassTuft(x, z, y = 0, rot = Math.random() * 3) {
  const g = grp(x, y, z, rot);
  for (let i = 0; i < 3; i++) {
    const blade = grp((i - 1) * 0.05, 0, 0, 0, 1, g);
    blade.rotation.z = -(i - 1) * 0.38;                 // âm ⇒ lá bên trái ngả trái, lá bên phải ngả phải
    B(0.06, i === 1 ? 0.4 : 0.32, 0.06, C.TUFT, 0, 0, 0, blade);
  }
}
function trough(x, z, ry, y = 0) {
  const g = grp(x, y, z, ry, 1);
  B(2.0, 0.55, 0.9, C.TROUGH, 0, 0, 0, g);
  waterBox(1.75, 0.05, 0.65, 0, 0.52, 0, g, x, z);
}
function pond(x, z, waterR, segs, y = 0) {
  add(G.cyl(waterR + 0.3, waterR + 0.4, 0.12, segs), C.POND_RIM, x, y + 0.05, z);
  // Light shallow band at the rim, rippled water inside (like the ponds of the zoo art)
  add(G.cyl(waterR, waterR, 0.14, segs), WATER_SHALLOW, x, y + 0.09, z);
  waterDisc(waterR - 0.18, 0.14, segs, x, y + 0.1, z);
}
/**
 * Hình 3D cho một ô đường của bản đồ lưới, theo loại đường (khóa khớp PATH_KINDS).
 * (x, z) = tâm ô, y = mặt đất, r(k) = số ổn định [0,1) theo ô (k chọn "kênh" ngẫu nhiên),
 * odd = ô thuộc hàng/cột lẻ (để xếp so le). Kích thước lấy từ vài giá trị cố định
 * để geometry dùng chung → bakeStatic gộp được thành InstancedMesh.
 */
// Paving is a few cm tall: its shadow is invisible, but the shadow pass still draws every tile
const flat = m => { m.castShadow = false; return m; };
const PATH_TILES = {
  stone(x, z, y, r) { // đá lát rời, lệch nhẹ, 2 tông — giống đường của map mặc định
    const size = pickBy([1.04, 1.08, 1.12], r(1)), h = pickBy([0.16, 0.18, 0.2], r(2));
    const m = flat(B(size, h, size, r(3) < 0.33 ? C.STONE2 : C.STONE, x + (r(4) - 0.5) * 0.08, y - 0.04, z + (r(5) - 0.5) * 0.08));
    m.rotation.y = (r(6) - 0.5) * 0.12;
  },
  brick(x, z, y, r, odd) { // gạch đan rổ: mỗi ô 2 viên, hàng lẻ xoay 90°
    [-0.29, 0.29].forEach((o, i) => {
      const c = pickBy([0xb86b4b, 0xa85d40, 0xc47a58], r(10 + i));
      const m = flat(B(0.54, 0.14, 1.12, c, x + (odd ? 0 : o), y - 0.02, z + (odd ? o : 0)));
      if (odd) m.rotation.y = Math.PI / 2;
    });
  },
  concrete(x, z, y, r) { // tấm bê tông, khe nối mảnh
    flat(B(1.16, 0.12, 1.16, r(1) < 0.5 ? 0x9aa3ab : 0xa4acb3, x, y - 0.02, z));
  }
};
/** Dựng một ô đường; loại lạ dùng kiểu đá. */
function pathTile(kind, x, z, y, gx, gz) {
  (PATH_TILES[kind] || PATH_TILES.stone)(x, z, y, k => hash01(gx, gz, k), (gx + gz) % 2 === 1);
}

function cloud(w, x, y, z, s) {
  const g = grp(x, y, z, 0, s, w.dynamicRoot);
  [[0, 0, 0, 1.6], [1.3, -0.2, 0.3, 1.2], [-1.2, -0.3, 0.1, 1.1], [0.4, 0.8, -0.2, 1.1], [0.6, -0.3, 1.0, 1.0]]
    .forEach(([a, b, c, k]) => { add(G.box(k, k, k), kit.cloudMat, a, b, c, g).castShadow = false; });
  w.clouds.push(g);
}
/** boards: [{ text, w, y, h?, tw?, th?, size?, bg? }] */
function signpost(x, y, z, yaw, postH, boards) {
  const g = grp(x, y, z, yaw, 1);
  B(0.26, postH, 0.26, C.WOOD, 0, 0, 0, g);
  boards.forEach(b => {
    const opts = { w: b.tw || 300, h: b.th || 70, size: b.size || 34 };
    if (b.bg) opts.bg = b.bg;
    B(b.w, b.h || 0.5, 0.1, kit.signMats(b.text, opts), b.w / 2 - 0.2, b.y, 0.15, g);
  });
}

/* Direction sign (map prop `sign`): the look follows the label's arrow and the zone it names. */
const SIGN_TINTS = [
  [/SAVANNA|SƯ TỬ|NGỰA|HƯƠU|VOI|HÀ MÃ/, { bg: '#f2d27a', border: '#a8742f', tip: 0xa8742f }],
  [/THỦY CUNG|CÁ/, { bg: '#bfe3f4', border: '#3a86c0', tip: 0x3a86c0 }],
  [/THÚ ĐÊM/, { bg: '#5b4b72', fg: '#f6f0e0', border: '#3a2f4a', tip: 0x3a2f4a }],
  [/BĂNG/, { bg: '#e4eef7', border: '#6f93ad', tip: 0x6f93ad }],
  [/RỪNG|CHIM|NHIỆT ĐỚI/, { bg: '#cfe6b0', border: '#3f7420', tip: 0x3f7420 }],
  [/SNACK|ZOO|LỐI VÀO/, { bg: '#f6d0b0', border: '#c8322f', tip: 0xc8322f }],
];
const SIGN_STYLES = ['arm', 'finger'];
/** Arrow of a label: '→' | '←' | '↑' | '↓' | null, and the label without it. */
function signArrow(label) {
  const m = /[→←↑↓]/.exec(label);
  return { arrow: m ? m[0] : null, text: label.replace(/[→←↑↓]/g, '').trim() };
}
/** Text for one face: the arrow sits on the side it points to. */
const faceText = (text, arrow) => arrow === '←' ? '← ' + text : arrow ? text + ' ' + arrow : text;
/** A plate readable from both sides; from the back, left and right swap. */
function twoFaced(g, w, h, label, arrow, look, x, y) {
  const flip = arrow === '→' ? '←' : arrow === '←' ? '→' : arrow;
  const opts = Object.assign({ w: Math.round(140 * w), h: Math.round(140 * h), size: 34 }, look);
  delete opts.tip;
  B(w, h, 0.06, kit.signMats(faceText(label, arrow), opts), x, y, 0.03, g);
  B(w, h, 0.06, kit.signMats(faceText(label, flip), opts), x, y, -0.03, g).rotation.y = Math.PI;
}
/** Pointed end of a plank: a square turned 45° half sticking out of the board. */
function signTip(g, color, x, y, s) {
  const t = add(G.box(s, s, 0.12), color, x, y, 0, g);
  t.rotation.z = Math.PI / 4;
}
/**
 * style: 'arm' (post + plank to the arrow side), 'finger' (stone foot, tilted plank),
 * 'top' (board on the post, arrow up) or 'panel' (two posts and a little roof, no arrow).
 * Without a style it follows the arrow; left/right picks arm or finger per cell.
 */
function guidepost(x, y, z, yaw, label, opts = {}) {
  const { arrow, text } = signArrow(label);
  const look = Object.assign({ bg: '#efe3c4', border: '#8a5530', tip: C.WOOD_D }, (SIGN_TINTS.find(([re]) => re.test(text)) || [])[1]);
  const style = opts.style || (!arrow ? 'panel' : arrow === '↑' || arrow === '↓' ? 'top'
    : SIGN_STYLES[Math.floor((opts.seed || 0) * SIGN_STYLES.length) % SIGN_STYLES.length]);
  const g = grp(x, y, z, yaw, 1);
  const side = arrow === '←' ? -1 : 1;
  if (style === 'panel') {
    [-1, 1].forEach(sx => B(0.2, 2.5, 0.2, C.WOOD, sx * 1.05, 0, 0, g));
    twoFaced(g, 2.3, 0.95, shownLabel(text), null, Object.assign({}, look, { size: 48 }), 0, 1.25);
    // little wooden roof: two slanted planks meeting over the board
    [-1, 1].forEach(sx => { const r = B(1.35, 0.1, 0.5, C.ROOF, sx * 0.6, 2.42, 0, g); r.rotation.z = -sx * 0.32; });
    B(0.16, 0.16, 0.52, C.WOOD_D, 0, 2.62, 0, g);
    return g;
  }
  if (style === 'top') {
    B(0.24, 2.0, 0.24, C.WOOD, 0, 0, 0, g);
    twoFaced(g, 2.1, 0.6, shownLabel(text), arrow, look, 0, 1.9);
    signTip(g, look.tip, 0, 2.5, 0.42);
    return g;
  }
  const w = 2.15, cx = side * (w / 2 - 0.25);
  if (style === 'finger') {
    add(G.dodeca(0.42), C.STONE, 0, 0.15, 0, g);
    B(0.18, 2.6, 0.18, C.TRUNK, 0, 0, 0, g);
    const plank = grp(0, 2.0, 0, 0, 1, g);
    plank.rotation.z = side * 0.07;
    twoFaced(plank, w - 0.2, 0.5, shownLabel(text), arrow, look, cx - side * 0.1, 0);
    signTip(plank, look.tip, side * (w - 0.45), 0.25, 0.35);
    B(0.26, 0.12, 0.26, C.WOOD_D, 0, 2.6, 0, g);
    return g;
  }
  // arm: the classic signpost, plank pointing the way
  B(0.26, 2.9, 0.26, C.WOOD, 0, 0, 0, g);
  B(0.36, 0.14, 0.36, C.WOOD_D, 0, 2.9, 0, g);
  twoFaced(g, w, 0.5, text, arrow, look, cx, 2.25);
  signTip(g, look.tip, side * (w - 0.25), 2.5, 0.36);
  return g;
}

/** Ghế dài 2 chỗ; đăng ký vào world.pathSeats. */
function addBench(w, x, y, z, yaw, { spread = 0.5, approach = 1.25, inset = 0, seatY = y } = {}) {
  const g = grp(x, y, z, yaw, 1);
  B(1.9, 0.12, 0.62, C.WOOD, 0, 0.45, 0, g);
  B(1.9, 0.12, 0.1, C.WOOD, 0, 0.7, -0.28, g); B(1.9, 0.12, 0.1, C.WOOD, 0, 0.9, -0.28, g);
  [-0.8, 0.8].forEach(a => { B(0.12, 0.45, 0.5, C.WOOD_D, a, 0, 0, g); B(0.12, 0.6, 0.1, C.WOOD_D, a, 0.45, -0.28, g); });
  const h = yaw - Math.PI / 2;
  const seats = [-spread, spread].map(side => {
    const p = toWorld(x, z, yaw, side, inset), q = toWorld(x, z, yaw, side, inset + approach);
    return { x: p.x, z: p.z, ax: q.x, az: q.z, h, y: seatY, ob: null, occ: null, pair: null };
  });
  seats[0].pair = seats[1]; seats[1].pair = seats[0];
  w.pathSeats.push(...seats);
  Registry.emit('bench', w, { x, y, z, yaw, seats });
  return seats;
}
/** Ghế tròn 8 chỗ quay ra ngoài; đăng ký vào world.roundSeats; trả về chướng ngại. */
function addRoundBench(w, x, y, z) {
  const rb = grp(x, y, z, 0, 1);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, ry = -a + Math.PI / 2;
    B(0.7, 0.14, 0.55, C.WOOD, Math.cos(a) * 1.55, 0.45, Math.sin(a) * 1.55, rb).rotation.y = ry;
    B(0.5, 0.5, 0.12, C.WOOD_D, Math.cos(a) * 1.15, 0.59, Math.sin(a) * 1.15, rb).rotation.y = ry;
    if (i % 4 === 0) B(0.14, 0.45, 0.14, C.WOOD_D, Math.cos(a) * 1.55, 0, Math.sin(a) * 1.55, rb);
  }
  B(0.6, 0.6, 0.6, C.WOOD_D, 0, 0, 0, rb);
  const ob = { x, z, r: 2.05 };
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + Math.PI / 8, c = Math.cos(a), s = Math.sin(a);
    w.roundSeats.push({ x: x + c * 1.6, z: z + s * 1.6, ax: x + c * 2.75, az: z + s * 2.75, h: headingTo(c, s), y: y + 0.01, ob, occ: null });
  }
  return ob;
}
/**
 * Quầy bán hàng có người bán, 2 chỗ mua và (tùy chọn) thùng rác. Mặt quầy hướng +Z cục bộ.
 * opts: { item, sign, body, roof, stripe: [c1, c2], signBg, signBorder, bin,
 *         point: kind of the two counter points ('shop'), top(g) / counter(g): own decorations
 *         instead of the item on the roof and the sauce bottles, vendor: { look, title } }
 * Returns the obstacles; the vendor is `obstacles.vendor`.
 */
function addKiosk(w, x, y, z, yaw, opts = {}) {
  const o = Object.assign({ item: 'hotdog', sign: 'SNACK BAR', body: C.SHOP, roof: C.SHOP_D, stripe: ['#3ea64c', '#f6f3ea'], signBg: '#2f8a3c', signBorder: '#21652b', bin: true, point: 'shop' }, opts);
  const item = o.top ? null : Registry.items.get(o.item);
  const sb = grp(x, y, z, yaw, 1);
  B(3.4, 2.5, 1.4, o.body, 0, 0, -0.5, sb);
  B(2.8, 1.1, 0.04, 0x5b3a22, 0, 0.95, 0.22, sb);
  B(3.4, 1.0, 0.2, o.body, 0, 0, 1.1, sb);
  [-1.55, 1.55].forEach(a => B(0.3, 2.5, 1.0, o.body, a, 0, 0.7, sb));
  B(3.4, 0.45, 0.2, o.body, 0, 2.05, 1.1, sb);
  B(2.8, 0.14, 0.55, 0xece4d2, 0, 1.0, 1.4, sb);
  B(3.6, 0.22, 2.7, o.roof, 0, 2.5, 0, sb);
  B(3.4, 0.08, 1.3, kit.stripeMat(o.stripe[0], o.stripe[1]), 0, 2.2, 1.75, sb).rotation.x = 0.38;
  B(3.0, 0.85, 0.16, kit.signMats(o.sign, { w: 320, size: 52, bg: o.signBg, fg: '#ffffff', border: o.signBorder, face: o.roof }), 0, 2.72, 0.95, sb);
  if (o.top) o.top(grp(0, 3.6, 0.95, 0, 1, sb));
  else if (item.roof) item.roof(grp(0, 3.6, 0.95, 0, 1, sb));
  else item.model(grp(0, 3.6, 0.95, Math.PI / 2, 2.4, sb));
  if (o.counter) o.counter(sb);
  else {
    B(0.18, 0.32, 0.18, 0xd8382b, -0.9, 1.14, 1.4, sb); B(0.18, 0.32, 0.18, 0xf2c335, -0.6, 1.14, 1.4, sb);
    B(0.5, 0.06, 0.35, 0xf3efe4, 0.7, 1.14, 1.4, sb);
  }

  const face = headingTo(-Math.sin(yaw), -Math.cos(yaw)); // nhìn vào quầy
  // `decorative`: chỉ dựng HÌNH + va chạm, KHÔNG đăng ký điểm bán snack / NPC / thùng rác của sở thú
  // chính (dùng khi đặt quầy trong THẾ GIỚI RIÊNG — việc bán do `interact` descriptor lo).
  const points = o.decorative ? [] : [-0.8, 0.8].map(lx => w.addPoint(o.point, Object.assign(toWorld(x, z, yaw, lx, 2.25), { face, item: o.item })));
  const obstacles = [{ rect: rotatedRect(x, z, yaw, -1.8, -1.3, 1.8, 1.65) }];
  if (o.bin) {
    add(G.cyl(0.45, 0.4, 1.0, 8), C.SHOP_D, 2.7, 0.5, 2.4, sb);
    add(G.cyl(0.5, 0.5, 0.1, 8), C.BIN_LID, 2.7, 1.05, 2.4, sb);
    if (!o.decorative) w.addPoint('trash', Object.assign(toWorld(x, z, yaw, 2.7, 3.25), { face }));
    const bin = toWorld(x, z, yaw, 2.7, 2.4);
    obstacles.push({ x: bin.x, z: bin.z, r: 0.55 });
  }
  if (!o.decorative) {
    obstacles.vendor = addVendor(w, x, y, z, yaw, 0.65, points, o.vendor);
    if (o.point === 'shop') Registry.emit('kiosk', w, { x, y, z, yaw, points, item: o.item });
  }
  return obstacles;
}

/** The person running the game booth: blue shirt, sun-yellow cap. */
const GAME_HOST_LOOK = { shirt: 0x4fa9df, pants: 0x33261a, hair: 0x3d2614, cap: 0xffd23f };

/**
 * Game booth (Quầy trò chơi): a kiosk in blue and yellow with a big game pad on the roof, a ball
 * and a pennant on the counter, and a game host who greets whoever comes near. Its two counter
 * points ('game_booth') open the booth card (the 🎮 button opens it too: a place with a booth opens
 * lobbies from anywhere, the games lay their ground by the booth, minigame-lobby.js).
 */
function addGameBooth(w, x, y, z, yaw, decorative = false) {
  // `decorative` (a booth placed in a player's world): the shape only, no host or counter points —
  // the build item's declared `point` (player-zoo.js) is its counter there, removed with it
  const obstacles = addKiosk(w, x, y, z, yaw, {
    sign: t('world.signGames'), body: 0xf2e6cf, roof: C.WATER, stripe: ['#4fa9df', '#ffd23f'],
    signBg: '#3a86c0', signBorder: '#285f8a', bin: false, point: 'game_booth', decorative,
    vendor: { look: GAME_HOST_LOOK, title: t('world.vendorGameHost'), greet: true },
    top(g) { // a game pad standing on its edge
      const pad = 0xffd23f, ink = 0x33261a;
      // above the sign (which ends at y 3.57): grips from 3.65, the body over them
      [-0.68, 0.68].forEach(a => B(0.5, 0.55, 0.36, pad, a, 0.05, 0, g));
      B(1.5, 0.6, 0.36, pad, 0, 0.35, 0, g);
      B(0.42, 0.13, 0.06, ink, -0.42, 0.6, 0.18, g); B(0.13, 0.42, 0.06, ink, -0.42, 0.46, 0.18, g);
      B(0.15, 0.15, 0.06, C.ROOF, 0.36, 0.7, 0.18, g); B(0.15, 0.15, 0.06, C.LEAF, 0.56, 0.52, 0.18, g);
    },
    counter(g) {
      add(G.ico(0.15), C.ROOF, -0.85, 1.29, 1.4, g);
      add(G.ico(0.152), 0xffffff, -0.85, 1.29, 1.4, g).scale.set(1, 0.35, 1);
      B(0.04, 0.6, 0.04, C.WOOD, 0.85, 1.14, 1.4, g);
      B(0.3, 0.18, 0.03, 0xffd23f, 1.0, 1.52, 1.4, g);
    },
  });
  return obstacles;
}
/**
 * Người bán đứng sau quầy, mặt hướng +Z cục bộ. `lz` là độ sâu cục bộ chỗ đứng; `points` là các
 * điểm mua của quầy — người bán vẫy tay khi có khách đang mua ở đó.
 */
function addVendor(w, x, y, z, yaw, lz, points, opts = {}) {
  const look = opts.look || VENDOR_LOOK;
  const v = personModel(look), vp = toWorld(x, z, yaw, 0, lz);
  v.name = w.makeName(look); v.title = opts.title || t('world.vendorSeller');
  v.greet = !!opts.greet; // turns to and waves at the player nearby (ai.js poseVendor)
  v.g.position.set(vp.x, y, vp.z);
  v.baseYaw = yaw - Math.PI / 2; v.g.rotation.y = v.baseYaw; v.points = points;
  w.dynamicRoot.add(v.g); w.vendors.push(v);
  return v;
}
/** Cổng ZOO; đăng ký điểm ngắm cổng; trả về chướng ngại ở 2 chân trụ. */
function addGate(w, x, y, z, yaw) {
  const g = grp(x, y, z, yaw, 1), S = 0xa9a7a0, S2 = 0x8f8e89;
  [-1.8, 1.8].forEach(a => {
    B(1.1, 0.45, 1.1, S2, a, 0, 0, g); B(0.85, 3.0, 0.85, S, a, 0.45, 0, g); B(1.05, 0.3, 1.05, S2, a, 3.45, 0, g);
  });
  [-2.85, 2.85].forEach(a => { B(1.25, 1.5, 0.6, S, a, 0, 0, g); B(1.35, 0.18, 0.7, S2, a, 1.5, 0, g); });
  // Arch: two leaning boards and a top board
  B(1.5, 0.75, 0.3, C.WOOD, -1.15, 3.5, 0, g).rotation.z = 0.5;
  B(1.5, 0.75, 0.3, C.WOOD, 1.15, 3.5, 0, g).rotation.z = -0.5;
  B(2.3, 0.85, 0.32, C.WOOD_D, 0, 3.95, 0, g);
  // The sign texture is only on a box's +Z face, so the back sign is turned around to face -Z
  [0.18, -0.18].forEach(dz => { B(1.9, 0.6, 0.06, kit.signMats('ZOO', { size: 58 }), 0, 4.08, dz, g).rotation.y = dz < 0 ? Math.PI : 0; });
  w.addPoint('viewpoint', Object.assign(toWorld(x, z, yaw, 0, 3), { face: headingTo(-Math.sin(yaw), -Math.cos(yaw)) }));
  return [-2.85, -1.8, 1.8, 2.85].map(lx => Object.assign(toWorld(x, z, yaw, lx, 0), { r: 0.7 }));
}

export { quadLegs, pairZ, slab, patch, DEFAULT_FENCE, fence, fenceLoop, acacia, roundTree, bush, blob, trunk, crown, spotRand, JUNGLE_GREENS, rock, grassTuft, trough, pond, PATH_TILES, pathTile, cloud, signpost, guidepost, addBench, addRoundBench, addKiosk, addGameBooth, addVendor, addGate };
