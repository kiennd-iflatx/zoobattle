/**
 * Person skin — the pixel "skin" painted on the blocky person (world.js personModel): the face, the hair
 * strands and fringe, the clothes. No image files: every texture is a small grid of letters (in code or
 * built from a few numbers in data) painted into ONE shared atlas canvas with NearestFilter.
 *
 * How it stays cheap: a skinned box is an ordinary kit box marked `userData.cells` (which atlas cell each
 * face shows) + `userData.skin` (this module). kit.js `mergeParts` sees the mark and merges the whole part
 * into one mesh with UVs into the atlas and ONE shared material (vertex colours × atlas, alphaTest), so a
 * person keeps the same draw calls as before. Plain boxes merged with them get the atlas' white cell and
 * keep their colour in the vertices. Cells are made once per key (design + colours…) and shared by every
 * model; a cell never moves, so merged geometries cached by key stay valid.
 *
 * Painted cells carry their own colours (the box itself is white); `.` is a transparent pixel (the outer
 * layer: hair over the head, jackets, boots — alpha-tested, no sorting).
 */
import * as THREE from 'three';
import { B, kit } from '../engine/kit.js';
import { luxeSkinHook } from './flair/luxe-metal.js';

const SIZE = 1024, CELL = 16, PER = SIZE / CELL;
const hasDom = typeof document !== 'undefined';
let canvas = null, ctx = null, tex = null, material = null, next = 0;
const cells = new Map();
const DUMMY = { u0: 0, v0: 0, u1: 0, v1: 0 };

function atlas() {
  if (canvas || !hasDom) return;
  canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
  ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  tex = new THREE.CanvasTexture(canvas);
  // Crisp pixels up close; mipmaps far away (the follow camera), else nearest sampling of a shrunk picture
  // speckles. Cells are 16-aligned and padded (cell()), so the first four levels never mix two cells
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestMipmapLinearFilter; tex.generateMipmaps = true;
}
const css = hex => '#' + hex.toString(16).padStart(6, '0');
const EPS = 0.02 / SIZE; // keeps nearest sampling inside the cell at polygon edges

/**
 * The atlas cell for `key`, painted once by `paint(set)` (set(x, y, hex)) in a w×h grid at the cell's top left.
 * @returns {{u0, v0, u1, v1}} the UV rectangle of the grid (v up, as three.js box faces map it)
 */
export function cell(key, w, h, paint) {
  let c = cells.get(key);
  if (c) return c;
  atlas();
  if (!canvas) return DUMMY;
  if (next >= PER * PER) return cells.get('#white') || DUMMY; // full: plain colour from here on
  const i = next++, x0 = (i % PER) * CELL, y0 = Math.floor(i / PER) * CELL;
  // `a` (0..255, optional): a pixel's alpha; the Xa Xỉ metal hair marks its pixels so (flair/luxe-metal.js METAL_ALPHA)
  paint((x, y, hex, a) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    ctx.clearRect(x0 + x, y0 + y, 1, 1);
    ctx.fillStyle = a === undefined ? css(hex) : `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${(a / 255).toFixed(4)})`;
    ctx.fillRect(x0 + x, y0 + y, 1, 1);
  });
  // Pad the rest of the cell with the last column / row, so mipmap levels average only this picture
  if (w < CELL) ctx.drawImage(canvas, x0 + w - 1, y0, 1, h, x0 + w, y0, CELL - w, h);
  if (h < CELL) ctx.drawImage(canvas, x0, y0 + h - 1, CELL, 1, x0, y0 + h, CELL, CELL - h);
  tex.needsUpdate = true;
  c = { u0: x0 / SIZE + EPS, u1: (x0 + w) / SIZE - EPS, v0: 1 - (y0 + h) / SIZE + EPS, v1: 1 - y0 / SIZE - EPS };
  cells.set(key, c);
  return c;
}
/** Rows `r0`…`r1` (of `rows` in all) of a cell: one picture over several boxes (a girl's chest, waist, hips). */
export function rowsOf(c, r0, r1, rows) {
  const dv = (c.v1 - c.v0) / rows;
  return { u0: c.u0, u1: c.u1, v0: c.v1 - r1 * dv, v1: c.v1 - r0 * dv };
}
export const WHITE = () => cell('#white', 2, 2, set => { set(0, 0, 0xffffff); set(1, 0, 0xffffff); set(0, 1, 0xffffff); set(1, 1, 0xffffff); });
export const CLEAR = () => cell('#clear', 2, 2, () => {});
/** A grid of letters → a cell; `colourOf(letter)` gives a colour or null (transparent). */
export function gridCell(key, rows, colourOf) {
  return cell(key, rows[0].length, rows.length, set => rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) { const c = colourOf(row[x]); if (c !== null && c !== undefined) set(x, y, c); }
  }));
}

/** The pixel skin's own press of its brightest colours (after kit.js TAME); the batched crowd repeats it (crowd-instanced.js). */
export const SKIN_PRESS_GLSL = 'diffuseColor.rgb *= 1.0 - 0.18 * smoothstep( 0.55, 0.95, max( max( diffuseColor.r, diffuseColor.g ), diffuseColor.b ) );';
/** The one material of every skinned part: colour from the vertices × the atlas; '.' pixels cut out. */
export function personMat() {
  if (!material) {
    atlas();
    material = kit.toonMat({ color: 0xffffff, vertexColors: true, map: tex, alphaTest: 0.5 });
    // Daylight gives a lit face ~1.6× its colour: bright skin and pale cloth burnt to one flat cream. Press
    // only the brightest colours a little more than kit.js TAME does, so skin keeps its tone in the sun.
    // (The night copies, player-light.js / ambience.js, set their own hooks: no sun then, nothing to press.)
    // The Xa Xỉ metal hair (pixels painted with METAL_ALPHA) gets a moving shine; kept by the night copies (userData.luxeHook)
    material.onBeforeCompile = sh => {
      luxeSkinHook(sh);
      sh.fragmentShader = sh.fragmentShader.replace('diffuseColor.rgb = tameWhite( diffuseColor.rgb );',
        'diffuseColor.rgb = tameWhite( diffuseColor.rgb );\n\t' + SKIN_PRESS_GLSL);
    };
    material.customProgramCacheKey = () => 'personSkin';
    material.userData.luxeHook = luxeSkinHook;
    material.userData.rigidOk = true; // its hooks keep working skinned (rigid-skin.js; luxe-metal.js follows the bone)
  }
  return material;
}

const FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
/** Map a (cloned) geometry's UVs into the atlas: a box face by face from `cells` (px…nz, `all`), else the white cell. */
function uvInto(geo, cells) {
  const white = WHITE();
  let uv = geo.attributes.uv;
  const n = geo.attributes.position.count;
  if (!uv) { uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2); geo.setAttribute('uv', uv); }
  const box = n === 24 && cells;
  for (let i = 0; i < n; i++) {
    const c = box ? (cells[FACES[i >> 2]] || cells.all || white) : white;
    const u = box ? uv.getX(i) : 0.5, v = box ? uv.getY(i) : 0.5;
    uv.setXY(i, c.u0 + u * (c.u1 - c.u0), c.v0 + v * (c.v1 - c.v0));
  }
}
/**
 * Shadows: three.js r128's shadow pass ignores alphaTest, so the outer layer would cast its whole box over the
 * body under it (striped self-shadow). This depth material cuts the same see-through pixels.
 */
let depthMat = null;
function personDepthMat() {
  if (!depthMat) { atlas(); depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 }); }
  return depthMat;
}
const SKIN = { uv: uvInto, get material() { return personMat(); }, get depthMaterial() { return personDepthMat(); } };

/** A kit box (bottom at y) that shows atlas cells: `cells` { px, nx, py, ny, pz, nz, all }. */
export function SB(w, h, d, colour, x, y, z, parent, faceCells) {
  const m = B(w, h, d, colour, x, y, z, parent);
  if (m) { m.userData.cells = faceCells; m.userData.skin = SKIN; }
  return m;
}

/** Hex helpers. */
export function tone(hex, f) {
  const c = s => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * f)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}
