/**
 * Phòng xem hiệu ứng theo tên mã (dev, built but not linked): every code name of game/skill-fx/vfx-names.js played by
 * game/skill-fx/vfx-play.js on a sample caster (a tiger) and target (a wolf), on the game's grass, at the game camera.
 * Filters by element, tier and phase (and the common set), the graphics level (low / medium / high, as Settings), a
 * heavy case (many effects at once) and live measures: draw calls (renderer.info), ms per frame of the effects
 * (starting them + fx.js updateFx), the whole frame, effects playing, pieces drawn.
 *
 *   ?name=hoa.impact.3&el=hoa&tier=3&phase=impact&fxq=low|medium|high&night=1&heavy=1&gpu=0&hud=0
 *
 * __vfx.play(name), __vfx.chain(el, tier) (cast → travel → impact), __vfx.heavy(on, perSec), __vfx.quality(q),
 * __vfx.measure(sec) → { frames, fxAvg, fxP95, fxMax, frameAvg, calls, maxCalls, live, pieces }.
 * The page's one frame runs the frame hooks (game/frame-hooks.js) like app.js does: the effects step in a hook.
 */
import './engine/look.js'; // three draws as r128 did (colours, lights): before anything makes a colour
import * as THREE from 'three';
import './styles/tokens.css';
import './styles/features/world-fx.css';
import { createEngine, createGameEngine } from './engine/engine.js';
import { gpuWanted, pageGpuFacts } from './engine/renderer-choice.js';
import { kit, B } from './engine/kit.js';
import { setEngine, setWorld } from './game/state.js';
import { World } from './game/world.js';
import { AnimalAI } from './game/ai.js';
import { C } from './game/config.js';
import { grassTuft } from './game/builders.js';
import './game/content.js';
import './game/species.js';
import './game/species-voxel.js';
import { animalModel } from './game/mounts.js';
import { LOOK as SKY } from './game/ambience.js';
import { Settings } from './game/settings.js';
import { updateFx, clearFx, warmFx } from './game/fx.js';
import { onFrame, runFrameHooks } from './game/frame-hooks.js';
import { tickLuxe } from './game/flair/luxe-metal.js';
import { VFX_NAMES, VFX_ELEMENTS, VFX_PHASES, VFX_SIGNATURES, COMMON, parseVfx, travelSec } from './game/skill-fx/vfx-names.js';
import { vfxDescribe, vfxPremium } from './game/skill-fx/vfx-lab-text.js';
import { createBrawlFx } from './game/brawl-fx/index.js';
import { createFighters } from './game/brawl-fx/fighter.js';
import { playVfx, preloadVfx, vfxStats, vfxCost } from './game/skill-fx/vfx-play.js';

const Q = new URLSearchParams(location.search);
const QUALITIES = ['low', 'medium', 'high'];
if (QUALITIES.includes(Q.get('fxq'))) { try { Settings.set('quality', Q.get('fxq')); } catch (_) { /* keep */ } }

const EL_VI = { kim: 'Kim', moc: 'Mộc', thuy: 'Thủy', hoa: 'Hỏa', tho: 'Thổ', gio: 'Gió', common: 'Chung', sig: 'Chiêu xịn (12)' };
const PHASE_VI = { cast: 'Gồng', travel: 'Bay', impact: 'Trúng', loop: 'Kéo dài', sig: 'Chiêu xịn' };

const engine = gpuWanted(pageGpuFacts()).want ? await createGameEngine(document.getElementById('stage')) : createEngine(document.getElementById('stage'));
if (!engine) throw new Error('WebGL không chạy được');
setEngine(engine);
engine.controls.enabled = false;
const world = new World('vfx-lab');
kit.setRoot(world.staticRoot);
for (let x = -30; x <= 30; x += 2) for (let z = -24; z <= 24; z += 2) {
  const patch = ((x + z) / 2) % 3 === 0;
  B(2.02, 0.28, 2.02, patch ? 0x4f862c : C.GRASS, x, -0.28, z);
}
for (let i = -6; i <= 6; i++) B(1.35, 0.04, 1.35, i % 2 ? C.DIRT : C.SAND, i * 1.35, 0, 5.6);
for (let n = 0; n < 24; n++) { const a = n / 24 * Math.PI * 2; grassTuft(Math.cos(a) * 9, Math.sin(a) * 7, 0, n * 0.9); }
world.finalize();
world.mount(engine.scene);
setWorld(world);

function beast(id, x, z, toward) {
  const a = animalModel(id);
  if (!a) return null;
  a.g.position.set(x, 0, z);
  a.heading = Math.atan2(-(toward.z - z), toward.x - x);
  a.g.rotation.y = a.heading;
  world.dynamicRoot.add(a.g);
  return a;
}
const FROM = { x: -3.6, y: 0, z: 2.2 }, TO = { x: 3.6, y: 0, z: -2.2 };
const caster = beast('tiger', FROM.x, FROM.z, TO), target = beast('wolf', TO.x, TO.z, FROM);
// two more foes near the target: a chain jumps to them, vines bind all three
const others = [beast('fox', 6.4, -0.2, FROM), beast('raccoon', 4.9, -5.0, FROM)].filter(Boolean);

/* ── ?brawl=1: a Cà khịa fight (3 v 3, drawn) on the brawl-fx fighters, to see and measure the mix of the older and new effects ── */
const brawl = Q.get('brawl') === '1' ? (() => {
  const quality = Settings.get('quality'), look = { vfx: { mix: +(Q.get('mix') ?? 0.5), sigChance: +(Q.get('sig') ?? 0.12) } };
  const fx = createBrawlFx({ root: world.dynamicRoot, toonMat: kit.toonMat, quality, look });
  const ring = createFighters({ fx, quality, look });
  const g = ring.group({ x: 0, z: 0, loud: true, words: ['BOP'] });
  const mk = (id, x, z, side, element, rarity, role) => {
    const a = beast(id, x, z, { x: 0, z: 0 });
    if (a) ring.enter(g, a, { side, mass: 1, element, rarity, role, spot: { x: x * 0.4, z } });
    return a;
  };
  const all = [mk('tiger', -4, -2, 0, 'hoa', 'legendary', 'bruiser'), mk('wolf', -4, 0, 0, 'kim', 'epic', 'hunter'), mk('fox', -4, 2, 0, 'moc', 'rare', 'pack'),
    mk('bear', 4, -2, 1, 'tho', 'epic', 'tank'), mk('raccoon', 4, 0, 1, 'thuy', 'rare', 'hunter'), mk('lion', 4, 2, 1, 'hoa', 'legendary', 'bruiser')].filter(Boolean);
  ring.spar(g, true);
  return { fx, ring, all, ms: [], t: 0 };
})() : null;

if (brawl) for (const a of [caster, target, ...others]) if (a) a.g.visible = false;

/* ── What plays ─────────────────────────────────────────────── */
let el = VFX_ELEMENTS.includes(Q.get('el')) || Q.get('el') === 'common' || Q.get('el') === 'sig' ? Q.get('el') : 'sig';
let tier = [1, 2, 3].includes(+Q.get('tier')) ? +Q.get('tier') : 0; // 0: every tier
let phase = VFX_PHASES.includes(Q.get('phase')) || Q.get('phase') === 'sig' ? Q.get('phase') : ''; // '': every phase
let current = parseVfx(Q.get('name')) ? parseVfx(Q.get('name')).name : null;
let repeat = true, chainOn = false, night = Q.get('night') === '1';
let heavy = null, again = 0;

function shown() {
  if (el === 'common') return COMMON.map(c => `common.${c}`);
  if (el === 'sig') return VFX_SIGNATURES;
  return VFX_NAMES.filter(n => { const v = parseVfx(n); return v.el === el && (v.premium ? !phase || phase === 'sig' : (!tier || v.tier === tier) && (!phase || v.phase === phase)); });
}
/** Where a name plays in the lane: casts and auras on the caster, the rest at the target. */
function optsFor(name) {
  const v = parseVfx(name);
  const onCaster = v.phase === 'cast' || v.phase === 'loop' || v.common === 'cheer' || v.common === 'win';
  return { from: { ...FROM }, to: { ...TO }, model: onCaster ? caster : target, targets: [target, ...others], ...beats };
}
function play(name) {
  if (!name) return;
  current = name;
  stopHeavy();
  again = 0;
  if (chainOn && !parseVfx(name).common && !parseVfx(name).premium) chain(parseVfx(name).el, parseVfx(name).tier);
  else playVfx(name, optsFor(name));
  sync();
}
/** cast → travel → impact of one element and tier, each started when the one before reaches its moment. */
const later = [];
function chain(e, t) {
  const o = optsFor(`${e}.travel.${t}`), fly = travelSec(Math.hypot(TO.x - FROM.x, TO.z - FROM.z), t);
  playVfx(`${e}.cast.${t}`, { ...o, model: caster });
  later.push({ at: 0.55 + 0.1 * t, fn: () => playVfx(`${e}.travel.${t}`, o) });
  later.push({ at: 0.55 + 0.1 * t + fly, fn: () => playVfx(`${e}.impact.${t}`, o) });
}

/* ── Heavy case: many effects at once ──────────────────────── */
const SPOTS = [];
for (let i = 0; i < 12; i++) { const x = (i % 4 - 1.5) * 7, z = (Math.floor(i / 4) - 1) * 6; SPOTS.push({ x, z }); }
function startHeavy(perSec = 10) {
  clearFx();
  // ?only=<regex>: the heavy case with only the names matching it (which part costs what)
  let only = null; try { only = Q.get('only') ? new RegExp(Q.get('only')) : null; } catch (_) { only = null; }
  heavy = { perSec, acc: 0, n: 0, names: VFX_NAMES.filter(n => !only || only.test(n)) };
  cam = 'wide'; setCam(); sync();
}
function stopHeavy() { if (heavy) { heavy = null; cam = 'game'; setCam(); } }
function heavyTick(dt) {
  heavy.acc += dt * heavy.perSec;
  while (heavy.acc >= 1) {
    heavy.acc -= 1;
    const s = SPOTS[heavy.n++ % SPOTS.length], name = heavy.names[(Math.random() * heavy.names.length) | 0];
    playVfx(name, { from: { x: s.x - 2.4, y: 0, z: s.z + 1 }, to: { x: s.x + 2.4, y: 0, z: s.z - 1 } });
  }
}

/* ── Panel ──────────────────────────────────────────────────── */
const panel = document.getElementById('panel');
function render() {
  panel.innerHTML = `
  <b class="title">Hiệu ứng theo tên mã (${VFX_NAMES.length})</b>
  <h3>Hệ</h3>
  <div class="btns">${['sig', ...VFX_ELEMENTS, 'common'].map(e => `<button type="button" data-el="${e}"${e === 'sig' ? ' class="sig"' : ''}>${EL_VI[e]}</button>`).join('')}</div>
  <h3>Bậc</h3>
  <div class="btns">${[0, 1, 2, 3].map(n => `<button type="button" data-tier="${n}">${n || 'Tất cả'}</button>`).join('')}</div>
  <h3>Giai đoạn</h3>
  <div class="btns">${['', ...VFX_PHASES, 'sig'].map(p => `<button type="button" data-phase="${p}">${p ? PHASE_VI[p] : 'Tất cả'}</button>`).join('')}</div>
  <h3>Tên mã</h3>
  <div class="btns names">${shown().map(n => { const s = vfxPremium(n); return `<button type="button" data-name="${n}" title="${vfxDescribe(n)}"${s ? ' class="sig"' : ''}>${s ? `${s.vi} · ` : ''}${n}${s ? ' · xịn' : ''}</button>`; }).join('')}</div>
  <div class="desc" id="desc"></div>
  <h3>Mức đồ họa</h3>
  <div class="btns">${QUALITIES.map(q => `<button type="button" data-q="${q}">${q}</button>`).join('')}</div>
  <h3>Xem</h3>
  <div class="btns">
    <button type="button" data-opt="repeat">Lặp lại</button>
    <button type="button" data-opt="chain">Chuỗi gồng → bay → trúng</button>
    <button type="button" data-opt="night">Đêm</button>
    <button type="button" data-opt="beats">Rung và khựng</button>
    <button type="button" data-opt="heavy">Trường hợp nặng</button>
  </div>`;
  sync();
}
panel.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.el) { el = d.el; if (el === 'sig') phase = ''; render(); }
  else if (d.tier !== undefined) { tier = +d.tier; render(); }
  else if (d.phase !== undefined) { phase = d.phase; if (el === 'common' || (el === 'sig' && phase !== 'sig' && phase)) el = 'hoa'; render(); }
  else if (d.name) play(d.name);
  else if (d.q) { Settings.set('quality', d.q); clearFx(); sync(); }
  else if (d.opt === 'repeat') { repeat = !repeat; sync(); }
  else if (d.opt === 'chain') { chainOn = !chainOn; sync(); }
  else if (d.opt === 'night') { night = !night; applySky(); sync(); }
  else if (d.opt === 'beats') { beatsOn = !beatsOn; sync(); }
  else if (d.opt === 'heavy') { if (heavy) stopHeavy(); else startHeavy(); sync(); }
});
function sync() {
  const q = Settings.get('quality');
  panel.querySelectorAll('[data-el]').forEach(b => b.classList.toggle('on', b.dataset.el === el));
  panel.querySelectorAll('[data-tier]').forEach(b => b.classList.toggle('on', +b.dataset.tier === tier));
  panel.querySelectorAll('[data-phase]').forEach(b => b.classList.toggle('on', b.dataset.phase === phase));
  panel.querySelectorAll('[data-name]').forEach(b => b.classList.toggle('on', b.dataset.name === current));
  panel.querySelectorAll('[data-q]').forEach(b => b.classList.toggle('on', b.dataset.q === q));
  const on = (k, v) => { const b = panel.querySelector(`[data-opt="${k}"]`); if (b) b.classList.toggle('on', v); };
  on('repeat', repeat); on('chain', chainOn); on('night', night); on('heavy', !!heavy); on('beats', beatsOn);
  const d = document.getElementById('desc');
  const sg = current && vfxPremium(current);
  if (d) d.textContent = heavy ? 'Nhiều hiệu ứng ngẫu nhiên cùng lúc ở 12 chỗ (mỗi giây 10 cái).' : current ? `${current}: ${vfxDescribe(current)}${sg ? ` Dùng cho: ${sg.use}.` : ''}` : 'Bấm một tên mã để xem.';
}
if (Q.get('hud') === '0') { panel.style.display = 'none'; document.getElementById('meter').style.display = 'none'; }

/* ── Sky, camera ────────────────────────────────────────────── */
function applySky() {
  const L = night ? SKY.night : SKY.day;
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
let cam = 'game';
function setCam() {
  engine.setCameraType('ortho');
  const target = new THREE.Vector3(0, 1, 0);
  engine.setView({ pos: target.clone().add(CAM_DIR), target });
  engine.setZoom(engine.baseZoom * (cam === 'wide' ? 0.5 : 1.25) * (+Q.get('zoom') || 1));
  engine.followSun(0, 0);
}

/* ── The game's beats, as a game would answer them: a camera shake and a hit-stop ── */
let beatsOn = Q.get('beats') !== '0', stopLeft = 0, shakeK = 0;
const beats = {
  onShake: s => { if (beatsOn) shakeK = Math.max(shakeK, s); },
  onHitStop: sec => { if (beatsOn) stopLeft = Math.max(stopLeft, sec); },
};
function shakeStep(dt) {
  shakeK = Math.max(0, shakeK - dt * 2.6);
  const a = shakeK * shakeK * 0.32;
  engine.scene.position.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a * 0.6, (Math.random() - 0.5) * a);
}

/* ── Frame: the page's one loop runs the frame hooks; the effects step in one ── */
const meter = { fx: [], frame: [], calls: [], last: 0 };
let fxMsThisFrame = 0, t = 0;
onFrame('vfx-lab', (dt0) => {
  const dt = Math.min(0.05, dt0 || 1 / 60);
  t += dt;
  if (heavy) heavyTick(dt);
  else if (repeat && current) { again += dt; if (again > (chainOn ? 2.6 : 1.9)) { again = 0; play(current); } }
  for (let i = later.length - 1; i >= 0; i--) { later[i].at -= dt; if (later[i].at <= 0) { const f = later.splice(i, 1)[0]; f.fn(); } }
  shakeStep(dt);
  if (stopLeft > 0) { stopLeft -= dt; fxMsThisFrame = vfxCost(); return; } // hit-stop: the effects and the beasts hold
  if (brawl) {
    const b0 = performance.now();
    brawl.ring.step(dt); brawl.fx.update(dt);
    for (const a of brawl.all) AnimalAI.pose(a, dt, t);
    brawl.fx.apply();
    brawl.ms.push(performance.now() - b0); if (brawl.ms.length > 600) brawl.ms.shift();
  } else for (const a of [caster, target, ...others]) if (a) { a.vel = 0; a.state = 'called'; AnimalAI.pose(a, dt, t); }
  tickLuxe(t, night ? 1 : 0);
  const t0 = performance.now();
  updateFx(dt);
  fxMsThisFrame = performance.now() - t0 + vfxCost(); // stepping every effect + starting the new ones (vfx-play)
});
let shown60 = 0, paused = false, simNow = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (paused) { engine.render(); return; }
  simNow = now;
  const f0 = performance.now();
  runFrameHooks(now);
  engine.render();
  const ms = performance.now() - f0;
  push(meter.fx, fxMsThisFrame); push(meter.frame, ms); push(meter.calls, engine.drawStats().calls);
  if (++shown60 % 15 === 0) showMeter();
}
const push = (a, v) => { a.push(v); if (a.length > 120) a.shift(); };
const avg = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0; };
function piecesNow() { const p = vfxStats().pieces; return Object.values(p).reduce((s, v) => s + v, 0); }
function showMeter() {
  const el2 = document.getElementById('meter'), s = vfxStats();
  el2.innerHTML = `<b>Đo (2 giây gần nhất)</b><br>
    Lệnh vẽ: <b>${meter.calls[meter.calls.length - 1] || 0}</b> (cao nhất ${Math.max(0, ...meter.calls)})<br>
    Hiệu ứng: <b>${avg(meter.fx).toFixed(3)} ms</b>/khung (p95 ${pct(meter.fx, 0.95).toFixed(3)})<br>
    Cả khung: ${avg(meter.frame).toFixed(2)} ms<br>
    Đang chạy: ${s.live} hiệu ứng · ${piecesNow()} mảnh<br>
    Mức: ${Settings.get('quality')} · ${engine.backend === 'webgpu' ? 'WebGPU' : 'WebGL'}`;
}

/** Measure `sec` seconds from now (the heavy case: __vfx.heavy(true) first). */
function measure(sec = 5) {
  return new Promise(res => {
    const fx = [], fr = [], calls = [];
    let live = 0, pieces = 0;
    const off = onFrame('vfx-lab-measure', () => { /* after the effects hook: read last frame's numbers */
      fx.push(fxMsThisFrame); fr.push(meter.frame[meter.frame.length - 1] || 0); calls.push(meter.calls[meter.calls.length - 1] || 0);
      live = Math.max(live, vfxStats().live); pieces = Math.max(pieces, piecesNow());
    }, { order: 10 });
    setTimeout(() => {
      off();
      const r = n => +n.toFixed(3);
      res({ quality: Settings.get('quality'), frames: fx.length, fxAvg: r(avg(fx)), fxP95: r(pct(fx, 0.95)), fxMax: r(Math.max(0, ...fx)), frameAvg: r(avg(fr)), calls: Math.round(avg(calls)), maxCalls: Math.max(0, ...calls), live, pieces, backend: engine.backend });
    }, sec * 1000);
  });
}

applySky();
setCam();
render();
window.__vfx = {
  ready: false, names: VFX_NAMES,
  play: name => { repeat = false; play(name); },
  chain: (e, tr) => { chainOn = true; play(`${e}.cast.${tr}`); },
  heavy: (on, perSec) => { if (on) startHeavy(perSec || 10); else stopHeavy(); sync(); },
  quality: q => { Settings.set('quality', q); clearFx(); sync(); },
  brawlMs: () => (brawl ? { n: brawl.ms.length, mean: +avg(brawl.ms).toFixed(3), p95: +pct(brawl.ms, 0.95).toFixed(3), sigs: brawl.ring.stats() } : null),
  measure, stats: vfxStats, clear: () => clearFx(),
  /** Play `name` (or a chain 'hoa.chain.3') from a clean stage and step `sec` s at 60 fps, paused, then draw: a picture at that moment. */
  shoot(name, sec = 0.3) {
    paused = true; repeat = false; clearFx(); later.length = 0; stopLeft = 0; shakeK = 0;
    const c = /^(\w+)\.chain\.(\d)$/.exec(name);
    if (c) { chainOn = true; chain(c[1], +c[2]); current = `${c[1]}.cast.${c[2]}`; } else { chainOn = false; current = name; playVfx(name, optsFor(name)); }
    sync();
    for (let i = 0, n = Math.round(sec * 60); i < n; i++) runFrameHooks(simNow += 1000 / 60);
    engine.render();
    return { calls: engine.drawStats().calls, ...vfxStats() };
  },
  resume() { paused = false; },
  /** Milliseconds to start each name (`reps` times each, the pools cleared between names): the cost of a start. */
  bench(reps = 20) {
    const out = [];
    for (const n of VFX_NAMES) {
      clearFx();
      const t0 = performance.now();
      for (let i = 0; i < reps; i++) playVfx(n, optsFor(n));
      out.push([n, +((performance.now() - t0) / reps).toFixed(3)]);
    }
    clearFx();
    return out.sort((a, b) => b[1] - a[1]);
  },
};
warmFx();
preloadVfx().then(() => {
  window.__vfx.ready = true;
  if (Q.get('heavy') === '1') startHeavy(); else if (current) play(current);
  requestAnimationFrame(frame);
}, e => { console.error(e); requestAnimationFrame(frame); });
