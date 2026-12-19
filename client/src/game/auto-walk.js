/**
 * Auto-walk — walk by yourself to a spot picked on the map.
 *
 *   - a tap on the open map picks a spot (`pick`): it is moved to the nearest place a player can
 *     stand that is reachable from here, and the route is drawn on the map with a pin;
 *   - the map's "Đi tới đây" button (`go`) starts the walk. Walking is the same as holding a
 *     movement key towards the next waypoint (Player.update asks `steer`), so speed, hunger,
 *     collisions and the server's move check are exactly those of walking by hand;
 *   - any movement key or stick push, a seat or action, a jump in position (teleport, server
 *     correction far away), or a game starting (race, hide and seek) ends it; stuck for a moment
 *     (pushed by animals or people) finds a new route, stuck again and again gives up;
 *   - not available while a game is played or while being led by another player (`lockReason`).
 *
 * The walkable grid (0.6 m cells) is built from the world's walk rects and player blockers, the
 * same ones Player.tryMove checks, each time a route is planned: the village changes its blockers.
 */
import * as THREE from 'three';
import { planOnGrid, buildWalkGrid } from '@shared/nav-path';
import { getWorld } from './state.js';
import { app } from './player.js';
import { Games } from './games.js';
import { mapMarks } from './map-marks.js';
import { Sound } from '../audio/sound.js';
import { Layers } from '../ui/layers.js';
import { el } from '../ui/dom.js';
import { pixelIcon } from '../ui/icons.js';

import { t as tt } from '../i18n.js';
let _UI = null;
export function setUI(ui) { _UI = ui; }
const toast = (text, ms) => { if (_UI) _UI.toast(text, ms); };

const CELL = 0.6;
const WALK_MARGIN = 0.3;   // Player.okAt keeps 0.25 m inside a walk rect; a little more
const BODY_PAD = 0.46;     // player radius (0.36) and a little more round blockers
const WAYPOINT_R = 0.35;   // a waypoint is passed this close
const ARRIVE_R = 0.6;      // the last one counts as arrived this close
const SNAP_MAX = 6;        // a tapped spot is moved at most this far to a place one can stand
const START_HOP = 1.2;     // standing in a pocket the grid cut off: start from the open zoo this close
const STUCK_SEC = 0.8;     // seconds of the walk's own steps (dt): moved less than STUCK_MIN in that time is stuck
const STUCK_MIN = 0.4;
const MAX_REPLANS = 2;
const RESUME_MS = 20000;   // how long a `resume` walk plans again after far corrections before it gives up
const JUMP = 3;            // m between two updates: moved by something else (teleport, correction)

/* ── Grid ─────────────────────────────────────────────────────── */

/**
 * The walkable grid of the world: free where Player.tryMove would let a player stand, less the rings
 * closed to outsiders right now (Games.keepOuts: the stage's ring while the band plays), which a walk
 * by hand is pushed out of too: a route across one ended stuck at the gate.
 */
const walkGridOf = world => buildWalkGrid({ walk: world.walk, obstacles: [...world.playerObst, ...Games.keepOuts()], cell: CELL, margin: WALK_MARGIN, pad: BODY_PAD });

const routeLength = (from, pts, i = 1) => {
  let n = 0, p = from;
  for (; i < pts.length; i++) { n += Math.hypot(pts[i].x - p.x, pts[i].z - p.z); p = pts[i]; }
  return n;
};

/**
 * A route from `from` to (as near as one can stand to) `to`, or { error } in Vietnamese.
 * @returns {{ target: {x,z}, path: {x,z}[], dist: number } | { error: string }}
 */
export function planRoute(world, from, to) {
  const g = walkGridOf(world);
  if (!g) return { error: tt('play.banDoNayKhong') };
  // Where I stand may be a blocked cell (brushing a fence) or a cell or two the coarse grid cut off
  // (a stand tier past the tree): planOnGrid starts from the free cell next to me, or the open zoo's within a step
  const plan = planOnGrid(g, from, to, { snapMax: SNAP_MAX, startMax: 3, hop: START_HOP });
  if ('error' in plan) return { error: plan.error === 'start' ? tt('play.khongTimDuocDuong') : tt('play.choDoKhongDi') };
  return { target: plan.target, path: plan.path, dist: routeLength(from, plan.path) };
}

/* ── State ────────────────────────────────────────────────────── */

/** pending: picked on the map, waiting for "Đi"; walk: being walked. Both { target, path, dist }. */
let pending = null, walk = null;
let idx = 1, last = null, checkAt = 0, checkPos = null, replans = 0, ringT = 0, barT = 0;
let handAt = 0; // when the player last took a walk over by hand (stick / key): a game-made walk that watches itself must not start again after it
let stuckT = 0; // step time walked since the last stuck check (a slow tablet's clamped frames count as they move)

/** Why auto-walk is off right now (Vietnamese), or null when it may be used. */
function lockReason() {
  if (Games.playing()) return tt('play.dangChoiTroChoi');
  if (app.link && app.link.role === 'follow') return tt('play.banDangDuocBan');
  return null;
}

/** Pick a spot on the map. Returns the plan, or { error }; the plan is kept as `pending`. */
function pick(x, z) {
  const world = getWorld(), me = app.player;
  if (!world || !me) return { error: tt('play.chuaVaoSoThu') };
  const why = lockReason();
  if (why) return { error: why };
  const plan = planRoute(world, me.g.position, { x, z });
  pending = plan.error ? null : plan;
  return plan;
}

function clearPending() { pending = null; }

/**
 * Start walking the pending route. `quiet`: a walk the game starts for the player (the summon ceremony walking
 * them to the Ổ ấp): no bar, no sound, nothing said on arrival or when it stops. `resume`: a far correction of the position (a server
 * reply that crossed a teleport on a slow link) plans the route again from where the player stands, for RESUME_MS, instead of ending the walk.
 */
function go({ quiet = false, resume = false } = {}) {
  if (!pending || !app.player) return false;
  const why = lockReason();
  if (why) { if (!quiet) toast(why); pending = null; return false; }
  walk = pending; pending = null;
  walk.quiet = quiet;
  walk.resumeUntil = resume ? performance.now() + RESUME_MS : 0;
  begin(app.player);
  if (!quiet) Sound.play('click');
  if (walk.tapped) { ringT = performance.now(); spawnRing(walk.target); } // a tap on the ground answers at once with the ring (the walk itself stays quiet)
  return true;
}

function begin(me) {
  idx = 1; replans = 0;
  last = { x: me.g.position.x, z: me.g.position.z };
  checkAt = performance.now(); checkPos = { ...last }; stuckT = 0;
  ringT = 0;
  showBar();
}

/** Stop walking; `text` is told to the player. */
function cancel(text) {
  if (!walk) return;
  const quiet = walk.quiet;
  walk = null;
  showBar();
  if (text && !quiet) toast(text);
}

function arrive() {
  const quiet = walk && walk.quiet;
  walk = null;
  showBar();
  if (quiet) return;
  Sound.play('success');
  toast(tt('play.toiNoiRoi'));
}

/** Find a new route from here to the same target, after being stuck. */
function replan(me) {
  const world = getWorld();
  const plan = world ? planRoute(world, me.g.position, walk.target) : { error: true };
  if (plan.error || ++replans > MAX_REPLANS) { cancel(tt('play.khongDiTiepDuoc')); return; }
  const n = replans;
  plan.quiet = walk.quiet; plan.tapped = walk.tapped;
  walk = plan;
  begin(me);
  replans = n;
}

/** After a far correction of a `resume` walk: a new route to the same target from where the player stands now. */
function resumeWalk(me) {
  const world = getWorld(), plan = world ? planRoute(world, me.g.position, walk.target) : { error: true };
  if (plan.error) return false;
  plan.quiet = walk.quiet; plan.tapped = walk.tapped; plan.resumeUntil = walk.resumeUntil;
  walk = plan;
  begin(me);
  return true;
}

/**
 * Called by Player.update for the controlled player with the hand-made input. Returns the
 * input to walk with: the hand-made one, or the way to the next waypoint while auto-walking.
 */
function steer(a, move, dt = 1 / 60) {
  if (!walk) return move;
  if (move.len > 0.3) { handAt = performance.now(); cancel(null); return move; } // the player takes over
  const why = lockReason();
  if (why) { cancel(tt('play.daDungTuDi')); return move; }
  if (a.busy || a.state === 'sit') { cancel(null); return move; }
  const p = a.g.position;
  if (Math.hypot(p.x - last.x, p.z - last.z) > JUMP && !(walk.resumeUntil > performance.now() && resumeWalk(a))) { cancel(null); return move; }
  last.x = p.x; last.z = p.z;

  // Next waypoint
  let t = walk.path[idx];
  while (t && idx < walk.path.length - 1 && Math.hypot(t.x - p.x, t.z - p.z) < WAYPOINT_R) t = walk.path[++idx];
  const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
  if (idx === walk.path.length - 1 && d < ARRIVE_R) { arrive(); return move; }

  const now = performance.now();
  // Stuck = little ground for the steps taken, not for the wall-clock time: frames under ~6 fps are clamped,
  // so a slow device walked less per real second and was told "kẹt" on an open path
  stuckT += Math.min(dt, 0.25);
  if (stuckT > STUCK_SEC) {
    const movedBy = Math.hypot(p.x - checkPos.x, p.z - checkPos.z);
    stuckT = 0; checkAt = now; checkPos = { x: p.x, z: p.z };
    if (movedBy < STUCK_MIN) { replan(a); if (!walk) return move; }
  }
  if (!walk.quiet && now - barT > 250) { barT = now; updateBar(p); }
  if ((!walk.quiet || walk.tapped) && now - ringT > 1200) { ringT = now; spawnRing(walk.target); }
  // Ease off on the last half metre so the walker stops on the spot
  const len = idx === walk.path.length - 1 ? Math.min(1, Math.max(0.4, d / 0.5)) : 1;
  return { mx: dx / d * len, mz: dz / d * len, len };
}

/* ── Map marks: the route and a pin ───────────────────────────── */

mapMarks.add((ctx, toBg, k) => {
  const plan = pending || walk;
  const me = app.player;
  if (!plan || !me) return;
  const pts = [me.g.position, ...plan.path.slice(walk === plan ? idx : 1)].map(q => toBg(q.x, q.z));
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  const line = (w, color, dash) => {
    ctx.setLineDash(dash); ctx.lineWidth = w * k; ctx.strokeStyle = color;
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  };
  line(6, '#4a3320', []);
  line(3.5, '#ffd23f', [7 * k, 5 * k]);
  // The pin: a red head with a highlight, dark edge (icons.js `pin` colours)
  const [x, y] = pts[pts.length - 1];
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(x, y, 7 * k, 0, Math.PI * 2);
  ctx.fillStyle = '#d8483c'; ctx.fill(); ctx.lineWidth = 2.4 * k; ctx.strokeStyle = '#24331f'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x - 2 * k, y - 2 * k, 2 * k, 0, Math.PI * 2); ctx.fillStyle = '#fff8e7'; ctx.fill();
  ctx.restore();
});

/* ── The ground ring at the target, pulsing while walking ─────── */

const ringGeo = new THREE.RingGeometry(0.85, 1, 32);
ringGeo.rotateX(-Math.PI / 2);
const rings = [];
function groundY(world, x, z) {
  for (const w of world.walk) if (x > w.x1 && x < w.x2 && z > w.z1 && z < w.z2) return w.y || 0;
  return 0;
}
function spawnRing(t) {
  const world = getWorld();
  if (!world) return;
  const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(ringGeo, mat);
  mesh.position.set(t.x, groundY(world, t.x, t.z) + 0.18, t.z);
  mesh.scale.setScalar(0.3);
  world.dynamicRoot.add(mesh);
  rings.push({ mesh, t: 0 });
}
/** Grow and fade the rings (real seconds); called once a frame. */
export function updateAutoWalkFx(dt) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.t += dt;
    const k = Math.min(1, r.t / 1.1);
    r.mesh.scale.setScalar(0.3 + 0.9 * k);
    r.mesh.material.opacity = 0.85 * (1 - k);
    if (k >= 1) { if (r.mesh.parent) r.mesh.parent.remove(r.mesh); r.mesh.material.dispose(); rings.splice(i, 1); }
  }
}

/* ── The bar while walking: "Đang tự đi · 45 m" and Dừng ─────── */

const bar = el('div', 'linkBar autoWalkBar');
bar.hidden = true;
const barText = el('span', 'lb-text');
const stopBtn = el('button', 'releaseBtn', tt('play.dung'));
stopBtn.type = 'button';
stopBtn.addEventListener('click', () => cancel(null));
const barMain = el('div', 'lb-main');
barMain.append(barText);
bar.append(barMain, stopBtn);
Layers.bottom.add(bar, { priority: 22 });

function updateBar(p) {
  if (!walk) return;
  const left = Math.round(routeLength(p, walk.path, idx));
  const icon = pixelIcon('pin');
  if (icon) icon.classList.add('pix-inline');
  barText.replaceChildren(...(icon ? [icon] : []), tt('play.dangTuDiM', { left }));
}
function showBar() {
  bar.hidden = !walk || !!walk.quiet;
  if (walk && !walk.quiet && app.player) updateBar(app.player.g.position);
}

export const AutoWalk = {
  pick, go, cancel, clearPending, steer, lockReason,
  get pending() { return pending; },
  get walking() { return !!walk; },
  /** performance.now() of the last stick / key take-over of a walk (0: never). */
  get handAt() { return handAt; },
  /** The route being walked ({ target, path, tapped }), or null. */
  get route() { return walk; },
  /** Index of the waypoint being walked to: changes each time a bend of the route is passed. */
  get leg() { return walk ? idx : -1; },
  /** Leaving the game: forget everything. */
  reset() { pending = null; walk = null; showBar(); },
};
