/**
 * /skill-lab.html (dev only, not linked from the game): the 3D approach to a skill on one page. A small duel board, two real beasts,
 * and each demo skill the NEW way: a 2D cut-in flash of the painting, the attacker's own model performing the move (the duel's
 * MOVES), soft per-element effects (sprites, ribbons, bolts, decals, one temporary light), and an impact with hit-stop, camera
 * punch and a damage number. "Cũ / Old" plays what the game does now (the score's moves + the skill-fx recipe).
 *   ?skill=kim_o&q=high|medium|low&old=1&loop=1&hud=0     window.__lab: play(id), step(frames), pause(on), state()
 */
import '../engine/look.js';
import './skill-lab.css';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { beastCard, rarityOf } from '@shared/duel/cards';
import { buildLibrary } from '@shared/skill-lib';
import { createEngine, createGameEngine } from '../engine/engine.js';
import { gpuWanted, pageGpuFacts } from '../engine/renderer-choice.js';
import { kit } from '../engine/kit.js';
import { LOOK } from '../game/ambience.js';
import { setEngine, setWorld } from '../game/state.js';
import { World } from '../game/world.js';
import { updateFx, clearFx } from '../game/fx.js';
import { playSkillFx } from '../game/skill-fx/index.js';
import { makeBeast } from '../game/duel/beast.js';
import { MOVES } from '../game/duel/moves.js';
import { scoreOf } from '../game/duel/act.js';
import { Sound } from '../audio/sound.js';
import '../game/builders.js';
import '../game/content.js';
import '../game/species.js';
import '../game/species-voxel.js';
import '../game/species-extra.js';
import '../game/species-redbook.js';
import '../game/species-spirit.js';
import '../game/species-wild.js';
import { VFX } from '../game/skill-show/vfx.js';
import { spriteBytes } from '../game/skill-show/sprites.js';
import { cutIn, stopCutIn, screenFlash, seekCutIn, skipCutIn } from '../game/skill-show/cutin.js';
import { cutKind, layoutOf } from '../game/skill-show/cut-rules.js';
import { entries, showOf, ELEMENTS, TIERS } from '../game/skill-show/library.js';
const FOE_X = 3.4;
import viDuel from '@shared/i18n/vi/duel.json';
import enDuel from '@shared/i18n/en/duel.json';

const Q = new URLSearchParams(location.search);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const $ = id => document.getElementById(id);
const REST = { x: 0, y: 0, z: 0, h: 0, spin: 0, tilt: 0, roll: 0, sx: 1, sy: 1, s: 1, head: 0, paw: 0, wing: 0, run: 0 };

const TXT = {
  vi: {
    title: 'Phòng thử chiêu 3D', cstyle: ['Cảnh chiêu: Đầy đủ', 'Ngắn', 'Tắt'], cfirst: ['Lần đầu', 'Đã thấy'], tabs: ['Linh Thú', 'Thần Thú', 'Đòn thường'], all: 'Tất cả', search: 'Tìm chiêu…', tpl: 'Mẫu', big: ['Bình thường', 'Lượt lớn'], basicName: 'Đòn thường', hits: 'chiêu', replay: 'Chơi lại', q: ['Cao', 'Vừa', 'Thấp'], mode: ['Mới', 'Cũ'],
    note: 'Mới: cut-in 2D, thú 3D ra chiêu, hiệu ứng mềm theo hệ, va chạm có khựng và rung máy. Cũ: chiêu đang chạy trong game (động tác + thư viện hiệu ứng khối). Cao: đủ. Vừa: ít hạt, không đèn, không vết đất. Thấp: cut-in + số.',
  },
  en: {
    title: 'Skill lab 3D', cstyle: ['Skill scene: Full', 'Short', 'Off'], cfirst: ['First use', 'Seen'], tabs: ['Linh Thú', 'Divine beast', 'Basic hit'], all: 'All', search: 'Search skills…', tpl: 'Template', big: ['Normal', 'Big turn'], basicName: 'Basic hit', hits: 'skills', replay: 'Replay', q: ['High', 'Medium', 'Low'], mode: ['New', 'Old'],
    note: 'New: 2D cut-in, the 3D beast performs the move, soft per-element effects, impact with hit-stop and camera punch. Old: what the game plays now (moves + blocky effects). High: all. Medium: fewer particles, no light or ground marks. Low: cut-in + number.',
  },
};
let lang = Q.get('lang') === 'en' ? 'en' : 'vi';
let quality = ['high', 'medium', 'low'].includes(Q.get('q')) ? Q.get('q') : 'high';
let mode = Q.get('old') === '1' ? 'old' : 'new';
const LIB = entries().map(e => ({ ...e, name: { vi: e.key ? viDuel[e.key.replace('duel.', '')] : TXT.vi.basicName, en: e.key ? enDuel[e.key.replace('duel.', '')] : TXT.en.basicName } }));
for (const e of LIB) if (e.type === 'divine') e.name = { vi: viDuel[`combo_${e.el}_shout`], en: enDuel[`combo_${e.el}_shout`] };
const entryById = Object.fromEntries(LIB.map(e => [e.id, e]));
let current = entryById[Q.get('skill')] ? Q.get('skill') : 'kim_o';
let cutSetting = ['full', 'short', 'off'].includes(Q.get('cs')) ? Q.get('cs') : 'full';
let cutFirst = Q.get('rep') !== '1';
let bigTurn = Q.get('big') === '1';
let tab = ['skill', 'divine', 'basic'].includes(Q.get('tab')) ? Q.get('tab') : 'skill';
const filt = { el: Q.get('el') || '', tier: Q.get('tier') || '', tpl: Q.get('tpl') || '', q: '' };
let loopOn = Q.get('loop') === '1';
if (Q.get('hud') === '0') document.body.classList.add('nohud');

/* ── engine, board ────────────────────────────────────────── */
const stage = $('stage');
let engine = null;
try {
  const want = gpuWanted(pageGpuFacts()).want;
  engine = want ? await createGameEngine(stage) : createEngine(stage);
  if (!engine && want) engine = createEngine(stage);
} catch (e) { console.error(e); try { engine = createEngine(stage); } catch (e2) { console.error(e2); } }
if (!engine) { document.body.textContent = 'WebGL?'; throw new Error('no WebGL'); }

const world = new World('skill-lab');
const WOOD = 0x6e4a30, CREAM = 0x9a7c58, RIM = 0x4a3320;
const slab = (w, h, d, col, x, y, z) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), kit.mat(col));
  m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = false;
  world.staticRoot.add(m); return m;
};
const MX = FOE_X / 2, BW = FOE_X + 4.6, BD = 4.6;
slab(BW, 0.5, BD, WOOD, MX, -0.25, 0);
slab(BW - 0.9, 0.04, BD - 0.9, CREAM, MX, 0.01, 0);
for (const s of [-1, 1]) {
  slab(BW + 0.4, 0.34, 0.3, RIM, MX, -0.08, s * (BD / 2 + 0.05));
  slab(0.3, 0.34, BD + 0.4, RIM, MX + s * (BW / 2 + 0.05), -0.08, 0);
}
slab(0.07, 0.045, BD - 1.1, 0xb89a6c, MX, 0.012, 0);
const under = new THREE.Mesh(new THREE.CircleGeometry(22, 40), new THREE.MeshBasicMaterial({ color: 0x151a2c }));
under.rotation.x = -Math.PI / 2; under.position.y = -0.7; world.staticRoot.add(under);
world.mount(engine.scene);
setEngine(engine); setWorld(world);
engine.controls.enabled = false;
engine.setCameraType('perspective');
const cam = engine.camera;
cam.near = 0.1; cam.far = 120; cam.fov = 36; cam.updateProjectionMatrix();
const NIGHT = { sky: 0x1c2240, sun: 0xffe2bd, sunI: 0.62, hemiSky: 0xb8c0e8, hemiGround: 0x6a5a58, hemiI: 0.58 };
const L = NIGHT;
engine.scene.background.setHex(L.sky);
if (engine.scene.fog) { engine.scene.fog.color.setHex(L.sky); engine.scene.fog.near = 40; engine.scene.fog.far = 90; }
engine.sun.color.setHex(L.sun); engine.hemi.color.setHex(L.hemiSky); engine.hemi.groundColor.setHex(L.hemiGround);
engine.sunOffset.set(-10, 24, 12); engine.followSun(MX, 0);
void LOOK;
const SUN_I = L.sunI, HEMI_I = L.hemiI;
let dimK = 0, dimTo = 0;
const setLights = () => { engine.sun.intensity = SUN_I * (1 - dimK * 0.55); engine.hemi.intensity = HEMI_I * (1 - dimK * 0.5); };
setLights();

const V = new VFX(engine.scene, cam);
V.setQuality(quality);

/* ── beasts ───────────────────────────────────────────────── */
const beasts = new Map();
function beastOf(id, facing) {
  let b = beasts.get(id);
  if (!b) {
    b = makeBeast(id, { size: 1.5 });
    b.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    if (gameData.spirits.species[id]) { try { b.dress(); b.glow = id !== 'ky_lan'; } catch (e) { console.error(e); } }
    beasts.set(id, b);
  }
  b.facing = facing;
  return b;
}
let A = null, F = null;
function stand(skill) {
  for (const b of [A, F]) if (b && b.root.parent) b.root.parent.remove(b.root);
  A = beastOf(skill.beast, 0);
  F = beastOf(skill.beast === 'ky_lan' ? 'bach_ho' : 'ky_lan', Math.PI);
  for (const b of [A, F]) { Object.assign(b.m, REST); b.paint(null); if (!b.root.parent) world.dynamicRoot.add(b.root); }
  F.m.x = FOE_X; F.m.h = Math.PI;
  A.m.h = 0;
}

/* ── camera rig ───────────────────────────────────────────── */
const rig = { dist: 14, yaw: -0.5, pitch: 0.4, cx: MX, cy: 0.9, push: 0, pushV: 0, roll: 0, rollV: 0, punch: 0, punchV: 0, shake: 0, focus: 0, focusTo: 0, wide: 0, wideTo: 0, t: 0 };
const _p = new THREE.Vector3();
function dockHeight() { return $('dock').offsetHeight + 8; }
function fitCamera() {
  const w = stage.clientWidth || innerWidth, h = stage.clientHeight || innerHeight;
  const aspect = w / h, dock = dockHeight(), top = 44;
  rig.yaw = -lerp(0.42, 0.85, clamp((1.25 - aspect) / 0.85, 0, 1));
  rig.pitch = lerp(0.36, 0.5, clamp((1.25 - aspect) / 0.85, 0, 1));
  cam.aspect = aspect;
  cam.clearViewOffset();
  const shift = (dock - top) / 2;
  const free = Math.max(120, h - dock - top);
  // the smallest distance at which the board's action (both beasts, their size and the blast above) is inside the free area
  const pts = [[-1.1, 0, -1.1], [-1.1, 2.6, 0], [FOE_X + 1.2, 0, 1.1], [FOE_X + 1.2, 2.8, 0], [MX, 3.6, 0], [MX, 0, 1.4]];
  for (let d = 5; d < 60; d += 0.4) {
    rig.dist = d; place(0);
    let ok = true;
    for (const [x, y, z] of pts) {
      _p.set(x, y, z).project(cam);
      const sx = (_p.x * 0.5 + 0.5) * w, sy = (1 - (_p.y * 0.5 + 0.5)) * h;
      if (sx < 8 || sx > w - 8 || sy < top + 4 || sy > h - dock + 14) ok = false;
    }
    if (ok) break;
  }
  void free;
  rig.baseDist = rig.dist;
  cam.setViewOffset(w, h, 0, shift, w, h);
  cam.updateProjectionMatrix();
}
function place(dt) {
  const r = rig;
  if (dt > 0) {
    const k = 120, c = 13;
    r.pushV += (-k * r.push - c * r.pushV) * dt; r.push += r.pushV * dt;
    r.rollV += (-k * 0.7 * r.roll - c * 0.8 * r.rollV) * dt; r.roll += r.rollV * dt;
    r.punchV += (-190 * r.punch - 15 * r.punchV) * dt; r.punch += r.punchV * dt;
    r.shake *= Math.exp(-dt * 8.5);
    r.t += dt;
    r.focus += (r.focusTo - r.focus) * Math.min(1, dt * 5);
    r.wide += (r.wideTo - r.wide) * Math.min(1, dt * 2.5);
  }
  const d = r.dist * (1 + r.push + r.punch + r.wide * 0.12);
  const cx = r.cx + r.focus, cy = r.cy;
  const cp = Math.cos(r.pitch), sp = Math.sin(r.pitch);
  const sh = r.shake;
  cam.position.set(cx + Math.sin(r.yaw) * cp * d + Math.sin(r.t * 71) * sh, cy + sp * d + Math.cos(r.t * 63) * sh, Math.cos(r.yaw) * cp * d + Math.sin(r.t * 57 + 1) * sh);
  cam.lookAt(cx + Math.sin(r.t * 47) * sh * 0.5, cy, 0);
  if (r.roll) cam.rotateZ(r.roll);
}
const kick = (shake, punch, roll, focus) => {
  rig.shake = Math.max(rig.shake, shake);
  rig.punchV += -punch * 22;
  rig.rollV += roll * 14;
  if (focus != null) rig.focusTo = focus;
};

/* ── damage numbers ───────────────────────────────────────── */
const numbersEl = $('numbers');
const nums = [];
function number(dmg, tier, colour, at) {
  const feel = gameData.duelFeel, big = tier === 'big', size = feel.number.size[tier === 'hit' ? 'hit' : big ? 'big' : 'skill'];
  _p.set(at.x, at.y, at.z).project(cam);
  const r = stage.getBoundingClientRect();
  const x = (_p.x * 0.5 + 0.5) * r.width + r.left, y = (1 - (_p.y * 0.5 + 0.5)) * r.height + r.top;
  const el = document.createElement('div');
  el.className = 'num' + (big ? ' big' : '');
  el.style.setProperty('--c', colour);
  el.style.left = x + 'px'; el.style.top = y + 'px';
  el.style.fontSize = (44 * size) + 'px';
  el.innerHTML = `-<i>${dmg}</i>`;
  numbersEl.append(el);
  const a = el.animate([
    { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-80%) scale(1.45) rotate(-4deg)', opacity: 1, offset: 0.16 },
    { transform: 'translate(-50%,-90%) scale(1) rotate(2deg)', opacity: 1, offset: 0.3 }, { transform: 'translate(-50%,-150%) scale(1)', opacity: 1, offset: 0.78 },
    { transform: 'translate(-50%,-190%) scale(.9)', opacity: 0 },
  ], { duration: 1100, easing: 'ease-out', fill: 'both' });
  nums.push({ a, el, t0: time });
  a.onfinish = () => { el.remove(); const i = nums.findIndex(n => n.el === el); if (i >= 0) nums.splice(i, 1); };
}

/* ── the show (new) ───────────────────────────────────────── */
let time = 0; // page-sim clock (s), moves while not paused
let show = null, stopLeft = 0, slow = 0, slowT = 0, foeClip = null, whiteLeft = 0;
const loops = [];
let skyK = 0, skyCol = 0; const SKY0 = new THREE.Color(L.sky), _sky = new THREE.Color(), _sky2 = new THREE.Color();
let speedK = Q.get('speed') === '2' ? 2 : 1;
const ctx = { get A() { return A; }, get F() { return F.root.position; }, loop(ms, fn) { loops.push({ t0: show.t, t1: show.t + ms, fn }); } };
const caster = () => ({
  beast: A, home: { x: 0, z: 0 }, face: 0, x: 1, z: 0, small: 1, rigged: false,
  spot(name) {
    if (Array.isArray(name)) return { x: FOE_X * (+name[0] || 0), y: +name[2] || 0, z: +name[1] || 0 };
    switch (name) {
      case 'me': case 'home': return { x: 0, y: 0, z: 0 };
      case 'behind': return { x: FOE_X + 0.95, y: 0, z: 0 };
      case 'over': return { x: FOE_X, y: 2, z: 0 };
      case 'mid': return { x: FOE_X / 2, y: 0, z: 0 };
      case 'on': case 'foe': return { x: FOE_X, y: 0, z: 0 };
      default: return { x: FOE_X * 0.72, y: 0, z: 0 };
    }
  },
});
const foeCtx = () => ({ beast: F, home: { x: FOE_X, z: 0 }, face: Math.PI, x: -1, z: 0, small: 1, spot() { return { x: FOE_X, y: 0, z: 0 }; } });
const snd = name => { try { Sound.play(name); } catch (_) { /* silent */ } };

function startShow(skill) {
  stopAll();
  stand(skill);
  const S = skill;
  show = { S, t: 0, fxI: 0, hitI: 0, shakeI: 0, old: false, cutDone: false, end: S.end };
  const quiet = quality === 'low';
  show.quiet = quiet;
  const kind = cutKind({ tier: S.entry.tier, divine: S.entry.type === 'divine', setting: cutSetting, seenInMatch: !cutFirst, bigTurn });
  const co = { kind, quality, side: 'L', speed: speedK, layout: layoutOf(S.id, S.el), at: 0.3 };
  show.cutTotal = show.cutLeft = S.entry.type === 'basic' ? 0 : cutIn({ id: S.beast, colour: S.colour, name: S.name[lang] }, co);
  show.freeze = kind === 'pop' || S.entry.type === 'basic' ? 1 : 0.1; // the board holds almost still behind the band
  show.cutStart = time;
  dimTo = S.summon ? 1 : 0.7;
  rig.wideTo = S.wide ? 1 : 0;
  rig.focusTo = (S.aim ? S.aim.x : 0.5) * 0.35;
  if (!quiet) rig.pushV += -0.1 * 14; // a slow push in under the cut-in
  snd(`skill_${S.el}_cast`);
  markButtons();
}
function runFx(S, spec) {
  const f = spec[1];
  if (typeof f === 'function') f(V, ctx, spec[2] || {});
}
function land(h, S) {
  const feel = gameData.duelFeel, tier = h.tier, power = h.power || 1;
  stopLeft = (feel.stop[tier] || 60) * (tier === 'big' ? 1.1 : 1) / 1000;
  if (tier !== 'hit') { slow = 0.34; slowT = 0.26; }
  const lowQ = quality === 'low';
  const sh = feel.shake[tier] * 1.7 * power;
  if (lowQ) kick(sh * 0.4, 0, 0);
  else kick(sh, tier === 'hit' ? 0.012 : tier === 'skill' ? 0.045 * power : 0.1, (Math.random() < 0.5 ? -1 : 1) * (tier === 'hit' ? 0.012 : tier === 'skill' ? 0.028 : 0.05) * (lowQ ? 0 : 1), null);
  foeClip = { t: 0, kind: h.move || 'flinch', dur: h.move === 'thrown' ? 0.85 : 0.46, far: h.move === 'thrown' ? 0.7 : 0.4 };
  F.paint('white'); whiteLeft = 0.09;
  const top = (F.height || 1.4) + 0.5;
  number(h.dmg, tier, S.colour, { x: FOE_X, y: top, z: 0 });
  if (tier === 'big') screenFlash('#fff2d0', 0.7, 380);
  else if (tier === 'skill' && !lowQ) screenFlash(S.colour, 0.22, 200);
  snd(`skill_${S.el}_impact`); snd(tier === 'hit' ? 'duel_hit' : 'heavy_thud');
}
function driveBeast(S, ms) {
  Object.assign(A.m, REST);
  const c = caster();
  for (const b of S.moves) {
    if (ms < b.at) continue;
    const k = b.p.ms > 0 ? clamp((ms - b.at) / b.p.ms, 0, 1) : 1;
    try { MOVES[b.what](A.m, k, b.p, c); } catch (e) { if (!b.bad) { b.bad = true; console.error(e); } }
  }
}
function stepShow(dt) {
  const S = show.S;
  dt *= speedK;
  if (show.cutLeft > 0) { show.cutLeft -= dt * 1000; dt *= show.freeze; }
  show.t += dt * 1000;
  const ms = show.t;
  driveBeast(S, ms);
  while (show.fxI < S.fx.length && S.fx[show.fxI][0] <= ms) { if (!show.quiet) runFx(S, S.fx[show.fxI]); show.fxI++; }
  while (show.hitI < S.hits.length && S.hits[show.hitI].at <= ms) land(S.hits[show.hitI++], S);
  while (S.shakeAt && show.shakeI < S.shakeAt.length && S.shakeAt[show.shakeI].at <= ms) { kick(S.shakeAt[show.shakeI].amt, 0.03, 0); show.shakeI++; }
  for (let i = loops.length - 1; i >= 0; i--) {
    const l = loops[i];
    if (ms > l.t1) { loops.splice(i, 1); continue; }
    if (ms >= l.t0 && !show.quiet) l.fn(dt);
  }
  if (ms > S.end - 250) dimTo = 0;
  if (ms >= S.end) finish();
}
function finish() {
  show = null; dimTo = 0; rig.focusTo = 0; rig.wideTo = 0;
  Object.assign(A.m, REST);
  markButtons();
  if (loopOn) setTimeout(() => { if (!show) play(current); }, 700);
}
function stopAll() {
  show = null; loops.length = 0; stopLeft = 0; slow = 0; foeClip = null; whiteLeft = 0;
  V.clear(); clearFx(); stopCutIn();
  for (const n of nums) n.el.remove();
  nums.length = 0;
  if (F) F.paint(null);
  if (A) { Object.assign(A.m, REST); A.paint(null); }
  dimTo = 0; rig.focusTo = 0; rig.wideTo = 0;
  oldShow = null;
}

/* ── the old way: what the game plays now ─────────────────── */
let oldShow = null, skillLib = null;
function realFx(id) {
  const c = gameData.creatures[id];
  if (!c || !c.base) return null;
  skillLib = skillLib || buildLibrary(gameData.skills, gameData.arena).byId;
  const ids = [c.kit && c.kit.ult, ...((c.kit && c.kit.skills) || [])];
  const sk = ids.map(sid => (sid ? skillLib[sid] : null)).find(s => s && s.vfx);
  if (!sk) return null;
  const rarity = rarityOf(gameData, id);
  return { recipe: sk.vfx, element: c.element || 'tho', tier: sk.tier || (rarity === 'legendary' ? 3 : 2) };
}
function startOld(skill) {
  stopAll();
  stand(skill);
  const card = beastCard(gameData, skill.beast), score = scoreOf(card);
  const moves = (score.beats || []).map((b, i) => ({ at: b[0] || 0, what: b[1], p: b[2] || {}, i }))
    .filter(b => MOVES[b.what] && (!b.p.who || b.p.who === 'me')).sort((a, b) => a.at - b.at || a.i - b.i);
  let end = score.ms || 800;
  for (const b of score.beats || []) end = Math.max(end, (b[0] || 0) + ((b[2] && b[2].ms) || 0));
  oldShow = { t: 0, moves, end: Math.max(600, end) + 300 };
  show = { S: skill, old: true, t: 0, end: oldShow.end };
  const fx = realFx(skill.beast);
  if (fx) {
    const o = {
      recipe: fx.recipe, element: fx.element, tier: fx.tier, from: { x: 0, y: 0.35, z: 0 }, to: { x: FOE_X, y: 0.4, z: 0 }, r: 1.3,
      onHit() { foeClip = { t: 0, kind: 'flinch', dur: 0.46, far: 0.4 }; },
    };
    if (fx.recipe === 'dash' || fx.recipe === 'surf') { o.follow = A.root; o.sec = fx.recipe === 'dash' ? 0.9 : 1.2; }
    else if (fx.recipe === 'orbit') { o.follow = A.root; o.sec = 2.2; }
    else if (['snare', 'zone', 'tornado', 'wall'].includes(fx.recipe)) o.sec = 2;
    try { playSkillFx(o); } catch (e) { console.error(e); }
  }
  markButtons();
}
function stepOld(dt) {
  show.t += dt * 1000;
  Object.assign(A.m, REST);
  const c = caster();
  for (const b of oldShow.moves) {
    if (show.t < b.at) continue;
    const k = b.p.ms > 0 ? clamp((show.t - b.at) / b.p.ms, 0, 1) : 1;
    try { MOVES[b.what](A.m, k, b.p, c); } catch (e) { if (!b.bad) { b.bad = true; console.error(e); } }
  }
  if (show.t >= show.end) { show = null; oldShow = null; Object.assign(A.m, REST); markButtons(); if (loopOn) setTimeout(() => { if (!show) play(current); }, 700); }
}

function specOf(id) {
  const e = entryById[id], S = showOf(e, { small: 1 });
  S.beast = e.beast; S.name = e.name; S.entry = e;
  return S;
}
function play(id) {
  current = id;
  const S = specOf(id);
  if (mode === 'old') startOld(S); else startShow(S);
}

/* ── frame ────────────────────────────────────────────────── */
let paused = false;
function simulate(dtReal) {
  time += dtReal;
  // hit-stop: everything holds still (the camera keeps shaking)
  let dt = dtReal;
  if (stopLeft > 0) { stopLeft -= dtReal; dt = 0; }
  else if (slowT > 0) { slowT -= dtReal; dt = dtReal * lerp(1, slow, clamp(slowT / 0.26, 0, 1)); }
  if (whiteLeft > 0 && dt > 0) { whiteLeft -= dt; if (whiteLeft <= 0) F.paint(null); }
  if (show) { if (show.old) stepOld(dt); else stepShow(dt); }
  if (foeClip) {
    foeClip.t += dt;
    const k = clamp(foeClip.t / foeClip.dur, 0, 1);
    Object.assign(F.m, REST, { x: FOE_X, h: Math.PI });
    try { MOVES[foeClip.kind](F.m, k, { far: foeClip.far, high: 0.9, turns: 0.5 }, foeCtx()); } catch (e) { console.error(e); }
    if (k >= 1) foeClip = null;
  } else if (F) Object.assign(F.m, REST, { x: FOE_X, h: Math.PI });
  if (A) A.update(dt);
  if (F) F.update(dt);
  updateFx(dt);
  V.update(dt);
  dimK += (dimTo - dimK) * Math.min(1, dtReal * 6);
  const SK = show && !show.old && show.S.sky;
  if (SK) skyCol = SK.col;
  skyK += ((SK && show.t >= SK.at && show.t < SK.at + SK.back ? 1 : 0) - skyK) * Math.min(1, dtReal * 4);
  _sky.copy(SKY0).lerp(_sky2.setHex(skyCol || L.sky), skyK);
  engine.scene.background.copy(_sky); if (engine.scene.fog) engine.scene.fog.color.copy(_sky);
  setLights();
  place(dtReal);
}
let last = performance.now(), frames = 0, acc = 0, fps = 0, worst = 0, cpuSum = 0, cpuMax = 0, cpu = 0, cpuTop = 0;
const samples = [];
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.max(0, (now - last) / 1000);
  last = now;
  frames++; acc += real; worst = Math.max(worst, real);
  const c0 = performance.now();
  if (!paused) simulate(Math.min(0.05, real));
  engine.render();
  const spent = performance.now() - c0;
  cpuSum += spent; cpuMax = Math.max(cpuMax, spent);
  if (acc >= 0.5) {
    fps = frames / acc; samples.push(fps); cpu = cpuSum / frames; cpuTop = cpuMax; cpuSum = 0; cpuMax = 0;
    const st = engine.drawStats();
    $('read').textContent = `${fps.toFixed(0)} fps · ${(1000 / Math.max(1e-3, fps)).toFixed(0)} ms · max ${(worst * 1000).toFixed(0)} ms · cpu ${cpu.toFixed(1)}/${cpuTop.toFixed(0)} ms\n${st.calls} draws · ${(st.triangles / 1000).toFixed(1)}k tris · fx ${V.drawn()}\nsprites ${(spriteBytes() / 1048576).toFixed(2)} MB`;
    frames = 0; acc = 0; worst = 0;
  }
}

/* ── ui ───────────────────────────────────────────────────── */
function seg(el, labels, on, pick) {
  el.textContent = '';
  labels.forEach((t, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = t; b.className = on === i ? 'on' : '';
    b.addEventListener('click', () => pick(i));
    el.append(b);
  });
}
const TPLS = ['dive', 'charge', 'slash', 'breath', 'stomp', 'whip', 'wave', 'beam', 'powerup', 'summon'];
const tplName = id => gameData.skillLooks.templates[id][lang];
function visible() {
  return LIB.filter(e => (tab === 'skill' ? e.type === 'skill' : tab === 'divine' ? e.type === 'divine' : e.type === 'basic')
    && (!filt.el || e.el === filt.el) && (!filt.tier || e.tier === filt.tier) && (!filt.tpl || e.template === filt.tpl)
    && (!filt.q || `${e.name.vi} ${e.name.en} ${e.id}`.toLowerCase().includes(filt.q.toLowerCase())));
}
function options(sel, first, items, val, label) {
  sel.textContent = '';
  for (const [v, t] of [['', first], ...items.map(i => [i, label(i)])]) { const o = document.createElement('option'); o.value = v; o.textContent = t; o.selected = v === val; sel.append(o); }
}
function buildUi() {
  const T = TXT[lang];
  $('title').textContent = T.title;
  $('replay').textContent = '▶ ' + T.replay;
  $('note').textContent = T.note;
  $('lang').textContent = lang.toUpperCase();
  seg($('qual'), T.q, ['high', 'medium', 'low'].indexOf(quality), i => { quality = ['high', 'medium', 'low'][i]; V.setQuality(quality); buildUi(); play(current); });
  seg($('cstyle'), T.cstyle, ['full', 'short', 'off'].indexOf(cutSetting), i => { cutSetting = ['full', 'short', 'off'][i]; buildUi(); play(current); });
  seg($('cfirst'), T.cfirst, cutFirst ? 0 : 1, i => { cutFirst = !i; buildUi(); play(current); });
  seg($('big'), T.big, bigTurn ? 1 : 0, i => { bigTurn = !!i; buildUi(); play(current); });
  seg($('speed'), ['×1', '×2'], speedK - 1, i => { speedK = i + 1; buildUi(); play(current); });
  seg($('mode'), T.mode, mode === 'new' ? 0 : 1, i => { mode = i ? 'old' : 'new'; buildUi(); play(current); });
  seg($('tabs'), T.tabs, ['skill', 'divine', 'basic'].indexOf(tab), i => { tab = ['skill', 'divine', 'basic'][i]; buildUi(); const v = visible()[0]; if (v) play(v.id); });
  const hasF = tab === 'skill';
  $('filters').hidden = !hasF;
  options($('fEl'), T.all, ELEMENTS, filt.el, e => gameData.skillLooks.elements[e].key);
  options($('fTier'), T.all, TIERS, filt.tier, t => t);
  options($('fTpl'), T.all, TPLS, filt.tpl, tplName);
  $('fQ').placeholder = T.search;
  const box = $('skills');
  box.textContent = '';
  const list = visible();
  $('count').textContent = `${list.length} ${T.hits}`;
  for (const S of list) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.id = S.id; b.style.setProperty('--c', S.colour);
    const kindText = S.type === 'skill' ? `${gameData.skillLooks.elements[S.el].key} · ${tplName(S.template)} · ${S.tier}` : S.type === 'divine' ? gameData.skillLooks.elements[S.el].key : tplName('basic') + ' · ' + gameData.skillLooks.elements[S.el].key;
    b.innerHTML = `${(S.name[lang] || '').replace(/!$/, '')}<small>${kindText}</small>`;
    b.addEventListener('click', () => play(S.id));
    box.append(b);
  }
  markButtons();
}
for (const [id, k] of [['fEl', 'el'], ['fTier', 'tier'], ['fTpl', 'tpl']]) $(id).addEventListener('change', e => { filt[k] = e.target.value; buildUi(); });
$('fQ').addEventListener('input', e => { filt.q = e.target.value; buildUi(); $('fQ').focus(); });
function markButtons() { for (const b of $('skills').children) b.classList.toggle('on', b.dataset.id === current); }
$('cutin2').addEventListener('pointerdown', () => { skipCutIn(); if (show) show.cutLeft = Math.min(show.cutLeft, 120); });
$('replay').addEventListener('click', () => play(current));
$('lang').addEventListener('click', () => { lang = lang === 'vi' ? 'en' : 'vi'; buildUi(); });
addEventListener('resize', () => fitCamera());
buildUi();
stand(specOf(current));
fitCamera();
V.warm(() => engine.render());
requestAnimationFrame(frame);
if (Q.get('autoplay') !== '0') setTimeout(() => play(current), 300);

/* ── hooks for the capture scripts ────────────────────────── */
window.__lab = {
  play, setQuality(q) { quality = q; V.setQuality(q); buildUi(); }, setMode(m) { mode = m; buildUi(); }, setCut(setting, first) { cutSetting = setting; cutFirst = first; buildUi(); }, setBig(on) { bigTurn = on; buildUi(); }, list: () => LIB.map(e => e.id), entries: () => LIB,
  pause(on) { paused = on; },
  /** Advance `n` frames of 1/60 s (paused) and render. */
  step(n = 1) {
    for (let i = 0; i < n; i++) simulate(1 / 60);
    if (show && !show.old) seekCutIn(clamp(show.cutTotal - show.cutLeft, 0, show.cutTotal), show.cutTotal);
    for (const m of nums) { m.a.pause(); m.a.currentTime = (time - m.t0) * 1000; }
    engine.render();
  },
  state: () => ({ t: show ? show.t : -1, fps, cpu, cpuTop, samples: samples.slice(), draws: engine.drawStats(), fx: V.drawn(), bytes: spriteBytes(), renderer: engine.renderer && (engine.renderer.isWebGPURenderer ? 'webgpu' : 'webgl') }),
  cur: () => show && show.S, rig, V,
};
