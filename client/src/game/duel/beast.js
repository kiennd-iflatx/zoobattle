/**
 * The beasts: the game's own animal models, sized for the table, with the motions a fight needs. A model has only its
 * walk and idle pose, so a beast is moved as a whole about its feet (tilt, roll, stretch, squash, hops) and, over its
 * pose, by what it has (head, forelegs, wings, tail), in one of four manners: walker, bird, swimmer (fish and serpents), two-legged.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { Registry } from '../../engine/registry.js';
import { kit } from '../../engine/kit.js';
import { AnimalAI } from '../ai.js';
import { Settings } from '../settings.js';
import { rigidSkin, unRigid } from '../rigid-skin.js';
import { mergeAnimalParts } from '../part-merge.js';
import { setOrigin } from '../player-light.js';

const _box = new THREE.Box3(), _part = new THREE.Box3(), _v = new THREE.Vector3();
const STILL_AURA = { position: new THREE.Vector3(), scale: new THREE.Vector3(1, 1, 1), step() {}, free() {} }; // a Linh Thú's aura belongs to the world's stage, not here

const paints = new Map(); // `${material uuid}|${kind}` → the material worn for a moment
function painted(m, kind) {
  const key = m.uuid + kind;
  let c = paints.get(key);
  if (!c) {
    c = kind === 'white' ? new THREE.MeshBasicMaterial({ color: 0xffffff })
      : kit.toonMat({ color: { soot: 0x3a3130, wet: 0x6fa5e8, red: 0xff7a5a, gold: 0xffd86a }[kind] || 0xffffff, vertexColors: !!m.vertexColors, map: m.map || null });
    setOrigin(c, m);
    paints.set(key, c);
  }
  return c;
}
export function freePaints() { for (const c of paints.values()) c.dispose(); paints.clear(); }

// the aura on the ground (m over it); on the lowest graphics level its ring and a few motes, moved every fourth frame
const AURA_UP = 0.02, FEW = 0.5, FEW_EVERY = 4;
const AT_REST = { x: 0, y: 0, z: 0, h: 0, spin: 0, tilt: 0, roll: 0, sx: 1, sy: 1, s: 1, head: 0, paw: 0, wing: 0, run: 0 };
const solid = o => o.isMesh && !(o.material && o.material.transparent);

export class Beast {
  constructor(id, def) {
    this.id = id;
    this.way = ((gameData.creatures[id] || {}).body || {}).way || 'walk';
    const a = this.a = Object.assign(def.model((def.editor && def.editor.scale) || 1), {
      type: id, def, sp: { y: 0 }, speed: def.speed, heading: 0, turn: 2, vel: 0, stride: 0, amp: 0, lie: 0, sleep: 0, state: 'called', timer: 0, lookT: 1e9, lookY: 0, ph: 1, aura: STILL_AURA,
    });
    if (!a.legs) a.legs = [];
    // what flies or swims in the zoo keeps low over the table
    if (def.hover) a.def = Object.assign(Object.create(def), { hover: () => this.hover + Math.sin(this.t * 2.4) * this.hover * 0.35 });
    this.hover = 0.12; this.floor = 0;
    this.manner = this.way === 'swim' || this.way === 'serpent' || this.way === 'dragon' ? 'swim' : this.way === 'fly' ? 'bird' : a.legs.length >= 4 ? 'walk' : 'two';
    this.root = new THREE.Group(); this.body = new THREE.Group();
    this.root.add(this.body); this.body.add(a.g);
    this.t = Math.random() * 5;
    this.m = { ...AT_REST };
    this.still = false; this.gone = false; this.baseHead = null;
    this.pose(0.016); this.pose(0.5);
    this.box = this.measure();
    // (a jellyfish hangs its strands below its feet: it is held up so the lowest of it touches the table)
    this.below = this.box.min.y < -0.05 ? -this.box.min.y : 0;
    this.unit = 1;
    this.aura = null; this.glow = false;
    // an upright one (arms hung out from broad shoulders) seen side-on from the table's high camera is a column: on the
    // table (`toCamera`, the camera looks from +z) it turns its chest this much of the way to it, less while it runs
    this.toCamera = false; this.turn = 0;
  }
  measure() {
    this.root.updateMatrixWorld(true);
    _box.makeEmpty();
    this.a.g.traverse(o => { if (solid(o) && !o.isSkinnedMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); if (Number.isFinite(_part.min.x + _part.max.x + _part.min.y + _part.max.y)) _box.union(_part); } });
    return _box.clone();
  }
  /** Sized so it is about `size` m long or tall, the big ones still bigger than the small ones. */
  fit(size) {
    const s = this.box.getSize(_v), natural = Math.max(s.x * 0.8, s.y, s.z * 0.6);
    this.unit = size * (this.a.duelFit || 1) * Math.min(1.22, Math.max(0.86, Math.pow(natural / 1.5, 0.28))) / natural;
    this.height = (this.box.max.y + this.below) * this.unit;
    this.length = s.x * this.unit;
    this.width = s.z * this.unit;
    this.hover = 0.14 / this.unit;
    return this;
  }
  /** One skinned mesh a material: a beast is a handful of draw calls. */
  skin() {
    mergeAnimalParts(this.a);
    rigidSkin(this.a);
    const parts = new Set();
    for (const sm of this.a.g._rigidSkins || []) for (const p of sm._rigid.parts) parts.add(p.o);
    this.meshes = [];
    this.a.g.traverse(o => { if (o.isMesh && !parts.has(o) && !Array.isArray(o.material)) { o.castShadow = false; this.meshes.push({ o, m: o.material }); } });
    return this;
  }
  /** A Linh Thú's own aura, as at home: on the ground at its feet, at its size here; seen while `glow`. */
  dress() {
    const low = Settings.get('quality') === 'low', make = this.a.def.aura;
    if (!make || this.aura) return this;
    const g = make(low ? FEW : undefined);
    this.aura = { g, size: g.scale.x * this.a.g.scale.x, every: low ? FEW_EVERY : 1, n: 0 };
    g.visible = false;
    this.root.add(g);
    return this;
  }
  /** Painted whole for a moment: 'white' (a hit), 'soot', 'wet', 'red', 'gold'; null = itself. */
  paint(kind) {
    if (!this.meshes) return;
    for (const x of this.meshes) x.o.material = kind && !(x.m.transparent) ? painted(x.m, kind) : x.m;
  }
  pose(dt) {
    const a = this.a, m = this.m;
    this.t += dt;
    if (this.baseHead !== null && a.head) a.head.rotation.z = this.baseHead;
    a.vel = m.run;
    try { AnimalAI.pose(a, dt, this.t); } catch (e) { if (!this.poseBroken) { this.poseBroken = true; console.error('duel pose', this.id, e); } }
    if (a.head) { this.baseHead = a.head.rotation.z; a.head.rotation.z += m.head; }
    if (m.paw && a.legs.length >= 4) { a.legs[0].rotation.z += m.paw; a.legs[1].rotation.z += m.paw * 0.7; }
    const wings = a.flippers || a.wings;
    // (the zoo's eagle: its pose asks a mark its wings do not carry)
    if (wings) for (let i = 0; i < wings.length; i++) if (!Number.isFinite(wings[i].rotation.x)) wings[i].rotation.x = (i ? 1 : -1) * (0.15 + Math.sin(this.t * 4) * 0.15);
    // (a butterfly's lift is a little one, beaten fast: `wingLift`, `flutter`)
    if (m.wing && wings) {
      const lift = m.wing * (a.wingLift ?? 1) + (a.flutter ? Math.sin(this.t * 34) * 0.3 * Math.min(1, Math.abs(m.wing)) : 0);
      for (let i = 0; i < wings.length; i++) wings[i].rotation.x += (i ? 1 : -1) * lift;
    }
  }
  update(dt) {
    const m = this.m, breath = this.still ? 0 : Math.sin(this.t * 3.1) * 0.016;
    // (turned inside the body: it rears, stretches and rolls the way it faces, as one that does not turn)
    const T = this.toCamera ? (this.a.duelTurn || 0) * Math.max(0, 1 - m.run / 6) : 0;
    const d = T && Math.atan2(Math.sin(-Math.PI / 2 - m.h), Math.cos(-Math.PI / 2 - m.h));
    this.turn += (Math.max(-T, Math.min(T, d || 0)) - this.turn) * Math.min(1, dt * 10 || 1);
    if (this.turn) this.a.heading = this.turn;
    if (!this.still) this.pose(dt);
    if (this.turn) this.a.g.rotation.y = this.turn;
    this.root.position.set(m.x, m.y + this.floor + this.below * this.unit * m.s, m.z);
    this.root.rotation.y = m.h + m.spin;
    this.body.rotation.z = m.tilt; this.body.rotation.x = m.roll;
    const k = Math.max(0.001, m.s * this.unit);
    const A = this.aura;
    if (A) {
      A.g.visible = !!this.glow;
      if (this.glow) {
        A.g.scale.setScalar(A.size * k); A.g.position.y = AURA_UP - m.y; // (on the ground, whatever the hops)
        if (A.n++ % A.every === 0) A.g.step(this.t);
      }
    }
    this.body.scale.set(k * m.sx, k * (m.sy + breath), k * (1 + (1 - m.sy) * 0.4));
  }
  /** Put by for its next turn: as it was when it was made. */
  rest() {
    this.gone = true; this.glow = false;
    this.paint(null);
    this.still = this.flies = false; this.floor = 0;
    Object.assign(this.m, AT_REST);
    if (this.root.parent) this.root.parent.remove(this.root);
  }
  /** (a beast put by keeps its skin: `force`, it goes for good) */
  free(force = false) {
    if (this.gone && !force) return;
    this.gone = true;
    this.paint(null);
    unRigid(this.a);
    if (this.aura) { this.aura.g.free(); this.root.remove(this.aura.g); this.aura = null; }
    if (this.root.parent) this.root.parent.remove(this.root);
  }
}

/** A beast of a creature (a plain chicken for one whose model is missing). `picture`: for its portrait, left unskinned. */
export function makeBeast(id, { picture = false, size = 1.5 } = {}) {
  const def = Registry.animals.get(id) || Registry.animals.get('chicken');
  const b = new Beast(Registry.animals.get(id) ? id : 'chicken', def);
  if (!picture) b.fit(size).skin();
  return b;
}
