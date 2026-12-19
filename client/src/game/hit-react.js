/**
 * Hit reactions for every game mode (skill contract §4): `hitReaction(model, kind, { by, element, sec, fx })`
 * plays how a creature, or a rider and its mount, looks when something hits it, by HIT KIND, never by item or
 * skill name: spin, toss, bump, slow, singe / burn, stall, freeze, shock, blind, stun, knock (unknown → spin).
 * Each is a short comic scene (game/comedy makeScene) on the target's own models, played on every client from the
 * mode's hit message; it never changes rules or timing (a mode passes its own hit time as `sec`, the scene takes
 * at most MAX_SEC of it):
 *   - a hit-stop first (arena-juice HITSTOP_MS: the pair holds, squashed, a few frames), then the move;
 *   - mount and rider turn, flip and shove TOGETHER about one pivot (`rigid`), so the rider stays on its back;
 *   - the rider's arms, legs and head move (flail, grab the neck, cover the eyes, fan the hands) and the mount
 *     reacts (legs paddle, head droops, squash) through the comedy rig's one-frame layer (comedy-rig.js
 *     posePerson / poseBeast): nothing written here outlives the frame, so the mode's own placing never drifts;
 *   - the shared pixel effects where they read best (pixel-fx.js films): a POW / blunt-hit burst on the blow,
 *     dizzy stars after it (fx.js fxStars = "stunned"), "burning" on a singe, a "poof" of dust on a landing;
 *   - props for the gag built from kit.js parts and taken away at the end: soot on the face, hair blown up in
 *     spikes, feathers in the hair, an ice block; a blocky blast (fxImpact) for an explosion, smoke,
 *     sparks, shards and skid marks through the mode's own instanced effects (`fx`: smoke / shards / skid, e.g.
 *     a mode's fx module) or fx.js puffs and sparks when a mode has none.
 * A model on foot (no `_mount`) or an animal alone reacts the same way, by itself. Its sound is `hit_<kind>`
 * (audio/sound.js; a missing name is silent), played by the caller's choice (`sound: false` keeps it quiet).
 * A new kind = an entry in SCENES (its moves per time and its props), nothing else.
 */
import * as THREE from 'three';
import { kit, B, grp } from '../engine/kit.js';
import { makeScene } from './comedy/comedy.js';
import { bump, posePerson, poseBeast, needHead } from './comedy/comedy-rig.js';
import { featherPuff, drips } from './comedy/comedy-fx.js';
import { fxStars, fxImpact, fxPuffs, fxSparks } from './fx.js';
import { HITSTOP_MS } from './juice.js';
import { pixelFx, pixelFxOn, pixelFxReady, loadPixelFx } from './pixel-fx.js';
import { PIXEL_FX_IDS, metaOf, DEFAULT_MPP } from './pixel-fx-rules.js';
import { getEngine } from './state.js';
import { Settings } from './settings.js';
import { Sound } from '../audio/sound.js';

/** A scene never runs longer than this (s); a longer hit time just ends in the normal pose. */
export const MAX_SEC = 1.3;
/** Kinds that are another kind's scene. */
const ALIAS = { burn: 'singe' };
const TAU = Math.PI * 2;
const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = u => 1 - (1 - clamp01(u)) * (1 - clamp01(u));
const smooth = u => { u = clamp01(u); return u * u * (3 - 2 * u); };
const arc = u => 4 * clamp01(u) * (1 - clamp01(u));
/** 0 → 1 → 0 over [a, b] with soft ends (a pose held in the middle of its window). */
const hold = (u, a, b, edge = 0.12) => (u <= a || u >= b ? 0 : Math.min(smooth((u - a) / edge), smooth((b - u) / edge)));
const W = (t, f) => Math.sin(t * f);

/* ── Effects when the mode gives none: fx.js puffs and sparks (each burst its own few meshes) ── */
const FALLBACK_FX = {
  smoke(x, y, z, n, color, { up = 1.6, spread = 0.6, life = 0.8 } = {}) { fxPuffs(x, z, { count: n * 2, base: y, y: 0.1, spread: Math.max(0.5, spread), color, dur: life, rise: up }); },
  shards(x, y, z, n, color, { speed = 4, up = 3, size = 0.22, life = 0.7 } = {}) { fxSparks(x, y, z, { count: n, color, speed, up, dur: life, size: size / 0.12, glow: 0.6 }); },
  skid() {},
};

/* ── Props (kit parts: shared geometries and colour materials, so taking them away is a remove) ── */
const SOOT = 0x3a3330, ASH = 0x5b524b, HAIR = 0x4a3a30, WHITE = 0xfff8e7, ICE = 0xbfe6f6, ICE_D = 0x7cc4e8;
/** The head's frame (comedy-fx faceFrame): a person's split head (face centre 0.26 m up it, face front +0.27). */
function headFrame(m) {
  const h = m.look ? needHead(m) : null;
  return h ? { parent: h, y: 0.26 } : { parent: m.g, y: 1.52 + ((m.anchors && m.anchors.headDy) || 0) };
}
/** A sooty face: a dark plate, two white eyes blinking out of it, a red mouth. */
function soot(m) {
  if (!m.look) return null;
  const { parent, y } = headFrame(m);
  const g = grp(0.275, y, 0, 0, 1, parent);
  B(0.03, 0.3, 0.44, SOOT, 0, -0.15, 0, g);
  for (const z of [-0.09, 0.09]) B(0.02, 0.07, 0.07, WHITE, 0.018, 0.01, z, g);
  B(0.02, 0.04, 0.12, 0xd8483c, 0.018, -0.1, 0, g);
  return g;
}
/** Hair blown up in spikes. */
function frazzle(m, color = ASH) {
  if (!m.look) return null;
  const { parent, y } = headFrame(m);
  const g = grp(0, y + 0.3 + (m.hairLift || 0), 0, 0, 1, parent);
  [[0, 0], [0.5, 0.6], [-0.5, 0.6], [0.5, -0.6], [-0.5, -0.6], [0, 0.9], [0, -0.9]].forEach(([rx, rz], i) => {
    const s = grp(0, 0, 0, 0, 1, g);
    s.rotation.set(rx, i * 0.7, rz);
    B(0.08, 0.3 - (i % 2) * 0.06, 0.08, color, 0, 0, 0, s);
    B(0.05, 0.1, 0.05, color, 0, 0.28, 0, s);
  });
  return g;
}
/** Feathers stuck in the hair. */
function feathersOn(m) {
  if (!m.look) return null;
  const { parent, y } = headFrame(m);
  const g = grp(0, y + 0.3 + (m.hairLift || 0), 0, 0, 1, parent);
  [[0.06, 0.1, -0.5], [-0.08, -0.12, 0.6], [0.02, 0.0, 0.1]].forEach(([x, z, tilt], i) => {
    const f = grp(x, 0, z, i * 1.2, 1, g);
    f.rotation.z = tilt;
    B(0.06, 0.34, 0.16, i === 2 ? 0xe86e8f : 0xf6f1e4, 0, 0, 0, f);
    B(0.02, 0.36, 0.02, 0xc7950f, 0, 0, 0, f);
  });
  return g;
}
/** An ice block round the body (mount and rider), see-through with a frosty top and corners, on body's group. */
let iceMat = null;
function iceBlock(body, size) {
  iceMat = iceMat || kit.toonMat({ color: ICE, transparent: true, opacity: 0.55, depthWrite: false });
  const sc = body.g.scale.x || 1, g = grp(size.cx / sc, size.cy / sc, 0, 0, 1 / sc, body.g);
  const box = new THREE.Mesh(kit.G.box(size.len, size.h, size.w), iceMat);
  box.renderOrder = 3;
  g.add(box);
  B(size.len * 0.9, 0.06, size.w * 0.9, 0xeaf7fc, 0, size.h / 2 - 0.02, 0, g);
  for (const x of [-1, 1]) for (const z of [-1, 1]) B(0.14, size.h * 0.96, 0.14, ICE_D, x * size.len / 2, -size.h * 0.48, z * size.w / 2, g); // B's y = its foot
  return g;
}

/* ── Body = the mount (or the creature itself); rider = a person on it (or on foot: then body = rider) ── */
/** The body's size (world metres, its scale counted): length, width, height, its middle (x along it, y up). */
function sizeOf(o) {
  if (!o._hitBox) {
    const box = new THREE.Box3(), part = new THREE.Box3(), q = o.g.rotation.clone(), p = o.g.position.clone();
    o.g.rotation.set(0, 0, 0); o.g.position.set(0, 0, 0); o.g.updateMatrixWorld(true);
    // the body's own meshes only: never an aura ring, a trail, particles or anything flagged as an effect
    o.g.traverse(n => {
      if (!n.isMesh || n.isInstancedMesh || !n.visible || !n.geometry || (n.userData && n.userData.fx)) return;
      for (let a = n; a && a !== o.g; a = a.parent) if (a === o.aura || !a.visible || (a.userData && a.userData.fx)) return;
      if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
      box.union(part.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld));
    });
    if (box.isEmpty()) box.setFromObject(o.g);
    o.g.rotation.copy(q); o.g.position.copy(p); o.g.updateMatrixWorld(true);
    const len = Math.min(5, box.max.x - box.min.x), w = Math.min(2.6, box.max.z - box.min.z), h = Math.min(2.8, box.max.y - box.min.y);
    o._hitBox = { len, w, h, cx: (box.max.x + box.min.x) / 2, cy: (box.max.y + box.min.y) / 2 };
  }
  return o._hitBox;
}
const headingOf = o => (o.heading !== undefined ? o.heading : o.g.rotation.y) || 0;
const groundOf = o => (o.sp && o.sp.y !== undefined ? o.sp.y : o.g.position.y);

/**
 * Move the pair as one: o { yaw, pitch (> 0 nose up), roll (> 0 tips to its left, +z), lift, side (m to its
 * left), back }, turned about a pivot between the rider's seat and the body's back. Through the comedy layer.
 */
const _rel = new THREE.Vector3();
function rigid(c, o) {
  const { rider, body } = c, h = headingOf(body), fx = Math.cos(h), fz = -Math.sin(h), lx = Math.sin(h), lz = Math.cos(h);
  const groups = rider && rider !== body ? [rider.g, body.g] : [body.g];
  const ref = groups[0].position, px = ref.x, pz = ref.z;
  const py = groups.length > 1 ? (rider.g.position.y + body.g.position.y) / 2 + 0.5 : body.g.position.y + sizeOf(body).cy;
  const { yaw = 0, pitch = 0, roll = 0, lift = 0, side = 0, back = 0 } = o;
  for (const g of groups) {
    _rel.set(g.position.x - px, g.position.y - py, g.position.z - pz);
    let f = _rel.x * fx + _rel.z * fz, l = _rel.x * lx + _rel.z * lz, u = _rel.y;
    if (pitch) { const cs = Math.cos(pitch), s = Math.sin(pitch); [f, u] = [f * cs - u * s, f * s + u * cs]; }
    if (roll) { const cs = Math.cos(roll), s = Math.sin(roll); [l, u] = [l * cs + u * s, u * cs - l * s]; }
    if (yaw) { const cs = Math.cos(yaw), s = Math.sin(yaw); [f, l] = [f * cs + l * s, l * cs - f * s]; }
    l += side; f -= back;
    bump(g.position, 'x', px + f * fx + l * lx - g.position.x);
    bump(g.position, 'z', pz + f * fz + l * lz - g.position.z);
    bump(g.position, 'y', py + u + lift - g.position.y);
    bump(g.rotation, 'y', yaw); bump(g.rotation, 'z', pitch); bump(g.rotation, 'x', roll);
  }
}
/** Pose the rider (a person) and the body (an animal) at weight w; on foot the person takes the rider pose only. */
const poseRider = (c, P, w = 1) => { if (c.rider) posePerson(c.rider, P, w); };
const poseBody = (c, P, w = 1) => { if (c.body !== c.rider) poseBeast(c.body, P, w); };

/* ── Where things are now ── */
const _w = new THREE.Vector3();
function headWorld(c) {
  if (c.rider) {
    const { parent, y } = headFrame(c.rider);
    parent.updateWorldMatrix(true, false);
    return parent.localToWorld(_w.set(0.1, y + 0.1, 0));
  }
  const b = c.body, s = sizeOf(b), h = headingOf(b), front = s.cx + s.len * 0.4;
  return _w.set(b.g.position.x + Math.cos(front ? h : 0) * front, b.g.position.y + s.cy + s.h * 0.35, b.g.position.z - Math.sin(h) * front);
}
function tailWorld(c) {
  const b = c.body, s = sizeOf(b), h = headingOf(b), p = b.g.position, back = s.cx - s.len / 2;
  return _w.set(p.x + Math.cos(h) * back, p.y + s.cy, p.z - Math.sin(h) * back);
}
const topY = c => (c.rider ? headWorld(c).y + 0.3 : c.body.g.position.y + sizeOf(c.body).cy + sizeOf(c.body).h / 2);
/** fxStars over the rider (or the creature): its height over the model's feet. */
function stars(c, sec) {
  const m = c.rider || c.body;
  fxStars(m, sec, Math.max(1.2, topY(c) - m.g.position.y + 0.25));
}
const smokeAt = (c, p, n, col, o) => c.fx.smoke(p.x, p.y, p.z, n, col, o);
/**
 * The first pixel effect of `ids` the game has vendored (game/pixel-fx-rules.js), or null. Lists name the wished
 * film first (the full pixelfx library: heavy-landing, ice-shatter, electrified…) and one we already have after it,
 * so a scene lights up with the better film the day it is vendored and never asks for one that is not there.
 */
const HAVE = new Set(PIXEL_FX_IDS);
const pick = (...ids) => ids.find(id => id && HAVE.has(id)) || null;
/** A pixel one-shot at the pair's feet (origin = a stand-in person's feet), riding along with the body. */
function pixelAt(c, ids, { up = 0, w = 2 } = {}) {
  const id = pick(...[].concat(ids));
  if (!id) return null;
  if (!pixelFxReady(id)) { loadPixelFx([id]).catch(() => {}); return null; } // loaded at idle after the home shows; never later than the first ask
  const b = c.body, p = b.g.position;
  return pixelFx(id, p.x, groundOf(b) + up, p.z, { scale: widthScale(id, w * pairScale(c)), follow: b.g });
}
/** The pixel scale that makes film `id` `m` metres wide (the library draws them to its own stage: a pow is 9 m). */
const widthScale = (id, m) => m / (metaOf(id).w * DEFAULT_MPP);
/** A looping pixel status over the rider (or the creature) for `sec`, when one of `ids` is vendored. */
function statusOn(c, ids, sec, w = 1.4) {
  const id = pick(...[].concat(ids));
  if (!id) return null;
  const m = c.rider || c.body;
  return pixelFxOn(m, id, sec, Math.max(1.2, topY(c) - m.g.position.y), { scale: widthScale(id, w * pairScale(c)) });
}
/**
 * The size of pixel effects drawn round the pair: its height (1 = a person on foot), cut down when the camera
 * is right behind it (a chase camera a few metres back: a full-size film there would fill the screen).
 */
const NEAR_CAM_M = 12;
function pairScale(c) {
  const size = Math.max(1, Math.min(1.8, (topY(c) - groundOf(c.body)) / 1.9));
  const eng = getEngine(), p = c.body.g.position;
  const d = eng && eng.camera ? eng.camera.position.distanceTo(p) : NEAR_CAM_M;
  return size * Math.max(0.3, Math.min(1, d / NEAR_CAM_M));
}

/* ── The scenes, by kind ─────────────────────────────────────────────────────────────────────────────────────
 * Each: { stop: hit-stop level, props(c, x) → [props], step(c, u, t, k) }: c = { rider, body, fx, calm, side, dir,
 * props, x (the extra props asked) }, u = t / scene length, k = 1 (0.35 with reduce motion: smaller moves, no flips). */
const SCENES = {
  /** Thrown up: a somersault with arms and legs flailing, a squashed landing, dizzy (fire: sooty, hair blown up). */
  toss: {
    stop: 'heavy',
    props: c => [c.x.soot && soot(c.rider || c.body), c.x.soot && frazzle(c.rider || c.body), c.x.feathers && feathersOn(c.rider || c.body)],
    step(c, u, t, k) {
      const fly = clamp01((u - 0.06) / 0.6), land = clamp01((u - 0.66) / 0.34);
      rigid(c, { lift: arc(fly) * 1.7 * k, pitch: c.calm ? 0 : -TAU * smooth(fly), roll: W(t, 9) * 0.15 * (1 - land) * k });
      const flail = W(t, 26) * (1 - land);
      poseRider(c, { arms: [2.2 + flail * 0.7, 2.2 - flail * 0.7], out: [1.2 + flail * 0.4, 1.2 - flail * 0.4], legs: [0.9 + flail, 0.9 - flail], legOut: [0.6, 0.6],
        head: { nod: 0.5, tilt: W(t, 13) * 0.4 } }, hold(u, 0.04, 0.82));
      poseBody(c, { legs: [1.1, 1.1, -1.1, -1.1], head: 0.6, tail: W(t, 20) * 0.8, wings: [1, 1] }, hold(u, 0.06, 0.7));
      if (land > 0) { const sq = Math.sin(land * Math.PI * 2.2) * (1 - land) * 0.35 * k; poseBody(c, { sq }); poseRider(c, { sq: sq * 0.6 }); }
      if (land > 0 && !c.landed) { c.landed = true; pixelAt(c, ['heavy-landing', 'poof'], { w: 2.4 }); stars(c, 0.9); }
      if (c.x.soot && t >= (c.nextSmoke || 0)) { c.nextSmoke = t + 0.14; smokeAt(c, headWorld(c), 1, ASH, { up: 1.3, spread: 0.3, size: 0.26 }); }
    },
  },
  /** Slipped: the body spins with its legs paddling, the rider hugs its neck, skid marks on the ground. */
  spin: {
    stop: 'light',
    props: () => [],
    step(c, u, t, k) {
      rigid(c, { yaw: (c.calm ? 1 : 2) * TAU * ease(clamp01(u / 0.9)) * c.dir, roll: W(t, 11) * 0.12 * k });
      const pad = W(t, 30), on = hold(u, 0.03, 0.95);
      poseBody(c, { legs: [pad * 1.1, -pad * 1.1, -pad * 1.1, pad * 1.1], head: 0.3 + W(t, 17) * 0.3, tail: pad }, on);
      poseRider(c, c.body === c.rider
        ? { arms: [2.4 + pad * 0.5, 2.4 - pad * 0.5], out: [1.2, 1.2], legs: [pad * 0.8, -pad * 0.8], head: { tilt: W(t, 9) * 0.3 } }
        : { arms: [1.5, 1.5], out: [-0.35, -0.35], legOut: [1.0 + pad * 0.2, 1.0 - pad * 0.2], lean: 0.35, head: { nod: -0.2, tilt: W(t, 9) * 0.3 } }, on);
      if (t >= (c.nextSkid || 0)) {
        c.nextSkid = t + 0.045;
        const b = c.body;
        c.fx.skid(b.g.position.x, groundOf(b), b.g.position.z, headingOf(b) + t * 9 * c.dir);
      }
    },
  },
  /** Zapped and sagging: a stiff jolt with jitter, then rider and body droop, smoke, dizzy. */
  slow: {
    stop: 'heavy',
    props: c => [frazzle(c.rider || c.body, c.x.soot ? ASH : HAIR), c.x.soot && soot(c.rider || c.body)],
    step(c, u, t, k) {
      const jolt = hold(u, 0, 0.32, 0.03), sag = hold(u, 0.28, 1.01, 0.15);
      if (!c.zapped) { c.zapped = true; statusOn(c, 'electrified', c.len * 0.3); }
      if (jolt) rigid(c, { lift: (0.12 + W(t, 70) * 0.06) * jolt * k, side: W(t, 83) * 0.06 * jolt * k, roll: W(t, 61) * 0.06 * jolt });
      poseRider(c, { arms: [1.6, 1.6], out: [1.5, 1.5], legOut: [1.1, 1.1], legs: [0.6, 0.6], head: { nod: 0.4 } }, jolt);
      poseBody(c, { legs: [0.8, -0.8, 0.8, -0.8], head: 0.5, tailUp: 0.8 }, jolt);
      poseRider(c, { arms: [-0.2, -0.2], out: [0.25, 0.25], lean: 0.55, head: { nod: -0.6, tilt: W(t, 3) * 0.2 } }, sag);
      poseBody(c, { head: -0.55, tail: W(t, 2.5) * 0.3, sq: 0.08 }, sag);
      if (u > 0.3 && !c.dizzy) { c.dizzy = true; stars(c, 1.0); }
      if (t >= (c.nextSmoke || 0)) { c.nextSmoke = t + 0.16; const p = headWorld(c); c.fx.smoke(p.x, p.y + 0.3, p.z, 1, ASH, { up: 1.2, spread: 0.3, size: 0.25 }); }
    },
  },
  /** Singed (burn): a hot-foot hop, the rider fans their hands, the rump smokes (fire: sooty face). */
  singe: {
    stop: 'light',
    props: c => [c.x.soot && soot(c.rider || c.body)],
    step(c, u, t, k) {
      rigid(c, { lift: arc(u / 0.7) * 0.7 * k, pitch: arc(u / 0.7) * 0.25 * k });
      const fan = W(t, 34), on = hold(u, 0.03, 0.95);
      poseRider(c, { arms: [2.6 + fan * 0.5, 2.6 - fan * 0.5], out: [0.5, 0.5], legs: [0.8 + fan * 0.4, 0.8 - fan * 0.4], head: { nod: 0.5 } }, on);
      poseBody(c, { legs: [0.9, 0.9, 0.9, 0.9], head: 0.5, tailUp: 1 }, hold(u, 0.03, 0.9));
      if (t >= (c.nextSmoke || 0)) { c.nextSmoke = t + 0.07; smokeAt(c, tailWorld(c), 1, 0x7a6d64, { up: 1.8, spread: 0.5, size: 0.3, life: 0.6 }); }
      if (!c.flamed) { c.flamed = true; statusOn(c, 'burning', c.len * 0.8); }
    },
  },
  /** Bumped aside: shoved sideways, the rider nearly falls off the far side, one hand grabbing back on. */
  bump: {
    stop: 'mid',
    props: () => [],
    step(c, u, t, k) {
      const s = c.side, knock = ease(clamp01(u / 0.35)) * (1 - smooth(clamp01((u - 0.45) / 0.55)));
      rigid(c, { side: s * 0.9 * knock * k, roll: -s * 0.35 * knock * k, yaw: s * 0.25 * knock * k });
      const near = hold(u, 0.08, 0.92), flail = W(t, 24);
      // the rider leans out over the far side: the hand on that side flails up, the other grabs the neck
      const far = s > 0 ? 1 : 0, arms = [0, 0], out = [0, 0], legOut = [0.6, 0.6];
      arms[far] = 2.4 + flail * 0.6; out[far] = 1.6;
      arms[1 - far] = 1.2; out[1 - far] = -0.3;
      legOut[1 - far] = 1.6 + flail * 0.3;
      poseRider(c, { arms, out, legOut, roll: c.body === c.rider ? 0 : -s * 0.55 * knock * k, head: { tilt: s * 0.4, nod: 0.3 } }, near);
      poseBody(c, { legs: [0.7, -0.5, -0.7, 0.5], head: 0.3, tail: -s * 0.8 }, near);
    },
  },
  /** Stalled: the body stumbles nose down, the rider lurches forward over its neck. */
  stall: {
    stop: 'light',
    props: () => [],
    step(c, u, t, k) {
      const dip = arc(u / 0.8);
      rigid(c, { pitch: -0.3 * dip * k, lift: -0.1 * dip });
      poseRider(c, { arms: [2.0, 2.0], out: [0.4, 0.4], lean: 0.6, legs: [-0.4, -0.4], head: { nod: 0.4 } }, dip);
      poseBody(c, { legs: [-0.7, -0.7, 0.4, 0.4], head: -0.4 }, dip);
      if (!c.puffed && u > 0.25) { c.puffed = true; pixelAt(c, 'poof', { w: 1.8 }); }
    },
  },
  /** Frozen: an ice block snaps round body and rider (stiff, shivering), then cracks into shards. */
  freeze: {
    stop: 'heavy',
    props: c => {
      // from the body's feet to just over the rider's head (or the creature's top)
      const s = sizeOf(c.body), lo = s.cy - s.h / 2, hi = Math.max(s.cy + s.h / 2, topY(c) - c.body.g.position.y) + 0.05;
      return [iceBlock(c.body, { len: s.len + 0.3, w: s.w + 0.3, h: hi - lo, cx: s.cx, cy: (hi + lo) / 2 })];
    },
    step(c, u, t, k) {
      if (!c.iced) { c.iced = true; statusOn(c, 'freeze', c.len * 0.85); }
      rigid(c, { side: W(t, 55) * 0.03 * k, lift: 0.05 });
      poseRider(c, { arms: [1.3, 1.3], out: [1.0, 1.0], legOut: [0.9, 0.9], head: { nod: 0.2 } }, 1);
      poseBody(c, { legs: [0.4, -0.4, 0.4, -0.4], head: 0.25 }, 1);
      const ice = c.props[0];
      if (ice) ice.scale.setScalar((1 / (c.body.g.scale.x || 1)) * (u < 0.08 ? 0.6 + 5 * u : 1));
      if (u > 0.9 && !c.cracked) {
        c.cracked = true;
        if (ice) ice.visible = false;
        const p = c.body.g.position, y = groundOf(c.body) + 1;
        c.fx.shards(p.x, y, p.z, c.calm ? 6 : 14, ICE, { speed: 4.5, up: 4, size: 0.26 });
        pixelAt(c, ['ice-shatter', 'poof'], { w: 2.6 });
        Sound.at('hit_freeze_crack', p.x, p.z, { gain: 0.7 });
      }
    },
  },
  /** Shocked: both jitter stiff, hair on end, sparks crackling, then smoking and dizzy. */
  shock: {
    stop: 'heavy',
    props: c => [frazzle(c.rider || c.body, HAIR)],
    step(c, u, t, k) {
      const buzz = hold(u, 0, 0.6, 0.03), after = hold(u, 0.55, 1.01, 0.1);
      if (!c.zapped) { c.zapped = true; statusOn(c, 'electrified', c.len * 0.55); }
      if (buzz) rigid(c, { lift: (0.15 + W(t, 90) * 0.08) * buzz * k, side: W(t, 77) * 0.08 * buzz * k, yaw: W(t, 53) * 0.08 * buzz * k });
      const j = W(t, 60) > 0 ? 1 : -1;
      poseRider(c, { arms: [2.8, 2.8], out: [1.8 + j * 0.2, 1.8 - j * 0.2], legOut: [1.3, 1.3], legs: [0.5 * j, -0.5 * j], head: { nod: 0.6 } }, buzz);
      poseBody(c, { legs: [0.9 * j, -0.9 * j, 0.9 * j, -0.9 * j], head: 0.6, tailUp: 1.2, sq: -0.1 * buzz }, buzz);
      poseRider(c, { lean: 0.4, arms: [0.2, 0.2], head: { nod: -0.5 } }, after);
      if (buzz && t >= (c.nextZap || 0)) {
        c.nextZap = t + 0.06;
        const p = headWorld(c);
        c.fx.shards(p.x, p.y, p.z, 2, 0xffe14d, { shape: 'star', speed: 3, up: 2, size: 0.22, life: 0.3, grav: 4 });
      }
      if (u > 0.55 && !c.dizzy) { c.dizzy = true; stars(c, 0.9); const p = headWorld(c); c.fx.smoke(p.x, p.y + 0.2, p.z, 3, ASH, { up: 1.2, spread: 0.4, size: 0.3 }); }
    },
  },
  /** Blinded: the rider covers the eyes and shakes the head, the body swerves blind, a star flash round the head. */
  blind: {
    stop: 'mid',
    props: () => [],
    step(c, u, t, k) {
      const on = hold(u, 0.02, 0.97);
      rigid(c, { yaw: W(t, 7) * 0.35 * on * k, roll: W(t, 7) * 0.1 * on * k });
      poseRider(c, { arms: [2.7, 2.7], out: [-0.55, -0.55], head: { yaw: W(t, 16) * 0.5, nod: 0.2 } }, on);
      poseBody(c, { head: 0.3 + W(t, 9) * 0.3, legs: [W(t, 14) * 0.6, -W(t, 14) * 0.6, 0, 0] }, on);
      if (!c.flashed) {
        c.flashed = true;
        pixelAt(c, 'smoke-bomb', { w: 2 });
        const p = headWorld(c);
        c.fx.shards(p.x, p.y, p.z, c.calm ? 4 : 10, 0xfff3c4, { shape: 'star', speed: 3.5, up: 1.5, size: 0.3, life: 0.5, grav: 0 });
        stars(c, 1.0);
      }
    },
  },
  /** Stunned: dizzy, the body sways round in a slow circle, the rider's head lolls, stars over it. */
  stun: {
    stop: 'mid',
    props: () => [],
    step(c, u, t, k) {
      const on = hold(u, 0.03, 0.97), a = t * 7;
      rigid(c, { roll: Math.sin(a) * 0.18 * on * k, pitch: Math.cos(a) * 0.12 * on * k });
      poseRider(c, { arms: [0.3, 0.3], out: [0.7 + Math.sin(a) * 0.3, 0.7 - Math.sin(a) * 0.3], head: { tilt: Math.sin(a) * 0.5, nod: -0.3 } }, on);
      poseBody(c, { head: -0.3 + Math.cos(a) * 0.25, legs: [0.3, -0.3, 0.3, -0.3], tail: Math.sin(a) * 0.5 }, on);
      if (!c.dizzy) { c.dizzy = true; stars(c, Math.min(1.3, c.len)); }
    },
  },
  /** Knocked up by a whirlwind: lifted turning round and round, the rider waving in panic, grabbing the neck as they fall. */
  knock: {
    stop: 'mid',
    props: () => [],
    step(c, u, t, k) {
      const up = clamp01(u / 0.75), land = clamp01((u - 0.75) / 0.25);
      rigid(c, { lift: Math.sin(Math.PI * up) * 2.2 * k, yaw: (c.calm ? 1 : 3) * TAU * ease(up) * c.dir, roll: W(t, 8) * 0.2 * (1 - land) * k });
      const panic = hold(u, 0.04, 0.5), grab = hold(u, 0.45, 0.97), wave = W(t, 22);
      poseRider(c, { arms: [2.6 + wave * 0.6, 2.6 - wave * 0.6], out: [1.4, 1.4], legOut: [1.0 + wave * 0.3, 1.0 - wave * 0.3], head: { nod: 0.5, yaw: W(t, 11) * 0.4 } }, panic);
      poseRider(c, { arms: [1.5, 1.5], out: [-0.35, -0.35], lean: 0.45, legOut: [1.3, 1.3], head: { nod: -0.3 } }, grab);
      poseBody(c, { legs: [W(t, 25), -W(t, 25), -W(t, 25), W(t, 25)], head: 0.5, tail: W(t, 15), wings: [1.2, 1.2] }, hold(u, 0.04, 0.8));
      if (land > 0) { const sq = Math.sin(land * Math.PI * 2) * (1 - land) * 0.3 * k; poseBody(c, { sq }); poseRider(c, { sq: sq * 0.6 }); }
      if (land > 0 && !c.landed) { c.landed = true; pixelAt(c, ['heavy-landing', 'poof'], { w: 2.4 }); stars(c, 0.7); }
    },
  },
};
/** The pixel burst on the blow itself, by kind, wished film first (none: the scene's own effect is the blow). */
const BLOW = {
  toss: ['small-explosion', 'cartoon-pow'], knock: ['impact-frame', 'cartoon-pow'], bump: ['hit-spark', 'blunt-hit'],
  shock: ['hit-flash', 'blunt-hit'], singe: ['small-explosion'], freeze: ['hit-flash'], blind: ['hit-flash'],
  stall: null, spin: null, slow: ['hit-flash'], stun: ['crit-hit', 'blunt-hit'],
};
/** Every kind a mode may ask for (aliases included). */
export const HIT_KINDS = [...Object.keys(SCENES), ...Object.keys(ALIAS)];
/** The films the scenes above play (pixelAt / statusOn wish lists; hit-react.test.js keeps this in step). */
export const SCENE_FILMS = [['heavy-landing', 'poof'], 'electrified', 'burning', 'poof', 'freeze', ['ice-shatter', 'poof'], 'smoke-bomb'];
/**
 * Every film a hit can show (the blows and the scenes; of each wish list the one we have): a mode bakes them in
 * its lobby (pixel-fx.js warmPixelFxSoon), else the first hit of each kind bakes its film on the spot (a big blast
 * held the race up to ~0.6 s, measured 2026-12-08).
 */
export function hitFilmIds() {
  const lists = [...Object.values(BLOW).filter(Boolean), ...SCENE_FILMS];
  return [...new Set(lists.map(l => pick(...[].concat(l))).filter(Boolean))];
}

/** Which side of `m` the blow came from: +1 = from its right (it is shoved to its left, +z), -1 = its left. */
function sideOf(m, h, by) {
  if (!by || !by.g || by === m) return 0;
  const dx = by.g.position.x - m.g.position.x, dz = by.g.position.z - m.g.position.z;
  return dx * Math.sin(h) + dz * Math.cos(h) > 0 ? -1 : 1;
}

/**
 * `model` is hit: play the scene of hit kind `kind` on it (and on its mount when it rides one).
 * o: { by (the model that hit: which side a bump comes from), element (kim moc thuy hoa tho: hỏa adds soot to a
 * blast or a burn), sec (the mode's hit time, default 0.9), fx (the mode's effects: { smoke, shards, skid }),
 * soot / feathers / wet / impact (extras: a blast's sooty face, feathers in the hair, dripping, a blocky blast at
 * the head), sound (false = quiet; else `hit_<kind>` is played), blowScale (the blast's size, 1 = 2.2 m: a chase camera
 * right behind the victim wants it smaller, or it hides the road), bare (no scene props round the body: an ice box,
 * a cage, a cloud: the victim's own chase camera must see through; the pose and the blast stay) }. Returns the scene (or null).
 */
export function hitReaction(model, kind, o = {}) {
  if (!model || !model.g) return null;
  const body = model._mount || model, rider = model.look ? model : null;
  const S = SCENES[ALIAS[kind] || kind] || SCENES.spin;
  const calm = !!Settings.get('reduceMotion');
  const len = Math.max(0.35, Math.min(MAX_SEC, o.sec || 0.9));
  const x = { ...o };
  if (o.element === 'hoa' && (kind === 'toss' || kind === 'burn' || kind === 'singe')) x.soot = true;
  if (kind === 'burn') x.soot = true;
  const c = {
    rider, body, x, len, calm, fx: o.fx || FALLBACK_FX, props: [],
    side: sideOf(model, headingOf(body), o.by) || (Math.random() < 0.5 ? 1 : -1), dir: Math.random() < 0.5 ? 1 : -1,
  };
  const stop = (HITSTOP_MS[S.stop] || 0) / 1000;
  if (o.sound !== false) Sound.at(`hit_${kind === 'singe' ? 'burn' : kind}`, body.g.position.x, body.g.position.z, { gain: o.gain || 0.9 }); // the shared names: singe = a light burn
  const head = headWorld(c);
  if (o.impact) fxImpact(head.x, head.y - 0.4, head.z, { size: 1.6, big: true });
  const blow = BLOW[ALIAS[kind] || kind];
  if (blow) pixelAt(c, blow, { up: Math.max(0.3, (topY(c) - groundOf(body)) * 0.35), w: 2.2 * (o.blowScale || 1) });
  if (o.feathers) featherPuff(head.x, head.y + 0.2, head.z, calm ? 4 : 9);
  if (o.wet) drips(head.x, head.y, head.z, 8, 0x7cc4f0);
  return makeScene({
    name: `hit-${kind}`, victim: model, x: model.g.position.x, z: model.g.position.z, total: len + stop,
    opts: { quiet: true, words: false },
    step(s, t) {
      if ((model._mount || model) !== body) return false; // got off (or onto) a mount meanwhile
      if (!c.props.length && !c.propsMade) { c.propsMade = true; c.props = x.bare ? [] : (S.props(c) || []).filter(Boolean); }
      if (t < stop) {
        // hit-stop: the pair holds, squashed, the rider's arms jolted out
        poseBody(c, { sq: 0.22 });
        poseRider(c, { out: [1.2, 1.2], arms: [1.4, 1.4], sq: 0.12 });
        return true;
      }
      const tt = t - stop;
      S.step(c, tt / len, tt, calm ? 0.35 : 1);
      return true;
    },
    end() { for (const p of c.props) if (p.parent) p.parent.remove(p); c.props.length = 0; },
  });
}
