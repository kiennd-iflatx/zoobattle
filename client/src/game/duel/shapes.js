/**
 * The painted effect shapes of a skill (claws, fire, a wave…): every one in one picture (client/public/duel/ui/shapes.webp,
 * packed by scripts/duel-shapes.py), drawn as quads of two or three meshes whatever the skill shows: `low` lies among the beasts
 * (they stand in front of it), `high` is over everything. A draw call each, one plain material, no shader of its own.
 * A quad's fourth colour says how much it covers: the picture is sent up with its colours times its transparency, so 0
 * only adds its light, 1 paints over what is behind, and anything between.
 */
import * as THREE from 'three';
import { uiUrl, smallArt, decoded } from './art.js';
import { bitmapOf } from './decoded.js';
import { SHAPES } from './shapes-map.js';

const QUADS = 72;

class Layer {
  constructor(scene, material, order) {
    const g = this.geometry = new THREE.BufferGeometry(), idx = [];
    const of = size => new THREE.BufferAttribute(new Float32Array(QUADS * 4 * size), size).setUsage(THREE.DynamicDrawUsage);
    this.pos = of(3); this.uv = of(2); this.col = of(4);
    for (let i = 0; i < QUADS; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setAttribute('position', this.pos); g.setAttribute('uv', this.uv); g.setAttribute('color', this.col);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
    this.n = 0;
    scene.add(this.mesh);
  }
  quad(uv, c, r, u, red, green, blue, cover) {
    if (this.n >= QUADS) return;
    const i = this.n++ * 4, P = this.pos.array, T = this.uv.array, C = this.col.array;
    for (let v = 0; v < 4; v++) {
      const x = v & 1 ? 1 : -1, y = v & 2 ? 1 : -1, p = (i + v) * 3, t = (i + v) * 2, k = (i + v) * 4;
      P[p] = c.x + r.x * x + u.x * y; P[p + 1] = c.y + r.y * x + u.y * y; P[p + 2] = c.z + r.z * x + u.z * y;
      T[t] = x < 0 ? uv[0] : uv[2]; T[t + 1] = y < 0 ? uv[1] : uv[3];
      C[k] = red; C[k + 1] = green; C[k + 2] = blue; C[k + 3] = cover;
    }
  }
  end() {
    const n = this.n;
    this.n = 0;
    this.mesh.visible = n > 0;
    if (!n) return;
    this.geometry.setDrawRange(0, n * 6);
    for (const a of [this.pos, this.uv, this.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4 * a.itemSize); a.needsUpdate = true; }
  }
}

export class Shapes {
  constructor(scene) {
    const look = depthTest => new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.scene = scene;
    this.low = new Layer(scene, look(true), 4);
    this.card = new Layer(scene, look(true), 5);  // (a Linh Thú's painting, cutin.js)
    this.card2 = new Layer(scene, look(true), 6); // (a combo's second one)
    this.high = new Layer(scene, look(false), 30);
    this.layers = [this.low, this.card, this.card2, this.high];
    this.warming = false;
    this.map = null;
  }
  /** Fetched, decoded and given to the materials (once); it never fails: without it nothing is drawn. */
  load() {
    if (this.loading) return this.loading;
    const url = uiUrl(`shapes${smallArt() ? '-s' : ''}`);
    const give = image => {
      if (this.gone) return;
      const map = this.map = new THREE.Texture(image);
      map.premultiplyAlpha = true; map.needsUpdate = true;
      for (const l of this.layers) l.mesh.material.map = map;
    };
    return this.loading = bitmapOf(url).then(bm => {
      if (bm) { give(bm); return undefined; }
      const img = new Image();
      img.src = url;
      return decoded(img).then(() => give(img));
    }).catch(e => console.error('duel shapes', e));
  }
  has(pic) { return !!SHAPES[pic]; }
  /**
   * One quad. `c` its middle, `right` / `up` the plane it lies in (units), `m` [a, b, c, d]: where its half width
   * (a, b) and its half height (c, d) point in that plane; `rgb` its tint times how much it shows, `cover` 0..1 (see above).
   */
  put(layer, pic, c, right, up, m, rgb, cover) {
    const s = SHAPES[pic];
    if (!s) return;
    _r.copy(right).multiplyScalar(m[0]).addScaledVector(up, m[1]);
    _u.copy(right).multiplyScalar(m[2]).addScaledVector(up, m[3]);
    layer.quad(s.uv, c, _r, _u, rgb[0], rgb[1], rgb[2], cover);
  }
  /** A picture of its own (cutin.js, combo-act.js), `show` 0..1; `uv` left, bottom, right, top; `second`: one of two at a time. */
  paint(map, uv, c, right, up, m, show, second = 0) {
    const card = second ? this.card2 : this.card;
    card.mesh.material.map = map;
    _r.copy(right).multiplyScalar(m[0]).addScaledVector(up, m[1]);
    _u.copy(right).multiplyScalar(m[2]).addScaledVector(up, m[3]);
    card.quad(uv, c, _r, _u, show, show, show, show);
  }
  /** The frame's quads are all there. `warming`: drawn under the table (ready.js). */
  end() {
    if (this.warming) for (const l of this.layers) this.put(l, 'white', UNDER, RIGHT, UP, [0.01, 0, 0, 0.01], [0, 0, 0], 0);
    if (!this.map) for (const l of this.layers) l.n = 0;
    for (const l of this.layers) l.end();
  }
  free() {
    this.gone = true;
    for (const l of this.layers) { this.scene.remove(l.mesh); l.geometry.dispose(); l.mesh.material.dispose(); }
    if (this.map) this.map.dispose();
  }
}
const _r = new THREE.Vector3(), _u = new THREE.Vector3(), UNDER = new THREE.Vector3(0, -2, 0), RIGHT = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);
