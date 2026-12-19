/**
 * Trận Sơn Nhà — the battle demo page (client/battle.html). No server, no sign-in, nothing saved.
 *
 * A cabin in the middle, 4 guard posts of 3 guards round it; 27 attacking beasts in 3 waves of 9 are dropped outside
 * the guard rings (the machine drops each wave by itself; a tap, a held finger or a drag drops the next ones sooner),
 * run for the house, brawl with the guards, and paint the house instead of breaking it: 100% painted wins, a star at 50%
 * and 100%, 90 seconds on the clock.
 *
 *   ?q=low|medium|high   graphics level (Settings.quality)     ?speed=3   the clock runs 3× (measuring)
 *   ?auto=0              the machine drops nothing by itself
 * window.__battle: { ready, state(), sizes(), simulate(maxSec) } for the headless checks.
 */
import '../engine/look.js';
import * as THREE from 'three';
import { createEngine } from '../engine/engine.js';
import { kit } from '../engine/kit.js';
import { setEngine, setWorld } from '../game/state.js';
import { World, setPersonAI } from '../game/world.js';
import { PersonAI } from '../game/ai.js';
import { Settings } from '../game/settings.js';
import '../game/content.js';
import '../game/species.js';
import '../game/species-voxel.js';
import '../game/species-extra.js';
import '../game/species-redbook.js';
import '../game/species-wild.js';
import { updateFx, warmFx, fxSparks, fxPuffs, fxRing, fxBurst } from '../game/fx.js';
import { updateAnimalBatch, animalBatchStats } from '../game/animal-batch.js';
import { screenShake, shakeCamera, unshakeCamera } from '../game/screen-shake.js';
import { Sound } from '../audio/sound.js';
import { cardOf } from '@shared/creature-card';
import { LAYOUT, MATCH, WAVES, GUARDS, TUNE, LEVELS } from './config.js';
import { buildHouse, HOUSE } from './house.js';
import { buildGround, buildPost, dropOk, buildFlow } from './field.js';
import { createUnits } from './units.js';
import { createBrawls } from './brawl.js';
import { makeOverlays, makeWords } from './overlays.js';
import { makeSounds, makeMusic } from './sounds.js';
import { createHud } from './hud.js';

setPersonAI(PersonAI);
const Q = new URLSearchParams(location.search);
if (Q.get('q')) { try { Settings.set('quality', Q.get('q')); } catch (_) { /* keep */ } }
const SPEED = +(Q.get('speed') || 1);
const AUTO = Q.get('auto') !== '0';
if (Q.get('tune')) { try { Object.assign(TUNE, JSON.parse(Q.get('tune'))); } catch (_) { /* keep */ } }
const QUALITY = LEVELS[Settings.get('quality')] ? Settings.get('quality') : 'medium';

/* ── the stage ─────────────────────────────────────────────── */
const engine = createEngine(document.getElementById('stage'));
if (!engine) throw new Error('WebGL không chạy được');
setEngine(engine);
engine.controls.enabled = false;
engine.setCameraType('ortho');
engine.scene.background.setHex(0x9ed3ea);
const world = new World('battle');
kit.setRoot(world.staticRoot);
buildGround(world);
const posts = LAYOUT.posts.map(([x, z], i) => buildPost(world, x, z, i));
const house = buildHouse(world.dynamicRoot);
world.finalize();
world.mount(engine.scene);
setWorld(world);
const flow = buildFlow(posts);
const ov = makeOverlays(world.dynamicRoot, kit.toonMat);
const words = makeWords(world.dynamicRoot, 10);
const camT = new THREE.Vector3(0, 0, 0);
const sound = makeSounds(() => camT);
const music = makeMusic();

/* ── the match ─────────────────────────────────────────────── */
const lv = LEVELS[QUALITY];
const game = {
  t: 0, over: false, won: false, frame: 0, lv, words, wordsOn: lv.words > 0, sound, dropStreak: 0, lastDropAt: -9, colors: new Set(),
  stars: 0, slow: null, push: null, beaten: { atk: 0, def: 0 }, paints: 0,
  shake(a) { screenShake.kick(a * lv.shake); },
};
const units = createUnits({ world, root: world.dynamicRoot, house, flow, posts, sound });
game.units = units;
const brawls = createBrawls(game);
game.brawl = (a, b) => brawls.start(a, b);

// the guards: 3 at each post
posts.forEach((p, i) => {
  p.hpMax = p.hp = TUNE.postHp;
  GUARDS[i].forEach((sp, k) => {
    const u = units.make(sp, 'def');
    const a = (k / 3) * Math.PI * 2 + i;
    units.place(u, p.x + Math.cos(a) * 1.9, p.z + Math.sin(a) * 1.9);
    u.heading = Math.random() * 6; u.home = p; u.state = 'go'; u.target = 'wander';
    p.guards.push(u);
  });
});
// the attackers wait in their waves
const waves = WAVES.map((list, i) => ({ i, list: [...list], left: list.length, pack: [], pic: list[0], count: list.length, auto: false }));
let maxMass = 0;
for (const sp of WAVES.flat()) { const c = cardOf(sp); if (c && c.role === 'tank') maxMass = Math.max(maxMass, c.base.mass); }

const hud = createHud(document.getElementById('hud'), { waves, onAgain: () => location.reload() });
hud.waves(waves, 0);

/** Drop the next beast of the earliest wave with any left (or of wave `wi`) at (x, z). */
function drop(x, z, wi = null) {
  const w = wi !== null ? waves[wi] : waves.find(v => v.left > 0);
  if (!w || !w.left || game.over) return false;
  const sp = w.list[w.list.length - w.left];
  w.left--;
  const u = units.make(sp, 'atk');
  units.place(u, x, z, 0);
  u.heading = Math.atan2(z, -x); // facing the house
  u.state = 'fall'; u.st = 0; u.fallH = u.role === 'bird' ? 6 : 6.5; u.fallT = 0.42; u.y = u.fallH;
  if (u.role === 'tank' && u.card.base.mass >= maxMass) u.stomper = true;
  if (u.role === 'pack') { w.pack.push(u); u.group = w.pack; }
  game.colors.add(u.color);
  // drops in a quick run climb in pitch
  game.dropStreak = game.t - game.lastDropAt < 0.6 ? game.dropStreak + 1 : 0;
  game.lastDropAt = game.t;
  hud.waves(waves, waves.findIndex(v => v.left > 0));
  if (!game.dropped) { game.dropped = true; hud.hint(false); }
  return true;
}
/** The machine's own drop: a wave swept along an arc outside the rings, on a side of the screen with room. */
const autoQueue = [];
function autoWave(wi) {
  const w = waves[wi];
  if (!w.left) return;
  sound('bt_wave', null);
  const portrait = innerHeight > innerWidth;
  const side = portrait ? [Math.PI / 2, -Math.PI / 2, Math.PI / 2][wi] : [0, Math.PI, 0][wi];
  const n = w.left, R = 13.2;
  for (let k = 0; k < n; k++) {
    const a = side + (k / Math.max(1, n - 1) - 0.5) * 0.85 + (Math.random() - 0.5) * 0.08;
    const r = R + (Math.random() - 0.5) * 1.6;
    autoQueue.push({ at: game.t + k * (MATCH.waveSpread / n), x: Math.cos(a) * r, z: Math.sin(a) * r, wi });
  }
}
const PAINT_RATE = { k: +(Q.get('paint') || 0.95) };
game.paint = (u, pt, cells, splash = false) => {
  // late in the match each blow paints a little more (a match that drags still ends in time)
  const got = house.paintAt(pt, u.color, cells * PAINT_RATE.k * (1 + Math.max(0, game.t - 50) * 0.035));
  game.paints++;
  const big = cells >= 3;
  fxSparks(pt.x, pt.y, pt.z, { count: (big ? 16 : 11) * lv.sparks, color: u.color, speed: big ? 5 : 4, up: 3.5, dur: 0.7, size: big ? 1.5 : 1.2 });
  fxPuffs(pt.x, pt.z, { count: big ? 9 : 6, base: Math.max(0, pt.y - 0.4), y: 0.5, spread: big ? 1.3 : 1, color: u.color, dur: 0.55 });
  if (!splash) sound('bt_splat', u);
  if (game.wordsOn && Math.random() < (big ? 0.5 : 0.2)) words.pop(pt.x, pt.y + 1.2, pt.z, 'TOẸT!', big ? 1 : 0.75);
  checkPaint(pt);
  return got;
};
function checkPaint(pt) {
  const c = house.coverage();
  hud.paint(c);
  const pct = c >= 0.999 ? 100 : c * 100;
  MATCH.stars.forEach((s, i) => { if (pct >= s - 1e-6 && game.stars <= i) { game.stars = i + 1; hud.star(i); if (i < MATCH.stars.length - 1) sound('bt_star', null); } });
  if (c >= 0.999 && !game.over) climax(pt);
}
game.takePost = (p, u) => {
  p.taken = true;
  p.flagMat.color.setHex(u.color);
  fxBurst(p.x, 4.5, p.z, { colors: [u.color, 0xffffff, 0xffd23f], count: 18, speed: 3, up: 4, size: 0.16 });
  fxRing(p.x, p.z, { color: u.color, from: 0.5, to: LAYOUT.postR + 1, dur: 0.6, width: 0.3 });
  sound('bt_post', u);
  if (game.wordsOn) words.pop(p.x, 5, p.z, 'CHIẾM!', 1.3);
  // the guards of a taken post are knocked silly a moment
  for (const g of p.guards) if (units.alive(g)) { g.freeze = 0.9; g.flash = 0.15; }
};
game.onBeaten = u => { game.beaten[u.side]++; };
game.onGone = () => {};

/* ── the climax and the end ────────────────────────────────── */
// things to do so many seconds later on the page's own clock (a filmed match steps that clock itself)
const laters = [];
let rt = 0;
const later = (sec, fn) => laters.push({ at: rt + sec, fn });
function climax(pt) {
  game.over = true; game.won = true; game.winAt = game.t;
  game.slow = { t: 0, dur: 1.15 };
  game.push = { x: pt.x, y: pt.y, z: pt.z, k: 0 };
  sound('bt_slowhit', null);
  words.pop(pt.x, pt.y + 1.4, pt.z, 'TOẸT!!', 1.8);
  fxSparks(pt.x, pt.y, pt.z, { count: 30, color: 0xffffff, speed: 6, up: 5, dur: 1.2, size: 1.6, glow: 1 });
  hud.flash();
  music.stop();
}
function finish() {
  house.flood([...game.colors]);
  hud.paint(1);
  for (let i = 0; i < 6; i++) later(i * 0.18, () => {
    const a = Math.random() * 6.28;
    fxBurst(Math.cos(a) * 3, HOUSE.ridge + 1, Math.sin(a) * 3, { colors: [...game.colors, 0xffffff], count: 22, speed: 4, up: 6, size: 0.18, life: 1.2 });
  });
  for (const u of units.units) {
    if (u.side === 'atk' && units.alive(u)) { u.state = 'cheer'; u.blow = null; u.lean = 0; u.fwd = 0; if (u.role !== 'bird') u.y = 0; }
    else if (u.side === 'def' && units.alive(u)) { u.state = 'dizzy'; u.st = -99; }
  }
  sound('bt_win', null);
  game.shake(0.5);
  later(1.3, () => hud.end(true, game.stars, `Sơn kín nhà sau ${Math.round(game.winAt)} giây`));
}
function timeUp() {
  game.over = true; game.won = false;
  music.stop();
  for (const u of units.units) if (u.side === 'def' && units.alive(u)) u.state = 'cheer';
  sound('bt_lose', null);
  hud.end(false, game.stars, `Sơn được ${Math.floor(house.coverage() * 100)}%`);
}

/* ── input: a tap drops one, a held finger streams them, a drag lays them along its path ── */
const canvas = engine.renderer.domElement;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
function groundAt(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, engine.camera);
  return ray.ray.intersectPlane(plane, hitP) ? { x: hitP.x, z: hitP.z } : null;
}
let finger = null, refusedAt = -9;
function tryDrop(p, quiet = false) {
  if (!p) return false;
  if (!dropOk(p.x, p.z, posts)) { if (!quiet) refuse(p); return false; }
  return drop(p.x, p.z);
}
function refuse(p) {
  if (game.t - refusedAt < 0.35) return;
  refusedAt = game.t;
  sound('bt_no', null);
  fxRing(p.x, p.z, { color: 0xff3a2a, from: 0.2, to: 1.4, dur: 0.4, width: 0.35 });
  for (const q of posts) if (!q.taken) q.warn = 1;
  game.warnHouse = 1;
}
canvas.addEventListener('pointerdown', ev => {
  ev.preventDefault();
  const p = groundAt(ev);
  finger = { id: ev.pointerId, p, last: p, moved: 0, streamT: MATCH.streamEvery * 2.2, dragAcc: 0 };
  tryDrop(p);
  try { canvas.setPointerCapture(ev.pointerId); } catch (_) { /* synthetic */ }
});
canvas.addEventListener('pointermove', ev => {
  if (!finger || ev.pointerId !== finger.id) return;
  const p = groundAt(ev);
  if (!p || !finger.last) { finger.last = p; return; }
  const d = Math.hypot(p.x - finger.last.x, p.z - finger.last.z);
  finger.moved += d; finger.dragAcc += d; finger.last = p; finger.p = p;
  if (finger.moved > 0.8 && finger.dragAcc >= MATCH.dragEvery) { finger.dragAcc = 0; tryDrop(p, true); }
});
const up = ev => { if (finger && ev.pointerId === finger.id) finger = null; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
function holdStep(dt) {
  if (!finger || finger.moved > 0.8 || !finger.p) return;
  finger.streamT -= dt;
  if (finger.streamT <= 0) {
    finger.streamT = MATCH.streamEvery;
    const a = Math.random() * 6.28, r = Math.random() * 0.9;
    tryDrop({ x: finger.p.x + Math.cos(a) * r, z: finger.p.z + Math.sin(a) * r }, true);
  }
}

/* ── camera: the whole field at a middle distance, drifting to the thickest fight ── */
const POLAR = () => (innerWidth / innerHeight < 1 ? 0.8 : 0.93);
const _v = new THREE.Vector3(), look = new THREE.Vector3(0, 0.6, 0.6);
let fitZoom = 1, camZoom = 1;
function fitView() {
  const cam = engine.camera, polar = POLAR(), D = 60;
  cam.position.set(0, 0.6 + Math.cos(polar) * D, 0.6 + Math.sin(polar) * D);
  cam.lookAt(0, 0.6, 0.6); cam.updateMatrixWorld(); cam.zoom = 1; cam.updateProjectionMatrix();
  const portrait = innerHeight > innerWidth;
  const pts = [];
  for (const p of posts) { const R = portrait ? 2.6 : LAYOUT.postR + 0.5; pts.push([p.x - R, 0, p.z], [p.x + R, 0, p.z], [p.x, 0, p.z - R], [p.x, 0, p.z + R], [p.x, 4.8, p.z]); }
  pts.push([0, HOUSE.ridge + 0.5, -HOUSE.hz], [0, HOUSE.ridge + 0.5, HOUSE.hz]);
  if (portrait) pts.push([0, 0, 13.5], [0, 0, -12.5]); else pts.push([14, 0, 0], [-14, 0, 0]);
  let mx = 0, my = 0;
  for (const [x, y, z] of pts) { _v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); mx = Math.max(mx, Math.abs(_v.x)); my = Math.max(my, Math.abs(_v.y)); }
  // the field goes in the band the HUD leaves free (the paint % on top, the waves below), centred in it
  const H = innerHeight, topEl = document.querySelector('.bt-top'), wavesEl = document.querySelector('.bt-waves');
  const topPx = topEl ? topEl.getBoundingClientRect().bottom + 2 : H * 0.15, botPx = wavesEl ? H - wavesEl.getBoundingClientRect().top + 2 : H * 0.15;
  const room = Math.max(0.4, (H - topPx - botPx) / H);
  fitZoom = Math.min((cam.right * 0.97) / mx, (cam.top * room) / my);
  viewShift = (topPx - botPx) / 2;
}
let viewShift = 0;
const _aim = new THREE.Vector3();
addEventListener('resize', () => setTimeout(fitView, 60));
fitView(); camZoom = fitZoom;
function stepCamera(rdt) {
  const cam = engine.camera, polar = POLAR(), D = 60;
  // the thickest fight: the beasts in a blow, in the air or in a brawl
  let sx = 0, sz = 0, w = 0;
  for (const u of units.units) if (!u.out && (u.blow || u.state === 'air')) { sx += u.x; sz += u.z; w++; }
  for (const c of brawls.clouds) { sx += c.x * 3; sz += c.z * 3; w += 3; }
  let tx = 0, tz = 0.6, zoom = fitZoom;
  if (w) { tx = sx / w * 0.28; tz = 0.6 + sz / w * 0.28; const l = Math.hypot(tx, tz); if (l > 2.2) { tx *= 2.2 / l; tz *= 2.2 / l; } }
  if (game.push) { const k = game.push.k; tx += (game.push.x - tx) * k; tz += (game.push.z - tz) * k; zoom *= 1 + 1.1 * k; }
  const e = 1 - Math.exp(-(game.push ? 6 : 1.6) * rdt);
  look.x += (tx - look.x) * e; look.z += (tz - look.z) * e; look.y = game.push ? 0.6 + game.push.y * 0.5 * game.push.k : 0.6;
  camZoom += (zoom - camZoom) * e;
  camT.set(look.x, 0, look.z);
  // the free band's middle is not the screen's (the HUD on top is taller): the camera slides along its own up so the
  // picture moves down that much
  const s = (viewShift * (1 - (game.push ? game.push.k : 0))) * ((cam.top - cam.bottom) / camZoom) / innerHeight;
  const ux = 0, uy = Math.sin(polar), uz = -Math.cos(polar);
  _aim.set(look.x + ux * s, look.y + uy * s, look.z + uz * s);
  cam.position.set(_aim.x, _aim.y + Math.cos(polar) * D, _aim.z + Math.sin(polar) * D);
  cam.lookAt(_aim);
  engine.controls.target.copy(_aim);
  cam.zoom = camZoom;
  cam.updateProjectionMatrix();
  engine.followSun(look.x, look.z);
}

/* ── overlays each frame ───────────────────────────────────── */
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
const houseZone = new THREE.Mesh(new THREE.CircleGeometry(LAYOUT.dropFromHouse, 48), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0, depthWrite: false }));
houseZone.rotation.x = -Math.PI / 2; houseZone.position.y = 0.04; houseZone.renderOrder = 1;
world.dynamicRoot.add(houseZone);
function drawOverlays(t, rdt) {
  for (const k of ['ring', 'blob', 'barBack', 'barFill', 'shot', 'puff', 'limb', 'star']) ov[k].begin();
  const camQ = engine.camera.quaternion;
  for (const u of units.units) {
    if (u.out || u.state === 'cloud') continue;
    const s = u.rad * 1.15;
    if (u.y < 0.3 && u.state !== 'dizzy') ov.ring.add(u.x, 0.06, u.z, s, s, s, ov.FLAT, u.side === 'def' ? 0xe0302a : u.color);
    if (u.y > 0.15) { const k = Math.max(0.3, 1 - u.y / 14) * u.rad; ov.blob.add(u.x, 0.05, u.z, k, k, k, ov.FLAT); }
    if (u.showHp && u.hp > 0 && u.state !== 'dizzy') {
      const W = 1.3, H = 0.17, y = u.y + u.h + 0.55, fr = Math.max(0, u.hp / u.hpMax);
      ov.barBack.add(u.x - W / 2 - 0.05, y, u.z, W + 0.1, H + 0.1, 1, camQ, 0x2a1a0c);
      ov.barFill.add(u.x - W / 2, y, u.z + 0.01, W * fr, H, 1, camQ, u.side === 'def' ? 0xff4a3a : 0x6cf06a);
    }
  }
  for (const s of units.shots) if (s.x !== undefined) { _q.setFromEuler(_e.set(t * 9, t * 7, 0)); ov.shot.add(s.x, s.y, s.z, 1, 1, 1, _q, s.color); }
  brawls.draw(ov, t);
  for (const k of ['ring', 'blob', 'barBack', 'barFill', 'shot', 'puff', 'limb', 'star']) ov[k].end();
  // a refused drop: the guard rings and the house zone flash red a moment
  for (const p of posts) {
    p.warn = Math.max(0, (p.warn || 0) - rdt * 2);
    p.tint.material.opacity = p.taken ? 0 : 0.12 + p.warn * 0.4;
    p.tint.material.color.setHex(p.warn > 0 ? 0xff2a1a : 0xff6a4a);
    if (p.shake > 0) { p.shake = Math.max(0, p.shake - rdt * 3); p.body.rotation.z = Math.sin(t * 40) * 0.08 * p.shake; p.body.rotation.x = Math.cos(t * 33) * 0.05 * p.shake; }
  }
  game.warnHouse = Math.max(0, (game.warnHouse || 0) - rdt * 2);
  houseZone.material.opacity = game.warnHouse * 0.3;
}

/* ── one step of the match ─────────────────────────────────── */
function step(dt) {
  game.t += dt;
  game.frame++;
  if (!game.over) {
    const left = MATCH.time - game.t;
    hud.clock(left);
    if (left <= 0) timeUp();
    if (left <= 10 && Math.ceil(left) !== Math.ceil(left + dt)) sound('bt_tick', null);
    if (AUTO) MATCH.waveAt.forEach((at, i) => { if (!waves[i].auto && game.t >= at) { waves[i].auto = true; autoWave(i); } });
    for (let i = autoQueue.length - 1; i >= 0; i--) {
      const q = autoQueue[i];
      if (game.t >= q.at) {
        autoQueue.splice(i, 1);
        // a spot in a ring (a post's ring may be in the way of the arc): further out along the same line
        let { x, z } = q;
        for (let k = 0; k < 14 && !dropOk(x, z, posts); k++) { const l = Math.hypot(x, z); x *= (l + 0.5) / l; z *= (l + 0.5) / l; }
        if (waves[q.wi].left && dropOk(x, z, posts)) drop(x, z, q.wi);
      }
    }
    holdStep(dt);
    // the last patches blink so the eye finds them
    if (house.coverage() > 0.88) house.hint(0.5 + 0.5 * Math.sin(game.t * 10));
  }
  units.update(dt, game);
  brawls.update(dt, units.units);
  house.update(dt);
  words.update(dt);
  // the crowd's noise follows the fighting; the music climbs with the paint and the clock
  let busy = 0; for (const u of units.units) if (u.blow || u.state === 'cloud') busy++;
  Sound.bed('battle', game.over ? null : Math.min(1, 0.15 + busy / 10), { lo: 380, hi: 1500, min: 0.01, max: 0.07 });
  music.update(Math.min(1, Math.max(house.coverage() * 1.05, (game.t / MATCH.time) * 0.8)), game.over);
}

/* ── the loop ──────────────────────────────────────────────── */
let last = 0, t = 0;
const FILM = Q.get('film') === '1';
music.start();
function frame(now) {
  if (!FILM) requestAnimationFrame(frame);
  const rdt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  tick(rdt);
}
/** One frame of `rdt` real seconds (a filmed match calls it itself, a fixed step a picture). */
let fitAt = 0;
function tick(rdt, draw = true) {
  rt += rdt;
  // the HUD's size is known only once its stylesheet is in: the framing is measured again now and then (it is cheap)
  if (rt >= fitAt) { fitAt = rt + 0.5; fitView(); }
  for (let i = laters.length - 1; i >= 0; i--) if (rt >= laters[i].at) { const l = laters.splice(i, 1)[0]; l.fn(); }
  // the last blow in slow motion with the camera pushed in, then the colour floods the house
  let ts = 1;
  if (game.slow) {
    game.slow.t += rdt;
    const q = game.slow.t / game.slow.dur;
    ts = q < 0.12 ? 1 - (q / 0.12) * 0.88 : q < 0.8 ? 0.12 : 0.12 + ((q - 0.8) / 0.2) * 0.88;
    game.push.k = Math.min(1, game.slow.t * 2.5);
    if (q >= 1) { game.slow = null; game.push.k = 0.5; finish(); later(1.6, () => { game.push = null; }); }
  }
  const dt = rdt * ts * SPEED;
  step(dt);
  t += dt;
  units.pose(dt, t, game, camT);
  drawOverlays(t, rdt);
  stepCamera(rdt);
  updateFx(dt);
  updateAnimalBatch(world, null, camT);
  if (!draw) return;
  shakeCamera(engine.camera);
  engine.render();
  unshakeCamera(engine.camera);
}
warmFx();

/* ── the headless checks ───────────────────────────────────── */
window.__battle = {
  ready: true,
  state: () => ({
    t: +game.t.toFixed(2), over: game.over, won: game.won, winAt: game.winAt ? +game.winAt.toFixed(1) : null, coverage: +house.coverage().toFixed(3), stars: game.stars,
    atk: units.units.filter(u => u.side === 'atk' && !u.out).length, def: units.units.filter(u => u.side === 'def' && units.alive(u)).length,
    beaten: { ...game.beaten }, posts: posts.map(p => p.taken), clouds: brawls.count, waves: waves.map(w => w.left), paints: game.paints,
    calls: engine.renderer.info.render.calls, batch: animalBatchStats().animals, cells: house.cells.length,
  }),
  /** Size of every beast on the field (m): longest side and height; the house's ridge. */
  sizes: () => ({ house: +HOUSE.ridge.toFixed(2), beasts: units.units.map(u => ({ sp: u.species, side: u.side, size: +u.size.toFixed(2), h: +u.h.toFixed(2) })) }),
  /** Run the match without drawing, `dts` s a step, until it ends or `max` s. */
  simulate(max = 95, dts = 1 / 30) {
    const log = [];
    let next = 5;
    while (!game.over && game.t < max) { step(dts); if (game.t >= next) { next += 5; log.push([Math.round(game.t), +house.coverage().toFixed(2), units.units.filter(u => u.side === 'atk' && units.alive(u)).length, units.units.filter(u => u.side === 'def' && units.alive(u)).length, game.beaten.atk]); } }
    return { ...this.state(), log };
  },
  drop: (x, z) => drop(x, z),
  /** A filmed match: `n` frames of `dt` s each (the last one drawn). */
  film(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) tick(dt, i === n - 1); return game.over && game.winAt ? rt : 0; },
  /** A tap on the screen at (px, py) CSS pixels (the filmed match shows a finger). */
  tapAt(px, py) { const p = groundAt({ clientX: px, clientY: py }); return tryDrop(p); },
  paintRate: v => { PAINT_RATE.k = v; },
  game, units, house, batchStats: () => animalBatchStats(),
};
if (!FILM) requestAnimationFrame(frame);
