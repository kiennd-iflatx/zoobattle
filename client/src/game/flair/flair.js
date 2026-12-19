/**
 * Phong cách (flair) on characters — the show-off looks a player wears like clothes (game-data `flair`;
 * server/src/flair.js decides who has what). Three classes:
 *
 *   FlairEffect     the base of every look's effect: what it hangs on the body (onModel) or at the feet
 *                   (onRoot, a group that follows without turning), the scene's shared particle pools it
 *                   emits into (shared + at: one draw call per kind for every wearer), update(dt, t, k)
 *                   with k = 0..1 how strongly it shows (fading in and out), burst() the entrance when
 *                   put on, dispose(). A look = one subclass + Flair.define(id, Class) + its game-data line.
 *   CharacterFlair  the looks one character wears, slot by slot: wear(worn) swaps what changed (the old
 *                   fades out, the new fades in with its entrance), update() runs them.
 *   the system      every character with looks (wearFlair / dropFlair / updateFlair). Characters off the
 *                   screen, hidden (hide and seek, first-person view) are not updated; everything on the
 *                   screen is drawn in full: seeing each other's looks is the point.
 *
 * The bảng tên (plate) is not 3D: it is the name tag's style (ui/hud.js reads model.flairPlate).
 * A look that stands up over the head says how much in game-data (`lift`, metres): model.flairLift raises
 * the name tag and the player's arrow over it (ui/tag-anchor.js, app.js).
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { getWorld, getEngine } from '../state.js';
import { Settings } from '../settings.js';
import { Stage } from './flair-kit.js';
import { batchFlair, unbatchFlair } from './flair-batch.js';
import { feetPlacement, FEET_LIFT } from './feet-place.js';
import { groundUnder } from '../ground-under.js';
import { mountFootprint } from '../mounts.js';

const SLOTS = Object.keys(gameData.flair.slots).filter(s => s !== 'plate');
const ITEMS = gameData.flair.items;
const FADE_IN = 0.35, FADE_OUT = 0.4;
const SHOWN_MAX = { low: 4, medium: 8, high: 14 }; // most wearers whose looks run at once (the nearest to the camera)
const WORLD_SCALE = 1.35; // looks a little bigger in the world than up close, to read from the game's camera

/* ── The base class ───────────────────────────────────────────── */
export class FlairEffect {
  /** @param {{ model, root: THREE.Group, low: boolean, calm?: boolean, scale: number, stage: Stage }} ctx */
  constructor(ctx) {
    this.model = ctx.model;
    this.root = ctx.root;
    this.groundRoot = ctx.ground || ctx.root; // the ground under the person (under the mount while riding)
    this.low = ctx.low;
    this.calm = !!ctx.calm; // reduced motion (settings): slower, fewer sudden moves
    this.S = ctx.scale || 1; // sizes ×S: the world camera is far, the bag preview close
    this.stage = ctx.stage;  // the scene's shared particle pools (flair-kit.js Stage)
    this.part = ctx.part || null; // 'head' | 'back' | 'aura' | null: where on a shaped body its groups sit (frame())
    this._groups = []; this._framed = []; this._own = []; this._frameOf = undefined;
  }
  /** A group hung on the body (turns and moves with it). */
  onModel() { const g = new THREE.Group(); this.model.g.add(g); this._groups.push(g); this._framed.push([g, true]); this.frame(true); batchFlair(g); return g; }
  /** A group at the feet (follows, does not turn). */
  onRoot() { const g = new THREE.Group(); this.root.add(g); this._groups.push(g); this._framed.push([g, false]); this.frame(true); batchFlair(g); return g; }
  /**
   * Put the body and feet groups where the person's shape (model.anchors, body-shapes.js) has the head or the back:
   * the effect itself draws at standard heights. Big hair lifts what sits on the head. Rechecked every frame (a reskin).
   */
  frame(force) {
    const m = this.model, A = m.anchors;
    const sig = A ? `${A.id}|${m.hairLift || 0}` : '';
    const k = this.part === 'aura' ? this.wide : 1; // orbits round a wide body widen (scale x / z, not up)
    if (!force && sig === this._frameOf) return;
    this._frameOf = sig;
    let x = 0, y = 0;
    if (A && this.part === 'head') y = A.headDy + (m.hairLift || 0);
    else if (A && this.part === 'back') { x = A.back.x; y = A.back.y; }
    for (const [g, body] of this._framed) { g.position.set(body ? x : 0, body || this.part === 'head' ? y : 0, 0); g.scale.set(k, 1, k); }
  }
  /** A group on the ground: at the feet on foot, under the mount while riding (rings, glyphs, discs). */
  onGround() { const g = new THREE.Group(); this.groundRoot.add(g); this._groups.push(g); batchFlair(g); return g; }
  /** How far the ground lies below `root` (0 on foot, the ride's height on a mount): drop things to y + dropY. */
  get dropY() { return this.groundRoot.position.y - (this.groundRoot.userData.lift || 0) - this.root.position.y; } // the ground itself, not the lifted feet root
  /** Geometries / materials this effect made and must free. */
  keep(...things) { this._own.push(...things); return things[0]; }
  /** The scene's shared pool `key` (made once with make() → { geo, mat, n, opts }): emit in world coordinates (at). */
  shared(key, make) { return this.stage.pool(key, make); }
  /** A point near the feet (x, y, z from the root) in world coordinates, for the shared pools. */
  at(x, y, z) { const p = this.root.position, k = this.part === 'aura' ? this.wide : 1; return [p.x + x * k, p.y + y, p.z + z * k]; }
  /** How much wider than the standard body this person is (body-shapes.js anchors.wide): aura circles widen by it. */
  get wide() { return (this.model.anchors && this.model.anchors.wide) || 1; }
  /** Still on? (a timer set by burst() may fire after dispose). */
  get alive() { return !this._gone; }
  update(/* dt, t, k, camera */) {}
  burst() {}
  dispose() {
    this._gone = true;
    this._groups.forEach(g => { if (g.parent) g.parent.remove(g); unbatchFlair(g); });
    this._own.forEach(o => o && o.dispose && o.dispose());
    this._groups = []; this._own = [];
  }
}

/* ── The registry ─────────────────────────────────────────────── */
const CLASSES = new Map();
export const Flair = {
  /** Register the effect class of a look id (game-data flair.items). */
  define(id, Cls) { CLASSES.set(id, Cls); },
  has(id) { return CLASSES.has(id); },
  /** Effect ids for the slots that draw in 3D (all but the plate). */
  slots: SLOTS,
};

/* ── One character's looks ────────────────────────────────────── */
export class CharacterFlair {
  /** `ground(model)` = the ground under the wearer in the world (ground-under.js); the bag preview has none: its feet are its ground. */
  constructor(model, parent, { scale = 1, stage, ground = null } = {}) {
    this.model = model;
    this.scale = scale;
    this.stage = stage;
    this.ground = ground;
    this.root = new THREE.Group();
    parent.add(this.root);
    // the "Dưới chân" looks hang here: at the feet on foot, on the ground under the mount while riding
    this.feetRoot = new THREE.Group();
    parent.add(this.feetRoot);
    this.worn = new Map(); // slot → { id, fx, k }
    this.dying = [];       // effects fading out
  }
  /** Wear these looks ({ slot: id }); what did not change keeps running. */
  wear(worn) {
    const low = Settings.get('quality') === 'low', calm = !!Settings.get('reduceMotion');
    this.model.flairPlate = (worn && worn.plate) || null;
    this.model.flairLift = Math.max(0, ...SLOTS.map(s => (worn && ITEMS[worn[s]] && ITEMS[worn[s]].lift) || 0));
    for (const slot of SLOTS) {
      const id = worn && worn[slot] && CLASSES.has(worn[slot]) ? worn[slot] : null;
      const cur = this.worn.get(slot);
      if ((cur ? cur.id : null) === id) continue;
      if (cur) { this.dying.push(cur); this.worn.delete(slot); }
      if (id) {
        const part = slot === 'head' ? 'head' : slot === 'wing' ? 'back' : slot === 'aura' ? 'aura' : null;
        const fx = new (CLASSES.get(id))({ model: this.model, root: slot === 'feet' ? this.feetRoot : this.root, ground: this.feetRoot, low, calm, scale: this.scale, stage: this.stage, part });
        fx.burst();
        this.worn.set(slot, { id, fx, k: 0 });
      }
    }
  }
  get empty() { return !this.worn.size && !this.dying.length; }
  update(dt, t, camera, shown) {
    const p = this.model.g.position;
    this.root.position.set(p.x, p.y, p.z);
    this.root.visible = !!shown;
    const f = this.ground ? feetPlacement(p, mountFootprint(this.model), this.ground(this.model), FEET_LIFT) : feetPlacement(p, mountFootprint(this.model));
    this.feetRoot.position.set(f.x, f.y, f.z);
    this.feetRoot.userData.lift = this.ground ? FEET_LIFT : 0; // what feetPlacement raised it by (dropY takes it back off)
    this.feetRoot.scale.setScalar(f.s);
    this.feetRoot.visible = !!shown;
    for (const w of this.worn.values()) {
      w.k = Math.min(1, w.k + dt / FADE_IN);
      if (shown) { w.fx.frame(); w.fx.update(dt, t, w.k, camera); }
    }
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      d.k -= dt / FADE_OUT;
      if (d.k <= 0 || !shown) { d.fx.dispose(); this.dying.splice(i, 1); continue; }
      d.fx.update(dt, t, d.k, camera);
    }
  }
  dispose() {
    for (const w of this.worn.values()) w.fx.dispose();
    this.dying.forEach(d => d.fx.dispose());
    this.worn.clear(); this.dying = [];
    if (this.root.parent) this.root.parent.remove(this.root);
    if (this.feetRoot.parent) this.feetRoot.parent.remove(this.feetRoot);
    this.model.flairPlate = null; this.model.flairLift = 0;
  }
}

/* ── Every character with looks ───────────────────────────────── */
const chars = new Map(); // model → CharacterFlair
let world = null, stage = null; // the world's shared particle pools
const frustum = new THREE.Frustum(), _pm = new THREE.Matrix4(), sphere = new THREE.Sphere(new THREE.Vector3(), 2.6);

function clearAll() { for (const c of chars.values()) c.dispose(); chars.clear(); if (stage) { stage.dispose(); stage = null; } }

/** A character wears these looks ({ slot: id }, plate included); empty or null takes them all off. */
export function wearFlair(model, worn) {
  const w = getWorld();
  if (!w || !model || !model.g) return;
  if (w !== world) { clearAll(); world = w; }
  if (!stage) stage = new Stage(w.dynamicRoot, WORLD_SCALE);
  let c = chars.get(model);
  if (!c) {
    if (!worn || !Object.keys(worn).length) { model.flairPlate = null; return; }
    c = new CharacterFlair(model, w.dynamicRoot, { scale: WORLD_SCALE, stage, ground: m => groundUnder(getWorld(), m) });
    chars.set(model, c);
  }
  c.wear(worn || {});
}

/** The character is gone (left the room): its looks go now. */
export function dropFlair(model) {
  const c = chars.get(model);
  if (c) { c.dispose(); chars.delete(model); }
}

/** Every frame: run the looks of the characters on the screen. */
export function updateFlair(dt) {
  const w = getWorld(), engine = getEngine();
  if (w !== world) { clearAll(); world = w; }
  if ((!chars.size && !stage) || !engine) return;
  const camera = engine.camera, t = performance.now() / 1000;
  if (stage) stage.update(dt, camera); // every wearer's particles, one pass per kind
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(_pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  // a crowd: only the nearest wearers (to the camera) run their looks, the quality sets how many
  let near = null;
  const cap = SHOWN_MAX[Settings.get('quality')] || SHOWN_MAX.medium;
  if (chars.size > cap) {
    const cp = camera.position, d = m => { const p = m.g.position; return (p.x - cp.x) ** 2 + (p.z - cp.z) ** 2; };
    near = new Set([...chars.keys()].filter(m => m.g).sort((a, b) => d(a) - d(b)).slice(0, cap));
  }
  for (const [model, c] of chars) {
    if (!model.g || !model.g.parent) { c.dispose(); chars.delete(model); continue; }
    sphere.center.set(model.g.position.x, model.g.position.y + 1, model.g.position.z);
    const shown = (!near || near.has(model)) && model.g.visible && !model.concealed && !model._crowdLite && model.g.scale.x > 0.2 && frustum.intersectsSphere(sphere); // (a tourist fading in or out is tiny)
    c.update(dt, t, camera, shown);
    if (c.empty && !model.flairPlate) { c.dispose(); chars.delete(model); }
  }
}

/** Leaving the room / the game: everything goes. */
export function clearFlair() { clearAll(); world = null; }
