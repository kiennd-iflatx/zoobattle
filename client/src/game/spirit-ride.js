/**
 * Cưỡi Linh Thú (client) — a player rides one of their Linh Thú anywhere: the zoo, their own world, others'.
 * The server decides (server/src/spirit-ride.js: MSG.SPIRIT op 'ride'); every screen draws it from
 * AGENT_PROPS / snapshots `riding` (multiplayer.js calls SpiritRide.set). Rules are pure in spirit-ride-rules.js.
 *
 *   - The mount is the Linh Thú at full size (mounts.js setMount / placeRider: the rider measure seats the
 *     rider; fliers, dragons and serpents hover as they do, walkers stride). Getting on or off is one short hop
 *     (HOP_SEC): it pops up under the rider, or shrinks away as they jump down.
 *   - It leads the team: it leaves the following team (spirit-pets.js refreshTeam), the walkers start their file
 *     behind its tail, fliers fly a V behind and above. At home my roaming one leaves the world while ridden
 *     (spirit-nest.js asks homeRides()) and is back where I got off.
 *   - Speed: the local rider walks rideMult × (player.js reads `rideMult`, the server's budget agrees).
 *   - Off by itself: sitting, a posed action (lie, sit on the ground, dance…), a booth game's lobby or round, a
 *     link (hold hands, piggyback, train), hiding; a chaos knock (Player.stun with a TOPPLE_ACTS act) topples
 *     rider and mount together, then the rider is on foot. FPV is fine.
 *   - claimRiders('spirit'): the race and the arena never take my mount away (and theirs win: a racer is never
 *     drawn on a Linh Thú).
 *   - Ride trails: setRideTrail({ start, step, stop }) — the element trails (game/spirit-fx) plug in here;
 *     until then dust (walkers) or cloud (fliers) puffs.
 *
 * Nét riêng theo dáng (spirits.species.<id>.way → spirits.ride.ways / skills; pure rules in spirit-ride-rules.js):
 *   - fliers, dragons, serpents and swimmers cross the river and the lakes (`me.rideWade`: player.js lets the local
 *     rider over rects tagged water; the server's move guard agrees). Over water a flier casts a soft shadow and
 *     ripples; a swimmer goes waterMult × there with a foam wake.
 *   - ONE button while seated (ui/ride-skill-button.js, key E): Phóng (walk: × dash.mult for dash.sec, block dust,
 *     a small "VÈO!" low behind), Vút (fly / dragon / serpent: soarLift up and glide down, my camera a little
 *     higher and wider through app.viewFocus), Té nước (swim: a splash ring; everyone within splash.r shakes and
 *     drips, cosmetic only). Cooldown ride.skillSec, kept by the server (MSG.SPIRIT op 'skill'); the room sees a use
 *     as AGENT_PROPS { rideSkill } (skillSeen). Getting off over water: the server puts me on the bank.
 *
 * Hooks: multiplayer.js setDeps / set / update(dt) every frame after Games.update / reset() on leaving a room /
 * enter() once a room is joined (a rider who changed rooms asks to ride again) / skillSeen(model, skill).
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../network.js';
import { Registry } from '../engine/registry.js';
import { SIM_SPEED } from './config.js';
import { app } from './player.js';
import { Games } from './games.js';
import { Profile } from './profile-state.js';
import { setMount, dropMount, placeRider, settleRider, claimRiders, riddenElsewhere } from './mounts.js';
import { spiritRideDims, spiritMove } from './species-spirit.js';
import { LEAD, FILE_GAP } from './pet-train.js';
import * as THREE from 'three';
import { HOP_SEC, hopFrame, toppleFrame, offReason, stunOff, riderLead, pickRide, isWalker,
  skillOf, wadesOn, skillLeft, rideSpeed, inWaterAt, soarLift, wetOf, skillButton } from './spirit-ride-rules.js';
import { fxPuffs, fxRing, fxSparks } from './fx.js';
import { sfxText } from '../ui/sfx-text.js';
import { syncRideSkill, onRideSkillPress } from '../ui/ride-skill-button.js';
import { Settings } from './settings.js';
import { t as tr } from '../i18n.js';
import { Sound } from '../audio/sound.js';
import { getWorld } from './state.js';

const SP = gameData.spirits;
const SK = SP.ride.skills;
const SIZE = SP.team.petSize;
const SKILL_KEY = 'KeyE'; // free outside the arena (where riding is off anyway); F is the companion's
const WATER_Y = 0.07;     // the river's surface over the ground (zone-props.js river: a 0.05 slab at 0.01)
const LAST_KEY = 'zoo.lastRide';
const HEAR_M = 22; // hops and falls of others are heard this close (m)

let deps = { me: () => null, remotes: () => [] };
let resumeId = null;      // I rode into a room change: ask again once in
let resumeAt = 0;         // ...from when the new room was joined
let falls = [];           // toppled mounts lying about: { a, t, side, y0 }
let pending = null;       // the id I asked to ride (until the server answers)
const endHooks = new Set();

const now = () => performance.now();
const nowSec = () => now() / 1000;
const idOf = m => (m === app.player ? deps.me() : m.remoteId);
const ridingOf = m => (m && m._spiritRide && m._spiritRide.phase !== 'off' ? m._spiritRide.id : null);
const hear = (m, name, arg) => { const q = m.g.position; Sound.at(name, q.x, q.z, arg); };
const near = m => { const p = app.player && app.player.g.position, q = m.g.position; return !p || Math.hypot(p.x - q.x, p.z - q.z) < HEAR_M; };
const allModels = () => [app.player, ...deps.remotes()].filter(m => m && m.g);

/* ── trails: one hook for the element trails (game/spirit-fx); dust or cloud puffs meanwhile ── */
const TRAIL_EVERY = 0.28; // s between two puffs of the stand-in trail
const dustTrail = {
  start() {},
  step(model, mount, id, dt) {
    const R = model._spiritRide;
    if (!R || (mount.vel || 0) < 0.6 || !near(model)) return;
    R.trailT = (R.trailT || 0) + dt;
    if (R.trailT < TRAIL_EVERY) return;
    R.trailT = 0;
    const h = mount.heading || 0, p = mount.g.position, back = spiritRideDims(id).len * 0.4;
    const x = p.x - Math.cos(h) * back, z = p.z + Math.sin(h) * back;
    const walker = isWalker(spiritMove(id));
    fxPuffs(x, z, walker
      ? { count: 3, spread: 0.45, dir: { x: -Math.cos(h), z: Math.sin(h) }, dur: 0.55, rise: 0.25 }
      : { count: 3, spread: 0.4, base: Math.max(0, p.y - 0.1), y: 0.1, color: 0xf4f1ea, dur: 0.6, rise: 0.15 });
  },
  stop() {},
};
let trail = dustTrail;
/**
 * The ride trail of every rider: `{ start(model, mount, id), step(model, mount, id, dt), stop(model, id) }`
 * (game/spirit-fx gives each element its own); null puts the dust puffs back.
 */
export function setRideTrail(t) { trail = t || dustTrail; }

/** A ride ended at `x, z` (spirit-nest.js puts my roaming one back there): fn(id, home, x, z, heading). */
export function onRideEnd(fn) { endHooks.add(fn); return () => endHooks.delete(fn); }

/** The Linh Thú ridden right now by their owner in the owner's own world (they leave the world meanwhile). */
export function homeRides() {
  const out = new Set();
  for (const m of allModels()) if (m._spiritRide && m._spiritRide.home) out.add(m._spiritRide.id);
  return out;
}

/** The species `model` rides (getting on counts, getting off does not), or null. */
export const ridingId = ridingOf;

/* ── the server's word ────────────────────────────────────────── */
/**
 * `model` rides `id` now (null: on foot). `opts.animate` plays the hop (AGENT_PROPS; a snapshot of someone
 * already riding does not), `opts.home` = in their own world, `opts.off` = how they got off ('topple': both fall).
 */
export function set(model, id, opts = {}) {
  if (!model || !model.g) return;
  if (model === app.player) pending = null;
  const R = model._spiritRide;
  if (!id) {
    if (!R || R.phase === 'off') return;
    if (opts.off === 'topple') topple(model);
    else if (opts.animate) hopOff(model);
    else endRide(model);
    return;
  }
  if (!SP.species[id]) return;
  if (R && R.id === id && R.phase !== 'off') { R.home = !!opts.home; return; }
  if (R) endRide(model);
  const animate = opts.animate !== false;
  model._spiritRide = { id, home: !!opts.home, phase: animate ? 'on' : 'ride', t0: now(), fresh: true };
  if (animate) {
    // where it was (in my team, or roaming my world) it vanishes in a puff, and pops up under me
    const from = sourceOf(model, id), p = model.g.position;
    if (from) fxPuffs(from.x, from.z, { count: 7, spread: 0.7, color: 0xf4f1ea, dur: 0.5 });
    fxRing(p.x, p.z, { color: 0xffd23f, from: 0.4, to: 1.8, dur: 0.5 });
    if (near(model)) { hear(model, 'pop'); Sound.animalAt(id, model.g.position.x, model.g.position.z); sfxText(model, tr('play.hap'), 'sun', 3); }
  }
  if (model === app.player) { try { localStorage.setItem(LAST_KEY, id); } catch (_) { /* private mode */ } }
}

function sourceOf(model, id) {
  const m = (model._spirits || []).find(a => a.type === id);
  if (m && m.g.visible) return m.g.position;
  const w = getWorld(), r = w && w.animals.find(a => a.homeSpirit && a.type === id && a.g.visible);
  return r ? r.g.position : null;
}

/** Getting off: one hop down while the mount shrinks away under the rider. */
function hopOff(model) {
  const R = model._spiritRide;
  if (!R || R.phase === 'off') return;
  R.phase = 'off'; R.t0 = now();
  if (near(model)) { hear(model, 'whoosh'); }
}

/** Knocked off: the mount topples where it stood, the rider (stunned by the event) is on foot at once. */
function topple(model) {
  const R = model._spiritRide;
  if (!R) return;
  const a = dropMount(model);
  if (model.posture === 'ride') model.posture = null;
  if (a) {
    a.g.rotation.order = 'YXZ';
    falls.push({ a, t: 0, side: Math.random() < 0.5 ? -1 : 1, y0: a.g.position.y, id: R.id, model, home: R.home });
    const p = a.g.position;
    fxPuffs(p.x, p.z, { count: 9, spread: 1, dur: 0.7 });
  }
  if (near(model)) { hear(model, 'thud'); sfxText(model, tr('play.oai'), 'roof', 2.6); }
  trail.stop(model, R.id);
  waterShadow(model, false);
  if (model === app.player) endSoarFocus();
  model._rideAway = R.id; // back in the team once it has picked itself up
  model._spiritRide = null;
  if (model === app.player) { model.rideMult = 1; model.rideWade = false; }
}

/** On foot now: the mount goes, the Linh Thú walks with the team again (or roams home again) from where it was. */
function endRide(model) {
  const R = model._spiritRide;
  if (!R) return;
  const a = model._mount;
  const at = a ? { x: a.g.position.x, z: a.g.position.z, h: a.heading || 0 } : { x: model.g.position.x, z: model.g.position.z, h: model.heading || 0 };
  if (a) a.g.scale.setScalar(a.baseScale || 1);
  trail.stop(model, R.id);
  waterShadow(model, false);
  if (model === app.player) endSoarFocus();
  setMount(model, null);
  if (model.posture === 'ride') model.posture = null;
  if (model === app.player) { model.rideMult = 1; model.rideWade = false; }
  model._spiritRide = null;
  back(model, R.id, R.home, at);
}

function back(model, id, home, at) {
  model._spawnAt = { [id]: at };
  model._spawnAt = null;
  for (const fn of endHooks) fn(id, home, at.x, at.z, at.h);
}

/* ── the local player's asks ──────────────────────────────────── */
/** Ask to ride `id` (one of mine) or get off (null). */
export function ride(id, why = 'hop') {
  if (!Profile.online) return;
  const me = app.player;
  if (!id) {
    if (!ridingOf(me)) return;
    Network.send(MSG.SPIRIT, { op: 'ride', id: null, why });
    // seen at once on my screen; the room sees it from the server
    if (why === 'topple') topple(me); else hopOff(me);
    return;
  }
  if (ridingOf(me) === id || pending === id) return;
  pending = id;
  Network.send(MSG.SPIRIT, { op: 'ride', id });
}

/** The "Cưỡi" button: off when riding, else on the last one ridden (or the team's first). */
export function toggle() {
  const me = app.player;
  if (ridingOf(me)) return ride(null);
  const s = Profile.state && Profile.state.spirits;
  let last = null;
  try { last = localStorage.getItem(LAST_KEY); } catch (_) { /* private mode */ }
  const id = s ? pickRide(s.owned, s.team, last) : null;
  if (id) ride(id);
}

/* ── nét riêng theo dáng: the rider's one skill ───────────────── */
let mySkillAt = 0;    // performance.now() of my last use (0: never) — the server keeps its own clock
let soarFocus = null; // my app.viewFocus while I soar (given back when it ends, if still mine)

/** Seconds before my skill is ready again. */
const myLeft = () => skillLeft(gameData, mySkillAt, now());
const myHeld = me => !!(reasonOff(me) || Games.playing() || app.paused);

/** The button / key: use my Linh Thú's skill now (seen at once on my screen; the server checks and tells the room). */
export function useSkill() {
  const me = app.player, id = ridingOf(me);
  if (!Profile.online || !id || me._spiritRide.phase !== 'ride' || myHeld(me) || myLeft() > 0) return false;
  mySkillAt = now();
  Network.send(MSG.SPIRIT, { op: 'skill' });
  startSkill(me, skillOf(gameData, id));
  return true;
}
onRideSkillPress(useSkill);

/** Someone's skill as the server told the room (AGENT_PROPS rideSkill): mine was already played at the press. */
export function skillSeen(model, skill) {
  if (!model || model === app.player || !['dash', 'soar', 'splash'].includes(skill)) return;
  startSkill(model, skill);
}

/** A skill starts on `model` (a rider): its look, its sound, the dash's speed for the local rider. */
function startSkill(model, skill) {
  const R = model._spiritRide;
  if (!R || R.phase === 'off') return;
  const t0 = now(), p = model.g.position, h = model.heading || 0, close = near(model);
  R.skill = { kind: skill, t0, puffT: 0 };
  if (skill === 'dash') {
    R.dashUntil = t0 + SK.dash.sec * 1000;
    dashDust(model, 8);
    fxRing(p.x, p.z, { color: 0xf4f1ea, from: 0.5, to: 2, dur: 0.45 });
    if (close) {
      hear(model, 'zoom');
      // a small word low behind the mount, off the middle of the screen where the rider is
      const back = spiritRideDims(R.id).len * 0.6 + 0.4;
      sfxText({ g: { position: new THREE.Vector3(p.x - Math.cos(h) * back, p.y, p.z + Math.sin(h) * back) } }, tr('ride.dashWord'), 'ride', 0.9);
    }
  } else if (skill === 'soar') {
    fxRing(p.x, p.z, { color: 0xffffff, from: 0.6, to: 2.6, dur: 0.7 });
    fxPuffs(p.x, p.z, { count: 6, spread: 0.9, color: 0xf4f1ea, dur: 0.6, rise: 0.2 });
    if (close) hear(model, 'whoosh');
  } else if (skill === 'splash') {
    const wet = inWaterAt(getWorld() && getWorld().playerObst, p.x, p.z);
    fxRing(p.x, p.z, { color: 0x7fd0ff, from: 0.5, to: SK.splash.r, dur: 0.7, y: wet ? WATER_Y + 0.05 : 0.15 });
    fxRing(p.x, p.z, { color: 0xffffff, from: 0.3, to: SK.splash.r * 0.6, dur: 0.55, delay: 0.12, y: wet ? WATER_Y + 0.06 : 0.16 });
    fxSparks(p.x, 0.6, p.z, { count: 14, color: 0x7fd0ff, speed: 3.2, up: 3.2, dur: 0.8, size: 0.9 });
    if (close) hear(model, 'splash');
    // everyone near shakes and drips (looks only: nobody loses anything, nobody is moved)
    const others = allModels().filter(m => m !== model && m.g.visible !== false);
    for (const m of wetOf(others.map(m => ({ m, x: m.g.position.x, z: m.g.position.z })), p.x, p.z, SK.splash.r)) soak(m.m);
  }
}

/** Block dust kicked back from a dashing mount (white and brown; `n` 0 = one small puff of one colour, the trail). */
function dashDust(model, n, brown = false) {
  const a = model._mount, R = model._spiritRide;
  if (!a || !R) return;
  const h = a.heading || 0, q = a.g.position, back = spiritRideDims(R.id).len * 0.45;
  const x = q.x - Math.cos(h) * back, z = q.z + Math.sin(h) * back;
  if (!n) { fxSparks(x, 0.22, z, { count: 3, color: brown ? 0xa8784a : 0xf4f1ea, speed: 1.4, up: 1.2, dur: 0.4, size: 0.85 }); return; }
  fxSparks(x, 0.25, z, { count: n, color: 0xf4f1ea, speed: 1.6, up: 1.4, dur: 0.5, size: 0.9 });
  fxSparks(x, 0.2, z, { count: Math.max(3, n >> 1), color: 0xa8784a, speed: 1.3, up: 1.1, dur: 0.45, size: 0.8 });
}

/** Té nước reached `m`: a shake and a few drops (WET_SEC), my own gets a small word. */
const WET_SEC = 0.7;
function soak(m) {
  m._wetT = 0;
  const p = m.g.position;
  fxSparks(p.x, 1.6 + (m.rideLift || 0), p.z, { count: 6, color: 0x7fd0ff, speed: 1.2, up: 1.6, dur: 0.6, size: 0.7 });
  if (m === app.player) sfxText(m, tr('ride.wetWord'), 'wet', 2.1 + (m.rideLift || 0));
}

/** Every frame: the shakes of soaked models (the pose puts rotation.z back to 0 each frame before this). */
function updateWet(dt) {
  for (const m of allModels()) {
    if (m._wetT === undefined) continue;
    m._wetT += dt;
    if (m._wetT >= WET_SEC) { delete m._wetT; continue; }
    const k = 1 - m._wetT / WET_SEC;
    m.g.rotation.z = Math.sin(m._wetT * 34) * 0.11 * k * (Settings.get('reduceMotion') ? 0.3 : 1);
  }
}

/* Water under fliers: one soft shadow disc per rider over water (shared shape and colour), ripples now and then */
let shadowGeo = null, shadowMat = null;
function waterShadow(model, on, x, z, size) {
  let s = model._rideShadow;
  if (!on) { if (s) { if (s.parent) s.parent.remove(s); model._rideShadow = null; } return; }
  const w = getWorld();
  if (!w) return;
  if (!s) {
    if (!shadowGeo) { shadowGeo = new THREE.CircleGeometry(1, 16); shadowGeo.rotateX(-Math.PI / 2); }
    if (!shadowMat) shadowMat = new THREE.MeshBasicMaterial({ color: 0x1c2a33, transparent: true, opacity: 0.22, depthWrite: false });
    s = model._rideShadow = new THREE.Mesh(shadowGeo, shadowMat);
    s.renderOrder = 2;
  }
  if (s.parent !== w.dynamicRoot) w.dynamicRoot.add(s);
  s.position.set(x, WATER_Y + 0.02, z);
  s.scale.setScalar(size);
}


function reasonOff(a) {
  return offReason({
    sitting: a.state === 'sit', pose: !!(a.busy && a.busy.posture && a.busy.posture !== 'ride'),
    game: Games.joined(), link: !!app.link, hidden: !!(a.concealed || a.disguise),
  });
}

/* A ride the server refused: the button may ask again */
Network.on('onGameResult', r => {
  if (r && r.op === 'spirit_ride') pending = null; // answered: the button may ask again (an ok one also comes as AGENT_PROPS)
  // a skill the server refused: no dash speed (its budget would cut me back), its clock if it said one
  if (r && r.op === 'spirit_skill' && !r.ok) {
    const R = app.player && app.player._spiritRide;
    if (R) R.dashUntil = 0;
    mySkillAt = r.left > 0 ? now() - (SP.ride.skillSec * 1000 - r.left) : 0;
  }
});

/* Key E: the skill while riding (off while typing, in a booth game that holds the keys, or on another screen) */
window.addEventListener('keydown', e => {
  if (e.code !== SKILL_KEY || e.repeat || app.screen !== 'game' || Games.holdsKeys() || Games.ownsKey(e.code)) return; // (a game that owns the key, Thú Hoang's pad on E, has it)
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'TEXTAREA' || ae.isContentEditable || (ae.tagName === 'INPUT' && !/^(range|checkbox|radio|button|submit|reset|file|color)$/.test(ae.type)))) return;
  if (ridingOf(app.player)) useSkill();
});
/* Key T (PC, no button; touch uses the hand): get off, whatever else is in reach (Space picks the nearest thing: game/action-pick.js) */
window.addEventListener('keydown', e => {
  if (e.code !== 'KeyT' || e.repeat || app.screen !== 'game' || Games.holdsKeys()) return;
  const ae = document.activeElement;
  if (ae && (ae.tagName === 'TEXTAREA' || ae.isContentEditable || (ae.tagName === 'INPUT' && !/^(range|checkbox|radio|button|submit|reset|file|color)$/.test(ae.type)))) return;
  if (ridingOf(app.player)) ride(null);
});

/* A stun while riding: a chaos knock topples rider and Linh Thú, anything else is a hop off */
Registry.onBuild('stun', (a, act) => {
  if (a !== app.player || !ridingOf(a)) return;
  ride(null, stunOff(act));
});

/* The action: "Cưỡi" / "Xuống" on Space (game/action-pick.js); the Xuống button and key T above always get off */


/* The race and the arena leave a Linh Thú rider's mount alone */
claimRiders('spirit', agentId => {
  const m = agentId === deps.me() ? app.player : deps.remotes().find(r => r.remoteId === agentId);
  return !!(m && m._spiritRide);
});

/* ── every frame ──────────────────────────────────────────────── */
export function update(dt) {
  const sdt = dt * SIM_SPEED, t = nowSec(), ms = now();
  const me = app.player;
  tryResume();
  // Off by itself: a seat, a pose, a game, a link, hiding
  if (me && ridingOf(me) && reasonOff(me)) ride(null, 'hop');
  if (me) {
    const id = ridingOf(me), R = me._spiritRide, p = me.g && me.g.position, w = getWorld();
    me.rideWade = !!id && wadesOn(gameData, id); // fliers and swimmers cross the river (player.js; the server agrees)
    me.rideMult = id ? rideSpeed(gameData, id, { dashing: !!(R && R.dashUntil > ms), inWater: !!(p && w && inWaterAt(w.playerObst, p.x, p.z)) }) : 1;
    syncRideSkill(id && R ? skillButton(gameData, id, { phase: R.phase, left: myLeft(), held: myHeld(me) }) : null, 'E');
    if (soarFocus && !(R && R.skill && R.skill.kind === 'soar')) endSoarFocus();
  }
  for (const m of allModels()) {
    const R = m._spiritRide;
    if (!R) continue;
    if (riddenElsewhere(idOf(m), 'spirit')) continue; // a booth game rides them now
    if (m !== me && Settings.get('hideOthersBeasts')) { // Settings: another's mount is a beast too: the rider stands, no mount under it
      if (m._mount) { setMount(m, null); m.rideLift = 0; }
      if (m.posture === 'ride') m.posture = null;
      continue;
    }
    setMount(m, R.id);
    const a = m._mount;
    if (!a) continue;
    a.g.visible = !m.concealed;
    m.rideStyle = 'upright'; // a Linh Thú is sat up proud (mounts.js), not crouched like a racer
    const placed = placeRider(m, sdt, t);
    if (!placed) continue;
    let hop = null, u = 1;
    if (R.phase === 'on' || R.phase === 'off') {
      u = Math.min(1, (ms - R.t0) / (HOP_SEC * 1000));
      hop = hopFrame(R.phase, u);
      a.g.scale.setScalar(Math.max(0.01, hop.scale) * (a.baseScale || 1));
    } else if (a.g.scale.x !== (a.baseScale || 1)) a.g.scale.setScalar(a.baseScale || 1);
    const lift = skillFrame(m, a, R, dt, ms);
    if (lift) a.g.position.y += lift;
    settleRider(m);
    if (hop) { m.rideLift *= hop.lift; m.rideBob = m.rideBob * hop.lift + hop.up; }
    if (R.fresh) { // seated once: the team falls in behind its tail
      R.fresh = false;
      m._rideLead = riderLead(m.rideSeatX || 0, spiritRideDims(R.id).len, FILE_GAP * SIZE, LEAD * SIZE);
      trail.start(m, a, R.id);
    }
    if (R.phase === 'ride') trail.step(m, a, R.id, dt);
    if (u >= 1 && R.phase === 'on') R.phase = 'ride';
    else if (u >= 1 && R.phase === 'off') {
      const p = a.g.position;
      if (near(m)) { hear(m, 'poof'); sfxText(m, tr('play.phich'), 'sun', 2.4); }
      fxPuffs(p.x, p.z, { count: 8, spread: 0.8, color: 0xf4f1ea, dur: 0.5 });
      endRide(m);
    }
  }
  updateFalls(dt);
  updateWet(dt);
}

/**
 * One frame of a rider's way: the running skill (dash dust, the soar's height, my camera while I soar) and the
 * water (a flier's shadow and ripples, a swimmer's wake). Returns the metres to lift the mount by now.
 */
function skillFrame(m, a, R, dt, ms) {
  const S = R.skill;
  let lift = 0;
  if (S) {
    const tt = (ms - S.t0) / 1000;
    if (S.kind === 'dash' && ms < (R.dashUntil || 0)) {
      S.puffT += dt;
      if (S.puffT > 0.2 && near(m)) { S.puffT = 0; S.puffN = (S.puffN || 0) + 1; dashDust(m, 0, S.puffN % 2 === 0); }
    } else if (S.kind === 'soar') {
      lift = soarLift(tt, SK.soar.up, SK.soar.sec);
      if (m === app.player) soarCamera(m, lift);
      if (tt >= SK.soar.sec) { R.skill = null; const p = a.g.position; fxRing(p.x, p.z, { color: 0xffffff, from: 0.4, to: 1.8, dur: 0.5 }); }
    }
    if (R.skill && tt > Math.max(SK.dash.sec, SK.soar.sec, 1.5)) R.skill = null;
  }
  // water: fliers cast a shadow on it and ripple it, swimmers leave a foam wake
  const w = getWorld(), p = a.g.position;
  const way = wadesOn(gameData, R.id) && w && inWaterAt(w.playerObst, p.x, p.z) ? skillOf(gameData, R.id) : null;
  const len = spiritRideDims(R.id).len;
  waterShadow(m, way === 'soar' && R.phase === 'ride', p.x, p.z, Math.max(0.6, len * 0.42) * (1 + lift * 0.08));
  if (way && R.phase === 'ride' && near(m)) {
    R.waterT = (R.waterT || 0) + dt;
    const moving = (a.vel || 0) > 0.5;
    if (way === 'soar' && R.waterT > (moving ? 0.38 : 0.7)) {
      R.waterT = 0;
      fxRing(p.x, p.z, { color: 0xdff4ff, from: 0.3, to: Math.max(1.2, len * 0.6) + lift * 0.3, dur: 0.9, y: WATER_Y + 0.03 });
    } else if (way === 'splash' && moving && R.waterT > 0.16) {
      R.waterT = 0;
      const h = a.heading || 0, back = len * 0.45, bx = p.x - Math.cos(h) * back, bz = p.z + Math.sin(h) * back;
      const sx = Math.sin(h) * len * 0.22, sz = Math.cos(h) * len * 0.22; // a V: both sides of the tail
      fxPuffs(bx + sx, bz + sz, { count: 2, spread: 0.25, base: WATER_Y, y: 0.02, color: 0xffffff, dur: 0.55, rise: 0.05 });
      fxPuffs(bx - sx, bz - sz, { count: 2, spread: 0.25, base: WATER_Y, y: 0.02, color: 0xffffff, dur: 0.55, rise: 0.05 });
      fxRing(bx, bz, { color: 0xffffff, from: 0.2, to: 0.9, dur: 0.5, y: WATER_Y + 0.03 });
    }
  }
  return lift;
}

/** My camera while I soar: a little higher and wider (app.viewFocus, given back as soon as the soar ends). */
function soarCamera(m, lift) {
  const p = m.g.position;
  if (!soarFocus) {
    if (app.viewFocus) return; // another moment holds the camera: it keeps it
    soarFocus = app.viewFocus = { x: p.x, y: p.y, z: p.z, closer: 1 };
  }
  if (app.viewFocus !== soarFocus) { soarFocus = null; return; }
  soarFocus.x = p.x; soarFocus.z = p.z;
  soarFocus.y = p.y + lift * 0.6;
  soarFocus.closer = 1 - 0.12 * (lift / SK.soar.up);
}
function endSoarFocus() {
  if (soarFocus && app.viewFocus === soarFocus) app.viewFocus = null;
  soarFocus = null;
}

/** Toppled mounts: over on one side, a bounce, lying a moment, then a puff and back with the team. */
function updateFalls(dt) {
  if (!falls.length) return;
  falls = falls.filter(f => {
    f.t += dt;
    const F = toppleFrame(f.t), g = f.a.g;
    g.rotation.x = f.side * F.roll;
    g.position.y = f.y0 + (f.a.sp ? f.a.sp.y - f.y0 : 0) * Math.min(1, f.t / 0.3);
    g.scale.setScalar(Math.max(0.01, F.scale) * (f.a.baseScale || 1));
    if (!F.done) return true;
    const p = g.position;
    fxPuffs(p.x, p.z, { count: 7, spread: 0.7, color: 0xf4f1ea, dur: 0.5 });
    if (g.parent) g.parent.remove(g);
    const m = f.model;
    if (m && m._rideAway === f.id) m._rideAway = null;
    if (m && m.g && m.g.parent) back(m, f.id, f.home, { x: p.x, z: p.z, h: f.a.heading || 0 });
    return false;
  });
}

/* ── rooms ────────────────────────────────────────────────────── */
/** multiplayer.js: { me: () => my agentId, remotes: () => [models] }. */
export function setDeps(d) { deps = { ...deps, ...d }; }

/** Leaving a room: nothing of it stays (my ride is asked again in the next room). */
export function reset() {
  const mine = ridingOf(app.player);
  if (mine) resumeId = mine;
  pending = null;
  for (const m of allModels()) {
    if (!m._spiritRide) continue;
    trail.stop(m, m._spiritRide.id);
    waterShadow(m, false);
    setMount(m, null);
    if (m.posture === 'ride') m.posture = null;
    m._spiritRide = null; m._rideAway = null; m.rideMult = 1; m.rideWade = false;
  }
  for (const m of allModels()) delete m._wetT;
  endSoarFocus();
  syncRideSkill(null);
  for (const f of falls) if (f.a.g.parent) f.a.g.parent.remove(f.a.g);
  falls = [];
}

/** In a new room: a rider who came from another one rides on (the server checks again). */
export function enter() { resumeAt = now(); }
/** MSG.RESUME.ride: a reload took a held seat back (a fight, a race) while I rode: ask to ride that Linh Thú again (the server checks ownership and whether something holds the rider, as for any ride). */
export function resume(id) { if (typeof id === 'string' && id) { resumeId = id; resumeAt = now(); } }
const RESUME_MS = 8000; // the profile may come a moment after the room
let rideable = null; // id → bool: who rides what when another store holds the Linh Thú (the home game: game/linh-ride), else spirits.owned
/** Who rides what, asked by the resume after a room change (null: the old profile's spirits.owned). */
export function setRideable(fn) { rideable = typeof fn === 'function' ? fn : null; }
function tryResume() {
  if (!resumeId || !resumeAt) return;
  if (now() - resumeAt > RESUME_MS) { resumeId = null; resumeAt = 0; return; }
  if (rideable) { // (its list comes a moment after the room: wait for it)
    if (!app.player || !Profile.online || !rideable(resumeId)) return;
    const id = resumeId;
    resumeId = null; resumeAt = 0;
    ride(id);
    return;
  }
  const s = Profile.online && Profile.state && Profile.state.spirits;
  if (!app.player || !s) return;
  const id = resumeId;
  resumeId = null; resumeAt = 0;
  if (s.owned && id in s.owned) ride(id);
}

export const SpiritRide = { set, ride, toggle, update, reset, enter, resume, setDeps, setRideTrail, setRideable, onRideEnd, homeRides, ridingId, useSkill, skillSeen };
