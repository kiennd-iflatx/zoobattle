/**
 * Cưỡi Linh Thú in the home game (FEATURES.linhRide; server: server/src/linh-ride). The ride itself is the old one
 * (game/spirit-ride.js: the mount, the hop, the speed, the way's skill, the trails), downloaded the first time a rider is
 * seen or I ask; this door stands in for it in the core's calls until then (old-game.js useSpiritRide). No HUD button: the
 * Space action reads "Cưỡi {name}" when I stand by one of my Linh Thú that rides (★ linhPen.rideStars: the server's list, MSG.SPIRIT
 * op 'rides') — the one walking beside me in Sở Thú, or one roaming my home (the duel's yard, the Chuồng Linh Thú) — and
 * "Xuống" while I ride (the hand, only when nothing else is in reach: game/action-pick.js; key T on PC always). The one ridden leaves the ground while ridden and is back where I got off.
 * Press and hold (HOLD_MS, a ring fills under the finger) on one of my riding Linh Thú = ride that one (I walk to it first when it
 * is far); a short tap stays what it was (a walk, its sheet at home). The held press is cancelled for the game (a pointercancel on
 * the canvas), so its release is no tap. Ring styles: ui-packs/v1/features/ride.css.
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { Registry } from '../../engine/registry.js';
import { useSpiritRide } from '../../home-doors.js';
import { onFrame } from '../frame-hooks.js';
import * as Hooks from '../feature-hooks.js';
import { getWorld } from '../state.js';
import { app } from '../player.js';
import { Profile } from '../profile-state.js';
import { heldId } from '../action-pick.js';
import { nearestRide } from '../spirit-ride-rules.js';
import { Auth } from '../../auth.js';
import { t } from '../../i18n.js';
import { getEngine } from '../state.js';
import { tapRays, bodyDist } from '../tap-pick.js';
import { AutoWalk } from '../auto-walk.js';
import { tapSlop } from '../../ui/canvas-tap.js';
import { loadFeature } from '../../ui-packs/loader.js';

const REACH = 3.2;     // m from the Linh Thú: Space offers the ride (the squad in Sở Thú trails 2.5-2.8 m behind: 2.6 flickered)
const RIDE_SLACK = 0.6;    // m more while it is the one on offer (action-pick.js: the label stays till she is clearly out of reach)
const ASK_MS = 15000;  // ask the list again at most this often (a hunt, a hatch may have added a star)
const OFF_BIAS = 1.5;  // m: the Linh Thú I just got off lies at my feet; it counts this much further than the others

let real = null, loading = null, deps = null;
let rides = new Set(), askedAt = 0, where = null, lastOff = null; // where: 'home' (my own) | 'zoo' | null
const waiting = new Map(); // model → [id, opts]: riders seen before the ride came down
const hidden = new Map();  // animal → model: a Linh Thú hidden while its owner rides it

const ridingOf = m => (m && m._spiritRide && m._spiritRide.phase !== 'off' ? m._spiritRide.id : null);
/** The species a person sits on now: a Linh Thú ride, or the mount a game put under them (the race's, the arena's: mounts.js setMount). */
const seatedOn = m => ridingOf(m) || (m && m._mount && !m._spiritRide ? m._mount.type : null);

function load() {
  if (loading) return loading;
  loading = import('../spirit-ride.js').then(m => {
    real = m.SpiritRide;
    if (deps) real.setDeps(deps);
    real.setRideable(id => rides.has(id));
    real.onRideEnd(landed);
    for (const [model, [id, opts]] of waiting) if (model.g) real.set(model, id, { ...opts, animate: false });
    waiting.clear();
    return real;
  }, e => { loading = null; throw e; });
  return loading;
}

/** What the core calls (multiplayer.js): the real ride once it is here, the riders kept meanwhile. */
const door = {
  set(model, id, opts) {
    if (real) return real.set(model, id, opts);
    if (!model) return undefined;
    if (id) { waiting.set(model, [id, opts || {}]); load().catch(e => console.error('[ride]', e)); } else waiting.delete(model);
    return undefined;
  },
  update(dt) { if (real) real.update(dt); },
  reset() { waiting.clear(); if (real) real.reset(); showAll(); },
  enter() { if (real) real.enter(); },
  resume(id) { load().then(r => r.resume(id)).catch(e => console.error('[ride]', e)); }, // MSG.RESUME.ride: the page came back riding (asked again, the server checks)
  setDeps(d) { deps = { ...(deps || {}), ...d }; if (real) real.setDeps(d); },
  skillSeen(model, skill) { if (real) real.skillSeen(model, skill); },
  ride(id, why) { return load().then(r => r.ride(id, why)); },
  toggle() { if (real) real.toggle(); },
  ridingId: ridingOf,
};

/* ── My Linh Thú that ride, and the one by me ─────────────── */
function ask() {
  if (!Profile.online) return;
  askedAt = performance.now();
  Network.send(MSG.SPIRIT, { op: 'rides' });
}
/** One of my riding Linh Thú within REACH: { a (the animal), id, d } or null. */
function byMe(me) {
  if (!me || !me.g || !where) return null;
  const p = me.g.position;
  const cand = where === 'zoo' ? (me._plazaSquad || [me._plazaPet]) : (getWorld() ? getWorld().animals : []).filter(a => a.isSpirit && !a.isPet);
  const list = [];
  for (const a of cand) {
    if (!a || !a.g || !a.g.visible) continue;
    const d = Math.hypot(a.g.position.x - p.x, a.g.position.z - p.z);
    if (d > REACH + (heldId() === 'action:ride_linh' ? RIDE_SLACK : 0)) continue;
    if (!rides.has(a.type)) { if (performance.now() - askedAt > ASK_MS) ask(); continue; } // (it may have got its star since)
    list.push({ a, id: a.type, d });
  }
  return nearestRide(list, lastOff, OFF_BIAS);
}

/* ── The one ridden leaves the ground meanwhile ────────────── */
/** Every frame: a Linh Thú whose owner rides it is not drawn on the ground (mine at home, anyone's beside them in Sở Thú). */
function hideRidden() {
  const w = getWorld();
  if (!w) return;
  // whoever sits on a mount now: the beast of the same species beside them is that mount, never drawn twice (own, free or rented alike)
  const riders = [app.player, ...((deps && deps.remotes && deps.remotes()) || [])].filter(m => m && seatedOn(m));
  for (const m of riders) {
    const id = seatedOn(m);
    const list = m._plazaPet ? (m._plazaSquad || [m._plazaPet]) : m === app.player && where === 'home' ? w.animals.filter(a => a.isSpirit && !a.isPet && a.type === id) : [];
    for (const a of list) if (a.type === id && !hidden.has(a)) { hidden.set(a, m); off(a, true); }
  }
  // back on the ground when its owner no longer sits on that species (a race over or left, a room change) or it is gone
  for (const [a, m] of hidden) {
    if (a.g && a.g.parent && (m._spiritRide || seatedOn(m) === a.type)) continue; // (a Linh Thú ride's end puts it down: landed())
    hidden.delete(a);
    if (a.g) off(a, false);
  }
}
/** A ride ended at x, z: the Linh Thú is back on the ground there. */
function landed(id, home, x, z, h) {
  lastOff = id;
  for (const [a, m] of hidden) {
    if (a.type !== id || ridingOf(m) === id) continue;
    hidden.delete(a);
    if (!a.g) continue;
    if (!a.isPet) { a.g.position.x = x; a.g.position.z = z; a.heading = h; }
    off(a, false);
  }
}
function showAll() { for (const a of hidden.keys()) if (a.g) off(a, false); hidden.clear(); }
/** Off the ground or back: not drawn (app.js activeAnimals keeps `_crowdOff` ones out), no name over it (the head tags skip
 *  `_homeHidden`; Sở Thú writes the tag again every sync, so it is not cleared). */
function off(a, on) {
  a._crowdOff = on; a._homeHidden = on;
  if (on) a.g.visible = false;
}

useSpiritRide(door, ridingOf);

Network.on('onJoined', data => {
  const meta = (data && data.meta) || {}, me = Auth.getUser && Auth.getUser(), owner = meta.isWorld ? meta.worldOwnerId : null;
  where = meta.plaza ? 'zoo' : meta.isWorld && !(owner > 0 && !(me && me.id === owner)) ? 'home' : null;
  hidden.clear(); lastOff = null;
  setTimeout(ask, 400); // (the profile comes with the room)
});
Network.on('onGameResult', r => {
  if (!r || r.op !== 'spirit_rides' || !r.ok) return;
  rides = new Set(Array.isArray(r.ids) ? r.ids.filter(id => gameData.spirits.species[id]) : []);
});

Registry.defineAction({
  id: 'ride_linh', label: a => { if (ridingOf(a)) return t('play.xuong'); const got = byMe(a); return got ? t('ride.mountNamed', { name: gameData.spirits.species[got.id].name }) : t('play.cuoi'); }, icon: '🐎',
  key: 'KeyT', group: t('play.vuiChoi'), order: 45, whileLinked: false, priority: 12.5, mounted: true,
  prompt: a => a === app.player && (!!ridingOf(a) || !!byMe(a)),
  // Mounting is a thing she stands by (the nearest wins); Xuống is her own state: Space only when nothing else is in reach
  // (key T on PC always gets off: game/spirit-ride.js)
  near: a => (ridingOf(a) ? Infinity : (byMe(a) || { d: Infinity }).d),
  self: a => !!ridingOf(a),
  available: a => a === app.player && Profile.online && (!!ridingOf(a) || !!byMe(a)),
  run(a) {
    if (ridingOf(a)) { door.ride(null).catch(e => console.error('[ride]', e)); return; }
    const got = byMe(a);
    if (got) door.ride(got.id).catch(e => console.error('[ride]', e));
  },
});

/* ── Press and hold on my Linh Thú: ride it ─────────────── */
const HOLD_MS = 500, HOLD_WALK_MS = 10000;
let hold = null, walkRide = null; // hold: { id, x, y, type, a, ring, timer }; walkRide: { a, until } (walking to the one held)
/** My riding Linh Thú whose drawn body is under the finger, or null. */
function mineUnder(px, py) {
  const me = app.player, eng = getEngine();
  if (!where || !me || !Profile.online || ridingOf(me) || !eng || !eng.camera) return null;
  const cand = where === 'zoo' ? (me._plazaSquad || []) : (getWorld() ? getWorld().animals : []).filter(a => a.isSpirit && !a.isPet);
  const list = cand.filter(a => a && a.g && a.g.visible && a.g.parent && rides.has(a.type));
  if (!list.length) return null;
  const rays = tapRays(eng.camera, px, py, window.innerWidth, window.innerHeight);
  let best = null, bd = Infinity;
  for (const a of list) { const d = bodyDist(rays, a.g); if (d != null && d < bd) { bd = d; best = a; } }
  return best;
}
function ringAt(x, y) {
  loadFeature('ride').catch(() => {});
  const ring = document.createElement('div');
  ring.className = 'lr-hold';
  ring.setAttribute('aria-hidden', 'true');
  ring.innerHTML = '<svg viewBox="0 0 40 40"><circle class="lr-hold-bg" cx="20" cy="20" r="16"/><circle class="lr-hold-fill" cx="20" cy="20" r="16" pathLength="100"/></svg>';
  ring.style.left = `${x}px`; ring.style.top = `${y}px`;
  document.body.append(ring);
  return ring;
}
function endHold(done) {
  if (!hold) return;
  clearTimeout(hold.timer);
  const ring = hold.ring;
  if (done) { ring.classList.add('lr-done'); setTimeout(() => ring.remove(), 260); } else ring.remove();
  hold = null;
}
/** Ride `a` now, or walk to it and ride it there. */
function rideOrWalk(a) {
  const me = app.player;
  if (!me || !a || !a.g) return;
  if (Math.hypot(a.g.position.x - me.g.position.x, a.g.position.z - me.g.position.z) <= REACH) { door.ride(a.type).catch(e => console.error('[ride]', e)); return; }
  const plan = AutoWalk.pick(a.g.position.x, a.g.position.z);
  if (plan.error) return;
  AutoWalk.go({ quiet: true });
  walkRide = { a, until: performance.now() + HOLD_WALK_MS };
}
function held() {
  if (!hold) return;
  const { a, id } = hold, eng = getEngine(), canvas = eng && eng.renderer && eng.renderer.domElement;
  endHold(true);
  if (canvas && typeof PointerEvent === 'function') canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id, bubbles: true })); // (the release is no tap: no walk, no sheet)
  rideOrWalk(a);
}
document.addEventListener('pointerdown', e => {
  const eng = getEngine();
  if (hold || !e.isPrimary || !eng || !eng.renderer || e.target !== eng.renderer.domElement) return;
  const a = mineUnder(e.clientX, e.clientY);
  if (!a) return;
  hold = { id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType, a, ring: ringAt(e.clientX, e.clientY), timer: setTimeout(held, HOLD_MS) };
}, true);
document.addEventListener('pointermove', e => { if (hold && e.pointerId === hold.id && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > tapSlop(hold.type)) endHold(false); }, true);
for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, e => { if (hold && e.pointerId === hold.id) endHold(false); }, true);
function walkRideStep() {
  if (!walkRide) return;
  const me = app.player, a = walkRide.a;
  if (!me || !a.g || !a.g.parent || performance.now() > walkRide.until || ridingOf(me)) { walkRide = null; return; }
  if (Math.hypot(a.g.position.x - me.g.position.x, a.g.position.z - me.g.position.z) <= REACH) { walkRide = null; AutoWalk.cancel(); door.ride(a.type).catch(e => console.error('[ride]', e)); }
}

onFrame('linhRide', () => { hideRidden(); walkRideStep(); }); // (without `real`: a race's mount hides its twin before any Linh Thú ride was loaded)
Hooks.define('ride.takes', a => !!(a && where && rides.has(a.type))); // (homequest/beast.js: Space by one that rides is "Cưỡi", not a pat)
// What the core asks (game/player.js context): am I in the saddle, and "get off first" for what is done on foot
Hooks.define('ride.riding', a => !!ridingOf(a));
Hooks.define('ride.off', a => { if (!real || !ridingOf(a)) return false; real.ride(null); return true; });
