/**
 * Dev page (client/review-lab.html, not linked from the game): every creature that has a 3D model,
 * with the game's own idle pose, skill show and sounds. A plain chicken stands where the skill
 * lands so a shot and a dash have someone to hit. Pose buttons and the idle preview stay silent;
 * only the sound row and a skill show play audio. Notes stay in localStorage and, on a dev server,
 * in data/review/creatures.json.
 */
import './engine/look.js';
import './review-lab.css';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { beastCard, rarityOf } from '@shared/duel/cards';
import { buildLibrary } from '@shared/skill-lib';
import { Registry } from './engine/registry.js';
import { createEngine, createGameEngine } from './engine/engine.js';
import { gpuWanted, pageGpuFacts } from './engine/renderer-choice.js';
import { kit } from './engine/kit.js';
import { C } from './game/config.js';
import { LOOK } from './game/ambience.js';
import { setEngine, setWorld } from './game/state.js';
import { World } from './game/world.js';
import { updateFx, clearFx } from './game/fx.js';
import { playSkillFx } from './game/skill-fx/index.js';
import { Beast, makeBeast } from './game/duel/beast.js';
import { mergeAnimalParts } from './game/part-merge.js';
import { MOVES } from './game/duel/moves.js';
import { scoreOf } from './game/duel/act.js';
import { snd, call } from './game/duel/sounds.js';
import { Sound } from './audio/sound.js';
import './game/builders.js';
import './game/content.js';
import './game/species.js';
import './game/species-voxel.js';
import './game/species-extra.js';
import './game/species-redbook.js';
import './game/species-spirit.js';
import './game/species-wild.js';
import { installAudit } from './review-lab-audit.js';

/* Poses (and the idle preview) must not call into the game's audio. Sound.play / Sound.animal keep
 * working only inside hear(), which the sound-row buttons and the skill show use. */
let poseQuiet = true;
function hear(fn) {
  const was = poseQuiet;
  poseQuiet = false;
  try { return fn(); }
  finally { poseQuiet = was; }
}
for (const key of ['play', 'animal', 'animalQuiet', 'playFile', 'playSynth', 'bed', 'update']) {
  const real = Sound[key];
  if (typeof real !== 'function') continue;
  Sound[key] = function (...args) {
    if (poseQuiet) return key === 'playFile' ? Promise.resolve(false) : undefined;
    return real.apply(Sound, args);
  };
}

const LS_KEY = 'zoo.reviewLab.v1';
const RANK = { common: 'Thường', uncommon: 'Khá hiếm', rare: 'Hiếm', epic: 'Sử thi', legendary: 'Huyền thoại' };
const TAG_NAME = { spirit: 'Linh Thú', plain: 'thú thường', home: 'thú nhà', zoo: 'thú Sở Thú' };
const WHAT_KEYS = ['shape', 'motion', 'skill', 'sound'];
const HIT_SND = new Set(['slap', 'clang', 'thud', 'heavy_thud', 'duel_hit', 'bonk', 'splash']);
const REST = { x: 0, y: 0, z: 0, h: 0, spin: 0, tilt: 0, roll: 0, sx: 1, sy: 1, s: 1, head: 0, paw: 0, wing: 0, run: 0 };
const FOE_X = 2.2;

const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const isHitSnd = name => HIT_SND.has(name) || /_impact$/.test(name);

const spiritSet = new Set(Object.keys((gameData.spirits && gameData.spirits.species) || {}));
const zooSet = new Set(Object.keys(gameData.species || {}));
const homeSet = new Set(((gameData.homestead && gameData.homestead.animals) || []).map(a => a.species).filter(Boolean));

function tagsOf(id) {
  const tags = [];
  if (spiritSet.has(id)) tags.push('spirit');
  const card = gameData.creatures[id];
  if (card && card.base && !spiritSet.has(id)) tags.push('plain');
  if (homeSet.has(id)) tags.push('home');
  if (zooSet.has(id)) tags.push('zoo');
  return tags;
}
function elName(el) {
  const e = el && gameData.spirits.elements[el];
  return (e && e.name) || '—';
}
function elementOf(id) {
  const sp = gameData.spirits.species[id];
  if (sp && sp.element) return sp.element;
  const c = gameData.creatures[id];
  if (c && c.element) return c.element;
  return '';
}

const rows = [];
for (const [id, def] of Registry.animals) {
  if (!def || typeof def.model !== 'function') continue;
  let rarity = 'common';
  try { rarity = rarityOf(gameData, id) || 'common'; } catch (_) { /* common */ }
  rows.push({
    id, def, name: def.name || id, rarity, el: elementOf(id), tags: tagsOf(id),
  });
}
rows.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
const byId = new Map(rows.map(r => [r.id, r]));

let skillById = null;
function skills() {
  if (skillById) return skillById;
  try { skillById = buildLibrary(gameData.skills, gameData.arena).byId; }
  catch (e) { console.error(e); skillById = {}; }
  return skillById;
}
function cardOf(id) {
  try { return beastCard(gameData, id); } catch (_) { return null; }
}
function scoreFor(id) {
  const card = cardOf(id);
  if (!card) return null;
  const score = scoreOf(card);
  return score && Array.isArray(score.beats) ? score : null;
}
function beats(score, what) {
  if (!score) return [];
  const out = [];
  score.beats.forEach((b, i) => {
    const p = b[2] || {};
    if (b[1] !== what) return;
    if (p.who && p.who !== 'me') return;
    out.push({ at: b[0] || 0, what: b[1], p, i, name: p.name });
  });
  return out.sort((a, b) => a.at - b.at || a.i - b.i);
}
function moveBeats(score) {
  if (!score || !score.beats) return [];
  return score.beats.map((b, i) => ({ at: b[0] || 0, what: b[1], p: b[2] || {}, i }))
    .filter(b => MOVES[b.what] && (!b.p.who || b.p.who === 'me'))
    .sort((a, b) => a.at - b.at || a.i - b.i);
}
function scoreEnd(score) {
  let n = (score && score.ms) || 0;
  for (const b of (score && score.beats) || []) n = Math.max(n, (b[0] || 0) + ((b[2] && b[2].ms) || 0));
  return Math.max(400, n);
}
function realFx(id) {
  const c = gameData.creatures[id];
  if (!c || !c.base) return null;
  const all = skills();
  const kitIds = [c.kit && c.kit.ult, ...((c.kit && c.kit.skills) || [])];
  const sk = kitIds.map(sid => (sid ? all[sid] : null)).find(s => s && s.vfx);
  if (!sk || !sk.vfx) return null;
  const rarity = rarityOf(gameData, id);
  const tier = rarity === 'legendary' ? 3 : rarity === 'common' ? Math.min(2, sk.tier || 1) : 2;
  return { recipe: sk.vfx, element: c.element || 'tho', tier: sk.tier || tier };
}

/* What a recipe looks like, in the words the owner reads under Chiêu. */
const KIND = {
  projectile: ['bắn tới', 'Một vật bay từ mình tới đối thủ và nổ lúc chạm.'],
  strike: ['bắn tới', 'Một đòn từ trên trời rơi trúng chỗ đối thủ đứng.'],
  cone: ['bắn tới', 'Một luồng hình quạt phóng thẳng về phía đối thủ.'],
  slash: ['bắn tới', 'Một nhát chém vung phía trước, tia lửa ở cuối đường.'],
  bolt: ['bắn tới', 'Một tia bay thẳng tới đối thủ và nổ lúc chạm.'],
  ring: ['tại chỗ', 'Một vòng sáng nổ quanh mình rồi loang ra mặt đất.'],
  flash: ['tại chỗ', 'Một luồng sáng loé quanh mình, có vòng trên mặt đất.'],
  dash: ['lao tới rồi lùi về', 'Thú lao tới đối thủ, kéo theo vệt sáng, rồi về chỗ.'],
  surf: ['lao tới rồi lùi về', 'Một làn sóng cuốn thú lao về phía đối thủ.'],
  orbit: ['vòng quanh mình', 'Vật của hệ bay vòng quanh mình một lúc.'],
  zone: ['vùng trên sân', 'Một vùng của hệ trải trên sân và đứng đó một lúc.'],
  snare: ['trói đối thủ', 'Đối thủ bị giữ tại chỗ: dây, băng, lồng hoặc hàm.'],
  tornado: ['lốc', 'Một cột lốc xoáy đứng giữa sân.'],
  wall: ['tường', 'Một bức tường của hệ dựng lên chắn ngang đường.'],
  summon: ['triệu hồi', 'Một thú hiện ra từ làn khói đúng chỗ được gọi.'],
};
/** The Linh Thú's one small duel thing (game-data duel.perks), as a short phrase. */
function perkPhrase(id) {
  const P = gameData.duel && gameData.duel.perks;
  if (!P || !P.of || !P.kinds) return '';
  const kind = P.of[id];
  const step = kind && P.kinds[kind] && P.kinds[kind].do && P.kinds[kind].do[0];
  if (!step) return '';
  const n = step.n || 1;
  if (step.op === 'egg' || kind === 'egg') return 'thêm ' + n + ' trứng';
  if (step.op === 'steal' || kind === 'steal') return n > 1 ? 'cướp ' + n + ' trứng' : 'cướp trứng';
  if (step.op === 'draw' || kind === 'draw') return n > 1 ? 'rút ' + n + ' lá' : 'rút lá';
  if (step.op === 'reveal' || kind === 'reveal') return 'lộ bài úp';
  if (step.op === 'save' || kind === 'save') return 'cứu một con về';
  if (step.op === 'heal' || kind === 'heal') return 'hồi một chút máu';
  if (step.op === 'hurt' || kind === 'hurt') return 'địch mạnh mất máu';
  if (step.op === 'tire' || kind === 'tire') return 'choáng một lượt';
  if (step.op === 'grow' || kind === 'grow') return 'tự lớn thêm';
  return '';
}
function soundNames(id) {
  const names = beats(scoreFor(id), 'sound').map(b => b.name).filter(Boolean);
  const attack = names.find(n => n !== 'cry' && !isHitSnd(n)) || (cardOf(id) ? 'duel_dash' : '');
  const hit = names.find(isHitSnd) || (cardOf(id) ? 'duel_hit' : '');
  return { attack, hit };
}

/* ── review notes ─────────────────────────────────────────── */
let reviews = {};
const saveEl = document.getElementById('save');
let postTimer = 0, sending = false, dirty = false, pending = null;

function empty(rec) {
  return !rec || (!rec.fix && !(rec.note || '').trim() && !(rec.what || []).length);
}
function pack() {
  const out = {};
  for (const [id, rec] of Object.entries(reviews)) {
    if (!/^[a-z0-9_]{1,64}$/.test(id) || empty(rec)) continue;
    const what = [];
    for (const w of rec.what || []) if (WHAT_KEYS.includes(w) && !what.includes(w)) what.push(w);
    out[id] = {
      fix: !!rec.fix,
      note: String(rec.note || '').replace(/[^\S\n]+/g, ' ').trim().slice(0, 400),
      what,
      at: Number.isFinite(rec.at) ? rec.at : Date.now(),
    };
  }
  return out;
}
function remember() {
  pending = pack();
  try { localStorage.setItem(LS_KEY, JSON.stringify(pending)); } catch (_) { /* private mode */ }
  dirty = true;
}
async function flush() {
  if (sending) return;
  sending = true;
  while (dirty) {
    dirty = false;
    const data = pending;
    try {
      const r = await fetch('/api/review-lab', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data),
      });
      if (!dirty) saveEl.textContent = r.ok ? 'đã lưu' : 'đã lưu máy này';
    } catch (_) {
      if (!dirty) saveEl.textContent = 'đã lưu máy này';
    }
  }
  sending = false;
}
function queue(immediate) {
  remember();
  clearTimeout(postTimer);
  if (immediate) flush();
  else postTimer = setTimeout(flush, 300);
}
function mergeReviews(local, server) {
  const out = {};
  for (const id of new Set([...Object.keys(local || {}), ...Object.keys(server || {})])) {
    if (!/^[a-z0-9_]{1,64}$/.test(id)) continue;
    const A = local[id], B = server[id];
    const rec = !B ? A : !A ? B : (A.at || 0) >= (B.at || 0) ? A : B;
    if (!rec || typeof rec !== 'object') continue;
    const what = [];
    for (const w of rec.what || []) if (WHAT_KEYS.includes(w) && !what.includes(w)) what.push(w);
    const note = String(rec.note || '').slice(0, 400);
    const fix = !!rec.fix;
    if (!fix && !note.trim() && !what.length) continue;
    out[id] = { fix, note, what, at: Number(rec.at) || 0 };
  }
  return out;
}
function readLocal() {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; } catch (_) { return {}; }
}
async function loadReviews() {
  const local = readLocal();
  let server = {};
  try {
    const r = await fetch('/api/review-lab');
    if (r.ok) server = await r.json();
  } catch (_) { /* offline: the browser copy stands */ }
  if (!server || typeof server !== 'object' || Array.isArray(server)) server = {};
  reviews = mergeReviews(local, server);
  remember();
  if (JSON.stringify(pending) !== JSON.stringify(mergeReviews({}, server))) queue(true);
  else saveEl.textContent = 'đã lưu';
}

/* ── scene ────────────────────────────────────────────────── */
const stage = document.getElementById('stage');
let engine = null;
try {
  const want = gpuWanted(pageGpuFacts()).want;
  engine = want ? await createGameEngine(stage) : createEngine(stage);
  if (!engine && want) engine = createEngine(stage);
} catch (e) {
  console.error(e);
  try { engine = createEngine(stage); } catch (e2) { console.error(e2); }
}

const world = new World('review-lab');
const ground = new THREE.Mesh(new THREE.CircleGeometry(14, 48), kit.mat(C.GRASS));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.02;
ground.receiveShadow = true;
world.staticRoot.add(ground);
if (engine) {
  world.mount(engine.scene);
  setEngine(engine);
  setWorld(world);
  engine.controls.enabled = false;
  engine.setCameraType('perspective');
  engine.camera.near = 0.05;
  engine.camera.far = 200;
  engine.camera.updateProjectionMatrix();
  const L = LOOK.day;
  engine.scene.background.setHex(L.sky);
  if (engine.scene.fog) engine.scene.fog.color.setHex(L.sky);
  engine.sun.color.setHex(L.sun);
  engine.sun.intensity = L.sunI;
  engine.hemi.color.setHex(L.hemiSky);
  engine.hemi.groundColor.setHex(L.hemiGround);
  engine.hemi.intensity = L.hemiI;
  engine.sunOffset.set(-18, 40, -6);
  engine.followSun(0, 0);
}

let yaw = 0.75, pitch = 0.38, dist = 4, lookY = 0.6, lookX = 0;
const pts = {};
let drag = null, pinch = null;
function pointerDown(e) {
  pts[e.pointerId] = { x: e.clientX, y: e.clientY };
  const ids = Object.keys(pts);
  if (ids.length === 1) drag = { x: e.clientX, y: e.clientY, yaw, pitch };
  else {
    drag = null;
    const a = pts[ids[0]], b = pts[ids[1]];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, dist };
  }
}
function pointerMove(e) {
  if (!pts[e.pointerId]) return;
  pts[e.pointerId] = { x: e.clientX, y: e.clientY };
  const ids = Object.keys(pts);
  if (ids.length === 1 && drag) {
    yaw = drag.yaw - (e.clientX - drag.x) * 0.008;
    pitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.006, 0.08, 1.25);
  } else if (ids.length >= 2 && pinch) {
    const a = pts[ids[0]], b = pts[ids[1]];
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    dist = clamp(pinch.dist * (pinch.d / d), 0.6, 18);
  }
}
function pointerUp(e) {
  delete pts[e.pointerId];
  drag = null;
  pinch = null;
  const ids = Object.keys(pts);
  if (ids.length === 1) {
    const p = pts[ids[0]];
    drag = { x: p.x, y: p.y, yaw, pitch };
  }
}
stage.addEventListener('pointerdown', pointerDown);
stage.addEventListener('pointermove', pointerMove);
stage.addEventListener('pointerup', pointerUp);
stage.addEventListener('pointercancel', pointerUp);
stage.addEventListener('wheel', e => {
  e.preventDefault();
  dist = clamp(dist * Math.exp(e.deltaY * 0.001), 0.6, 18);
}, { passive: false });

let beast = null, foe = null, mode = 'idle', clip = null, current = null, broken = false;
let foeClip = null, fxHandle = null, shot = null;

function caster() {
  return {
    beast, home: { x: 0, z: 0 }, face: 0, x: 1, z: 0, small: 1,
    spot(name) {
      if (Array.isArray(name)) {
        const along = +name[0] || 0, aside = +name[1] || 0, y = +name[2] || 0;
        return { x: FOE_X * along, y, z: aside };
      }
      switch (name) {
        case 'me': case 'home': return { x: 0, y: 0, z: 0 };
        case 'behind': return { x: FOE_X + 0.95, y: 0, z: 0 };
        case 'over': return { x: FOE_X, y: 2, z: 0 };
        case 'sky': return { x: 0, y: 5.5, z: 0 };
        case 'mid': return { x: FOE_X / 2, y: 0, z: 0 };
        case 'on': case 'foe': return { x: FOE_X, y: 0, z: 0 };
        case 'off': return { x: -3, y: 1, z: 1.2 };
        default: return { x: FOE_X * 0.72, y: 0, z: 0 };
      }
    },
  };
}
function frameBeast(b, k = 1) {
  const size = b.box.getSize(new THREE.Vector3());
  const top = (Number.isFinite(b.box.max.y) ? b.box.max.y : 0) + (b.below || 0);
  lookY = Math.max(0.2, top * 0.45);
  // (a shot for the template's score sheet centres the beast's own box: a big head puts it off its feet)
  const u = k !== 1 ? (b.unit || 1) : 1;
  lookX = k !== 1 && Number.isFinite(b.box.min.x) ? (b.box.min.x + b.box.max.x) / 2 * u : 0;
  if (k !== 1) lookY = Math.max(0.2, top * 0.45 * u);
  const r = Math.max(size.x || 0, size.y || 0, size.z || 0, 0.45) * u;
  dist = clamp(r * 2.6 * k, 1.15, 40);
}
/** A plain chicken at FOE_X, chest towards the creature (the model faces +x when h is 0). */
function standFoe() {
  if (foe) return;
  try {
    foe = makeBeast('chicken', { size: 1 });
    foe.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    foe.m.x = FOE_X;
    foe.m.h = Math.PI;
    foe.a.state = 'idle';
    world.dynamicRoot.add(foe.root);
  } catch (e) {
    console.error(e);
    foe = null;
  }
}
function foeCtx() {
  return {
    beast: foe, home: { x: FOE_X, z: 0 }, face: Math.PI, x: -1, z: 0, small: 1,
    spot() { return { x: FOE_X, y: 0, z: 0 }; },
  };
}
/** Hit pose: the duel's flinch, a short knock away from the creature, then back to the mark. */
function foeFlinch() {
  if (!foe) return;
  foeClip = { t: 0, dur: 0.46, far: 0.4 };
}
function holdFoe(dt) {
  if (!foe) return;
  if (foeClip) {
    foeClip.t += dt;
    const k = clamp(foeClip.t / foeClip.dur, 0, 1);
    Object.assign(foe.m, REST, { x: FOE_X, h: Math.PI });
    try { MOVES.flinch(foe.m, k, { far: foeClip.far }, foeCtx()); } catch (e) { console.error(e); }
    if (k >= 1) foeClip = null;
  } else {
    Object.assign(foe.m, REST, { x: FOE_X, h: Math.PI });
  }
  foe.a.state = 'idle';
  foe.a.vel = 0;
  try { foe.update(dt); } catch (e) { console.error(e); }
}
function dropBeast() {
  clearFx();
  fxHandle = null;
  clip = null;
  endShot();
  if (beast) {
    try { beast.free(true); } catch (_) { /* already gone */ }
    beast = null;
  }
}
function shotView() {
  let half = 0.85;
  if (beast && beast.box && Number.isFinite(beast.box.max.x + beast.box.min.x)) {
    half = Math.max(half, (beast.box.max.x - beast.box.min.x) * 0.55, (beast.box.max.z - beast.box.min.z) * 0.55);
  }
  const left = -half, right = FOE_X + Math.max(1.15, half * 0.85);
  let top = 1.2;
  if (beast && beast.box && Number.isFinite(beast.box.max.y)) top = Math.max(top, beast.box.max.y + (beast.below || 0) + 0.55);
  if (foe && Number.isFinite(foe.height)) top = Math.max(top, foe.height + 0.4);
  return { x: (left + right) * 0.5, y: Math.min(Math.max(0.45, top * 0.4), 1.7), z: 0, span: right - left, top };
}
function beginShot() {
  if (shot) return;
  shot = { yaw, pitch, dist, lookY, view: shotView() };
}
function endShot() {
  if (!shot) return;
  yaw = shot.yaw;
  pitch = shot.pitch;
  dist = shot.dist;
  lookY = shot.lookY;
  shot = null;
}
function aim() {
  if (!engine) return;
  let x, y, z, useYaw, usePitch, useDist;
  if (shot) {
    const v = shot.view;
    const fov = ((engine.camera.fov || 60) * Math.PI) / 180;
    const aspect = engine.camera.aspect > 0.2 ? engine.camera.aspect : 1;
    const tanV = Math.tan(fov / 2);
    const tanH = tanV * aspect;
    const halfH = v.span / 2;
    const halfV = Math.max(v.y, v.top - v.y, 0.8);
    useDist = clamp(Math.max(halfH / Math.max(0.15, tanH), halfV / Math.max(0.15, tanV)) * 1.22, 3, 18);
    useYaw = Math.PI / 2;
    usePitch = 0.42;
    x = v.x; y = v.y; z = v.z;
  } else {
    x = (beast ? beast.m.x : 0) + lookX;
    y = lookY + (beast ? beast.m.y : 0);
    z = beast ? beast.m.z : 0;
    useYaw = yaw; usePitch = pitch; useDist = dist;
  }
  const cp = Math.cos(usePitch), sp = Math.sin(usePitch);
  engine.camera.position.set(x + Math.cos(useYaw) * useDist * cp, y + useDist * sp, z + Math.sin(useYaw) * useDist * cp);
  engine.camera.lookAt(x, y, z);
  engine.controls.target.set(x, y, z);
}
function driveClip(dt) {
  if (!clip) return;
  clip.t += dt;
  const ms = clip.t * 1000;
  if (beast) {
    Object.assign(beast.m, REST);
    const c = caster();
    for (const b of clip.moves) {
      if (ms < b.at) continue;
      const k = b.p.ms > 0 ? clamp((ms - b.at) / b.p.ms, 0, 1) : 1;
      try { MOVES[b.what](beast.m, k, b.p, c); } catch (e) { if (!clip.bad) { clip.bad = true; console.error(e); } }
    }
  }
  if (clip.sounds) {
    while (clip.si < clip.sounds.length && clip.sounds[clip.si].at <= ms) {
      const name = clip.sounds[clip.si++].name;
      hear(() => { if (name === 'cry') call(beast ? beast.id : current); else if (name) snd(name); });
    }
  }
  if (clip.impactAt && !clip.impacted && ms >= clip.impactAt) {
    clip.impacted = true;
    hear(() => Sound.play('skill_' + clip.element + '_impact'));
  }
  if (ms >= clip.end) {
    clip = null;
    mode = 'idle';
    if (beast) { Object.assign(beast.m, REST); beast.a.state = 'idle'; }
    markModes();
  }
}
function poseIdle() {
  if (!beast) return;
  Object.assign(beast.m, REST);
  if (mode === 'walk') beast.m.run = beast.a.speed || 1;
  else if (mode === 'run') beast.m.run = (beast.a.speed || 1) * 2.6;
  const state = { walk: 'idle', run: 'run', happy: 'happy', eat: 'eating', rest: 'rest', sleep: 'sleep' }[mode] || 'idle';
  beast.a.state = state;
}

let hitWatch = null;
/** Arm the skill camera and the move clock. `spawn` starts the effect. `quiet` skips its sounds. */
function armShow(withFx, quiet) {
  const row = byId.get(current);
  if (!row) return null;
  const score = scoreFor(row.id);
  const moves = moveBeats(score);
  const sounds = beats(score, 'sound');
  const fx = realFx(row.id);
  if (!beast && !fx && !sounds.length) return null;
  clearFx();
  fxHandle = null;
  endShot();
  foeClip = null;
  mode = 'show';
  clip = {
    t: 0, end: score ? scoreEnd(score) : 1200, moves: beast ? moves : [], sounds: quiet ? null : sounds, si: 0,
    impactAt: !quiet && withFx && fx && row.tags.includes('spirit') ? (score ? scoreEnd(score) * 0.55 : 500) : 0,
    element: fx && fx.element, impacted: false, skill: !!withFx,
  };
  if (beast) { Object.assign(beast.m, REST); beast.a.state = 'idle'; }
  if (withFx) beginShot();
  const spawn = () => {
    if (!(withFx && fx)) return;
    const o = {
      recipe: fx.recipe, element: fx.element, tier: fx.tier,
      from: { x: 0, y: 0.35, z: 0 }, to: { x: FOE_X, y: 0.4, z: 0 }, r: 1.3,
      onHit(el, at) {
        foeFlinch();
        if (hitWatch) hitWatch(el, at);
      },
    };
    if (fx.recipe === 'dash' || fx.recipe === 'surf') { o.follow = beast && beast.root; o.sec = fx.recipe === 'dash' ? 0.9 : 1.2; }
    else if (fx.recipe === 'orbit') { o.follow = beast && beast.root; o.sec = 2.2; }
    else if (fx.recipe === 'snare' || fx.recipe === 'zone' || fx.recipe === 'tornado' || fx.recipe === 'wall') o.sec = 2;
    try { fxHandle = playSkillFx(o); } catch (e) { console.error(e); }
    if (!quiet && row.tags.includes('spirit')) hear(() => Sound.play('skill_' + fx.element + '_cast'));
  };
  return { spawn, fx };
}
function playShow(withFx) {
  const job = armShow(withFx, false);
  if (job) job.spawn();
  markModes();
}
function playAttack() {
  const score = scoreFor(current);
  if (!beast || !score) return;
  clearFx();
  fxHandle = null;
  endShot();
  mode = 'attack';
  clip = { t: 0, end: scoreEnd(score), moves: moveBeats(score), sounds: null, si: 0 };
  Object.assign(beast.m, REST);
  beast.a.state = 'idle';
  markModes();
}
function playHit() {
  if (!beast) return;
  clearFx();
  fxHandle = null;
  endShot();
  mode = 'hit';
  clip = { t: 0, end: 450, moves: [{ at: 0, what: 'flinch', p: { ms: 420, far: 0.28 }, i: 0 }], sounds: null, si: 0 };
  Object.assign(beast.m, REST);
  markModes();
}
function setMode(next) {
  clearFx();
  fxHandle = null;
  clip = null;
  endShot();
  mode = next;
  if (beast) {
    Object.assign(beast.m, REST);
    beast.a.state = 'idle';
  }
  markModes();
}

/* ── list and review box ──────────────────────────────────── */
const listEl = document.getElementById('list');
const pickEl = document.getElementById('pick');
const filtersEl = document.getElementById('filters');
const qEl = document.getElementById('q');
const onlyFixEl = document.getElementById('onlyFix');
const countEl = document.getElementById('count');
const metaEl = document.getElementById('meta');
const animsEl = document.getElementById('anims');
const actsEl = document.getElementById('acts');
const soundsEl = document.getElementById('sounds');
const reviewEl = document.getElementById('review');
let filter = 'all';
let sortAudit = false;
let autoDoc = {};
const FILTERS = [['all', 'Tất cả'], ['spirit', 'Linh Thú'], ['plain', 'thú thường'], ['home', 'thú nhà'], ['zoo', 'thú Sở Thú']];
function autoOf(id) {
  const bag = (autoDoc && autoDoc.creatures) || autoDoc || {};
  return bag[id] || {};
}

function visible(row) {
  if (filter !== 'all' && !row.tags.includes(filter)) return false;
  const q = fold(qEl.value);
  if (q && !fold(row.name).includes(q) && !row.id.includes(q)) return false;
  if (onlyFixEl.checked && !(reviews[row.id] && reviews[row.id].fix) && row.id !== current) return false;
  return true;
}
function shown() {
  const vis = rows.filter(visible);
  if (sortAudit) vis.sort((a, b) => (autoOf(b.id).badness || 0) - (autoOf(a.id).badness || 0) || a.name.localeCompare(b.name, 'vi'));
  return vis;
}
function renderList() {
  const vis = shown();
  listEl.replaceChildren();
  for (const row of vis) {
    const b = document.createElement('button');
    b.type = 'button';
    if (row.id === current) b.classList.add('on');
    if (reviews[row.id] && reviews[row.id].fix) b.classList.add('bad');
    const name = document.createElement('b');
    name.textContent = row.name;
    const sub = document.createElement('small');
    sub.textContent = elName(row.el) + ' · ' + (RANK[row.rarity] || row.rarity);
    b.append(name, sub);
    const sc = autoOf(row.id);
    if (Number.isFinite(sc.badness) && sc.badness >= 12) {
      const badge = document.createElement('i');
      badge.className = 'auto-badge';
      badge.textContent = String(Math.round(sc.badness));
      badge.title = 'Điểm xấu từ tự kiểm, cao là kém';
      b.append(badge);
    }
    b.addEventListener('click', () => select(row.id));
    listEl.append(b);
  }
  pickEl.replaceChildren();
  for (const row of vis) {
    const o = document.createElement('option');
    o.value = row.id;
    const tail = row.name + ' · ' + elName(row.el) + ' · ' + (RANK[row.rarity] || row.rarity);
    const sc = autoOf(row.id);
    o.textContent = sortAudit && Number.isFinite(sc.badness) ? Math.round(sc.badness) + ' · ' + tail : tail;
    if (row.id === current) o.selected = true;
    pickEl.append(o);
  }
  countEl.textContent = vis.length + ' / ' + rows.length;
  fillStep(vis);
}
function fillStep(vis) {
  const i = vis.findIndex(r => r.id === current);
  const rank = document.getElementById('rank');
  const prev = document.getElementById('prevBeast');
  const next = document.getElementById('nextBeast');
  if (rank) rank.textContent = 'Hạng xấu ' + (i >= 0 ? i + 1 : '—') + ' / ' + vis.length;
  if (prev) prev.disabled = i <= 0;
  if (next) next.disabled = i < 0 || i >= vis.length - 1;
}
function stepBeast(dir) {
  const vis = shown();
  const i = vis.findIndex(r => r.id === current);
  const row = vis[i + dir];
  if (row) select(row.id);
}
function btn(parent, label, on, pressed) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (pressed) b.classList.add('on');
  b.addEventListener('click', on);
  parent.append(b);
  return b;
}
function miss(parent, text) {
  const s = document.createElement('span');
  s.className = 'miss';
  s.textContent = text;
  parent.append(s);
}
function markModes() {
  animsEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
}
function fillBars() {
  const row = byId.get(current);
  animsEl.replaceChildren();
  actsEl.replaceChildren();
  soundsEl.replaceChildren();
  if (!row) return;
  const lab = document.createElement('span');
  lab.className = 'lbl';
  lab.textContent = 'Dáng';
  animsEl.append(lab);
  const modes = [['idle', 'Đứng'], ['walk', 'Đi']];
  if ((beast && beast.a.speed > 0) || !beast) modes.push(['run', 'Chạy']);
  modes.push(['happy', 'Vui']);
  if (beast && beast.a.head) modes.push(['eat', 'Ăn']);
  if (beast && beast.a.legs && beast.a.legs.length) modes.push(['rest', 'Nghỉ'], ['sleep', 'Ngủ']);
  if (!beast) miss(animsEl, 'không dựng được');
  else {
    for (const [id, label] of modes) btn(animsEl, label, () => setMode(id), mode === id).dataset.mode = id;
    if (moveBeats(scoreFor(row.id)).length) btn(animsEl, 'Tấn công', playAttack, mode === 'attack').dataset.mode = 'attack';
    btn(animsEl, 'Trúng đòn', playHit, mode === 'hit').dataset.mode = 'hit';
  }

  const lab2 = document.createElement('span');
  lab2.className = 'lbl';
  lab2.textContent = 'Chiêu';
  actsEl.append(lab2);
  const score = scoreFor(row.id);
  const fx = realFx(row.id);
  const spirit = row.tags.includes('spirit');
  if (!score && !fx) miss(actsEl, 'không có');
  else {
    btn(actsEl, spirit ? 'Chiêu' : 'Đòn đấu', () => playShow(true), mode === 'show');
    if (score && score.beats.some(b => b[1] === 'shape')) {
      const hint = document.createElement('span');
      hint.className = 'hint';
      hint.textContent = 'Hình vẽ trên sân đấu không xem được ở đây';
      actsEl.append(hint);
    }
    const note = document.createElement('div');
    note.className = 'skillnote';
    if (!fx) {
      const only = document.createElement('span');
      only.textContent = 'Đòn trên sân đấu, không có chiêu Kho Chiêu.';
      note.append(only);
    } else {
      const pair = KIND[fx.recipe] || KIND.flash;
      const kind = document.createElement('b');
      kind.textContent = pair[0];
      const look = document.createElement('span');
      look.textContent = pair[1];
      const line = document.createElement('span');
      const perk = spirit ? (perkPhrase(row.id) || 'không có việc trong trận') : 'không có việc trong trận';
      line.textContent = elName(fx.element) + ' · bậc ' + (fx.tier || 1) + ' · ' + perk;
      note.append(kind, look, line);
    }
    actsEl.append(note);
  }

  const lab3 = document.createElement('span');
  lab3.className = 'lbl';
  lab3.textContent = 'Âm thanh';
  soundsEl.append(lab3);
  const snds = soundNames(row.id);
  if (snds.attack) btn(soundsEl, 'Đòn', () => hear(() => snd(snds.attack)));
  else miss(soundsEl, 'không có');
  if (snds.hit) btn(soundsEl, 'Trúng', () => hear(() => snd(snds.hit)));
  else miss(soundsEl, 'không có');
  btn(soundsEl, 'Tiếng', () => hear(() => call(row.id)));
}
function fillAudit() {
  const el = document.getElementById('audit');
  if (!el) return;
  el.replaceChildren();
  const row = byId.get(current);
  if (!row) return;
  const sc = autoOf(row.id);
  if (!Number.isFinite(sc.badness)) return;
  if (sc.badness < 12) {
    const ok = document.createElement('span');
    ok.className = 'auto-ok';
    ok.textContent = 'ổn';
    el.append(ok);
    return;
  }
  const badge = document.createElement('b');
  badge.className = 'auto-badge';
  badge.textContent = 'Điểm xấu ' + Math.round(sc.badness) + '/100';
  badge.title = 'Điểm xấu từ tự kiểm, cao là kém';
  el.append(badge);
  const flags = document.createElement('span');
  flags.className = 'auto-flags';
  const proportion = sc.parts && sc.parts.proportion;
  // Stored audits may still flag the weak band (35). Only the strong band (70, outside [0.62, 1.62]) shows.
  const flagList = (sc.flags || []).filter(f => f !== 'tỷ lệ lệch' || !(typeof proportion === 'number' && proportion < 70));
  for (const f of flagList) {
    const chip = document.createElement('i');
    chip.className = 'auto-flag';
    chip.textContent = f;
    flags.append(chip);
  }
  el.append(flags);
}
function fillMeta() {
  const row = byId.get(current);
  metaEl.replaceChildren();
  if (!row) { metaEl.textContent = 'Chọn một con'; return; }
  const name = document.createElement('b');
  name.textContent = row.name;
  const sub = document.createElement('span');
  const kind = row.tags.length ? row.tags.map(t => TAG_NAME[t]).join(', ') : 'chưa xếp loại';
  sub.textContent = ' · ' + elName(row.el) + ' · ' + (RANK[row.rarity] || row.rarity) + ' · ' + kind + (broken ? ' · không dựng được' : '');
  metaEl.append(name, sub);
}
function fillReview() {
  const row = byId.get(current);
  reviewEl.replaceChildren();
  if (!row) return;
  const rec = reviews[row.id] || { fix: false, note: '', what: [], at: 0 };
  const fixLab = document.createElement('label');
  const fix = document.createElement('input');
  fix.type = 'checkbox';
  fix.checked = !!rec.fix;
  fix.addEventListener('change', () => {
    const cur = reviews[row.id] || { fix: false, note: '', what: [], at: 0 };
    cur.fix = fix.checked;
    cur.at = Date.now();
    reviews[row.id] = cur;
    if (empty(cur)) delete reviews[row.id];
    queue(true);
    renderList();
  });
  fixLab.append(fix, document.createTextNode(' Cần sửa'));
  const note = document.createElement('textarea');
  note.id = 'note';
  note.maxLength = 400;
  note.placeholder = 'ghi chú: sửa gì';
  note.value = rec.note || '';
  note.addEventListener('input', () => {
    const cur = reviews[row.id] || { fix: false, note: '', what: [], at: 0 };
    cur.note = note.value;
    cur.at = Date.now();
    reviews[row.id] = cur;
    if (empty(cur)) delete reviews[row.id];
    queue(false);
  });
  const ticks = document.createElement('div');
  ticks.className = 'ticks';
  const labels = [['shape', 'Hình'], ['motion', 'Chuyển động'], ['skill', 'Hiệu ứng chiêu'], ['sound', 'Âm thanh']];
  for (const [key, label] of labels) {
    const lab = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = (rec.what || []).includes(key);
    box.addEventListener('change', () => {
      const cur = reviews[row.id] || { fix: false, note: '', what: [], at: 0 };
      const what = new Set(cur.what || []);
      if (box.checked) what.add(key); else what.delete(key);
      cur.what = WHAT_KEYS.filter(k => what.has(k));
      cur.at = Date.now();
      reviews[row.id] = cur;
      if (empty(cur)) delete reviews[row.id];
      queue(true);
    });
    lab.append(box, document.createTextNode(' ' + label));
    ticks.append(lab);
  }
  reviewEl.append(fixLab, note, ticks);
}
function select(id) {
  if (!byId.has(id)) return;
  if (id !== current) {
    dropBeast();
    current = id;
    broken = false;
    mode = 'idle';
    const row = byId.get(id);
    try {
      beast = new Beast(id, row.def);
      mergeAnimalParts(beast.a); // as the game draws it (?merge=0: the boxes one by one); ?skin=1: its rigid skin too
      if (/[?&]skin=1\b/.test(location.search)) beast.skin();
      beast.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      if (row.tags.includes('spirit')) {
        try { beast.dress(); beast.glow = true; } catch (e) { console.error(e); }
      }
      world.dynamicRoot.add(beast.root);
      frameBeast(beast);
    } catch (e) {
      console.error(e);
      broken = true;
      beast = null;
    }
  }
  fillMeta();
  fillAudit();
  fillBars();
  fillReview();
  renderList();
}

for (const [id, label] of FILTERS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.dataset.f = id;
  if (id === filter) b.classList.add('on');
  b.addEventListener('click', () => {
    filter = id;
    filtersEl.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.f === filter));
    renderList();
    const vis = shown();
    if (current && !vis.some(r => r.id === current) && vis[0]) select(vis[0].id);
  });
  filtersEl.append(b);
}
qEl.addEventListener('input', () => {
  renderList();
  const vis = shown();
  if (vis[0] && (!current || !vis.some(r => r.id === current))) select(vis[0].id);
});
onlyFixEl.addEventListener('change', () => renderList());
const sortBtn = document.getElementById('sortAudit');
sortBtn.addEventListener('click', () => {
  sortAudit = !sortAudit;
  sortBtn.classList.toggle('on', sortAudit);
  if (!sortAudit) { renderList(); return; }
  const vis = shown();
  if (vis[0]) select(vis[0].id);
  else renderList();
});
document.getElementById('prevBeast').addEventListener('click', () => stepBeast(-1));
document.getElementById('nextBeast').addEventListener('click', () => stepBeast(1));
async function loadAuto() {
  try {
    const r = await fetch('/api/review-auto');
    if (r.ok) autoDoc = await r.json();
  } catch (_) { autoDoc = {}; }
  if (!autoDoc || typeof autoDoc !== 'object') autoDoc = {};
  if (sortAudit) {
    const vis = shown();
    if (vis[0]) { select(vis[0].id); return; }
  }
  renderList();
  fillAudit();
}
pickEl.addEventListener('change', () => select(pickEl.value));
document.getElementById('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(pack(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'creatures-review.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

standFoe();
if (!engine) metaEl.textContent = 'WebGL không chạy được';
else {
  renderList();
  if (rows[0]) select(rows[0].id);
  loadReviews().then(() => { renderList(); fillReview(); });
  loadAuto();
}

let auditBusy = false, simT = 0, auditClock = false;
function stepSim(dt) {
  if (auditClock) simT += dt;
  if (clip) driveClip(dt);
  else if (beast) poseIdle();
  if (beast) {
    try { beast.update(dt); } catch (e) { console.error(e); }
  }
  holdFoe(dt);
  updateFx(dt);
  if (!auditBusy && shot && !clip && (!fxHandle || fxHandle.done)) endShot();
  aim();
  if (engine) engine.render();
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (!auditBusy) stepSim(dt);
  else { aim(); if (engine) engine.render(); }
}
requestAnimationFrame(frame);

const auditMode = /(?:\?|&)audit=1(?:&|$)/.test(location.search);
if (auditMode && engine) {
  installAudit({
    engine, ground, rows, byId, FOE_X,
    getBeast: () => beast,
    getFoe: () => foe,
    getCurrent: () => current,
    select, setMode, playAttack, playHit, armShow,
    setBusy(v) { auditBusy = !!v; },
    stepSim, renderNow() { aim(); if (engine) engine.render(); },
    soundNames, realFx,
    setHitWatch(fn) { hitWatch = fn; },
    Sound, hear,
    endShot, frameBeast,
    setYawPitch(y, p) { yaw = y; pitch = p; },
    resetSim() { simT = 0; },
    simTime() { return simT; },
    clipOn() { return !!clip; },
    fxOn() { return !!(fxHandle && !fxHandle.done); },
    hasAttack() { return moveBeats(scoreFor(current)).length > 0; },
  });
  auditClock = true;
} else if (auditMode) {
  window.__audit = { ready: false, error: 'no webgl' };
}
