import * as THREE from 'three';
import { SKINS, NAME_POOLS, SHIRTS, PANTS, HAIR, HAIR_RANDOM, CAPS } from './config.js';
import { rand, pick } from './util.js';
import { inParts } from './nav.js';
import { runWorldLeave } from '../engine/world-leave.js';
import { B, grp, bakeStatic, bakeStaticSteps, disposeBaked, disposeGeometries, mergeParts, skipHiddenMatrices } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { dressLook } from './wear.js';
import { hairBoxes, hairKey, hairTop, HAIR_STYLES } from './hair-styles.js';
import { shapeOf, shapeAnchors, randomShape } from './body-shapes.js';
import { faceBoxes, faceOf, FACE_STYLES, EYE_COLOURS, eyesOf } from './face-styles.js';
import { designBody, designArm, designLeg, designKey, RANDOM_DESIGNS, ACCENTS } from './person-designs.js';
import { rigidSkin, unRigid } from './rigid-skin.js';
import { mergeAnimalParts } from './part-merge.js';
import { characterModel } from './characters/character-model.js';

/* Late-bound to break circular dep: ai.js ↔ world.js */
let _PersonAI = null;
export function setPersonAI(ai) { _PersonAI = ai; }

/* ==========================================================================
 * 7. WORLD
 * ========================================================================== */
class World {
  constructor(kind) {
    this.kind = kind;
    this.staticRoot = new THREE.Group();
    this.dynamicRoot = new THREE.Group();
    this.spaces = []; this.walk = []; this.playerObst = [];
    /** Raised ground on top of the walk rects: fn(x, z) → metres up (the stage platform), people and mounts stand on it. */
    this.lifts = [];
    this.pathSeats = []; this.roundSeats = []; this.standSeats = [];
    this.points = [];       // điểm tương tác: { kind, x, z, face, occ, ...dữ liệu riêng }
    this.vendors = []; this.clouds = [];
    this.animals = []; this.people = [];
    this.watchAnimals = []; this.plazaAnimals = [];
    this.named = {};
    this.strollSpot = null; // () => {x, z} cho khách vai 'path'
    this.isGrass = () => false; // (x, z) => có phải bãi cỏ (để nằm)
    this.homeFor = null;    // (agent) => { sp, role, noLitter?, transit? }
    this.view = null; this.home = null;
    this.usedNames = new Set();
  }
  /** `parts`: [x1, z1, x2, z2] rectangles of a space that is not one rectangle (an L-shaped tank); they overlap where they join. */
  addSpace(x1, z1, x2, z2, y, obst = [], parts = null) {
    const sp = { x1, z1, x2, z2, y, obst, parts, agents: [], water: null };
    this.spaces.push(sp);
    return sp;
  }
  liftAt(x, z) { let y = 0; for (const fn of this.lifts) y = Math.max(y, fn(x, z) || 0); return y; }
  spaceAt(x, z, except) { return this.spaces.find(sp => sp !== except && x > sp.x1 && x < sp.x2 && z > sp.z1 && z < sp.z2 && inParts(sp, x, z)) || null; }
  addPoint(kind, data) {
    if (!Registry.interactions.has(kind)) throw new Error('Interaction not declared: ' + kind);
    const p = Object.assign({ kind, face: 0, occ: null }, data);
    this.points.push(p);
    return p;
  }
  spawnAnimal(type, scale, sp, x, z, opts = {}) {
    const def = Registry.animals.get(type), model = def.model(scale);
    const a = Object.assign(model, {
      type, def, sp, r: def.r * (opts.rScale || 1), speed: def.speed * rand(0.85, 1.15), reach: def.reach * (model.s || 1),
      heading: rand(-Math.PI, Math.PI), turn: def.turn || 1.8, vel: 0, stride: rand(0, 6), amp: 0, lie: 0,
      state: 'idle', timer: rand(0.5, 4), lookT: 0, lookY: 0, ph: rand(0, 6), tx: x, tz: z, stuck: 0, ignore: null
    }, opts);
    a.g.position.set(x, sp.y, z);
    if (opts.noShadow) a.g.traverse(o => { o.castShadow = false; }); // (before the skin: a skin whose parts change their shadow flag later is dropped)
    mergeAnimalParts(a); // the plain boxes of one rigid part become one mesh (part-merge.js)
    rigidSkin(a); // one draw call per material (rigid-skin.js)
    this.dynamicRoot.add(skipHiddenMatrices(a.g));
    sp.agents.push(a); this.animals.push(a);
    return a;
  }
  /** Tên ngẫu nhiên hợp ngoại hình, không trùng trong cùng map (hết tên thì thêm số). */
  makeName(look) {
    const pool = look.scale && look.scale < 0.9 ? NAME_POOLS.kid : look.longHair ? NAME_POOLS.female : NAME_POOLS.male;
    const free = pool.filter(n => !this.usedNames.has(n));
    let name = free.length ? pick(free) : pick(pool) + ' ' + (this.usedNames.size + 1);
    this.usedNames.add(name);
    return name;
  }
  spawnPerson(sp, x, z, look, role, extra) {
    const a = Object.assign(personModel(look), {
      sp, role, r: 0.36, speed: rand(1.0, 1.5), heading: rand(-Math.PI, Math.PI), turn: 5, vel: 0, stride: rand(0, 6), amp: 0, sit: 0,
      state: 'stand', timer: rand(0.3, 2.5), act: null, face: null, onEnd: null, route: null, then: null, seat: null, slot: null,
      carry: null, litter: false, pointing: 0, pointT: 0, scanH: 0, scanT: 0, ph: rand(0, 6), ignore: null, stuck: 0,
      posture: null, place: null, overlay: null, tempItem: null, cleanup: null
    }, extra);
    if (!a.name) a.name = this.makeName(look);
    a.onEnd = () => _PersonAI.decide(a);
    a.g.userData.agent = a;
    a.g.position.set(x, sp.y, z);
    a._rigid = true; rigidPerson(a);
    this.dynamicRoot.add(skipHiddenMatrices(a.g));
    sp.agents.push(a); this.people.push(a);
    return a;
  }
  finalize() { bakeStatic(this.staticRoot); }
  /** finalize as a generator (engine/build-queue.js) */
  finalizeSteps() { return bakeStaticSteps(this.staticRoot); }
  mount(scene) { scene.add(this.staticRoot, this.dynamicRoot); }
  dispose(scene) {
    scene.remove(this.staticRoot, this.dynamicRoot);
    disposeBaked(this.staticRoot);
    disposeGeometries(this.dynamicRoot); // (people, animals, props the world drew: they leak on the GPU otherwise)
    runWorldLeave([this.staticRoot, this.dynamicRoot]); // registries that name this world's meshes forget them (engine/world-leave.js)
  }
}

/** Mô hình người (dùng cho mọi du khách, nhân vật, người bán). */
function personModel(look) {
  if (look.character) return characterModel(look); // a character built from data (game/characters): the same joints
  const g = grp(0, 0, 0, 0, 1, null);
  const skin = look.skin || pick(SKINS);
  const A = shapeAnchors(shapeOf(look)); // Dáng người (body-shapes.js): limbs stretched by their groups
  const legs = [A.legZ, -A.legZ].map(z => {
    const lg = grp(0, A.hipY, z, 0, 1, g);
    designLeg(lg, look, skin); // pixel-skin clothes (person-designs.js)
    lg.scale.set(A.legW, A.leg, A.legW);
    return lg;
  });
  const arms = [A.armZ, -A.armZ].map(z => {
    const a = grp(0, A.shoulderY, z, 0, 1, g);
    designArm(a, look, skin);
    a.scale.set(A.armW, A.arm, A.armW);
    return a;
  });
  if (look.map) arms.forEach(a => { a.rotation.z = 1.2; });
  personBody(g, look, skin);
  personHead(g, look, skin, -A.headDy);
  const hand = grp(0.12, -0.66, 0, 0, 1, arms[0]); // món cầm tay gắn vào đây
  hand.scale.set(1 / A.armW, 1 / A.arm, 1 / A.armW); // held items keep their size on any arm
  // One draw call per rigid part (body with head, each leg, each arm) instead of one per box
  const body = mergeParts(g, 'person|' + lookKey(look, skin));
  legs.forEach(lg => mergeParts(lg, 'leg|' + look.pants + '|' + skin + '|' + designKey(look)));
  arms.forEach(a => mergeParts(a, 'arm|' + look.shirt + '|' + skin + '|' + designKey(look)));
  if (look.scale) g.scale.setScalar(look.scale);
  // hairLift: how far big hair stands over the usual top; headLift: the name tag / arrow / lamp over the head
  const hairLift = Math.max(0, hairTop(look) - 1.92);
  return { g, legs, arms, map: !!look.map, hand, heldId: null, held: null, heldCache: {}, look, baseLook: look, skin, body, headG: null,
    shape: A.id, anchors: A, hairLift, headLift: A.headDy + hairLift };
}

const NECK_Y = 1.26; // personModel: the head turns about the bottom of the head box

/**
 * A person of the world (World.spawnPerson, `model._rigid`) drawn as one skinned mesh per material
 * (rigid-skin.js): the merged body, head, legs and arms, and the worn outfit pieces. Held items, looks and
 * anything else hung on the parts stay their own meshes. Built again after every rebuild of the parts.
 */
function rigidPerson(model) {
  if (!model || !model._rigid) return;
  rigidSkin(model, [model.g, model.headG, ...(model.legs || []), ...(model.arms || []), ...(model._outfit || [])]);
}

/** The head boxes (head, hair, eyes, cap), `dy` below where they sit on a standing person. */
function personHead(parent, look, skin, dy) {
  B(0.52, 0.52, 0.52, skin, 0, 1.26 - dy, 0, parent);
  hairBoxes(parent, look, dy);
  faceBoxes(parent, look, dy); // Khuôn mặt: the eyes and what else is on the front of the head
  if (look.cap) { B(0.58, 0.12, 0.58, look.cap, -0.02, 1.76 - dy, 0, parent); B(0.3, 0.06, 0.4, look.cap, 0.38, 1.76 - dy, 0, parent); }
}

const BACKPACK = 0x2f7d4a; // `look.backpack: true` (random visitors); worn backpacks give their own colour

/** The body boxes: torso, backpack, the map a guide holds. */
function personBody(g, look, skin) {
  const n0 = g.children.length;
  designBody(g, look, skin);
  if (look.backpack) B(0.22, 0.5, 0.48, look.backpack === true ? BACKPACK : look.backpack, -0.29, 0.66, 0, g);
  if (look.map) {
    B(0.04, 0.42, 0.62, 0xe6edf2, 0.62, 0.95, 0, g).rotation.z = -0.3;
    B(0.05, 0.3, 0.2, 0x7cb5d9, 0.6, 1.0, 0.1, g).rotation.z = -0.3;
  }
  shapeBody(g, n0, shapeAnchors(shapeOf(look)), skin);
}

/**
 * Dáng người: the body boxes from child `n0` on were built at standard height; add the shape's belly / chest
 * blocks (copies of the first torso box, so they wear the same pixel shirt), then move and stretch everything
 * into the torso frame and put the neck between torso and head (body-shapes.js anchors). Also used by the
 * Làng's tourists (world-life-npc.js).
 */
function shapeBody(g, n0, A, skin) {
  if (A.id === 'normal') return;
  const torso = g.children.slice(n0).find(m => m.isMesh && m.geometry && m.geometry.parameters);
  const block = (sx, sy, sz, x, y) => {
    // the pixel-skin mark (cells + skin) is shared as is: kept off the clone, which would deep-copy userData
    // through JSON (a texture in it is turned into a PNG string: the costliest part of a reskin in a crowd)
    const ud = torso.userData;
    torso.userData = {};
    const m = torso.clone(), p = torso.geometry.parameters;
    torso.userData = ud;
    m.userData = ud;
    m.scale.set(sx / p.width, sy / p.height, sz / p.depth); m.position.set(x, y, 0);
    g.add(m);
  };
  if (torso && A.belly) { block(0.14 * A.belly, 0.38, 0.56, 0.16 + 0.07 * A.belly, 0.84); block(0.3, 0.32, 0.64 + 0.1 * A.belly, -0.02, 0.82); }
  if (torso && A.sh > A.w) block(0.38, 0.3, 0.64 * A.sh / A.w, 0, 1.08); // broad shoulders over a narrow waist
  for (const m of g.children.slice(n0)) {
    if (!m.isMesh) continue;
    m.position.set(m.position.x * A.d, A.torso.y + m.position.y * A.h, m.position.z * A.w);
    m.scale.set(m.scale.x * A.d, m.scale.y * A.h, m.scale.z * A.w);
  }
  if (A.neck) B(0.2, A.neck + 0.04, 0.2, skin, 0, A.torsoTop - 0.02, 0, g);
}

const lookKey = (look, skin) => look.character ? ['char', look.character, look.shirt, look.pants, look.cap || 0, look.hair, look.backpack === true ? 1 : look.backpack || 0].join('|') : [shapeOf(look), look.shirt, look.pants, hairKey(look), faceOf(look), eyesOf(look), designKey(look), skin, look.backpack === true ? BACKPACK : look.backpack || 0, look.cap || 0, look.map ? 1 : 0].join('|');

/**
 * Give a person a head that turns on its own (`model.headG`, about the neck): the merged body is
 * rebuilt without the head and the head becomes its own merged part (one more draw call). Done
 * only for someone who needs it (a rider looking ahead while bent forward); worn hats and glasses
 * move onto the head (outfits.js). Idempotent.
 */
function splitHead(model) {
  if (!model || model.headG || !model.look || !model.body) return model ? model.headG : null;
  const { g, look, skin } = model;
  unRigid(model);
  g.remove(model.body);
  personBody(g, look, skin);
  model.body = mergeParts(g, 'person-body|' + lookKey(look, skin)) || model.body;
  const head = grp(0, NECK_Y + (model.anchors ? model.anchors.headDy : 0), 0, 0, 1, g);
  personHead(head, look, skin, NECK_Y);
  mergeParts(head, 'person-head|' + lookKey(look, skin));
  model.headG = head;
  model._nightLook = null; // new parts in plain materials (ambience.js setNightLook)
  if (model._outfitData) { const o = model._outfitData; model._outfitKey = null; model._outfitApply(model, o); }
  rigidPerson(model);
  return head;
}
/**
 * Give an existing person a new look in place (character card, or clothes that repaint the
 * shirt / pants / cap / backpack): the body, legs, arms and head are rebuilt, while the group
 * itself — and what hangs on it (aura ring, disguise, camera target, the agent behind it) —
 * stays. `look` is the character's own (undressed) look, kept as `model.baseLook`; the model is
 * built with the worn clothes on (wear.js dressLook). Worn pieces and the held item come back.
 */
function reskinPerson(model, baseLook) {
  if (!model || !model.g || !baseLook) return;
  // A look without its own skin got a random one: keep it, the skin is the person's, not the clothes'
  if (!baseLook.skin && model.skin) baseLook = { ...baseLook, skin: model.skin };
  const look = dressLook(baseLook, model._outfitData, model._hairData);
  const { g } = model;
  const hadHead = !!model.headG && !model.cx; // split by splitHead (a data character's head is its own part anyway)
  unRigid(model);
  const old = new Set([model.body, model.headG, ...(model.legs || []), ...(model.arms || [])].filter(Boolean));
  if (model._outfit) { model._outfit.forEach(r => r.parent && r.parent.remove(r)); model._outfit = null; }
  model._outfitKey = null;
  [...g.children].forEach(c => { if (old.has(c)) g.remove(c); });
  const fresh = personModel(look);
  [...fresh.g.children].forEach(c => g.add(c));
  g.scale.setScalar(look.scale || 1);
  model._nightLook = null;
  Object.assign(model, {
    legs: fresh.legs, arms: fresh.arms, hand: fresh.hand, map: fresh.map, look: fresh.look, baseLook, skin: fresh.skin,
    body: fresh.body, headG: fresh.headG || null, heldId: null, held: null, heldCache: {}, cx: fresh.cx, rig: fresh.rig,
    shape: fresh.shape, anchors: fresh.anchors, hairLift: fresh.hairLift, headLift: fresh.headLift,
  });
  if (hadHead && !model.headG) splitHead(model);
  else if (model._outfitData && model._outfitApply) model._outfitApply(model, model._outfitData);
  rigidPerson(model);
}
const STYLE_IDS = Object.keys(HAIR_STYLES);
/**
 * A random visitor: every shape, face, hairstyle and colour can come up, weighted so a crowd is mostly ordinary
 * people with plenty of odd ones (body-shapes.js SHAPE_WEIGHTS; natural hair colours twice as likely as wild ones).
 */
const randomLook = () => {
  const hairStyle = pick(STYLE_IDS), girl = !!HAIR_STYLES[hairStyle].long || ['ponytail', 'pigtails', 'bun', 'braid'].includes(hairStyle);
  return {
    shirt: pick(SHIRTS), pants: pick(PANTS), hair: Math.random() < 0.6 ? pick(HAIR) : pick(HAIR_RANDOM), hairStyle, face: pick(Object.keys(FACE_STYLES)), longHair: !!HAIR_STYLES[hairStyle].long,
    shape: randomShape(),
    girl, design: pick(RANDOM_DESIGNS[girl ? 'girl' : 'boy']), accent: pick(ACCENTS), eyes: pick(Object.keys(EYE_COLOURS)),
    hairAcc: girl && Math.random() < 0.4 ? pick(['bow', 'flower', 'scrunchie', 'band']) : null,
    backpack: Math.random() < 0.25, cap: Math.random() < 0.2 ? pick(CAPS) : null
  };
};

export { World, personModel, splitHead, reskinPerson, rigidPerson, lookKey, NECK_Y, randomLook, shapeBody };
