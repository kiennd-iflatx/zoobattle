/**
 * 9. AI — Animal AI and Person AI state machines.
 * Extracted from monolith Section 9.
 */
import gameData from '@shared/game-data';
import { Registry } from '../engine/registry.js';
import { TAU, rand, randInt, pick, clamp, dist, damp, headingTo, wrapAngle, roll, resolve, weighted, nearest } from './util.js';
import { hitsObst, randPoint, turnTo, steer, stalled } from './nav.js';
import { getWorld } from './state.js';
import { Settings } from './settings.js';
import { newTrail, trailPush, trailAt, standing, standSpots, followPace, catchUp } from './pet-train.js';
import { unitOf, walkSpot, standSpot, turnHeading, liftOf } from './squad-rules.js';
import { vSpot } from './spirit-ride-rules.js';
import { grp } from '../engine/kit.js';
import { restDrop, bellyOf } from './rest-rules.js';
import { STEP, pressStep } from './step-squash-rules.js';
import { bobWave, bobStep, bobReach, easeLift } from './walk-bob-rules.js';
import { SIM_SPEED } from './config.js';
import { adjustBehavior, sleepChance, swimPace, swimRestStretch } from './ambience.js';

import { t as tt } from '../i18n.js';
let UI = null;
export function setUI(ui) { UI = ui; }
/* A team member set off on a dash to catch up ("phóng vèo") or appeared at its place: game/spirit-pets.js shows it */
let _onCatchUp = null;
/* Where a person's team waits while a booth game holds them ({ x, z, h } or null): game/spirit-pets.js asks the games */
let _waitOf = null;

/* Friendship reactions for the local player; unset when playing offline */
let _socialIntent = null, _playerPosition = null;
export function setAnimalSocial({ socialIntent, playerPosition }) {
  _socialIntent = socialIntent;
  _playerPosition = playerPosition;
}

/* Is the chase (third-person) view on? app.js sets it; the local walker's bob is nearly still there (game-data gait) */
let _chaseView = () => false, _worldIds = 0;
export function setChaseView(fn) { _chaseView = fn; }

/** Distance from an animal to the local player; Infinity when there is none. */
export function playerDistance(a) {
  const player = _playerPosition && _playerPosition();
  return player ? dist(a.g.position.x, a.g.position.z, player.x, player.z) : Infinity;
}

/** How much faster an animal runs than it walks (its `speed`). The race rides each mount at this pace: game-data race.mounts.<id>.speed = speed × RUN_PACE × race.mounts.<id>.load ÷ walking speed (race-course.test.js reads this line). */
export const RUN_PACE = 2.6;
const JUMP_TIME = 2.2;
const SPECIAL_STATE_TIME = { glow: [4, 8], color_change: [3, 6], hide: [6, 12], one_leg: [6, 14], roll: [2, 4], howl: [2.5, 4], dance: [3, 5], swing: [2.5, 5], spin_head: [2, 4], sing: [3, 5] };
const SQUAD_FAR = { low: 10, medium: 13, high: 22 }, SQUAD_RECHECK = 0.3;
/** How far from me (m) another's squad is 'far': thought and posed on a third of the frames (a weaker level draws a smaller area closely). */
const squadFarM = () => SQUAD_FAR[Settings.get('quality')] || SQUAD_FAR.medium;
// (SQUAD_RECHECK: a formation spot is judged again this often, s)
const PET_HOVER = 0.42; // flying companions: fraction of the species' normal flight height

const AnimalAI = (() => {
  // swimPace: fish slow down at night (ambience.js)
  const moveSpeed = a => (a.state === 'run' ? a.speed * RUN_PACE : a.speed) * (a.state === 'swim' ? swimPace(a) : 1);
  const MOVING_STATES = new Set(['wander', 'run', 'goDrink', 'swim', 'called']);
  function setState(a, s) {
    a.state = s; a.ignore = null; a.stuck = 0; a._want = 0;
    const p = a.g.position;
    if (s === 'surface') {
      a.jumpTime = JUMP_TIME;
      a.timer = JUMP_TIME;
    } else if (SPECIAL_STATE_TIME[s]) {
      a.timer = rand(...SPECIAL_STATE_TIME[s]);
    } else if (s === 'wander' || s === 'run' || s === 'swim') {
      const q = a.follow && s === 'wander' ? randPoint(a.sp, a.r, a.follow.g.position, 3.4) : randPoint(a.sp, a.r, null, 0, s === 'run' ? p : null);
      a.tx = q.x; a.tz = q.z; a.timer = 14;
    } else if (s === 'goDrink') {
      const w = pick(a.sp.water); a.water = w;
      const ang = Math.atan2(p.z - w.z, p.x - w.x) + rand(-0.7, 0.7), d = w.r + a.reach;
      a.tx = w.x + Math.cos(ang) * d; a.tz = w.z + Math.sin(ang) * d; a.ignore = w.obst; a.timer = 16;
    } else if (s === 'drinking') {
      a.ignore = a.water.obst; a.timer = rand(3.5, 6.5);
    } else {
      a.timer = { idle: rand(2, 5), graze: rand(4, 9), rest: rand(8, 18), greet: rand(2, 3), attentive: rand(8, 12) }[s] || 3;
    }
  }
  /** Run toward a point inside the pen, for reactions to the player. */
  function moveTo(a, state, q) { setState(a, state); a.tx = q.x; a.tz = q.z; }

  /* Sleep: day animals at night, night animals by day (sleepChance in ambience.js) */
  const SLEEP_TIME = [25, 60];  // s per nap; the next decision usually naps again, so the night is one long sleep
  const WAKE_RADIUS = 3.5;      // a player this close wakes a sleeping animal
  const AWAKE_AFTER_WAKING = 20; // s it then stays up before it can nap again
  const clockNow = () => performance.now() / 1000;
  /** @returns true when it went to sleep (or stirred, for a sleepy animal that did not) */
  function trySleep(a) {
    const chance = sleepChance(a);
    if (chance <= 0 || (a.awakeUntil || 0) > clockNow() || playerDistance(a) < WAKE_RADIUS) return false;
    if (Math.random() < chance) {
      setState(a, 'sleep');
      a.timer = rand(...SLEEP_TIME);
      return true;
    }
    // Deep in the night a sleepy animal only stirs a moment instead of starting to roam
    if (chance > 0.5) { setState(a, 'idle'); a.timer = rand(2, 4); return true; }
    return false;
  }
  /**
   * An animal coming back on screen after sitting out the AI (off camera): put it straight into
   * what the hour calls for, so a pen you walk up to at midnight is already asleep, and one you
   * come back to at noon is not still sleeping from the night.
   */
  function resume(a) {
    if (a.isPet || a.careQueue) return;
    const chance = sleepChance(a);
    if (a.state === 'sleep' && chance === 0) { a.sleep = 0; a.lie = 0; decide(a); return; }
    if (a.state !== 'sleep' && Math.random() < chance && playerDistance(a) >= WAKE_RADIUS) {
      setState(a, 'sleep');
      a.timer = rand(...SLEEP_TIME);
      a.sleep = 1; a.lie = 1; // already asleep, not dropping off as you watch
    }
  }
  function wake(a) {
    a.awakeUntil = clockNow() + AWAKE_AFTER_WAKING;
    setState(a, 'attentive'); // looks at whoever woke it, then gets on with its life
  }

  function decide(a) {
    if (trySleep(a)) return;
    const intent = _socialIntent && _socialIntent(a);
    const player = intent && _playerPosition();
    // game/tips.js: running from the player hints at the "shy" secret, walking up finds "approach"
    if (player && intent === 'flee') { Registry.emit('tip', 'hint', 'shy', a); return moveTo(a, 'run', randPoint(a.sp, a.r, null, 0, player)); }
    if (player && intent === 'approach' && Math.random() < 0.6) {
      Registry.emit('tip', 'found', 'approach');
      const r = a.r + 0.2, sp = a.sp;
      return moveTo(a, 'wander', { x: clamp(player.x, sp.x1 + r, sp.x2 - r), z: clamp(player.z, sp.z1 + r, sp.z2 - r) });
    }
    // The hour and the weather shift the species' habits (ambience.js)
    setState(a, weighted(adjustBehavior(a, a.def.behavior(a, a.sp.water && a.sp.water.length ? 1 : 0))));
    if (a.state === 'idle' && a.def.aquatic) a.timer *= swimRestStretch(a); // fish hang still longer at night
  }
  const STUCK_SECONDS = 3;
  const PET_TELEPORT = 14, PET_NEAR = 2, PET_CARE_LEAVE = 4;
  /** A mini-pet keeps close to its owner, jumping back if it gets stuck far behind. */
  function updatePet(a, dt) {
    if (a.held) return; // a game moves it for a moment (the arena's Trợ thủ run, game/arena/assist.js)
    if (a.squad && (a._lodFar = playerDistance(a) > squadFarM())) { // a far squad thinks every 3rd frame with the time of all three (and is posed so too: app.js poseAll)
      a._lodDt = (a._lodDt || 0) + dt;
      if ((a._lodN = ((a._lodN || 0) + 1) % 3) !== a.squad.i % 3) return;
      dt = a._lodDt; a._lodDt = 0;
    } else if (a._lodDt) a._lodDt = 0;
    a.vel = 0;
    const p = a.g.position, o = a.owner.g.position;
    const d = dist(p.x, p.z, o.x, o.z);
    // A Linh Thú of the team (petSlot 1…, game/spirit-pets.js): one file along the owner's footprints
    // while they walk, arcs by rank round their back once they stand (game/pet-train.js)
    if (a.petSlot) return updateSpirit(a, p, o, dt);
    if (d > PET_TELEPORT) { p.x = o.x + 1; p.z = o.z + 1; a.careQueue = null; a.state = 'idle'; return; }
    // Fed or petted by its owner (animal-actions.js reactCompanion): eat / trick / bounce on the
    // spot facing them; walking away cuts it short and the pet follows again
    if (a.careQueue) {
      if (d > PET_CARE_LEAVE) { a.careQueue = null; a.state = 'idle'; }
      else {
        a.timer -= dt;
        if (a.state !== 'trick') turnTo(a, headingTo(o.x - p.x, o.z - p.z), dt);
        if (a.timer <= 0) {
          const next = a.careQueue.shift();
          if (next) { a.state = next[0]; a.timer = next[1]; } else { a.careQueue = null; a.state = 'idle'; }
        }
        return;
      }
    }
    if (d > PET_NEAR) steer(a, o.x, o.z, Math.max(a.speed, a.owner.vel || 0) * (d > 5 ? 1.8 : 1), dt);
  }
  /**
   * One Linh Thú of a team: its place in the file, or on its arc while the owner stands. A rider's fliers
   * (a.vSlot, game/spirit-pets.js) fly a V behind and above instead of the file. Left far behind it dashes
   * ("phóng vèo"), and only appears at its place when it is very far (pet-train.js catchUp).
   */
  function updateSpirit(a, p, o, dt) {
    const own = a.owner, t = own._trail || (own._trail = newTrail(own.heading || 0)), now = clockNow();
    trailPush(t, o.x, o.z, now, own._trailKeep || 30);
    // Patted (animal-actions.js reactSpirit): it bounces on the spot facing the one who patted it; its owner
    // walking on cuts that short and it falls in behind again
    if (a.careQueue) {
      if ((own.vel || 0) > 0.3 && clockNow() > (a.careHold || 0)) { a.careQueue = null; a.careAt = null; a.state = 'idle'; }
      else {
        a.timer -= dt;
        if (a.careAt) turnTo(a, headingTo(a.careAt.x - p.x, a.careAt.z - p.z), dt);
        if (a.timer <= 0) {
          const next = a.careQueue.shift();
          if (next) { a.state = next[0]; a.timer = next[1]; } else { a.careQueue = null; a.careAt = null; a.state = 'idle'; }
        }
        return;
      }
    }
    let spot = null;
    const team = own._spirits || [];
    // A booth game holds the owner (a match in a closed ring): the team waits where the game says, in its
    // standing arcs as if the owner stood there, and comes back once the game lets them go (games.js followersWait)
    const wait = _waitOf && _waitOf(own);
    if (wait) {
      if (!t.wait || t.wait.x !== wait.x || t.wait.z !== wait.z || t.wait.team !== team) {
        t.wait = { x: wait.x, z: wait.z, team, spots: arcsFor(team, wait.x, wait.z, wait.h || 0, a.slotSpread || 1) };
      }
      spot = t.wait.spots[a.petSlot - 1] || { x: wait.x, z: wait.z, h: wait.h || 0 };
    } else t.wait = null;
    const still = !wait && standing(t, now);
    if (a.squad) spot = squadSpotFor(a, own, o, t, now, dt, still, wait);
    else if (still) {
      // Worked out once per stop for the whole team; a spot in a pen or out of the walkable space is
      // left out and that member keeps its place in the file (which the owner walked). A rider's arcs
      // start past the Linh Thú they sit on
      const inner = own._spiritRide && own._rideLead ? own._rideLead : undefined;
      if (!t.stand || t.stand.at !== t.movedAt || t.stand.team !== team || t.stand.inner !== inner) {
        t.stand = { at: t.movedAt, team, inner, spots: arcsFor(team, o.x, o.z, t.h, a.slotSpread || 1, inner) };
      }
      spot = t.stand.spots[a.petSlot - 1] || null;
    }
    const flying = !still && !wait && !!a.vSlot;
    if (!spot) spot = flying ? vSpot(o.x, o.z, t.h, a.vSlot) : trailAt(t, o.x, o.z, a.trailAt || 2);
    a.formLift = damp(a.formLift || 0, a.squad ? a.squad.lift : flying ? a.vSlot.up : 0, 2.5, dt);
    const gap = dist(p.x, p.z, spot.x, spot.z);
    const go = catchUp(gap, a.dashT || 0);
    if (go.mode === 'snap') {
      if (_onCatchUp) _onCatchUp(a, 'snap', p.x, p.z);
      p.x = spot.x; p.z = spot.z; a.heading = spot.h; a.state = 'idle'; a.dashT = 0;
      if (_onCatchUp) _onCatchUp(a, 'arrive', p.x, p.z);
      return;
    }
    // Stuck (its head in a stage, an arena or a wall, pushed back every step): after a few seconds without getting anywhere it is put at its place
    const sk = a._stuck || (a._stuck = { x: p.x, z: p.z, t: 0 });
    if (gap > 1.5 && Math.hypot(p.x - sk.x, p.z - sk.z) < 0.4) sk.t += dt; else { sk.x = p.x; sk.z = p.z; sk.t = 0; }
    if (go.mode !== 'snap' && sk.t > STUCK_SECONDS) {
      sk.t = 0;
      if (_onCatchUp) _onCatchUp(a, 'snap', p.x, p.z);
      p.x = spot.x; p.z = spot.z; a.heading = spot.h; a.state = 'idle'; a.dashT = 0; sk.x = p.x; sk.z = p.z;
      if (_onCatchUp) _onCatchUp(a, 'arrive', p.x, p.z);
      return;
    }
    if (go.mode === 'dash') {
      if (!a.dashT && _onCatchUp) _onCatchUp(a, 'dash', p.x, p.z);
      a.dashT = (a.dashT || 0) + dt;
    } else a.dashT = 0;
    if (gap > 0.4) steer(a, spot.x, spot.z, followPace(a.speed, own.vel || 0, gap) * go.mult, dt);
    else turnTo(a, spot.h, dt);
  }
  /**
   * A squad member's place (game/squad-rules.js): the V behind the owner while they walk (tighter where the wide one does not
   * fit, a file where even that does not), a half circle facing outward while they stand. The heading the V faces follows
   * the owner's walking heading, smoothed, once for the whole squad.
   */
  function squadSpotFor(a, own, o, t, now, dt, still, wait) {
    const q = a.squad, g = own._squadForm || (own._squadForm = { h: t.h, tight: 0 });
    if (q.i === 0) { g.h = turnHeading(g.h, t.h, dt); g.u = unitOf((own._spirits || []).map(m => m.r), (gameData.spirits.size || {}).formMaxR); }
    const u = g.u || 1.6, h = wait ? (wait.h || 0) : g.h, ox = wait ? wait.x : o.x, oz = wait ? wait.z : o.z;
    a.squad.lift = liftOf(q.i, !!(a.def && a.def.hover && !a.def.aquatic));
    if (wait || still) return standSpot(q.i, ox, oz, still ? t.h : h, u);
    if (!q.at || now - q.at > SQUAD_RECHECK) { // (judged a few times a second, not every frame)
      q.at = now;
      const wide = walkSpot(q.i, ox, oz, h, u), narrow = walkSpot(q.i, ox, oz, h, u, true);
      q.mode = squadFits(a, wide) ? 0 : squadFits(a, narrow) ? 1 : 2;
    }
    if (q.mode === 2) return trailAt(t, ox, oz, 1.5 * u + q.i * 0.9 * u);
    return walkSpot(q.i, ox, oz, h, u, q.mode === 1);
  }
  function squadFits(a, s) {
    const sp = a.sp, r = a.r;
    return s.x > sp.x1 + r && s.x < sp.x2 - r && s.z > sp.z1 + r && s.z < sp.z2 - r && !hitsObst(sp.obst, s.x, s.z, r);
  }
  /** The team's standing arcs round (x, z) facing h (pet-train.js standSpots); a spot in a pen or out of the walkable space is null. */
  function arcsFor(team, x, z, h, k, inner) {
    const spots = standSpots(team.map(m => ({ rank: m.rank, len: m.trailLen, w: m.trailW })), x, z, h, k, inner);
    return spots.map((s, i) => {
      const m = team[i], sp = m.sp, r = m.r;
      const ok = s.x > sp.x1 + r && s.x < sp.x2 - r && s.z > sp.z1 + r && s.z < sp.z2 - r && !hitsObst(sp.obst, s.x, s.z, r);
      return ok ? s : null;
    });
  }
  /** Eating, happy and trick play in order, then normal life resumes. */
  function updateCare(a) {
    if (a.timer > 0) return;
    const next = a.careQueue.shift();
    if (!next) { a.careQueue = null; a.careAt = null; decide(a); return; }
    a.state = next[0];
    a.timer = next[1];
  }
  function update(a, dt) {
    if (a.isPet) return updatePet(a, dt);
    if (a.wishHold) return; // the wish dance moves it for a moment (game/feed-wish-view.js)
    a.timer -= dt; a.vel = 0;
    if (a.careQueue) {
      a.awakeUntil = clockNow() + AWAKE_AFTER_WAKING;
      if (a.careAt) { const p = a.g.position; turnTo(a, headingTo(a.careAt.x - p.x, a.careAt.z - p.z), dt); } // a patted Linh Thú
      return updateCare(a);
    }
    const p = a.g.position;
    if (a.state === 'sleep') {
      if (playerDistance(a) < WAKE_RADIUS) { wake(a); Registry.emit('tip', 'found', 'wake'); }
      else if (a.timer <= 0) decide(a);
      return;
    }
    if (MOVING_STATES.has(a.state)) {
      const spd = a.state === 'called' ? a.speed * 1.8 : moveSpeed(a);
      // Called animals track the player in real time
      if (a.state === 'called') {
        const player = _playerPosition && _playerPosition();
        if (player) { a.tx = player.x; a.tz = player.z; }
      }
      stalled(a, dt); // real progress: the collision pass may have pushed it back
      const d = steer(a, a.tx, a.tz, spd, dt);
      // A big Linh Thú stops with its body clear of the player, not with its centre on them
      if (a.state === 'called' && (d < 1.5 + (a.isSpirit ? a.r : 0) || a.timer <= 0 || a.stuck > 2)) {
        setState(a, 'greet');
      } else if (d < 0.25 || a.timer <= 0 || a.stuck > 1.5) {
        if (a.state === 'goDrink' && d < 0.9) setState(a, 'drinking');
        else if (a.state === 'run') setState(a, 'idle');
        else decide(a);
      }
    } else if (a.state === 'greet') {
      // Face player, happy bounce (reuses 'happy' animation in pose)
      const player = _playerPosition && _playerPosition();
      if (player) turnTo(a, headingTo(player.x - p.x, player.z - p.z), dt);
      if (a.timer <= 0) setState(a, 'attentive');
    } else if (a.state === 'attentive') {
      // Stay near player, face them; leave if player walks away
      const player = _playerPosition && _playerPosition();
      if (player) {
        const d = dist(p.x, p.z, player.x, player.z);
        turnTo(a, headingTo(player.x - p.x, player.z - p.z), dt);
        if (d > 10) { a.stayUntil = 0; decide(a); return; }
      }
      if (a.timer <= 0 && !(a.stayUntil > clockNow())) decide(a);
    } else if (a.state === 'drinking') {
      turnTo(a, headingTo(a.water.x - p.x, a.water.z - p.z), dt);
      if (a.timer <= 0) setState(a, 'wander');
    } else if (a.timer <= 0) decide(a);
  }
  const CALM_BOB = 0.12; // a stride's bob on a mount that holds its body calm (game/lane-race): legs run, the back stays
  const defaultHead = a => [1, a.state === 'rest' ? -0.15 : 0];
  const SLEEP_HEAD = -0.5; // head tilt of a sleeping animal (head down / tucked)
  function stepPress(a) { pressStep(a, a.g.scale, a.stride, a.amp, !!(a.calmBody || a.seat || a.isPet || a.lie > 0.05 || a.sleep > 0.01)); } // the soft step (step-squash-rules.js)
  function pose(a, dt, t) {
    const moving = a.vel > 0.05, spd = moveSpeed(a);
    // One stride cycle per 1.4 m (scaled); a race mount sets its own (gait: metres per cycle from its
    // leg length, gaitAmp: the leg swing), so its feet keep pace with the ground at any speed
    a.stride += a.vel * dt * (TAU / (a.gait || 1.4 * a.s));
    a.amp = damp(a.amp, moving ? (a.gaitAmp || (a.state === 'run' ? 0.75 : 0.45)) * Math.min(1, a.vel / (spd * 0.6)) : 0, 8, dt);
    // sleep: 0 awake .. 1 asleep, eased so falling asleep and waking look gradual
    a.sleep = damp(a.sleep || 0, a.state === 'sleep' ? 1 : 0, a.state === 'sleep' ? 1.2 : 4, dt);
    const zz = a.sleep;
    a.lie = damp(a.lie, a.state === 'rest' || a.state === 'sleep' ? 1 : 0, 2.5, dt);
    const sw = Math.sin(a.stride) * a.amp, up = 1 - a.lie, L = a.legs;
    if (L.length === 4) {
      L[0].rotation.z = sw * up + 1.45 * a.lie; L[3].rotation.z = sw * up - 1.45 * a.lie;
      L[1].rotation.z = -sw * up + 1.45 * a.lie; L[2].rotation.z = -sw * up - 1.45 * a.lie;
    } else L.forEach((l, i) => { l.rotation.z = (i % 2 ? -sw : sw) * up; }); // hai chân
    if (a.def.hover && !(a.isPet && a.def.aquatic)) { // (a water species as a companion walks the ground beside its owner: it swims only in water)
      // A companion flies low beside its owner (same height as before pets were sized by height)
      // Fliers settle to a perch (the ground, or def.sleepHover) to sleep
      const fly = a.def.hover(a, t) * (a.isPet ? PET_HOVER : 1), perch = a.def.sleepHover !== undefined ? a.def.sleepHover : 0.05;
      a.g.position.y = a.sp.y + fly + (perch - fly) * zz;
    } else {
      // Four legs fold and the belly settles ON the ground; two-legged animals cannot lie down, they crouch (rest-rules.js)
      if (a.belly === undefined) a.belly = bellyOf(a) ?? null;
      const rest = restDrop({ legCount: a.legs.length, legH: a.legH, belly: a.belly ?? undefined, lie: a.lie });
      if (a.legs.length !== 4) a.legs.forEach(l => { l.scale.y = rest.legScale; });
      // (the drop is in the model's own units: a pen or yard resizes `g.scale` after the spawn, `a.s` stays the spawn's)
      a.g.position.y = a.sp.y - rest.drop * a.g.scale.y + Math.abs(Math.sin(a.stride)) * STEP.bob * a.s * (a.amp / 0.45) * (a.calmBody ? CALM_BOB : 1); // calmBody: a racer's stride barely lifts its back
    }
    if (zz > 0.01) a.g.position.y += Math.sin(t * 1.3 + a.ph) * 0.012 * a.s * zz; // slow breathing
    if (a.hopLift) a.g.position.y += a.hopLift; // a hop: the wish dance, a feed's funny reaction (feed-wish-view.js, feed-react.js)
    if (a.formLift) a.g.position.y += a.formLift; // a rider's fliers fly a V over the team (ai.js updateSpirit)
    a.g.rotation.y = a.heading;
    stepPress(a);

    a.lookT -= dt;
    if (a.lookT <= 0) { a.lookY = Math.random() < 0.35 ? 0 : rand(-0.7, 0.7); a.lookT = rand(1.2, 3.5); }
    const [hyScale, hz0] = (a.def.headPose || defaultHead)(a, moving, t);
    const sleepHead = a.def.sleepHead !== undefined ? a.def.sleepHead : SLEEP_HEAD;
    const hz = hz0 + (sleepHead - hz0) * zz;
    if (a.def.pose) a.def.pose(a, moving, t, dt);
    if (zz > 0.01) {
      // Wings fold still, lights (fireflies) go out, then any species-specific sleeping pose
      if (a.wings) a.wings.forEach(w => { w.rotation.x *= 1 - zz; });
      if (a.light) a.light.emissiveIntensity *= 1 - zz;
      if (a.def.sleepPose) a.def.sleepPose(a, zz, t);
    }
    a.head.rotation.y = damp(a.head.rotation.y, (moving ? 0 : a.lookY) * hyScale * (1 - zz), 4, dt);
    a.head.rotation.z = damp(a.head.rotation.z, a.state === 'eating' ? -0.9 + Math.sin(t * 5 + a.ph) * 0.12 : hz, 3, dt);
    const isHappy = a.state === 'happy' || a.state === 'greet';
    if (a.tail) a.tail.rotation.x = Math.sin(t * (moving ? 6 : isHappy ? 9 : a.state === 'attentive' ? 4 : 2.5) + a.ph) * 0.35 * (1 - 0.85 * zz);
    if (isHappy) a.g.position.y += Math.abs(Math.sin(t * 2.4 + a.ph)) * 0.18 * a.s;
    if (a.state === 'trick') {
      a.g.position.y += Math.abs(Math.sin(t * 1.6)) * 0.7 * a.s;
      a.heading = wrapAngle(a.heading + dt * 2.2);
    }
  }
  /**
   * Call an animal toward the player (the wave action). `stay` > 0: once there it keeps by the player that many
   * seconds (awake, not shying off) unless they walk away: the newcomer chain's pet step (game/guide-chain.js).
   */
  function callAnimal(a, stay = 0) {
    const player = _playerPosition && _playerPosition();
    if (!player || a.isPet || a.careQueue) return;
    a.tx = player.x; a.tz = player.z;
    a.timer = 8; a.stuck = 0;
    a.state = 'called';
    a.stayUntil = stay > 0 ? clockNow() + stay : 0;
    if (stay > 0) a.awakeUntil = Math.max(a.awakeUntil || 0, a.stayUntil);
  }
  /** Send an animal running to a point (food that landed there): it trots at the run pace, then goes on as usual. */
  function runTo(a, x, z, sec = 3) {
    if (a.isPet || a.careQueue) return;
    setState(a, 'run');
    a.tx = x; a.tz = z; a.timer = sec;
  }
  return { update, pose, callAnimal, runTo, resume };
})();

const PersonAI = (() => {
  const INTER = kind => Registry.interactions.get(kind);

  /** Kết thúc hoạt động đang làm: bỏ tư thế, vị trí neo, món cầm tạm; chạy dọn dẹp. */
  function endActivity(a) {
    const c = a.cleanup;
    a.cleanup = null; a.posture = null; a.place = null; a.tempItem = null;
    if (c) c();
  }
  function go(a, pts, then, limit) {
    endActivity(a);
    a.state = 'go'; a.route = pts; a.then = then; a.timer = limit || 30; a.act = a.carry ? 'hold' : null; a.stuck = 0; a._want = 0;
  }
  /** opts: { posture, place: {x, z, y?, heading?}, item } */
  function stand(a, dur, face, act, onEnd, opts = {}) {
    endActivity(a);
    a.state = 'stand'; a.timer = dur; a.face = face; a.act = act || (a.carry ? 'hold' : null);
    a.onEnd = onEnd || (() => decide(a)); a.pointT = rand(0.8, 2.5); a.pointing = 0;
    a.posture = opts.posture || null; a.place = opts.place || null; a.tempItem = opts.item || null;
  }
  function sitDown(a, dur, act, after) {
    a.state = 'sit'; a.timer = dur; a.act = act || null; a.after = after || null;
    a.g.position.x = a.seat.x; a.g.position.z = a.seat.z;
  }
  function releaseSeat(a) { if (a.seat) { a.seat.occ = null; a.seat = null; } }
  function releaseSlot(a) { if (a.slot) { a.slot.occ = null; a.slot = null; } }
  function goSit(a, seat, dur, act, after) {
    a.seat = seat; seat.occ = a;
    go(a, [{ x: seat.ax, z: seat.az }, { x: seat.x, z: seat.z, ignore: seat.ob, slow: true }], () => sitDown(a, dur, act, after));
  }
  function standUp(a) {
    const s = a.seat, after = a.after;
    releaseSeat(a);
    go(a, [{ x: s.ax, z: s.az, ignore: s.ob }], () => { if (after) after(); decide(a); });
  }
  function joinSpace(a, sp, role) { a.sp = sp; a.role = role; sp.agents.push(a); delete a.groundY; }
  const faceAgent = (a, b) => () => headingTo(b.g.position.x - a.g.position.x, b.g.position.z - a.g.position.z);
  function finishEating(a, keepLitter = true) {
    const item = Registry.items.get(a.carry);
    a.carry = null;
    a.litter = keepLitter && !!(item && item.litter);
  }
  const inSpace = (sp, p) => p.x > sp.x1 && p.x < sp.x2 && p.z > sp.z1 && p.z < sp.z2;
  const canUsePoint = (a, p) => { const d = INTER(p.kind); return d.npc && (!d.reserve || !p.occ) && inSpace(a.sp, p) && d.canUse(a, p); };

  /** NPC đi tới điểm tương tác và dùng nó (có thể kèm tư thế, vị trí neo). */
  function usePoint(a, p) {
    const d = INTER(p.kind), [jx, jz] = d.jitter || [0, 0];
    if (d.reserve) { a.slot = p; p.occ = a; }
    const face = p.face + (d.faceJitter ? rand(-d.faceJitter, d.faceJitter) : 0);
    go(a, [{ x: p.x + rand(-jx, jx), z: p.z + rand(-jz, jz) }], () => {
      if (d.reserve) { a.slot = p; p.occ = a; }
      stand(a, roll(d.npcDuration), () => face, d.act, () => {
        releaseSlot(a); endActivity(a);
        if (d.onDone) d.onDone(a, p);
        decide(a);
      }, { posture: d.posture, place: resolve(d.place, p) });
      if (d.onStart) d.onStart(a, p);
      a.cleanup = () => { if (d.onEnd) d.onEnd(a, p); };
    });
  }
  /** NPC làm một hành động khai báo bằng defineAction (có `npc`). */
  function npcAction(a, def) {
    const n = def.npc;
    const run = () => {
      const p = a.g.position, face = def.face ? def.face(a) : null;
      stand(a, roll(n.duration || resolve(def.duration, a)), face != null ? () => face : 'scan', def.act, null, {
        posture: def.posture, item: def.item,
        place: def.posture ? { x: p.x, z: p.z, heading: a.heading + rand(-1, 1) } : null
      });
      if (def.onStart) def.onStart(a);
    };
    if (!n.spot) return run();
    const spot = n.spot(a);
    if (!spot) return stand(a, rand(2, 4), 'scan');
    go(a, [spot], run);
  }
  /** Hành động NPC được phép theo vai trò hiện tại → lựa chọn có trọng số. */
  function actionOptions(a) {
    const out = [];
    Registry.actions.forEach(d => {
      const n = d.npc;
      if (n && n.weight && (!n.roles || n.roles.includes(a.role)) && (!n.when || n.when(a))) out.push(['action:' + d.id, n.weight]);
    });
    return out;
  }
  const runOption = (a, k) => { if (!k.startsWith('action:')) return false; npcAction(a, Registry.actions.get(k.slice(7))); return true; };

  function decide(a) {
    releaseSlot(a);
    if (a.role === 'follower') return decideFollower(a);
    if (a.role === 'scripted') return stand(a, 999, null); // walked by the code that owns it: no plans of its own
    if (a.role === 'path') return decidePathVisitor(a);
    return decidePlazaVisitor(a);
  }
  /** A spot to watch from: (x, z) itself, or when it lies in the animal's pen, just outside the side of
   *  its fence that faces the visitor (walking at a point inside the pen, a visitor would push against
   *  the fence; the far side may be against a wall). */
  function outsidePen(sp, x, z, from) {
    if (!sp || !(x > sp.x1 && x < sp.x2 && z > sp.z1 && z < sp.z2)) return { x, z };
    if (from.x > sp.x1 && from.x < sp.x2 && from.z > sp.z1 && from.z < sp.z2) return { x, z }; // the visitor walks that space too: no fence between them
    const OUT = 0.9, cx = clamp(x, sp.x1 + 0.4, sp.x2 - 0.4), cz = clamp(z, sp.z1 + 0.4, sp.z2 - 0.4);
    const sides = [{ x: sp.x1 - OUT, z: cz }, { x: sp.x2 + OUT, z: cz }, { x: cx, z: sp.z1 - OUT }, { x: cx, z: sp.z2 + OUT }];
    return sides.reduce((b, s) => (dist(s.x, s.z, from.x, from.z) < dist(b.x, b.z, from.x, from.z) ? s : b));
  }
  function decidePathVisitor(a) {
    const world = getWorld();
    const free = world.pathSeats.filter(s => !s.occ && !(s.pair && s.pair.occ));
    const k = weighted([['walk', world.strollRoute || world.strollSpot ? 3 : 0], ['watch', 3], ['sit', free.length ? 1 : 0], ['look', 0.8], ...actionOptions(a)]);
    if (runOption(a, k)) return;
    // world.strollRoute(a), when a map has one, gives the way there along its walks (not across pens)
    if (k === 'walk') go(a, world.strollRoute ? world.strollRoute(a) : [world.strollSpot()], () => stand(a, rand(0.3, 1.5), 'scan'));
    else if (k === 'watch' && world.watchAnimals.length) {
      const an = pick(world.watchAnimals), ap = an.g.position;
      go(a, [outsidePen(an.sp, ap.x + rand(-2.5, 2.5), ap.z + rand(-2.5, 2.5), a.g.position)], () => stand(a, rand(4, 9), faceAgent(a, an), 'point'));
    } else if (k === 'sit') goSit(a, pick(free), rand(7, 15));
    else stand(a, rand(2.5, 5), 'scan');
  }
  function decidePlazaVisitor(a) {
    const world = getWorld();
    const p = a.g.position;
    if (a.carry) {
      const free = world.roundSeats.filter(s => !s.occ);
      if (free.length && Math.random() < 0.75) {
        free.sort((u, v) => dist(u.ax, u.az, p.x, p.z) - dist(v.ax, v.az, p.x, p.z));
        goSit(a, free[randInt(Math.min(3, free.length))], rand(7, 12), 'eat', () => finishEating(a));
      } else {
        go(a, [randPoint(a.sp, a.r)], () => stand(a, rand(6, 9), 'scan', 'eat', () => { finishEating(a); decide(a); }));
      }
      return;
    }
    const usable = world.points.filter(q => canUsePoint(a, q));
    const urgent = usable.filter(q => INTER(q.kind).npcUrgent);
    if (urgent.length) return usePoint(a, nearest(urgent, p.x, p.z, Infinity));
    if (a.litter) a.litter = false;

    const byKind = new Map();
    for (const q of usable) { if (!byKind.has(q.kind)) byKind.set(q.kind, []); byKind.get(q.kind).push(q); }
    const freeSeat = world.roundSeats.filter(s => !s.occ);
    const options = [['wander', 3], ['sit', freeSeat.length ? 1 : 0], ['watch', 1.5], ['look', 1], ...actionOptions(a)];
    byKind.forEach((list, kind) => options.push(['use:' + kind, INTER(kind).npcWeight]));
    const k = weighted(options);
    if (runOption(a, k)) return;
    if (k.startsWith('use:')) usePoint(a, pick(byKind.get(k.slice(4))));
    else if (k === 'wander') go(a, [randPoint(a.sp, a.r)], () => stand(a, rand(0.5, 2), 'scan'));
    else if (k === 'sit') goSit(a, pick(freeSeat), rand(5, 11));
    else if (k === 'watch') {
      const pool = world.plazaAnimals.length ? world.plazaAnimals : world.watchAnimals.length ? world.watchAnimals : world.animals;
      if (!pool.length) return stand(a, rand(2, 4), 'scan');
      const an = pick(pool), ap = an.g.position, ang = Math.atan2(p.z - ap.z, p.x - ap.x);
      go(a, [{ x: ap.x + Math.cos(ang) * 2.6, z: ap.z + Math.sin(ang) * 2.6 }], () => stand(a, rand(3, 7), faceAgent(a, an), 'point'));
    } else stand(a, rand(2, 4), 'scan');
  }
  function decideFollower(a) {
    const L = a.leader, lp = L.g.position, p = a.g.position;
    if (L.state === 'sit' && L.seat && L.seat.pair && !L.seat.pair.occ) return goSit(a, L.seat.pair, 999);
    const fx = Math.cos(L.heading), fz = -Math.sin(L.heading);
    const tx = lp.x + fz * 0.9 - fx * 0.4, tz = lp.z - fx * 0.9 - fz * 0.4;
    if (dist(tx, tz, p.x, p.z) > 0.5) go(a, [{ x: tx, z: tz }], () => decide(a), 1.2);
    else stand(a, rand(0.4, 1.2), () => L.heading, L.act === 'point' ? 'point' : null);
  }

  function updateTransit(a, dt) {
    const wp = a.transit[0];
    if (steer(a, wp.x, wp.z, a.speed, dt) < 0.15) {
      a.transit.shift();
      if (!a.transit.length) {
        const home = a.transitHome;
        a.transit = null; a.transitHome = null;
        joinSpace(a, home.sp, home.role);
        a.state = 'stand'; decide(a);
      }
    }
  }
  /** Giữ agent ở vị trí neo (nằm trên ghế, trên cỏ…). */
  function holdPlace(a, dt) {
    const p = a.g.position, pl = a.place;
    p.x = damp(p.x, pl.x, 6, dt); p.z = damp(p.z, pl.z, 6, dt);
    if (pl.heading != null) turnTo(a, pl.heading, dt * 2);
  }
  function update(a, dt) {
    a.timer -= dt; a.vel = 0;
    if (a.transit) return updateTransit(a, dt);
    const p = a.g.position;
    if (a.state === 'go') {
      const wp = a.route[0];
      a.ignore = wp.ignore || null;
      const spd = a.speed * (wp.slow ? 0.6 : 1) * (a.role === 'follower' ? 1.25 : 1);
      stalled(a, dt); // real progress: blocked by a bench or a fence it would walk on the spot
      const d = steer(a, wp.x, wp.z, spd, dt);
      if (d < 0.15) {
        a.route.shift();
        if (!a.route.length) { const then = a.then; a.then = null; then(); }
      } else if (a.timer <= 0 || a.stuck > 2) { releaseSeat(a); a.ignore = null; decide(a); }
    } else if (a.state === 'stand') {
      if (a.place) holdPlace(a, dt);
      else if (a.face === 'scan') {
        a.scanT -= dt;
        if (a.scanT <= 0) { a.scanH = a.heading + rand(-1.4, 1.4); a.scanT = rand(0.8, 2); }
        turnTo(a, a.scanH, dt * 0.4);
      } else if (a.face) turnTo(a, a.face(), dt * 0.7);
      if (a.act === 'point') {
        a.pointT -= dt;
        if (a.pointT <= 0) { a.pointing = a.pointing ? 0 : 1; a.pointT = a.pointing ? rand(0.8, 1.6) : rand(1.5, 4); }
      }
      if (a.timer <= 0) a.onEnd();
    } else if (a.state === 'sit') {
      turnTo(a, a.seat.h, dt);
      p.x = damp(p.x, a.seat.x, 6, dt); p.z = damp(p.z, a.seat.z, 6, dt);
      if (a.role === 'follower' && a.leader.state !== 'sit') a.timer = 0;
      if (a.timer <= 0) standUp(a);
    }
  }

  function syncHeld(a) {
    const want = a.tempItem || a.carry || a.handItem || (a.toolItem && Registry.items.has(a.toolItem) ? a.toolItem : null);
    if (a.heldId === want) return;
    if (a.held) a.held.visible = false;
    a.heldId = want; a.held = null;
    if (!want) return;
    let m = a.heldCache[want];
    if (!m) { m = grp(0, 0, 0, 0, 1, a.hand); Registry.items.get(want).model(m); a.heldCache[want] = m; a._nightLook = null; }
    m.visible = true; a.held = m;
  }
  /** Hành động "phủ" (vẫy tay, ăn…) chạy song song với di chuyển. */
  function tickOverlay(a, dt) {
    if (!a.overlay) return;
    a.overlay.t -= dt;
    if (a.overlay.t > 0) return;
    const d = Registry.actions.get(a.overlay.id);
    a.overlay = null;
    if (!d) return;
    if (d.onDone) d.onDone(a);
    const msg = a.controlled && resolve(d.doneToast, a);
    if (msg) UI.toast(msg);
  }
  function pose(a, dt, t) {
    const moving = a.vel > 0.05;
    const dStride = a.vel * dt * (TAU / 1.2), gait = gameData.gait, dtReal = dt / SIM_SPEED;
    a.stride += dStride;
    a.bobPh = a.bobPh === undefined ? a.stride : a.bobPh + bobStep(dStride, gait.maxStep); // the bob's own phase: a slow frame never jumps it, the legs keep the stride
    a.amp = damp(a.amp, moving ? 0.55 : 0, 10, dt);

    // trọng số từng tư thế (ngồi khi đang ở trạng thái 'sit'; ghế có thể chỉ định tư thế riêng, vd xích đu đung đưa)
    const target = a.state === 'sit' ? ((a.seat && a.seat.posture) || 'sit') : a.posture, pw = a.pw || (a.pw = {});
    let W = 0, lift = 0, top = null, topK = 0;
    Registry.postures.forEach((d, id) => {
      const k = pw[id] = damp(pw[id] || 0, id === target ? 1 : 0, d.blend, dt);
      if (k < 0.001) return;
      if (!d.walk) W += k; // a walking posture (carrying someone) keeps the legs stepping
      lift += d.lift * k + (d.yOffset ? d.yOffset(a, k, t) : 0);
      if (k > topK) { topK = k; top = d; }
    });
    W = Math.min(1, W);
    const sw = Math.sin(a.stride) * a.amp, up = 1 - W;
    a.legs[0].rotation.z = sw * up;
    a.legs[1].rotation.z = -sw * up;
    a.g.rotation.x = 0; a.g.rotation.z = 0;
    syncHeld(a);
    tickOverlay(a, dt);

    if (!a.map) {
      let a0 = -sw * 0.8, a1 = sw * 0.8;
      const act = (a.overlay && a.overlay.act) || a.act;
      const fn = act && Registry.armPoses.get(act);
      const v = fn ? fn(t, a) : null;
      if (Array.isArray(v)) [a0, a1] = v;
      else if (v != null) a0 = v;
      else if (top && topK > 0.5 && top.arms) [a0, a1] = top.arms;
      else if (a.carry || a.handItem) a0 = 0.75;
      a.arms[0].rotation.z = damp(a.arms[0].rotation.z, a0, 10, dt);
      a.arms[1].rotation.z = damp(a.arms[1].rotation.z, a1, 10, dt);
    }
    Registry.postures.forEach((d, id) => { const k = pw[id]; if (k > 0.001 && d.apply) d.apply(a, k, t); });
    if (a.rig) a.rig(a, dt, t); // a character built from data keeps her big head clear of her arms, blinks, shows her face (characters/character-model.js)
    // A whole-body move of the act (Registry.defineActBody): a jolt, a wobble… An overlay's act
    // counts first, as for the arms (a chaos event wobbles a walker who keeps walking)
    const bodyAct = (a.overlay && a.overlay.act) || a.act;
    const bodyFn = !a.map && bodyAct && Registry.actBodies.get(bodyAct);
    if (bodyFn) {
      const b = bodyFn(t, a) || {};
      lift += b.y || 0;
      a.g.rotation.x += b.rx || 0; a.g.rotation.z += b.rz || 0;
    }

    const wl = getWorld();
    // The step height under her feet is eased (stairs, planks, sills); a jump to another place or world is taken at once
    const x = a.g.position.x, z = a.g.position.z, jx = x - (a._lx === undefined ? x : a._lx), jz = z - (a._lz === undefined ? z : a._lz);
    const wid = wl ? (wl._wid || (wl._wid = ++_worldIds)) : 0, jumped = a._lw !== wid || a._ls !== a.sp.y || jx * jx + jz * jz > gait.snapM * gait.snapM;
    a._lw = wid; a._ls = a.sp.y; // numbers, never the world or the space themselves: a person that outlives a world must not keep it alive
    a._lx = x; a._lz = z;
    a._lift = easeLift(a._lift, wl && wl.lifts.length ? wl.liftAt(x, z) : 0, dtReal, gait, jumped);
    const gy = (a.groundY !== undefined ? a.groundY : a.sp.y) + a._lift;
    a._bobReach = bobReach(a._bobReach, a.controlled && _chaseView(), dtReal, gait);
    const standY = gy + bobWave(a.bobPh) * a._bobReach * (a.amp / 0.55);
    // Seated: the hip goes on the seat whatever the leg length (body shape, body-shapes.js sitDy)
    const anchorY = a.seat ? a.seat.y + (a.anchors ? a.anchors.sitDy * a.g.scale.y : 0) : (a.place && a.place.y != null ? a.place.y : gy);
    a.g.position.y = standY * (1 - W) + anchorY * W + lift;
    a.g.rotation.y = a.heading;
  }
  /**
   * Vendors wave while someone buys. A greeting host (the game booth) also turns to the player
   * within GREET_RANGE, waves, and says hello once each time they come near.
   */
  const GREET_RANGE = 6, GREET_TURN = 1.2;
  function poseVendor(v, dt, t, me) {
    let busy = v.points.some(s => s.occ && s.occ.act === 'buy');
    let yaw = v.baseYaw + Math.sin(t * 0.4) * (busy ? 0.05 : 0.35);
    if (v.greet) {
      const dx = me ? me.g.position.x - v.g.position.x : 0, dz = me ? me.g.position.z - v.g.position.z : 0;
      const near = !!me && !me.concealed && dx * dx + dz * dz < GREET_RANGE * GREET_RANGE;
      if (near) {
        busy = true;
        // The model looks down +x at rotation 0; it never turns its back to the counter
        yaw = v.baseYaw + clamp(wrapAngle(Math.atan2(-dz, dx) - v.baseYaw), -GREET_TURN, GREET_TURN);
        if (!v._greeted) {
          v._greeted = true;
          v.chat = { text: tt('play.chaoBanMoTro'), until: performance.now() / 1000 + 4 };
        }
      } else v._greeted = false;
      v.g.rotation.y = v.baseYaw + damp(wrapAngle(v.g.rotation.y - v.baseYaw), wrapAngle(yaw - v.baseYaw), 5, dt);
    } else v.g.rotation.y = yaw;
    v.arms[0].rotation.z = damp(v.arms[0].rotation.z, busy ? 0.9 + Math.sin(t * 6) * 0.4 : Math.sin(t * 0.7) * 0.1, 8, dt);
    v.arms[1].rotation.z = damp(v.arms[1].rotation.z, busy ? 0.6 : 0, 8, dt);
  }
  return { update, pose, poseVendor, decide, stand, go, goSit, joinSpace, releaseSeat, releaseSlot, faceAgent, finishEating, endActivity };
})();

export { AnimalAI, PersonAI };
