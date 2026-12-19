/**
 * Thú Hoang's body: the wild Linh Thú itself, its own model (the duel's Linh Thú, species-spirit) `k` times bigger (the server's
 * size for the crowd: shared/wild-beast sizeOf), on a wild aura (a pulsing ring of its element's colour). ./fight.js drives it:
 *   buildRig(species, k)  → rig { root, hit(k), land(at), startDefeat(), defeat, dispose() }
 *   poseRig(rig, st, dt)  its own walk pose (AnimalAI.pose), the wind-up (rears back), the blow (lunges), down (Sơ Hở: tips over),
 *                         roar (rears up), dizzy (sways); true on a footfall
 *   partWorld             points on it (chest, head, foot) for the effects
 *   rig.land(at)          its blow is its own skill: the skill-fx recipe of its ult (kit.ult, Kho Chiêu) towards `at`
 *   startDefeat / defeatDone  it slumps down, glows and fades into sparks (caught by the zoo, not broken)
 * One model, one aura mesh: a few dozen draw calls, as one Linh Thú at riding size.
 * It can be tinted (rig.tint: the rage's new colour, the stun's glow, the gather's red pulse) on materials cloned once for it, so the
 * beasts that share its colours stay as they are; the clones keep the lantern's shader hooks.
 * Axes: the zoo's animal faces +x (shared/util headingTo), so root.rotation.y = -(the direction's angle in the x–z plane);
 * its length is x, its sides z; a nod (rear up / lunge down) turns about z, a sideways lean about x.
 * Its body turns about the middle of its own box (the `body` pivot), never its feet, and is held off the ground after each pose
 * (a flier keeps its hover; `groundClamp`).
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { AnimalAI } from '../ai.js';
import { animalModel } from '../mounts.js';
import { playSkillFx } from '../skill-fx/index.js';
import { skillSound } from '../skill-fx/skill-fx-rules.js';
import { Sound } from '../../audio/sound.js';
import { fxSparks } from '../fx.js';
import { groundClamp } from './beast-math.js';

/** Its fall onto the stage: so long (s), from so high (m). */
export const ENTER_FALL = 0.75;
const ENTER_HEIGHT = 18;
export const enterY = tt => (tt >= ENTER_FALL ? 0 : ENTER_HEIGHT * (1 - (tt / ENTER_FALL) ** 2));
const LUNGE_SEC = 0.15; // its blow: the strike itself, fast
const clamp01 = v => Math.max(0, Math.min(1, v));
export const HANH_HEX = { kim: 0xf2d16b, moc: 0x6cc24a, thuy: 0x4fb3e8, hoa: 0xf26b3a, tho: 0xc99a5b };
const HANH_FX = { kim: 'metal', moc: 'wood', thuy: 'water', hoa: 'fire', tho: 'rock' };

/** A Linh Thú's own ult (the Kho Chiêu's signature skill): what its blows look like { recipe, element }. */
export function skillOf(species) {
  const card = gameData.creatures[species], id = card && card.kit && card.kit.ult;
  const sig = gameData.skills && gameData.skills.signature, sk = id && sig ? sig[id] : null;
  return sk ? { recipe: sk.vfx, element: sk.element } : { recipe: 'ring', element: HANH_FX[(card && card.element) || 'tho'] || 'rock' };
}

const _tint = new THREE.Color();
/** The model's materials, each cloned once (with its shader hooks) so a tint touches only this beast. */
function ownMats(a) {
  const list = [], seen = new Map();
  if (!a) return list;
  a.g.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material) || !o.material.color || o.material.map) return;
    let c = seen.get(o.material);
    if (!c) {
      const src = o.material;
      c = src.clone(); c.onBeforeCompile = src.onBeforeCompile; c.customProgramCacheKey = src.customProgramCacheKey; c.userData = { ...src.userData };
      seen.set(src, c); list.push({ mat: c, base: src.color.clone() });
    }
    o.material = c;
  });
  return list;
}

function auraRing(color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.12;
  m.castShadow = false; m.receiveShadow = false; m.renderOrder = 2;
  return m;
}

export function buildRig(species, k) {
  const a = animalModel(species, k);
  const root = new THREE.Group(), body = new THREE.Group(), sizer = new THREE.Group();
  root.add(body); body.add(sizer);
  if (a) sizer.add(a.g);
  // its measure, once at rest: length along its facing, height
  const box = a ? new THREE.Box3().setFromObject(a.g) : new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 2, 1));
  const size = box.getSize(new THREE.Vector3());
  const card = gameData.creatures[species] || {}, color = HANH_HEX[card.element] || 0xf26b3a;
  const aura = auraRing(color);
  const reach = Math.max(size.x, size.z) * 0.62, len0 = size.x;
  aura.scale.setScalar(reach);
  root.add(aura);
  const rig = {
    root, body, sizer, a, species, k, h0: size.y, len0, wid0: size.z, gs: 1, h: size.y, len: len0, aura, color, skill: skillOf(species),
    t: 0, hitT: 0, hitK: 0, lungeT: 0, defeat: null, spinY: 0, stride: 0,
    /** The crowd made it bigger: `f` times the size it was built at (the server's size; its body, its measures, not the aura). */
    grow(f) { rig.gs = f; sizer.scale.setScalar(f); rig.h = rig.h0 * f; rig.len = rig.len0 * f; },
    hit(amount) { rig.hitT = 0.35; rig.hitK = Math.max(rig.hitK, amount); },
    land(at) {
      rig.lungeT = LUNGE_SEC;
      const m = partWorld(rig, 'head'), head = { x: m.x, y: m.y, z: m.z }, h = root.rotation.y; // (facing +x turned by -h)
      const to = at && Number.isFinite(at.x) ? { x: at.x, y: 0, z: at.z } : { x: head.x + Math.cos(h) * 4, y: 0, z: head.z - Math.sin(h) * 4 };
      playSkillFx({ recipe: rig.skill.recipe, element: rig.skill.element, from: head, to, tier: 3, size: Math.min(2, 1 + rig.k * 0.25), r: at && at.r ? Math.min(6, at.r) : 3, onHit: el => Sound.play(skillSound(el), { gain: 0.8 }) }); // (the skill's own sound, at the frame its picture lands)
    },
    /** Colour it: `toward` (hex) by `k` 0..1 over its own colours, `glow` (hex) as light of its own by `g` 0..1. */
    tint(toward, k, glow, g) {
      if (!rig.mats) rig.mats = ownMats(a);
      for (const m of rig.mats) {
        m.mat.color.copy(m.base).lerp(_tint.setHex(toward), k);
        if (m.mat.emissive) { m.mat.emissive.setHex(glow); m.mat.emissiveIntensity = g; }
      }
    },
    startDefeat() { rig.defeat = { t: 0 }; },
    dispose() {
      root.removeFromParent();
      aura.geometry.dispose(); aura.material.dispose();
      if (rig.mats) for (const m of rig.mats) m.mat.dispose();
    },
  };
  return rig;
}

/** One frame of its pose (st: { mode, wind, moving, open, rage, modeT }). @returns true on a footfall */
export function poseRig(rig, st, dt) {
  rig.t += dt;
  const a = rig.a, body = rig.body, cy = rig.h0 * rig.gs / 2;
  if (rig.defeat) {
    const d = rig.defeat;
    d.t += dt;
    body.rotation.x = Math.min(1.35, d.t * 1.6);                    // slumps onto its side
    const fade = clamp01((d.t - 1.2) / 1.6);
    const s = 1 - fade * 0.97, sc = Math.max(0.03, s);
    body.scale.setScalar(sc);                                      // and shrinks into the light
    body.position.y = groundClamp(rig, 0, 0, body.rotation.x, sc);
    rig.aura.material.opacity = 0.7 * (1 - fade);
    if (d.t > 1.1 && d.t - dt <= 1.1) { const p = rig.root.position; fxSparks(p.x, rig.h * 0.6, p.z, { count: 30, color: rig.color, speed: 5, up: 6, dur: 1.4, size: 1.6, glow: 1 }); }
    return false;
  }
  const mode = st.mode || 'walk', vel = st.moving || 0;
  // its own legs, wings, tails: the zoo's animal pose, as a mount's (still for stuck, sit, down)
  let gy = 0;
  if (a) {
    a.vel = ['stuck', 'sit', 'down', 'dizzy'].includes(mode) ? 0 : vel;
    a.state = 'called'; a.heading = 0;
    a.lie = mode === 'sit' || mode === 'down' ? Math.min(1, (a.lie || 0) + dt * 2) : Math.max(0, (a.lie || 0) - dt * 2);
    AnimalAI.pose(a, dt, rig.t);
    // the pose's own height (a flier's hover, a stride's bob) is kept; the body turns about its middle, which `body` carries
    gy = Math.max(0, a.g.position.y) * rig.gs;
    if (mode === 'down') gy *= 1 - Math.min(1, st.modeT * 3);       // a flier comes down to the stage when it falls (Sơ Hở)
    a.g.position.set(0, -rig.h0 / 2, 0); a.g.rotation.y = 0; // (the sizer scales it)
  }
  // the moves on top: rear back while winding up, lunge with the blow, sway when dizzy or stuck, rear up for the roar
  // (its nose is +x: pitch > 0 = nose up, about z; roll about x = leaning to a side; fwd along +x)
  let pitch = 0, roll = 0, fwd = 0, lift = 0;
  if (mode === 'windup') { pitch = 0.32 * st.wind; fwd = -0.6 * st.wind; }
  if (rig.lungeT > 0) { rig.lungeT -= dt; const q = clamp01(rig.lungeT / LUNGE_SEC); pitch -= 0.28 * Math.sin(q * Math.PI); fwd += 1.2 * Math.sin(q * Math.PI); }
  if (mode === 'dizzy' || mode === 'stuck') roll = Math.sin(rig.t * 5) * 0.12;
  if (mode === 'roar') { pitch = 0.4 * Math.min(1, st.modeT * 3); lift = 0.3; }
  if (mode === 'gather') { pitch = 0.42 * Math.min(1, st.modeT * 2); lift = 0.4; roll = Math.sin(rig.t * 26) * 0.035; } // (it rears up and trembles, gathering power)
  if (mode === 'flee') pitch = -0.08;
  if (mode === 'down') roll = Math.min(1.2, st.modeT * 2);
  if (rig.hitT > 0) { rig.hitT -= dt; roll += Math.sin(rig.t * 40) * 0.05 * rig.hitK; if (rig.hitT <= 0) rig.hitK = 0; }
  const e = 1 - Math.exp(-12 * dt);
  body.rotation.z += (pitch - body.rotation.z) * e;
  body.rotation.x += (roll - body.rotation.x) * e;
  body.position.x += (fwd - body.position.x) * e;
  rig.lift = (rig.lift || 0) + (lift - (rig.lift || 0)) * e;
  body.position.y = groundClamp(rig, cy + gy + rig.lift, body.rotation.z, body.rotation.x);
  // the wild aura breathes; redder and faster in a rage, bright when it is open (Sơ hở)
  const beat = 0.5 + 0.5 * Math.sin(rig.t * (3 + 3 * (st.rage || 0)));
  rig.aura.material.opacity = (st.open ? 0.8 : 0.4) + 0.25 * beat;
  rig.aura.scale.setScalar(Math.max(rig.len * 0.62, 1.5) * (1 + 0.06 * beat));
  // a footfall: every so far it walks
  rig.stride += vel * dt;
  if (rig.stride > Math.max(1.2, rig.len * 0.35)) { rig.stride = 0; return true; }
  return false;
}

const local = new THREE.Vector3();
function toWorld(rig, x, y, z, out) {
  local.set(x, y, z);
  rig.body.updateWorldMatrix(true, false);
  return out.copy(local).applyMatrix4(rig.body.matrixWorld);
}
/** A point on it in the world: 'chest' (where blows land), 'head', 'foot'. */
export function partWorld(rig, part, out = new THREE.Vector3()) {
  // (local to `body`, whose origin is the middle of its box: x forward, y up, z sideways, in its own unscaled size × growth)
  const L = rig.len, H = rig.h, mid = H / 2;
  if (part === 'head') return toWorld(rig, L * 0.42, H * 0.85 - mid, 0, out);
  if (part === 'foot') return toWorld(rig, L * 0.2, -mid, (Math.floor(rig.t * 2) % 2 ? 1 : -1) * L * 0.18 * 0.5, out);
  return toWorld(rig, L * 0.15, H * 0.55 - mid, 0, out);
}
export const defeatDone = rig => !!rig.defeat && rig.defeat.t > 3.2;
