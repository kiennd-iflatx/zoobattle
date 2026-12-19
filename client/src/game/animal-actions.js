/**
 * Animal actions — Feeding, petting, the info card, the shop stall and the bag, and how
 * animals react to the local player's friendship with their species.
 */
import { whileFrame, onFrame } from './frame-hooks.js';
import { AnimalAI } from './ai.js';
import { beginStrokes } from './pet-strokes.js';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../network.js';
import { Registry } from '../engine/registry.js';
import { B, grp, kit } from '../engine/kit.js';
import { C, SIM_SPEED } from './config.js';
import { addVendor } from './builders.js';
import { dist, headingTo, toWorld } from './util.js';
import { getWorld, getEngine } from './state.js';
import { app, } from './player.js';
import { Profile, Selection } from './profile-state.js';
import { drawIconText } from '../ui/icons.js';
import { Sound } from '../audio/sound.js';
import { fxSparks } from './fx.js';

import { t as tt } from '../i18n.js';
const INTERACT_RANGE = 7;
 // reachable over a pen's fence (the server checks the same ranges.interact from the pen)
const { milestones: FR_AT } = gameData.friendship;

let _panels = { openCard: () => {}, openShop: () => {}, toggleBag: () => {} };
let _shop = null; // a screen's own shop (Sở Thú's food stall) in place of the old game's, which the bare home does not carry
export function onShop(fn) { _shop = fn; }

/* ── Target override for floating icon clicks ────────────────── */
let _targetAnimal = null, _targetReach = 0;
/**
 * Set a specific animal as the target for the next action (one-shot). `reach`: how far it may be (metres),
 * when more than the action's own range: food bought on the spot is fed wherever the server just agreed the
 * player stands near its pen (ui/animal-icons.js), even with the animal at the far side of a big pen.
 */
export function setTargetAnimal(an, reach = 0) { _targetAnimal = an; _targetReach = reach; }
export function clearTargetAnimal() { _targetAnimal = null; _targetReach = 0; }

export function nearestAnimal(a, maxD = INTERACT_RANGE) {
  if (_targetAnimal) {
    const t = _targetAnimal;
    const p = a.g.position;
    const d = dist(t.g.position.x, t.g.position.z, p.x, p.z);
    if (d < Math.max(maxD, _targetReach) && !t.isPet && gameData.species[t.type]) return t;
  }
  const world = getWorld();
  const p = a.g.position;
  let best = null, bestD = maxD;
  for (const an of world.animals) {
    if (an.isPet || !gameData.species[an.type]) continue;
    const d = dist(an.g.position.x, an.g.position.z, p.x, p.z);
    if (d < bestD) { bestD = d; best = an; }
  }
  return best;
}

const speciesName = id => gameData.species[id].name;



Registry.defineArmPose('feed', (t, a) => 1.1 + Math.sin(t * 4 + a.ph) * 0.15);

let _lastFedFood = 'apple';
/** Get the food item ID used in the last feed action. */
export function lastFedFood() { return _lastFedFood; }

/**
 * Who a press near animals reaches (petting): the nearest animal really beside me (2.5 m), or one within 5 m behind the
 * fence I stand at (1.5 m); once shown it holds a little further (3.2 m / 2 m), so the button does not flicker. Anyone
 * farther off is not offered. `_reachM` is how far that reach is (the animal, or the fence): player.js context() sets
 * it (the action's `near`) against a crop, an object or a seat she stands at, and the nearer thing wins. A press is
 * never refused for distance: the animal comes to her.
 */
const FAR_FENCE_M = 5;
let _engaged = false, _reachM = Infinity;
export function reachAnimal(a) {
  const world = getWorld(), p = a.g.position;
  if (!world) return null;
  const close = _engaged ? 3.2 : 2.5, fence = _engaged ? 2 : 1.5; // an animal beside me, or one within 5 m behind the fence I stand at
  let best = null, bs = Infinity, reach = Infinity;
  for (const an of world.animals) {
    if (an.isPet || !an.g || !an.g.visible || !gameData.species[an.type]) continue; // (a yard beast of a zoo species is petted like the home's own)
    const d = dist(an.g.position.x, an.g.position.z, p.x, p.z), sp = an.sp;
    const out = sp ? Math.hypot(Math.max(sp.x1 - p.x, 0, p.x - sp.x2), Math.max(sp.z1 - p.z, 0, p.z - sp.z2)) : 0;
    const r = d < close ? d : (out > 0 && out < fence && d < FAR_FENCE_M) ? out : Infinity;
    const score = d < close ? d : r + 1000; // one that is really close comes before a pen's animal
    if (r < Infinity && score < bs) { bs = score; best = an; reach = r; }
  }
  _engaged = !!best; _reachM = reach;
  return best;
}
/** The animal comes trotting to Nana (wakes if asleep), then `then` runs: on arrival, or after 2 s wherever it stands. */
function comeThen(an, a, then) {
  AnimalAI.callAnimal(an, 6);
  const t0 = performance.now();
  const stop = onFrame('animalComes', () => {
    if (!an.g || performance.now() - t0 > 2000 || dist(an.g.position.x, an.g.position.z, a.g.position.x, a.g.position.z) < 1.8) { stop(); then(); }
  });
}

// The bag is a Hub tab (I key, profile chip), not a dock action any more

/* ── Photo album capture ──────────────────────────────────────── */
const PHOTO_W = 320, PHOTO_H = 240;
// Screenshots taken at the key press, sent to the album only once the server has accepted
// the photo (game:result op 'photo' with gain > 0): that is the only time it stores one
const pendingShots = new Map(); // species → { imageData, at }
const PENDING_SHOT_MS = 8000;

/** The screen, cropped centered to 4:3 and shrunk to the album size, as a WebP (or JPEG) data URL. */
export function captureScreenshot(canvas) {
  if (!canvas || !canvas.width || !canvas.height) return null;
  const thumb = document.createElement('canvas');
  thumb.width = PHOTO_W; thumb.height = PHOTO_H;
  const target = PHOTO_W / PHOTO_H;
  let sw = canvas.width, sh = canvas.height;
  if (sw / sh > target) sw = Math.round(sh * target); else sh = Math.round(sw / target);
  const sx = Math.round((canvas.width - sw) / 2), sy = Math.round((canvas.height - sh) / 2);
  thumb.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, PHOTO_W, PHOTO_H);
  // WebP is ~30% smaller; a browser that cannot encode it hands back PNG, so fall back to JPEG
  const webp = thumb.toDataURL('image/webp', 0.7);
  return webp.startsWith('data:image/webp') ? webp : thumb.toDataURL('image/jpeg', 0.7);
}

Registry.onBuild('photo', (a, an) => {
  if (!Profile.online || an.isPet || !gameData.species[an.type]) return;
  Network.send(MSG.ANIMAL_PHOTO, { species: an.type });
  if (Profile.guest) return; // guests have no album
  // Right after the next render, while the drawing buffer still holds the picture
  getEngine().afterRender((canvas) => {
    try {
      const imageData = captureScreenshot(canvas);
      if (imageData) pendingShots.set(an.type, { imageData, at: Date.now() });
    } catch (e) { /* a tainted or lost canvas: the photo still counts, only the album misses it */ }
  });
});

Network.on('onGameResult', (r) => {
  if (!r || r.op !== 'photo') return;
  const shot = pendingShots.get(r.species);
  if (!shot) return;
  pendingShots.delete(r.species);
  // Only a photo the server counted (not in cooldown) can go into the album
  if (r.ok && r.gain > 0 && Date.now() - shot.at < PENDING_SHOT_MS) {
    Network.send(MSG.PHOTO_SAVE, { species: r.species, imageData: shot.imageData });
  }
});

/* ── Food particle colors by item ID ─────────────────────────── */
export const FOOD_COLORS = {
  apple: 0xd9433b, carrot: 0xf08c28, fish: 0x5dacde, meat: 0xb5543a,
  bamboo: 0x5ea03c, insect: 0x8a7430, shrimp: 0xea7654, squid: 0xcc6699,
  plankton: 0x70c490, premium_feed: 0xf2c94c,
  corn: 0xf0c93a, wheat: 0xe6b83a, grain: 0xe8d8b4, sunflower: 0xf5c21b, cabbage: 0x7fc055,
  pumpkin: 0xf08c2a, beet: 0x8c2a52, orange: 0xf0962c, lemon: 0xf4d03a,
};

/** Spawn small food bits arcing from player toward an animal. */
function spawnFoodParticles(playerPos, animalPos, animalY, animalScale, foodItem) {
  const scene = getWorld() && getWorld().root;
  if (!scene) return;
  const color = FOOD_COLORS[foodItem] || 0xf2c94c;
  const count = 5 + Math.floor(Math.random() * 4); // 5-8 particles
  const geo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  const mat = kit.toonMat({ color });
  const particles = [];
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(playerPos.x, (playerPos.y || 0) + 1.2, playerPos.z);
    scene.add(mesh);
    // Random spread for each particle
    const spread = 0.4;
    particles.push({
      mesh,
      tx: animalPos.x + (Math.random() - 0.5) * spread,
      tz: animalPos.z + (Math.random() - 0.5) * spread,
      ty: animalY + animalScale * 0.8,
      delay: i * 0.06, // stagger
      t: 0,
      duration: 0.45 + Math.random() * 0.2,
      arcH: 1.2 + Math.random() * 0.8,
      sx: playerPos.x + (Math.random() - 0.5) * 0.3,
      sy: (playerPos.y || 0) + 1.2,
      sz: playerPos.z + (Math.random() - 0.5) * 0.3,
      spin: (Math.random() - 0.5) * 12,
    });
  }
  const startTime = performance.now();
  function animate() {
    const now = performance.now();
    let alive = false;
    for (const p of particles) {
      const elapsed = (now - startTime) / 1000 - p.delay;
      if (elapsed < 0) { alive = true; continue; }
      p.t = Math.min(1, elapsed / p.duration);
      if (p.t < 1) alive = true;
      // Parabolic arc
      const t = p.t;
      const arc = 4 * p.arcH * t * (1 - t); // peaks at t=0.5
      p.mesh.position.x = p.sx + (p.tx - p.sx) * t;
      p.mesh.position.z = p.sz + (p.tz - p.sz) * t;
      p.mesh.position.y = p.sy + (p.ty - p.sy) * t + arc;
      p.mesh.rotation.x += p.spin * 0.016;
      p.mesh.rotation.z += p.spin * 0.012;
      // Shrink near end
      const scale = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      p.mesh.scale.setScalar(scale);
    }
    if (alive) return true;
    for (const p of particles) scene.remove(p.mesh);
    geo.dispose(); mat.dispose();
    return false;
  }
  whileFrame('treatToss', animate);
}

/* ── Reacting to results ──────────────────────────────────────── */

/** Play the reaction on the closest animal of the species. */
export function reactToCare(species, { fed, an: given = null }) {
  const me = app.player;
  const world = getWorld();
  if (!me || !world) return;
  const p = me.g.position;
  let best = given && given.g ? given : null, bestD = best ? -1 : Infinity;
  for (const an of best ? [] : world.animals) {
    if (an.type !== species || an.isPet) continue;
    const d = dist(an.g.position.x, an.g.position.z, p.x, p.z);
    if (d < bestD) { bestD = d; best = an; }
  }
  if (!best) return;
  const canTrick = Profile.friendshipOf(species) >= FR_AT.trick;
  if (canTrick) Registry.emit('tip', 'found', 'trick'); // game/tips.js
  // Durations are real seconds; animal timers run at the simulation's speed
  const secs = s => s * SIM_SPEED;
  best.careQueue = [
    ...(fed ? [['eating', secs(5)]] : []),
    ...(canTrick ? [['trick', secs(2.5)]] : []),
    ['happy', secs(fed ? 10 : 4)],
  ];
  best.timer = 0;
  best.state = 'care';
}

/** Play a pet reaction on the closest animal of the species. */
export function reactToPet(species) {
  const me = app.player;
  const world = getWorld();
  if (!me || !world) return;
  const p = me.g.position;
  let best = null, bestD = Infinity;
  for (const an of world.animals) {
    if (an.type !== species || an.isPet) continue;
    const d = dist(an.g.position.x, an.g.position.z, p.x, p.z);
    if (d < bestD) { bestD = d; best = an; }
  }
  if (!best) return;
  const canTrick = Profile.friendshipOf(species) >= FR_AT.trick;
  if (canTrick) Registry.emit('tip', 'found', 'trick'); // game/tips.js
  const secs = s => s * SIM_SPEED;
  best.careQueue = [
    ...(canTrick ? [['trick', secs(2)]] : []),
    ['happy', secs(4)],
  ];
  best.timer = 0;
  best.state = 'care';
}

/** Show floating reward text above an animal (3D sprite). */
export function showFloatingReward(species, text, an = null) {
  const best = an && an.g ? an : nearestOf(species);
  if (best) floatOver(best, text);
}

/** The animal of `species` nearest to me (not a companion), or null: where a feed's coins spring from. */
export function nearestOf(species) {
  const me = app.player;
  const world = getWorld();
  if (!me || !world) return null;
  const p = me.g.position;
  let best = null, bestD = Infinity;
  for (const an of world.animals) {
    if (an.type !== species || an.isPet) continue;
    const d = dist(an.g.position.x, an.g.position.z, p.x, p.z);
    if (d < bestD) { bestD = d; best = an; }
  }
  return best;
}

/** Text in pixel icons rising and fading above one animal (≤ 1.5 s). */
export function floatOver(best, text) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = "800 36px Nunito, 'Segoe UI', sans-serif";
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#333'; ctx.lineWidth = 3;
  drawIconText(ctx, text, 128, 32, 3);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.5, 0.625, 1);
  const ap = best.g.position;
  sprite.position.set(ap.x, ap.y + best.s * 2.5, ap.z);
  const scene = best.g.parent;
  if (scene) scene.add(sprite);
  const startY = sprite.position.y;
  const startTime = performance.now();
  const duration = 1500;
  function animate() {
    const elapsed = performance.now() - startTime;
    const t = Math.min(1, elapsed / duration);
    sprite.position.y = startY + t * 1.5;
    mat.opacity = 1 - t * t;
    if (t < 1) return true;
    if (scene) scene.remove(sprite); mat.dispose(); tex.dispose();
    return false;
  }
  whileFrame('floatWord', animate);
}


// In-world petting action (no popup)
Registry.defineArmPose('pet_animal', (t, a) => 1.3 + Math.sin(t * 6 + a.ph) * 0.2);

Registry.defineAction({
  id: 'pet_animal', label: a => { const an = reachAnimal(a); return an ? tt('play.vuotVe', { p0: speciesName(an.type).toLowerCase() }) : tt('play.vuotVe2'); },
  prompt: a => Profile.online && !!reachAnimal(a), priority: 11,
  near: a => (reachAnimal(a) ? _reachM : Infinity), // Space pets it unless something she stands nearer to has its own press (player.js context)
  act: 'pet_animal', duration: 1.2, overlay: true,
  available: a => Profile.online && !!reachAnimal(a),
  face: a => { const an = reachAnimal(a); return an ? headingTo(an.g.position.x - a.g.position.x, an.g.position.z - a.g.position.z) : a.heading; },
  onStart(a) {
    const an = reachAnimal(a);
    // "càng bấm càng có tiền": the stroke game (game/pet-strokes.js), unchanged; it starts once the animal has come.
    // A yard beast (the home's won animals) only answers: hearts, its call, a bounce; no stroke game, no coins
    if (an) comeThen(an, a, () => (an.isSpirit ? reactSpirit(an, a) : beginStrokes(an)));
  }
});

/* ── Your own companion: feed and pet it ──────────────────────── */
// Opened from the companion's menu (ui/animal-icons.js: tap it, or F), never from Space, so
// the pet that always walks beside you does not take Space from benches, stalls and pens.
/** How far from the companion's centre the player stands to feed or pet it. */
const standOff = pet => Math.max(0.9, pet.r + 0.55);

/** The local player's companion, when it is out in the world. */
export function myCompanion(a = app.player) {
  const pet = a && a._pet;
  return pet && pet.g && pet.g.visible && gameData.species[pet.type] ? pet : null;
}
const faceCompanion = a => { const pet = myCompanion(a); return pet ? headingTo(pet.g.position.x - a.g.position.x, pet.g.position.z - a.g.position.z) : a.heading; };
/** Bag slot the companion would be fed from: the food picked in the bag, else the best for its species. */
export function companionFoodSlot(species) {
  return Selection.foodItem() ? Selection.slot : Profile.bestFoodSlot(species);
}

/**
 * Walk up to the companion (off a bench first), then play `care` standing still and facing it:
 * the face is taken when the walk ends, where the pet actually is. Moving cancels the walk.
 */
function careForCompanion(a, api, care) { careFor(a, api, myCompanion(a), care); }
/** careForCompanion for any animal `pet` (a Linh Thú too). */
function careFor(a, api, pet, care) {
  if (!pet) return;
  const route = [];
  if (a.state === 'sit' && a.seat) { const seat = a.seat; api.leaveSeat(a); route.push({ x: seat.ax, z: seat.az }); }
  const from = route.length ? route[0] : a.g.position, pp = pet.g.position;
  const d = dist(from.x, from.z, pp.x, pp.z), want = standOff(pet);
  if (d > want + 0.15) { const k = want / d; route.push({ x: pp.x + (from.x - pp.x) * k, z: pp.z + (from.z - pp.z) * k }); }
  const start = () => { a.busy = null; api.begin(a, care); };
  if (!route.length) return start();
  a.busy = { route, cancelOnMove: true, then: start };
}

Registry.defineAction({
  id: 'feed_companion', label: tt('play.choThuDongHanh'),
  // Walking hand in hand / on a piggyback the body is taken (player.js linkAllows)
  whileLinked: false, whileSitting: true,
  available: a => Profile.online && !!myCompanion(a) && companionFoodSlot(myCompanion(a).type) >= 0,
  run(a, api) {
    const slot = companionFoodSlot(myCompanion(a).type); // picked now: the menu's food choice lasts only this call
    careForCompanion(a, api, {
      act: 'feed', duration: 1.4, face: faceCompanion,
      onStart(me) {
        const pet = myCompanion(me), entry = Profile.state && Profile.state.inventory[slot];
        if (!pet || !entry || !gameData.items[entry.item].food) return;
        spawnFoodParticles(me.g.position, pet.g.position, pet.g.position.y, pet.s, entry.item);
        Network.send(MSG.COMPANION_FEED, { slot });
      }
    });
  }
});

Registry.defineAction({
  id: 'pet_companion', label: tt('play.vuotVeThuDong'),
  whileLinked: false, whileSitting: true,
  available: a => Profile.online && !!myCompanion(a),
  run(a, api) {
    careForCompanion(a, api, {
      act: 'pet_animal', duration: 1.2, face: faceCompanion,
      onStart() { Network.send(MSG.COMPANION_PET, {}); }
    });
  }
});

/* ── Linh Thú: a pat (a team's member behind its owner, or one roaming its owner's world) ── */
// Opened from its menu (ui/animal-icons.js), like the companion: the player walks up, pats, it bounces
let _spirit = null;
const spiritHere = () => (_spirit && _spirit.g && _spirit.g.visible && getWorld() && getWorld().animals.includes(_spirit) ? _spirit : null);
const faceSpirit = a => { const s = spiritHere(); return s ? headingTo(s.g.position.x - a.g.position.x, s.g.position.z - a.g.position.z) : a.heading; };
Registry.defineAction({
  id: 'pet_spirit', label: tt('play.vuotVeLinhThu'),
  whileLinked: false, whileSitting: true,
  available: () => Profile.online && !!spiritHere(),
  run(a, api) {
    careFor(a, api, spiritHere(), {
      act: 'pet_animal', duration: 1.2, face: faceSpirit,
      onStart(me) {
        const s = spiritHere();
        if (!s) return;
        reactSpirit(s, me);
        // Someone else's Linh Thú: the server tells the room (everyone sees it bounce) and its owner, and pays both
        const own = s.owner && s.owner !== me ? s.owner : null;
        if (own && own.remoteId != null) Network.send(MSG.SPIRIT, { op: 'pat', agentId: own.remoteId, id: s.type });
        else if (!own && s.homeSpirit) Network.send(MSG.SPIRIT, { op: 'pat', home: true, id: s.type });
      },
    });
  },
});
/** It turns to the one who patted it, bounces with joy and calls out; a team member then follows its owner again. */
function reactSpirit(an, me) {
  const secs = s => s * SIM_SPEED;
  an.careQueue = [['happy', secs(2.5)]];
  an.careAt = { x: me.g.position.x, z: me.g.position.z };
  an.careHold = performance.now() / 1000 + 1.8; // a team member stays for its bounce even while its owner walks on
  an.timer = 0;
  if (!an.petSlot) an.state = 'care';
  floatOver(an, '❤️ ✨');
  const p = an.g.position;
  fxSparks(p.x, p.y + (an.tagTop || 1.2) * an.s * 0.8, p.z, { count: 10, color: 0xffd23f, glow: 1 });
  Sound.animalAt(an.type, p.x, p.z);
}

/** The companion's answer to food or a pat: it stops beside you, eats / bounces, then follows again. */
export function reactCompanion({ fed, favorite }) {
  const pet = myCompanion();
  if (!pet) return;
  const secs = s => s * SIM_SPEED;
  pet.careQueue = [
    ...(fed ? [['eating', secs(2.5)]] : []),
    ...(favorite || !fed ? [['trick', secs(fed ? 2 : 1.6)]] : []),
    ['happy', secs(fed ? 3 : 2)],
  ];
  pet.timer = 0;
  floatOver(pet, fed && favorite ? '😍 ✨' : '❤️');
}

/**
 * How friendship changes an animal's next choice, for the local player only.
 * @returns {'flee'|'approach'|null}
 */
export function socialIntent(animal) {
  if (!Profile.online || animal.isPet || animal.isSpirit) return null; // Linh Thú have no friendship: they neither flee nor crowd round
  const me = app.player;
  if (!me) return null;
  const d = dist(animal.g.position.x, animal.g.position.z, me.g.position.x, me.g.position.z);
  const friendship = Profile.friendshipOf(animal.type);
  if (friendship < FR_AT.calm && d < 6) return 'flee';
  if (friendship >= FR_AT.approach && d < 14) return 'approach';
  return null;
}

export const playerPosition = () => (app.player ? app.player.g.position : null);

/* ── Shop stall ───────────────────────────────────────────────── */

Registry.defineInteraction({
  id: 'zoo_shop', label: tt('play.moCuaHang'), range: 3.2, duration: 0.2, npc: false, mounted: true,
  canUse: () => true,
  onDone(a) {
    if (!a.controlled) return;
    if (Profile.online) (_shop || _panels.openShop)();
  }
});

Registry.defineProp({
  id: 'shop_stall', cat: 'prop', name: tt('play.cuaHangZoo'), size: [4, 3], color: '#e8a33d', hint: tt('play.cuaHangBanThuc'),
  build(ctx, x, z, yaw) {
    const g = grp(x, ctx.y, z, yaw, 1), body = 0xe8a33d;
    // Open booth: back room, side posts, low front wall and a header, so the seller shows through.
    B(4.2, 2.4, 1.2, body, 0, 0, -1.0, g);
    B(3.6, 1.3, 0.04, 0x5b3a22, 0, 0.95, -0.38, g);
    [-1.95, 1.95].forEach(px => B(0.3, 2.4, 1.2, body, px, 0, 0.2, g));
    B(4.2, 0.95, 0.2, body, 0, 0, 0.8, g);
    B(4.2, 0.35, 0.2, body, 0, 2.05, 0.8, g);
    B(4.4, 0.22, 3.4, 0xc8652f, 0, 2.4, 0, g);
    B(4.4, 0.14, 0.7, 0xece4d2, 0, 0.95, 1.12, g);
    // Shelf of goods behind the seller
    B(3.4, 0.08, 0.3, C.WOOD, 0, 1.55, -0.24, g);
    [[-1.2, 0xd8483c], [-0.6, 0x7fb8d9], [0, 0xf2c335], [0.6, 0x4fa634], [1.2, 0xf28dbb]].forEach(([px, c]) => B(0.26, 0.3, 0.22, c, px, 1.63, -0.24, g));
    B(3.6, 0.8, 0.14, kit.signMats(tt('play.cuaHangZoo2'), { w: 420, h: 96, size: 44, bg: '#c8652f', fg: '#ffffff', border: '#8a4420', face: C.WOOD }), 0, 2.62, 0.75, g);
    [[-1.4, 0xd8483c], [-0.7, 0xf2c335], [0.7, 0x4fa634], [1.4, 0x7fb8d9]].forEach(([px, c]) => B(0.3, 0.3, 0.3, c, px, 1.08, 1.12, g));
    const pt = toWorld(x, z, yaw, 0, 2.3);
    const point = ctx.world.addPoint('zoo_shop', Object.assign(pt, { face: headingTo(-Math.sin(yaw), -Math.cos(yaw)) }));
    // Close behind the counter, like a kiosk's: the top-down camera sees in under the roof
    addVendor(ctx.world, x, ctx.y, z, yaw, 0.42, [point]);
    ctx.block({ x, z, r: 2.1 });
  }
});
