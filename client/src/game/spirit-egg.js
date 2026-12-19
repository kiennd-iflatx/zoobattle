/**
 * Linh Thú eggs and the Ổ ấp, after the design page sample/linh-thu (its egg and nest models):
 *
 *   spiritEgg(tier, tint?)  one egg of a tier ('mystery' white, then 'rare' / 'epic' / 'legendary'): eight stacked
 *        rings rounded like an egg, spots, glowing cracks that show as it hatches (`cracks(k)`, k 0..1;
 *        a legendary egg always shows a few), crystal spikes round an epic or legendary egg, plates orbiting
 *        a legendary one; `update(t)` turns, bobs and pulses it. `top` = its height (m), `look` its colours.
 *   spiritNest()     the straw nest of the page: a wooden ring, a green bed, straw round the edge (≈ 1.9 m
 *        wide, eggs sit at NEST_TOP), used when a world has no Chuồng Quý; with one the eggs lie on its Đền Linh
 *        Thú's altar (EGG_SPOTS, altarScale).
 *
 * Epic, legendary and dawn eggs are dragon eggs: rows of raised scale plates (one mesh, flat, hugging the shell) with thin glowing veins between them (one mesh, own material, pulses on Cao only);
 * Vừa keeps the veins still, Thấp paints scales and veins into the shell texture and hides every extra mesh (switches live, read in update).
 * One clean design: a lathe egg (12 sides, shared geometry), a gloss patch, a tier pattern (merged into ONE mesh per tier), light
 * cracks, crystals and plates (one merged mesh each), a ground glow ring. Six meshes at most per egg however rich the tier.
 * Toon materials only: the shell carries a self-glow of its own colour (`glowMats` 'egg:*', stronger after dark) so it reads
 * at night; the gloss and the ring are plain unlit blocks (a highlight, a glow: the one place white is right).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { kit } from '../engine/kit.js';
import { glowMats } from './ambience.js';
import { Settings } from './settings.js';

/** The look of each tier (the page's colours): shell, spots, glow (cracks, crystals, plates), size, ring (ground glow). */
export const EGG_TIERS = {
  mystery: { base: 0xf6f1e8, spot: 0xcfc4b0, glow: 0xffffff, ring: 0xfff4d8, scale: 0.95 },
  rare: { base: 0x58b4f4, spot: 0xeaf8ff, glow: 0xb0ebff, ring: 0x7fd4ff, scale: 0.9 },
  epic: { base: 0xa874ec, spot: 0xf0e0ff, glow: 0xe2c4ff, ring: 0xc79bff, scale: 1.05 },
  legendary: { base: 0xffb81c, spot: 0xfff3b0, glow: 0xfff0a0, ring: 0xffe066, scale: 1.15 },
  // the newcomer's first egg (the design concept): cream shell going peach at the foot, orange swirls, amber studs, seams of light
  dawn: { base: 0xf8e6c4, lower: 0xf0a878, spot: 0xe0793c, glow: 0xffd34d, ring: 0xffcf7a, scale: 1.0 },
};
const HEIGHT = 0.92, RMAX = 0.36, SIDES = 12;
/** The egg's radius at height y (m): round at the foot, fullest a third up, pointing a little at the top. */
const eggR = y => { const t = Math.min(1, Math.max(0, y / HEIGHT)); return RMAX * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.62) * (1.04 - 0.1 * t); };
const PROFILE = Array.from({ length: 11 }, (_, i) => { const y = HEIGHT * i / 10; return new THREE.Vector2(Math.max(i === 0 || i === 10 ? 0.0 : 0.02, eggR(y)), y); });
const shell = () => kit.customMat('eggShellGeo', () => ({ geo: new THREE.LatheGeometry(PROFILE, SIDES) })).geo;
const footGeo = () => kit.customMat('eggFootGeo', () => ({ geo: new THREE.LatheGeometry(PROFILE.slice(0, 5).map(v => new THREE.Vector2(v.x * 1.012 + 0.002, v.y)), SIDES) })).geo;

/** The shell's own material (toon, smooth shading), glowing a little in its colour; `glowMats` lifts it at night. */
const shellMat = c => kit.customMat(`eggShell|${c}`, () => { const m = kit.toonMat({ color: c, emissive: c, emissiveIntensity: 0.3, flatShading: false }); glowMats.set(`egg:${c}`, m); return m; });
/** Thấp: no extra meshes, the scales and veins are painted into the shell's own texture (tier colours, glow lines). */
const paintedMat = (base, line) => kit.customMat(`eggPaint|${base}|${line}`, () => {
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 64;
  const g = cv.getContext('2d'), hex = c => '#' + c.toString(16).padStart(6, '0');
  g.fillStyle = hex(base); g.fillRect(0, 0, 96, 64); g.fillStyle = hex(line);
  for (let r = 0; r < 7; r++) { const y = 6 + r * 8; g.fillRect(0, y, 96, 2); for (let x = (r % 2) * 6; x < 96; x += 12) g.fillRect(x, y + 2, 2, 6); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.wrapS = THREE.RepeatWrapping;
  const m = kit.toonMat({ color: 0xffffff, map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3, flatShading: false }); glowMats.set(`egg:paint${base}`, m); return m;
});
const glow = c => kit.customMat(`spiritGlow|${c}`, () => kit.toonMat({ color: c, emissive: c, emissiveIntensity: 0.55 }));
const plain = (key, props) => kit.customMat(`eggPlain|${key}`, () => new THREE.MeshBasicMaterial(props));
const scaleMat = () => kit.customMat('eggScales', () => kit.toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x333333, emissiveIntensity: 0.3 }));
const patternMat = () => kit.customMat('eggPattern', () => kit.toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x888888, emissiveIntensity: 0.6 }));

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
/** A merged mesh geometry from pieces [geo, x, y, z, rx, ry, rz, colour?]; coloured when a piece has one (vertex colours). */
function merge(pieces) {
  const list = pieces.map(([geo, x, y, z, rx = 0, ry = 0, rz = 0, c]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); // (all non-indexed: a box is 36 vertices, the cracks' draw range counts on it)
    g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s));
    const col = new Float32Array(g.attributes.position.count * 3), k = new THREE.Color(c === undefined ? 0xffffff : c);
    for (let i = 0; i < col.length; i += 3) { col[i] = k.r; col[i + 1] = k.g; col[i + 2] = k.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  return mergeGeometries(list);
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const GEMS = [0xff5a6e, 0x4ee0c8, 0x6aa8ff];

/** Dragon-egg skin: rows of overlapping bevelled scale plates (into `pat`) and raised vein lines in the gaps (`veins`). */
const SCALES = {
  epic: { rows: 4, y0: 0.16, y1: 0.72, cols: [0x5a2aa8, 0x7a42cc], pitch: 0.38 },
  legendary: { rows: 4, y0: 0.15, y1: 0.74, cols: [0xd08006, 0xf2ae14], pitch: 0.36 },
  dawn: { rows: 4, y0: 0.15, y1: 0.66, cols: [0xe2a46c, 0xf0c08c], pitch: 0.38 },
};
/** One scale plate: a curved slice of the egg's own surface (open frustum), its lower edge lifted a hair like a roof tile. */
const plateGeo = (y, h, da) => new THREE.CylinderGeometry(eggR(y + h / 2) + 0.004, eggR(y - h / 2) + 0.02, h, 3, 1, true, -da / 2, da);
function dragonSkin(tier, pat, veins) {
  const D = SCALES[tier], step = (D.y1 - D.y0) / (D.rows - 1), h = step * 0.94;
  for (let row = 0; row < D.rows; row++) {
    const y = D.y0 + row * step, r = eggR(y), n = Math.max(5, Math.round(2 * Math.PI * r / D.pitch)), off = row % 2 ? 0.5 : 0, gap = 0.1, da = (1 - gap) * 2 * Math.PI / n;
    const geo = plateGeo(y, h, da);
    for (let i = 0; i < n; i++) {
      const a = (i + off) / n * Math.PI * 2;
      pat.push([geo, 0, y, 0, 0, -a + Math.PI / 2, 0, D.cols[(i + row) % 2]]);
      const g = a + Math.PI / n, rg = eggR(y) + 0.006; // a thin vein in the gap between this scale and the next
      veins.push([box(0.022, h, 0.012), Math.cos(g) * rg, y, Math.sin(g) * rg, 0, -g + Math.PI / 2, 0]);
    }
    if (row > 0) { // a thin vein along the seam under the row, in short tangent pieces
      const yv = y - step / 2, rv = eggR(yv) + 0.006, nv = Math.max(6, Math.round(2 * Math.PI * rv / 0.18));
      for (let i = 0; i < nv; i++) { const a = i / nv * Math.PI * 2; veins.push([box(2 * Math.PI * rv / nv * 1.02, 0.022, 0.012), Math.cos(a) * rv, yv, Math.sin(a) * rv, 0, -a + Math.PI / 2, 0]); }
    }
  }
}

/** The merged parts of a tier (cached: every egg of a tier shares them): pattern, cracks (cracks first-n by draw range), crystals, plates. */
function parts(tier, L) {
  return kit.customMat(`eggParts|${tier}|${L.glow}|${L.spot}`, () => {
    // flat pieces on the shell: `at(a, y, w, h, d, tilt, colour)` stands a box on the shell at angle a, height y, facing out
    const at = (list, a, y, w, h, d, c, tilt = 0, out = 0.012) => { w *= 1.4; h *= 1.4; const r = eggR(y) + out; list.push([box(w, h, d), Math.cos(a) * r, y, Math.sin(a) * r, tilt, -a + Math.PI / 2, 0, c]); };
    const pat = [], vn = [];
    if (tier === 'mystery') for (let n = 0; n < 7; n++) at(pat, n * 2.4, 0.2 + (n % 3) * 0.14, 0.05, 0.035, 0.025, L.spot);
    else if (tier === 'rare') for (let n = 0; n < 9; n++) at(pat, n * 2.4, 0.15 + (n % 4) * 0.13, 0.075, 0.075, 0.03, L.spot);
    else {
      dragonSkin(tier, pat, vn);
      if (tier === 'legendary') for (let n = 0; n < 3; n++) { const a = 0.5 + n * 2.1, y = 0.4; pat.push([new THREE.OctahedronGeometry(0.09), Math.cos(a) * (eggR(y) + 0.05), y, Math.sin(a) * (eggR(y) + 0.05), 0, 0, 0, GEMS[n]]); } // gems
    }
    const cr = [];
    for (let n = 0; n < 14; n++) { const a = n * 1.7, y = 0.1 + (n % 5) * 0.12 + 0.05, r = eggR(y) + 0.008; cr.push([box(0.025, 0.13, 0.02), Math.cos(a) * r, y, Math.sin(a) * r, n % 2 ? 0.6 : -0.6, -a + Math.PI / 2, 0]); }
    const sp = [];
    if (tier === 'epic' || tier === 'legendary') for (let n = 0; n < 6; n++) { const a = n / 6 * Math.PI * 2; sp.push([new THREE.ConeGeometry(0.045, 0.16 + (n % 2) * 0.08, 5), Math.cos(a) * 0.44, 0.1, Math.sin(a) * 0.44, -Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35]); }
    const pl = [];
    if (tier === 'legendary') for (let n = 0; n < 6; n++) { const a = n / 6 * Math.PI * 2; pl.push([box(0.1, 0.14, 0.03), Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5, 0, -a, 0]); }
    const gloss = merge([[box(0.2, 0.09, 0.03), 0, 0, 0, 0, 0, 0.45], [box(0.05, 0.05, 0.03), 0.13, -0.1, 0, 0, 0, 0.45]]);
    return { pat: pat.length ? merge(pat) : null, veins: vn.length ? merge(vn) : null, cracks: merge(cr), spikes: sp.length ? merge(sp) : null, plates: pl.length ? merge(pl) : null, gloss };
  });
}

const VEIN_BASE = 0.9;
let ringGeo = null;
const RING_A = tier => (tier === 'mystery' ? 0.3 : 0.55);
const ringMat = (c, o) => plain(`ring|${c}`, { color: c, transparent: true, opacity: o, depthWrite: false });

/**
 * The egg: `update(t, on)` turns, bobs and pulses it (`on` false = still: low quality or reduced motion);
 * `hatching(k)` 0..1: how near it is to hatching (the last tenth of its time), a soft breathing and wobble.
 */
export function spiritEgg(tier, tint) {
  const base = EGG_TIERS[tier] || EGG_TIERS.mystery, c = /^#[0-9a-f]{6}$/i.test(tint || '') ? parseInt(tint.slice(1), 16) : null;
  const L = c === null ? base : { ...base, glow: c, spot: c, ring: c }; // (tint: seams and spots in a rarity's colour)
  const P = parts(tier, L), mesh = (geo, mat, parent, name) => { const m = new THREE.Mesh(geo, mat); m.castShadow = false; parent.add(m); if (name) m.name = name; return m; };
  const g = new THREE.Group(), body = new THREE.Group();
  g.name = 'spiritEgg'; g.add(body);
  const plainShell = mesh(shell(), shellMat(L.base), body), skin = P.veins ? paintedMat(L.base, L.glow) : null;
  if (L.lower) mesh(footGeo(), shellMat(L.lower), body);
  const pat = P.pat ? mesh(P.pat, P.veins ? scaleMat() : patternMat(), body) : null;
  let vein = null, veinMat = null; // (own material per egg so each pulses on its own; low quality keeps it still)
  if (P.veins) { veinMat = glow(L.glow).clone(); veinMat.emissiveIntensity = VEIN_BASE; vein = mesh(P.veins, veinMat, body, 'veins'); }
  const cracks = mesh(P.cracks, glow(L.glow), body, 'cracks'), CR = 14;
  const spikes = P.spikes ? mesh(P.spikes, glow(L.glow), g) : null;
  const foot = body.children.find(o => o.geometry === footGeo());
  if (spikes) spikes.position.y = 0;
  let orbit = null;
  if (P.plates) { orbit = new THREE.Group(); g.add(orbit); mesh(P.plates, glow(L.glow), orbit); }
  const shine = mesh(P.gloss, plain('gloss', { color: 0xffffff, transparent: true, opacity: 0.9 }), g, 'gloss'); // (a gloss patch, upper left of the belly, kept still while the shell turns)
  shine.position.set(-0.15, 0.6, 0.27); shine.rotation.set(0, -0.5, 0);
  if (!ringGeo) ringGeo = new THREE.RingGeometry(0.26, 0.5, 20).rotateX(-Math.PI / 2);
  const ring = mesh(ringGeo, ringMat(L.ring, RING_A(tier)), g, 'ring'); ring.position.y = 0.05; ring.scale.setScalar(0.9 / L.scale); ring.renderOrder = 1;
  // the graphics level: High = scales, pulsing veins, ring; Vừa = scales, still veins; Thấp = the painted shell and the gloss only
  let level = '', cracked = 0;
  const setLevel = q => {
    level = q; const low = q === 'low';
    if (pat) pat.visible = !low; if (vein) vein.visible = !low; if (spikes) spikes.visible = !low && tier === 'epic'; if (orbit) orbit.visible = false; ring.visible = !low;
    if (skin) { plainShell.material = low ? skin : shellMat(L.base); if (foot) foot.visible = !low; }
    show(cracked);
  };
  function show(k) { cracked = k; const n = Math.round(k * CR), keep = 0; cracks.visible = Math.max(n, keep) > 0; cracks.geometry.setDrawRange(0, Math.max(n, keep) * 36); }
  const low = () => level === 'low';
  setLevel(Settings.get('quality'));
  g.scale.setScalar(L.scale);
  let near = 0;
  const phase = (tint ? 1 : 0) + (g.id % 7) * 0.9;
  return {
    g, body, top: HEIGHT * L.scale, look: L, tier, ring, shine,
    update(t, on = true) {
      if (level !== Settings.get('quality')) setLevel(Settings.get('quality'));
      const live = on && tier !== 'rare' && tier !== 'mystery';
      body.position.y = live ? 0.06 + Math.sin(t * 2) * 0.04 : 0.04;
      body.rotation.y = on ? t * (tier === 'legendary' ? 0.8 : 0.3) : 0.6;
      const k = on ? near : 0, br = 1 + k * 0.04 * Math.sin(t * 5.5);
      body.scale.set(br, 1 + (br - 1) * 1.4, br); body.rotation.z = k * 0.05 * Math.sin(t * 7);
      if (veinMat) veinMat.emissiveIntensity = on && level === 'high' ? VEIN_BASE + 0.45 * Math.sin(t * 1.5 + phase) + k * (0.8 + 0.6 * Math.sin(t * 6)) : VEIN_BASE + 0.15;
      if (orbit) { orbit.rotation.y = -t * 1.2; orbit.position.y = 0.35 + Math.sin(t * 1.6) * 0.08; }
      if (spikes) spikes.scale.setScalar(on ? 1 + Math.sin(t * 3) * 0.08 : 1);
      ring.material.opacity = RING_A(tier) * (on ? 0.8 + 0.2 * Math.sin(t * 2.4 + k * 3) + 0.25 * k : 1);
    },
    hatching(k) { near = Math.max(0, Math.min(1, k)); },
    cracks(k) { show(k); },
  };
}
