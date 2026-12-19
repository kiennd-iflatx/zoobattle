/**
 * Characters built from DATA (nana.js, and the next one is one more file in this folder listed in CHARACTERS):
 * a character definition lists boxes, a palette, the joints and a neutral face and its blink; this file turns it into
 * the same model a person of the game has (world.js personModel), so every people animation, seat, mount, held item,
 * outfit piece and crowd tier works on it without knowing the difference.
 *
 * What the model is made of (all meshes in the ONE shared vertex-colour toon material, like merged people):
 *   g (the body, origin on the soles)  ·  legs[0..1] (hips)  ·  arms[0..1] (shoulders)  ·  headG (the neck)
 *   headG holds the head with its hair, the hat (its own mesh: it can come off, or hide under a worn hat), and one
 *   mesh for each of the two faces (neutral and its blink), and one for each mood face (setFace) once it is shown; one shows at a time. Feelings are not faces: the game
 *   shows them as stickers over the head (ui/feeling-bubbles.js).
 * Every part is one mesh with its boxes merged, so rigid-skin.js folds the person into a few draw calls and
 * crowd-instanced.js / crowd-impostor.js draw her in a crowd. Geometry is shared by every model of a look.
 *
 * Turn: the definition is in the drawing's frame (front = +z, the character's -x side is "left"); the game's people
 * face +x with their first leg and arm on +z. A quarter turn about y (x' = z, z' = -x) is applied to every vertex.
 */
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { grp, vertexColorMat, kit } from '../../engine/kit.js';
import { STD, shapeAnchors } from '../body-shapes.js';
import nana from './nana.js';
import baNana from './ba-nana.js';

export const CHARACTERS = { nana, ba_nana: baNana };

/** The look a character carries in Registry.characters / on the server's agent: `character` picks the data, the rest keeps the code that reads a look (colours, sex) happy. */
export const characterLook = id => ({ character: id, ...CHARACTERS[id].look, skin: CHARACTERS[id].skin, girl: !!CHARACTERS[id].girl });

const TURN = new THREE.Matrix4().makeRotationY(Math.PI / 2);
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();

/**
 * A palette colour as it goes in the vertices. The data's palette is the approved drawing's; its `trim` (per key, a
 * multiplier) brings each colour to how it reads under the game's toon light: the light multiplies a lit face ~1.6 times
 * and kit.js presses pale colours, so greens and browns want less and skin a little more. Measured on shots of the
 * drawing's page and of the game, same view, key light from the front (character-lab.html?cmp=1&sun=page).
 */
const tone = (hex, k = 1) => {
  _c.setHex(hex);
  return [Math.min(1, _c.r * k), Math.min(1, _c.g * k), Math.min(1, _c.b * k)];
};

const mirrorBox = e => Array.isArray(e)
  ? [e[0], e[1], e[2], e[3], -e[4], e[5], e[6], e[7] ? [e[7][0], -e[7][1], -e[7][2]] : undefined]
  : { pos: [-e.pos[0], e.pos[1], e.pos[2]], rot: e.rot ? [e.rot[0], -e.rot[1], -e.rot[2]] : undefined, boxes: e.boxes.map(mirrorBox) };
const mirrorList = l => l.map(mirrorBox);

/** The six faces of a box: outward normal and the two edge directions (u × v = normal, so the corners run counter-clockwise from outside). */
const SIDES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] }, { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] }, { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const EPS = 0.004;
const THIN = 0.045;

/**
 * Boxes → one merged geometry with vertex colours (4 vertices a visible face). `list` is in the part's frame (before
 * `frame`); `frame` puts the part's frame into the model's (the turn, the scale, the arm's tilt). `colours` maps
 * palette keys to hex. A face that lies wholly inside another upright box is left out (a neck inside the shirt, a face
 * plate's back, a belt's ends): they can never be seen, and a crowd pays for every vertex. `whole`: the undersides too.
 */
function bake(list, colours, frame, trim = {}, whole = false) {
  const items = [];
  const walk = (entries, M, turned) => {
    for (const e of entries) {
      if (Array.isArray(e)) {
        const [w, h, d, key, x, y, z, rot] = e;
        const m = M.clone();
        _q.setFromEuler(_e.set(...(rot || [0, 0, 0])));
        m.multiply(new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s));
        const free = !turned && !rot;
        items.push({ w, h, d, key, m, box: free ? [m.elements[12], m.elements[13], m.elements[14]] : null });
      } else {
        _q.setFromEuler(_e.set(...(e.rot || [0, 0, 0])));
        walk(e.boxes, M.clone().multiply(new THREE.Matrix4().compose(_p.set(...e.pos), _q, _s)), turned || !!e.rot);
      }
    }
  };
  walk(list, new THREE.Matrix4(), false);
  const inside = (o, x, y, z) => Math.abs(x - o.box[0]) < o.w / 2 - 1e-4 && Math.abs(y - o.box[1]) < o.h / 2 - 1e-4 && Math.abs(z - o.box[2]) < o.d / 2 - 1e-4;
  const pos = [], nor = [], col = [], idx = [];
  const N = new THREE.Matrix3(), v3 = new THREE.Vector3();
  for (const it of items) {
    const rgb = tone(colours[it.key], trim[it.key]), half = [it.w / 2, it.h / 2, it.d / 2];
    const M = frame.clone().multiply(it.m);
    N.getNormalMatrix(M);
    for (const f of SIDES) {
      const axis = f.n[0] ? 0 : f.n[1] ? 1 : 2, uAx = f.u[0] ? 0 : f.u[1] ? 1 : 2, vAx = f.v[0] ? 0 : f.v[1] ? 1 : 2;
      const sgn = f.n[axis], su = f.u[uAx], sv = f.v[vAx];
      if (f.n[1] < 0 && !whole) continue; // undersides: the game camera is always above
      // a thin plate (a face's eye, a weave square, a badge) shows only its outward face; the rest is edge a pixel wide
      if (it.box && Math.min(it.w, it.h, it.d) <= THIN) {
        const thin = [it.w, it.h, it.d].indexOf(Math.min(it.w, it.h, it.d));
        if (axis !== thin || sgn !== Math.sign(it.box[thin] || 1)) continue;
      }
      if (it.box) { // hidden wholly inside one other upright box?
        const probe = (a, b) => { const q = [0, 0, 0]; q[axis] = sgn * (half[axis] + EPS); q[uAx] = su * a * (half[uAx] - 1e-3); q[vAx] = sv * b * (half[vAx] - 1e-3); return q; };
        const pts = [probe(0, 0), ...CORNERS.map(([a, b]) => probe(a, b))];
        if (items.some(o => o !== it && o.box && pts.every(q => inside(o, it.box[0] + q[0], it.box[1] + q[1], it.box[2] + q[2])))) continue;
      }
      const base = pos.length / 3;
      for (const [a, b] of CORNERS) {
        const q = [0, 0, 0];
        q[axis] = sgn * half[axis]; q[uAx] = su * a * half[uAx]; q[vAx] = sv * b * half[vAx];
        v3.set(q[0], q[1], q[2]).applyMatrix4(M);
        pos.push(v3.x, v3.y, v3.z);
        v3.set(...f.n).applyMatrix3(N).normalize();
        nor.push(v3.x, v3.y, v3.z);
        col.push(rgb[0], rgb[1], rgb[2]);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** The colours of a look: the drawing's palette with the looks' repaints (a worn shirt, pants, cap, a hair colour). */
function coloursOf(def, look) {
  const out = { ...def.palette };
  if (typeof look.backpack === 'number') out.pack = look.backpack;
  for (const role of Object.keys(def.recolour || {})) {
    const hex = look[role];
    const keys = def.recolour[role];
    // a colour is only a repaint when it differs from what the character starts with (its look carries the defaults)
    if (hex === undefined || hex === null || typeof hex !== 'number' || hex === def.look[role]) continue;
    const base = new THREE.Color(def.palette[keys[0]]), to = new THREE.Color(hex);
    for (const k of keys) {
      const o = new THREE.Color(def.palette[k]);
      const r = c => (base[c] > 0.001 ? o[c] / base[c] : 1);
      out[k] = new THREE.Color(Math.min(1, to.r * r('r')), Math.min(1, to.g * r('g')), Math.min(1, to.b * r('b'))).getHex();
    }
  }
  return out;
}

const cache = new Map();
const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

/** Part frames: the turn and the scale; `at` is the part's origin in the drawing (the soles are `ground` up). */
function frames(def) {
  const S = new THREE.Matrix4().makeScale(def.scale, def.scale, def.scale);
  const base = TURN.clone().multiply(S);
  const place = at => new THREE.Vector3(at[0], at[1] - def.ground, at[2]).applyMatrix4(base);
  return { base, place };
}

export function anchorsOf(def) {
  const s = def.scale, G = def.ground, N = shapeAnchors('normal');
  const hipY = (def.leg.at[1] - G) * s, torsoBottom = (def.body.at[1] + def.torso[0] - G) * s, torsoTop = (def.body.at[1] + def.torso[1] - G) * s;
  const neckY = (def.head.at[1] - G) * s, skullTop = (def.head.at[1] + 1.24 - G) * s;
  const h = (torsoTop - hipY) / STD.torsoH;
  const sx = def.torso[2] * s / STD.torsoHalfD, sz = def.torso[3] * s / STD.torsoHalfW;
  const armLen = (def.arm.reach || Math.abs(def.arm.boxes[0][5]) + def.arm.boxes[0][1] / 2) * s; // shoulder to hand
  const hatTop = (def.head.at[1] + def.head.hat.at[1] + 0.54 - G) * s;
  return Object.freeze({
    ...N, id: def.id, w: sz, d: sx, h,
    hipY, torsoTop, neckY, headDy: skullTop - STD.headFront[1], shoulderY: (def.arm.at[1] - G) * s,
    legZ: Math.abs(def.leg.at[0]) * s, legHalfW: def.leg.boxes[2][0] / 2 * s, legLen: hipY, armZ: Math.abs(def.arm.at[0]) * s,
    armHalf: def.arm.boxes[0][0] / 2 * s, reach: armLen,
    seatY: STD.seatY + (torsoBottom - STD.torsoBottom),
    headFront: [0.62 * s, skullTop],
    torso: { y: hipY - STD.hipY * h, sx, sy: h, sz },
    back: { x: 0, y: hipY + (STD.wingY - STD.hipY) * h - STD.wingY },
    sitDy: STD.hipY - hipY, wide: 1, hatTop,
  });
}

/** The face of a mood, built once per character and shared. */
function faceGeometry(def, colours, mood) {
  return memo(`${def.id}|face|${mood}|${JSON.stringify(colours)}`, () => {
    return bake(def.faces[mood], colours, frames(def).base, def.trim);
  });
}

function faceMesh(cx, mood) {
  const m = new THREE.Mesh(faceGeometry(cx.def, cx.colours, mood), vertexColorMat());
  m.castShadow = true; m.receiveShadow = true; m.visible = false; m.name = 'face-' + mood; // casts like the body so the rigid skin keeps ONE draw for the person
  return m;
}

const BLINK = { every: [2.4, 5.2], hold: 0.13 };

/** Per frame (ai.js pose): lift the arms out and away from the big head when raised, blink, show the right face, hide the cap under a hat. */
function rig(m, dt, t) {
  const cx = m.cx;
  if (!cx) return;
  // arms: when a hand goes above the chin it would pass through the hair and the buns at the side of the big head: lean it outward
  for (let i = 0; i < 2; i++) {
    const a = m.arms[i], up = -Math.cos(a.rotation.z), w = Math.min(1, Math.max(0, (up + 0.1) / 0.4)), k = cx.def.armOut * w * (i ? -1 : 1);
    a.rotation.x += k - cx.lean[i];
    cx.lean[i] = k;
    // a gesture reaches: her arms are short (a chibi), so an arm raised or held out grows by `reach` (a cartoon stretch)
    // and the hand keeps its size; a wave, a throw, a pointing hand then read from the game camera
    const r = Math.abs(a.rotation.z), g = Math.min(1, Math.max(0, (r - 0.6) / 0.9)), sy = 1 + (cx.def.reach || 0) * g * g * (3 - 2 * g);
    a.scale.y = sy;
    // held out in front it also turns a little away from the body (a forward arm does not move sideways when leaned about x)
    const yaw = (i ? 1 : -1) * (cx.def.armYaw || 0) * g;
    a.rotation.y += yaw - cx.yaw[i];
    cx.yaw[i] = yaw;
    if (i === 0) m.hand.scale.set(1, 1 / sy, 1);
  }
  // the neutral face blinks every few seconds; lying down, the eyes stay shut; a mood (setFace) shows its own face, no blink
  const lying = (m.pw && (m.pw.lie > 0.5 || m.pw.sleep > 0.5)) || m.posture === 'lie' || m.posture === 'sleep';
  let name = lying ? 'blink' : cx.mood || 'neutral';
  if (!cx.faces[name]) { const f = faceMesh(cx, name); f.visible = false; cx.headG.add(f); cx.faces[name] = f; } // built the first time it shows: a crowd pays only for the faces it sees
  if (name === 'neutral') {
    cx.blinkIn -= dt;
    if (cx.blinkIn < -BLINK.hold) cx.blinkIn = BLINK.every[0] + Math.random() * (BLINK.every[1] - BLINK.every[0]);
    if (cx.blinkIn < 0) name = 'blink';
  }
  if (cx.shown !== name) {
    for (const k in cx.faces) cx.faces[k].visible = k === name;
    cx.shown = name;
  }
  // the sleepy face: a small z and a big Z float up beside the head, grow, fade (shrink) and start again
  const dozing = name === 'sleepy' && cx.mood === 'sleepy';
  if (dozing && !cx.zz) cx.zz = makeZz(cx.headG, cx.def.scale);
  if (cx.zz) {
    cx.zz.visible = dozing;
    if (dozing) cx.zz.children.forEach((z, i) => floatZ(z, t, i, cx.def.scale));
  }
  // the cap: a worn hat takes its place
  if (cx.hat) cx.hat.visible = !!hatShown(m);
}

/**
 * Show a mood's face (a key of the character's `faces`: happy, angry, sad, love, scared, sleepy…) instead of the
 * neutral one; null / an unknown mood goes back to neutral (and its blink). The mood's mesh is built the first time
 * it shows (not folded into the person's rigid skin: one more draw while a mood shows). Lying down still shuts the eyes.
 * @returns {boolean} the character has that face
 */
export function setFace(model, mood) {
  const cx = model && model.cx;
  if (!cx) return false;
  const ok = !!(mood && mood !== 'blink' && cx.def.faces[mood]);
  cx.mood = ok && mood !== 'neutral' ? mood : null;
  return ok;
}
/** The moods a character has a face for (beside neutral and its blink). */
export const moodsOf = id => Object.keys((CHARACTERS[id] && CHARACTERS[id].faces) || {}).filter(k => k !== 'neutral' && k !== 'blink');

/** The zZ of a sleepy face, in head-local game units (the head faces +x). */
export const ZZ = { colour: 0x3e3a5c, sizes: [0.09, 0.14], rise: 0.5, period: 2.4, from: [0.05, 0.55, -0.42] };
/** One Z letter as one mesh (three thin boxes: top, slash, bottom), `s` tall. */
function zMesh(s) {
  const th = s * 0.22, parts = [
    new THREE.BoxGeometry(th, th, s).translate(0, s / 2 - th / 2, 0),
    new THREE.BoxGeometry(th, th, s).translate(0, -s / 2 + th / 2, 0),
    new THREE.BoxGeometry(th, th, s * 1.25).rotateX(Math.atan2(s - th, s - th)), // from the top right to the bottom left as seen from the front (+x)
  ];
  const m = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(parts), kit.mat(ZZ.colour));
  m.castShadow = false; m.receiveShadow = false; m.name = 'zz';
  return m;
}
/** The two letters, built the first time the sleepy face shows (own meshes: two more draws while dozing). */
function makeZz(headG, scale) {
  const g = new THREE.Group();
  g.name = 'zz';
  const k = scale / 0.46; // sized for Nana's head; a bigger or smaller character scales them
  ZZ.sizes.forEach(sz => g.add(zMesh(sz * k)));
  headG.add(g);
  return g;
}
/** Letter `i` at time `t`: rises from beside the head, drifts back, grows in and shrinks out (no transparency: batch-safe). */
function floatZ(z, t, i, scale) {
  const k = scale / 0.46, p = ((t / ZZ.period) + i * 0.5) % 1, grow = Math.sin(Math.PI * p);
  z.position.set(ZZ.from[0] * k, (ZZ.from[1] + p * ZZ.rise) * k, (ZZ.from[2] - p * 0.18) * k);
  z.rotation.set(Math.sin(t * 2 + i) * 0.25, 0, 0);
  z.scale.setScalar(Math.max(0.001, grow));
}

/** Her own hat is on: not taken off, and no worn hat in its place (a worn cap only repaints it: wear.js). */
function hatShown(m) {
  const { cx, _outfitData: worn } = m;
  if (cx.hatOff) return false;
  return !(worn && worn.hat) || m.look.cap !== cx.def.look.cap;
}

/** The person model of a character look (world.js personModel hands over when `look.character` is set); `look.whole`: one that may be seen from below (upside down, its soles). */
export function characterModel(look) {
  const def = CHARACTERS[look.character];
  if (!def) throw new Error('unknown character ' + look.character);
  const whole = !!look.whole, colours = coloursOf(def, look), ckey = def.id + '|' + JSON.stringify(colours) + (whole ? '|whole' : '');
  const F = frames(def), A = memo(def.id + '|anchors', () => anchorsOf(def));
  const g = grp(0, 0, 0, 0, 1, null);
  const mesh = (geo, parent, name) => {
    const m = new THREE.Mesh(geo, vertexColorMat());
    m.castShadow = true; m.receiveShadow = true; m.name = name;
    parent.add(m);
    return m;
  };
  // body: boxes relative to the torso origin, placed where it is on the model
  const bodyAt = F.place(def.body.at);
  const body = mesh(memo(ckey + '|body|' + !!look.backpack, () => bake(look.backpack && def.backpack ? [...def.body.boxes, ...def.backpack] : def.body.boxes, colours, new THREE.Matrix4().makeTranslation(bodyAt.x, bodyAt.y, bodyAt.z).multiply(F.base), def.trim, whole)), g, 'body');
  const limb = (spec, flip) => {
    const at = F.place(flip ? [-spec.at[0], spec.at[1], spec.at[2]] : spec.at);
    const part = grp(at.x, at.y, at.z, 0, 1, g);
    const tilt = (flip ? -1 : 1) * (spec.tilt || 0);
    const R = F.base.clone().multiply(new THREE.Matrix4().makeRotationZ(tilt));
    const up = spec.upright ? (flip ? mirrorList(spec.upright) : spec.upright) : [];
    const boxes = (flip ? mirrorList(spec.boxes) : spec.boxes).concat(flip ? spec.second || [] : spec.first || []); // `first` / `second`: only on that one of the pair, as written
    const geoTilted = memo(ckey + `|${spec.at}|${flip}|t`, () => bake(boxes, colours, R, def.trim, whole));
    const geoUp = up.length ? memo(ckey + `|${spec.at}|${flip}|u`, () => bake(up, colours, F.base, def.trim, whole)) : null;
    const merged = geoUp ? memo(ckey + `|${spec.at}|${flip}|m`, () => BufferGeometryUtils.mergeGeometries([geoTilted, geoUp])) : geoTilted;
    mesh(merged, part, 'limb');
    return part;
  };
  const legs = [limb(def.leg, false), limb(def.leg, true)];
  const arms = [limb(def.arm, false), limb(def.arm, true)];
  const hand = grp(0.06 * def.scale, -((def.arm.reach || Math.abs(def.arm.boxes[0][5]) + def.arm.boxes[0][1] / 2) - 0.1) * def.scale, 0, 0, 1, arms[0]); // a held item sits at the palm
  // head
  const headAt = F.place(def.head.at);
  const headG = grp(headAt.x, headAt.y, headAt.z, 0, 1, g);
  mesh(memo(ckey + '|head', () => bake(def.head.boxes, colours, F.base, def.trim, whole)), headG, 'head');
  let hat = null;
  if (def.head.hat) {
    const hg = memo(ckey + '|hat', () => bake([{ pos: def.head.hat.at, boxes: def.head.hat.boxes }], colours, F.base, def.trim, whole));
    hat = mesh(hg, headG, 'hat');
  }
  const cx = { def, colours, headG, hat, faces: {}, mood: null, shown: null, blinkIn: 2 + Math.random() * 2, lean: [0, 0], yaw: [0, 0], hatOff: false };
  for (const mood of ['neutral', 'blink']) { const f = faceMesh(cx, mood); headG.add(f); cx.faces[mood] = f; }
  cx.faces.neutral.visible = true; cx.shown = 'neutral';
  const o = { g, legs, arms, map: false, hand, heldId: null, held: null, heldCache: {}, look, baseLook: look, skin: def.skin, body, headG,
    shape: A.id, anchors: A, hairLift: 0, headLift: A.hatTop - 1.92, cx, rig };
  return o;
}

/**
 * Take the hat off a character that has one (the prank game steals it): the hat leaves the head and comes back as a
 * group of its own at the same place in the world (give it to the thief, drop it, throw it). `restoreHat` puts it back.
 * @returns {THREE.Group|null} the loose hat, not yet in any scene (the caller adds it)
 */
export function detachHat(model) {
  const cx = model && model.cx;
  if (!cx || !cx.hat || cx.hatOff) return null;
  cx.hatOff = true;
  cx.hat.visible = false;
  model.g.updateMatrixWorld(true);
  const loose = new THREE.Group(), copy = new THREE.Mesh(cx.hat.geometry, cx.hat.material);
  copy.castShadow = true; copy.receiveShadow = true;
  loose.add(copy);
  cx.hat.matrixWorld.decompose(loose.position, loose.quaternion, loose.scale);
  return loose;
}
/** Put the hat back on (the loose one, if any, is the caller's to remove). */
export function restoreHat(model) {
  const cx = model && model.cx;
  if (cx && cx.hat) { cx.hatOff = false; cx.hat.visible = !!hatShown(model); }
}
