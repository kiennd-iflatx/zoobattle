/**
 * Linh Thú — the creatures of Vietnamese legend and world myth (game-data `spirits`): the first thirty from the design
 * page sample/wireframe.html, the others built by hand (species-myth-*.js; all of them: spirit-shapes.js), summoned from eggs and walking behind their owner (game/spirit-pets.js).
 *
 * The shapes are the page's own: `node scripts/import-spirits.js` copies its boxes into spirit-voxels.js
 * (generated), spirit-shape.js builds them with the page's rules (tapers, rotations, painted patches, the
 * rig: legs, wings, head, fins, tails; the dragons' and serpents' travelling wave), and this file turns
 * that into meshes: one vertex-coloured toon mesh per moving part (and per stretch of a waving body), each
 * in a pivot group the pose turns. The page's effects (the rank's ring, the element's particles) are
 * spirit-aura.js, built the first time the creature is posed (so measuring a model never sees them).
 *
 * Every one can be ridden: walkers are sized so their back stands about 1.05 m at pen size; fliers,
 * swimmers, dragons and serpents keep low over the ground (`hover`), like the zoo's fliers.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { kit } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { editor } from './species.js';
import { Settings } from './settings.js';
import { SHAPES } from './spirit-shapes.js';
import { shapeOf, faceQuads, animAngle, waveOf, bodyMotion } from './spirit-shape.js';
import { makeAura } from './spirit-aura.js';
import { sizeTarget, auraUpToOf } from '@shared/spirit-size';
import { fxPuffs } from './fx.js';

const SP = gameData.spirits;
const spec = id => SP.species[id];
const WALK = () => [['wander', 2.5], ['idle', 3], ['graze', 1.2]];
const FLOAT = () => [['wander', 3], ['idle', 2.5]];
// How high each way of moving keeps over the ground (m), and how fast it goes
const HOVER = { fly: 0.55, swim: 0.4, dragon: 0.5, serpent: 0.5 };
const SPEED = { walk: 1.2, waddle: 1.1, fly: 1.25, swim: 1.1, dragon: 1.2, serpent: 1.15 };
// Tempo of the page's motion for every Linh Thú that does not walk (wings, fins, tails, the wave, the bob)
const MAJESTY = 0.55;
const WAVES = new Set(['dragon', 'serpent']);
const BIN = 1.2;     // a waving body is cut in stretches this long (page units), each riding the wave
// a colour '!#rrggbb' shines: times this, it is full bright in shade and at night with no material of its own; '+': brighter than paint
const LIT = { '!': 2.4, '+': 1.3 };
const PATCH = 0.02;  // painted patches stand this far off their face (page units)
// A dragon or serpent carries its rider this share of its length ahead of its middle (behind the neck)
const RIDE_FRONT = 0.18;
const RIDE_PIN = 2.2; // m
const RIDE_CALM = 1.4; // m: a tail or fin swinging from this near a rider swings less, the nearer the less
const RIDE_WING = 0.35; // a ridden flier beats its wings this much (× the page's): big wings flapping up hid the rider
// A Linh Thú walking behind its owner is its own length (game-data spirits.species.<id>.petLen, m:
// a dragon long, a crow small), never taller or wider (wings) than this
const PET_MAX_H = 2.0, PET_MAX_W = 3.0;
// The aura's ground stands this far over the ground (m), like the friendship ring under a player
// (outfits.js applyAura): over the grass and the paving stones
const AURA_LIFT = 0.18;
// Now and then a flier (and a dragon or serpent) climbs, glides a moment and swoops back down (m over its
// usual height; s): never while ridden (a mount is always 'called', and its rider sits on its back) nor asleep
const SOARS = new Set(['fly', 'dragon', 'serpent']);
const SOAR = { gapMin: 6, gapMax: 18, firstMax: 10, durMin: 5, durMax: 8, hMin: 1.2, hMax: 2.4, dip: 0.35 };
const FLAP = { climb: 1.35, glide: 0.2, swoop: 0.3 }; // wing beat (× the page's) while soaring
const between = (lo, hi) => lo + Math.random() * (hi - lo);
const smooth = u => u * u * (3 - 2 * u);
/** Height over the usual hover at time t (m) and how the wings go, or null between soars. */
function soarAt(a, t) {
  let S = a.soar;
  if (!S) S = a.soar = { at: t + between(2, SOAR.firstMax), dur: 0 };
  if (!S.dur) {
    if (t < S.at) return null;
    if (a.state === 'called' || a.state === 'sleep' || (a.sleep || 0) > 0.05) { S.at = t + between(2, 5); return null; }
    Object.assign(S, { t0: t, dur: between(SOAR.durMin, SOAR.durMax), h: between(SOAR.hMin, SOAR.hMax) });
  }
  const u = (t - S.t0) / S.dur;
  if (!(u >= 0 && u < 1)) { S.dur = 0; S.at = t + between(SOAR.gapMin, SOAR.gapMax); return null; }
  if (u < 0.4) return { y: S.h * smooth(u / 0.4), how: 'climb' };
  if (u < 0.65) return { y: S.h + Math.sin((u - 0.4) / 0.25 * Math.PI) * 0.08, how: 'glide' };
  // the swoop: down fast, a little under the usual height, then back up to it
  const v = (u - 0.65) / 0.35;
  return { y: S.h * (1 - smooth(Math.min(1, v * 1.3))) - SOAR.dip * Math.sin(Math.PI * v) ** 2 * v, how: 'swoop' };
}
// At home (roaming its owner's world) a flier keeps a cruising height it changes now and then: sometimes
// low over the ground, sometimes high over the builds (m over its usual hover; s between changes). Called
// by a wave, petted or going to sleep it comes down low (faster going down when called)
const CRUISE = { lowMax: 0.8, highMin: 2.5, highMax: 6, highOdds: 0.55, holdMin: 6, holdMax: 16, firstMax: 6,
  up: 1.1, down: 1.4, called: 3.2, accel: 1.6 };
const COME_DOWN = new Set(['called', 'greet', 'attentive', 'sleep']);
/** Cruising height of a Linh Thú roaming at home (m over its usual hover); eased, so it climbs and glides down. */
function cruiseAt(a, t) {
  let C = a.cruise;
  if (!C) C = a.cruise = { y: 0, v: 0, aim: 0, next: t + between(1, CRUISE.firstMax), lt: t };
  const dt = Math.min(0.1, Math.max(0, t - C.lt));
  C.lt = t;
  const low = COME_DOWN.has(a.state) || a.careQueue || (a.sleep || 0) > 0.05;
  if (low) C.next = Math.max(C.next, t + between(2, 5)); // a fresh height only some time after it is left alone
  else if (t >= C.next) {
    C.aim = Math.random() < CRUISE.highOdds ? between(CRUISE.highMin, CRUISE.highMax) : between(0, CRUISE.lowMax);
    C.next = t + between(CRUISE.holdMin, CRUISE.holdMax);
  }
  const aim = low ? 0 : C.aim, fast = a.state === 'called' || a.careQueue;
  const want = Math.max(-(fast ? CRUISE.called : CRUISE.down), Math.min(CRUISE.up, (aim - C.y) * 0.9));
  C.v += (want - C.v) * Math.min(1, dt * CRUISE.accel * (fast ? 2 : 1));
  C.y = Math.max(0, C.y + C.v * dt);
  return { y: C.y, how: C.v > 0.25 ? 'climb' : C.v < -0.25 ? 'swoop' : C.y > 2 ? 'glide' : null };
}
/** The usual hover plus any soar; leaves on `a` the nose's pitch and the wings' beat for poseSpirit. */
function hoverOf(a, t, base, mv) {
  const sr = !SOARS.has(mv) ? null : a.homeSpirit ? cruiseAt(a, t) : soarAt(a, t), y = sr ? sr.y : 0;
  const S = a.soar || (a.soar = { at: Infinity, dur: 0 });
  const dt = S.lt !== undefined && t > S.lt ? Math.min(0.1, t - S.lt) : 0;
  const vy = dt ? (y - S.ly) / dt : 0, k = Math.min(1, dt * 4);
  S.ly = y; S.lt = t;
  a.soarPitch = (a.soarPitch || 0) + (Math.max(-0.45, Math.min(0.3, vy * 0.18)) - (a.soarPitch || 0)) * k;
  a.soarFlap = (a.soarFlap ?? 1) + ((sr && sr.how ? FLAP[sr.how] : 1) - (a.soarFlap ?? 1)) * k;
  return base + y;
}
const vcMat = () => kit.customMat('spirit|vc', () => kit.toonMat({ color: 0xffffff, vertexColors: true }));

/**
 * Metres per page unit at full size (hatched, at home, ridden): the creature is its own length (game-data
 * spirits.species.<id>.len: a dragon 6 m, a crow 1.8 m), never taller or wider (wings) than FULL_MAX.
 */
const FULL_MAX_H = 3.2, FULL_MAX_W = 4.5;
function unitOf(id, sh) {
  return Math.min(SP.species[id].len / sh.dim[0], FULL_MAX_H / sh.dim[1], FULL_MAX_W / sh.dim[2]);
}

const _c = new THREE.Color();
/** The meshes of one creature, built once: [{ ai (anim index or -1), bin, at (pivot), geo }]. */
const built = new Map();
function dataOf(id) {
  let d = built.get(id);
  if (d) return d;
  const sh = shapeOf(SHAPES[id]), wave = WAVES.has(sh.mv), U = unitOf(id, sh);
  // A walker whose head is not a part of its own (the page nods only a separate head): the boxes in
  // front of the torso become the head, so it looks round and the rider measure leaves it out
  let headAn = sh.anims.find(an => an.role === 'head');
  if (!headAn && !wave) {
    const T = sh.torso, front = T.x[1] - 0.05, mid = (T.y[0] + T.y[1]) / 2;
    const cy = p => p.v.reduce((s, q) => s + q[1], 0) / 8;
    const ps = sh.parts.filter(p => p.gi === 0 && !p.an && p.cx > front && cy(p) > T.y[0]);
    if (ps.length) {
      headAn = { role: 'head', ax: [0, 0, 1], pv: [T.x[1], mid, 0], amp: 0, ph: 0, f: 1 };
      ps.forEach(p => { p.an = headAn; });
      sh.anims.push(headAn);
    }
  }
  const lists = new Map();
  for (const p of sh.parts) {
    const ai = p.an ? sh.anims.indexOf(p.an) : -1;
    const bin = wave ? Math.round((p.an ? p.an.pv[0] : p.cx) / BIN) : 0;
    const key = ai + '|' + bin;
    let L = lists.get(key);
    if (!L) lists.set(key, L = { ai, bin, at: p.an ? p.an.pv : [0, 0, 0], pos: [], col: [] });
    const quad = (q, col, lift) => {
      let n = [0, 0, 0];
      if (lift) {
        const a = q[2].map((x, i) => x - q[0][i]), b = q[3].map((x, i) => x - q[1][i]);
        n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const l = Math.hypot(...n) || 1;
        n = n.map(x => x / l * lift);
      }
      const lit = LIT[col[0]];
      if (lit) _c.set(col.slice(1)).multiplyScalar(lit); else _c.set(col); // '!#rrggbb': a part that shines
      for (const i of [0, 1, 2, 0, 2, 3]) {
        L.pos.push(q[i][0] + n[0] - L.at[0], q[i][1] + n[1] - L.at[1], q[i][2] + n[2] - L.at[2]);
        L.col.push(_c.r, _c.g, _c.b);
      }
    };
    for (const f of faceQuads(p)) {
      if (!f) continue;
      quad(f.q, p.col, 0);
      f.patches.forEach((pt, i) => quad(pt.q, pt.col, PATCH + (sh.own ? i * 0.012 : 0))); // own shapes paint one patch over another (a pupil on an eye)
    }
  }
  const legs = sh.anims.filter(an => an.role === 'leg' && !an.arm);
  d = {
    sh, U, wave, headAn,
    legH: legs.length ? Math.max(...legs.map(an => an.pv[1] - sh.floor)) * U : 0.3,
    lists: [...lists.values()].map(L => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(L.col, 3));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      return { ai: L.ai, bin: L.bin, at: L.at, geo };
    }),
  };
  built.set(id, d);
  return d;
}

/** The model: outer group (scale s) → body (page units, floor on the ground) → stretches → pivots → meshes. */
function buildModel(id, s) {
  const D = dataOf(id), { sh, U } = D;
  const g = new THREE.Group();
  g.scale.setScalar(s);
  const body = new THREE.Group();
  body.scale.setScalar(U);
  body.position.y = -sh.floor * U;
  g.add(body);
  const bins = new Map(), pivots = sh.anims.map(() => null);
  for (const L of D.lists) {
    let parent = body;
    if (D.wave) {
      parent = bins.get(L.bin);
      if (!parent) { parent = new THREE.Group(); parent.userData.cx = L.bin * BIN; body.add(parent); bins.set(L.bin, parent); }
    }
    if (L.ai >= 0) {
      let pv = pivots[L.ai];
      if (!pv) { pv = pivots[L.ai] = new THREE.Group(); pv.position.set(...L.at); parent.add(pv); }
      parent = pv;
    }
    const m = new THREE.Mesh(L.geo, vcMat());
    m.castShadow = true;
    parent.add(m);
  }
  const of = role => sh.anims.map((an, i) => (an.role === role ? pivots[i] : null)).filter(Boolean);
  let head = D.headAn ? pivots[sh.anims.indexOf(D.headAn)] : null;
  if (!head) { // something for the shared pose to turn: an empty group at the front
    head = new THREE.Group();
    head.position.set(sh.dim[0] / 2, sh.top * 0.6, 0);
    body.add(head);
  }
  // Where a rider sits (m along the body at scale 1, mounts.js seats them there): a flier or swimmer on the middle of
  // its torso, a dragon or serpent on the front of its back, behind the neck, its long body trailing behind; a walker
  // in the middle of its back (mounts.js finds it)
  const T = sh.torso, rideX = sh.seat !== undefined ? sh.seat * U : D.wave ? sh.dim[0] * RIDE_FRONT * U : HOVER[sh.mv] ? (T.x[0] + T.x[1]) / 2 * U : undefined;
  return {
    g, s, head, legs: of('leg'), wings: of('wing'), legH: D.legH, rideX,
    // fins and side wings that stand out from the body, and arms: never part of the back a rider sits on (mounts.js rideSize)
    sideParts: [...of('side'), ...pivots.filter((_, i) => sh.anims[i].arm)],
    // tails, fins and tentacles swing: never a seat either (mounts.js)
    swings: [...of('tail'), ...of('fin'), ...of('tentacle')],
    // its height (m at scale 1): where effects over its head go (tag-anchor.js, animal-actions.js)
    tagTop: (sh.top - sh.floor) * U,
    duelTurn: SHAPES[id].turn || 0, // (an upright one turns its chest towards the card duel's camera: duel/beast.js)
    spirit: { body, pivots, bins: [...bins.values()], baseY: body.position.y },
  };
}

/** Rank and element for the page's effects; the effect level follows the graphics quality. */
const AURA_LEVEL = () => { const n = Settings.qualityProfile().spirits; return n >= 5 ? 2 : n >= 3 ? 1 : 0; };
/** The aura of `id`, as big as its full-size model, put nowhere yet. */
function auraFor(id, level = AURA_LEVEL()) {
  const D = dataOf(id), sp = SP.species[id], { sh } = D;
  const aura = makeAura({ el: sp.element, rank: sp.rarity, rad: sh.fxr, h: Math.max(2, sh.top - sh.floor), seed: (id.length * 7 + id.charCodeAt(0)) % 13 + 1, level });
  aura.scale.setScalar(D.U);
  return aura;
}
function auraOf(a, id) {
  const aura = auraFor(id);
  // a big beast's aura stops growing with it past spirits.size.auraUpTo (a legendary's pillars were twice its body and swamped its rider)
  const grown = spiritBulk(id) * (a.g.scale.x || 1), cap = auraUpToOf(gameData);
  if (grown > cap) aura.scale.multiplyScalar(cap / grown);
  a.g.add(aura);
  a.g.addEventListener('removed', () => aura.free());
  return aura;
}

// A legendary walker roaming at home now and then walks up into the air as on invisible stairs (only
// while it walks: it never stands in the air), strolls there a while, little clouds puffing under its steps, then walks back
// down. Anything but wandering or standing (rest, sleep, a wave's call, petting) brings it down
// (m over the ground; s; m/s)
const SKY = { firstMin: 8, firstMax: 25, gapMin: 15, gapMax: 40, hMin: 1.8, hMax: 3.5, durMin: 10, durMax: 18,
  up: 0.9, down: 1.2, called: 3.2, accel: 1.8, landPad: 0.6, legMin: 1.5 };
const SKY_OK = new Set(['wander', 'idle']);
const CLOUD = 0xf4f1ea;
/** Lifts a.g by its sky walk (after ai.js placed it on the ground this frame). */
function skyWalk(a, t, moving) {
  let K = a.sky;
  if (!K) K = a.sky = { y: 0, v: 0, aim: 0, until: 0, next: t + between(SKY.firstMin, SKY.firstMax), lt: t, step: 0 };
  const dt = Math.min(0.1, Math.max(0, t - K.lt));
  K.lt = t;
  const ok = SKY_OK.has(a.state) && !a.careQueue && (a.sleep || 0) < 0.05;
  if (K.aim > 0 && (!ok || t >= K.until)) { K.aim = 0; K.next = t + between(SKY.gapMin, SKY.gapMax); }
  else if (!K.aim && ok && a.state === 'wander' && t >= K.next) {
    K.aim = between(SKY.hMin, SKY.hMax); K.until = t + between(SKY.durMin, SKY.durMax);
  }
  // It only walks on air, never stands there: each leg of its stroll it climbs while far from where the leg
  // ends, walks back down in time to touch the ground as it gets there, and if it stops anyway (stuck, a
  // sudden stop) it hops straight down
  const p = a.g.position, d = Math.hypot((a.tx ?? p.x) - p.x, (a.tz ?? p.z) - p.z), pace = Math.max(0.3, a.vel || 0);
  const landIn = K.y / SKY.down * pace + SKY.landPad; // metres it needs to walk down from here
  const climbing = K.aim > 0 && moving && a.state === 'wander' && d > landIn + SKY.legMin;
  const fast = a.state === 'called' || a.careQueue || !moving;
  // the leg's end comes sooner than the usual descent allows: go down steeper
  const down = fast ? SKY.called : Math.min(SKY.called, Math.max(SKY.down, K.y * pace / Math.max(0.3, d - SKY.landPad)));
  const want = climbing ? Math.min(SKY.up, (K.aim - K.y) * 0.9) : K.y > 0 ? -down : 0;
  K.v += (want - K.v) * Math.min(1, dt * SKY.accel * (fast ? 2.5 : 1));
  K.y = Math.max(0, K.y + K.v * dt);
  if (!K.y && K.v < 0) K.v = 0; // on the ground
  if (K.y < 0.02) { a.soarPitch = 0; return; }
  p.y += K.y;
  a.lie = 0; // no lying down on air: it lies down once it is back on the ground
  a.soarPitch = Math.max(-0.2, Math.min(0.2, K.v * 0.15)); // nose up going up, down coming down
  // a puff of cloud under each step
  const step = Math.floor((a.stride || 0) / Math.PI);
  if (moving && step !== K.step && K.y > 0.3) {
    const s = a.g.scale.x || 1;
    fxPuffs(p.x, p.z, { count: 3, base: p.y, y: 0.08, spread: 0.35 * s, color: CLOUD, dur: 0.6, rise: 0.15 });
  }
  K.step = step;
}

/** The middle (page units) of the waving stretch nearest x. */
function seatBin(bins, x) {
  let best = bins[0].userData.cx;
  for (const b of bins) if (Math.abs(b.userData.cx - x) < Math.abs(best - x)) best = b.userData.cx;
  return best;
}

/** The page's motion, on the game's clock and stride. */
const ARM_FOLD = 0.35; // an arm (a 'leg' of one that stands upright) folds this much of a leg's
const TUCK = 1.05; // rad: a leg folded in mid-air (a.tuck = 1)
function poseSpirit(id, a, moving, t) {
  const D = dataOf(id), { sh } = D, S = a.spirit;
  if (!S) return;
  const walker = sh.mv === 'walk' || sh.mv === 'waddle', T0 = t + (a.ph || 0);
  if (walker && a.homeSpirit && spec(id).rarity === 'legendary') skyWalk(a, t, moving);
  // fliers, swimmers, dragons and serpents move slower than the page draws them: majestic, not busy
  const T = walker ? T0 : T0 * MAJESTY;
  const go = walker ? Math.min(1, (a.amp || 0) / 0.45) : 1, lie = a.lie || 0;
  // ridden: a tail or fin swinging from near the seat swings less (it would sweep over the rider's legs)
  const seatX = a.rideSeat ? a.rideSeat.x / D.U : null;
  const calm = an => (seatX === null ? 1 : 0.15 + 0.85 * smooth(Math.min(1, Math.abs(an.pv[0] - seatX) * D.U / RIDE_CALM)));
  sh.anims.forEach((an, i) => {
    const pv = S.pivots[i];
    if (!pv) return;
    if (an.role === 'head') return; // the shared pose turns the head
    if (an.role === 'leg') {
      const swing = walker ? an.amp * Math.PI / 180 * Math.sin((a.stride || 0) + an.ph) * go : animAngle(an, T);
      // a.tuck (0..1, set by a game: a racer in the air) folds the legs under the belly like lying down, a little less
      const tk = Math.min(1, a.tuck || 0) * (1 - lie), fold = lie + tk;
      pv.rotation.z = swing * (1 - fold) + (an.front ? 1 : -1) * (1.45 * lie + TUCK * tk) * (an.arm ? ARM_FOLD : 1);
    } else if (an.role === 'wing') pv.rotation.x = animAngle(an, T) * (a.soarFlap ?? 1) * (a.rideSeat ? RIDE_WING : 1);
    else pv.quaternion.setFromAxisAngle(an._axis || (an._axis = new THREE.Vector3(...an.ax)), animAngle(an, T) * (walker && an.role === 'tail' ? 0.6 + 0.4 * go : 1) * calm(an));
  });
  const bm = bodyMotion(sh.mv, T), k = (walker ? go : 1) * (a.calmBody ? 0 : 1); // calmBody: a racer in the air runs smooth (game/lane-race)
  S.body.position.y = S.baseY + bm.up * sh.r * D.U * k;
  S.body.rotation.x = bm.roll * k;
  S.body.rotation.z = a.soarPitch || 0; // nose up while climbing, down in the swoop
  // Ridden (mounts.js sets a.rideSeat, the seat's x on the body): the body under the rider holds still and the wave
  // grows from there into the body before and behind it (full RIDE_PIN metres away), as a dragon carrying someone is drawn
  const seatCx = a.rideSeat && S.bins.length ? seatBin(S.bins, a.rideSeat.x / D.U) : null;
  const ref = seatCx === null ? null : waveOf(sh.mv, sh.r, seatCx, T);
  for (const b of S.bins) {
    const w = waveOf(sh.mv, sh.r, b.userData.cx, T);
    if (!w) continue;
    if (!ref) { b.position.set(0, w.y, w.z); continue; }
    const k = smooth(Math.min(1, Math.abs(b.userData.cx - seatCx) * D.U / RIDE_PIN));
    b.position.set(0, (w.y - ref.y) * k, (w.z - ref.z) * k);
  }
  // the aura stands on the ground, whatever the hover
  if (!a.aura && a.g.parent) a.aura = auraOf(a, id);
  if (a.aura) {
    const gy = a.sp ? a.sp.y : 0, s = a.g.scale.x || 1;
    a.aura.position.y = (gy + AURA_LIFT - a.g.position.y) / s;
    // another's companion (a crowd of squads): its aura works out its pieces every other frame (a far one is posed on a third of the frames already)
    if (!a.squad || a._lodFar || (a.owner && a.owner.controlled) || (a._auraN = (a._auraN || 0) + 1) & 1) a.aura.step(T0);
  }
}

for (const id of Object.keys(SHAPES)) {
  const D = SP.species[id];
  if (!D) throw new Error(`species-spirit: no game-data spirits.species.${id}`);
  const sh = shapeOf(SHAPES[id]), U = unitOf(id, sh), hover = HOVER[sh.mv];
  const r = Math.max(0.5, Math.min(1.1, Math.max(sh.dim[0], sh.dim[2]) * U * 0.3));
  Registry.defineAnimal({
    id, name: D.name, speed: SPEED[sh.mv] || 1.1, r, reach: r * 1.4,
    editor: editor(SP.elements[D.element].color, D.name.split(' ').pop()),
    behavior: hover ? FLOAT : WALK,
    headPose: (a, m, t) => [0.35, m ? 0 : Math.sin(t * 0.8 + a.ph) * 0.05],
    hover: hover ? (a, t) => hoverOf(a, t, hover + Math.sin(t * 1.6 * MAJESTY + a.ph) * 0.06 * (a.calmBody ? 0.2 : 1), sh.mv) : undefined,
    sleepHover: hover ? 0.15 : undefined,
    pose(a, moving, t) { poseSpirit(id, a, moving, t); },
    model: s => buildModel(id, s),
    sizeK: place => spiritPlaceK(id, place), // (the size rule of a place: mounts.js rideScale, outfits.js petScale, the pen and the yard)
    aura: level => auraFor(id, level), // (who draws the creature elsewhere than in the world: game/duel)
  });
}

export const SPIRIT_IDS = Object.keys(SP.species).filter(id => Registry.animals.get(id));

/** A Linh Thú's size at full size (hatched, at home, ridden), in metres: nose to tail (`len`) and side to side (`w`). */
export function spiritDims(id) {
  const { sh, U } = dataOf(id);
  return { len: sh.dim[0] * U, w: sh.dim[2] * U };
}

/** A Linh Thú's bulk at full size: sqrt(longest side × height) of its box, metres (game-data spirits.size says what a rank is drawn at). */
function spiritBulk(id) {
  const { sh, U } = dataOf(id);
  return U * Math.sqrt(Math.max(sh.dim[0], sh.dim[2]) * sh.dim[1]);
}

/**
 * The scale (× its full size) a Linh Thú is drawn at in a place: 'ride' | 'pet' | 'pen'. The rarer, the bigger: its rank's
 * band of bulk (game-data spirits.size, shared/spirit-size), the longest side never over the place's maxSide. Without the
 * size rule (older game-data) a ridden one keeps rideLen over len and the other places their own rule (null).
 */
function spiritPlaceK(id, place) {
  const sp = SP.species[id], T = sizeTarget(gameData, id, place);
  if (!sp) return null;
  if (!T) return place === 'ride' ? (sp.rideLen ? sp.rideLen / sp.len : 1) : null;
  const { sh, U } = dataOf(id), side = U * Math.max(sh.dim[0], sh.dim[2]);
  return Math.max(Math.min(T.bulk / spiritBulk(id), T.maxSide / side), T.floor / spiritBulk(id)); // (the floor beats the side cap: nobody rides a toy)
}

/** How much bigger (or smaller) a Linh Thú is while ridden than at full size: its rank's ride size (spiritPlaceK). */
export function spiritRideScale(id) {
  return spiritPlaceK(id, 'ride') || 1;
}

/** A Linh Thú's size while ridden, in metres: nose to tail (`len`) and side to side (`w`). */
export function spiritRideDims(id) {
  const d = spiritDims(id), k = spiritRideScale(id);
  return { len: d.len * k, w: d.w * k };
}

/** How a Linh Thú moves: 'walk' | 'waddle' | 'fly' | 'swim' | 'dragon' | 'serpent' (the design page's way). */
export const spiritMove = id => dataOf(id).sh.mv;
