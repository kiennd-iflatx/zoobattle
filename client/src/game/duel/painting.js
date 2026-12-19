/**
 * The table's look, one swappable part: a painted picture laid flat on the ground (y = 0). Where the painter stood is
 * worked out from the four corners of the rug of grass (a rectangle seen in perspective), so every spot of the picture
 * has its place on the ground and a card put there lies on the painted table at every size. One picture for wide
 * screens, one for upright ones (only the one in use is loaded, its half-size copy `-s` on a small or weak screen); past its edges its last row of wood goes on.
 * Another look = two more pictures in client/public/duel/ui and their marks in PICTURES.
 */
import * as THREE from 'three';
import { uiUrl, smallArt } from './art.js';
import { bitmapOf } from './decoded.js';
import { releaseTexture } from './cards.js';

export const LENS = 34;
/**
 * Marks in the picture, in px of a `w` × `h` copy of it. rug: the grass [left, right, y] far and near; far: the line the
 * far cards' top lies on; near: the lowest their bottom may; room: how much of the rug's width the three cards may
 * take; decks: mine, the foe's; sign: the wooden board's free face; see: what the screen must show (and `seeLow` on a low
 * one, without the board).
 */
const PICTURES = {
  wide: {
    w: 2576, h: 1449, rug: [[582, 1978, 222], [376, 2180, 1215]], far: 250, near: 1130, room: 0.74, decks: [[2262, 672], [298, 672]],
    sign: [985, 62, 1565, 162], see: { x: [196, 2380], y: [22, 1236] }, seeLow: { x: [196, 2380], y: [190, 1236] },
  },
  tall: {
    w: 1449, h: 2576, rug: [[203, 1248, 548], [133, 1318, 2118]], far: 660, near: 2060, room: 0.8, decks: [[1365, 1310], [85, 1310]],
    sign: [455, 346, 995, 452], see: { x: [126, 1324], y: [300, 2140] },
  },
};

export class Painting {
  constructor(scene, title) {
    this.scene = scene; this.text = title;
    this.g = new THREE.Group();
    scene.add(this.g);
    this.kind = null; this.k = 1; this.z = 0; this.shown = 1;
  }
  /** Show the picture of this shape of screen ('wide' | 'tall'). */
  use(kind) {
    if (this.kind === kind) return;
    this.drop();
    this.kind = kind;
    const P = this.P = PICTURES[kind], [[l0, r0, y0], [l1, r1, y1]] = P.rug;
    // where the rug's sides meet is the horizon: how far above the middle it is says how far down the painter looked
    this.cx = (l1 + r1) / 2;
    const far = (r0 - l0) / 2, near = (r1 - l1) / 2, horizon = y0 - far * (y1 - y0) / (near - far), f = this.f = P.h / 2 / Math.tan(LENS * Math.PI / 360);
    this.pitch = Math.atan((P.h / 2 - horizon) / f);
    this.sin = Math.sin(this.pitch); this.cos = Math.cos(this.pitch);
    this.unit = near / (f * this.sin + (y1 - P.h / 2) * this.cos); // the rug's half width, in heights of the painter's eye
    this.z0 = 0; this.z0 = (this.spot(0, y0)[1] + this.spot(0, y1)[1]) / 2;
    const small = smallArt();
    const url = uiUrl(`table-${kind}${small ? '-s' : ''}`);
    const map = this.map = new THREE.Texture(); // (a bitmap decoded before the match when it is ready, decoded.js; else the picture's own load)
    const shown = () => { if (this.map === map) this.mesh.visible = true; };
    bitmapOf(url).then(bm => {
      if (bm) { if (this.map === map) { map.image = bm; map.needsUpdate = true; shown(); } return; }
      new THREE.TextureLoader().load(url, img => { if (this.map === map) { map.image = img.image; map.needsUpdate = true; shown(); } });
    });
    map.anisotropy = 4;
    this.mesh = new THREE.Mesh(this.sheet(-0.8 * P.w, -0.5 * P.h, 1.8 * P.w, 1.5 * P.h, 26, 20, P.w, P.h), new THREE.MeshBasicMaterial({ map }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; this.mesh.visible = false;
    const [x0, sy0, x1, sy1] = P.sign;
    this.sign = new THREE.Mesh(this.sheet(x0, sy0, x1, sy1, 8, 2, 0, 0), new THREE.MeshBasicMaterial({ map: this.words(x1 - x0, sy1 - sy0), transparent: true, depthWrite: false, depthTest: false }));
    this.sign.renderOrder = 9; // the banner is drawn last: a card flying across the table passes under it, never over it
    this.sign.position.y = 0.002;
    this.name(this.shown);
    this.g.add(this.mesh, this.sign);
  }
  /** The ground under a picture spot: [x, z], the rug being 2 wide and its middle at 0. */
  spot(px, py) {
    const dx = px - this.cx, dy = py - this.P.h / 2, t = 1 / (this.f * this.sin + dy * this.cos) / this.unit;
    return [dx * t, (dy * this.sin - this.f * this.cos) * t - this.z0];
  }
  /** The same on the table as it stands now, [x, 0, z]. */
  at(px, py) { const [x, z] = this.spot(px, py); return [x * this.k, 0, z * this.k + this.z]; }
  /** How high the painter's eye is. */
  get eye() { return this.k / this.unit; }
  /** The rug half `k` wide, `z` nearer. */
  stand(k, z) { this.k = k; this.z = z; this.g.scale.setScalar(k); this.g.position.z = z; }
  /** A part of the picture as a mesh on the ground; uv over the whole picture, or (w = 0) over the part. */
  sheet(x0, y0, x1, y1, nx, ny, w, h) {
    const pos = [], uv = [], idx = [], nor = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny, px = x0 + (x1 - x0) * u, py = y0 + (y1 - y0) * v, [x, z] = this.spot(px, py);
      pos.push(x, 0, z); nor.push(0, 1, 0);
      uv.push(w ? px / w : u, w ? 1 - py / h : 1 - v);
      if (i < nx && j < ny) { const a = j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  /** The duel's name, cut into the sign. */
  words(w, h) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 640; c.height = Math.round(640 * h / w);
    let px = Math.round(c.height * 0.82);
    const font = () => { g.font = `900 ${px}px Nunito, 'Segoe UI', sans-serif`; };
    font();
    while (px > 20 && g.measureText(this.text).width > c.width * 0.94) { px -= 2; font(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const x = c.width / 2, y = c.height * 0.54;
    g.lineWidth = px * 0.2; g.strokeStyle = '#54290f'; g.strokeText(this.text, x, y);
    g.fillStyle = '#c98a35'; g.fillText(this.text, x, y + px * 0.04); g.fillStyle = '#ffe3a1'; g.fillText(this.text, x, y - px * 0.015);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }
  /** How much the name on the sign shows, 0..1. */
  name(k) { this.shown = k; this.sign.material.opacity = k; this.sign.visible = k > 0; }
  drop() {
    if (!this.mesh) return;
    for (const m of [this.mesh, this.sign]) { this.g.remove(m); m.geometry.dispose(); (m === this.sign ? releaseTexture : t => t.dispose())(m.material.map); m.material.dispose(); }
    this.mesh = this.sign = this.map = this.kind = null;
  }
  free() { this.drop(); this.scene.remove(this.g); }
}
