/**
 * Coin juice: coins you earn spring out of where they came from, bounce on the ground, then fly into the HUD
 * coin counter, which rolls up a tick at a time (ui/coin-counter.js). One module for every reward of the game:
 * ui/sfx-text.js rewardPop calls it for each reward with coins, other moments call coinBurst directly, through
 * the dependency-free game/coin-burst.js (this module registers itself there when multiplayer.js loads it).
 *
 *   coinBurst(source, amount, { jackpot })   source: a model (anything with g.position: the coins spring from
 *                                            its middle), a world point { x, y, z }, a DOM element (a claim
 *                                            button, a result card: pixel coins from its middle), null = the
 *                                            screen middle
 *   CoinJuice.update(dt)                     every frame (multiplayer.js, next to updateFx)
 *   CoinJuice.reset()                        leaving the room: everything goes, held coins count at once
 *
 * The look (art-style §5): flat 8-sided toon coins, sun gold with a darker rim and a raised square, all of them
 * ONE InstancedMesh on world.dynamicRoot (one draw call, CAP coins at most: a burst past it draws fewer, the
 * amount never changes). Out of the world they become 12×12 pixel coins on one 2D canvas over the HUD, which
 * is cleared and hidden when nothing flies. A burst lasts ≤ 1.5 s. Size: coin-juice-rules.js burstOf (log scale);
 * a big one rings the ground, sparkles round the counter, and a huge one (or a jackpot) rains gold from the top
 * of the screen. Low quality draws fewer coins; "Giảm chuyển động" (Settings reduceMotion) sends one coin
 * straight to the counter, no physics, no rain. Night: the coins only glow a little (emissive), no light.
 */
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { kit } from '../engine/kit.js';
import { getWorld, getEngine } from './state.js';
import { Settings } from './settings.js';
import { Sound } from '../audio/sound.js';
import { CoinCounter } from '../ui/coin-counter.js';
import { drawPixelIcon } from '../ui/icons.js';
import { fxRing, fxPuffs } from './fx.js';
import { burstOf, sharesOf, flightOf, RAIN } from './coin-juice-rules.js';
import { setCoinBurst } from './coin-burst.js';

import { t as tt } from '../i18n.js';
const CAP = 192;            // coins in the world at once (the InstancedMesh size)
const GRAVITY = 20;         // m/s²
const BOUNCE = -0.4;        // vertical speed kept on a bounce
const MAX_BOUNCES = 2;
const SPRITE_PX = 20;       // a flying coin on the 2D layer (CSS px), the 12×12 icon scaled
const SPRITE_MAX = 64;      // sprites at once on the 2D layer
const FROM_BODY_M = 1.1;
const STASH_TTL = 14;       // s: a stash nobody collected goes away (a session lasts 12 s at most, rewards.petStroke.maxSec)
const STASH_CAP = { high: 90, medium: 60, low: 28 };    // a model's coins spring from this high (its middle)

const calm = () => !!Settings.get('reduceMotion');
const lowQuality = () => Settings.get('quality') === 'low';

/* ── 3D: the coin mesh ─────────────────────────────────────────── */
let mesh = null, geo = null, mat = null;
const coins = [];           // live 3D coins
const freeSlots = [];
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
const ZERO = new THREE.Vector3(0, 0, 0);
const hidden = new THREE.Matrix4().compose(ZERO, new THREE.Quaternion(), new THREE.Vector3(0, 0, 0));

function coinGeometry() {
  const rim = new THREE.Color(0xe0a800), face = new THREE.Color(0xffd23f), boss = new THREE.Color(0xffe066);
  const paint = (g, pick) => {
    const n = g.attributes.normal, col = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) pick(n.getY(i)).toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const disc = paint(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 8).toNonIndexed(), ny => (Math.abs(ny) > 0.5 ? face : rim));
  const sq = paint(new THREE.BoxGeometry(0.12, 0.09, 0.12).toNonIndexed(), () => boss);
  sq.rotateY(Math.PI / 8);
  return BufferGeometryUtils.mergeGeometries([disc, sq]);
}

function ensureMesh() {
  const w = getWorld();
  if (!w) return null;
  if (mesh && mesh.parent === w.dynamicRoot) return mesh;
  if (mesh && mesh.parent) mesh.parent.remove(mesh);
  if (!mesh) {
    geo = coinGeometry();
    mat = kit.toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x3a2800, emissiveIntensity: 0.35 });
    mesh = new THREE.InstancedMesh(geo, mat, CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; // the coins spread round the source: one cheap draw, never culled wrongly
    mesh.castShadow = false;
    mesh.name = 'coinJuice';
    for (let i = 0; i < CAP; i++) { mesh.setMatrixAt(i, hidden); freeSlots.push(CAP - 1 - i); }
    mesh.count = CAP;
  }
  w.dynamicRoot.add(mesh);
  return mesh;
}

/* ── 2D: the layer over the HUD ────────────────────────────────── */
const layer = document.createElement('canvas');
layer.className = 'coinLayer';
layer.hidden = true;
document.body.append(layer);
const g2 = layer.getContext('2d');
let dpr = 1;
const sprites = [];         // { x0, y0, cx, cy, t, dur, delay, land(), ... }
const coinArt = (() => {    // the pixel coin drawn once at 2 px per icon pixel
  const c = document.createElement('canvas');
  c.width = c.height = 24;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  drawPixelIcon(g, 'coin', 0, 0, 2);
  return c;
})();

function sizeLayer() {
  dpr = Math.min(Settings.qualityProfile().pixelRatio || 1, 2, window.devicePixelRatio || 1); // (the level's own cap: Low draws it at 1)
  const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
  if (layer.width !== w || layer.height !== h) { layer.width = w; layer.height = h; }
}

/** A world point on screen (CSS px), or null when off screen / no camera. */
function toScreen(x, y, z) {
  const eng = getEngine();
  if (!eng || !eng.camera) return null;
  v3.set(x, y, z).project(eng.camera);
  if (v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) return null;
  return { x: (v3.x + 1) / 2 * window.innerWidth, y: (1 - v3.y) / 2 * window.innerHeight };
}

/** One coin flying on the 2D layer from (x, y) into the counter along a curve, faster as it nears. */
function flySprite(x, y, delay, dur, onLand, { bend = 1, size = SPRITE_PX } = {}) {
  if (sprites.length >= SPRITE_MAX) { if (onLand) onLand(); return; }
  const side = Math.random() < 0.5 ? -1 : 1;
  sprites.push({ x0: x, y0: y, t: -delay, dur, onLand, bend: bend * side, size, kind: 'fly' });
  layer.hidden = false;
}

/* ── A burst ───────────────────────────────────────────────────── */
function sourcePoint(source) {
  if (!source) return null;
  if (source.g && source.g.position) {
    const p = source.g.position;
    return { x: p.x, y: p.y + FROM_BODY_M, z: p.z, ground: p.y };
  }
  if (typeof source.x === 'number' && typeof source.z === 'number') {
    const y = typeof source.y === 'number' ? source.y : 0;
    return { x: source.x, y: y + 0.6, z: source.z, ground: y };
  }
  return null;
}

/**
 * Coins for `amount` spring from `source` and fly into the HUD counter (the counter holds them back until they
 * land; `claim` = a CoinCounter.claim taken earlier for the same amount). @returns {string} the burst's size ('s' | 'm' | 'l' | 'xl'), or '' when there was nothing to show
 */
/**
 * At most BURSTS_PER_SEC bursts are drawn in any second: a flood of rewards (many at once, an admin grant, a
 * chain of events) would otherwise pile up hundreds of rings, sounds, stars and rains and stall the page. A burst
 * over the budget shows nothing: its coins count at once (the counter rolls up).
 */
const BURSTS_PER_SEC = 4;
const burstTimes = [];
function burstAllowed(now) {
  while (burstTimes.length && now - burstTimes[0] > 1000) burstTimes.shift();
  if (burstTimes.length >= BURSTS_PER_SEC) return false;
  burstTimes.push(now);
  return true;
}
let rainUntil = 0; // one gold rain at a time

export function coinBurst(source, amount, { jackpot = false, claim = null } = {}) {
  const a = Math.max(0, Math.floor(Number(amount) || 0));
  if (!a) return '';
  if (!burstAllowed(performance.now())) { if (claim) claim.done(); return ''; }
  // coins out of a thing in the world (a toy, a chest, between two players: MSG.REWARD at) are never fewer than 6
  const point = !!source && !source.g && typeof source.x === 'number';
  const plan = burstOf(a, { low: lowQuality(), jackpot, min: point ? (lowQuality() ? 4 : 6) : 0 });
  const handle = claim || CoinCounter.claim(a); // a claim taken earlier (a box: when the server answered)
  const isEl = typeof Element !== 'undefined' && source instanceof Element;
  const src = isEl ? null : sourcePoint(source);
  let at = src ? toScreen(src.x, src.y, src.z) : null;
  if (isEl && source.isConnected) { const r = source.getBoundingClientRect(); if (r.width) at = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  const mid = { x: window.innerWidth / 2, y: window.innerHeight * 0.6 };
  sizeLayer();

  // Calm: one coin, straight in, everything lands with it
  if (calm()) {
    const from = at || mid;
    flySprite(from.x, from.y, 0, 0.4, () => { handle.land(a, 0); handle.done(); }, { bend: 0 });
    Sound.play('coin');
    return plan.tier;
  }

  Sound.play('coin_burst');
  let landed = 0;
  const rainOk = plan.jackpot && performance.now() >= rainUntil;
  if (rainOk) rainUntil = performance.now() + 2500;
  const rain = rainOk ? (lowQuality() ? RAIN.low : RAIN.high) : 0;
  const total = plan.count + rain;
  const shares = sharesOf(a, total);
  let left = total;
  const landOne = (share) => {
    handle.land(share, landed);
    if (landed === 1 && (plan.stars || plan.jackpot)) CoinCounter.sparkle();
    landed++;
    if (--left <= 0) handle.done();
  };
  // Never longer than the effect budget: whatever is still on its way counts after 1.6 s
  setTimeout(() => handle.done(), 1600);

  const m = src ? ensureMesh() : null;
  for (let i = 0; i < plan.count; i++) {
    const share = shares[i];
    const fl = flightOf(i, plan.count, Math.random());
    const slot = m ? freeSlots.pop() : undefined;
    if (slot === undefined) { // no world, or the mesh is full: straight from the source on the 2D layer
      const from = at || mid;
      flySprite(from.x + (Math.random() - 0.5) * 30, from.y + (Math.random() - 0.5) * 20, fl.delay * 0.5, fl.dur, () => landOne(share));
      continue;
    }
    const ang = Math.random() * Math.PI * 2, hs = 1 + Math.random() * 1.5;
    coins.push({
      slot, x: src.x, y: src.y, z: src.z, ground: src.ground,
      vx: Math.cos(ang) * hs, vy: 4 + Math.random() * 2, vz: Math.sin(ang) * hs,
      rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
      wx: (8 + Math.random() * 6) * (Math.random() < 0.5 ? -1 : 1), wy: 6 + Math.random() * 6, wz: 3 * (Math.random() - 0.5),
      bounces: 0, t: 0, leave: fl.delay, dur: fl.dur, onLand: () => landOne(share),
    });
  }
  if (plan.ring && src) fxRing(src.x, src.z, { color: 0xffd23f, from: 0.3, to: 1.9, dur: 0.6, y: src.ground + 0.15 });
  if (rain) goldRain(rain, shares.slice(plan.count), landOne);
  return plan.tier;
}


/* ── The stash: coins knocked out of an animal while it is stroked ──────────────────────
 * drop() springs a few coins out of the source; they scatter, bounce and lie where they fall (a pile on the
 * ground, never counted). collect(amount) sends every coin lying there into the counter, the amount shared
 * among them (the counter holds the amount back until they land); with `keep` < 1 (a slap) only that share of
 * the coins gets there, the rest pop away. discard() drops them with no pay (the server paid nothing). */
const stashCoins = () => coins.filter(c => c.stash && !c.leaving);
const stashCap = () => STASH_CAP[Settings.get('quality')] || STASH_CAP.high;

/** n coins spring out of `source` (a model): spread = how far they scatter (m). @returns {number} how many came out */
function stashDrop(source, n, { spread = 1.6, gold = false } = {}) {
  if (calm() || !(n > 0)) return 0;
  const src = sourcePoint(source), m = src ? ensureMesh() : null;
  if (!m) return 0;
  const room = stashCap() - stashCoins().length;
  const count = Math.min(Math.floor(n), room);
  for (let i = 0; i < count; i++) {
    const slot = freeSlots.pop();
    if (slot === undefined) return i;
    const ang = Math.random() * Math.PI * 2, hs = (gold ? 2.2 : 1.2) + Math.random() * spread;
    coins.push({
      slot, x: src.x, y: src.y + 0.2, z: src.z, ground: src.ground, stash: true, maxBounces: 3,
      vx: Math.cos(ang) * hs, vy: (gold ? 5.5 : 3.8) + Math.random() * 2, vz: Math.sin(ang) * hs,
      rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
      wx: (8 + Math.random() * 6) * (Math.random() < 0.5 ? -1 : 1), wy: 6 + Math.random() * 6, wz: 3 * (Math.random() - 0.5),
      bounces: 0, t: 0, leave: Infinity, dur: 0.4,
    });
  }
  if (count) Sound.play('coin_drop', { gain: gold ? 0.9 : 0.5 });
  return count;
}

/** The stash flies into the counter. @returns {boolean} false when there was nothing on the ground (the caller bursts instead) */
function stashCollect(amount, { keep = 1 } = {}) {
  const a = Math.max(0, Math.floor(Number(amount) || 0));
  const list = stashCoins();
  if (!list.length) return false;
  if (!a) { stashDiscard(); return true; }
  const handle = CoinCounter.claim(a);
  sizeLayer();
  const flying = Math.max(1, Math.round(list.length * Math.max(0, Math.min(1, keep))));
  const shares = sharesOf(a, flying);
  let left = flying, landed = 0;
  const landOne = (share) => {
    handle.land(share, landed);
    if (landed === 0) Sound.play('coin_burst');
    landed++;
    if (--left <= 0) { handle.done(); if (list.length > 6) CoinCounter.sparkle(); }
  };
  setTimeout(() => handle.done(), 2600); // never longer than the effect budget
  // the coins nearest the middle leave first: a stream, not a clump
  list.sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z));
  const stagger = Math.min(0.045, 1.0 / list.length);
  list.forEach((c, i) => {
    c.leaving = true; c.rest = false; c.vy = 0; c.vx = c.vz = 0;
    c.leave = c.t + 0.05 + i * stagger;
    if (i < flying) { const share = shares[i]; c.dur = FLY_SEC_STASH[0] + Math.random() * (FLY_SEC_STASH[1] - FLY_SEC_STASH[0]); c.onLand = () => landOne(share); }
    else c.gone = true;
  });
  return true;
}
function stashDiscard() {
  for (const c of stashCoins()) { c.leaving = true; c.rest = false; c.gone = true; c.leave = c.t + 0.02; }
}
const FLY_SEC_STASH = [0.4, 0.6];

/** Mưa Vàng: coins fall from the top of the screen, then swing into the counter. */
function goldRain(n, shares, landOne) {
  Sound.play('gold_rain');
  const word = document.createElement('b');
  word.className = 'goldRainWord';
  word.textContent = tt('play.muaVang');
  document.body.append(word);
  setTimeout(() => word.remove(), 1500);
  const W = window.innerWidth;
  for (let i = 0; i < n; i++) {
    sprites.push({
      kind: 'rain', x: W * (0.08 + 0.84 * Math.random()), y: -20 - Math.random() * 60, vy: 120 + Math.random() * 160,
      sway: Math.random() * Math.PI * 2, t: -Math.random() * 0.35, fall: 0.45 + Math.random() * 0.35, dur: 0.35 + Math.random() * 0.15,
      onLand: () => landOne(shares[i] || 0), size: SPRITE_PX + 2,
    });
  }
  layer.hidden = false;
}

/* ── Every frame ───────────────────────────────────────────────── */
function step3d(dt) {
  if (!coins.length || !mesh) return;
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.t += dt;
    if (c.stash && c.t > STASH_TTL) { // a session that never ended: the stash goes quietly (the server paid it already)
      mesh.setMatrixAt(c.slot, hidden); freeSlots.push(c.slot); coins.splice(i, 1); continue;
    }
    if (c.gone && c.t >= c.leave) { // a coin that does not make it (a slap): it pops away where it lies
      mesh.setMatrixAt(c.slot, hidden); freeSlots.push(c.slot); coins.splice(i, 1);
      fxPuffs(c.x, c.z, { count: 1, y: c.y, spread: 0.1, rise: 0.6, dur: 0.3 });
      continue;
    }
    if (c.t >= c.leave) { // off to the counter: from here it is a pixel coin on the 2D layer
      const s = toScreen(c.x, c.y, c.z);
      mesh.setMatrixAt(c.slot, hidden);
      freeSlots.push(c.slot);
      coins.splice(i, 1);
      if (s) flySprite(s.x, s.y, 0, c.dur, c.onLand);
      else c.onLand();
      continue;
    }
    if (c.rest) { // lying on the ground (a stash waiting for the end of the petting): flat, still, shining a little
      m4.compose(v3.set(c.x, c.y, c.z), q.setFromEuler(e.set(0, c.ry, 0)), s3.set(1, 1, 1));
      mesh.setMatrixAt(c.slot, m4);
      continue;
    }
    c.vy -= GRAVITY * dt;
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    const floor = c.ground + 0.06;
    if (c.y < floor) {
      c.y = floor;
      if (c.bounces < (c.maxBounces || MAX_BOUNCES)) { c.vy *= BOUNCE; c.vx *= 0.6; c.vz *= 0.6; c.bounces++; } else {
        c.vy = 0; c.vx *= 0.8; c.vz *= 0.8;
        if (c.stash && c.vx * c.vx + c.vz * c.vz < 0.04) { c.rest = true; c.rx = 0; c.rz = 0; c.vx = c.vz = 0; }
      }
    }
    c.rx += c.wx * dt; c.ry += c.wy * dt; c.rz += c.wz * dt;
    // springs out bigger, shrinks a little before it leaves
    const life = c.t / Math.max(0.01, Math.min(c.leave, 0.6));
    const sc = life < 0.12 ? 0.4 + life / 0.12 * 0.6 : 1;
    q.setFromEuler(e.set(c.rx, c.ry, c.rz));
    m4.compose(v3.set(c.x, c.y, c.z), q, s3.set(sc, sc, sc));
    mesh.setMatrixAt(c.slot, m4);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function step2d(dt) {
  if (!sprites.length) { if (!layer.hidden) { g2.clearRect(0, 0, layer.width, layer.height); layer.hidden = true; } return; }
  sizeLayer();
  g2.setTransform(1, 0, 0, 1, 0, 0);
  g2.clearRect(0, 0, layer.width, layer.height);
  g2.setTransform(dpr, 0, 0, dpr, 0, 0);
  g2.imageSmoothingEnabled = false;
  const to = CoinCounter.point();
  for (let i = sprites.length - 1; i >= 0; i--) {
    const s = sprites[i];
    s.t += dt;
    if (s.t < 0) continue;
    let x, y, size = s.size;
    if (s.kind === 'rain' && s.t < s.fall) { // falling, swaying
      s.vy += 600 * dt;
      s.y += s.vy * dt;
      x = s.x + Math.sin(s.sway + s.t * 9) * 6; y = s.y;
    } else {
      if (s.kind === 'rain') { s.kind = 'fly'; s.x0 = s.x + Math.sin(s.sway + s.t * 9) * 6; s.y0 = s.y; s.t = 0; s.bend = Math.random() < 0.5 ? -0.6 : 0.6; }
      const p = Math.min(1, s.t / s.dur), u = p * p; // faster as it nears the counter
      const cx = (s.x0 + to.x) / 2 + (to.y - s.y0) * 0.25 * s.bend, cy = Math.min(s.y0, to.y) - 60 * Math.abs(s.bend || 0.3);
      x = (1 - u) * (1 - u) * s.x0 + 2 * (1 - u) * u * cx + u * u * to.x;
      y = (1 - u) * (1 - u) * s.y0 + 2 * (1 - u) * u * cy + u * u * to.y;
      size = s.size * (1 - 0.35 * u);
      if (p >= 1) { sprites.splice(i, 1); if (s.onLand) s.onLand(); continue; }
    }
    g2.drawImage(coinArt, Math.round(x - size / 2), Math.round(y - size / 2), size, size);
  }
}

setCoinBurst(coinBurst); // every other module asks through game/coin-burst.js

export const CoinJuice = {
  burst: coinBurst,
  update(dt) {
    if (!coins.length && !sprites.length) { if (!layer.hidden) step2d(dt); return; }
    step3d(dt);
    step2d(dt);
  },
  drop: stashDrop,
  collect: stashCollect,
  discard: stashDiscard,
  stashed: () => stashCoins().length,
  busy() { return coins.length > 0 || sprites.length > 0; },
  /** Leaving the room: every coin goes, and what they carried counts at once (the counter drops its claims). */
  reset() {
    for (const c of coins) { if (mesh) mesh.setMatrixAt(c.slot, hidden); freeSlots.push(c.slot); }
    coins.length = 0;
    sprites.length = 0;
    if (mesh) { mesh.instanceMatrix.needsUpdate = true; if (mesh.parent) mesh.parent.remove(mesh); }
    g2.clearRect(0, 0, layer.width, layer.height);
    layer.hidden = true;
    CoinCounter.reset();
  },
};
