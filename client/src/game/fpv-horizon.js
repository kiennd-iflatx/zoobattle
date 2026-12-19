/**
 * The land round the first-person sky's horizon (fpv-sky.js): a picture, not models. Three bands painted
 * once on one canvas, in the look of the game's own models seen from afar: the park tree (trunk, fork, three
 * flat pads with a darker underside), the acacia, bush clumps, rocks, hills of big faceted lumps and far
 * mountains of rock faces with snow caps. Every shape is flat facets lit from the upper left like the toon
 * blocks (light / mid / dark tones of the game's colours), no gradients.
 *
 * Each band is a ring (an open cylinder) at its own distance, the picture repeated round it a few times and
 * sized so a metre is as wide as it is tall. All three are one mesh with a flat grass disc out to the forest (one draw call, ~340 triangles) under one
 * unlit material with alphaTest. Its colour is the light on flat ground (paint's `tint`, so it darkens at
 * night like everything else) and each band fades into the horizon's colour by its distance (attribute haze,
 * more in rain or snow): the scene's fog would wash it out, so the material skips fog.
 * The same on every screen (hash01).
 */
import * as THREE from 'three';
import { hash01 } from './util.js';
import { Settings } from './settings.js';

const TAU = Math.PI * 2;
const GREENS = [0x78c043, 0x5fa836, 0x478f2b, 0x3a7a26];   // builders.js GREENS: light, mid, dark, darkest
const ACACIA = [0x9bc44c, 0x84b03e, 0x6c9a33, 0x5a852b];
const SKIRT = [0x5a852b, 0x478f2b, 0x3a7a26, 0x2f6620];
const ROCKS = [0xb3ada1, 0xa29d92, 0x857f72, 0x6f6a60];
const TRUNK = 0x7a4b28, TRUNK_D = 0x5e3a1f, GRASS = 0x5a8a34;
const SNOW = 0xf4f6fa, SNOW_D = 0xd3dbe8;

// The bands, near to far. r: distance (m); n: copies of the picture round the ring; y: world height of the
// band's foot (under the lawn, whose top is y 0); ground: metres of the band under the lawn line; rows: canvas
// rows (at full width 2048); haze: how much of the horizon's colour it takes.
const BANDS = [
  { id: 'forest', r: 200, n: 3, rows: [2, 124], y: -1.2, haze: 0.12 },
  { id: 'hills', r: 236, n: 3, rows: [130, 124], y: -2, haze: 0.28 },
  { id: 'mountains', r: 276, n: 2, rows: [258, 252], y: -3, haze: 0.45 },
];

const PLAIN_Y = -1.5; // the plain under the lawn (whose top is y 0)
const hex = c => '#' + c.toString(16).padStart(6, '0');

/** One flat facet. */
function poly(ctx, pts, color) {
  ctx.fillStyle = hex(color);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
}

/**
 * A faceted lump standing on y = by (a kit ico blob from the side): an uneven upper outline, fanned from a
 * point low in its middle; facets facing the upper left take the light tone, the right side the dark one,
 * the wedge underneath the darkest.
 */
function lump(ctx, cx, by, rx, ry, tones, rnd) {
  const [hi, mid, dark, low] = tones, pts = [];
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI - (i / 6) * Math.PI, j = i === 0 || i === 6 ? 1 : 0.86 + rnd(i) * 0.26;
    pts.push([cx + Math.cos(a) * rx * j, by + Math.sin(a) * ry * j]);
  }
  const c = [cx + rx * 0.14, by + ry * 0.3];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI - ((i + 0.5) / 6) * Math.PI;
    const tone = a > 2.2 ? hi : a > 1.45 ? (i % 2 ? mid : hi) : a > 0.7 ? mid : dark;
    poly(ctx, [c, pts[i], pts[i + 1]], tone);
  }
  poly(ctx, [pts[0], c, pts[6]], low);
}

/** The park tree (builders.js padTree), s = its scale; `tones` = the pads' greens; thick = pad height. */
function tree(ctx, x, y, s, tones, thick, rnd) {
  const w = 0.5 * s;
  poly(ctx, [[x - w / 2, y], [x + w / 2, y], [x + w * 0.36, y + 2.4 * s], [x - w * 0.36, y + 2.4 * s]], TRUNK);
  poly(ctx, [[x + w * 0.1, y], [x + w / 2, y], [x + w * 0.36, y + 2.4 * s], [x + w * 0.1, y + 2.4 * s]], TRUNK_D);
  // The fork: two slanted branches
  poly(ctx, [[x, y + 1.9 * s], [x + 0.22 * s, y + 1.9 * s], [x + 1.05 * s, y + 3.1 * s], [x + 0.8 * s, y + 3.2 * s]], TRUNK_D);
  poly(ctx, [[x - 0.2 * s, y + 2 * s], [x, y + 2.05 * s], [x - 0.7 * s, y + 3.2 * s], [x - 0.92 * s, y + 3.1 * s]], TRUNK);
  const lift = (thick - 1) * 0.22, [hi, mid, dark, low] = tones;
  const pads = [[-1.05, 3.2, 1.45, [mid, dark, low, low]], [1.25, 3.3, 1.75, [hi, mid, dark, low]], [0.1, 3.95, 1.5, [hi, hi, mid, dark]]];
  pads.forEach(([px, py, rx, t], i) => {
    const cy = y + (py + lift * (i === 2 ? 2.2 : 1)) * s, k = n => rnd(n + i * 9);
    lump(ctx, x + px * s, cy - 0.32 * thick * s, rx * 0.88 * s, 0.42 * thick * s, [t[1], t[2], t[3], t[3]], k);
    lump(ctx, x + px * s, cy - 0.12 * thick * s, rx * s, 0.5 * thick * s, t, n => k(n + 40));
  });
}

/** A bush clump (builders.js bush): two or three lumps. */
function bush(ctx, x, y, s, rnd) {
  lump(ctx, x + 0.5 * s, y, 0.5 * s, 0.6 * s, [GREENS[1], GREENS[2], GREENS[3], GREENS[3]], n => rnd(n + 10));
  lump(ctx, x, y, 0.75 * s, 0.95 * s, GREENS, rnd);
  if (rnd(30) < 0.6) lump(ctx, x - 0.55 * s, y, 0.45 * s, 0.6 * s, [GREENS[0], GREENS[1], GREENS[2], GREENS[3]], n => rnd(n + 20));
}

/** A far mountain: lit left face, dark right face split at the ridge, a facet on each, snow on the tall ones. */
function mountain(ctx, x, y, w, h, rnd) {
  const px = x + (rnd(1) - 0.5) * w * 0.2, peak = [px, y + h];
  const lb = [x - w / 2, y], rb = [x + w / 2, y], ridge = [px + w * 0.08, y];
  const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  poly(ctx, [lb, peak, ridge], ROCKS[1]);
  poly(ctx, [lb, peak, [px - w * 0.18, y + h * 0.3]], ROCKS[0]);
  poly(ctx, [ridge, peak, rb], ROCKS[2]);
  poly(ctx, [ridge, [px + w * 0.2, y + h * 0.35], rb], ROCKS[3]);
  if (h > 52) {
    const L = lerp(peak, lb, 0.3), M = lerp(peak, ridge, 0.36), R = lerp(peak, rb, 0.3);
    const z1 = lerp(L, M, 0.5), z2 = lerp(M, R, 0.5);
    z1[1] += h * 0.06 * (rnd(2) - 0.2); z2[1] -= h * 0.05 * rnd(3);
    poly(ctx, [peak, L, z1, M], SNOW);
    poly(ctx, [peak, M, z2, R], SNOW_D);
  }
  // A green skirt along the foot
  for (let i = 0, n = Math.max(3, Math.round(w / 22)); i < n; i++) {
    const sx = x - w / 2 + (i + 0.5) / n * w, k = j => rnd(20 + i * 7 + j);
    lump(ctx, sx, y - 1, 10 + k(1) * 8, 5 + k(2) * 6, SKIRT, k);
  }
}

/** Draw `fn` three times, one tile apart, so a shape across either edge carries on at the other. */
const wrapped = (tile, fn) => { for (const off of [-tile, 0, tile]) fn(off); };

/** Paint the three bands on one canvas. */
function paint(W) {
  const k = W / 2048, H = 512 * k;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  for (const b of BANDS) {
    const tile = TAU * b.r / b.n, pxm = W / tile, [top, rows] = b.rows.map(v => v * k);
    b.top = top; b.rowsPx = rows; b.h = rows / pxm; // the band's height in metres
    ctx.save();
    ctx.beginPath(); ctx.rect(0, top, W, rows); ctx.clip();
    ctx.setTransform(pxm, 0, 0, -pxm, 0, top + rows); // metres, y up from the band's foot
    const g = -b.y; // the lawn line, in band metres
    const rnd = (i, s) => n => hash01(i, n, s);
    if (b.id === 'forest') {
      let x = 0, i = 0;
      while (x < tile) {
        // Life size or a little over (the park tree is ~5.5 m at scale 1): far away, so they look small
        const r = rnd(i, 401), kind = r(1), s = 1.1 + r(2) * 0.5;
        wrapped(tile, o => {
          if (kind < 0.62) tree(ctx, x + o, g, s, GREENS, 2.3, r);
          else if (kind < 0.8) tree(ctx, x + o, g, s * 0.95, ACACIA, 1, r);
          else bush(ctx, x + o, g, 1.6 + r(3) * 1, r);
        });
        x += 2.6 + r(4) * 3.2; i++;
      }
      x = 0; i = 0; // bushes along the foot, in front of the trunks
      while (x < tile) {
        const r = rnd(i, 433);
        if (r(1) < 0.55) wrapped(tile, o => bush(ctx, x + o, g - 0.3, 1.1 + r(2) * 0.8, r));
        x += 2.2 + r(3) * 2.6; i++;
      }
    } else if (b.id === 'hills') {
      let x = 0, i = 0;
      while (x < tile) {
        const r = rnd(i, 467), tones = r(5) < 0.3 ? ACACIA : GREENS;
        wrapped(tile, o => lump(ctx, x + o, g - 2, 16 + r(1) * 16, 10 + r(2) * 14, tones, r));
        x += 14 + r(3) * 16; i++;
      }
      // A farther tree line along the hills' foot: smaller than the forest in front, and hazier with the band
      x = 0; i = 0;
      while (x < tile) {
        const r = rnd(i, 487), s = 0.8 + r(2) * 0.35;
        wrapped(tile, o => (r(1) < 0.7 ? tree(ctx, x + o, g, s, GREENS, 2.3, r) : bush(ctx, x + o, g, 1.2 + r(3) * 0.6, r)));
        x += 2.4 + r(4) * 4; i++;
      }
    } else {
      const list = [];
      let x = 0, i = 0;
      while (x < tile) {
        const r = rnd(i, 499);
        list.push({ x, w: 90 + r(1) * 80, h: 34 + r(2) * 48, r });
        x += 55 + r(3) * 55; i++;
      }
      list.sort((a, c) => c.h - a.h); // the tall ones behind
      for (const m of list) wrapped(tile, o => mountain(ctx, m.x + o, g - 2, m.w, m.h, m.r));
    }
    ctx.fillStyle = hex(GRASS); // under the lawn line: plain grass, so no gap shows at the foot
    ctx.fillRect(-tile, 0, tile * 3, g);
    ctx.restore();
  }
  return cv;
}

/**
 * Build the land ring. paint(horizon, wet, tint) sets two colours and a number (no repaint).
 * @returns {{ mesh: THREE.Mesh, dispose: () => void, paint: (horizon: THREE.Color, wet: number, tint: THREE.Color) => void }}
 */
export function buildHorizon() {
  const W = Settings.get('quality') === 'low' ? 1024 : 2048;
  const cv = paint(W), Htot = cv.height;
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;

  const pos = [], uv = [], haze = [], SEG = 48;
  for (const b of BANDS) {
    const v0 = 1 - (b.top + b.rowsPx) / Htot, v1 = 1 - b.top / Htot, y0 = b.y, y1 = b.y + b.h;
    for (let i = 0; i < SEG; i++) {
      const a0 = i / SEG * TAU, a1 = (i + 1) / SEG * TAU;
      // u runs against the angle, so the picture reads left to right from inside the ring
      const u0 = -i / SEG * b.n, u1 = -(i + 1) / SEG * b.n;
      const p = (a, y) => [Math.cos(a) * b.r, y, Math.sin(a) * b.r];
      const quad = [[p(a0, y0), u0, v0], [p(a1, y0), u1, v0], [p(a1, y1), u1, v1], [p(a0, y0), u0, v0], [p(a1, y1), u1, v1], [p(a0, y1), u0, v1]];
      for (const [P, u, v] of quad) { pos.push(...P); uv.push(u, v); haze.push(b.haze); }
    }
  }
  // The plain: a flat disc of the forest band's grass under the zoo's own ground (which covers it where it
  // exists), out to the forest's foot, so a world without a lawn round it still has land up to the trees
  const f = BANDS[0], gv = 1 - (f.top + f.rowsPx - 1) / Htot; // a grass pixel row at the forest's foot
  for (let i = 0; i < SEG; i++) {
    const a0 = i / SEG * TAU, a1 = (i + 1) / SEG * TAU;
    pos.push(0, PLAIN_Y, 0, Math.cos(a1) * f.r, PLAIN_Y, Math.sin(a1) * f.r, Math.cos(a0) * f.r, PLAIN_Y, Math.sin(a0) * f.r);
    uv.push(0.5, gv, 0.5, gv, 0.5, gv);
    haze.push(0, f.haze, f.haze);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('haze', new THREE.Float32BufferAttribute(haze, 1));
  geo.computeBoundingSphere();

  const uniforms = { uHorizon: { value: new THREE.Color() }, uWet: { value: 0 } };
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, fog: false });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'attribute float haze;\nvarying float vHaze;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHaze = haze;');
    sh.fragmentShader = 'uniform vec3 uHorizon;\nuniform float uWet;\nvarying float vHaze;\n' + sh.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizon, min(0.92, vHaze + uWet * 0.25));\n#include <tonemapping_fragment>');
  };
  mat.customProgramCacheKey = () => 'fpvHorizon'; // twin: engine/gpu/looks.js fpvHorizon
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;

  return {
    mesh,
    dispose() { geo.dispose(); mat.dispose(); tex.dispose(); },
    paint(horizon, wet, tint) {
      uniforms.uHorizon.value.copy(horizon);
      uniforms.uWet.value = wet;
      mat.color.copy(tint);
    },
  };
}
