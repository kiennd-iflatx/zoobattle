/**
 * Water surface — ponds, river, troughs and the drinking fountain (not the aquarium, which has its
 * own tinted volume). One pixel canvas texture (even blue crossed by a thin light caustic net, like
 * the reference art) shared by every surface; UVs are planar in world units, so the ripples keep the same
 * size whatever the pond or river size. At high quality the net drifts and sways; below that it stays
 * still and nothing runs per frame. (It no longer swaps between pre-drawn wobble frames: every swap
 * moved all the lines at once, twice a second, and read as the water flickering.)
 */
import * as THREE from 'three';
import { kit, add } from '../engine/kit.js';
import { Settings } from './settings.js';

/**
 * World units covered by one repeat of the texture (4×4 caustic cells). Big water uses TILE_MAX
 * (cells about 0.75 m); smaller water shrinks the pattern with it, down to TILE_MIN for a trough.
 */
const TILE_MAX = 3, TILE_MIN = 1.1;
const tileFor = span => Math.min(TILE_MAX, Math.max(TILE_MIN, span * 0.75));
const PX = 128, CELLS = 4;
/** Darker band along banks and rims: the deep edge where the bank shades the water. */
export const WATER_SHALLOW = 0x24669a;

// Even blue with thin light-cyan caustic lines (the reference pond, a bit darker: in-game light adds up)
const BASE = [0x33, 0x80, 0xb4], LINE = [0x6a, 0xb2, 0xd4];
const LINE_W = 2.3;

/** Deterministic 0..1 (same water on every client). */
const rnd = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

let tex = null, material = null;

/**
 * A tileable Voronoi net: a pixel is a caustic line when it is almost as close to its
 * second-nearest cell point as to the nearest.
 */
function drawNet() {
  const c = document.createElement('canvas'); c.width = c.height = PX;
  const g = c.getContext('2d'), img = g.createImageData(PX, PX), cell = PX / CELLS;
  const pts = [];
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const k = j * CELLS + i;
    pts.push([(i + 0.1 + rnd(k) * 0.8) * cell, (j + 0.1 + rnd(k + 17) * 0.8) * cell]);
  }
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
    let d1 = 1e9, d2 = 1e9;
    for (const [px, py] of pts) {
      let dx = Math.abs(x + 0.5 - px), dy = Math.abs(y + 0.5 - py);
      if (dx > PX / 2) dx = PX - dx; if (dy > PX / 2) dy = PX - dy; // wrap: the tile repeats seamlessly
      const d = Math.hypot(dx, dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    // Line strength fades over LINE_W px from the cell border: thin lines with a soft edge
    const t = Math.min(1, Math.max(0, 1.25 - (d2 - d1) / LINE_W)), o = (y * PX + x) * 4;
    for (let ch = 0; ch < 3; ch++) img.data[o + ch] = Math.round(BASE[ch] + (LINE[ch] - BASE[ch]) * t);
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function waterTexture() {
  if (tex) return tex;
  tex = new THREE.CanvasTexture(drawNet());
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** The shared water material (toon shaded, so it lights and darkens like everything else). */
export function waterMat() {
  return material || (material = kit.toonMat({ color: 0xffffff, map: waterTexture(), flatShading: false }));
}

const geos = new Map();
/** Copy of `base` whose UVs are its local x/z in `tile` units, shifted by (ox, oz) so neighbours line up. */
function planar(key, base, tile, ox, oz) {
  const wrap = v => (((v % tile) + tile) % tile).toFixed(1);
  const k = `${key}|${tile}|${wrap(ox)}|${wrap(oz)}`;
  let g = geos.get(k);
  if (g) return g;
  g = base.clone();
  const pos = g.attributes.position, uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + ox) / tile;
    uv[i * 2 + 1] = -(pos.getZ(i) + oz) / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geos.set(k, g);
  return g;
}

/**
 * See-through water with the same caustic net (aquarium tanks): its own material per opacity,
 * sharing the one texture, so it drifts with the rest at high quality.
 */
export function clearWaterMat(opacity) {
  return kit.customMat('water_clear|' + opacity, () => {
    const m = kit.toonMat({ color: 0xffffff, map: waterTexture(), flatShading: false, transparent: true, opacity, depthWrite: false });
    m.userData.noShadow = true;
    return m;
  });
}

/** Vertical w×h water sheet (a tank's side), UVs in world units like the rest. */
export function waterSheetGeo(w, h, span = Math.max(w, h)) {
  const tile = tileFor(span), g = new THREE.PlaneGeometry(w, h), pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / tile, pos.getY(i) / tile);
  return g;
}

/** Flat water box, bottom at y (same placement as kit `B`). (ox, oz) = world offset for the ripple pattern. */
export function waterBox(w, h, d, x, y, z, parent, ox = x, oz = z) {
  const g = planar(`box|${w}|${h}|${d}`, new THREE.BoxGeometry(w, h, d), tileFor(Math.max(w, d)), ox, oz);
  return add(g, waterMat(), x, y + h / 2, z, parent);
}

/** Round water disc of radius r (centre height y). */
export function waterDisc(r, h, segs, x, y, z, parent) {
  const g = planar(`cyl|${r}|${h}|${segs}`, new THREE.CylinderGeometry(r, r, h, segs), tileFor(r * 2), x, z);
  return add(g, waterMat(), x, y, z, parent);
}

/**
 * Per frame at high quality: the net drifts (~10 cm/s on big water) and sways a few centimetres back and forth,
 * moved only through the texture offset (a uniform, no upload, nothing jumps); otherwise it is put back still once.
 */
export function updateWater(time) {
  if (!tex) return;
  if (!Settings.qualityProfile().waterAnim) {
    if (tex.offset.x !== 0 || tex.offset.y !== 0) tex.offset.set(0, 0);
    return;
  }
  tex.offset.set(time * 0.03 + Math.sin(time * 0.8) * 0.025, time * 0.045 + Math.cos(time * 0.6) * 0.025);
}
