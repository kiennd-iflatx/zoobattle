/**
 * Phòng xem hiệu ứng chiêu (dev, built but not linked): every recipe × element × tier of game/skill-fx on a sample
 * caster (a person on a tiger) and a target (a wolf), on the game's grass, day or night, at the game camera.
 *
 *   ?recipe=strike&element=kim&tier=2&night=1&cam=game|close|race&at=0.6&hud=0&grid=1&fxq=low&calm=1
 *
 * grid=1 plays the recipe in all six elements at once (one lane each). __lab.play(recipe, element, tier),
 * __lab.shoot(sec) (advance the clock by sec, paused, and render), __lab.grid(recipe, tier), __lab.perf(sec)
 * (ms per frame, GL draw calls), __lab.stats().
 */
import './engine/look.js'; // three draws as r128 did (colours, lights): before anything makes a colour
import * as THREE from 'three';
import './styles/tokens.css';
import './styles/features/world-fx.css';
import { createEngine, createGameEngine } from './engine/engine.js';
import { gpuWanted, pageGpuFacts } from './engine/renderer-choice.js';
import { kit, B } from './engine/kit.js';
import { setEngine, setWorld } from './game/state.js';
import { World, personModel, randomLook, setPersonAI } from './game/world.js';
import { PersonAI, AnimalAI } from './game/ai.js';
import { C } from './game/config.js';
import { grassTuft } from './game/builders.js';
import './game/content.js';
import './game/species.js';
import './game/species-voxel.js';
import { setMount, placeRider, settleRider, animalModel } from './game/mounts.js';
import { LOOK } from './game/ambience.js';
import { Settings } from './game/settings.js';
import { updateFx, clearFx } from './game/fx.js';
import { tickLuxe } from './game/flair/luxe-metal.js';
import { playSkillFx, impact, cast, statusFx, preloadSkillFx, skillFxStats, RECIPES, ELEMENTS } from './game/skill-fx/index.js';

setPersonAI(PersonAI);
const Q = new URLSearchParams(location.search);
if (Q.get('fxq')) { try { Settings.set('quality', Q.get('fxq')); } catch (_) { /* keep */ } }
if (Q.get('calm') === '1') { try { Settings.set('reduceMotion', true); } catch (_) { /* keep */ } }

const NAMES = { kim: 'Kim', moc: 'Mộc', thuy: 'Thủy', hoa: 'Hỏa', tho: 'Thổ', wind: 'Gió' };
const EXTRA = ['impact', 'cast', 'status'];

const engine = gpuWanted(pageGpuFacts()).want ? await createGameEngine(document.getElementById('stage')) : createEngine(document.getElementById('stage')); // WebGPU by default, ?gpu=0 classic: (engine/renderer-choice.js)
if (!engine) throw new Error('WebGL không chạy được');
setEngine(engine);
engine.controls.enabled = false;
const world = new World('skill-fx-lab');
kit.setRoot(world.staticRoot);
for (let x = -30; x <= 30; x += 2) for (let z = -24; z <= 24; z += 2) {
  const patch = ((x + z) / 2) % 3 === 0;
  B(2.02, 0.28, 2.02, patch ? 0x4f862c : C.GRASS, x, -0.28, z);
}
// a strip of road (the race track's look) under the lane
for (let i = -6; i <= 6; i++) B(1.35, 0.04, 1.35, i % 2 ? C.DIRT : C.SAND, i * 1.35, 0, 5.6);
for (let n = 0; n < 24; n++) { const a = n / 24 * Math.PI * 2; grassTuft(Math.cos(a) * 9, Math.sin(a) * 7, 0, n * 0.9); }
world.finalize();
world.mount(engine.scene);
setWorld(world);

function person(x, z, h) {
  const m = Object.assign(personModel({ ...randomLook(), shape: 'normal', cap: null, backpack: false }), {
    sp: { y: 0 }, r: 0.36, heading: h, vel: 0, stride: 0, amp: 0, state: 'stand', act: null, posture: null, place: null,
    overlay: null, tempItem: null, carry: null, seat: null, groundY: 0, ph: 0.4, name: 'Khách',
  });
  m.g.position.set(x, 0, z);
  m.g.rotation.y = h;
  world.dynamicRoot.add(m.g);
  setMount(m, 'tiger');
  return m;
}
function beast(id, x, z, h) {
  const a = animalModel(id);
  if (!a) return null;
  a.g.position.set(x, 0, z);
  a.heading = h; a.g.rotation.y = h;
  world.dynamicRoot.add(a.g);
  return a;
}
/** One lane: a rider casting at a wolf. Lane offsets for the grid. */
const lanes = [];
function makeLane(ox, oz) {
  const from = { x: ox - 3.6, y: 0, z: oz + 2.2 }, to = { x: ox + 3.6, y: 0, z: oz - 2.2 };
  const h = Math.atan2(to.x - from.x, to.z - from.z) - Math.PI / 2;
  const caster = person(from.x, from.z, h + Math.PI / 2 - Math.PI / 2);
  caster.heading = Math.atan2(-(to.z - from.z), to.x - from.x);
  caster.g.rotation.y = caster.heading;
  const target = beast('wolf', to.x, to.z, Math.atan2(-(from.z - to.z), from.x - to.x));
  return { ox, oz, from, to, caster, target, handles: [], pet: null, home: { ...from } };
}
function dropLane(l) {
  for (const m of [l.caster, l.caster._mount, l.target, l.pet]) if (m && m.g && m.g.parent) m.g.parent.remove(m.g);
}
function setLanes(n) {
  for (const l of lanes) dropLane(l);
  lanes.length = 0;
  if (n === 1) lanes.push(makeLane(0, 0));
  else for (let i = 0; i < 6; i++) lanes.push(makeLane((i % 3 - 1) * 17, (Math.floor(i / 3) - 0.5) * 15));
}

let recipe = RECIPES.includes(Q.get('recipe')) || EXTRA.includes(Q.get('recipe')) ? Q.get('recipe') : 'projectile';
let element = ELEMENTS.includes(Q.get('element')) ? Q.get('element') : 'hoa';
let tier = Math.max(1, Math.min(3, +(Q.get('tier') || 2)));
let night = Q.get('night') === '1';
let cam = ['game', 'close', 'race'].includes(Q.get('cam')) ? Q.get('cam') : 'game';
let grid = Q.get('grid') === '1';
let t = 0, paused = false;

function playLane(l, el) {
  for (const h of l.handles) if (h && h.dispose) h.dispose();
  l.handles = [];
  if (l.pet && l.pet.g.parent) l.pet.g.parent.remove(l.pet.g);
  l.pet = null;
  const c = l.caster;
  c.g.position.set(l.home.x, 0, l.home.z);
  l.moving = null;
  const casterAt = { x: l.from.x, y: 0, z: l.from.z };
  let h = null;
  if (recipe === 'impact') h = impact(el, { x: l.to.x, y: 0, z: l.to.z }, tier === 3 ? 1.4 : tier === 1 ? 0.8 : 1);
  else if (recipe === 'cast') h = cast(el, casterAt);
  else if (recipe === 'status') {
    const kinds = { hoa: 'burn', thuy: 'freeze', kim: 'shock', moc: 'poison', tho: 'stun', wind: 'slow' };
    h = statusFx(l.target, kinds[el], 3, 1.3);
  } else {
    const o = { recipe, element: el, tier, from: casterAt, to: { x: l.to.x, y: 0, z: l.to.z } };
    if (recipe === 'dash' || recipe === 'surf') { o.follow = c; o.sec = recipe === 'dash' ? 0.9 : 1.2; l.moving = { sec: o.sec }; }
    if (recipe === 'orbit') { o.follow = c; o.sec = 2.4; }
    if (recipe === 'snare') { o.follow = l.target; o.sec = 2; }
    if (recipe === 'zone' || recipe === 'tornado' || recipe === 'wall') o.sec = 2;
    if (recipe === 'summon') {
      const mid = { x: (l.from.x + l.to.x) / 2, y: 0, z: (l.from.z + l.to.z) / 2 + 1.5 };
      l.pet = beast('fox', mid.x, mid.z, c.heading) || beast('wolf', mid.x, mid.z, c.heading);
      o.to = mid; o.creature = l.pet;
    }
    h = playSkillFx(o);
  }
  if (h) l.handles.push(h);
}
function play(r = recipe, el = element, tr = tier) {
  recipe = r; element = el; tier = Math.max(1, Math.min(3, +tr || 2));
  t = 0;
  if (grid) lanes.forEach((l, i) => playLane(l, ELEMENTS[i]));
  else playLane(lanes[0], element);
  sync();
}
function playGrid(r = recipe, tr = tier) {
  if (!grid) { grid = true; clearFx(); setLanes(6); setCam(); }
  play(r, element, tr);
}
function playOne(r = recipe, el = element, tr = tier) {
  if (grid) { grid = false; clearFx(); setLanes(1); setCam(); }
  play(r, el, tr);
}

/* ── Panel ─────────────────────────────────────────────────── */
const panel = document.getElementById('panel');
panel.innerHTML = `
  <b class="title">Hiệu ứng chiêu</b>
  <h3>Kiểu chiêu</h3>
  <div class="btns">${[...RECIPES, ...EXTRA].map(r => `<button type="button" data-r="${r}">${r}</button>`).join('')}</div>
  <h3>Hệ</h3>
  <div class="btns">${ELEMENTS.map(e => `<button type="button" data-e="${e}">${NAMES[e]}</button>`).join('')}</div>
  <h3>Bậc</h3>
  <div class="btns">${[1, 2, 3].map(n => `<button type="button" data-t="${n}">${n}</button>`).join('')}
    <button type="button" data-opt="grid">Cả 6 hệ</button></div>
  <h3>Xem</h3>
  <div class="btns">
    <button type="button" data-opt="again">Chơi lại</button>
    <button type="button" data-opt="night">Đêm</button>
    <button type="button" data-cam="game">Camera game</button>
    <button type="button" data-cam="close">Gần</button>
    <button type="button" data-cam="race">Đua</button>
  </div>
  <div class="stat" id="stat"></div>`;
panel.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.r) (grid ? playGrid : playOne)(b.dataset.r);
  else if (b.dataset.e) playOne(recipe, b.dataset.e);
  else if (b.dataset.t) (grid ? playGrid : playOne)(recipe, element, +b.dataset.t);
  else if (b.dataset.opt === 'grid') (grid ? playOne : playGrid)(recipe);
  else if (b.dataset.opt === 'again') play();
  else if (b.dataset.opt === 'night') { night = !night; applySky(); sync(); }
  else if (b.dataset.cam) { cam = b.dataset.cam; setCam(); sync(); }
});
function sync() {
  panel.querySelectorAll('[data-r]').forEach(b => b.classList.toggle('on', b.dataset.r === recipe));
  panel.querySelectorAll('[data-e]').forEach(b => b.classList.toggle('on', !grid && b.dataset.e === element));
  panel.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', +b.dataset.t === tier));
  panel.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('on', b.dataset.cam === cam));
  panel.querySelector('[data-opt="grid"]').classList.toggle('on', grid);
  panel.querySelector('[data-opt="night"]').classList.toggle('on', night);
}
if (Q.get('hud') === '0') panel.style.display = 'none';

function applySky() {
  const L = night ? LOOK.night : LOOK.day;
  engine.scene.background.setHex(L.sky);
  if (engine.scene.fog) engine.scene.fog.color.setHex(L.sky);
  engine.sun.color.setHex(L.sun);
  engine.sun.intensity = L.sunI;
  engine.hemi.color.setHex(L.hemiSky);
  engine.hemi.groundColor.setHex(L.hemiGround);
  engine.hemi.intensity = L.hemiI;
  engine.sunOffset.set(night ? -8 : -18, 40, night ? 10 : -6);
  engine.followSun(0, 0);
}
const CAM_DIR = new THREE.Vector3(26, 28, 30);
function setCam() {
  if (cam === 'race' && !grid) {
    // the cloud race's chase camera: 12 m behind the caster, 9 m up, looking down along the cast
    engine.setCameraType('perspective');
    const l = lanes[0], dx = l.to.x - l.from.x, dz = l.to.z - l.from.z, n = Math.hypot(dx, dz);
    const target = new THREE.Vector3(l.from.x + dx / n * 4, 0.8, l.from.z + dz / n * 4);
    const pos = new THREE.Vector3(l.from.x - dx / n * 12, 9, l.from.z - dz / n * 12);
    engine.setView({ pos, target });
    engine.camera.position.copy(pos);
    engine.camera.lookAt(target);
    engine.followSun(l.from.x, l.from.z);
    return;
  }
  engine.setCameraType('ortho');
  const target = new THREE.Vector3(0, 1, 0);
  engine.setView({ pos: target.clone().add(CAM_DIR), target });
  engine.setZoom(engine.baseZoom * (grid ? 0.42 : cam === 'close' ? 1.85 : 1) * (+Q.get('zoom') || 1));
  engine.followSun(0, 0);
}

function tick(dt) {
  t += dt;
  tickLuxe(t, night ? 1 : 0);
  for (const l of lanes) {
    const c = l.caster;
    if (l.moving) { // dash / surf: the caster runs from → to over the recipe's sec
      const k = Math.min(1, t / l.moving.sec);
      c.g.position.set(l.from.x + (l.to.x - l.from.x) * k * 0.8, 0, l.from.z + (l.to.z - l.from.z) * k * 0.8);
      c.vel = k < 1 ? 2.2 : 0;
    } else c.vel = 0;
    c.rideStyle = 'upright';
    placeRider(c, dt * 4, t);
    settleRider(c);
    PersonAI.pose(c, dt, t);
    for (const a of [l.target, l.pet]) if (a) { a.vel = 0; a.state = 'called'; AnimalAI.pose(a, dt, t); }
  }
  updateFx(dt);
}
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  if (!paused) tick(dt);
  engine.render();
  perfFrame(now);
  const st = document.getElementById('stat');
  if (st && !paused) { const s = skillFxStats(); st.textContent = `${s.live} hiệu ứng · ${s.pieces} khối 3D · ${engine.drawStats().calls} lệnh vẽ`; }
}
let perfRun = null;
function perfFrame(now) {
  if (!perfRun) return;
  if (perfRun.last) perfRun.ms.push(now - perfRun.last);
  perfRun.last = now;
  perfRun.calls.push(engine.drawStats().calls);
  if (now >= perfRun.until) { const r = perfRun; perfRun = null; r.done(r); }
}
function perf(sec = 2) {
  return new Promise(res => {
    perfRun = { ms: [], calls: [], last: 0, until: performance.now() + sec * 1000, done: r => {
      const s = [...r.ms].sort((a, b) => a - b), avg = s.reduce((a, b) => a + b, 0) / (s.length || 1);
      res({ frames: s.length, avgMs: +avg.toFixed(2), maxCalls: Math.max(0, ...r.calls), calls: Math.round(r.calls.reduce((a, b) => a + b, 0) / (r.calls.length || 1)) });
    } };
  });
}
/** Advance the clock by sec (paused) and render: for screenshots at a given moment. */
function shoot(sec = 0) {
  paused = true;
  for (let i = 0, n = Math.round((+sec || 0) * 60); i < n; i++) tick(1 / 60);
  engine.render();
  return { calls: engine.drawStats().calls, ...skillFxStats() };
}
/** Draw calls of an empty frame vs the peak while one effect plays (stepped at 60 fps over its life). */
function cost(r = recipe, el = element, tr = tier, sec = 2) {
  const was = paused;
  paused = true;
  for (const l of lanes) for (const h of l.handles) h.dispose();
  for (let i = 0; i < 30; i++) tick(1 / 60);
  engine.render();
  const base = engine.drawStats().calls;
  play(r, el, tr);
  let peak = 0, pieces = 0;
  for (let i = 0, n = Math.round(sec * 60); i < n; i++) {
    tick(1 / 60);
    if (i % 6 === 0) { engine.render(); peak = Math.max(peak, engine.drawStats().calls); pieces = Math.max(pieces, skillFxStats().pieces); }
  }
  paused = was;
  return { recipe: r, element: el, tier: tr, base, peak, extra: peak - base, pieces };
}

setLanes(grid ? 6 : 1);
applySky();
setCam();
window.__lab = {
  ready: false,
  play: (r, el, tr) => { paused = false; if (grid) playGrid(r || recipe, tr || tier); else playOne(r || recipe, el || element, tr || tier); },
  one: playOne, grid: playGrid, shoot, perf, cost, stats: skillFxStats,
  /** Drop every effect at once (a clean frame before a screenshot). */
  clear: () => { for (const l of lanes) l.handles = []; clearFx(); },
  pause: on => { paused = !!on; },
  setNight: on => { night = !!on; applySky(); sync(); },
  setCam: id => { cam = id; setCam(); sync(); },
  get state() { return { recipe, element, tier, night, cam, grid, t }; },
};
preloadSkillFx().then(() => {
  window.__lab.ready = true;
  play();
  if (Q.get('at')) shoot(+Q.get('at') || 0);
  requestAnimationFrame(frame);
}, e => { console.error(e); requestAnimationFrame(frame); });
