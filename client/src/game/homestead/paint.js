/**
 * Painter helpers of the homestead: boxes with deterministic colour variation. Every piece is built from many
 * small boxes (planks, tiles, stones, leaves) with their own tone, so a wall is not one flat slab; the baker
 * (kit bakeStatic / mergeParts) folds them into a few vertex-coloured meshes.
 */
import * as THREE from 'three';
import { add, G, kit } from '../../engine/kit.js';
import { glowMats } from '../ambience.js';

/** A small deterministic random generator (mulberry32): the same yard on every client. */
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hash2 = (a, b, s = 0) => { let n = (Math.imul(Math.round(a * 1000), 73856093) ^ Math.imul(Math.round(b * 1000), 19349663) ^ Math.imul(s + 1, 83492791)) >>> 0; n = (n ^ (n >>> 13)) >>> 0; return (n % 10000) / 10000; };

const _c = new THREE.Color();
/** Multiply a 0xrrggbb colour by k (k<1 darker, >1 lighter, clamped). */
export function tint(c, k) {
  const r = Math.min(255, Math.round((c >> 16 & 255) * k)), g = Math.min(255, Math.round((c >> 8 & 255) * k)), b = Math.min(255, Math.round((c & 255) * k));
  return (r << 16) | (g << 8) | b;
}
/** A colour shifted by a random amount of brightness and a little hue (amt ≈ 0.1 = ±10 %). */
export function vary(c, r, amt = 0.1) {
  const k = 1 + (r() - 0.5) * 2 * amt;
  const R = c >> 16 & 255, Gc = c >> 8 & 255, Bc = c & 255, w = (r() - 0.5) * amt * 40;
  const cl = v => Math.max(0, Math.min(255, Math.round(v)));
  return (cl(R * k + w) << 16) | (cl(Gc * k) << 8) | cl(Bc * k - w);
}
/** Mix two colours (t = 0 → a, 1 → b). */
export function mix(a, b, t) {
  _c.setHex(a).lerp(new THREE.Color(b), t); return _c.getHex();
}

export const flags = { cast: true };
let boxes = 0;
/**
 * Grows a box by a hair (under 6 mm a side), each box by its own amount: two boxes whose faces would lie exactly on one
 * another (a post round a wall's end, a plank in a frame) would flicker as the camera moves. Neighbours differ most.
 */
function apart(m, w, h, d) {
  const e = 0.012 * ((++boxes * 0.6180339887) % 1);
  m.scale.set(1 + e / w, 1 + e / h, 1 + e / d);
  return m;
}
const noBottom = new Map();
/** A box geometry without its underside (nothing seen from above ever shows it): a sixth fewer triangles. Only for what casts no shadow: the shadow map draws the faces turned from the sun, the underside first of all. */
function boxNB(w, h, d) {
  const key = `${w}|${h}|${d}`;
  let g = noBottom.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    const idx = Array.from(g.index.array); idx.splice(18, 6); // faces come +x, -x, +y, -y, +z, -z: 6 indices each; the 4th is the underside
    g.setIndex(idx); g.clearGroups(); noBottom.set(key, g);
  }
  return g;
}
/** A box with its bottom at y, centred at (x, z); rotation (ry about its own middle). */
export function bx(g, c, x, y, z, w, h, d, ry = 0) {
  const m = apart(add(flags.cast ? G.box(w, h, d) : boxNB(w, h, d), c, x, y + h / 2, z, g), w, h, d);
  if (ry) m.rotation.y = ry;
  if (!flags.cast) m.castShadow = false;
  return m;
}
/** A box centred at (x, y, z) with free rotation (roof slabs, tilted boards). */
export function cb(g, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
  const m = apart(add(G.box(w, h, d), c, x, y, z, g), w, h, d);
  m.rotation.set(rx, ry, rz);
  if (!flags.cast) m.castShadow = false;
  return m;
}
export function cone(g, c, x, y, z, rt, rb, h, seg = 4, ry = Math.PI / 4) {
  const m = add(G.cyl(rt, rb, h, seg), c, x, y + h / 2, z, g);
  m.rotation.y = ry;
  return m;
}
export function group(parent, x = 0, y = 0, z = 0, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g;
}
/** The warm self-lit material of lamps and lanterns: brightens at night with the world's lamps (ambience glowMats, shared key 'lamp'). */
export const WARM = () => kit.customMat('glow|lamp', () => {
  const m = kit.mat(0xffe8a0).clone();
  m.emissive.setHex(0xffe8a0); m.emissiveIntensity = 1.1;
  glowMats.set('lamp', m);
  return m;
});

/** The palette of the yard: warm woods, stone, soil, leaves. */
export const PAL = {
  wood: [0xb7803f, 0xa87038, 0xc28a4a, 0x9e6a36], woodD: 0x6c4223, woodL: 0xd29a5a, core: 0x5b3a21,
  plank: [0xd8a05e, 0xcf9654, 0xe0ad6c, 0xc88c4c],
  plankIn: [0xe6b774, 0xdcad6a, 0xedc182, 0xd5a564], floor: [0xdcb87f, 0xd4af76, 0xe2c088, 0xcca96e],
  roof: [0x7e4a29, 0x88532f, 0x74432a, 0x8e5b35], roofD: 0x50301a,
  stone: [0xa39d90, 0x948e82, 0xb0aa9c, 0x8a857a], stoneD: 0x6f6a60,
  brick: [0xb5593b, 0xa64e34, 0xc2653f, 0x9a4a30],
  soil: [0x6b4528, 0x5e3d23, 0x73492b], soilL: 0x8a5a36,
  grass: [0x88b04a, 0x84ac47, 0x8cb44e, 0x86ae49], grassD: 0x7da443,
  dirt: [0xdcc590, 0xd8c08a, 0xe0c996, 0xd5bd88], dirtD: 0xc4aa74,
  leaf: [0x4d9e3a, 0x5aab43, 0x437f30, 0x66b84a], leafD: 0x2f6e27, trunk: 0x7a4a26, trunkD: 0x5a3519,
  water: 0x3380b4,
  cream: 0xf3e6c9, glass: 0xcde8f2, iron: 0x555d66, ironL: 0x8c969f,
};
export const pick = (arr, r) => arr[Math.floor(r() * arr.length) % arr.length];
