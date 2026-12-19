/**
 * Species portraits: pixel-art pictures of each species drawn from its own toon model, in the
 * look of the pixel icons (hard pixels, flat toon colours, a dark 1-pixel outline) but at
 * RES×RES instead of 12×12, each cropped to fill its frame. Rendered once per species to a data URL and cached.
 * Used by the encyclopedia cards; a locked card greys the same picture out in CSS.
 *
 * A separate tiny WebGL context does the rendering and is released shortly after the last
 * portrait, so it costs nothing while the encyclopedia is closed.
 */
import * as THREE from 'three';
import { oldLook } from '../engine/look.js';
import { Registry } from '../engine/registry.js';

const RES = 48;            // pixels per side; shown upscaled with `image-rendering: pixelated`
const SUPER = 4;           // rendered SUPER× larger, cropped to the shape, then sampled down to RES
const MARGIN = 2;          // empty pixels kept around the shape (the outline takes one)
const OUTLINE = [51, 38, 26]; // icon PALETTE K (#33261a)
const RELEASE_MS = 3000;
// Animals face +x. A face portrait looks at the head from the front, a little to the side;
// a whole-body one from the front-left and slightly above.
const VIEW_HEAD = new THREE.Vector3(1, 0.18, 0.3).normalize();
const VIEW_BODY = new THREE.Vector3(0.85, 0.5, 1.1).normalize();

// Four-legged animals show their face, like the race mount icons; the rest (birds, fish, insects)
// read better whole. Species whose face alone says little go whole too.
const WHOLE = new Set(['chameleon']);
const faceMode = (species, m) => !WHOLE.has(species) && m.head && (m.legs || []).length >= 4;

const cache = new Map();   // `${species}|${mode}` → data URL ('' when it cannot be drawn)
let rig = null, releaseTimer = 0;

function makeRig() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = RES * SUPER;
  let renderer;
  try {
    renderer = oldLook(new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, preserveDrawingBuffer: true }));
  } catch (e) { return null; }
  renderer.setPixelRatio(1);
  renderer.setSize(RES * SUPER, RES * SUPER, false);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  // The game's daytime light colours (engine.js), a little softer: the camera faces the lit sides
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9fae94, 0.5));
  const sun = new THREE.DirectionalLight(0xfff6e6, 0.75);
  sun.position.set(-1, 6, 4);
  scene.add(sun);
  const big = document.createElement('canvas');
  big.width = big.height = RES * SUPER;
  const out = document.createElement('canvas');
  out.width = out.height = RES;
  return { renderer, scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100), big, out };
}

function release() {
  if (!rig) return;
  rig.renderer.dispose();
  rig.renderer.forceContextLoss();
  rig = null;
}

/**
 * The render cropped to a square around the shape (so every portrait fills its frame the same
 * way), sampled down to RES with hard pixels, then hard alpha and a dark outline like the icons.
 */
function pixelize(src, big, out) {
  const N = RES * SUPER;
  const gb = big.getContext('2d', { willReadFrequently: true });
  gb.clearRect(0, 0, N, N);
  gb.drawImage(src, 0, 0);
  const a = gb.getImageData(0, 0, N, N).data;
  let x1 = N, y1 = N, x2 = -1, y2 = -1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (a[(y * N + x) * 4 + 3] < 110) continue;
    if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
  }
  if (x2 < 0) return '';
  const side = Math.max(x2 - x1 + 1, y2 - y1 + 1) * RES / (RES - MARGIN * 2);
  const cx = (x1 + x2 + 1) / 2, cy = (y1 + y2 + 1) / 2;

  const g = out.getContext('2d', { willReadFrequently: true });
  g.clearRect(0, 0, RES, RES);
  g.imageSmoothingEnabled = false;
  g.drawImage(big, cx - side / 2, cy - side / 2, side, side, 0, 0, RES, RES);
  const img = g.getImageData(0, 0, RES, RES), d = img.data;
  const solid = new Uint8Array(RES * RES);
  for (let i = 0; i < RES * RES; i++) {
    solid[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    d[i * 4 + 3] = solid[i] ? 255 : 0;
  }
  for (let y = 0; y < RES; y++) for (let x = 0; x < RES; x++) {
    const i = y * RES + x;
    if (solid[i]) continue;
    const near = (x > 0 && solid[i - 1]) || (x < RES - 1 && solid[i + 1]) ||
      (y > 0 && solid[i - RES]) || (y < RES - 1 && solid[i + RES]);
    if (!near) continue;
    d[i * 4] = OUTLINE[0]; d[i * 4 + 1] = OUTLINE[1]; d[i * 4 + 2] = OUTLINE[2]; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return out.toDataURL('image/png');
}

function draw(species, mode) {
  const def = Registry.animals.get(species);
  if (!def) return '';
  if (!rig) rig = makeRig();
  if (!rig) return '';
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(release, RELEASE_MS);

  const scale = (def.editor && def.editor.scale) || 1; // its pen size, so young ones keep their look
  const m = def.model(scale);
  const g = m.g;
  rig.scene.add(g);
  g.updateMatrixWorld(true);
  const head = (mode === 'head' || (mode === 'auto' && faceMode(species, m))) && m.head;
  // A face portrait draws the head alone (ears, mane, horns are its children), like the mount icons
  if (head) g.traverse(o => { if (o.isMesh) { let p = o; while (p && p !== head) p = p.parent; o.visible = !!p; } });
  const box = new THREE.Box3().setFromObject(head || g);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const r = Math.max(0.02, sphere.radius) * 1.05; // loose: the crop below frames it
  const { camera, renderer, scene } = rig;
  Object.assign(camera, { left: -r, right: r, top: r, bottom: -r, near: 0.01, far: r * 8 + 10 });
  camera.position.copy(sphere.center).addScaledVector(head ? VIEW_HEAD : VIEW_BODY, r * 3 + 3);
  camera.lookAt(sphere.center);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  // Geometries and materials come from the kit's shared caches: just drop the group
  scene.remove(g);
  return pixelize(renderer.domElement, rig.big, rig.out);
}

/**
 * Data URL of the pixel portrait of `species` ('head' = its face, 'body' = the whole animal,
 * 'auto' = the face of four-legged animals, the whole of the rest), or '' when it has no model
 * or WebGL is missing.
 */
export function speciesPortrait(species, mode = 'auto') {
  const key = `${species}|${mode}`;
  if (!cache.has(key)) {
    let url = '';
    try { url = draw(species, mode); } catch (e) { url = ''; }
    cache.set(key, url);
  }
  return cache.get(key);
}
