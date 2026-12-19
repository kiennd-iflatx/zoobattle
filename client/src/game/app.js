/**
 * 17. APP — main game loop, enterGame, event wiring.
 */
import { FpsBadge } from '../ui/fps-badge.js';
import { comedyFrameStart } from './comedy/index.js';
import * as THREE from 'three';
import { warmEffects } from './fx-warm.js';
import { loadDone } from '../load-bar.js';
import { WARMUP_STEPS, SIM_SPEED, SIM_MAX_STEP } from './config.js';
import { reportIssue } from '../report-issue.js';
import { $ } from './util.js';
import { getEngine } from './state.js';
import { updateAnimalBatch } from './animal-batch.js';
import { poseTurn, othersBeastOff as othersBeastOffRule } from './animal-batch-rules.js';
import { getWorld, setWorld } from './state.js';
import { AnimalAI, PersonAI, setChaseView } from './ai.js';
import { Player, input, app, seatView } from './player.js';
import { tapStart, isTap } from '../ui/canvas-tap.js';
import { blocksWorld } from '../ui/overlays.js';
import { updateWalkTrail } from './walk-trail.js';
import { solidHit } from './tap-pick.js';
import { groundTapTaken, personTapTaken, screenTapTaken } from './ground-tap.js';
import { pushOut, separate } from './nav.js';
import { kit } from '../engine/kit.js';
import { shakeCamera, unshakeCamera } from './screen-shake.js';
import { makeAside, asideStep } from './chase-aside.js';
import { updateFpvSky, disposeFpvSky, fpvView } from './fpv-sky.js';
import { placeChaseCamera, resetChaseCam } from './chase-cam.js';
import { dropSolids } from './chase-solids.js';
import { beforeWorldLeave, afterWorldLeave } from './world-leak-check.js';
import { Perf } from '../ui/perf-stats.js';
import { runFrameHooks } from './frame-hooks.js';
import { buildDefaultZoo } from './levels.js';
import { updatePlayerIcons } from '../home-doors.js'; // (loaded only when a feature is switched on)
import { updateZones } from './zones.js';
import { updateAmbience, resetAmbience, Ambience } from './ambience.js';
import { Sound } from '../audio/sound.js';
import { updateSleepBubbles } from '../ui/sleep-bubbles.js';
import { updateWater } from './water.js';
import { updateFlair } from './flair/flair.js';
import { updateNpcFlair } from './flair/npc-flair.js';
import { Scope } from './scope.js';
import { MAX_WALK_SPEED } from '@shared/validation';
import { ViewZoom } from './view-zoom.js';
import { aheadOffset } from './view-zoom-rules.js';
import { AutoWalk, updateAutoWalkFx, setUI as setAutoWalkUI } from './auto-walk.js';
import { pixelIcon } from '../ui/icons.js';
import { el } from '../ui/dom.js';
import { HudBar } from '../ui/hud-registry.js';
import { Controls } from '../ui/controls-glue.js';
import { Games } from './games.js';
import { stepsOffCamera } from './off-camera.js';
import { t } from '../i18n.js';
import { Portal } from '../portal/index.js';
import { PortalRooms } from './portal-rooms.js';
import { createPacer, effectiveCap } from './frame-pacer.js';
import { Settings } from './settings.js';
import gameData from '@shared/game-data';
import { noteRenderedFrame } from './frame-budget.js';
import { noteDrawnFrame } from '../perf-beacon.js';

/* Late-bound modules — set after they initialise */
let UI = null;
export function setUI(ui) { UI = ui; setAutoWalkUI(ui);  }

/* ── Marker (floating arrow above player) ─────────────────────── */
const marker = new THREE.Mesh(
  new THREE.ConeGeometry(0.22, 0.42, 4),
  kit.toonMat({ color: 0xffd23f, emissive: 0xc98a00, emissiveIntensity: 0.5 })
);
marker.rotation.x = Math.PI;
marker.visible = false;

/* ── Chase view (Cài đặt > Đồ hoạ; the 🎥 name `fpv` stays in code and data) ─────────────────
 * On: the perspective camera goes behind and above the player (game/chase-cam.js, placed each frame), the sky and the
 * horizon show; the drag turns it, WASD / the stick go the way it faces. Off: the usual camera comes back. */
Sound.setListener(() => (app.player && app.player.g ? app.player.g.position : null)); // positional sounds (Sound.at) are heard from the local player
app.fpv = false;
setChaseView(() => app.fpv);
app.scope = null;  // { yaw, pitch } while looking through the telescope (game/scope.js)
app.fpvYaw = 0;   // the chase camera's turn round the player (the drag), 0 = looking along +x
app.fpvPitch = 0; // how steeply it looks down (rad, negative = down; fpv.pitchMin..pitchMax)
app.inRoom = null;  // [x1, z1, x2, z2] of the room (cabin) I stand in, null outside (homestead/building-view.js)
app.fpvYawT = 0;  // where the drag wants the turn: fpvYaw / fpvPitch ease towards it, so a finger's jumps stay smooth
app.fpvPitchT = 0;
let _fpvZoo = false;               // the FPV view's distances are the zoo's
let _prevCamKind = null;
let _fpvDragWired = false;
const _aside = makeAside(); // the chase view set aside by a race round (chase-aside.js)
function setFpv(on) {
  on = !!on;
  if (on && Games.fpvAside()) { _aside.was = true; if (_fpvBtn && _fpvBtn.el) _fpvBtn.el.classList.add('on'); return; } // a race has its own view: remembered, shown when the round ends
  if (on === !!app.fpv) return;
  const engine = getEngine();
  engine.controls.enabled = !on; // fpv: OrbitControls tắt, chuột kéo do handler fpv xử lý
  if (on) {
    _prevCamKind = engine.cameraKind; engine.setCameraType('perspective');
    resetChaseCam(app); // starts behind the player, at the usual pitch
    _fpvZoo = document.body.classList.contains('in-plaza');
    engine.setFpvView(fpvView()); // its own near plane, far plane and haze (game-data fpv)
    wireFpvDrag(engine.renderer.domElement);
  } else {
    engine.setFpvView(null);
    dropSolids();
    if (app.player && app.player.g) { const pp = app.player.g.position; engine.controls.target.set(pp.x, pp.y + 0.6, pp.z); }
    if (_prevCamKind) engine.setCameraType(_prevCamKind);
    engine.resetOrbit(); // same kind on both sides is no swap: the camera would stay at the head
    _prevCamKind = null;
  }
  app.fpv = on;
  if (_fpvBtn && _fpvBtn.el) _fpvBtn.el.classList.toggle('on', on);
  if (on) {
    // The bare home hides #dayHud (home-only.css): the exit then floats at the bottom middle so it is never out of sight
    const hud = document.getElementById('dayHud'), row = hud && hud.querySelector('.dayRow');
    const free = !hud || !hud.offsetParent;
    fpvExit.classList.toggle('free', free);
    if (free) document.body.append(fpvExit); else if (row) row.prepend(fpvExit);
  }
  fpvExit.hidden = !on;
  document.body.classList.toggle('fpv-on', on);
}
// A new graphics level while it is on: its own distances, and the sky is built again at the new level
Settings.on(k => { if (k === 'quality' && app.fpv) { getEngine().setFpvView(fpvView()); disposeFpvSky(); } });
// A moment that needs the third-person view (a box opening in front of the player) switches it off and back
app.setFpv = setFpv;
/**
 * app.viewFocus = { x, y, z, closer } while a short moment by the player wants the frame (a box opening):
 * the camera looks there and comes `closer` (× the usual zoom); null gives the view back. Optional: `fit` = { r, below,
 * above } a circle that must stay in view (engine.fitZoom, never past `closer`), `tilt` = radians lower than the usual
 * angle (a low-angle shot; eased in and out), `yaw` = the camera azimuth to swing to (a shot from the front). A seat's view and a
 * booth game's own framing come first.
 */
app.viewFocus = null;
/** The frame a moment (app.viewFocus) or the game that owns the action slot (Games.viewFocus) wants, or null. */
const focusNow = () => app.viewFocus || Games.viewFocus();
/**
 * The keyboard belongs to the game again: a press on the 3D view, or the page getting focus back (inside a portal's
 * iframe a click outside moved the keys to the host page; on return the browser re-focuses the last field, often the
 * hidden menu name box or the chat box, and the key handler then reads every key as typing: WASD did nothing until a
 * UI button was pressed).
 */
function giveKeysToGame() {
  const ae = document.activeElement;
  if (ae && ae !== document.body && typeof ae.blur === 'function') ae.blur();
  try { window.focus(); } catch { /* not focusable here */ }
}
function wireKeyFocus(canvas) {
  if (!canvas || canvas._keyFocus) return;
  canvas._keyFocus = true;
  canvas.addEventListener('pointerdown', giveKeysToGame, { capture: true });
  // Focus came back (tab, iframe click): a field the player can't see must not keep the keys
  window.addEventListener('focus', () => {
    const ae = document.activeElement;
    if (ae && ae !== document.body && (!ae.offsetParent || ae.closest('[hidden]'))) giveKeysToGame();
  });
}
/** A drag (mouse or one finger) on the canvas in the chase view turns it round the player (yaw), a little up and down (pitch, clamped). Wired once. */
function wireFpvDrag(canvas) {
  if (_fpvDragWired || !canvas) return;
  _fpvDragWired = true;
  let drag = null;
  const SENS = 0.0042;
  canvas.addEventListener('pointerdown', e => { if (app.fpv) { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', e => {
    if (!app.fpv || !drag || e.pointerId !== drag.id) return;
    app.fpvYawT -= (e.clientX - drag.x) * SENS;
    app.fpvPitchT = Math.max(gameData.fpv.pitchMin, Math.min(gameData.fpv.pitchMax, app.fpvPitchT - (e.clientY - drag.y) * SENS));
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const end = e => { if (drag && e.pointerId === drag.id) drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}
const _fpvBtn = HudBar.define({
  id: 'fpv', order: 85, icon: '🎥', label: t('play.gocNhinThuNhat'),
  visible: () => false, // (no button in the bare home: the mode itself stays)
  onClick: () => { if (Games.fpvAside()) { _aside.was = !_aside.was; _fpvBtn.el.classList.toggle('on', _aside.was); } else setFpv(!app.fpv); },
});
/**
 * While the view is first person: a "Thoát" block button heads the place row at the top left (the place card
 * folds away on touch screens then, states.css), one tap from anywhere. The 🎥 bar button stays as it is.
 */
const fpvExit = document.createElement('button');
fpvExit.type = 'button';
fpvExit.className = 'mapBtn fpvExit';
fpvExit.hidden = true;
fpvExit.dataset.label = t('game.fpvExitShort');
fpvExit.title = t('game.fpvExit');
fpvExit.setAttribute('aria-label', t('game.fpvExit'));
fpvExit.append(pixelIcon('fpv_exit') || '🎥', el('span', 'fpvExit-lbl', t('game.fpvExitShort')));
fpvExit.addEventListener('click', () => setFpv(false));

/* ── Multiplayer helpers ──────────────────────────────────────── */
let _Multiplayer = null;
export function setMultiplayer(mp) { _Multiplayer = mp; }
const _mpActive = () => _Multiplayer && _Multiplayer.enabled;

/**
 * On the large zone map, animals off camera sit out both AI and drawing. Judged on the real
 * frame (where the animal's feet land on screen), not a radius: a portrait phone sees a tall,
 * narrow strip, and a radius covering its corners took in nearly every animal on the map.
 * The margin is in screen halves; tall animals reach up from their feet, so more is kept below.
 */
const SIDE_MARGIN = 0.25, TOP_MARGIN = 0.2, BOTTOM_MARGIN = 0.55;
const _ndc = new THREE.Vector3();
/**
 * Settings hideOthersBeasts: a Linh Thú or companion that follows someone else is not drawn. Asked every frame, so a
 * squad spawned after the toggle, an owner out of the server's view or a walker bot's squad are covered too. Mine, the
 * pens' animals and a Thú Hoang fight's have no other owner and stay. Only a remote player's model (isRemotePlayer, set when it is spawned) counts as another: mine is never judged by `app.player`, which changes on every room change.
 */
const othersBeastOff = (a, me) => othersBeastOffRule(a, me, Settings.get('hideOthersBeasts'));
function activeAnimals(world) {
  // Every area (the zoo, a player's world): a big built world ran all its animals
  // every frame although most were off screen
  if (!app.player) return world.animals;
  const { camera } = getEngine();
  camera.updateMatrixWorld();
  return world.animals.filter(a => {
    if (othersBeastOff(a, app.player)) { a.g.visible = false; return stepsOffCamera(a, app.player); } // (still stepped: back at once when the setting goes off)
    const p = a.g.position;
    _ndc.set(p.x, p.y, p.z).project(camera);
    const on = Math.abs(_ndc.x) < 1 + SIDE_MARGIN && _ndc.y < 1 + TOP_MARGIN && _ndc.y > -1 - BOTTOM_MARGIN;
    if (on && !a.g.visible && !a._crowdOff) AnimalAI.resume(a); // back from off camera: catch up with the hour
    a.g.visible = !!(on && !a._crowdOff); // a follower the crowd rule left out on this screen (crowd-lod.js) stays out
    // A room event's animals and the followers of people in view keep running off camera (off-camera.js)
    return on || stepsOffCamera(a, app.player);
  });
}
/**
 * People off camera (other players, visitors) are not drawn and not posed; where they are still
 * follows the server or their AI. Same frame test as the animals. Returns the ones on camera.
 */
function activePeople(world) {
  if (!app.player) return world.people;
  const { camera } = getEngine();
  return world.people.filter(a => {
    if (a === app.player) return true;
    const p = a.g.position;
    _ndc.set(p.x, p.y, p.z).project(camera);
    const on = Math.abs(_ndc.x) < 1 + SIDE_MARGIN && _ndc.y < 1 + TOP_MARGIN && _ndc.y > -1 - BOTTOM_MARGIN;
    a._onCam = on; // (off-camera.js: the followers of a batched player, whose model is not drawn)
    a.g.visible = !!(on && !a.concealed && !a._crowdFar && !a._crowdInst); // hide and seek: an object (or out of sight) is never drawn as a person; a far one of a crowd is a picture (crowd-impostor.js), a batched one is drawn by the batch (crowd-instanced.js: still posed)
    return on;
  });
}
Perf.setCounts(() => {
  const w = getWorld(), e = getEngine();
  let objects = 0; // meshes the renderer walks this frame (visible ones), once a second with ?stats
  if (e && e.scene) e.scene.traverseVisible(o => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) objects++; });
  const depth = depthBits(e);
  const pm = performance.memory, mi = e && e.renderer && e.renderer.info && e.renderer.info.memory; // RAM line: JS heap (Chromium only), GPU objects, DOM nodes
  const mem = { heapMB: pm ? pm.usedJSHeapSize / 1048576 : undefined, geos: mi ? mi.geometries : undefined, texs: mi ? mi.textures : undefined, dom: document.getElementsByTagName('*').length };
  // the still shadows drawn again in the last second, and why (engine/shadow-cache.js): a still world should say 0
  const sc = e && e.shadowCache && e.shadowCache.stats ? e.shadowCache.stats() : null;
  let shadowRedraw;
  if (sc) {
    const prev = _scPrev || sc; _scPrev = sc;
    const why = Object.entries(sc.reasons).map(([k, n]) => [k, n - ((prev.reasons || {})[k] || 0)]).filter(([, n]) => n > 0).map(([k, n]) => `${k}:${n}`).join(',');
    shadowRedraw = `${sc.statics - prev.statics}${why ? ` ${why}` : ''}`;
  }
  return w ? { objects, depth, shadowRedraw, mem, animals: w.animals.length, animalsActive: w.animals.filter(a => a.g.visible).length, people: w.people.length, peopleActive: w.people.filter(a => a.g.visible).length } : { objects, depth, shadowRedraw, mem };
});
let _scPrev = null;
/** Bits of the screen's depth buffer (16 on some phones: near surfaces fight), read once; null on WebGPU. */
let _depthBits;
function depthBits(e) {
  if (_depthBits !== undefined) return _depthBits;
  try { const gl = e && e.renderer && e.renderer.getContext && e.renderer.getContext(); _depthBits = gl && gl.getParameter ? gl.getParameter(gl.DEPTH_BITS) : null; } catch (_) { _depthBits = null; }
  return _depthBits;
}

/* ── Step (game tick) ─────────────────────────────────────────── */
/** One simulation step of `dt` game seconds (frame() splits a frame into steps of ≤ SIM_MAX_STEP); posing is done once, in poseAll. */
/* ?stats only: the render split in three — world matrices (r.update), the shadow pass (r.shadow, classic renderer;
   WebGPU draws its shadows inside `render`) and the rest. Same work as engine.render(), only timed in parts. */
let shadowMs = 0, shadowHooked = false;
function renderMeasured(engine) {
  const sm = engine.renderer.shadowMap;
  if (!shadowHooked && sm && typeof sm.render === 'function') {
    shadowHooked = true;
    const shadowRender = sm.render;
    sm.render = function (...args) { const t = performance.now(); try { return shadowRender.apply(this, args); } finally { shadowMs += performance.now() - t; } };
  }
  const scene = engine.scene;
  let t = Perf.now();
  scene.updateMatrixWorld();
  Perf.add('r.update', t);
  shadowMs = 0; t = Perf.now();
  scene.matrixWorldAutoUpdate = false; // already done just above
  try { engine.render(); } finally { scene.matrixWorldAutoUpdate = true; }
  Perf.addMs('render', Perf.now() - t - shadowMs);
  if (shadowMs) Perf.addMs('r.shadow', shadowMs);
}

let stepN = 0;
function step(dt, animals) {
  const world = getWorld();
  if (!world) return;
  app.time += dt;
  const mp = _mpActive();
  let t0 = Perf.now();
  if (!animals) animals = activeAnimals(world);
  for (const a of animals) AnimalAI.update(a, dt);
  for (const a of world.people) {
    if (a.isRemotePlayer) continue;
    if (a.controlled) { if (!mp) Player.update(a, dt); }
    else if (!mp || !a._serverTarget) PersonAI.update(a, dt);
  }
  Perf.add('ai', t0); t0 = Perf.now();
  if (!mp && app.player) Player.separate(app.player);
  world.spaces.forEach(separate);
  stepN++;
  // a far squad member only when it just moved; another's companion every other frame (its formation spot is already clear of obstacles)
  for (const a of animals) if (a._lodFar ? a._lodN === a.squad.i % 3 : !a.squad || a.owner === app.player || ((stepN + a.squad.i) & 1) === 0) pushOut(a);
  for (const a of world.people) if (a.sp && !a.controlled && !a.isRemotePlayer && !a.transit && a.state !== 'sit' && !a.place) pushOut(a);
  Perf.add('collide', t0);
  world.clouds.forEach((c, i) => { c.position.x += dt * (0.35 + i * 0.05); if (c.position.x > 34) c.position.x = -34; });
}

/**
 * Pose (legs, heads, height) once per frame for the whole frame's time. Pose only smooths
 * towards targets the AI set (damp) and advances strides by speed × time, so one call over
 * the frame's game time lands where one call per step did, at a fraction of the cost.
 */
let _pxKey = 0; // hands each animal its turn among the frames it is posed on
function poseAll(world, animals, people, dt) {
  const t0 = Perf.now(), t = app.time;
  for (const a of animals) {
    if (!(a.g.visible || a._chaosEntity)) continue; // a follower stepped off camera is not posed
    if (a._lodFar) { // a far Linh Thú of a squad (ai.js updatePet): posed on its own third of the frames, with their time
      a._poseDt = (a._poseDt || 0) + dt;
      if ((a._poseN = ((a._poseN || 0) + 1) % 3) !== a.squad.i % 3) { a.g.matrixWorldAutoUpdate = false; a._mwSkip = true; continue; } // (it stands as it was: its bones' matrices are not worked out again either)
      a.g.matrixWorldAutoUpdate = true;
      AnimalAI.pose(a, a._poseDt, t); a._poseDt = 0;
    } else if (a._poseStride > 1) { // small on screen (animal-batch.js look, pixels): posed every 2nd / 3rd frame on its own turn, with the time of the frames between (its matrices still move every frame: it keeps gliding)
      a._poseDt = (a._poseDt || 0) + dt;
      a._pxN = ((a._pxN || 0) + 1) % 6; // (6 = lcm of the strides: a turn holds when the stride changes)
      if (a._mwSkip) { a.g.matrixWorldAutoUpdate = true; a._mwSkip = false; }
      if (!poseTurn(a._poseStride, a._pxN, a._pxK === undefined ? (a._pxK = _pxKey++ & 1023) : a._pxK)) continue;
      AnimalAI.pose(a, a._poseDt, t); a._poseDt = 0;
    } else { if (a._mwSkip) { a.g.matrixWorldAutoUpdate = true; a._mwSkip = false; } AnimalAI.pose(a, dt + (a._poseDt || 0), t); a._poseDt = 0; }
  }
  for (const a of people) if (!a._crowdFar) PersonAI.pose(a, dt, t); // a far one of a crowd is a picture (crowd-lod.js): not posed
  for (const v of world.vendors) PersonAI.poseVendor(v, dt, t, app.player);
  Perf.add('pose', t0);
}

/** Online: player update once a frame, `dt` in game seconds */
function stepPlayer(dt) {
  if (!app.player) return;
  Player.update(app.player, dt);
  Player.separate(app.player);
}

/* ── Enter / leave game ───────────────────────────────────────── */
function enterGame(next, hero, message) {
  const engine = getEngine();
  // createEngine() answers null when the browser gives no WebGL context (blocked GPU, too many contexts, an old
  // device): there is nothing to draw on, so say so instead of throwing from the join
  if (!engine) {
    reportIssue('webgl', 'enterGame without an engine (no WebGL context)', '');
    UI.toast(t('game.noWebgl'));
    return false;
  }
  const world = getWorld();
  const leaving = beforeWorldLeave();
  if (world) { world.dispose(engine.scene); afterWorldLeave(world, leaving); }
  app.player = null;
  setWorld(next);
  next.mount(engine.scene);
  engine.scene.add(marker);
  if (engine.cameraKind !== Settings.get('cameraType')) engine.setCameraType(Settings.get('cameraType')); // the menu framed its island flat (menu-scene.js)
  engine.setView(next.view);
  hero.name = app.playerName; hero.isYou = true;
  Player.take(hero);
  for (let i = 0; i < WARMUP_STEPS; i++) step(1 / 30);
  poseAll(next, next.animals, next.people, 1 / 30);
  app.paused = false;
  snapCamera(hero);
  warmEffects(); // the effects' shaders now (rings, puffs, auras, skill pieces, pixel blocks), not on their first frame (game/fx-warm.js)
  if (engine.precompile) engine.precompile(); // WebGPU: every pipeline of the new world made now, not one stall per thing first seen (classic: nothing)
  UI.showScreen('game');
  UI.setGreeting(app.playerName);
  marker.visible = true;
  if (message) UI.toast(message);
  Portal.gameplay(true); // the player is in the world (portal build: loadingStop + gameplayStart)
  loadDone(); // the first screen's loading bar
  return true;
}

function snapCamera(a) {
  const engine = getEngine();
  const { camera, controls } = engine, p = a.g.position;
  const off = camera.position.clone().sub(controls.target);
  controls.target.set(p.x, p.y + 0.6, p.z); camera.position.copy(controls.target).add(off);
  controls.update();
}

function safely(fn, errMsg) {
  try { fn(); } catch (err) { console.error(err); UI.toast(errMsg); }
}

function startDefault() {
  safely(() => { const w = buildDefaultZoo(app.character); enterGame(w, w.named[app.character] || w.named.hero, t('game.welcome')); }, t('game.buildFailed'));
}

function leaveGame() { Scope.leave(); _aside.was = false; setFpv(false); app.viewFocus = null; { const e = getEngine(); if (e && e.setTilt) e.setTilt(0); } AutoWalk.reset(); if (app.player) Player.release(app.player); marker.visible = false; app.ctxAction = null; resetAmbience(); }

function returnToMenu() {
  Portal.gameplay(false);
  PortalRooms.left();
  leaveGame();
  app.paused = true;
  if (Portal.active()) return; // the portal build has no menu: the retry overlay (mp-integration.js) is what shows
  UI.showScreen('menu');
}

function doAction() {
  if (app.paused) return;
  // Playing a booth game: Space is the game's own action (the race: the mount's skill), nothing else
  if (Games.skill()) return;
  if (app.ctxAction) app.ctxAction.run();
}

/* ── Button / key wiring ──────────────────────────────────────── */
export function wireEvents() {
  const engine = getEngine();
  engine.scene.add(marker);

  // Offline play, the random map and the 2D editor have no menu buttons any more; they stay
  // reachable in dev from the console (__zoo.dev.offline() / random() / editor()) or the URL (?offline / ?random / ?editor)
  if ($('menu')) $('menu').addEventListener('click', returnToMenu); // the portal build has no Về menu button
  Controls.onInteract(doAction); // (the hand button of the controls view; Space does the same below)
  // a button of the HUD or the controls never keeps the keyboard focus: Space stays the hand's
  document.addEventListener('click', e => { const t = e.target; if (t && t.closest && t.closest('[data-ui="hud"], [data-ui="controls"], #actPanel')) { const b = t.closest('button'); if (b) b.blur(); } });

  const GAME_KEYS = { Space: doAction };
  window.addEventListener('keydown', e => {
    // Typing in a text field (e.g. naming your zoo) must not drive the game.
    const ae = document.activeElement;
    // Only fields you type into: a slider or checkbox keeps focus after a click and must not eat shortcuts.
    const typing = ae && (ae.tagName === 'TEXTAREA' || ae.isContentEditable
      || (ae.tagName === 'INPUT' && !/^(range|checkbox|radio|button|submit|reset|file|color)$/.test(ae.type)));
    if (typing) return;
    if (app.screen !== 'game') return;
    const c = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(c)) e.preventDefault();
    // A key a booth game claims never reaches the browser, nor a Ctrl combination while it claims Ctrl (Đua Mây
    // throws with Ctrl while A/D, S, R… are held: Ctrl+D, Ctrl+S, Ctrl+R would bookmark, save, reload)
    else if (Games.ownsKey(c) || (e.ctrlKey && Games.ownsKey('ControlLeft'))) e.preventDefault();
    const wasDown = input.keys[c];
    input.keys[c] = true;
    // A booth game may take keys of its own first (Games onKey: the arena's J K L, Space), and hold the rest
    if (Games.key(c, true, !!(wasDown || e.repeat))) return;
    if (!wasDown && !e.repeat && GAME_KEYS[c] && !Games.holdsKeys()) GAME_KEYS[c]();
  });
  window.addEventListener('keyup', e => {
    input.keys[e.code] = false;
    Games.key(e.code, false, false);
  });
  window.addEventListener('blur', () => { for (const k in input.keys) input.keys[k] = false; });

  /**
   * A tap on the ground walks there (AutoWalk, arrows by walk-trail.js). The point under the finger: the ray
   * against the ground height.
   */
  const _gp = new THREE.Vector3();
  // A press on any HUD control: the first tap after it is not a ground tap (the control may hide under the finger)
  let hudPressAt = -1e9, dockRect = null;
  document.addEventListener('pointerdown', e => {
    if (e.target !== engine.renderer.domElement) hudPressAt = e.timeStamp;
  }, true);
  window.addEventListener('resize', () => { dockRect = null; });
  /** The dock's real box: measured while shown, before that its CSS box in the bottom right corner (touch: --cl-w × --cl-h, mouse: --bar-h × ~330 px). */
  function inActionArea(x, y) {
    const r = Controls.clusterRect(); // (the controls' cluster, measured while it is on screen)
    if (r && r.width) dockRect = r;
    if (!dockRect) {
      const root = document.documentElement, cs = getComputedStyle(root), px = n => parseFloat(cs.getPropertyValue(n)) || 0;
      const touch = root.classList.contains('hud-touch'), m = px('--m');
      const w = touch ? px('--cl-w') : 330, h = touch ? px('--cl-h') : px('--bar-h');
      const W = window.innerWidth, H = window.innerHeight;
      dockRect = { left: W - m - w, right: W - m, top: H - m - h, bottom: H - m };
    }
    return x > dockRect.left - 8 && x < dockRect.right + 8 && y > dockRect.top - 8 && y < dockRect.bottom + 8;
  }
  function tapToWalk(ray, down, e) {
    const me = app.player, world = getWorld();
    const b = me && me.busy;
    // A timed action (picking, watering, throwing…) is not broken by a tap; holding ones, seats and fishing still end by it
    if (me && ((b && (b.route || Number.isFinite(b.timer))) || me.overlay)) return;
    if (down.t - hudPressAt < 400 || e.timeStamp - hudPressAt < 400 || inActionArea(down.x, down.y)) return;
    if (down.multi || !me || !world || app.paused || app.scope || document.body.classList.contains('care-on')
      || document.body.classList.contains('game-playing') || blocksWorld()) return;
    if (screenTapTaken(e.clientX, e.clientY)) return; // a thing tapped on its body (my Linh Thú), not by the ground under it
    // March down the ray to the first point at or under the ground (the hill, a deck, the bridge are raised), then bisect
    const o = ray.ray.origin, d = ray.ray.direction;
    if (d.y > -0.05) return;
    const under = k => { const x = o.x + d.x * k, z = o.z + d.z * k; return o.y + d.y * k <= (world.lifts.length ? world.liftAt(x, z) : 0); };
    const far = -o.y / d.y; // where the ray meets y = 0
    let lo = 0, hi = -1;
    for (let k = 0; k <= far + 0.3; k += 0.3) { if (under(k)) { hi = k; break; } lo = k; }
    if (hi < 0) return;
    for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (under(m)) hi = m; else lo = m; }
    _gp.set(o.x + d.x * hi, 0, o.z + d.z * hi);
    if (groundTapTaken(_gp.x, _gp.z)) return;
    if (me.busy || me.state === 'sit') Player.endBusyOf(me);
    const plan = AutoWalk.pick(_gp.x, _gp.z);
    if (plan.error) { UI.toast(plan.error); return; }
    AutoWalk.pending.tapped = true;
    AutoWalk.go({ quiet: true });
  }

  /* click to control NPC */
  (() => {
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), canvas = engine.renderer.domElement;
    const downs = new Map(); // pointerId → where and when that finger went down (one per finger)
    ViewZoom.install(canvas, () => app.screen === 'game' && !app.fpv && !app.scope && !focusNow() && !seatView(app.player)); // wheel, pinch, + / −: the free walk only
    wireKeyFocus(canvas); // a press on the 3D view gives the keyboard back to the game (portal iframe refocus)
    canvas.addEventListener('pointerdown', e => {
      const d = tapStart(e);
      downs.delete(e.pointerId); // its own old entry (an up that never came)
      for (const [id, o] of downs) if (e.timeStamp - o.t > 3000) downs.delete(id); // a finger that long gone is gone
      if (downs.size) { d.multi = true; for (const o of downs.values()) o.multi = true; } // two fingers: neither is a tap
      downs.set(e.pointerId, d);
    });
    canvas.addEventListener('pointercancel', e => { downs.delete(e.pointerId); });
    canvas.addEventListener('lostpointercapture', e => { downs.delete(e.pointerId); });
    window.addEventListener('blur', () => downs.clear());
    canvas.addEventListener('pointerup', e => {
      const down = downs.get(e.pointerId); downs.delete(e.pointerId);
      const world = getWorld();
      if (!down || app.screen !== 'game') return;
      if (Games.ownsPointer()) return; // a click is that game's move (Games ownsPointer: the arena's blow)
      if (!isTap(down, e)) return;
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, engine.camera);
      for (const h of ray.intersectObjects(world.people.map(p => p.g), true)) {
        if (!solidHit(h)) continue; // only what is drawn: a hidden, far (picture) or fading model is not under the finger
        let o = h.object;
        while (o && !o.userData.agent) o = o.parent;
        if (!o) continue;
        const ag = o.userData.agent;
        if (ag !== app.player && screenTapTaken(e.clientX, e.clientY, h.distance)) return; // a beast of mine / another's companion nearer than this body wins
        // Online your own character does nothing on click: let it through to whoever stands behind
        if (ag === app.player && _mpActive()) continue;
        if (ag !== app.player && !_mpActive()) { Player.take(ag); UI.toast(ag.isYou ? t('play.quayLaiVoi', { name: ag.name }) : t('play.banDangDieuKhien', { name: ag.name })); }
        // Online, another player's menu opens over their head (ui/player-icons.js), or a feature takes the tap (ground-tap.js onPersonTap)
        if (ag !== app.player) personTapTaken(ag);
        return;
      }
      tapToWalk(ray, down, e);
    });
  })();

  /* the page itself never zooms */
  (() => {
    const d = document;
    ['gesturestart', 'gesturechange'].forEach(t => d.addEventListener(t, e => e.preventDefault(), { passive: false }));
    // If the page still ends up zoomed in (an older iOS path), snap it back: rewriting the viewport tag
    // makes Safari reset the scale. Never while typing (iOS zooms to a focused field on purpose).
    const vv = window.visualViewport, meta = d.querySelector('meta[name=viewport]');
    if (vv && meta) {
      const base = meta.getAttribute('content');
      let busy = false;
      // Zoomed in with no field focused: snap back. Checked on every viewport resize/scroll, and also when a field loses focus
      // and after a tap: iOS zooms to a focused field, and the blur that follows fires no viewport event, so the page stayed zoomed.
      const unzoom = () => {
        const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((d.activeElement && d.activeElement.tagName) || '');
        if (busy || typing || vv.scale <= 1.01) return;
        busy = true;
        meta.setAttribute('content', base + ',user-scalable=no');
        setTimeout(() => { meta.setAttribute('content', base); busy = false; }, 300);
      };
      vv.addEventListener('resize', unzoom);
      vv.addEventListener('scroll', unzoom);
      d.addEventListener('focusout', () => setTimeout(unzoom, 150));
      d.addEventListener('touchend', () => setTimeout(unzoom, 350), { passive: true });
    }
  })();
}

/* ── Main frame loop ──────────────────────────────────────────── */
// THREE.Clock's getDelta / elapsedTime (deprecated since three r183), kept by hand: first delta 0, then real seconds
const clock = {
  last: null, elapsedTime: 0,
  getDelta() { const now = performance.now(), d = this.last === null ? 0 : (now - this.last) / 1000; this.last = now; this.elapsedTime += d; return d; },
};
const _ahead = { x: 0, z: 0 }; // the camera's lean ahead of the walker, eased (m)
let gamePlaying = false, gameJoined = false;
const VIEW_HEADROOM = 3; // m over the ground that a seat's view keeps on screen at its far edge (riders)

const GAME_ZOOM_OUT = 0.68; // a booth game's field (Games fitArea) pulls the view back at most this far (zoom × 0.68)
// A phone held upright sees a narrow strip: the field (the owl across the course, the arena's rivals) needs more
const GAME_ZOOM_OUT_TALL = 0.45;
const GAME_HEADROOM = 2;    // m over the ground a game's field keeps on screen at its far edge (players, signs)

// At most 60 drawn frames a second, evenly paced (frame-pacer.js); ?fpscap=0 draws every callback (dev)
// The "Tiết kiệm pin" setting (batterySaver) caps at 30 at once; ?fpscap still wins
const capSearch = typeof location !== 'undefined' ? location.search : '';
const pacer = createPacer(effectiveCap(capSearch, Settings.get('batterySaver')));
Settings.on(k => { if (k === 'batterySaver') pacer.setFps(effectiveCap(capSearch, Settings.get('batterySaver'))); });

export function frame(ts) {
  // A callback the cap skips does nothing: dt, the stats, the beacon and the frame budget see only drawn frames
  if (typeof ts === 'number' && !pacer.shouldRender(ts)) { requestAnimationFrame(frame); return; }
  // This frame's time as the browser gives it (the same for every frame callback, evenly spaced): other
  // players are played back at it (multiplayer.js), not at a moment that shifts with this frame's work
  app.frameAt = typeof ts === 'number' ? ts : performance.now();
  const engine = getEngine();
  const world = getWorld();
  const dt = Math.min(clock.getDelta(), 0.05);
  if (world && !app.paused && dt > 0) {
    const animals = activeAnimals(world);
    // Game time runs SIM_SPEED× real. A 60 fps frame is one step; a slow frame is split so no
    // step moves an animal far enough to slip through a fence.
    const gameDt = dt * SIM_SPEED, n = Math.ceil(gameDt / SIM_MAX_STEP - 1e-9);
    for (let i = 0; i < n; i++) step(gameDt / n, animals);
    if (_mpActive()) { const t0 = Perf.now(); stepPlayer(gameDt); Perf.add('player', t0); }
    if (_mpActive()) Games.preFrame(dt); // a game moving me itself (Đua Mây): before the poses and the camera
    comedyFrameStart(); // comedy gags (game/comedy): last frame's layered poses come off before the game poses
    poseAll(world, animals, activePeople(world), gameDt);
  }
  { const ra = app.screen === 'game' && Games.fpvAside(), a = asideStep(_aside, { aside: ra, fpv: !!app.fpv, inGame: app.screen === 'game', hold: !!focusNow() }); if (a) setFpv(a === 'on'); document.body.classList.toggle('fpv-aside', ra); } // a race round's own view wins over the chase view; it returns after
  if (app.fpv && app.screen !== 'game') setFpv(false); // the menu or a room change took the game away: the usual camera, never a stuck one
  const me = app.player;
  let ownCam = false; // a game placed the camera itself this frame (Games.placeCamera: a scene of its own)
  let t0 = Perf.now();
  updateZones(dt, app.screen === 'game' ? me : null);
  const inGame = app.screen === 'game' && !!world;
  updateAmbience(dt, inGame, me, false);
  const zone = inGame && world.zoneCtl && world.zoneCtl.currentZone;
  Sound.update(dt, { inGame, zone: zone ? zone.id : (inGame ? 'plaza' : null), night: Ambience.night, weather: Ambience.weather, intensity: Ambience.intensity, wind: Ambience.wind, covered: document.body.classList.contains('duel-on') || !!document.querySelector('.dh') });
  updateWater(clock.elapsedTime);
  Perf.add('misc', t0);
  if (me && app.screen === 'game') {
    const p = me.g.position, s = me.g.scale.x, { controls, camera } = engine;
    const lie = (me.pw && (me.pw.lie || me.pw.sleep)) || 0;
    marker.position.set(p.x, p.y + (2.3 - 1.7 * lie + ((me.flairLift || 0) + (me.headLift || 0)) * (1 - lie)) * s + 0.25 + Math.sin(clock.elapsedTime * 3) * 0.1, p.z); // (over a look on the head)
    marker.rotation.y += dt * 2;
    marker.visible = !app.fpv && !app.hideMarker; // (a photo hides it; the chase view is close and the name tag says who I am)
    ownCam = !app.fpv && Games.placeCamera(engine, dt);
    if (ownCam) marker.visible = false;
    else if (app.scope) { marker.visible = false; Scope.place(dt); }
    else if (app.fpv) {
      const F0 = gameData.fpv, inZoo = document.body.classList.contains('in-plaza');
      if (inZoo !== _fpvZoo) { _fpvZoo = inZoo; engine.setFpvView(fpvView()); } // Sở Thú sees less far (its crowd is the cost)
      // A room change (enterGame's setView) or the telescope's reset gives the usual lens back: put the chase one on again
      if (engine.cameraKind !== 'perspective') engine.setCameraType('perspective');
      if (engine.camera.zoom !== F0.zoom) engine.setFpvView(fpvView());
      controls.enabled = false;
      placeChaseCamera(engine, me, dt, app);
    } else {
      // On a seat with a view (the stands of the stage) it looks at that, pulled back until all of it shows;
      // a booth game may look ahead of the player (Games look(): a course's goal stays on screen)
      const view = seatView(me);
      const frame = view && Games.seatView(view); // a show on the stage frames the stage itself (and may aim elsewhere: `at`)
      const focus = view ? null : focusNow();
      engine.controls.enableRotate = !(focus && typeof focus.yaw === 'number'); // a moment seen from one side keeps it
      const at = (frame && frame.at) || view || focus || p;
      let look = view ? null : Games.look();
      // Free walk: the view leans a little way ahead of the walker (room to see where they go), eased in and out
      const free = !view && !focus && !look && !app.paused;
      const wantAhead = free ? aheadOffset(me.heading, me.vel || 0, me.state === 'go', MAX_WALK_SPEED) : null;
      _ahead.x += ((wantAhead ? wantAhead.x : 0) - _ahead.x) * (1 - Math.exp(-1.6 * dt));
      _ahead.z += ((wantAhead ? wantAhead.z : 0) - _ahead.z) * (1 - Math.exp(-1.6 * dt));
      if (!look && (_ahead.x * _ahead.x + _ahead.z * _ahead.z) > 1e-4) look = _ahead;
      const snap = !!(focus && focus.snap); // a shot about to be taken: the view is there at once (a slow device may not have arrived)
      const k = snap ? 1 : 1 - Math.exp(-4 * dt);
      const tx = at.x + (look ? look.x : 0), tz = at.z + (look ? look.z : 0);
      const dx = (tx - controls.target.x) * k, dy = (at.y + 0.6 - controls.target.y) * k, dz = (tz - controls.target.z) * k;
      controls.target.x += dx; controls.target.y += dy; controls.target.z += dz;
      camera.position.x += dx; camera.position.y += dy; camera.position.z += dz;
      // A booth game may ask for its field to show (Games fitArea: the floor, the course, the ring): the view pulls
      // back a little, never more than GAME_ZOOM_OUT, and comes back once the round is over
      const fit = view ? null : Games.fitArea();
      const want = frame ? engine.fitZoom(frame.r, frame.below || 0, frame.above || 0, engine.baseZoom * (frame.closer || 1))
        : view ? engine.fitZoom(view.r, 0.6, VIEW_HEADROOM)
        : focus && focus.fit ? engine.fitZoom(focus.fit.r, focus.fit.below || 0, focus.fit.above || 0, engine.baseZoom * (focus.closer || 1))
        : focus ? engine.baseZoom * (focus.closer || 1)
        : fit ? Math.max(engine.baseZoom * (innerWidth < innerHeight ? GAME_ZOOM_OUT_TALL : GAME_ZOOM_OUT), engine.fitZoom(fit.r, 0.5, GAME_HEADROOM))
        : engine.baseZoom * ViewZoom.update(dt); // the free walk: the player's own distance (view-zoom.js)
      if (focus && typeof focus.yaw === 'number') { // look from a given side (a photo from the front): swing round the target
        const ox = camera.position.x - controls.target.x, oz = camera.position.z - controls.target.z, hl = Math.hypot(ox, oz);
        let da = focus.yaw - Math.atan2(ox, oz);
        da = Math.atan2(Math.sin(da), Math.cos(da));
        const az = Math.atan2(ox, oz) + (snap || Math.abs(da) < 0.01 ? da : da * (1 - Math.exp(-4 * dt)));
        camera.position.x = controls.target.x + hl * Math.sin(az); camera.position.z = controls.target.z + hl * Math.cos(az);
      }
      const wantTilt = focus && focus.tilt ? focus.tilt : 0;
      if (engine.tilt !== wantTilt) { const g = wantTilt - engine.tilt; engine.setTilt(snap || Math.abs(g) < 0.004 ? wantTilt : engine.tilt + g * (1 - Math.exp(-4 * dt))); }
      const gap = want - engine.zoom;
      // the player's own zoom follows the wheel closely; a view coming in or out glides
      if (gap) engine.setZoom(snap || Math.abs(gap) < 0.002 ? want : engine.zoom + gap * (1 - Math.exp(-(free ? 10 : 4) * dt)));
    }
    t0 = Perf.now();
    // Playing a booth game: Space does nothing else (no benches, animals, players, pickups)
    // Village build toolbar open: Space places the item being built (or does nothing), and the toolbar is the prompt
    app.ctxAction = app.paused || Games.playing() ? null : Player.context(me);
    UI.setPrompt(app.ctxAction ? app.ctxAction.label : null, !!(app.ctxAction && app.ctxAction.off));
    Perf.add('context', t0);
  }
   // the live island behind the menu (menu-scene.js): camera, swings
  t0 = Perf.now();
   // a few make-believe visitors round the player in the quiet online zoo (zoo-walkers.js)
  updateNpcFlair(dt); // make-believe people put on / change Phong cách looks (game/flair/npc-flair.js)
  updateFlair(dt);    // every character's looks on screen, players and people alike (game/flair)
  Perf.add('flair', t0);
  if (!app.fpv && !app.scope && !ownCam) engine.controls.update(); // fpv (and a game with its own camera) place the camera + lookAt: OrbitControls must not overwrite it
  t0 = Perf.now();
  engine.camera.updateMatrixWorld(); // lookAt left the matrices one step behind: hooks project with this frame's camera
  runFrameHooks(app.frameAt, Perf); // modules' own per-frame work (game/frame-hooks.js): effects, chaos views, DOM followers
  Perf.add('hooks', t0);
  t0 = Perf.now();
  // animals drawn in one batched mesh (game/animal-batch.js): which ones, before the render writes their bones
  updateAnimalBatch(app.screen === 'game' ? world : null, app.player, engine.controls.target);
  Perf.add('animalBatch', t0); t0 = Perf.now();
  updateFpvSky(dt, app.fpv && app.screen === 'game' ? engine.camera : null, engine); // the sky and the far land, seen only in first person; freed when it ends (fpv-sky.js)
  shakeCamera(engine.camera); // a game's short screen shake, only for this render (game/screen-shake.js)
  if (Perf.enabled) renderMeasured(engine); else engine.render();
  unshakeCamera(engine.camera);
  t0 = Perf.now();
  updateAutoWalkFx(dt);
  updateWalkTrail(dt);
  Perf.add('map', t0); t0 = Perf.now();
  UI.updateNameTags(app.screen === 'game' ? world : null, app.player, engine.camera);
  Perf.add('tags', t0); t0 = Perf.now();
  updatePlayerIcons(); // (the home game's two-player card: game/home-social)
  updateSleepBubbles(app.screen === 'game' ? world : null, app.player, engine.camera);
  Perf.add('icons', t0); t0 = Perf.now();
  // Playing a booth game: phones give the screen to it (styles/hud/states.css body.game-playing)
  const playing = app.screen === 'game' && Games.playing();
  if (playing !== gamePlaying) { gamePlaying = playing; document.body.classList.toggle('game-playing', playing); }
  // In a game's lobby or round: the event banner steps aside until it ends (styles/hud/event.css body.game-joined)
  const joined = app.screen === 'game' && Games.joined();
  if (joined !== gameJoined) { gameJoined = joined; document.body.classList.toggle('game-joined', joined); }
  Perf.add('actions', t0);
  Perf.frameEnd(engine.renderer);
  FpsBadge.frame();
  noteRenderedFrame(app.frameAt);
  noteDrawnFrame(app.frameAt);
  requestAnimationFrame(frame);
}

/* ── Auto-walk in a hidden tab ────────────────────────────────── */
/*
 * A hidden tab gets no animation frames, so nothing moves the player. While auto-walking
 * online, a small worker ticks instead (worker timers are not throttled to once a minute
 * like a hidden page's own) and only the player is stepped, in steps no longer than a
 * slow frame's. The position goes to the server at each bend of the route and at the end
 * of the tick, so every straight line between two sent spots follows the route (the move
 * check refuses one that cuts through a pen). One tick moves at most BG_MAX_SEC of real
 * walking: the server's speed budget allows one second at once.
 */
const BG_TICK_MS = 250, BG_MAX_SEC = 0.9, BG_STEP = 0.2; // BG_STEP: game seconds, a 20 fps frame
let bgTimer = null, bgLast = 0;
function makeTicker(onTick) {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${BG_TICK_MS});`], { type: 'text/javascript' }));
    const w = new Worker(url);
    URL.revokeObjectURL(url);
    w.onmessage = onTick;
    return { stop: () => w.terminate() };
  } catch (_) {
    const id = setInterval(onTick, BG_TICK_MS); // no worker: throttled, but still moves
    return { stop: () => clearInterval(id) };
  }
}
function bgTick() {
  const me = app.player;
  if (!document.hidden || !AutoWalk.walking || !me || !_mpActive() || app.paused) { stopBgWalk(); return; }
  const now = performance.now();
  const realDt = Math.min((now - bgLast) / 1000, BG_MAX_SEC);
  bgLast = now;
  const gameDt = realDt * SIM_SPEED, n = Math.ceil(gameDt / BG_STEP - 1e-9);
  for (let i = 0; i < n && AutoWalk.walking; i++) {
    const leg = AutoWalk.leg;
    Player.update(me, gameDt / n);
    if (AutoWalk.leg !== leg) _Multiplayer.sendInputNow();
  }
  if (!AutoWalk.walking) { me.state = 'stand'; me.vel = 0; }
  _Multiplayer.sendInputNow();
}
function stopBgWalk() { if (bgTimer) { bgTimer.stop(); bgTimer = null; } }
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { stopBgWalk(); return; }
  if (AutoWalk.walking && _mpActive() && !bgTimer) { bgLast = performance.now(); bgTimer = makeTicker(bgTick); }
});

export { enterGame, leaveGame, returnToMenu, startDefault, app, marker };
