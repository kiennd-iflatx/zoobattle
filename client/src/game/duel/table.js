/**
 * The table: the painted picture (painting.js), the faint marks of the empty slots, the soft shadows, and where
 * everything stands on it. The unit is a card's width: the picture is laid under the cards as big as it takes.
 * Two layouts: 'tall' (a phone held upright: the rows far apart) and 'wide'.
 */
import * as THREE from 'three';
import { Painting } from './painting.js';
import { CW, CH, releaseTexture } from './cards.js';

const GAP = 1.17;
/** Two beasts stand at least this far from the rows' edges (wide: the room between the rows, in cards' widths). */
const MIDDLE = 0.95;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
/** A soft dark patch: a card's, a beast's. */
const cardShade = (g, w, h) => { g.shadowColor = '#1c2c08'; g.shadowBlur = w * 0.13; g.shadowOffsetX = w * 2; g.fillStyle = '#000'; g.fillRect(w * 0.14 - w * 2, h * 0.14, w * 0.72, h * 0.72); };
const beastShade = (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(24,36,8,1)'); r.addColorStop(0.5, 'rgba(24,36,8,.75)'); r.addColorStop(1, 'rgba(24,36,8,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); };
/** An empty slot: a paw in a dashed frame, as if trodden into the grass. */
function slotMark(g, w, h) {
  const k = w / 128;
  const paw = (dy, colour) => {
    g.fillStyle = colour;
    for (const [x, y, rx, ry] of [[0, 14, 25, 19], [-30, -10, 9, 12], [-11, -25, 9, 13], [11, -25, 9, 13], [30, -10, 9, 12]]) { g.beginPath(); g.ellipse(w / 2 + x * k, h / 2 + (y + dy) * k, rx * k, ry * k, 0, 0, 7); g.fill(); }
  };
  const frame = (d, colour) => { g.strokeStyle = colour; g.lineWidth = 4 * k; g.setLineDash([14 * k, 9 * k]); g.lineJoin = 'round'; g.strokeRect(7 * k, (7 + d) * k, w - 14 * k, h - 14 * k); };
  frame(2, 'rgba(50,84,14,.55)'); frame(0, 'rgba(255,255,220,.85)');
  paw(2, 'rgba(50,84,14,.4)'); paw(0, 'rgba(255,255,220,.6)');
}

/** Flat patches of one kind lying on the table: one instanced mesh. */
class Patches {
  constructor(scene, map, n, opacity) {
    this.mat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mat, n);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.n = n; this.i = 0;
    scene.add(this.mesh);
  }
  begin() { this.i = 0; }
  put(x, y, z, sx, sz) { if (this.i < this.n) this.mesh.setMatrixAt(this.i++, _m.compose(_p.set(x, y, z), FLAT, _s.set(sx, sz, 1))); }
  end() { this.mesh.count = this.i; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = this.i > 0; }
  free() { this.mesh.parent.remove(this.mesh); this.mesh.geometry.dispose(); releaseTexture(this.mat.map); this.mat.dispose(); this.mesh.dispose(); }
}

export class Table {
  constructor(scene, slots, title) {
    this.scene = scene; this.slots = slots; this.layout = 'tall'; this.row = 2; this.deckX = null;
    this.spots = [[], []]; // (the slots' places, for what is drawn every frame)
    this.painting = new Painting(scene, title);
    this.marks = new Patches(scene, canvas(192, Math.round(192 * CH / CW), slotMark), slots * 2, 0.62);
    this.cardShades = new Patches(scene, canvas(96, 128, cardShade), 26, 0.55);
    this.beastShades = new Patches(scene, canvas(64, 64, beastShade), 14, 0.6);
    this.use('tall');
  }
  /** The end's backdrop: rays, gold for a win, grey blue for a loss (null = put away). */
  rays(won) {
    if (this.wall) { this.scene.remove(this.wall); this.wall.geometry.dispose(); releaseTexture(this.wall.material.map); this.wall.material.dispose(); this.wall = null; }
    if (won === null) return;
    const map = canvas(512, 512, (g, w) => {
      const [a, b] = won ? ['#ffd566', '#ffb938'] : ['#9fb6c6', '#879fb1'];
      g.fillStyle = a; g.fillRect(0, 0, w, w); g.fillStyle = b;
      for (let i = 0; i < 12; i++) { const t = i * Math.PI / 6; g.beginPath(); g.moveTo(w / 2, w * 0.7); g.lineTo(w / 2 + Math.cos(t) * w * 1.2, w * 0.7 + Math.sin(t) * w * 1.2); g.lineTo(w / 2 + Math.cos(t + 0.26) * w * 1.2, w * 0.7 + Math.sin(t + 0.26) * w * 1.2); g.closePath(); g.fill(); }
    });
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map }));
    this.wall.position.set(0, 5, -6.5);
    this.scene.add(this.wall);
  }
  /** The picture of this layout, at the size it is measured at (then `fit`). */
  use(layout) {
    this.layout = layout; this.deckX = null;
    this.painting.use(layout);
    this.painting.stand(1, 0);
    this.setRing(this.span || 0);
  }
  /**
   * The cards as big as fit: the far row's top on the picture's line, the near row's bottom at `nearZ` (on the ground of
   * a picture that stands at 1), the three across the clearing. The middle between the rows becomes z = 0.
   */
  fit(nearZ) {
    const P = this.painting, M = P.P, top = P.spot(0, M.far)[1], bottom = Math.min(nearZ, P.spot(0, M.near)[1]);
    const card = Math.min((bottom - top) / (2 * CH + MIDDLE), 2 * M.room / ((this.slots - 1) * GAP + CW)), k = 1 / card;
    this.row = ((bottom - top) * k - CH) / 2;
    for (const side of [0, 1]) for (let i = 0; i < this.slots; i++) this.spots[side][i] = this.slot(side, i);
    P.stand(k, -(top + bottom) / 2 * k);
  }
  /** The frame the board's camera must show; `low`: a low screen, without the sign. */
  boardPoints(low) {
    const P = this.painting, { x, y } = (low && P.P.seeLow) || P.P.see, mid = P.P.rug[1][2];
    return [P.at(P.cx, y[0]), P.at(P.cx, y[1]), ...x.map(px => P.at(px, this.layout === 'tall' ? mid : P.P.decks[0][1]))];
  }
  /** Where the two fight: one nearer than the other on a tall screen, side by side on a wide one (`span`: their lengths added, m). */
  setRing(span) {
    this.span = span;
    const x = this.layout === 'tall' ? 0.52 : Math.max(1.1, span * 0.27 + 0.5), z = this.layout === 'tall' ? 1.05 : 0.16;
    const near = this.layout === 'tall' ? 0.8 : 0.28; // (nearer than the middle: the grass fills the screen; upright, the sign with a skill's name on it clears the far one's health)
    this.ring = [{ x: -x, z: z + near }, { x, z: -z + near }];
  }
  /** The middle of a slot (side 0 = the near one). */
  slot(side, i) { return { x: (i - (this.slots - 1) / 2) * GAP, y: 0.035, z: side === 0 ? this.row : -this.row }; }
  get deckSize() { return this.layout === 'tall' ? 0.56 : 0.8; }
  /** (`deckX`: the farthest from the middle the screen shows one whole.) */
  deck(side) {
    const P = this.painting, [x, , z] = P.at(...P.P.decks[side]), far = this.deckX || Infinity;
    return { x: Math.max(-far, Math.min(far, x)), y: 0.04, z };
  }
  fightPoints() {
    const out = [];
    for (const r of this.ring) for (const dx of [-0.9, 0.9]) for (const [y, z] of [[0, 0.6], [1.4, 0], [0, -0.6]]) out.push([r.x + dx, y, r.z + z]);
    return out;
  }
  /** The frame of two real beasts (their measured boxes, with room for a lunge and a leap); `k`: how big they are in it (1 = it is filled). */
  beastPoints(beasts, k = 1) {
    const out = [];
    for (const [i, b] of beasts.entries()) {
      const r = this.ring[i], hx = Math.max(b.length / k * 0.56, b.width / k * 0.5, 0.5) + 0.12, hz = Math.max(hx * 0.55, 0.62), top = b.height / k * 1.16 + 0.1;
      for (const dx of [-hx, hx]) out.push([r.x + dx, top, r.z - hz * 0.6], [r.x + dx, 0, r.z + hz]);
    }
    return out;
  }
  free() {
    this.rays(null);
    for (const x of [this.painting, this.marks, this.cardShades, this.beastShades]) x.free();
  }
}
