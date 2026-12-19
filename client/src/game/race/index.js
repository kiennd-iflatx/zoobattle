/**
 * Animal race on the client (server: server/src/race/index.js, rules: game-data `race`, plan 7.5).
 *
 * The server runs the race; this module draws it and holds the local player to its rules:
 *   - a race is a course: stops to reach in order, then back to the start line (shared/race-course).
 *     From the countdown to the result everyone in the room sees the chequered start/finish line,
 *     the start grid while it is being filled, and a ring on the ground at every stop. A racer's
 *     next ring is sun yellow with a bobbing arrow over it, the others faint with their number, the done
 *     ones gone. Built on `world.dynamicRoot` when the race appears, disposed when it is over;
 *   - the way is free (no corridor): a racer's own dashed line runs on the ground straight from
 *     them to their next ring, as the crow flies; finding the way round pens is theirs;
 *   - every racer rides their mount: the species model under them at its zoo size (only animals
 *     big enough to ride are mounts),
 *     animated by AnimalAI.pose as when it is called in its pen (for now), the person sitting
 *     on its back in the 'ride' posture, legs down its flanks, rising and falling with it;
 *   - the local racer (the game's `control`, read by player.js through game/games.js): the
 *     mount's speed (`mounts.<id>.speed`), its body
 *     radius (`mounts.<id>.bodyR`) against trees, benches and lamps instead of a walker's, no
 *     pushing, held on the grid slot for the last seconds before the start;
 *   - the minimap shows the rings, numbered, and a line to the next one.
 * Times are real seconds (performance.now), never game time (SIM_SPEED× real); only the mount's
 * animation runs in game time, like every animal.
 * The panel (game/race/panel.js) shows the lobby, the HUD and the result and calls the actions here.
 * The core reaches this module only through its `Games.define` entry at the bottom (game/games.js).
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { startOf, targetsOf, gridSlot, routeCourse, showBlock } from '@shared/race-course';
import { Network } from '../../network.js';
import { kit, B, grp, mergeParts } from '../../engine/kit.js';
import { C, SIM_SPEED } from '../config.js';
// Drawing riders on their mounts is shared with the arena (mounts.js)
import { MOUNTS, WALKER_R, setMount, placeRider, settleRider, mountBody, mountFootprint, noPush, rideSizesNow, riddenElsewhere, claimRiders } from '../mounts.js';
import { app, Player } from '../player.js';
import { getWorld, getEngine } from '../state.js';
import { Profile } from '../profile-state.js';
import { Settings } from '../settings.js';
import { Sound } from '../../audio/sound.js';
import { announceLobby } from '../../ui/lobby-notice.js';
import { worldNow } from '../ambience.js';
import { mapMarks } from '../map-marks.js';
import { drawPixelIcon } from '../../ui/icons.js';
import { sfxText, clearSfxText } from '../../ui/sfx-text.js';
import { Games } from '../games.js';
import { MatchMemory } from '../match-memory.js';
import * as Hooks from '../feature-hooks.js';
import { makeDots, fillDots, clearDots } from './map-dots.js';
import { formatBig } from '../../ui/big-number.js';
import { mountDef } from '@shared/race-mount';

import { t as tt } from '../../i18n.js';
const R = gameData.race;
export { MOUNTS, mountFootprint } from '../mounts.js';
// The rings of a route (pool indices from the server), cached by its key
const TARGETS = new Map();
const routeKey = route => (route && route.length ? route.join('-') : '');
function targetsFor(route) {
  const key = routeKey(route);
  if (!key) return null;
  if (!TARGETS.has(key)) TARGETS.set(key, targetsOf(R, routeCourse(R, route)));
  return TARGETS.get(key);
}
/** A route as its stops ({ stops: [{ name, at }] }), null before the countdown draws it. */
function routeStops(route) { return routeKey(route) ? routeCourse(R, route) : null; }
const START = startOf(R);
const RUNNING = new Set(['countdown', 'locked', 'racing']);
const DASH_SEC = gameData.race.dashSec;    // Nhảy xa: the leap (the server reads the same race.dashSec)
const HOP_SEC = 0.45;    // ...and the arc drawn over it
const HOP_M = 0.7;       // how high the mount hops
const SFX_NEAR_M = 26;   // comic words and sounds of other racers this close (quality low: SFX_NEAR_LOW_M)
const SFX_NEAR_LOW_M = 12;
const START_PAD = gameData.race.startPad; // before the start a rider keeps this far inside the start ring (the server reads the same)
const LIFT = 0.06;
// Dashed line to the next ring: dashes DASH_ON long every DASH_EVERY m, drifting towards it
const DASH_ON = 0.55, DASH_EVERY = 1, DASH_W = 0.22, DASH_MAX = 40, DASH_FADE = 8, DASH_SPEED = 1.6;

const nowMs = () => performance.now();

/* ── Late-bound: models, UI ───────────────────────────────────── */
let modelOf = () => null;
let localId = () => null;
let remoteModels = () => [];
let _UI = null;
function setDeps({ model, me, remotes, UI }) {
  if (model) modelOf = model;
  if (me) localId = me;
  if (remotes) remoteModels = remotes;
  if (UI) _UI = UI;
}

/* ── State ────────────────────────────────────────────────────── */
const S = {
  state: { phase: 'idle' },
  stateAt: 0,
  start: null,         // last RACE_START: { raceId, route, racers: [{ id, mount, slot }] }
  startAt: 0,          // local performance.now() of the start signal
  tick: null,          // last RACE_TICK
  result: null,        // last RACE_RESULT, shown until resultUntil
  resultUntil: 0,
  resultMine: false,   // I was in the race of S.result (its board stays till I close it)
  finishes: [],        // RACE_FINISH this race
  myStop: 0,           // rings I have done (RACE_STOP is faster than the next tick)
  lockedHeading: false,
};
/** My skill (M5b): when it is ready again, what it is doing now (the server's RACE_SKILL says). */
const SK = { readyAt: 0, readyIn: 0, pending: 0, boost: 0, boostUntil: 0, slow: 0, slowUntil: 0, dashUntil: 0, dashM: 0, dashLeft: 0, dashAt: 0, left: null };
const DOTS = makeDots(); // runners on the minimap, from RACE_TICK (cleared whenever the race is not racing)
const hops = new Map(); // racer id → { t0, until } of a leap (drawn on every screen)
const listeners = new Set();
let marked = false;
// (a held seat is back after a reload, MSG.RESUME: the race is on screen again, so nothing "stopped")
MatchMemory.alive('race', () => Race.joined && RUNNING.has(Race.phase));
const changed = () => {
  Hooks.emit('race.map'); // (the open Sở Thú map redraws its race marks at once)
  const on = Race.joined && RUNNING.has(Race.phase); // (a reload while it runs: the next page says the race stopped, game/match-memory.js)
  if (on) { marked = true; MatchMemory.mark('race'); } else if (marked) { marked = false; MatchMemory.clear('race'); }
  for (const fn of listeners) fn();
};

function myEntry() {
  const me = localId();
  return (S.state.racers || []).find(p => p.id === me) || null;
}
const targetsNow = () => targetsFor(S.state.route);

export const Race = {
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  get state() { return S.state; },
  get phase() { return S.state.phase || 'idle'; },
  /** This race's stops ({ stops }), null until the countdown draws them. */
  get course() { return routeStops(S.state.route); },
  get me() { return myEntry(); },
  /** In this race and still in it: a racer who gave up stays in the ranking ('left') but is out. */
  get joined() { const me = myEntry(); return !!me && me.status !== 'left'; },
  get isOrganizer() { return !!S.state.organizer && S.state.organizer.id === localId(); },
  /** In the race from the countdown to the end (mounted). */
  get riding() { return RUNNING.has(Race.phase) && Race.joined; },
  get result() { return S.result && nowMs() < S.resultUntil ? S.result : null; },
  /** The last result board of a race I was in, until I close it or the next race opens. */
  get board() { return S.resultMine && !RUNNING.has(Race.phase) && Race.phase !== 'invite' ? S.result : null; },
  /** My place, rings done and metres to the next one from the last tick: { rank, stop, leftM, done } or null. */
  get standing() {
    const me = localId();
    return S.tick ? S.tick.racers.find(r => r.id === me) || null : null;
  },
  /** How many rings I have done (stops, then the finish). */
  get myStop() { return S.myStop; },
  /** The ring I am heading for now ({ x, z, r, name, finish }), null when done or not racing. */
  get nextTarget() {
    const ts = targetsNow(), me = myEntry();
    if (!ts || !me || me.done || Race.phase !== 'racing') return null;
    return ts[S.myStop] || null;
  },
  get racerCount() { return (S.state.racers || []).filter(r => r.status !== 'left').length; },
  /** Racers home in this race (RACE_FINISH as they come: the state's racers list is not sent again on each finish). */
  get homeCount() { return new Set(S.finishes.map(f => f.id)).size; },
  /** Seconds left in the lobby (invite) or to the start (countdown, locked). */
  secondsLeft() {
    if (Race.phase === 'countdown' || Race.phase === 'locked') return Math.max(0, (S.startAt - nowMs()) / 1000);
    return Math.max(0, (S.state.left || 0) - (nowMs() - S.stateAt) / 1000);
  },
  /** Seconds since the start signal (0 before). */
  elapsed() { return S.startAt && nowMs() >= S.startAt ? (nowMs() - S.startAt) / 1000 : 0; },
  /** A stage show (the concert) a lobby opened now would run into: minutes until it is over, or 0. Day and night alike. */
  showWait() {
    return 0;
    const now = worldNow();
    const show = showBlock(gameData.venue, R, now);
    return show ? Math.max(1, Math.ceil((show.endMs - now) / 60000)) : 0;
  },
  /**
   * May I ride `id`? 'free' | 'companion' | 'rent' (with price) | null when not in this room.
   * The server decides; this only labels the buttons.
   */
  mountCost(id) {
    if (!R.mounts[id]) return gameData.spirits.species[id] && S.own && S.own.some(b => b.id === id) ? 'own' : null; // a Linh Thú: only one I own
    const m = R.mounts[id];
    if (m.free) return 'free';
    if (Profile.online && Profile.canWalkWith(id)) return 'companion';
    const w = getWorld();
    const here = !w || w.animals.some(a => a.type === id && !a.isPet);
    return here ? 'rent' : null;
  },

  open(mount) { Network.send(MSG.GAME, { game: 'race', type: 'open', payload: { mount } }); },
  join(mount) { Network.send(MSG.GAME, { game: 'race', type: 'join', payload: { mount } }); },
  setMount(mount) { Network.send(MSG.GAME, { game: 'race', type: 'mount', payload: { mount } }); },
  leave() {
    // Said here: once out, the race's own cards and toasts are no longer mine (the last racer leaving saw nothing)
    if (_UI && Race.joined) _UI.toast(Race.phase === 'racing' ? tt('play.banDaBoCuoc') : tt('play.banDaRoiSanh'));
    Network.send(MSG.GAME, { game: 'race', type: 'leave', payload: {} });
  },
  /** Preferred mount, remembered on this device. */
  get preferredMount() {
    const first = S.own && S.own.length ? S.own[0].id : MOUNTS[0].id; // (my Linh Thú first: the walking squad's, then the faster)
    try { const v = localStorage.getItem('zoo-race-mount'); return v && (R.mounts[v] || (S.own && S.own.some(b => b.id === v))) ? v : first; } catch { return first; }
  },
  /** My Linh Thú to ride (the server's 'mine': [{ id, s, team }], squad first); null until it answers. */
  get own() { return S.own; },
  setOwn(list) { S.own = Array.isArray(list) ? list.filter(b => b && gameData.spirits.species[b.id]) : null; },
  set preferredMount(id) { try { localStorage.setItem('zoo-race-mount', id); } catch { /* private mode */ } },
};

/* ── Local control (player.js reads it through games.js) ──────── */
/* `active` = `control` while riding, else null. No corridor: a racer goes where a walker may. */
let active = null;
const control = {
  busyMsg: tt('play.dangDuaThuDua'),
  plainView: true,      // the chase view steps aside for the usual booth camera (chase-aside.js)
  noPush: true,         // other walkers do not push a racer
  frozen() { return false; }, // nobody stands still: before the start the racers move about in the start ring (leash)
  /** The mount's speed with my skill now (boosted, roared at); the leap moves me on its own (updateSkill). */
  speedMult() {
    const me = myEntry(), m = me && mountDef(gameData, me.mount);
    if (!m || !(m.speed > 0)) return 1;
    const now = nowMs();
    let mult = m.speed;
    if (now < SK.boostUntil) mult *= 1 + SK.boost;
    if (now < SK.slowUntil) mult *= 1 - SK.slow;
    if (SK.tired) mult *= 1 - SK.tired;
    if (SK.chase) mult *= 1 + SK.chase;
    return mult;
  },
  /** Space: my mount's skill (the server checks the cooldown and the bamboo, and tells the room). */
  skill() { useSkill(); },
  /** Touch screens: the same skill as a big thumb button with its cooldown (ui/game-hud.js). */
  primary() {
    if (Race.phase !== 'racing') return null;
    const k = skillInfo(), me = myEntry();
    if (!k || !me || me.done || (Race.standing && Race.standing.done)) return null;
    return { label: k.item ? `${k.name} · 🎋 ${k.left}` : k.name, ready: k.ready, on: k.active, disabled: !!k.item && !(k.left > 0), run: useSkill };
  },
  /** A little more of the way ahead on screen while riding (Games fitArea). */
  fitArea: () => ({ r: 9 }),
  /** My mount wades through the river (race.traits wade: elephant, hippo, giraffe…); the server agrees (race.canWade). */
  wade() { const me = myEntry(), m = me && mountDef(gameData, me.mount); return !!m && (m.traits || []).some(t => R.traits[t] && R.traits[t].wade); },
  /**
   * Where I may go (the server holds it too, race.js leashOf): before the start inside the start
   * ring, once home before the race ends within finishLeashM of the finish. Not when I am still
   * far off (the server's move onto my slot is on its way).
   */
  leash() {
    let L = null;
    if (homeEarly()) L = { x: START.x, z: START.z, r: R.finishLeashM };
    else if ((Race.phase === 'countdown' || Race.phase === 'locked') && Race.joined && myEntry() && myEntry().slot !== null) L = { x: START.x, z: START.z, r: R.finishRadiusM - START_PAD };
    if (L && app.player && Math.hypot(app.player.g.position.x - L.x, app.player.g.position.z - L.z) > L.r + 6) return null;
    return L;
  },
};
/* ── Skills (M5b) ─────────────────────────────────────────────── */
const mountOf = id => { const r = (S.state.racers || []).find(p => p.id === id); return r ? r.mount : null; };
const modelOfRacer = id => (id === localId() ? app.player : remoteModels().find(m => m.remoteId === id) || null);
/** Is this racer close enough to me for their words and sounds (fewer on weak devices)? */
function nearMe(model) {
  if (!model || !app.player) return false;
  if (model === app.player) return true;
  const low = Settings.get('quality') === 'low';
  const p = model.g.position, q = app.player.g.position;
  return Math.hypot(p.x - q.x, p.z - q.z) <= (low ? SFX_NEAR_LOW_M : SFX_NEAR_M);
}
/** A comic word over a racer (if near), with its sound. */
function say(id, text, tone, sound) {
  const model = modelOfRacer(id);
  if (!text || !nearMe(model)) return;
  sfxText(model, text, tone, 2.3 + (model.rideLift || 0));
  if (sound) Sound.play(sound);
}
/** How many of a bag item the player has (the panda's bamboo, the item its skill eats). */
export const bagCount = item => {
  const st = Profile.state;
  return st && st.inventory ? st.inventory.reduce((n, e) => n + (e && e.item === item ? e.qty : 0), 0) : 0;
};

function useSkill() {
  if (Race.phase !== 'racing' || !Race.joined) return;
  const me = myEntry(), m = me && mountDef(gameData, me.mount), s = m && m.skill;
  if (!s || me.done || (Race.standing && Race.standing.done)) return;
  const now = nowMs();
  if (now < SK.readyAt || now < SK.pending) return;
  if (s.item && Profile.online && bagCount(s.item) === 0) {
    say(localId(), R.sfx.noBamboo, 'roof', 'error');
    if (_UI) _UI.toast(tt('play.hetTrongTuiDo', { p0: gameData.items[s.item].name }));
    SK.pending = now + 1200;
    return;
  }
  SK.pending = now + 500; // until the server answers
  Network.send(MSG.GAME, { game: 'race', type: 'skill', payload: {} });
}

/** For the race bar: my skill, how ready it is (0..1), bamboo left. */
export function skillInfo() {
  const me = myEntry(), m = me && mountDef(gameData, me.mount), s = m && m.skill;
  if (!s) return null;
  const now = nowMs();
  const ready = s.item ? 1 : SK.readyIn > 0 ? Math.min(1, Math.max(0, 1 - (SK.readyAt - now) / (SK.readyIn * 1000))) : 1;
  return { name: s.name, desc: s.desc, ready, item: s.item || null, left: s.item ? (SK.left !== null ? SK.left : bagCount(s.item)) : null, active: now < SK.boostUntil };
}

Network.on('onRaceSkill', (k) => {
  if (!k || !k.id) return;
  const now = nowMs(), mine = k.id === localId();
  if (mine) {
    if (k.kind === 'boost' || k.kind === 'eat' || (k.kind === 'roar' && k.boost)) { SK.boost = k.boost; SK.boostUntil = now + k.sec * 1000; }
    if (k.kind === 'dash') { SK.dashM = k.dashM || 0; SK.dashLeft = SK.dashM; SK.dashAt = now; SK.dashUntil = now + 1500; }
  }
  if (k.kind === 'dash') {
    hops.set(k.id, { t0: now, until: now + HOP_SEC * 1000 });
    setTimeout(() => say(k.id, R.sfx.land, 'sun'), HOP_SEC * 1000);
  }
  const mount = mountOf(k.id);
  const tone = k.kind === 'roar' ? 'roof' : mount === 'panda' ? 'leaf' : 'sun';
  const sound = k.kind === 'roar' ? null : k.kind === 'dash' ? 'whoosh' : k.kind === 'eat' ? 'crunch' : 'zoom';
  // the word from my own game data (the player's language): the server's copy is in its own one
  const def = mount ? mountDef(gameData, mount) : null, word = (def && def.skill && def.skill.sfx) || k.sfx;
  say(k.id, word, tone, sound);
  if (k.kind === 'roar' && nearMe(modelOfRacer(k.id)) && mount) Sound.animal(mount);
  for (const h of k.hit || []) {
    if (h.id === localId()) { SK.slow = h.slow; SK.slowUntil = now + h.sec * 1000; }
    setTimeout(() => say(h.id, R.sfx.roared, 'roof'), 180);
  }
  changed();
});

/**
 * Per frame: my leap carries me forward (as far as trees and walls let it). Plain bumps (into a
 * tree, another racer) have no comic word: only what changes another racer's race does.
 */
function updateSkill() {
  const now = nowMs(), me = app.player;
  // The leap counts metres, not time: a slow frame (or a phone that stutters) still lands it.
  // Small steps, so it never hops over a fence; stopped by anything in the way.
  if (me && active && SK.dashLeft > 0) {
    if (now > SK.dashUntil) SK.dashLeft = 0;
    // by the wall clock, not the frame's dt (clamped at 0.05 s, so a 5 fps phone would leap short)
    let go = Math.min(SK.dashLeft, SK.dashM * (now - SK.dashAt) / 1000 / DASH_SEC);
    SK.dashAt = now;
    SK.dashLeft -= go;
    const h = me.heading || 0, fx = Math.cos(h), fz = -Math.sin(h);
    while (go > 1e-3) {
      const s = Math.min(go, 0.3);
      go -= s;
      if (Player.nudge(me, fx * s, fz * s) < s * 0.5) { SK.dashLeft = 0; break; }
    }
  }
  updateTired(now);
  updateChase();
}

/**
 * Bám đuổi (hippo): +backHalfBoost while I am in the back half of the ranking (RACE_TICK, rank
 * greater than half of the racers still in). HỰ! over me when it kicks in (only on my screen).
 */
function updateChase() {
  const tr = myTraits(), st = Race.standing;
  let on = false;
  if (tr.backHalfBoost && Race.phase === 'racing' && st && !st.done && S.tick) {
    const inRace = S.tick.racers.filter(r => r.status !== 'left').length;
    on = st.rank > inRace / 2;
  }
  if (on && !SK.chase) say(localId(), R.sfx.chase, 'sun');
  SK.chase = on ? tr.backHalfBoost : 0;
}

/** Every trait of my mount merged into one object of effects (race.traits), as the server does. */
function myTraits() {
  const me = myEntry(), m = me && mountDef(gameData, me.mount);
  return Object.assign({}, ...((m && m.traits) || []).map(t => R.traits[t] || {}));
}

/**
 * Hụt hơi (lion, tiger): running on for `afterSec` real seconds without a stop of `restSec`
 * slows me by `slow` until I stop. Said with HỘC HỘC… over me (only on my screen: it changes
 * nobody else's race) and a toast the first time. The server counts the same, a little later.
 */
function updateTired(now) {
  const me = app.player, tr = myTraits();
  if (!me || !active || Race.phase !== 'racing' || !tr.afterSec) { SK.tired = 0; return; }
  const run = SK.run || (SK.run = { since: now, lastMove: now });
  if ((me.vel || 0) > 0.2) {
    if (now - run.lastMove >= tr.restSec * 1000) run.since = now;
    run.lastMove = now;
  }
  const tired = now - run.lastMove < tr.restSec * 1000 && now - run.since >= tr.afterSec * 1000;
  if (tired && !SK.tired) {
    SK.tiredSaid = 0;
    if (!SK.tiredTold && _UI) { SK.tiredTold = true; _UI.toast(tt('play.dungLaiNuaGiay', { p0: tr.name || tt('play.hutHoi') })); }
  }
  SK.tired = tired ? tr.slow : 0;
  if (tired && now - (SK.tiredSaid || 0) > 2500) { SK.tiredSaid = now; say(localId(), R.sfx.tired, 'roof'); }
}

/** Is (x, z) in the river (a water blocker of the map)? */
function inWater(x, z) {
  const w = getWorld();
  if (!w) return false;
  for (const o of w.playerObst) if (o.water && o.rect && x > o.rect[0] && x < o.rect[2] && z > o.rect[1] && z < o.rect[3]) return true;
  return false;
}

function homeEarly() {
  if (Race.phase !== 'racing') return false;
  const me = myEntry(), st = Race.standing, ts = targetsNow();
  return !!((me && me.done) || (st && st.done) || (ts && S.myStop >= ts.length));
}

function syncControl() {
  const want = Race.riding ? control : null;
  if (active !== want) {
    active = want;
    if (want && app.player) Player.endBusyOf(app.player);
    if (!want && app.player && app.player.posture === 'ride') app.player.posture = null;
    
  }
  // The mount's body is what bumps into trees, benches and lamps (player.js tryMove uses a.r):
  // a hippo does not get through a gap a zebra does
  const me = myEntry(), m = want && me ? mountDef(gameData, me.mount) : null;
  if (app.player) app.player.r = m && m.bodyR ? m.bodyR : WALKER_R;
}

/* ── Course drawing ───────────────────────────────────────────── */
let drawn = null; // { key, group, geos, mats, texs, rings: [{ mesh, mat, label, t }], beam }

function groundAt(x, z) {
  const w = getWorld();
  let y = null;
  if (w) for (const r of w.walk) if (x > r.x1 && x < r.x2 && z > r.z1 && z < r.z2 && r.y !== undefined) y = y === null ? r.y : Math.max(y, r.y);
  return (y === null ? 0 : y) + LIFT;
}

/** Flat quads collected into one geometry. */
function flatBuilder() {
  const pos = [];
  const v = (x, z) => pos.push(x, groundAt(x, z) + DECAL, z); // over the paving stones
  return {
    /** A strip from (ax, az) to (bx, bz), `w` wide. */
    strip(ax, az, bx, bz, w) {
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1e-3) return;
      const nx = -(bz - az) / len * w / 2, nz = (bx - ax) / len * w / 2;
      v(ax - nx, az - nz); v(bx - nx, bz - nz); v(bx + nx, bz + nz);
      v(ax - nx, az - nz); v(bx + nx, bz + nz); v(ax + nx, az + nz);
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    },
    get empty() { return pos.length === 0; },
  };
}

function flatMat(color, opacity) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}

const ringGeo = new THREE.RingGeometry(0.86, 1, 48); // scaled to each ring's radius
ringGeo.rotateX(-Math.PI / 2);
const beamGeo = new THREE.ConeGeometry(0.7, 1.4, 4).rotateX(Math.PI); // a small yellow arrow over the next ring (no light pillar)
// Paving stones rise up to 0.16 above the ground: rings and the finish strip go over them
const DECAL = 0.14;

/** 3×5 pixel digits (rows top to bottom), for the stop boards. */
const DIGITS = {
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'],
  3: ['###', '..#', '.##', '..#', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'],
  6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '###'],
};
const CREAM = 0xfff8e7, INK = 0x24262b, SUN = 0xffd23f, EDGE = 0x4a3320;

/**
 * A chequered panel of little boxes (no texture: a chequer drawn on a texture blurs and breaks up
 * at a slant), cols × rows squares of `cell`, `depth` thick, centred on the group's origin in its
 * x/y plane, merged into one mesh. Lying flat when `flat` (x/z plane). Cached by size.
 */
function chequer(parent, cols, rows, cell, depth, flat) {
  const g = grp(0, 0, 0, 0, 1, parent);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = (c - (cols - 1) / 2) * cell, v = (r - (rows - 1) / 2) * cell, col = (c + r) % 2 ? INK : CREAM;
    if (flat) B(cell, depth, cell, col, x, 0, v, g);
    else B(cell, cell, depth, col, x, v - cell / 2, 0, g);
  }
  mergeParts(g, `race-chequer|${cols}|${rows}|${cell}|${depth}|${flat ? 1 : 0}`);
  return g;
}

/** A pennant flag of stepped boxes (a pixel triangle) on the +x side of the group's origin. */
function pennant(parent, color, key) {
  const g = grp(0, 0, 0, 0, 1, parent);
  const steps = [[0.62, 0.16], [0.46, 0.12], [0.3, 0.12], [0.14, 0.12]]; // length, height, from the middle out
  B(steps[0][0], steps[0][1], 0.06, color, steps[0][0] / 2, -steps[0][1] / 2, 0, g);
  let up = steps[0][1] / 2, down = -steps[0][1] / 2;
  for (let i = 1; i < steps.length; i++) {
    const [len, h] = steps[i];
    B(len, h, 0.06, color, len / 2, up, 0, g); up += h;
    B(len, h, 0.06, color, len / 2, down - h, 0, g); down -= h;
  }
  mergeParts(g, 'race-pennant|' + key);
  return g;
}

/**
 * The finish ring, kit boxes only, the same from every side: racers spread out over the zoo and come
 * back from anywhere, so it has no line or way to face. A chequered band of two rows of squares
 * round the ring (lying over the paving), and in the middle a striped pole with four chequered flags
 * flying to the four sides and a sun-yellow knob, turning slowly. Drawn only, it blocks nobody.
 */
function finishRing(parent, t) {
  const g = grp(t.x, groundAt(t.x, t.z) - LIFT, t.z, 0, 1, parent);
  // Band: squares round the circle, each turned along it; the two rows alternate
  const band = grp(0, DECAL, 0, 0, 1, g);
  const cell = 0.36, n = Math.max(16, Math.round(2 * Math.PI * t.r / cell / 2) * 2);
  for (let row = 0; row < 2; row++) {
    const r = t.r - cell * (row + 0.5), w = 2 * Math.PI * r / n + 0.01;
    for (let k = 0; k < n; k++) {
      const ang = (k + 0.5) / n * Math.PI * 2;
      const m = B(w, 0.05, cell, (k + row) % 2 ? INK : CREAM, Math.cos(ang) * r, 0, Math.sin(ang) * r, band);
      m.rotation.y = -ang + Math.PI / 2;
    }
  }
  mergeParts(band, `race-finish-band|${t.r}|${n}`);
  // Pole in the middle
  const H = 3.2, segs = 6, seg = (H - 0.3) / segs;
  const pole = grp(0, 0, 0, 0, 1, g);
  B(0.8, 0.3, 0.8, C.STONE, 0, 0, 0, pole);
  for (let i = 0; i < segs; i++) B(0.26, seg, 0.26, i % 2 ? CREAM : C.ROOF, 0, 0.3 + i * seg, 0, pole);
  B(0.4, 0.12, 0.4, C.WOOD_D, 0, H, 0, pole);
  mergeParts(pole, 'race-finish-pole');
  // Four chequered flags on a turning head
  const head = grp(0, H - 0.15, 0, 0, 1, g);
  for (let q = 0; q < 4; q++) {
    const arm = grp(0, 0, 0, q * Math.PI / 2, 1, head);
    const flag = grp(0.13 + 0.42, 0, 0, 0, 1, arm);
    chequer(flag, 3, 2, 0.28, 0.06, false);
  }
  const knob = B(0.3, 0.3, 0.3, SUN, 0, H + 0.12, 0, g);
  knob.rotation.y = Math.PI / 4;
  return { g, head };
}

/**
 * A stop marker: a wooden pole in the middle of the ring with a red pennant at the top and a sign board
 * below it, the stop's number in pixel boxes (3×5 digits) on a cream face in a dark wooden frame.
 * The board turns to the camera so the number always reads; for the next stop the pennant turns sun
 * yellow and the board bobs.
 */
const BOARD_Y = 1.95, PIX = 0.15;
function stopMarker(parent, t, n) {
  // In the middle of the ring (drawn only: riders go through it)
  const g = grp(t.x, groundAt(t.x, t.z) - LIFT, t.z, 0, 1, parent);
  B(0.5, 0.2, 0.5, C.STONE, 0, 0, 0, g);
  B(0.14, 3.2, 0.14, C.WOOD, 0, 0.2, 0, g);
  B(0.22, 0.1, 0.22, C.WOOD_D, 0, 3.4, 0, g);
  mergeParts(g, 'race-stop-pole');
  const flags = [C.ROOF, SUN].map((col, i) => {
    const f = pennant(g, col, i ? 'sun' : 'red');
    f.position.set(0.07, 3.05, 0);
    return f;
  });
  flags[1].visible = false;
  // Sign board: its face is in the x/y plane, front towards +z
  const board = grp(0, BOARD_Y, 0, 0, 1, g);
  // It always turns its front (+z) to the camera, so the number is on the front only. It hangs in
  // front of the pole (BZ), which would otherwise show through the middle of the number
  const W = 0.9, H = 1.2, D = 0.16, BZ = 0.07 + D / 2 + 0.01;
  B(W, H, D, CREAM, 0, -H / 2, BZ, board);
  B(W + 0.16, 0.1, D + 0.04, EDGE, 0, H / 2, BZ, board);
  B(W + 0.16, 0.1, D + 0.04, EDGE, 0, -H / 2 - 0.1, BZ, board);
  B(0.08, H, D + 0.04, EDGE, -W / 2 - 0.04, -H / 2, BZ, board);
  B(0.08, H, D + 0.04, EDGE, W / 2 + 0.04, -H / 2, BZ, board);
  DIGITS[n % 10].forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (ch === '#') B(PIX, PIX, 0.04, EDGE, (rx - 1) * PIX, (2 - ry) * PIX - PIX / 2, BZ + D / 2 + 0.01, board);
  }));
  mergeParts(board, 'race-stop-board|' + n);
  return { g, board, flags };
}

function buildCourse(route, withGrid) {
  const ts = targetsFor(route), w = getWorld();
  if (!ts || !w) return null;
  const group = new THREE.Group();
  group.name = 'race-course';
  const geos = [], mats = [], texs = [];
  const st = START;

  // Start grid boxes while it is being filled
  if (withGrid) {
    const white = flatBuilder();
    for (let k = 0; k < R.maxRacers; k++) {
      const sl = gridSlot(st, k, R.grid, R.maxRacers), hx = 0.4, hz = 0.32;
      const c = (a, b) => [sl.x + sl.dx * a - sl.dz * b, sl.z + sl.dz * a + sl.dx * b];
      const corners = [c(-hx, -hz), c(hx, -hz), c(hx, hz), c(-hx, hz)];
      for (let q = 0; q < 4; q++) { const [ax, az] = corners[q], [bx, bz] = corners[(q + 1) % 4]; white.strip(ax, az, bx, bz, 0.07); }
    }
    const geo = white.geometry(), mat = flatMat(0xfff8e7, 0.9);
    geos.push(geo); mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 2;
    group.add(m);
  }

  // The finish ring round the start (its band and flag pole show all race long)
  const finish = finishRing(group, ts[ts.length - 1]);

  // A ring on the ground at every stop and round the finish; the stops get their number
  const rings = ts.map((t, i) => {
    const mat = flatMat(0xfff8e7, 0.4);
    mats.push(mat);
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.scale.setScalar(t.r);
    mesh.position.set(t.x, groundAt(t.x, t.z) + DECAL, t.z);
    mesh.renderOrder = 2;
    group.add(mesh);
    const label = t.finish ? null : stopMarker(group, t, i + 1);
    return { mesh, mat, label, t };
  });

  // The arrow over the next ring (one, moved from ring to ring)
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  mats.push(beamMat);
  const beam = new THREE.Mesh(beamGeo, beamMat);
  beam.visible = false;
  group.add(beam);

  w.dynamicRoot.add(group);
  return { group, geos, mats, texs, rings, beam, finish };
}

/**
 * Ring looks for this frame: for a racer the next ring is sun yellow with the beam, the ones ahead
 * faint with their number, the done ones hidden; the finish ring only shows once it is next.
 * Someone watching sees every stop faint and numbered.
 */
function updateRings(t) {
  if (!drawn) return;
  const eng = getEngine(), cam = eng && eng.camera;
  if (drawn.finish) drawn.finish.head.rotation.y = t * 0.6; // the flags turn slowly: no side is the front
  // Home early: a faint ring shows how far I may wander until the race ends (control.leash)
  const home = homeEarly();
  if (home && !drawn.leash) {
    const mat = flatMat(0xfff8e7, 0.35);
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.scale.setScalar(R.finishLeashM);
    mesh.position.set(START.x, groundAt(START.x, START.z) + DECAL, START.z);
    mesh.renderOrder = 2;
    drawn.group.add(mesh); drawn.mats.push(mat);
    drawn.leash = mesh;
  }
  if (drawn.leash) drawn.leash.visible = !!home;
  const me = myEntry(), racing = !!me && Race.phase === 'racing' && !me.done;
  const next = racing ? S.myStop : -1;
  for (let i = 0; i < drawn.rings.length; i++) {
    const r = drawn.rings[i];
    const done = racing ? i < next : !!me && me.done;
    const isNext = i === next;
    const show = !done && (!r.t.finish || isNext || (!me && Race.phase === 'racing'));
    r.mesh.visible = !!show;
    if (r.label) {
      const L = r.label;
      L.g.visible = !!show;
      L.flags[0].visible = !isNext; L.flags[1].visible = !!isNext;
      L.flags[isNext ? 1 : 0].rotation.y = Math.sin(t * 5 + i) * 0.25; // flapping
      // the board faces the camera; the next one bobs
      if (cam) L.board.rotation.y = Math.atan2(cam.position.x - L.g.position.x - drawn.group.position.x, cam.position.z - L.g.position.z - drawn.group.position.z);
      L.board.position.y = BOARD_Y + (isNext ? Math.abs(Math.sin(t * 3)) * 0.12 : 0);
    }
    if (!show) continue;
    r.mat.color.setHex(isNext ? 0xffd23f : 0xfff8e7);
    r.mat.opacity = isNext ? 0.75 + 0.15 * Math.sin(t * 4) : 0.4;
  }
  const tgt = next >= 0 ? drawn.rings[next] : null;
  drawn.beam.visible = !!tgt;
  if (tgt) { const k = performance.now() / 1000; drawn.beam.position.set(tgt.t.x, groundAt(tgt.t.x, tgt.t.z) + 3.4 + Math.sin(k * 4) * 0.3, tgt.t.z); drawn.beam.rotation.y = k * 2; }
}

function clearCourse() {
  if (!drawn) return;
  if (drawn.group.parent) drawn.group.parent.remove(drawn.group);
  for (const geo of drawn.geos) geo.dispose();
  for (const m of drawn.mats) m.dispose();
  for (const tx of drawn.texs) tx.dispose();
  drawn = null;
}

function syncCourse() {
  const phase = Race.phase;
  const route = routeKey(S.state.route);
  // Only for a racer: to someone just walking by, a race's numbered posts and rings on the paths meant nothing
  // (the racers running past show the race; the lobby notice and the 🎮 card say where to join)
  const show = !!route && !!myEntry() && (RUNNING.has(phase) || (phase === 'result' && Race.result));
  const grid = phase === 'countdown' || phase === 'locked';
  const key = show ? `${S.state.raceId}|${route}|${grid}` : null;
  if (drawn && drawn.key === key) return;
  clearCourse();
  if (!key) return;
  drawn = buildCourse(S.state.route, grid);
  if (drawn) drawn.key = key;
}

/* ── My dashed line to the next ring ──────────────────────────── */
// Fixed number of dashes, their corners moved every frame; far ones narrow to nothing
const DASHES = Math.ceil(DASH_MAX / DASH_EVERY) + 1;
let dash = null;
function dashMesh() {
  if (dash) return dash;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DASHES * 6 * 3), 3));
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  dash = { mesh, geo, mat };
  return dash;
}

function updateDash(t) {
  const tgt = Race.nextTarget, p = app.player, w = getWorld();
  if (!tgt || !p || !w) { if (dash && dash.mesh.parent) dash.mesh.parent.remove(dash.mesh); return; }
  const d = dashMesh();
  if (d.mesh.parent !== w.dynamicRoot) w.dynamicRoot.add(d.mesh);
  const px = p.g.position.x, pz = p.g.position.z;
  const dx = tgt.x - px, dz = tgt.z - pz, dist = Math.hypot(dx, dz);
  const len = Math.min(DASH_MAX, Math.max(0, dist - tgt.r * 0.5));
  const ux = dist > 1e-3 ? dx / dist : 0, uz = dist > 1e-3 ? dz / dist : 0;
  const nx = -uz, nz = ux;
  const arr = d.geo.attributes.position.array;
  const shift = (t * DASH_SPEED) % DASH_EVERY;
  let k = 0;
  const put = (x, z, y) => { arr[k++] = x; arr[k++] = y; arr[k++] = z; };
  for (let i = 0; i < DASHES; i++) {
    const a = 0.9 + i * DASH_EVERY + shift, b = Math.min(a + DASH_ON, len);
    // Narrow at the far end (fade) and at the very start, under the mount
    const fade = Math.min(1, (len - a) / DASH_FADE, len > DASH_FADE ? 1 : len / DASH_FADE);
    const hw = a < b && fade > 0 ? DASH_W / 2 * fade : 0;
    const ax = px + ux * a, az = pz + uz * a, bx = px + ux * b, bz = pz + uz * b;
    // over the paving stones (they rise up to 0.16), or the dashes sink under them here and there
    const ya = groundAt(ax, az) + DECAL, yb = groundAt(bx, bz) + DECAL;
    put(ax - nx * hw, az - nz * hw, ya); put(bx - nx * hw, bz - nz * hw, yb); put(bx + nx * hw, bz + nz * hw, yb);
    put(ax - nx * hw, az - nz * hw, ya); put(bx + nx * hw, bz + nz * hw, yb); put(ax + nx * hw, az + nz * hw, ya);
  }
  d.geo.attributes.position.needsUpdate = true;
}

function clearDash() {
  if (!dash) return;
  if (dash.mesh.parent) dash.mesh.parent.remove(dash.mesh);
  dash.geo.dispose(); dash.mat.dispose();
  dash = null;
}

/* ── A ring reached: it bursts out and fades ──────────────────── */
const bursts = [];
function ringBurst(t) {
  const w = getWorld();
  if (!w) return;
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(ringGeo, mat);
  mesh.position.set(t.x, groundAt(t.x, t.z) + DECAL, t.z);
  mesh.scale.setScalar(t.r);
  w.dynamicRoot.add(mesh);
  bursts.push({ mesh, mat, r: t.r, age: 0 });
}
/**
 * Someone home: a handful of little boxes (sun, red, cream) jump out of the finish ring's middle,
 * spin and fall back, gone in 1.2 s. One geometry and three materials per burst, disposed after.
 */
const pops = [];
function finishPop(t) {
  const w = getWorld();
  if (!w) return;
  const count = Settings.get('quality') === 'low' ? 9 : 15;
  const geo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
  const mats = [SUN, C.ROOF, CREAM].map(color => kit.toonMat({ color }));
  const y0 = groundAt(t.x, t.z) + 3.2;
  const parts = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mats[i % 3]);
    const ang = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 2;
    m.position.set(t.x, y0, t.z);
    w.dynamicRoot.add(m);
    parts.push({ m, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy: 2.5 + Math.random() * 2.5, spin: (Math.random() - 0.5) * 12 });
  }
  pops.push({ parts, geo, mats, age: 0 });
}
function updateBursts(dt) {
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i];
    p.age += dt;
    const life = 1.2, k = p.age / life;
    for (const q of p.parts) {
      q.vy -= 9 * dt;
      q.m.position.x += q.vx * dt; q.m.position.y += q.vy * dt; q.m.position.z += q.vz * dt;
      q.m.rotation.x += q.spin * dt; q.m.rotation.z += q.spin * 0.7 * dt;
      q.m.scale.setScalar(k > 0.7 ? Math.max(0.01, (1 - k) / 0.3) : 1); // shrink in the last 30%
    }
    if (k >= 1) {
      for (const q of p.parts) if (q.m.parent) q.m.parent.remove(q.m);
      p.geo.dispose(); p.mats.forEach(m => m.dispose());
      pops.splice(i, 1);
    }
  }
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.age += dt;
    const k = Math.min(1, b.age / 0.6);
    b.mesh.scale.setScalar(b.r * (1 + k * 0.7));
    b.mat.opacity = 0.9 * (1 - k);
    if (k >= 1) { if (b.mesh.parent) b.mesh.parent.remove(b.mesh); b.mat.dispose(); bursts.splice(i, 1); }
  }
}

/* ── Minimap: rings, numbered, and a line to my next one ──────── */
mapMarks.add((ctx, toBg, k) => {
  const ts = targetsNow();
  if (!ts || !RUNNING.has(Race.phase)) return;
  const me = myEntry(), next = me && Race.phase === 'racing' && !me.done ? S.myStop : -1;
  const p = app.player;
  // Home early: every ring is done (next = ts.length) while the others still race, so no next one
  if (ts[next] && p) {
    const [ax, ay] = toBg(p.g.position.x, p.g.position.z), [bx, by] = toBg(ts[next].x, ts[next].z);
    ctx.save(); ctx.setLineDash([5 * k, 4 * k]); ctx.lineWidth = 2.4 * k; ctx.strokeStyle = '#c7950f';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.restore();
  }
  // one font for every ring's number (set once: a canvas parses the font string on each assignment)
  ctx.font = `800 ${Math.round(9 * k)}px Nunito, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 2 * k; ctx.strokeStyle = '#4a3320';
  ts.forEach((t, i) => {
    if (me && next >= 0 && i < next) return;
    if (t.finish && next !== i) return;
    const [x, y] = toBg(t.x, t.z), rr = 7 * k;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, 7);
    ctx.fillStyle = i === next ? '#ffd23f' : '#fff8e7'; ctx.fill();
    ctx.stroke();
    if (t.finish) { const px = Math.max(1, Math.round(k)); drawPixelIcon(ctx, 'race', Math.round(x - 6 * px), Math.round(y - 6 * px), px); return; }
    ctx.fillStyle = '#4a3320';
    ctx.fillText(String(i + 1), x, y + 0.5 * k);
  });
});

/* Sở Thú's map panel (plaza/map-panel.js) asks, never importing this game: the runners and the rings of the round on now.
   The answer holds no world or room reference (a coarse x, z per runner and the course's rings); null when no round runs. */
const mapNow = { phase: 'idle', dots: DOTS, rings: null, next: -1, me: null };
Hooks.define('race.map', () => {
  const phase = Race.phase;
  if (!RUNNING.has(phase)) return null;
  const me = myEntry();
  mapNow.phase = phase; mapNow.rings = targetsNow(); mapNow.me = localId();
  mapNow.next = me && phase === 'racing' && !me.done ? S.myStop : -1;
  if (phase !== 'racing') clearDots(DOTS);
  return mapNow.rings ? mapNow : null;
});

let devMount = null; // __zoo.race.mount(id): ride outside a race (dev preview)
// Racers are the race's riders: a Linh Thú ride (game/spirit-ride.js) never draws over them
claimRiders('race', id => RUNNING.has(Race.phase) && (S.state.racers || []).some(r => r.id === id && r.status !== 'left'));

function updateMounts(dt) {
  const ids = new Map();
  if (RUNNING.has(Race.phase)) for (const r of S.state.racers || []) if (r.status !== 'left') ids.set(r.id, r.mount);
  const me = localId();
  const models = [];
  if (app.player) models.push([me, app.player]);
  for (const m of remoteModels()) models.push([m.remoteId, m]);
  // Animals move and animate in game time (app.js poses them with dt × SIM_SPEED), riders too
  const sdt = dt * SIM_SPEED, t = nowMs() / 1000;
  for (const [id, m] of models) {
    // not racing, nothing under them: nothing to do (and asking the other games costs a search per player)
    if (!ids.has(id) && m !== app.player && !m._mount && m.posture !== 'ride') continue;
    if (!ids.has(id) && riddenElsewhere(id, 'race')) continue; // riding in another game (the arena)
    const species = ids.get(id) || (m === app.player && devMount) || null;
    setMount(m, species);
    if (!species || !m._mount) {
      if (m !== app.player && m.posture === 'ride') m.posture = null;
      continue;
    }
    const a = placeRider(m, sdt, t), p = m.g.position;
    // Nhảy xa: the mount and its rider hop along an arc
    const hop = hops.get(id);
    if (hop) {
      const now = nowMs();
      if (now >= hop.until) hops.delete(id);
      else a.g.position.y += Math.sin(Math.PI * (now - hop.t0) / (hop.until - hop.t0)) * HOP_M;
    }
    settleRider(m); // the back rises and falls with the stride
    // Into the river on a wading mount: ÙM!
    const wet = inWater(p.x, p.z);
    if (wet && !m._inWater && Race.phase === 'racing') say(id, R.sfx.splash, 'water', 'splash');
    m._inWater = wet;
  }
  bumpRacers();
}

/**
 * Racers do not ride through each other: as walkers do (player.js pushAgent), our racer nudges
 * another racer's model aside on this screen only, here body to body. It runs after the remote
 * riders were smoothed towards the server and the mounts placed under them, so what is drawn this
 * frame never overlaps; the nudge stays in the model and the smoothing eases it back.
 */
function bumpRacers() {
  if (!active || !app.player) return;
  const me = mountBody(app.player);
  if (!me) return;
  for (const b of remoteModels()) {
    const o = mountBody(b);
    if (!o) continue;
    const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz), m = me.r + o.r;
    if (d >= m) continue;
    // Right on top of each other: push sideways to our heading
    const h = app.player.heading || 0;
    const ux = d > 1e-4 ? dx / d : Math.sin(h), uz = d > 1e-4 ? dz / d : Math.cos(h), ov = m - d;
    // Nhỏ gọn (baby elephant, race.traits compact): it is not pushed aside, I bounce off it instead
    if (noPush(b._mount.type)) { Player.nudge(app.player, -ux * ov, -uz * ov); continue; }
    b.g.position.x += ux * ov; b.g.position.z += uz * ov;
    b._mount.g.position.x += ux * ov; b._mount.g.position.z += uz * ov;
  }
}

/* ── Server messages ──────────────────────────────────────────── */

/** My rings done: the furthest of what the state, the ticks and RACE_STOP said (they arrive out of step). */
function syncMyStop() {
  const me = myEntry(), t = Race.standing;
  const v = Math.max(me && typeof me.stop === 'number' ? me.stop : 0, t && typeof t.stop === 'number' ? t.stop : 0);
  if (v > S.myStop) S.myStop = v;
}

const onRaceState = (s) => {
  const prev = S.state;
  S.state = s && s.phase ? s : { phase: 'idle' };
  S.stateAt = nowMs();
  if (typeof S.state.startIn === 'number') S.startAt = nowMs() + S.state.startIn * 1000;
  const phase = S.state.phase, me = localId();
  const newRace = S.state.raceId && S.state.raceId !== prev.raceId;
  if (newRace) S.myStop = 0;
  if (phase === 'invite' && newRace && S.state.organizer && S.state.organizer.id !== me) announceLobby(S.state.announce, { icon: '🏁', text: tt('play.moSanhDuaThu', { name: S.state.organizer.name }), game: 'race' });
  if (phase !== prev.phase || newRace) onPhase(prev);
  syncMyStop();
  syncControl();
  syncCourse();
  changed();
};
Network.on('onRaceState', onRaceState);

function onPhase(prev) {
  const phase = Race.phase, joined = Race.joined;
  if (phase !== 'racing') clearDots(DOTS);
  if (phase === 'countdown' && joined && prev.phase !== 'countdown') {
    Sound.play('success');
    if (_UI) _UI.toast(tt('play.duNguoiRoiBan'));
  } else if (phase === 'locked' && joined) {
    // Rent paid, mounts fixed; the racers keep moving about inside the start ring
  } else if (phase === 'racing' && joined) {
    Sound.play('alarm');
    const first = targetsNow();
    if (_UI) _UI.toast(first ? tt('play.chayDiem1', { p0: first[0].name }) : tt('play.chay'));
  }
  if (phase === 'idle' || phase === 'invite') { S.tick = null; S.finishes = []; S.myStop = 0; }
  if (phase === 'countdown' && prev.phase !== 'countdown') { S.tick = null; S.finishes = []; S.result = null; S.resultMine = false; S.myStop = 0; }
  // A new race: the skill is ready at the start, nothing carries over
  if (phase === 'racing' && prev.phase !== 'racing') Object.assign(SK, { readyAt: 0, readyIn: 0, pending: 0, boostUntil: 0, slowUntil: 0, dashUntil: 0, dashLeft: 0, left: null, tired: 0, chase: 0, run: null, tiredTold: false });
}

Network.on('onRaceStart', (s) => {
  S.start = s;
  if (typeof s.startIn === 'number') S.startAt = nowMs() + s.startIn * 1000;
  changed();
});

Network.on('onRaceTick', (t) => {
  S.tick = t;
  if (Race.phase === 'racing') fillDots(DOTS, t); else clearDots(DOTS);
  syncMyStop();
  changed();
});

Network.on('onRaceStop', (s) => {
  if (!s || s.id !== localId()) return;
  const ts = targetsNow();
  if (!ts || s.stop <= S.myStop) return;
  const reached = ts[s.stop - 1];
  S.myStop = s.stop;
  if (reached) ringBurst(reached);
  Sound.play('coin');
  const stops = ts.length - 1, next = ts[s.stop];
  if (_UI) _UI.toast(next && !next.finish ? tt('play.diemTiep', { stop: s.stop, stops, name: next.name }) : tt('play.diemVeVachDich', { stop: s.stop, stops }));
  changed();
});

Network.on('onRaceFinish', (f) => {
  S.finishes.push(f);
  say(f.id, R.sfx.finish, 'sun');
  const fin = targetsNow();
  if (fin && drawn) finishPop(fin[fin.length - 1]);
  if (f.id === localId()) {
    const ts = targetsNow();
    if (ts) { S.myStop = ts.length; ringBurst(ts[ts.length - 1]); }
    Sound.play(f.rank === 1 ? 'fanfare' : 'success');
    if (_UI) _UI.toast(tt('play.veDichHangGiay', { rank: f.rank, p1: (f.timeMs / 1000).toFixed(1) }));
  } else if (Race.joined && _UI) _UI.toast(tt('play.veDichHang', { name: f.name, rank: f.rank }));
  changed();
});

Network.on('onRaceResult', (r) => {
  if (r.cancelled) {
    if (_UI && r.reason && (Race.joined || Race.isOrganizer)) _UI.toast(`🏁 ${r.reason}`);
    S.result = null; S.resultMine = false;
    changed();
    return;
  }
  S.result = r;
  S.resultUntil = nowMs() + R.resultSec * 1000;
  const mine = (r.ranking || []).find(x => x.id === localId());
  S.resultMine = !!mine && mine.status !== 'left'; // (the board stays until I close it: a race I did not finish ends with a word, not a blink)
  if (S.resultMine && _UI && mine.status !== 'done') _UI.toast(tt('racep.timeUp'));
  changed();
});

Network.on('onGameResult', (r) => {
  if (!r || typeof r.op !== 'string' || !r.op.startsWith('race_')) return;
  if (r.op === 'race_skill') {
    SK.pending = 0;
    if (r.ok) { SK.readyIn = r.readyIn || 0; SK.readyAt = nowMs() + SK.readyIn * 1000; if (r.left !== null && r.left !== undefined) SK.left = r.left; }
    else if (r.code === 'noItem') { SK.left = 0; say(localId(), R.sfx.noBamboo, 'roof', 'error'); }
  }
  if (!r.ok && r.reason && _UI) _UI.toast(r.reason);
  // The weekly race table (race-board.js): points for the racers beaten, a new best pace
  if (r.op === 'race_board' && r.ok && _UI) {
    if (r.points > 0) _UI.toast(tt('play.diemDuaTuanBang', { points: r.points }));
    if (r.newBest) _UI.toast(tt('play.kyLucTocDo'));
  }
  if (r.op === 'race_rent' && r.ok && _UI) _UI.toast(tt('play.daThue2', { p0: gameData.species[r.mount].name, p1: formatBig(r.price) }));
  changed();
});

/* ── Per frame (multiplayer.js) ───────────────────────────────── */
function updateRace(dt) {
  if (Race.phase === 'idle' && !drawn && !S.result && !bursts.length && !pops.length && !devMount) return;
  // Put in the start ring at the countdown: whatever I was doing (sitting, an action) stops
  const inRing = !!(active && app.player && (Race.phase === 'countdown' || Race.phase === 'locked'));
  if (inRing && !S.lockedHeading) { S.lockedHeading = true; Player.endBusyOf(app.player); }
  else if (!inRing) S.lockedHeading = false;
  if (Race.phase === 'result' && !Race.result && drawn) syncCourse();
  const t = nowMs() / 1000;
  updateSkill();
  updateMounts(dt);
  updateRings(t);
  updateDash(t);
  updateBursts(dt);
}

/** Leaving the room (or a reconnect): nothing of the race stays. */
function resetRace() {
  S.state = { phase: 'idle' };
  clearDots(DOTS);
  S.start = null; S.tick = null; S.result = null; S.resultMine = false; S.finishes = []; S.startAt = 0; S.myStop = 0;
  Object.assign(SK, { readyAt: 0, readyIn: 0, pending: 0, boostUntil: 0, slowUntil: 0, dashUntil: 0, dashLeft: 0, left: null, tired: 0, chase: 0, run: null, tiredTold: false });
  hops.clear();
  clearSfxText();
  if (active) { active = null; }
  if (app.player) { setMount(app.player, null); if (app.player.posture === 'ride') app.player.posture = null; app.player.r = WALKER_R; }
  for (const m of remoteModels()) setMount(m, null);
  clearCourse();
  clearDash();
  changed();
}

/** Dev console (`__zoo.race`, via the Games entry): look at a mount and a course without a race. */
const raceDev = {
  /** Ride `species` (null: get off) to check its size and the seat. */
  mount(species) { devMount = species || null; setMount(app.player, devMount); if (app.player) app.player.posture = devMount ? 'ride' : null; },
  /** Run the mounts one frame without a race (offline previews). */
  tick(dt) { updateMounts(dt); },
  /** Show a course (id) with its start grid; no id clears it. */
  course(id) { clearCourse(); if (id) { drawn = buildCourse(id, true); if (drawn) { drawn.key = 'dev'; updateRings(0); } } },
  targets: id => TARGETS.get(id),
  sizes: rideSizesNow,
};

/* ── Game Registry entry: everything the core reaches (game/games.js) ── */
const tipReady = () => Race.joined && (Race.phase === 'invite' || Race.phase === 'countdown');
const tipGo = () => Race.joined && Race.phase === 'racing';
Games.define({
  id: 'race',
  order: 20,
  control: () => active,
  joined: () => Race.joined && (Race.phase === 'invite' || RUNNING.has(Race.phase)),
  setDeps,
  update: updateRace,
  reset: resetRace,
  // MSG.RESUME of a held seat (a reload in the lobby or the run): the rings and the table are asked for again (the server keeps the racer: slot, mount, run); idempotent
  resume: () => Network.send(MSG.GAME, { game: 'race', type: 'sync', payload: {} }),
  // Rings under a rider (ui/player-icons.js) go round the mount's body
  footprint: mountFootprint,
  tips: [{ id: 'race_ready', when: tipReady }, { id: 'race_go', when: tipGo }],
  tipButtons: { 'race:skill': '.hb-skill, .gameThumb' }, // touch screens: the thumb button (ui/game-hud.js)
  // __zoo.race.mount('zebra') / .course('daivong') / .state.phase
  dev: { race: { state: Race, ...raceDev } },
});
