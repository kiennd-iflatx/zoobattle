/**
 * The chase view's camera (Cài đặt > Đồ hoạ; game-data `fpv`, app.js setFpv): behind and a little above the player,
 * looking ahead along the turn the drag gave it (app.fpvYaw / fpvPitch), so the sky and the horizon show.
 *   - the camera is rigid to the player (no trailing), only the turn and the distance ease;
 *   - something solid between the player and the camera (a wall, a fence, a tree: world.playerObst, which has no
 *     heights, so one counts up to `fpv.obstH` m) pulls the camera in before it: it comes close inside the house,
 *     and eases out again once the way is clear;
 *   - inside the cabin (app.inRoom, set by homestead/building-view.js) the camera is kept inside the room instead;
 *   - release: it eases out only after the way has stayed clear (+ outGap) for holdOut s, so a corridor or a post passed does not pump it;
 *   - fpv.indoor (the aquarium's corridors): a nearer preset, eased in and out with the zone;
 *   - riding: `fpv.chase.<way>` lets it lie further back and higher so the whole mount shows.
 */
import gameData from '@shared/game-data';
import { getWorld, worldSerial } from './state.js';
import { hitsObst, obstNear } from './nav.js';
import { stepSolids, solidAt, solidWideAt } from './chase-solids.js';

const STEP = 0.3;              // metres between the samples of the player→camera line
let dist = null;               // the eased distance (null = take the wanted one at once)
let hold = 0;                  // seconds the way has stayed clear beyond `dist + outGap` (the release waits for it)
let lineT = 0, nearT = 0, lineA = 0;      // seconds the line / the camera's own ring has been cutting the distance (lineDelay / nearDelay)
let releasing = false;         // the hold ran out: ease out to `free` until it is reached
let indoorMix = 0;             // 0..1: how far the indoor preset (fpv.indoor: a corridor) is in force; eased, never a snap
let speedSm = 0;               // the player's own speed, eased (m/s): a fast mover gets a short hold
let lastX = null, lastZ = null;
let roomSeen = false, worldSeen = 0; // a room or a world change starts the distance again (a world's serial, never the world: holding it would keep a left world alive)
let focusSm = null;            // the eased height of the point it looks at (the gait's bob never reaches the picture)
let rideSeen = false;          // was I on a mount last frame (getting on or off resets the pitch)
const _pt = { x: 0, z: 0 };
const _C = {};                 // the game-data fpv with the preset's near ring laid over it (prototype = fpv)
const _S = { dist: null, hold: 0, releasing: false, speed: 0 };
const NEAR_X = [1, -1, 0, 0], NEAR_Z = [0, 0, 1, -1];

/** Start again at the player's own distance (the view opens, a room is entered). */
export function resetChaseCam(app) {
  dist = null; focusSm = null; rideSeen = false; hold = 0; releasing = false; lineT = nearT = lineA = 0; indoorMix = 0; speedSm = 0; lastX = lastZ = null; roomSeen = false; worldSeen = 0;
  if (app && app.player && app.player.g) app.fpvYaw = app.fpvYawT = app.player.g.rotation.y;
  if (app) app.fpvPitch = app.fpvPitchT = gameData.fpv.pitch;
}

/**
 * The farthest distance (≤ `want`, ≥ C.minDist) the camera may sit along the unit direction (bx, by, bz) from the
 * focus point (ox, oz) at height `h0` over the ground: the line stops before the first blocker low enough to matter.
 */
export function clearDistance(obst, ox, oz, h0, bx, by, bz, want, C) {
  for (let t = C.minDist; t <= want; t += STEP) {
    if (h0 + by * t > C.obstH) return want; // the line is above everything from here on
    _pt.x = ox + bx * t; _pt.z = oz + bz * t;
    if (hitsObst(obstNear(obst, _pt, C.camR), _pt.x, _pt.z, C.camR, null, true)) return Math.max(C.minDist, t - STEP);
  }
  return want;
}

/**
 * Same, against the drawn scene (chase-solids.js): six lines — the chest and the head, left, middle and right of the
 * player — so nothing covers part of the player. `oy` = the focus point's height, `head` = how far above it the head is.
 */
/** What the last clearDistanceDrawn found before the camera's own ring was checked (the lines player→camera only). */
export const split = { line: 0 };
export function clearDistanceDrawn(ox, oz, oy, head, bx, by, bz, want, C, solid = solidAt, solidWide = solid) {
  const px = -bz, pz = bx, pl = Math.hypot(px, pz) || 1; // sideways, horizontal
  let best = want;
  for (let si = 0; si < 3; si++) for (let ui = 0; ui < 2; ui++) {
    const side = si === 0 ? 0 : si === 1 ? -C.sideR : C.sideR, up = ui ? head : 0;
    const sx = ox + px / pl * side, sz = oz + pz / pl * side, sy = oy + up;
    for (let t = C.minDist; t <= best + 1e-6; t += STEP) {
      const tt = Math.min(t, best);
      if (solid(sx + bx * tt, sy + by * tt, sz + bz * tt)) { best = Math.max(C.minDist, t - STEP); break; }
      if (tt === best) break;
    }
  }
  // the camera itself must not hover right over, or beside, a roof or a wall (it would fill a corner of the picture):
  // from `best` inward, the farthest spot where the four points round it and 1.5 m under it are all clear (no cliff:
  // it cuts only what it must, so a wall that comes and goes at the edge of the ring moves the camera a step, not 2.4 m)
  const nearR = C.nearR, nearDrop = C.nearDrop; split.line = best;
  for (let t = best; t >= C.minDist - 1e-6; t -= STEP) {
    const tc = Math.max(t, C.minDist), cx = ox + bx * tc, cy = oy + by * tc, cz = oz + bz * tc;
    let hit = false;
    for (let k = 0; k < 8 && !hit; k++) hit = solidWide(cx + NEAR_X[k >> 1] * nearR, cy - (k & 1) * nearDrop, cz + NEAR_Z[k >> 1] * nearR);
    if (!hit) return tc;
  }
  return C.minDist;
}

/**
 * Ease the camera's distance towards the way that is `free` (≤ `want`). A pull-in is fast; a release is slow and waits:
 * only when the way has stayed clear beyond `dist + outGap` for `holdOut` seconds (less when moving fast) does it ease out,
 * so a corridor's flicker or a post passed does not pump it. `S` = { dist, hold, releasing, speed, nearT, lineT, lineA }; returns the new distance.
 */
export function easeDist(S, free, want, dt, F, line = free) {
  // a cut counts once it has lasted a while, so a post, a corner or a tree passed in a few frames does not move the camera:
  // the line player→camera `lineDelay` s; a cut made only by the camera's own ring (something beside it) `nearDelay` s;
  // a wall that stays is felt either way
  // The timers fall back slowly (not to zero on one clear frame), and a line cut on half of the last 0.5 s (about) counts at once,
  // so a fence with gaps or a colonnade cannot keep the player hidden by flickering faster than the delay.
  const lineCut = line < want - 1e-3, nearCut = free < line - 1e-3;
  S.lineT = lineCut ? (S.lineT || 0) + dt : Math.max(0, (S.lineT || 0) - dt);
  S.nearT = nearCut ? (S.nearT || 0) + dt : Math.max(0, (S.nearT || 0) - dt);
  S.lineA = (S.lineA || 0) + ((lineCut ? 1 : 0) - (S.lineA || 0)) * Math.min(1, dt / 0.5);
  const lineHeld = lineCut && (S.lineT >= F.lineDelay || S.lineA >= 0.4);
  const effLine = lineCut && !lineHeld ? want : line;
  free = nearCut && S.nearT < F.nearDelay ? effLine : nearCut ? (lineCut && !lineHeld ? want : free) : effLine;
  if (S.dist === null || Math.abs(S.dist - want) > 60) { S.dist = free; S.hold = 0; S.releasing = false; }
  const d = S.dist;
  let goal = d, rate = F.pullIn;
  if (free < d) { // pull in (a small one is held off: the line is sampled in steps)
    S.hold = 0; S.releasing = false;
    if (d - free >= F.pullHold) goal = free;
  } else {
    const clear = free > d + F.outGap || (free >= want - 1e-3 && free > d + 0.02);
    if (S.releasing) { if (free - d < 0.03) S.releasing = false; }
    else if (clear) {
      S.hold += dt;
      if (S.hold >= F.holdOut * (S.speed > F.fastSpeed ? F.fastHold : 1)) S.releasing = true;
    } else S.hold = 0;
    if (S.releasing) { goal = free; rate = F.pullOut; }
  }
  S.dist = d + (goal - d) * (1 - Math.exp(-rate * dt));
  return S.dist;
}

/** Place `engine.camera` for this frame (call instead of OrbitControls). `app`: fpvYaw/fpvPitch (+ T) are the turn. */
export function placeChaseCamera(engine, me, dt, app) {
  const F = gameData.fpv, { camera, controls } = engine, p = me.g.position, s = me.g.scale.x, world0 = getWorld();
  const mount = !!me._mount;
  const ride = mount && me._spiritRide && gameData.spirits.species[me._spiritRide.id]; // the Linh Thú I ride (its dáng: walk, fly, dragon…)
  const R = mount ? F.chase[ride && ride.way] || F.chase.other : null;
  if (mount !== rideSeen) { // getting on turns the view to where the mount faces; both ways go to that view's own pitch
    rideSeen = mount;
    if (mount) app.fpvYawT = me.g.rotation.y;
    app.fpvPitchT = (R || F).pitch;
  }
  const ease = 1 - Math.exp(-F.look * dt);
  app.fpvYaw += (app.fpvYawT - app.fpvYaw) * ease;
  app.fpvPitch += (app.fpvPitchT - app.fpvPitch) * ease;
  const room = app.inRoom; // inside the cabin (roof lifted, near walls sunk): no blocker, the camera is kept in the room, nearer and steeper over the furniture
  const yaw = app.fpvYaw;
  let pitch = room ? Math.min(app.fpvPitch, F.roomPitch) : app.fpvPitch;
  // a corridor (the aquarium): the nearer indoor preset, eased in and out with the zone so it never snaps
  const zc = world0 && world0.zoneCtl && world0.zoneCtl.currentZone, I = F.indoor;
  indoorMix += ((!room && zc && I && !(R && R.minY) && I.zones.includes(zc.id) ? 1 : 0) - indoorMix) * (1 - Math.exp(-(I ? I.ease : 1) * dt));
  if (indoorMix < 0.002) indoorMix = 0;
  let wantBase = (R || F).dist * s;
  if (indoorMix > 0) wantBase += (Math.min(wantBase, I.dist * s) - wantBase) * indoorMix; // a ridden mount keeps the smaller of its own; a flying mount (`minY`) already clears the glass and takes none
  const want = room ? Math.min(wantBase, F.roomDist * s) : wantBase;
  if (Object.getPrototypeOf(_C) !== F) Object.setPrototypeOf(_C, F); // the near ring and drop follow the preset too
  _C.nearR = F.nearR + (I && indoorMix > 0 ? (I.nearR - F.nearR) * indoorMix : 0);
  _C.nearDrop = F.nearDrop + (I && indoorMix > 0 && I.nearDrop !== undefined ? (I.nearDrop - F.nearDrop) * indoorMix : 0);
  let cp = Math.cos(pitch);
  let fx = Math.cos(yaw) * cp, fy = Math.sin(pitch), fz = -Math.sin(yaw) * cp; // the way the camera turns to the player
  // a teleport, a gate, a world change or a room entered / left: the distance starts again at once (never held close from before),
  // the speed never spikes from the jump
  const jumped = lastX !== null && Math.hypot(p.x - lastX, p.z - lastZ) > 6 + 40 * dt;
  const wid = worldSerial(world0);
  if (jumped || wid !== worldSeen || !!room !== roomSeen) { dist = null; hold = 0; releasing = false; lineT = nearT = lineA = 0; speedSm = 0; lastX = lastZ = null; }
  worldSeen = wid; roomSeen = !!room;
  const ground = me.groundY || 0;
  const focusRaw = p.y + (R || F).focus * s;
  // the height follows the person's own, eased: a stride's bob (±0.15 m at 3-4 Hz) is cut, a jump, a soar or a slope
  // is followed within focusLag metres; a teleport (more than 3 m off) takes it at once
  if (focusSm === null || Math.abs(focusRaw - focusSm) > 3) focusSm = focusRaw;
  focusSm += (focusRaw - focusSm) * (1 - Math.exp(-F.focusEase * dt));
  focusSm = Math.min(focusRaw + F.focusLag * s, Math.max(focusRaw - F.focusLag * s, focusSm));
  const focusY = focusSm;
  const world = world0;
  const drawn = !room && stepSolids(world); // the scene's own shapes once folded (a few ms a frame at first), else the blocker list
  const free = room ? want : drawn ? clearDistanceDrawn(p.x, p.z, focusY, 0.45 * s, -fx, -fy, -fz, want, _C, solidAt, solidWideAt)
    : world && world.playerObst ? clearDistance(world.playerObst, p.x, p.z, focusY - ground, -fx, -fy, -fz, want, _C) : want;
  if (lastX !== null && dt > 0) speedSm += (Math.min(40, Math.hypot(p.x - lastX, p.z - lastZ) / dt) - speedSm) * (1 - Math.exp(-6 * dt));
  lastX = p.x; lastZ = p.z;
  _S.dist = dist; _S.hold = hold; _S.releasing = releasing; _S.speed = speedSm; _S.nearT = nearT; _S.lineT = lineT; _S.lineA = lineA;
  dist = easeDist(_S, free, want, dt, F, drawn ? split.line : free); hold = _S.hold; releasing = _S.releasing; nearT = _S.nearT; lineT = _S.lineT; lineA = _S.lineA;
  if (dist < want) { // pulled in by something: rise over it (a steeper look down) so a low roof or a counter does not fill the picture
    pitch -= F.pullTilt * (1 - dist / want); cp = Math.cos(pitch);
    fx = Math.cos(yaw) * cp; fy = Math.sin(pitch); fz = -Math.sin(yaw) * cp;
  }
  let cy = focusY - fy * dist;
  cy = Math.max(cy, ground + F.floor, R && R.minY ? ground + R.minY : -1e9);
  let cx = p.x - fx * dist, cz = p.z - fz * dist;
  if (room) { cx = Math.min(Math.max(cx, room[0] + F.roomInset), room[2] - F.roomInset); cz = Math.min(Math.max(cz, room[1] + F.roomInset), room[3] - F.roomInset); }
  camera.position.set(cx, cy, cz);
  controls.target.set(p.x, focusY, p.z);
  const pl = pitch + F.lift, cl = Math.cos(pl); // aims a little above the player: the horizon comes into the frame
  camera.lookAt(camera.position.x + Math.cos(yaw) * cl * 10, camera.position.y + Math.sin(pl) * 10, camera.position.z - Math.sin(yaw) * cl * 10);
}
