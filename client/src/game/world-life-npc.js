/**
 * World life — the make-believe tourists of a player's world: their look and what they do.
 *
 * A tourist is built like a person (legs, arms, merged body; PersonAI.pose animates it) but dressed
 * so nobody takes one for a player: shorts and bare arms, a wide straw sun hat or a bucket hat, a
 * camera on the chest, sunglasses, a smile, a flower-print shirt, a backpack, kids with a balloon,
 * and no name tag. They are scenery for this client only: never obstacles, never sent to the server.
 *
 * Jobs (one at a time; world-life.js plans the paths and calls stepTourist each frame):
 *   look    walk up to an animal, point at it, maybe take a photo, maybe say something about it
 *   admire  look at a placed item (statue, fountain, gate…), maybe praise the owner
 *   stroll  wander along the floor-tile paths (or near what was built)
 *   queue   line up at a food/drink stall, buy, then eat it on a bench or on the way
 *   sit     sit on a free bench or swing (gets up for a real player who comes to sit)
 *   use     pray at the altar or do the pose of another usable item
 *   follow  a kid tagging along behind a parent
 *   leave   walk out by the entrance and fade away
 * plus three short "bất ổn" moments: the hat blown off and chased, a monkey snatching the snack,
 * a slip.
 */
import * as THREE from 'three';
import { B, grp, add, G, mergeParts, skipHiddenMatrices } from '../engine/kit.js';
import { rigidSkin } from './rigid-skin.js';
import { HOME_BATCH } from './world-chunks.js';
import { Registry } from '../engine/registry.js';
import { HAIR_RANDOM, SKINS } from './config.js';
import { HAIR_STYLES, hairBoxes, hairKey, hairTop } from './hair-styles.js';
import { shapeAnchors, shapeOf, randomShape } from './body-shapes.js';
import { shapeBody } from './world.js';
import { FACE_STYLES, faceBoxes } from './face-styles.js';
import { wrapAngle, toWorld } from './util.js';
import { canStand, segmentOk, viewSpot, floorSpot, spotNear, nearestFree, cellCentre } from './world-life-plan.js';
import { cameraFlash, flyItem } from './world-life-fx.js';

import { t as tt } from '../i18n.js';
/* ── Poses only tourists use ──────────────────────────────────── */
// Kid holding a balloon: the left hand up, the right arm swinging (or holding the snack)
Registry.defineArmPose('life_balloon', (t, a) => [a.carry ? 0.75 : -Math.sin(a.stride) * a.amp * 0.8, 0.8]);
Registry.defineArmPose('life_shock', t => [2.6 + Math.sin(t * 15) * 0.3, 2.6 - Math.sin(t * 15) * 0.3]);
Registry.defineArmPose('life_cheer', t => { const s = 2.75 + Math.sin(t * 9) * 0.15; return [s, s]; });
Registry.defineArmPose('life_wave', t => 2.5 + Math.sin(t * 11) * 0.4);
// Slipped: on the back, legs kicking, arms up
Registry.definePosture('life_slip', {
  blend: 10, lift: 0.26, arms: [2.4, 2.4],
  apply(a, k, t) {
    a.g.rotation.z = 1.4 * k;
    a.legs[0].rotation.z += (1.0 + Math.sin(t * 18) * 0.3) * k;
    a.legs[1].rotation.z += (0.6 - Math.sin(t * 18) * 0.3) * k;
  },
});

/* ── Look ─────────────────────────────────────────────────────── */
const SHIRTS = [0xf28dbb, 0x4fa9df, 0xffd23f, 0x5fa836, 0xe0932f, 0xfff1d6, 0xd8483c, 0x8fd0e8];
const PRINTS = [0xfff8e7, 0xffd23f, 0xd8483c, 0x3f7420];
const SHORTS = [0xd9c28a, 0x5a7fa8, 0x8a6a42, 0xe6e0d2, 0x4f7a3a];
const BANDS = [0xd8483c, 0x4fa9df, 0x3fa34d, 0xf28dbb, 0x24262b];
const PACKS = [0xe0932f, 0x4fa9df, 0xd8483c, 0x8a5530, 0x5fa836];
const BALLOONS = [0xd8483c, 0xffd23f, 0x4fa9df, 0xf28dbb, 0x5fa836];
const STRAW = 0xe8c872, SHOE = 0x5a3a22, DARK = 0x24262b;
const KID_SCALE = 0.72;
const STYLE_IDS = Object.keys(HAIR_STYLES);
const FACE_IDS = Object.keys(FACE_STYLES);

/** A random tourist outfit; every one wears at least one clear tourist sign (hat, camera, balloon). */
export function randomTouristLook(rnd = Math.random, kid = false) {
  const p = list => list[Math.floor(rnd() * list.length) % list.length];
  const look = {
    kid, shirt: p(SHIRTS), print: rnd() < 0.45 ? p(PRINTS) : null, pants: p(SHORTS), hair: p(HAIR_RANDOM), skin: p(SKINS),
    hairStyle: p(STYLE_IDS), face: p(FACE_IDS), shape: randomShape(rnd),
    hat: kid ? (rnd() < 0.55 ? 'bucket' : null) : (rnd() < 0.65 ? 'sun' : null),
    band: p(BANDS),
    camera: !kid && rnd() < 0.55,
    glasses: rnd() < (kid ? 0.2 : 0.4),
    pack: rnd() < (kid ? 0.5 : 0.35) ? p(PACKS) : null,
    balloon: kid && rnd() < 0.65 ? p(BALLOONS) : null,
  };
  look.longHair = !!HAIR_STYLES[look.hairStyle].long; // (the name pool reads it)
  if (!look.hat && !look.camera && !look.balloon) look.hat = kid ? 'bucket' : 'sun';
  return look;
}

/* Night: tourists glow a little in their own colours like everyone else walking (ambience.js
   self-lit walkers), with one shared copy of the merged-model material (same shader program). */
let litMat = null;
function lit(src) {
  if (!litMat) {
    litMat = src.clone();
    litMat.emissive = new THREE.Color(0xffffff);
    litMat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;');
    };
    litMat.customProgramCacheKey = () => 'selfLitVertexColor';
    litMat.emissiveIntensity = 0;
    litMat.userData.rigidOk = true; // its hook only tints the glow: a rigid skin may draw it (rigid-skin.js)
  }
  return litMat;
}
/** The rigid skins' own copies of litMat (rigid-skin.js skinnedOf: one per source material): they glow alike. */
const glowMats = new Set();
/** How much tourists glow at night (0..1, like the other walkers). */
export function setTouristGlow(glow) {
  if (litMat) litMat.emissiveIntensity = 0.38 * glow;
  for (const m of glowMats) m.emissiveIntensity = 0.38 * glow;
}
/**
 * Body, legs and arms as one skinned mesh (rigid-skin.js, as the zoo's people): 1 draw call and 1 shadow call
 * instead of 5 each. The hat (it blows away), the balloon and anything held stay their own meshes.
 */
function rigidTourist(m) {
  if (!HOME_BATCH || !rigidSkin(m, [m.g, ...m.legs, ...m.arms])) return;
  for (const sm of m.g._rigidSkins || []) {
    if (sm.material.emissive && sm.material.customProgramCacheKey === litMat?.customProgramCacheKey) {
      sm.material.emissiveIntensity = litMat.emissiveIntensity;
      glowMats.add(sm.material);
    }
  }
}

/**
 * The model: same joints as a person (world.js personModel), so PersonAI.pose animates it.
 * The hat is its own group (it can blow away); a kid's balloon hangs from the left hand.
 */
function touristModel(look, shadows = true) {
  const g = grp(0, 0, 0, 0, 1, null);
  const { skin } = look;
  const A = shapeAnchors(shapeOf(look)); // Dáng người: the same anchors as a person (body-shapes.js)
  const legs = [A.legZ, -A.legZ].map(z => {
    const lg = grp(0, A.hipY, z, 0, 1, g);
    lg.scale.set(A.legW, A.leg, A.legW);
    B(0.25, 0.3, 0.27, look.pants, 0, -0.3, 0, lg);   // shorts
    B(0.19, 0.3, 0.2, skin, 0, -0.6, 0, lg);          // bare legs
    B(0.3, 0.1, 0.27, SHOE, 0.03, -0.6, 0, lg);
    return lg;
  });
  const arms = [A.armZ, -A.armZ].map(z => {
    const a = grp(0, A.shoulderY, z, 0, 1, g);
    a.scale.set(A.armW, A.arm, A.armW);
    B(0.23, 0.2, 0.21, look.shirt, 0, -0.2, 0, a);    // short sleeve
    B(0.17, 0.26, 0.17, skin, 0, -0.44, 0, a);        // bare arm
    B(0.2, 0.18, 0.18, skin, 0, -0.6, 0, a);          // hand
    return a;
  });
  // Body + head (merged into one draw call)
  const n0 = g.children.length;
  B(0.36, 0.68, 0.62, look.shirt, 0, 0.58, 0, g);
  if (look.print) [[0.98, 0.16], [0.8, -0.15], [1.1, -0.2], [0.7, 0.2]].forEach(([y, z]) => B(0.02, 0.1, 0.1, look.print, 0.185, y, z, g));
  if (look.pack) {
    B(0.2, 0.46, 0.46, look.pack, -0.28, 0.66, 0, g);
    B(0.22, 0.09, 0.48, SHOE, -0.28, 1.06, 0, g);
    [0.17, -0.17].forEach(z => B(0.02, 0.5, 0.06, look.pack, 0.185, 0.72, z, g));
  }
  if (look.camera) {
    [0.13, -0.13].forEach(z => B(0.02, 0.36, 0.04, SHOE, 0.19, 0.9, z, g)); // strap
    B(0.1, 0.17, 0.26, 0x2b2b33, 0.23, 0.78, 0, g);
    add(G.cyl(0.065, 0.065, 0.1, 8), 0x111111, 0.31, 0.865, 0, g).rotation.z = Math.PI / 2;
  }
  const n1 = g.children.length;
  B(0.52, 0.52, 0.52, skin, 0, 1.26, 0, g);
  const hairLook = { ...look, hatOn: !!look.hat }; // under a hat the hair leaves room for it
  hairBoxes(g, hairLook, 0);
  if (look.glasses) {
    [0.12, -0.12].forEach(z => B(0.04, 0.11, 0.17, DARK, 0.275, 1.42, z, g));
    B(0.04, 0.04, 0.1, DARK, 0.275, 1.48, 0, g);
  } else if (look.face && look.face !== 'plain') {
    faceBoxes(g, look, 0);   // Khuôn mặt: a painted face replaces the eyes and the smile
  } else {
    B(0.03, 0.08, 0.08, 0x222222, 0.27, 1.48, 0.12, g); B(0.03, 0.08, 0.08, 0x222222, 0.27, 1.48, -0.12, g);
  }
  if (look.glasses || !look.face || look.face === 'plain') B(0.02, 0.04, 0.16, 0x8f1f1d, 0.265, 1.33, 0, g); // a smile
  if (A.id !== 'normal') {
    const head = g.children.slice(n1);
    head.forEach(m => { if (m.isMesh) m.position.y += A.headDy; });
    head.forEach(m => g.remove(m));
    shapeBody(g, n0, A, skin); // the same belly / chest / neck and torso frame as a person (world.js)
    head.forEach(m => g.add(m));
  }
  const key = [A.id, look.shirt, look.print || 0, look.pants, hairKey(hairLook), skin, look.pack || 0, look.camera ? 1 : 0, look.glasses ? 1 : 0, look.face || ''].join('|');
  const body = mergeParts(g, 'life|' + key);
  legs.forEach(lg => mergeParts(lg, 'life-leg|' + look.pants + '|' + skin));
  arms.forEach(a => mergeParts(a, 'life-arm|' + look.shirt + '|' + skin));
  let hatG = null;
  if (look.hat) {
    hatG = grp(0, 1.74 + A.headDy, 0, 0, 1, g);
    if (look.hat === 'sun') {
      B(0.98, 0.05, 0.98, STRAW, -0.02, 0, 0, hatG);         // wide brim
      B(0.6, 0.27, 0.6, STRAW, -0.02, 0.04, 0, hatG);        // crown
      B(0.62, 0.08, 0.62, look.band, -0.02, 0.07, 0, hatG);  // ribbon
    } else {
      B(0.76, 0.06, 0.76, look.band, -0.02, 0, 0, hatG);
      B(0.6, 0.25, 0.6, look.band, -0.02, 0.04, 0, hatG);
      B(0.62, 0.05, 0.62, 0xfff8e7, -0.02, 0.1, 0, hatG);
    }
    mergeParts(hatG, `life-hat|${look.hat}|${look.band}`);
  }
  let balloon = null;
  if (look.balloon) {
    balloon = grp(0, -0.66, 0, 0, 1, arms[1]);
    balloon.scale.set(1 / A.armW, 1 / A.arm, 1 / A.armW);
    B(0.025, 1.2, 0.025, 0xfff8e7, 0, 0, 0, balloon);
    B(0.07, 0.08, 0.07, look.balloon, 0, 1.16, 0, balloon);
    add(G.ico(0.25), look.balloon, 0, 1.46, 0, balloon);
    mergeParts(balloon, 'life-balloon|' + look.balloon);
  }
  const hand = grp(0.12, -0.66, 0, 0, 1, arms[0]);
  hand.scale.set(1 / A.armW, 1 / A.arm, 1 / A.armW);
  g.traverse(o => {
    if (!o.isMesh) return;
    if (o.material && o.material.vertexColors) o.material = lit(o.material);
    o.castShadow = !!shadows;
  });
  if (look.kid) g.scale.setScalar(KID_SCALE);
  skipHiddenMatrices(g);
  const hairLift = Math.max(0, hairTop(hairLook) - 1.92);
  return { g, legs, arms, hand, body, hatG, balloon, look, skin, map: false, heldId: null, held: null, heldCache: {}, headG: null,
    shape: A.id, anchors: A, hairLift, headLift: A.headDy + hairLift };
}

/* ── A tourist ────────────────────────────────────────────────── */
/**
 * A new tourist standing at (x, z). Fields PersonAI.pose reads are set here (state, vel, stride,
 * act, posture, seat, carry…); the rest is the job machine below.
 */
export function makeTourist(look, x, z, shadows) {
  const m = touristModel(look, shadows);
  rigidTourist(m);
  const t = Object.assign(m, {
    isTourist: true,
    sp: { y: 0 }, groundY: 0, r: 0.3,
    state: 'stand', vel: 0, stride: Math.random() * 6, amp: 0, heading: Math.random() * 6.28, turn: 7,
    act: null, posture: null, place: null, seat: null, carry: null, tempItem: null, overlay: null, pw: {},
    ph: Math.random() * 6, pointing: 0, pointT: 1,
    mode: 'wait', job: null, path: null, pi: 1, want: null, speed: look.kid ? 1.35 : 1.0 + Math.random() * 0.35,
    leader: null, eatLeft: 0, ate: false, say: null, talkAt: 0, fade: 0, gone: false, life: 0,
  });
  t.g.position.set(x, 0, z);
  return t;
}

const baseAct = t => (t.balloon ? 'life_balloon' : null);
const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
function turn(t, want, dt, rate = 7) { t.heading += Math.max(-rate * dt, Math.min(rate * dt, wrapAngle(want - t.heading))); }
const faceTo = (t, x, z, dt, rate) => turn(t, Math.atan2(-(z - t.g.position.z), x - t.g.position.x), dt, rate);

/** Leave the current job cleanly: free the seat and the queue place, drop poses. */
function endJob(t) {
  const j = t.job;
  if (j && j.kind === 'queue' && j.stall) { const i = j.stall.queue.indexOf(t); if (i >= 0) j.stall.queue.splice(i, 1); }
  if (j && j.kind === 'sit' && j.seat._life === t) j.seat._life = null; // reserved on the way there
  if (t.seat) { if (t.seat._life === t) t.seat._life = null; t.seat = null; }
  t.state = 'stand'; t.act = baseAct(t); t.posture = null; t.tempItem = null; t.pointing = 0;
  t.job = null; t.want = null; // a path still being planned for the old job is dropped
}

/** Start walking to `to` for `job` (the path is planned by world-life.js through env.ask). */
function goDo(t, to, job, env) {
  endJob(t);
  job.t = 0;
  t.job = job;
  t.mode = 'wait';
  env.ask(t, to);
}
/** Do `job` right here (no walking). */
function doHere(t, job, env) {
  endJob(t);
  job.t = 0;
  t.job = job;
  t.mode = 'do';
  const J = JOBS[job.kind];
  if (J.start) J.start(t, job, env);
}

/* Weight of a target by how far it is from the camera: life happens where the player looks */
const nearW = (env, x, z) => { const d = Math.hypot(x - env.center.x, z - env.center.z); return 1 / (1 + (d / 16) * (d / 16)); };
function pickNear(list, env, ok) {
  let sum = 0, chosen = null;
  for (const it of list) {
    if (ok && !ok(it)) continue;
    const p = it.g ? it.g.position : it;
    const w = nearW(env, p.x, p.z);
    sum += w;
    if (Math.random() * sum < w) chosen = it;
  }
  return chosen;
}
const seatFree = (s, t) => !s.occ && (!s._life || s._life === t) && (!s.pair || !s.pair.occ);

/** Pick the next thing to do. */
export function chooseJob(t, env) {
  const info = env.info, grid = env.grid, p = t.g.position;
  if (t.leader && !t.leader.gone) return doHere(t, { kind: 'follow' }, env);
  t.leader = null;
  if (t.life <= 0 && grid.entrance && Math.hypot(grid.entrance.x - p.x, grid.entrance.z - p.z) < 45) {
    return goDo(t, grid.entrance, { kind: 'leave' }, env);
  }
  const animals = info.animals, seats = info.seats;
  const freeSeat = seats.some(s => seatFree(s, t));
  const openStall = info.stalls.some(s => s.queue.length < s.slots.length);
  const opts = [
    ['look', animals.length ? 4 : 0],
    ['admire', info.sights.length ? 1.3 : 0],
    ['stroll', grid.floorCells.length ? 2.6 : 1.4],
    ['sit', freeSeat ? (t.carry ? 5 : t.look.kid ? 1.6 : 1.2) : 0],
    ['queue', openStall && !t.carry && !t.ate ? 1.6 : 0],
    ['use', info.usables.length ? 0.5 : 0],
  ];
  let sum = 0;
  for (const o of opts) sum += o[1];
  let r = Math.random() * sum, kind = 'stroll';
  for (const o of opts) { if ((r -= o[1]) < 0) { kind = o[0]; break; } }

  if (kind === 'look') {
    const an = pickNear(animals, env, a => !!a.g.parent);
    const spot = an && viewSpot(grid, an.g.position.x, an.g.position.z, Math.random, 1.2, 6);
    if (spot) return goDo(t, spot, { kind: 'look', animal: an, dur: 4.5 + Math.random() * 4.5, photoAt: t.look.camera && Math.random() < 0.55 ? 1 + Math.random() * 2 : -1 }, env);
  } else if (kind === 'admire') {
    const s = pickNear(info.sights, env);
    const spot = s && viewSpot(grid, s.x, s.z, Math.random, 1.2, 4);
    if (spot) return goDo(t, spot, { kind: 'admire', sight: s, dur: 3 + Math.random() * 3, photoAt: t.look.camera && Math.random() < 0.4 ? 1.2 : -1 }, env);
  } else if (kind === 'sit') {
    const s = pickNear(seats, env, q => seatFree(q, t));
    if (s) {
      const i = nearestFree(grid, s.ax, s.az, 2.4);
      if (i >= 0) { s._life = t; return goDo(t, cellCentre(grid, i), { kind: 'sit', seat: s, dur: 7 + Math.random() * 9 }, env); }
    }
  } else if (kind === 'queue') {
    const st = pickNear(info.stalls, env, q => q.queue.length < q.slots.length);
    if (st) { st.queue.push(t); return goDo(t, st.slots[st.queue.length - 1], { kind: 'queue', stall: st, buyT: 0 }, env); }
  } else if (kind === 'use') {
    const u = pickNear(info.usables, env);
    if (u) return goDo(t, u.spot, { kind: 'use', u, dur: 3 + Math.random() * 2.5 }, env);
  }
  // stroll: along the paths when there are some, else near something the owner built
  let spot = null;
  for (let k = 0; k < 6 && !spot; k++) {
    const q = floorSpot(grid);
    if (q && Math.hypot(q.x - env.center.x, q.z - env.center.z) < 30) spot = q;
  }
  if (!spot) spot = spotNear(grid, env.center.x, env.center.z, 16) || spotNear(grid, p.x, p.z, 8);
  if (spot) return goDo(t, spot, { kind: 'stroll', dur: 0.6 + Math.random() * 2 }, env);
  doHere(t, { kind: 'idle', dur: 2 + Math.random() * 2 }, env);
}

/* ── Jobs ─────────────────────────────────────────────────────── */
const JOBS = {
  idle: {
    start(t) { t.scanH = t.heading; },
    tick(t, j, dt) {
      if ((t.scanT = (t.scanT || 0) - dt) <= 0) { t.scanH = t.heading + (Math.random() - 0.5) * 2.4; t.scanT = 0.8 + Math.random() * 1.2; }
      turn(t, t.scanH, dt, 1.5);
      return j.t >= j.dur;
    },
  },
  stroll: {
    start(t, j, env) { t.scanH = t.heading; if (env.sparse && Math.random() < 0.25) env.say(t, 'empty'); },
    tick(t, j, dt) { return JOBS.idle.tick(t, j, dt); },
  },
  look: {
    start(t, j, env) {
      t.act = 'point'; t.pointT = 0.5 + Math.random(); t.pointing = 0;
      const sp = j.animal && j.animal.type;
      if (Math.random() < 0.4) env.say(t, Math.random() < 0.3 ? 'fact' : 'look', sp);
    },
    tick(t, j, dt, env) {
      const an = j.animal;
      if (!an || !an.g.parent) return true;
      const ap = an.g.position;
      faceTo(t, ap.x, ap.z, dt, 4);
      if (j.photoAt >= 0 && j.t >= j.photoAt) { j.photoAt = -1; j.photoEnd = j.t + 1.4; j.flashAt = j.t + 0.75; t.act = 'photo'; t.tempItem = 'camera'; }
      if (j.flashAt && j.t >= j.flashAt) { j.flashAt = 0; flashAt(t, env); if (Math.random() < 0.35) env.say(t, 'photo', an.type); }
      if (j.photoEnd && j.t >= j.photoEnd) { j.photoEnd = 0; t.act = 'point'; t.tempItem = null; }
      if (t.act === 'point' && (t.pointT -= dt) <= 0) { t.pointing = t.pointing ? 0 : 1; t.pointT = t.pointing ? 0.8 + Math.random() * 0.8 : 1.2 + Math.random() * 2; }
      // A cheeky monkey next to someone holding a snack
      if (t.carry && env.isThief(an) && dist2(ap.x, ap.z, t.g.position.x, t.g.position.z) < 4.5 * 4.5) env.tryMoment('steal', t, an);
      return j.t >= j.dur;
    },
  },
  admire: {
    start(t, j, env) {
      t.act = 'point'; t.pointing = 1; t.pointT = 1;
      if (Math.random() < 0.35) env.say(t, env.sparse && Math.random() < 0.5 ? 'empty' : 'admire');
    },
    tick(t, j, dt, env) {
      faceTo(t, j.sight.x, j.sight.z, dt, 4);
      if ((t.pointT -= dt) <= 0) { t.pointing = 0; t.act = baseAct(t); }
      if (j.photoAt >= 0 && j.t >= j.photoAt) { j.photoAt = -1; j.photoEnd = j.t + 1.4; j.flashAt = j.t + 0.75; t.act = 'photo'; t.tempItem = 'camera'; }
      if (j.flashAt && j.t >= j.flashAt) { j.flashAt = 0; flashAt(t, env); }
      if (j.photoEnd && j.t >= j.photoEnd) { j.photoEnd = 0; t.act = baseAct(t); t.tempItem = null; }
      return j.t >= j.dur;
    },
  },
  sit: {
    start(t, j, env) {
      const s = j.seat;
      if (!seatFree(s, t)) { j.dur = 0; return; }
      s._life = t; t.seat = s; t.state = 'sit';
      if (t.carry) { t.act = 'eat'; if (Math.random() < 0.3) env.say(t, 'eat'); }
      else if (Math.random() < 0.2) env.say(t, 'sit');
    },
    tick(t, j, dt, env) {
      const s = j.seat;
      if (t.state !== 'sit' || !env.info.seatSet.has(s)) return true; // the bench was taken away
      // A real player takes the seat, or walks up to it: get up for them
      if (s.occ || (s.pair && s.pair.occ) || env.playerNear(s.x, s.z, 1.5)) {
        if (Math.random() < 0.5) env.say(t, 'yield');
        return true;
      }
      let sx = s.x, sz = s.z;
      if (s.arm) { // a swing: swing it ourselves while sitting
        const th = Math.sin(env.time * 2.2 + t.ph) * 0.45;
        s.arm.rotation.x = th;
        const w = toWorld(s.cx, s.cz, s.yaw, 0, -s.len * Math.sin(th));
        sx = w.x; sz = w.z;
      }
      const p = t.g.position, k = 1 - Math.exp(-6 * dt);
      p.x += (sx - p.x) * k; p.z += (sz - p.z) * k;
      turn(t, s.h, dt, 5);
      if (t.carry) eat(t, dt);
      return j.t >= j.dur;
    },
    end(t, j, env) {
      // step back off the seat to where one stands up
      const s = j.seat, p = t.g.position;
      const i = nearestFree(env.grid, s.ax, s.az, 2.4);
      if (i >= 0) { const c = cellCentre(env.grid, i); t.path = [{ x: p.x, z: p.z }, c]; t.pi = 1; }
    },
  },
  queue: {
    start() {},
    tick(t, j, dt, env) {
      const st = j.stall, i = st.queue.indexOf(t);
      if (i < 0 || st.gone || j.t > 45) return true;
      const slot = st.slots[i], p = t.g.position;
      const d = Math.hypot(slot.x - p.x, slot.z - p.z);
      if (d > 0.12) { stepTo(t, slot.x, slot.z, Math.min(d, t.speed * 0.8 * dt), dt); t.act = baseAct(t); return false; }
      t.vel = 0;
      faceTo(t, st.x, st.z, dt, 5);
      if (i !== 0) { t.act = baseAct(t); return false; }
      t.act = 'buy';
      if ((j.buyT += dt) < 2.4) return false;
      st.queue.shift();
      if (st.item) { t.carry = st.item; t.eatLeft = 8 + Math.random() * 4; if (Math.random() < 0.35) env.say(t, 'buy'); }
      else { j.drink = true; t.act = 'eat'; if (Math.random() < 0.35) env.say(t, 'drink'); }
      t.ate = true;
      return !j.drink;
    },
  },
  use: {
    start(t, j, env) {
      t.act = j.u.act; t.posture = j.u.posture;
      if (Math.random() < 0.4) env.say(t, j.u.lines);
    },
    tick(t, j, dt) { faceTo(t, j.u.x, j.u.z, dt, 5); return j.t >= j.dur; },
  },
  follow: {
    start() {},
    tick(t, j, dt, env) {
      const L = t.leader;
      if (!L || L.gone) { t.leader = null; return true; }
      const lp = L.g.position, p = t.g.position;
      // a step behind and to the side of the parent
      const fx = Math.cos(L.heading), fz = -Math.sin(L.heading);
      const tx = lp.x - fx * 0.7 + fz * 0.75, tz = lp.z - fz * 0.7 - fx * 0.75;
      const d = Math.hypot(tx - p.x, tz - p.z);
      if (d > 0.3) {
        _to.x = tx; _to.z = tz;
        if (d > 6 || !segmentOk(env.grid, p, _to)) {
          if (d > 2 && !t.want) { const i = nearestFree(env.grid, lp.x, lp.z, 2.4); if (i >= 0) { env.ask(t, cellCentre(env.grid, i)); t.mode = 'wait'; } }
          t.vel = 0;
          return false;
        }
        stepTo(t, tx, tz, Math.min(d, Math.max(t.speed, L.vel || 0) * 1.15 * dt), dt);
      } else { t.vel = 0; turn(t, L.heading, dt, 4); }
      t.act = L.act === 'point' || L.act === 'photo' ? 'point' : baseAct(t);
      t.pointing = L.pointing;
      return false;
    },
  },
  leave: {
    start(t) { t.fade = -1; },
    tick() { return false; },
  },
  // ── bất ổn moments ──
  hat: {
    start(t, j, env) { t.act = 'life_shock'; env.word(t, tt('play2.vuu'), 'sun', 'whoosh'); },
    tick(t, j, dt, env) {
      const h = t.hatG, hp = h.position, gr = env.grid;
      if (!j.landed) {
        const nx = hp.x + j.vx * dt, nz = hp.z + j.vz * dt;
        if (canStand(gr, nx, nz)) { hp.x = nx; hp.z = nz; } else { j.vx = 0; j.vz = 0; }
        j.vy -= 9 * dt; hp.y += j.vy * dt;
        h.rotation.x += j.spin * dt; h.rotation.z += j.spin * 0.6 * dt;
        if (hp.y <= 0.04) {
          hp.y = 0.04; j.vy = Math.abs(j.vy) * 0.35; j.vx *= 0.55; j.vz *= 0.55; j.spin *= 0.5;
          if (j.vy < 0.6) { j.landed = true; h.rotation.set(0, h.rotation.y, 0); }
        }
      }
      if (j.t < 0.55) return false;
      if (!j.said) { j.said = true; t.act = null; env.say(t, 'hat', null, true); }
      if (j.got) { t.vel = 0; return j.t >= j.got; }
      const p = t.g.position, d = Math.hypot(hp.x - p.x, hp.z - p.z);
      if (d < 0.55 && j.landed) {
        wearHat(t);
        t.act = 'life_cheer'; j.got = j.t + 1.0;
        env.say(t, 'hatBack', null, true);
        return false;
      }
      if (j.t > 9) { wearHat(t); return true; }
      if (d > 0.3) stepTo(t, hp.x, hp.z, Math.min(d, 2.3 * dt), dt);
      return false;
    },
    end(t) { if (t.hatG && t.hatG.parent !== t.g) wearHat(t); },
  },
  react: { // a short reaction on the spot (the snack was snatched)
    start(t, j) { t.act = j.act; },
    tick(t, j, dt, env) {
      if (j.face) faceTo(t, j.face.x, j.face.z, dt, 6);
      if (!j.said && j.t > 0.45) { j.said = true; env.say(t, j.line, null, true); }
      return j.t >= j.dur;
    },
  },
  slip: {
    start(t) { t.posture = 'life_slip'; t.act = null; },
    tick(t, j, dt, env) {
      if (!j.thud && j.t > 0.28) { j.thud = true; env.sound(t, 'thud'); }
      if (t.posture && j.t > 1.35) t.posture = null;
      if (!j.said && j.t > 1.6) { j.said = true; env.say(t, j.line, null, true); }
      return j.t >= 2.4;
    },
  },
};

function eat(t, dt) {
  if ((t.eatLeft -= dt) <= 0) { t.carry = null; t.act = baseAct(t); }
}
function stepTo(t, x, z, step, dt) {
  const p = t.g.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  if (d < 1e-4) { t.vel = 0; return; }
  turn(t, Math.atan2(-dz, dx), dt, 9);
  p.x += dx / d * step; p.z += dz / d * step;
  t.vel = step / Math.max(dt, 1e-3);
}
function wearHat(t) {
  const h = t.hatG;
  if (!h) return;
  t.g.add(h);
  h.position.set(0, 1.74, 0); h.rotation.set(0, 0, 0); h.scale.setScalar(1);
}
const _v = new THREE.Vector3(), _to = { x: 0, z: 0 };
function flashAt(t, env) {
  t.hand.getWorldPosition(_v);
  if (!env.reduceMotion) cameraFlash(_v.x, _v.y + 0.1, _v.z);
  env.sound(t, 'shutter', 9);
}

/* ── Per frame ────────────────────────────────────────────────── */
/**
 * Move along the planned path, or run the job. Returns false when the tourist is gone (faded out).
 * env: { grid, info, center, time, ask, say, word, sound, playerNear, isThief, tryMoment, sparse }
 */
export function stepTourist(t, dt, env) {
  t.life -= dt;
  // fade in on arrival / out on leaving (scale), then gone
  if (t.fade < 0) {
    const s = t.g.scale.x - dt * 2.5 * (t.look.kid ? KID_SCALE : 1);
    if (s <= 0.05) { t.gone = true; return false; }
    t.g.scale.setScalar(s);
    t.vel = 0;
    return true;
  }
  if (t.fade > 0) {
    t.fade = Math.max(0, t.fade - dt * 2.5);
    t.g.scale.setScalar((1 - t.fade) * (t.look.kid ? KID_SCALE : 1) + 0.001);
  }
  if (t.carry && t.mode !== 'do') eat(t, dt * 0.4);
  if (t.mode === 'wait') { t.vel = 0; return true; }
  if (t.mode === 'walk') {
    walk(t, dt, env);
    return true;
  }
  // doing the job
  const j = t.job;
  if (!j) { chooseJob(t, env); return true; }
  j.t += dt;
  const J = JOBS[j.kind];
  t.vel = 0;
  if (J.tick(t, j, dt, env)) {
    if (J.end) J.end(t, j, env);
    const after = t.path && t.mode === 'do' ? t.path : null;
    endJob(t);
    if (after) { t.mode = 'walk'; t.job = { kind: 'idle', dur: 0.2, t: 0 }; }
    else chooseJob(t, env);
  }
  return true;
}

function walk(t, dt, env) {
  const path = t.path, p = t.g.position;
  if (!path || t.pi >= path.length) { arrive(t, env); return; }
  let wp = path[t.pi], dx = wp.x - p.x, dz = wp.z - p.z, d = Math.hypot(dx, dz);
  while (d < 0.2 && t.pi < path.length - 1) { wp = path[++t.pi]; dx = wp.x - p.x; dz = wp.z - p.z; d = Math.hypot(dx, dz); }
  if (d < 0.2) { arrive(t, env); return; }
  const want = Math.atan2(-dz, dx);
  turn(t, want, dt, 8);
  // slow down while turning hard, so nobody slides sideways
  const diff = Math.abs(wrapAngle(t.heading - want));
  const pace = t.job && t.job.kind === 'follow' ? 1.2 : 1;
  const step = Math.min(d, t.speed * pace * Math.max(0.15, Math.cos(Math.min(diff, 1.45))) * dt);
  p.x += dx / d * step; p.z += dz / d * step;
  t.vel = step / Math.max(dt, 1e-3);
}

function arrive(t, env) {
  t.path = null; t.vel = 0;
  const j = t.job;
  if (!j) { t.mode = 'do'; return; }
  if (j.kind === 'follow') { t.mode = 'do'; return; }
  t.mode = 'do';
  const J = JOBS[j.kind];
  j.t = 0;
  if (J.start) J.start(t, j, env);
}

/** The path for the current job is ready (or null: give up and stand a moment). */
export function pathReady(t, path, env) {
  t.want = null;
  if (t.gone) return;
  if (!path) {
    if (t.job && t.job.kind === 'queue') endJob(t);
    if (t.job && t.job.kind === 'sit' && t.job.seat._life === t) t.job.seat._life = null;
    t.job = null;
    doHere(t, { kind: 'idle', dur: 1 + Math.random() * 2 }, env);
    return;
  }
  t.path = path; t.pi = 1; t.mode = 'walk';
}

/* ── Moments ──────────────────────────────────────────────────── */
/** The hat blows off and rolls away; the tourist chases it. */
export function startHat(t, env) {
  if (!t.hatG || t.hatG.parent !== t.g) return false;
  const p = t.g.position;
  // a direction the hat can roll along (2.5 m of free ground)
  let ang = Math.random() * Math.PI * 2, ok = false;
  for (let k = 0; k < 8 && !ok; k++, ang += Math.PI / 4) ok = canStand(env.grid, p.x + Math.cos(ang) * 2.5, p.z + Math.sin(ang) * 2.5);
  if (!ok) return false;
  endJob(t); t.path = null;
  env.root.attach(t.hatG);
  const sp = 2.6 + Math.random();
  const j = { kind: 'hat', t: 0, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy: 2.4, spin: 9, landed: false };
  t.job = j; t.mode = 'do';
  JOBS.hat.start(t, j, env);
  return true;
}

/** A monkey (or another thief) snatches the snack out of the tourist's hand. */
export function startSteal(t, animal, env) {
  if (!t.carry) return false;
  t.hand.getWorldPosition(_v);
  const ap = animal.g.position;
  flyItem(t.carry, { x: _v.x, y: _v.y, z: _v.z }, { x: ap.x, y: ap.y + 1.0 * (animal.s || 1), z: ap.z }, 0.6, 1.4);
  const line = t.carry === 'icecream' ? 'stealIce' : 'steal';
  t.carry = null;
  env.word(animal, tt('play2.vut'), 'sun', 'animal:' + animal.type);
  if (animal.state !== 'sleep') { animal.state = 'happy'; animal.timer = 2.5; }
  endJob(t); t.path = null;
  const j = { kind: 'react', t: 0, act: 'life_shock', dur: 2.2, line, face: { x: ap.x, z: ap.z } };
  t.job = j; t.mode = 'do';
  JOBS.react.start(t, j, env);
  return true;
}

/** Slips and lands on the back (an ice cream in hand goes flying). */
export function startSlip(t, env) {
  if (t.state === 'sit') return false;
  const p = t.g.position;
  let line = 'slip';
  if (t.carry) {
    t.hand.getWorldPosition(_v);
    flyItem(t.carry, { x: _v.x, y: _v.y, z: _v.z }, { x: p.x + Math.cos(t.heading) * 1.4, y: 0.1, z: p.z - Math.sin(t.heading) * 1.4 }, 0.5, 0.9);
    line = t.carry === 'icecream' ? 'slipIce' : 'slip';
    t.carry = null;
  }
  endJob(t); t.path = null;
  env.word(t, tt('play2.oai'), 'roof', 'slip');
  const j = { kind: 'slip', t: 0, line };
  t.job = j; t.mode = 'do';
  JOBS.slip.start(t, j, env);
  return true;
}

/** Take a tourist out of the world (and the hat if it is rolling about). */
export function removeTourist(t) {
  endJob(t);
  t.gone = true;
  if (t.hatG && t.hatG.parent && t.hatG.parent !== t.g) t.hatG.parent.remove(t.hatG);
  if (t.g.parent) t.g.parent.remove(t.g);
}

export { JOBS as _JOBS, KID_SCALE };
