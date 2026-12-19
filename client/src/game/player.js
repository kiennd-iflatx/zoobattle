/**
 * 10. PLAYER — Player input, app state, Player controller.
 * Extracted from monolith Section 10.
 */
import gameData from '@shared/game-data';
import { SIM_SPEED } from './config.js';
import { MAX_WALK_SPEED } from '@shared/validation';
import { rand, clamp, dist, damp, headingTo } from './util.js';
import { Registry } from '../engine/registry.js';
import { hitsObst, obstDepth, stuckStep, steer, turnTo } from './nav.js';
import { PersonAI } from './ai.js';
import { getWorld, getEngine } from './state.js';
import { resolve, roll } from './util.js';
import { isFixed } from './nav.js';
import { wallHint } from './wall-hint.js';
import { AutoWalk } from './auto-walk.js';
import { slideStep, contactNormal } from './slide.js';
import { Games, moveGate, speedFactor, leashOf, leashPull, busyMessage, driftOf, faceLockOf } from './games.js';

import { t as tt } from '../i18n.js';
import { chooseAction, heldId, HYST_M } from './action-pick.js';
import * as Hooks from './feature-hooks.js';
const WALK_SPEED = MAX_WALK_SPEED; // m/s: the server's own limit (game-data sim.walkSpeed)

let _UI = null;
export function setUI(ui) { _UI = ui; }

const input = { keys: {}, jx: 0, jy: 0 };
/** Máy có cảm ứng? (hiện joystick). Dò rộng + bật thêm khi có cú chạm thật đầu tiên. */
const HAS_TOUCH = (window.matchMedia && matchMedia('(any-pointer: coarse)').matches) || navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
document.documentElement.classList.toggle('touch', !!HAS_TOUCH);
window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.documentElement.classList.add('touch'); }, { capture: true, passive: true });
// paused: chỉ nội bộ (menu/editor dừng mô phỏng) — người chơi không tự tạm dừng được
// link: online two-player link (holding hands, piggyback, train) — set by duo.js, null otherwise
// Booth games (hide and seek, the race…) are not here: ask the Game Registry (game/games.js)
const app = { playerName: '', requestedName: '', screen: 'menu', paused: false, player: null, character: null, time: 0, ctxAction: null, lastPrompt: undefined, link: null };
/**
 * What the player watches from the seat they sit on ({ x, y, z, r }: a spot and the radius round it
 * to show whole; the stands of the stage give one), or null. The camera looks there instead of at
 * the player, and what is drawn "near the player" is near it.
 */
export const seatView = a => (a && a.state === 'sit' && a.seat && !Games.playing() && a.seat.view) || null;
const RELEASE_HOLD_SEC = 1; // holding a movement key this long lets go of a link (follower)
const NO_GAMES = Object.freeze([]);

const Player = (() => {
  const { stand, joinSpace, releaseSeat, releaseSlot, decide, finishEating, endActivity } = PersonAI;

  function walkRect(x, z, m = 0) {
    const world = getWorld();
    for (const w of world.walk) if (x > w.x1 + m && x < w.x2 - m && z > w.z1 + m && z < w.z2 - m) return w;
    return null;
  }
  // `r` is the walker's radius, or a racer's mount body (race.js sets app.player.r to bodyR)
  // A game may let the player wade through the river (a racer on a big mount: control.wade)
  const wading = () => Games.wade() || !!(app.player && app.player.rideWade); // or a rider of a flying / swimming Linh Thú (spirit-ride.js)
  const okAt = (x, z, r) => !!walkRect(x, z, 0.25) && !hitsObst(getWorld().playerObst, x, z, r, null, wading());
  /** A walking step: slides along fences, walls and round blockers instead of stopping (slide.js). */
  function walkMove(a, dx, dz) {
    const p = a.g.position, x0 = p.x, z0 = p.z;
    const world = getWorld(), wade = wading();
    if (!okAt(p.x, p.z, a.r)) { // stuck inside: walk out freely, but never deeper into a blocker's margin (the pond's edge at the fishing seat)
      if (walkRect(p.x, p.z, 0.25) && obstDepth(world.playerObst, p.x, p.z, a.r, wade) > 0) { const s = stuckStep(world.playerObst, p.x, p.z, dx, dz, a.r, wade); p.x = s.x; p.z = s.z; }
      else { p.x += dx; p.z += dz; }
      return dist(p.x, p.z, x0, z0);
    }
    const s = slideStep((x, z) => okAt(x, z, a.r), (x, z, fx, fz) => contactNormal(world.walk, world.playerObst, x, z, a.r, wade, 0.25, fx, fz),
      p.x, p.z, dx, dz, a.slideSide || 0);
    p.x = s.x; p.z = s.z; a.slideSide = s.side;
    return dist(p.x, p.z, x0, z0);
  }
  /** A push (other agents, race leash and bumps): straight, or along one axis when blocked. */
  function tryMove(a, dx, dz) {
    const p = a.g.position, x0 = p.x, z0 = p.z;
    if (!okAt(p.x, p.z, a.r)) { p.x += dx; p.z += dz; }
    else if (okAt(p.x + dx, p.z + dz, a.r)) { p.x += dx; p.z += dz; }
    else if (okAt(p.x + dx, p.z, a.r)) p.x += dx;
    else if (okAt(p.x, p.z + dz, a.r)) p.z += dz;
    return dist(p.x, p.z, x0, z0);
  }
  function pushAgent(a, b) {
    if (b === a || !b.sp) return;
    const p = a.g.position, q = b.g.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), m = a.r + b.r;
    if (d >= m || d < 1e-4) return;
    const ov = m - d;
    if (isFixed(b) || b.lie > 0.5) tryMove(a, -dx / d * ov, -dz / d * ov);
    else { q.x += dx / d * ov; q.z += dz / d * ov; }
  }
  /** A disguised hider is a fixed object to bump into, as solid as the real one (often not at all). */
  function pushOffObject(a, o) {
    if (!o || !o.r) return;
    const p = a.g.position, dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = a.r + o.r;
    if (d >= m || d < 1e-4) return;
    tryMove(a, dx / d * (m - d), dz / d * (m - d));
  }
  function separatePlayer(a) {
    const world = getWorld();
    // Linked players stand close on purpose (piggyback, hand in hand): no pushing apart
    if (a === app.player && app.link) return;
    // A game control with noPush (a racer) goes through walkers, disguised hiders and plaza animals
    // (nobody can block the course) and nobody pushes them. Racers bump into each other in race.js
    // (bumpRacers), after the remote riders are smoothed and the mounts placed, so the mounts never overlap
    if (a === app.player && Games.noPush()) return;
    if (a.concealed) return; // hide and seek: an object (or out of sight) pushes nobody
    for (const b of world.people) {
      if (b.concealed) { pushOffObject(a, b.disguiseBlock); continue; }
      if (b._mount) continue; // a racer: walkers pass through, as racers pass through walkers
      if (b.walker) continue; // a make-believe zoo walker never pushes a player (it makes way: nav.js separate)
      pushAgent(a, b);
    }
    for (const b of world.plazaAnimals) pushAgent(a, b);
  }

  /* --- chuỗi hành động "bận" của người chơi: đi tới (route) rồi làm (timer/hold) --- */
  function endBusy(a, completed = true) {
    const b = a.busy;
    if (!b) return;
    a.busy = null; a.act = null; a.posture = null; a.place = null; a.tempItem = null;
    if (b.cleanup) b.cleanup();
    if (completed && b.done) b.done();
    if (b.exit) a.busy = { route: [b.exit] };
  }
  function runBusy(a, dt, moveLen) {
    const b = a.busy;
    a.turn = 10;
    if (b.route && b.route.length) {
      if (b.cancelOnMove && moveLen > 0.3) return endBusy(a, false); // a walk started by a tap gives way to the keys / stick
      a.state = 'go';
      const wp = b.route[0];
      // A walk a tap started gives up when a leg takes far too long (pressed against something on the way)
      if (b.cancelOnMove) {
        b.legT = (b.legT || 0) + dt;
        if (b.legT > 6 * SIM_SPEED) { endBusy(a, false); if (a === app.player && _UI) _UI.toast(tt('play.khongDiToiDuoc')); return; }
      }
      if (steer(a, wp.x, wp.z, 1.8, dt) < 0.12) {
        b.legT = 0;
        b.route.shift();
        if (!b.route.length) { a.state = 'stand'; if (b.then) b.then(); else a.busy = null; }
      }
      return;
    }
    a.state = 'stand';
    a.act = b.act || null; a.posture = b.posture || null; a.place = b.place || null;
    if (b.place) {
      const p = a.g.position;
      p.x = damp(p.x, b.place.x, 6, dt); p.z = damp(p.z, b.place.z, 6, dt);
      if (b.place.heading != null) turnTo(a, b.place.heading, dt);
    } else if (b.face != null) turnTo(a, b.face, dt);
    if (b.hold) { if (moveLen > 0.3) endBusy(a); return; }
    b.timer -= dt;
    if (b.timer <= 0) endBusy(a);
  }

  function take(a) {
    if (app.player === a) return;
    if (app.player) release(app.player);
    if (a.sp) { const i = a.sp.agents.indexOf(a); if (i >= 0) a.sp.agents.splice(i, 1); }
    a.groundY = a.sp ? a.sp.y : (a.groundY !== undefined ? a.groundY : -0.2);
    a.transit = null; a.route = null; a.then = null; a.busy = null;
    endActivity(a);
    releaseSlot(a);
    if (a.state !== 'sit') { releaseSeat(a); a.state = 'stand'; }
    a.act = null; a.face = null; a.after = null;
    a.controlled = true;
    app.player = a;
  }
  function release(a) {
    const world = getWorld();
    if (a.busy) { const b = a.busy; a.busy = null; if (b.cleanup) b.cleanup(); }
    a.controlled = false; a.act = null; a.posture = null; a.place = null; a.tempItem = null;
    releaseSlot(a);
    if (a.state !== 'sit') releaseSeat(a);
    if (app.player === a) app.player = null;
    const home = world.homeFor(a);
    if (home.transit) { a.sp = null; a.state = 'go'; a.transit = home.transit; a.transitHome = home; return; }
    joinSpace(a, home.sp, home.role);
    if (a.state === 'sit' && a.seat) { a.timer = rand(3, 8); a.after = null; }
    else if (home.noLitter && a.carry) stand(a, rand(4, 6), 'scan', 'eat', () => { finishEating(a, false); decide(a); });
    else { a.state = 'stand'; decide(a); }
    if (home.noLitter) a.litter = false;
  }

  function nearestFreeSeat(p, maxD) {
    const world = getWorld();
    let best = null, bd = maxD;
    for (const list of [world.pathSeats, world.roundSeats, world.standSeats || []]) for (const s of list) {
      if (s.occ) continue;
      const d = Math.min(dist(s.ax, s.az, p.x, p.z), dist(s.x, s.z, p.x, p.z));
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  /** Take `seat`: she glides round to its front and onto it (update), whichever side she came from: the bench itself stood in the way of a walk there. */
  function sitAt(a, seat) {
    if (!a || !seat || seat.occ) return false;
    if (a.busy) endBusy(a, false);
    leaveSeat(a);
    seat.occ = a; a.seat = seat;
    a.state = 'sit'; a.seatFront = true;
    return true;
  }
  function standUp(a) { const s = a.seat; releaseSeat(a); a.state = 'stand'; a.busy = { route: [{ x: s.ax, z: s.az }] }; }
  function leaveSeat(a) { if (a.state === 'sit') { releaseSeat(a); a.state = 'stand'; } }

  /** Điểm tương tác dùng được gần nhất. kind: lọc loại; ignorePlayerFlag: cho hành động tự gọi. */
  const YIELD_M = 3; // metres a `yields` point counts as further away than it is
  /** How far `p` is from a point: from its spot, or from its area (`rect` [x1, z1, x2, z2]: a field, a bed, a tree; 0 inside). A point may carry its own `range`. */
  function pointDist(q, p) {
    return q.rect ? Math.hypot(Math.max(q.rect[0] - p.x, 0, p.x - q.rect[2]), Math.max(q.rect[1] - p.z, 0, p.z - q.rect[3])) : dist(q.x, q.z, p.x, p.z);
  }
  /** A stable id of a point for the action pick: its kind, and where it stands (an area that moves, like a beast's, is its kind). */
  const pointId = q => 'point:' + q.kind + (q.rect ? '' : '@' + q.x.toFixed(1) + ',' + q.z.toFixed(1));
  function nearestPoint(a, { kind = null, range = null, ignorePlayerFlag = false } = {}) {
    const world = getWorld();
    const p = a.g.position;
    let best = null, bd = Infinity;
    for (const q of world.points) {
      if (kind && q.kind !== kind) continue;
      const d = Registry.interactions.get(q.kind);
      if ((!d.player && !ignorePlayerFlag) || (d.reserve && q.occ)) continue;
      const dd = pointDist(q, p);
      if (dd > (range || q.range || d.range) || !d.canUse(a, q)) continue; // (canUse only for what is in reach: some read the world)
      // A travel point (`yields`: Về Làng, Vào nhà…) gives way to anything else in reach: standing by the gift
      // chest at the world's entrance, Space opened the way home instead of the chest
      const rank = dd + (d.yields ? YIELD_M : 0) + (d.bias || 0) - (heldId() === pointId(q) ? HYST_M : 0); // (the one offered last keeps it a little: two plots side by side do not flip)
      if (rank < bd) { bd = rank; best = q; }
    }
    return best;
  }
  function usePoint(a, q) {
    const d = Registry.interactions.get(q.kind);
    if (d.reserve) { q.occ = a; a.slot = q; }
    const at = q.rect ? { x: a.g.position.x, z: a.g.position.z } : { x: q.x, z: q.z }; // an area is used from where she stands (nearestPoint found her in reach: a fence may lie between)
    a.busy = {
      route: [at],
      then: () => {
        const place = resolve(d.place, q) || null;
        if (d.onStart) d.onStart(a, q);
        if (d.item) a.tempItem = d.item; // (what she holds while it lasts: a cup of tea; the others see it too, it rides on `carry`)
        a.busy = {
          endLabel: d.endLabel ? resolve(d.endLabel, q) : null, // (the button's word while she holds on: "Thức dậy")
          timer: d.hold ? Infinity : d.duration, hold: !!d.hold, face: q.face,
          act: d.act || null, posture: d.posture || null, place, exit: place ? { x: q.x, z: q.z } : null,
          cleanup: () => { releaseSlot(a); if (d.onEnd) d.onEnd(a, q); },
          done: () => { if (d.onDone) d.onDone(a, q); const msg = resolve(d.doneToast, q, a); if (msg) _UI.toast(msg); }
        };
      }
    };
  }

  /** Bắt đầu một hành động khai báo bằng defineAction. */
  function begin(a, def) {
    if (def.overlay) {
      a.overlay = { id: def.id, act: def.act, t: roll(resolve(def.duration, a)) };
      if (def.onStart) def.onStart(a);
      return;
    }
    leaveSeat(a);
    const p = a.g.position;
    a.busy = {
      timer: def.hold ? Infinity : roll(resolve(def.duration, a)), hold: !!def.hold,
      act: def.act || null, posture: def.posture || null, face: def.face ? def.face(a) : null,
      place: def.posture ? { x: p.x, z: p.z, heading: a.heading } : null,
      cleanup: () => { a.tempItem = null; },
      done: () => { if (def.onDone) def.onDone(a); const msg = resolve(def.doneToast, a); if (msg) _UI.toast(msg); }
    };
    a.tempItem = def.item || null;
    if (def.onStart) def.onStart(a);
  }
  const api = { begin, usePoint, nearestPoint, leaveSeat, standUp, endBusy };
  /**
   * While carrying / carried / hand in hand the body is taken: no sitting, lying, jumping,
   * dancing. Overlays (wave, eat, pet) and menu actions (bag, collect) still work; a short
   * standing action (photo, feed) only for the one leading by the hand, never on a piggyback.
   * `whileLinked: true|false` on an action overrides this.
   */
  function linkAllows(a, def) {
    const link = a === app.player ? app.link : null;
    if (!link) return true;
    if (def.whileLinked !== undefined) return !!def.whileLinked;
    if (def.overlay) return true;
    if (def.posture || def.hold) return false;
    if (def.run) return true;
    return link.role === 'lead' && !link.posture;
  }
  function linkBlockedToast() {
    const link = app.link;
    if (!link || !_UI) return;
    if (link.kind === 'piggyback') _UI.toast(link.role === 'lead' ? tt('play.dangCongBanTha') : tt('play.dangDuocCongXuong'));
    else _UI.toast(tt('play.dangNamTayBan'));
  }
  function startAction(a, def) {
    if (!a || app.paused) return;
    // While a booth game is played the player only plays it (no sitting, waving, photos…)
    const busyMsg = a === app.player ? busyMessage(Games.controls()) : null;
    if (busyMsg) { if (_UI) _UI.toast(busyMsg); return; }
    if (a.busy && a.busy.hold) return endBusy(a); // bấm lại để thôi nằm…
    if (a.busy || !def.available(a)) return;
    if (!linkAllows(a, def)) return linkBlockedToast();
    if (a.state === 'sit' && !def.whileSitting && !def.overlay && !def.run) return;
    if (def.run) def.run(a, api); else begin(a, def);
  }
  /**
   * What the action button could do for `a` right now, as candidates for action-pick.js (the one rule). An action with a
   * prompt is a candidate when it is available; `near(a)` (m, Infinity = not in reach) puts it among the things she stands
   * by, `self(a)` (or no `near` at all) makes it a state action that waits for nothing else to be in reach. `bias` (m) makes
   * it count as further, `mounted: true` says it is done from the saddle (any other makes a rider get off first).
   */
  function actionCandidates(a, sitting) {
    const list = [];
    Registry.actions.forEach(d => {
      if (!d.prompt || (sitting && !d.whileSitting) || !d.available(a) || !linkAllows(a, d) || (typeof d.prompt === 'function' && !d.prompt(a))) return;
      const self = d.self !== undefined ? !!resolve(d.self, a) : d.near === undefined;
      const dist = self ? 0 : d.near(a);
      if (!self && !(dist < Infinity)) return;
      list.push({
        id: 'action:' + d.id, label: d.promptLabel || resolve(d.label, a), run: () => startAction(a, d), dist, self, priority: d.priority,
        bias: d.bias || 0, mounted: !!d.mounted, urgent: !!d.urgent && (typeof d.urgent !== 'function' || !!d.urgent(a)),
      });
    });
    return list;
  }

  const SEAT_M = 1.5; // m: this close to a seat, sitting comes before an area (a tree's, a field's) it stands in
  /** A rider gets off first for anything done on foot (the ride plug-in answers; no plug-in, nothing to do). */
  const riding = a => !!Hooks.call('ride.riding', false, a);
  /** The action button's choice (one rule: game/action-pick.js; docs/claude/world.md "The action button"). */
  function context(a) {
    if (!a) return null;
    if (a.busy) return a.busy.hold ? { label: a.busy.endLabel || tt('play.dungDay'), run: () => endBusy(a) } : null;
    const sitting = a.state === 'sit', cands = actionCandidates(a, sitting);
    if (sitting) cands.push({ id: 'self:standUp', label: tt('play.dungDay'), run: () => standUp(a), dist: 0, self: true, priority: -1, mounted: true });
    else if (!(a === app.player && app.link)) { // (hand in hand: no benches or interaction points)
      const p = a.g.position, seat = nearestFreeSeat(p, 2.0);
      const seatM = seat ? Math.min(dist(seat.ax, seat.az, p.x, p.z), dist(seat.x, seat.z, p.x, p.z)) : Infinity;
      let q = nearestPoint(a);
      if (q && q.rect && seatM < SEAT_M) q = null; // right at a bench under a fruit tree: she sits
      if (q) {
        const d = Registry.interactions.get(q.kind), off = !!(d.off && d.off(q));
        cands.push({ id: pointId(q), label: resolve(d.label, q), off, run: () => { if (!off) usePoint(a, q); }, dist: pointDist(q, p), bias: (d.yields ? YIELD_M : 0) + (d.bias || 0), mounted: !!d.mounted });
      }
      if (seat) cands.push({ id: 'seat', label: seat.label || tt('play.ngoiXuongGhe'), run: () => sitAt(a, seat), dist: seatM });
    }
    const w = chooseAction(cands);
    if (!w) return null;
    const onFoot = !w.mounted && !w.self && !w.urgent && riding(a);
    return { label: w.label, off: w.off, id: w.id, run: onFoot ? () => { Hooks.call('ride.off', false, a); w.run(); } : w.run };
  }

  function readMove(dt) {
    const k = input.keys;
    const ix = clamp((k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + input.jx, -1, 1);
    const iy = clamp((k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - input.jy, -1, 1);
    // Chase view: the drag turns the camera (app.fpvYaw); W/S go away from / towards it, A/D to its sides; the character
    // turns to its walking way (as always) and the camera does not follow it round (no feedback loop).
    if (app.scope) return { mx: 0, mz: 0, len: 0 }; // looking through the telescope: the keys and the stick steer the view (game/scope.js)
    if (app.fpv && dt != null) {
      const yaw = app.fpvYaw || 0;
      const fwx = Math.cos(yaw), fwz = -Math.sin(yaw);      // hướng tiến
      const rx = Math.sin(yaw), rz = Math.cos(yaw);         // hướng ngang phải (D sang phải)
      return { mx: fwx * iy + rx * ix, mz: fwz * iy + rz * ix, len: Math.hypot(iy, ix) };
    }
    const engine = getEngine();
    const { camera, controls } = engine;
    let fx = controls.target.x - camera.position.x, fz = controls.target.z - camera.position.z;
    const fn = Math.hypot(fx, fz) || 1; fx /= fn; fz /= fn;
    const mx = fx * iy - fz * ix, mz = fz * iy + fx * ix;
    return { mx, mz, len: Math.hypot(mx, mz) };
  }
  function update(a, dt) {
    const p = a.g.position;
    a.vel = 0;
    if (!(a.busy && a.busy.timer !== undefined)) a.act = null;
    const w = walkRect(p.x, p.z);
    if (w) a.groundY = damp(a.groundY, w.y, 8, dt);
    // Walking to a spot picked on the map: the way to the next waypoint, as if a key were held
    const { mx, mz, len } = a === app.player ? AutoWalk.steer(a, readMove(dt), dt / SIM_SPEED) : readMove();
    const link = a === app.player ? app.link : null;
    // Booth games (game/games.js): a seeker waits while the hider hides (and when stunned); a
    // disguised hider stands still until a movement key turns them back (the server agrees)
    // Stunned (Player.stun: a zap, a bump…): stand in the given pose until it wears off
    if (a._stunUntil) {
      if (performance.now() < a._stunUntil) { a.state = 'stand'; a.act = a._stunAct; return; }
      a._stunUntil = 0; a._stunAct = null;
    }
    const games = a === app.player ? Games.controls() : NO_GAMES;
    if (games.length) {
      // Moved by a game whatever the keys say (knocked back, a dodge dash), and held in its circle
      const d = driftOf(games, dt);
      if (d) tryMove(a, d.dx, d.dz);
      clampToLeash(a, leashOf(games));
    }
    const gate = games.length ? moveGate(games, len) : null;
    if (gate) { a.state = 'stand'; a.vel = 0; if (gate.act !== undefined) a.act = gate.act; return; }
    if (link && link.role === 'follow') {
      // The server places a follower (multiplayer.js moves the model); holding a direction lets go
      if (len > 0.3) {
        link.holdT += dt;
        if (link.holdT >= RELEASE_HOLD_SEC && !link.sent) { link.sent = true; link.release(); }
      } else link.holdT = 0;
      a.vel = link.vel || 0;
      a.state = a.vel > 0.1 ? 'go' : 'stand';
      a.posture = link.posture; a.act = link.act;
      return;
    }
    if (a.busy) return runBusy(a, dt, len);
    if (a.state === 'sit') {
      turnTo(a, a.seat.h, dt);
      const s = a.seat, tx = a.seatFront ? s.ax : s.x, tz = a.seatFront ? s.az : s.z, rate = a.seatFront ? 12 : 6;
      p.x = damp(p.x, tx, rate, dt); p.z = damp(p.z, tz, rate, dt);
      if (a.seatFront && dist(p.x, p.z, tx, tz) < 0.3) a.seatFront = false;
      if (len > 0.3) standUp(a);
      return;
    }
    if (len > 0.15) {
      a.turn = a._mount ? gameData.spirits.ride.turn / SIM_SPEED : 12; // on a mount: a steady turn (a long beast swings round its seat; dt here is game time)
      turnTo(a, headingTo(mx, mz), dt);
      // One walking speed, the server's MAX_WALK_SPEED: there is no sprint (Shift and a pushed stick do nothing extra)
      // piggyback: slower; a game's factor (a hider walking about as a person); hungry: slower,
      // unless a game replaces hunger (a racer: the mount's speed, the server agrees: race.js)
      // on a Linh Thú: rideMult (game/spirit-ride.js; the server allows as much)
      const spd = WALK_SPEED * Math.min(1, len) * (link ? link.speedMult : 1)
        * (a === app.player ? speedFactor(games) : 1) * (a.rideMult || 1);
      let moved = walkMove(a, mx / len * spd * dt, mz / len * spd * dt);
      // A game's circle the player must stay in (the race: start ring, home before the race ends)
      if (clampToLeash(a, leashOf(games))) moved = Math.min(moved, spd * dt);
      // Out of a ring closed to outsiders while a match is on (a game's keepOut, the server agrees)
      if (a === app.player && !games.length && pushOutOfKeepOuts(a)) moved = Math.min(moved, spd * dt);
      a.vel = dt > 0 ? moved / dt : 0;
      a.state = 'go';
    } else a.state = 'stand';
    if (a === app.player && _UI && !AutoWalk.walking) {
      const joke = wallHint(getWorld().inner, p.x, p.z, mx, mz, len, dt);
      if (joke) _UI.toast(joke, 3200);
    }
    if (link) { a.posture = link.posture; a.act = link.act; }
    // A game may hold the facing (a blow keeps its aim while winding up)
    const lockH = games.length ? faceLockOf(games) : null;
    if (lockH !== null) a.heading = lockH;
  }
  /** Back inside a game's leash {x,z,r[,corner]} if outside it; true if it moved the player. */
  function clampToLeash(a, leash) {
    if (!leash) return false;
    const p = a.g.position, pull = leashPull(leash, p.x - leash.x, p.z - leash.z);
    if (!pull) return false;
    tryMove(a, pull.dx, pull.dz);
    return true;
  }
  /** Out of the rings closed to outsiders right now (Games keepOut: a match's ring); the server refuses a step in too. */
  function pushOutOfKeepOuts(a) {
    let pushed = false;
    for (const k of Games.keepOuts()) {
      const p = a.g.position, dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz);
      if (d >= k.r) continue;
      const ux = d > 1e-6 ? dx / d : 1, uz = d > 1e-6 ? dz / d : 0;
      tryMove(a, ux * (k.r - d), uz * (k.r - d));
      pushed = true;
    }
    return pushed;
  }
  /** Stop whatever the player is doing (a two-player animation is about to start). */
  function endBusyOf(a) {
    if (a.busy) endBusy(a, false);
    leaveSeat(a);
  }
  /**
   * Hold a walker still for `sec` real seconds in the arm pose `act` (an event zapped them…). Not
   * while seated or busy with an action (the pose would pull them off the bench). @returns stunned
   */
  function stun(a, sec, act = null) {
    if (!a || a.busy || a.state === 'sit') return false;
    Registry.emit('stun', a, act); // a rider is knocked off their Linh Thú (game/spirit-ride.js)
    a._stunUntil = performance.now() + sec * 1000;
    a._stunAct = act;
    a.act = act;
    return true;
  }
  /**
   * A free bench of the stands that shows the stage (seat.view) near `p`: one of the `pick` nearest,
   * at random (two players asking at once rarely get the same one), none with a player in `taken`
   * ([{x, z}], the others in the room: their sitting is not marked on our benches) on it. Or null.
   */
  function freeStandSeat(p, taken = [], pick = 5) {
    const world = getWorld();
    const free = ((world && world.standSeats) || [])
      .filter(s => !s.occ && s.view && !taken.some(q => dist(q.x, q.z, s.x, s.z) < 0.7 || dist(q.x, q.z, s.ax, s.az) < 0.5))
      .map(s => ({ s, d: dist(s.ax, s.az, p.x, p.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, pick);
    return free.length ? free[Math.floor(Math.random() * free.length)].s : null;
  }
  return { take, release, update, separate: separatePlayer, context, startAction, use: usePoint, endBusyOf, nudge: tryMove, stun, moveInput: readMove, sitAt, freeStandSeat };
})();

export { input, HAS_TOUCH, app, Player };
