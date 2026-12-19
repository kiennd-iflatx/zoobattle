/**
 * World life ("Sức sống thế giới") — makes a player's world feel lived in, for whoever walks in:
 * make-believe tourists (world-life-npc.js), birds and butterflies (world-life-fx.js; the night fireflies are sky-life.js),
 * and now and then a short "bất ổn" moment (a hat blown off, a monkey snatching an ice cream, a slip).
 *
 * The better the owner builds, the livelier it gets: the number of tourists follows the world's
 * richness (world-life-plan.js worldRichness: animals, items, food stalls, seats, floor paths),
 * from nobody in an empty world to ~14 on a rich one (capped by the graphics level, fewer at night
 * and in the rain). Tourists walk the floor-tile paths, look at the animals, take photos, line up
 * at the food stalls, sit on benches and swings, and talk a little (DOM bubbles, no name: never
 * mistaken for players).
 *
 * Client only and cheap: no server message, each client sees its own tourists (like the animals).
 * Tourists never block anyone (no collision for players, move-guard never hears of them), get up
 * for a real player who wants their seat, keep out of pens and tanks, and live near the camera:
 * far off-screen ones are recycled and new ones come in just out of sight.
 *
 * Hooks (player-zoo.js): startWorldLife in initVillage, updateWorldLife in updateVillage,
 * stopWorldLife in leaveVillage. Knobs and lines: game-data playerZoo.life.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { GRID } from './config.js';
import { Registry } from '../engine/registry.js';
import { PersonAI } from './ai.js';
import { getEngine } from './state.js';
import { zooMap } from './map-model.js';
import { Settings } from './settings.js';
import { Ambience } from './ambience.js';
import { Games } from './games.js';
import { toWorld } from './util.js';
import { Sound } from '../audio/sound.js';
import { sfxText } from '../ui/sfx-text.js';
import { Perf } from '../ui/perf-stats.js';
import {
  lifeConfig, worldRichness, touristTarget, lifeBudget, buildLifeGrid, findLifePath,
  canStand, cellIndex, cellCentre, nearestFree, stampCentre, effDims, fillLine,
} from './world-life-plan.js';
import {
  randomTouristLook, makeTourist, stepTourist, chooseJob, pathReady, removeTourist,
  startHat, startSteal, startSlip, setTouristGlow,
} from './world-life-npc.js';
import { dressNpc, undressNpc } from './flair/npc-flair.js';
import { setSwarmSpots } from './sky-life.js';
import { startWildlife, stopWildlife, setWildBudget, setWildAnchors, updateWildlife, wildCounts } from './world-life-fx.js';

import { t as tt, shownName } from '../i18n.js';
const ZOO = gameData.playerZoo;
const KNOBS = lifeConfig(ZOO.life);
const L = KNOBS.lines;
const SPECIES = gameData.species;
const TREES = KNOBS.trees && typeof KNOBS.trees === 'object' && !Array.isArray(KNOBS.trees) ? KNOBS.trees : {};
const FLOWERS = new Set(KNOBS.flowers || []);
const GLOWS = new Set(KNOBS.glow || []);
const THIEVES = new Set(KNOBS.thieves || []);
const SIGHT_CATS = new Set(KNOBS.sightCats || ['util', 'water', 'memorial', 'fun', 'gate', 'aquarium']);
const SEAT_RE = /bench|swing|picnic/;

const TALK_RANGE = 22;     // m from the player: bubbles shown
const WORD_RANGE = 20;     // comic words
const SOUND_RANGE = 14;    // sounds
const MOMENT_RANGE = 16;   // moments only happen where the player can see them
const RECYCLE = 46;        // m from the camera target, off screen: the tourist goes, a new one comes nearer
const PLANS_PER_FRAME = 2;

let S = null;
const _v = new THREE.Vector3();
const rand = (a, b) => a + Math.random() * (b - a);
const randOf = r => (Array.isArray(r) ? rand(r[0], r[1]) : r);

/* ── Bubbles (DOM, a small fixed pool) ─────────────────────────── */
let layer = null;
const pool = [];
function ensureLayer() {
  if (layer || typeof document === 'undefined') return;
  layer = document.createElement('div');
  layer.className = 'lifeBubbles';
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '8', overflow: 'hidden' });
  document.body.append(layer);
  for (let i = 0; i < 3; i++) {
    const wrap = document.createElement('div');
    Object.assign(wrap.style, { position: 'absolute', left: '0', top: '0', width: '0', height: '0', willChange: 'transform' });
    const hold = document.createElement('div');
    Object.assign(hold.style, { position: 'absolute', left: '0', bottom: '0', transform: 'translateX(-50%)' });
    const b = document.createElement('div');
    b.className = 'bubble';
    Object.assign(b.style, { maxWidth: '190px', transformOrigin: '50% 100%' });
    hold.append(b); wrap.append(hold);
    wrap.hidden = true;
    layer.append(wrap);
    pool.push({ wrap, b, text: null });
  }
}
function hideBubbles() { for (const e of pool) { e.wrap.hidden = true; e.text = null; } }

/* ── Lifecycle ────────────────────────────────────────────────── */

let lastArgs = null; // for the dev toggle
/** Start in a world (initVillage). */
export function startWorldLife(world, meta, ctx) {
  stopWorldLife();
  lastArgs = [world, meta, ctx];
  if (!world || !meta || !meta.isWorld) return;
  ensureLayer();
  const quality = Settings.get('quality');
  S = {
    world, meta, app: ctx && ctx.app, quality, budget: lifeBudget(quality, KNOBS), shadows: quality !== 'low',
    tourists: [], planQ: [], grid: null, info: { animals: [], seats: [], seatSet: new Set(), stalls: [], usables: [], sights: [] },
    sig: '', scanT: 0, spawnT: 0.3, momentT: randOf(KNOBS.momentEverySec) * 0.6, momentDue: false, quietT: 0,
    target: 0, richness: null, lastT: 0, first: true, time: performance.now() / 1000,
    center: { x: 0, z: 0 }, talk: [], walkers: [],
    ownerName: shownName(((meta.parcels || [])[0] || {}).ownerName) || '',
  };
  S.env = makeEnv();
  startWildlife(world.dynamicRoot, S.budget, (x, z) => !S || !S.grid || canStand(S.grid, x, z));
  const me = S.app && S.app.player;
  const c = me && me.g ? me.g.position : meta.spawn || { x: 0, z: 0 };
  S.center.x = c.x; S.center.z = c.z;
  scan(true);
  if (import.meta.env && import.meta.env.DEV && typeof window !== 'undefined' && window.__zoo) window.__zoo.life = lifeDev;
}

/** Leaving the world (leaveVillage): nobody and nothing stays behind. */
export function stopWorldLife() {
  if (!S) return;
  for (const t of S.tourists) removeTourist(t);
  S.tourists.length = 0;
  stopWildlife();
  setSwarmSpots('stamps', []);
  hideBubbles();
  S = null;
}

Settings.on(key => {
  if (!S || key !== 'quality') return;
  S.quality = Settings.get('quality');
  S.budget = lifeBudget(S.quality, KNOBS);
  S.shadows = S.quality !== 'low';
  setWildBudget(S.budget);
  S.scanT = 0;
});

/* ── What the world holds ─────────────────────────────────────── */

function allStamps() {
  const out = [];
  for (const p of S.meta.parcels || []) for (const s of p.stamps || []) out.push(s);
  return out;
}

/** Every ~2 s: recount the build (cheap); rebuild the walk grid only when the build changed. */
function scan(force) {
  const { world } = S;
  const stamps = allStamps();
  let h = stamps.length * 31 + (world.playerObst ? world.playerObst.length : 0);
  for (const s of stamps) h = (Math.imul(h, 33) + (s.id | 0) * 7 + s.gx * 131 + s.gz * 17 + Math.round((s.yaw || 0) * 10)) | 0;
  if (force || h !== S.sig) { S.sig = h; rebuild(stamps); }
  S.info.animals = world.animals.filter(a => a.zooAnimalId != null && a.g && a.g.parent);
  S.richness = worldRichness(stamps, S.info.animals.length, ZOO.buildItems, KNOBS);
  S.env.sparse = S.richness.score < 25;
  S.target = touristTarget(S.richness.score, S.quality, { night: Ambience.night, rain: Ambience.weather === 'rain' }, KNOBS);
}

function guessFood(it) {
  const label = String(it.label || '').toLowerCase();
  if (/kem|🍦/.test(label)) return 'icecream';
  if (/nước|💧|uống/.test(label)) return null; // a drink: no item in hand
  return 'hotdog';
}

function rebuild(stamps) {
  const bi = ZOO.buildItems, { W, H } = GRID;
  const floors = [], solid = [];
  const cover = new Uint8Array(W * H); // cells under a placed (non-floor) item: a seat there still stands
  for (const s of stamps) {
    const it = bi[s.tool];
    if (!it) continue;
    if (it.floor) { floors.push(s); continue; }
    // walls, gates, pens and tanks: tourists never walk in (they look from outside)
    if (it.enclose || it.pen || it.cat === 'fence' || it.cat === 'gate' || it.cat === 'aquarium' || it.cat === 'pen') solid.push(s);
    const [ew, eh] = effDims(s.w, s.h, s.yaw);
    for (let dz = 0; dz < eh; dz++) for (let dx = 0; dx < ew; dx++) {
      const x = s.gx + dx, z = s.gz + dz;
      if (x >= 0 && z >= 0 && x < W && z < H) cover[z * W + x] = 1;
    }
  }
  const g = S.grid = buildLifeGrid({ grid: GRID, res: 2, walk: S.world.walk, obstacles: S.world.playerObst, floors, solid, entrance: S.meta.spawn || null, pad: 0.25 });
  const old = S.info;
  const info = { animals: old.animals, seats: [], seatSet: new Set(), stalls: [], usables: [], sights: [] };
  for (const s of stamps) {
    const it = bi[s.tool];
    if (!it || it.floor) continue;
    const c = stampCentre(s, GRID), yaw = s.yaw || 0, ia = it.interact;
    if (ia && ia.fullness) { // a food / drink stall: up to 4 places in line, beside the buying spot
      const slots = [];
      let lastCell = -1;
      for (let k = 0; k < 4; k++) {
        const w = toWorld(c.x, c.z, yaw, 1.05, 1.7 + 0.85 * k);
        let spot = canStand(g, w.x, w.z) ? w : null;
        if (!spot) { const i = nearestFree(g, w.x, w.z, 0.9); if (i >= 0 && i !== lastCell) spot = cellCentre(g, i); }
        if (!spot) break;
        lastCell = cellIndex(g, spot.x, spot.z);
        slots.push(spot);
      }
      if (!slots.length) continue;
      const prev = old.stalls.find(q => q.id === s.id);
      const item = Object.prototype.hasOwnProperty.call(KNOBS.food, s.tool) ? KNOBS.food[s.tool] : guessFood(ia);
      info.stalls.push({ id: s.id, x: c.x, z: c.z, slots, item, queue: prev ? prev.queue : [] });
      continue;
    }
    if (ia && ia.pose) { // something to use with a pose (the altar: pray)
      const w = toWorld(c.x, c.z, yaw, 0, 1.55);
      let spot = canStand(g, w.x, w.z) ? w : null;
      if (!spot) { const i = nearestFree(g, w.x, w.z, 2.4); if (i >= 0) spot = cellCentre(g, i); }
      if (spot) info.usables.push({ id: s.id, x: c.x, z: c.z, spot, act: Registry.armPoses.has(ia.pose) ? ia.pose : 'point', posture: ia.pose === 'pray' ? 'bow' : null, lines: ia.pose === 'pray' ? 'pray' : 'admire' });
      continue;
    }
    if (SIGHT_CATS.has(it.cat) && !SEAT_RE.test(s.tool)) info.sights.push({ x: c.x, z: c.z, tool: s.tool });
  }
  for (const st of old.stalls) if (!info.stalls.some(q => q.queue === st.queue)) st.gone = true;
  for (const list of [S.world.pathSeats, S.world.roundSeats]) for (const q of list || []) {
    const gx = Math.floor((q.x - GRID.ORIGIN_X) / GRID.CELL), gz = Math.floor((q.z - GRID.ORIGIN_Z) / GRID.CELL);
    if (gx >= 0 && gz >= 0 && gx < W && gz < H && cover[gz * W + gx]) { info.seats.push(q); info.seatSet.add(q); }
  }
  S.info = info;
  // wildlife homes: the owner's items and the world's own ground detail
  const trees = [], flowers = [], glow = [];
  const home = s => {
    const tool = s.tool;
    const tree = TREES[tool], fl = FLOWERS.has(tool), gl = GLOWS.has(tool);
    if (tree == null && !fl && !gl) return;
    const c = stampCentre(s, GRID);
    if (tree != null) trees.push({ x: c.x, z: c.z, h: tree });
    if (fl) flowers.push(c);
    if (gl) glow.push(c);
  };
  stamps.forEach(home);
  (zooMap.stamps || []).forEach(home);
  setWildAnchors({ trees, flowers, glow });
  setSwarmSpots('stamps', glow.concat(flowers)); // the night's firefly swarms gather at these (lamps, bushes, flower beds, ponds)
  // the build changed under the walkers: plan their way again
  for (const t of S.tourists) if (t.mode === 'walk' && t.path && t.path.length) S.env.ask(t, t.path[t.path.length - 1]);
}

/* ── Tourists: the shared env their jobs use ───────────────────── */

function myPos() { const me = S && S.app && S.app.player; return me && me.g ? me.g.position : null; }
function nearMe(x, z, r) { const p = myPos(); return !!p && Math.abs(p.x - x) < r && Math.abs(p.z - z) < r && Math.hypot(p.x - x, p.z - z) < r; }
function onScreen(x, y, z) {
  const eng = getEngine();
  if (!eng) return false;
  _v.set(x, y, z).project(eng.camera);
  return _v.z < 1 && Math.abs(_v.x) < 1.15 && _v.y < 1.25 && _v.y > -1.3;
}
const speciesName = sp => { const s = SPECIES[sp]; return s && s.name ? s.name.toLowerCase() : tt('play2.beThu'); };
function speciesFact(sp) {
  const s = SPECIES[sp], list = s && Array.isArray(s.facts) ? s.facts.filter(f => f.length <= 92) : [];
  return list.length ? list[Math.floor(Math.random() * list.length)] : '';
}

function makeEnv() {
  return {
    get grid() { return S.grid; },
    get info() { return S.info; },
    get center() { return S.center; },
    get time() { return S.time; },
    get root() { return S.world.dynamicRoot; },
    get reduceMotion() { return !!Settings.get('reduceMotion'); },
    sparse: false,
    ask(t, to) { t.want = to; if (!S.planQ.includes(t)) S.planQ.push(t); },
    /** A line from the data over the tourist's head (rate-limited, only near the player). */
    say(t, key, sp, force) {
      const now = S.time;
      if (!force && (now < t.talkAt || talkingNow() >= 2)) return;
      const p = t.g.position;
      if (!nearMe(p.x, p.z, TALK_RANGE)) return;
      let text = '';
      if (key === 'fact') { const f = speciesFact(sp); text = f ? fillLine(L.fact, { f }) : ''; if (!text) key = 'look'; }
      if (!text) text = fillLine(L[key], { a: speciesName(sp), o: S.ownerName || tt('play2.chuNha') });
      if (!text) return;
      t.say = { text, until: now + Math.min(6.5, Math.max(2.8, 2.2 + text.length * 0.055)) };
      t.talkAt = now + randOf(KNOBS.talkEverySec);
    },
    /** A comic word (and a sound) over a tourist or an animal the player can see. */
    word(model, text, tone, sound) {
      const p = model.g.position;
      if (!nearMe(p.x, p.z, WORD_RANGE) || !onScreen(p.x, p.y + 1, p.z)) return;
      sfxText(model, text, tone, 2.2 * (model.g.scale.x || 1) + 0.3);
      if (sound) { if (sound.startsWith('animal:')) Sound.animalAt(sound.slice(7), p.x, p.z); else Sound.at(sound, p.x, p.z); }
    },
    sound(t, name) { const p = t.g.position; if (t._on) Sound.at(name, p.x, p.z); }, // positional: loud near, silent past ~30 m
    playerNear(x, z, r) {
      for (const a of S.world.people) { const q = a.g.position; if (Math.abs(q.x - x) < r && Math.abs(q.z - z) < r && Math.hypot(q.x - x, q.z - z) < r) return true; }
      return false;
    },
    isThief: an => THIEVES.has(an.type),
    tryMoment(kind, t, an) {
      if (!S.momentDue || !momentOk(t)) return;
      if (kind === 'steal' && startSteal(t, an, S.env)) momentDone();
    },
  };
}
function talkingNow() {
  let n = 0;
  for (const t of S.tourists) if (t.say && t.say.until > S.time) n++;
  return n;
}

/* ── Population ───────────────────────────────────────────────── */

/** A cell rMin..rMax m from the camera target (floor tiles first), off screen when asked. */
function pickCell(rMin, rMax, offscreen) {
  const g = S.grid, c = S.center;
  if (!g || !g.reachCells.length) return null;
  for (let k = 0; k < 28; k++) {
    const list = g.floorCells.length && k % 3 !== 2 ? g.floorCells : g.reachCells;
    const p = cellCentre(g, list[Math.floor(Math.random() * list.length)]);
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d < rMin || d > rMax) continue;
    if (offscreen && onScreen(p.x, 1, p.z)) continue;
    return p;
  }
  return null;
}

/** A free reachable spot rMin..rMax m from me (dev demo). */
function spotNearMe(rMin, rMax) {
  const me = myPos();
  for (let k = 0; k < 30 && me; k++) {
    const a = Math.random() * Math.PI * 2, d = rand(rMin, rMax);
    const x = me.x + Math.cos(a) * d, z = me.z + Math.sin(a) * d;
    if (canStand(S.grid, x, z) && onScreen(x, 1, z)) return { x, z };
  }
  return null;
}

function addTourist(look, spot, fadeIn, leader = null) {
  const t = makeTourist(look, spot.x + rand(-0.25, 0.25), spot.z + rand(-0.25, 0.25), S.shadows);
  t.life = rand(90, 220);
  if (fadeIn) { t.fade = 1; t.g.scale.setScalar(0.001); }
  S.world.dynamicRoot.add(t.g);
  S.tourists.push(t);
  dressNpc(t); // some tourists show off Phong cách looks (game/flair/npc-flair.js)
  if (leader) { t.leader = leader; t.life = leader.life; }
  chooseJob(t, S.env);
  return t;
}

function spawnOne() {
  const g = S.grid;
  if (!g || !g.reachCells.length) return;
  let spot = null, fadeIn = false;
  if (S.first) spot = pickCell(3, 30, false); // the world was already busy when you came in
  else {
    spot = pickCell(16, 34, true); // just out of sight
    if (!spot && g.entrance && Math.hypot(g.entrance.x - S.center.x, g.entrance.z - S.center.z) < 40) { spot = g.entrance; fadeIn = true; }
    if (!spot) { spot = pickCell(5, 30, false); fadeIn = true; }
  }
  if (!spot) return;
  const kid = Math.random() < 0.16;
  const t = addTourist(randomTouristLook(Math.random, kid), spot, fadeIn);
  // a parent with a kid tagging along
  if (!kid && S.tourists.length < S.target && Math.random() < 0.3) {
    addTourist(randomTouristLook(Math.random, true), canStand(g, spot.x + 0.7, spot.z + 0.7) ? { x: spot.x + 0.7, z: spot.z + 0.7 } : spot, fadeIn, t);
  }
}

function populate(dt) {
  const n = S.tourists.length;
  if (n < S.target) {
    if ((S.spawnT -= dt) <= 0) { spawnOne(); S.spawnT = S.first ? 0.02 : rand(0.5, 1.2); }
  } else S.first = false;
  // too many (night fell, the build shrank): the ones out of sight go first
  if (n > S.target) {
    const t = S.tourists.find(q => !q._on && !q.leader);
    if (t) { dropTourist(t); return; }
    if ((S.quietT += dt) > 20) { S.quietT = 0; const q = S.tourists.find(x => !x.leader && x.fade === 0); if (q) { q.life = 0; } }
  } else S.quietT = 0;
  // far behind the camera and out of sight: recycle (a new one comes in nearer)
  for (const t of S.tourists) {
    const p = t.g.position;
    if (!t._on && Math.hypot(p.x - S.center.x, p.z - S.center.z) > RECYCLE) { dropTourist(t); return; }
  }
}
function dropTourist(t) {
  removeTourist(t);
  undressNpc(t);
  const i = S.tourists.indexOf(t);
  if (i >= 0) S.tourists.splice(i, 1);
  for (const k of S.tourists) if (k.leader === t) k.leader = null;
}

function plan() {
  for (let n = 0; n < PLANS_PER_FRAME && S.planQ.length;) {
    const t = S.planQ.shift();
    if (t.gone || !t.want) continue;
    const path = findLifePath(S.grid, t.g.position, t.want, { grassCost: KNOBS.grassCost });
    pathReady(t, path, S.env);
    n++;
  }
}

/** Tourists step aside for people (and do not stand inside each other); never into a blocked cell. */
function separate() {
  const ts = S.tourists, people = S.world.people, g = S.grid;
  for (const t of ts) {
    if (t.state === 'sit' || t.posture || t.fade < 0) continue;
    const p = t.g.position;
    for (const o of people) push(t, p, o.g.position, 0.75, g);
    for (const u of ts) if (u !== t && u.state !== 'sit' && u.fade >= 0) push(t, p, u.g.position, 0.5, g, 0.5);
  }
}
function push(t, p, q, min, g, share = 1) {
  const dx = p.x - q.x, dz = p.z - q.z;
  if (Math.abs(dx) > min || Math.abs(dz) > min) return;
  const d = Math.hypot(dx, dz);
  if (d >= min || d < 1e-4) return;
  const k = (min - d) * share;
  const nx = p.x + dx / d * k, nz = p.z + dz / d * k;
  if (canStand(g, nx, nz)) { p.x = nx; p.z = nz; }
}

/* ── Moments ──────────────────────────────────────────────────── */

function momentOk(t) {
  if (!t._on || t.gone || t.fade !== 0) return false;
  const p = t.g.position;
  return nearMe(p.x, p.z, MOMENT_RANGE);
}
function momentDone() { S.momentDue = false; S.momentT = randOf(KNOBS.momentEverySec); }
function thiefNear(t, r) {
  const p = t.g.position;
  for (const a of S.info.animals) {
    if (!THIEVES.has(a.type) || !a.g.parent) continue;
    const q = a.g.position;
    if (Math.abs(q.x - p.x) < r && Math.abs(q.z - p.z) < r && Math.hypot(q.x - p.x, q.z - p.z) < r) return a;
  }
  return null;
}
const HAT_OK = new Set(['idle', 'stroll', 'look', 'admire', 'queue']);
function moments(dt) {
  if ((S.momentT -= dt) > 0) return;
  S.momentDue = true;
  const list = S.tourists.filter(momentOk);
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  for (const t of list) {
    if (t.carry) { const an = thiefNear(t, 4.5); if (an && startSteal(t, an, S.env)) return momentDone(); }
    const kinds = [];
    const jk = t.job && t.job.kind;
    if (t.hatG && t.hatG.parent === t.g && t.state !== 'sit' && (t.mode === 'walk' || HAT_OK.has(jk))) kinds.push('hat');
    if (t.mode === 'walk' && !t.leader && jk !== 'leave') kinds.push('slip');
    if (!kinds.length) continue;
    const k = kinds[Math.floor(Math.random() * kinds.length)];
    if ((k === 'hat' && startHat(t, S.env)) || (k === 'slip' && startSlip(t, S.env))) return momentDone();
  }
  S.momentT = 4; // nobody fits right now: look again soon (still due)
}

/* ── Per frame (updateVillage) ─────────────────────────────────── */

export function updateWorldLife() {
  if (!S) return;
  const t0 = Perf.now();
  tick();
  Perf.add('life', t0);
}
function tick() {
  const now = performance.now();
  const dt = S.lastT ? Math.min(0.1, (now - S.lastT) / 1000) : 1 / 60;
  S.lastT = now; S.time = now / 1000;
  const eng = getEngine();
  if (!eng) return;
  const me = myPos();
  const c = me || eng.controls.target;
  S.center.x = c.x; S.center.z = c.z;
  if ((S.scanT -= dt) <= 0) { S.scanT = 2; scan(false); }
  // A booth game is on for me: tourists step out of the picture (nobody is taken for a player)
  const paused = Games.playing();
  if (paused) {
    for (const t of S.tourists) t.g.visible = false;
    hideBubbles();
  } else {
    plan();
    populate(dt);
    moments(dt);
    for (let i = S.tourists.length - 1; i >= 0; i--) {
      const t = S.tourists[i];
      if (!stepTourist(t, dt, S.env) || t.gone) dropTourist(t);
    }
    separate();
    for (const t of S.tourists) {
      const p = t.g.position;
      const on = onScreen(p.x, p.y + 1, p.z);
      t._on = on;
      t.g.visible = !!on;
      if (!on) continue;
      PersonAI.pose(t, dt, S.time);
      if (t.balloon) t.balloon.rotation.z = -t.arms[1].rotation.z + Math.sin(S.time * 1.4 + t.ph) * 0.1;
    }
    bubbles();
  }
  const night = Ambience.night || 0;
  setTouristGlow(Math.min(1, Math.max(0, night - 0.25) / 0.6));
  const w = S.walkers; w.length = 0;
  for (const a of S.world.people) w.push(a.g.position);
  for (const t of S.tourists) if (t._on) w.push(t.g.position);
  updateWildlife(dt, S.time, S.center, w, { night, rain: Ambience.weather === 'rain' }, getEngine().camera.quaternion);
}

const byDist = (a, b) => a._d - b._d;
function bubbles() {
  const eng = getEngine(), me = myPos();
  const list = S.talk; list.length = 0;
  if (me) for (const t of S.tourists) {
    if (!t.say || t.say.until <= S.time || !t._on) continue;
    const p = t.g.position, d = Math.hypot(p.x - me.x, p.z - me.z);
    if (d < TALK_RANGE) { t._d = d; list.push(t); }
  }
  list.sort(byDist);
  const max = S.quality === 'low' ? 2 : 3, W = window.innerWidth, Hh = window.innerHeight;
  let used = 0;
  for (let i = 0; i < list.length && used < max; i++) {
    const t = list[i], p = t.g.position;
    _v.set(p.x, p.y + 2.05 * t.g.scale.x + 0.25, p.z).project(eng.camera);
    if (_v.z > 1 || Math.abs(_v.x) > 1 || Math.abs(_v.y) > 1) continue;
    const e = pool[used++];
    if (e.text !== t.say.text) {
      e.text = t.say.text;
      e.b.textContent = t.say.text;
      e.b.classList.remove('pop'); void e.b.offsetWidth; e.b.classList.add('pop');
    }
    e.wrap.hidden = false;
    e.wrap.style.transform = `translate(${((_v.x + 1) / 2 * W).toFixed(1)}px, ${((1 - _v.y) / 2 * Hh).toFixed(1)}px)`;
  }
  for (let i = used; i < pool.length; i++) if (!pool[i].wrap.hidden) { pool[i].wrap.hidden = true; pool[i].text = null; }
}

/* ── Dev console (__zoo.life, dev builds only) ─────────────────── */
const lifeDev = {
  /** What is going on: richness, tourists wanted/live, creatures drawn, the jobs. */
  state() {
    if (!S) return null;
    return {
      richness: S.richness, target: S.target, tourists: S.tourists.length,
      jobs: S.tourists.map(t => `${t.look.kid ? 'kid' : 'adult'}:${t.mode}:${t.job ? t.job.kind : '-'}`),
      wild: wildCounts(), floorCells: S.grid ? S.grid.floorCells.length : 0, reach: S.grid ? S.grid.reachCells.length : 0,
      stalls: S.info.stalls.length, seats: S.info.seats.length, sights: S.info.sights.length, animals: S.info.animals.length,
    };
  },
  /** Start a moment now on the nearest visible tourist: 'hat' | 'slip' | 'steal'. */
  moment(kind = 'hat') {
    if (!S) return false;
    const me = myPos();
    const list = S.tourists.filter(t => t._on && t.fade === 0).sort((a, b) => (me ? Math.hypot(a.g.position.x - me.x, a.g.position.z - me.z) - Math.hypot(b.g.position.x - me.x, b.g.position.z - me.z) : 0));
    for (const t of list) {
      if (kind === 'hat' && startHat(t, S.env)) return true;
      if (kind === 'slip' && startSlip(t, S.env)) return true;
      if (kind === 'steal') {
        const an = S.info.animals.find(a => THIEVES.has(a.type)) || S.info.animals[0];
        if (!an) return false;
        if (!t.carry) t.carry = 'icecream';
        if (startSteal(t, an, S.env)) return true;
      }
    }
    return false;
  },
  /** Where the stalls' lines are, and whether their cells are open (debugging the walk grid). */
  stalls() {
    if (!S) return null;
    const g = S.grid, out = [];
    for (const s of allStamps()) {
      const it = ZOO.buildItems[s.tool];
      if (!it || !it.interact || !it.interact.fullness) continue;
      const c = stampCentre(s, GRID), yaw = s.yaw || 0;
      const cells = [0, 1, 2, 3].map(k => { const w = toWorld(c.x, c.z, yaw, 1.05, 1.7 + 0.85 * k); const i = cellIndex(g, w.x, w.z); return [i % g.W, Math.floor(i / g.W), g.blocked[i], g.reach[i]]; });
      out.push({ tool: s.tool, gx: s.gx, gz: s.gz, yaw, cells, listed: S.info.stalls.some(q => q.id === s.id) });
    }
    return out;
  },
  /** A tourist right next to me, then a moment on it: 'hat' | 'slip' | 'steal' (the nearest animal snatches). */
  demo(kind = 'hat') {
    const me = myPos();
    if (!S || !me) return false;
    const spot = spotNearMe(1.5, 3);
    if (!spot) return false;
    const look = randomTouristLook(Math.random, false);
    look.hat = 'sun';
    const t = addTourist(look, spot, false);
    t._on = true; t.talkAt = 0;
    if (kind === 'hat') return startHat(t, S.env);
    if (kind === 'slip') { t.carry = 'icecream'; t.mode = 'walk'; return startSlip(t, S.env); }
    let best = null, bd = Infinity;
    for (const a of S.info.animals) { const d = Math.hypot(a.g.position.x - spot.x, a.g.position.z - spot.z); if (d < bd) { bd = d; best = a; } }
    if (!best) return false;
    t.carry = 'icecream';
    return startSteal(t, best, S.env);
  },
  /** Walking / standing tourists found on a closed cell (a prop, a wall, inside a pen): should stay 0. */
  audit() {
    if (!S) return null;
    let n = 0, bad = [];
    for (const t of S.tourists) {
      if (t.state === 'sit' || t.posture || t.fade !== 0) continue;
      n++;
      const p = t.g.position;
      if (!canStand(S.grid, p.x, p.z)) bad.push(`${t.mode}:${t.job ? t.job.kind : '-'}@${p.x.toFixed(1)},${p.z.toFixed(1)}`);
    }
    return { checked: n, bad };
  },
  /** Switch all of it off / back on (to compare frame times). */
  toggle() { if (S) { stopWorldLife(); return false; } if (lastArgs) startWorldLife(...lastArgs); return !!S; },
  /** Make one tourist say a line now ('look', 'admire', 'eat'…). */
  say(key = 'admire') { const t = S && S.tourists.find(q => q._on); if (t) { t.talkAt = 0; S.env.say(t, key, (S.info.animals[0] || {}).type, true); } return !!t; },
};
