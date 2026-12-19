/**
 * Phòng xem nhân vật (dev, không vào bản build): một nhân vật dựng từ dữ liệu (game/characters) quay trên bãi cỏ,
 * có nút cho từng động tác của người trong game và từng nét mặt. Dùng được bằng cảm ứng.
 * char=normal: một người thường của game (mặt pixel), để so động tác và mặt với Nana.
 * ?char=nana|ba_nana|normal  &anim=walk|life_cook…  &mood=happy|angry|sad|love|scared|sleepy    &night=1  &cam=game|front|3q|side|back|turn  &hud=0  &turn=0|1
 * cmp=1: khung hình của trang bản vẽ (so sánh cạnh nhau, compare.png). __charlab.* cho kịch bản chụp ảnh.
 */
import '../engine/look.js'; // three draws as r128 did (colours, lights): before anything makes a colour
import * as THREE from 'three';
import '../styles/tokens.css';
import '../styles/features/world-fx.css';
import { createEngine, createGameEngine } from '../engine/engine.js';
import { gpuWanted, pageGpuFacts } from '../engine/renderer-choice.js';
import { kit, B } from '../engine/kit.js';
import { setEngine, setWorld } from '../game/state.js';
import { World, personModel, randomLook, setPersonAI } from '../game/world.js';
import { PersonAI } from '../game/ai.js';
import { C } from '../game/config.js';
import '../game/content.js';
import '../game/species.js';
import '../game/species-voxel.js';
import '../game/species-extra.js';
// the acts' arm poses register themselves where each game defines them
import '../game/world-life-npc.js';
import '../game/zone-props.js';
import '../game/duo.js';
import { LIFE_ACTS } from '../game/life-acts.js';
import { LIFE_ITEMS } from '../game/life-items.js';
import '../game/homestead/rest.js'; // the teacup (sitting on the porch holds it)
import { setMount, placeRider, settleRider } from '../game/mounts.js';
import { Registry } from '../engine/registry.js';
import { LOOK } from '../game/ambience.js';
import { updateFx } from '../game/fx.js';
import { feel } from '../ui/feeling-bubbles.js';
import { FEELINGS } from '../game/feelings.js';
import { runFrameHooks } from '../game/frame-hooks.js';
import { applyOutfit, applyHair } from '../game/outfits.js';
import gameData from '@shared/game-data';
import { CHARACTERS, characterLook, detachHat, restoreHat, setFace } from '../game/characters/character-model.js';

setPersonAI(PersonAI);
const Q = new URLSearchParams(location.search);
const engine = gpuWanted(pageGpuFacts()).want ? await createGameEngine(document.getElementById('stage')) : createEngine(document.getElementById('stage'));
if (!engine) throw new Error('WebGL không chạy được');
setEngine(engine);
engine.controls.enabled = false;
const world = new World('character-lab');
kit.setRoot(world.staticRoot);
for (let x = -12; x <= 12; x += 2) for (let z = -12; z <= 12; z += 2) B(2.02, 0.28, 2.02, (x + z) % 6 === 0 ? 0x4f862c : C.GRASS, x, -0.28, z);
if (Q.get('cmp') === '1') world.staticRoot.visible = false; // the drawing's page: a plain backdrop, no ground
world.finalize();
world.mount(engine.scene);
setWorld(world);

// a person of the game (not a data character): pixel face, the usual joints
const NORMAL = { shirt: 0x4f86c6, pants: 0x46506b, hair: 0x3b2716, hairStyle: 'short', skin: 0xe2ad83, girl: false, eyes: 'brown', face: 'plain' };
// the moods: Nana's own faces (nana.js), and the pixel face a person of the game shows for the same mood (face-styles.js)
const MOODS = { neutral: 'plain', happy: 'happy', angry: 'angry', sad: 'crying', love: 'love', scared: 'panic', sleepy: 'sleepy' };
const IDS = [...Object.keys(CHARACTERS), 'normal'];
let charId = IDS.includes(Q.get('char')) ? Q.get('char') : IDS[0];
let night = Q.get('night') === '1', cam = Q.get('cam') || 'game', turning = Q.get('turn') ? Q.get('turn') === '1' : cam === 'game';
let outfit = {}, hairColour = null, mood = MOODS[Q.get('mood')] ? Q.get('mood') : 'neutral';
let anim = 'idle', t = 0, yaw = 0, paused = false;
let person = null;
const crowd = []; // ?crowd=N&kind=nana|normal: N people standing about walking in place, to count what a crowd costs

// The animations of the game's people: a name → what PersonAI.pose reads (a.vel walks, a.act / posture / carry pose the arms)
const SPEED = { walk: 0.9, run: 2.4 };
const ANIMS = {
  idle: {}, walk: { vel: SPEED.walk }, run: { vel: SPEED.run },
  wave: { act: 'life_wave' }, cheer: { act: 'life_cheer' }, point: { act: 'point', pointing: 1 }, feed: { act: 'feed' }, toss: { act: 'lab_toss' }, pet: { act: 'pet_animal' },
  carry: { carry: 'icecream', vel: SPEED.walk }, hold: { carry: 'icecream' }, sit: { posture: 'sit' }, lie: { posture: 'lie' }, dance: { posture: 'dance' }, jump: { posture: 'jump' }, pray: { act: 'pray' }, eat: { act: 'eat' }, shock: { act: 'life_shock' },
  ride: { ride: 'horse' },
  // the everyday acts at home (game/life-acts.js); sitting on the porch is a posture as well
  ...Object.fromEntries(LIFE_ACTS.map(id => [id, id === 'life_sit_porch' ? { act: id, posture: id } : { act: id }])),
  // each item of the everyday acts held alone (game/life-items.js); the acts above pick theirs up by themselves
  ...Object.fromEntries([...new Set(Object.values(LIFE_ITEMS).map(h => h.item))].map(id => ['hold_' + id, { carry: id }])),
};
// the feeding acts live in modules that need the game's screen (animal-actions.js, feed-toss.js): the same arm angles here
const lab = (id, fn) => { if (!Registry.armPoses.has(id)) Registry.defineArmPose(id, fn); };
lab('feed', (t, a) => 1.1 + Math.sin(t * 4 + a.ph) * 0.15);
lab('pet_animal', (t, a) => 1.3 + Math.sin(t * 6 + a.ph) * 0.2);
lab('toss', t0 => (t0 < 0.16 ? -1.7 : 2.6 - Math.min(1, (t0 - 0.16) * 4) * 1.3));
Registry.defineArmPose('lab_toss', (t0, a) => Registry.armPoses.get('toss')(t0 % 1.3)); // the throw, over and over

function make() {
  if (person) { if (person._mount && person._mount.g.parent) person._mount.g.parent.remove(person._mount.g); person._mount = null; world.dynamicRoot.remove(person.g); }
  const def = CHARACTERS[charId];
  const look = def ? { character: charId, ...def.look, skin: def.skin } : { ...NORMAL, face: MOODS[mood] };
  person = Object.assign(personModel(look), {
    sp: { y: 0 }, r: 0.36, heading: 0, vel: 0, stride: 0, amp: 0, state: 'stand', act: null, posture: null, place: null,
    overlay: null, tempItem: null, carry: null, seat: null, groundY: 0, ph: 0.4, name: 'Lab', _rigid: true,
  });
  world.dynamicRoot.add(person.g);
  person.g.position.set(0, 0, 0);
  setAnim(anim);
  setFace(person, mood);
  applyOutfit(person, outfit); applyHair(person, hairColour ? { colour: hairColour } : null);
}
function setAnim(id) {
  anim = ANIMS[id] ? id : 'idle';
  const A = ANIMS[anim];
  Object.assign(person, { vel: A.vel || 0, act: A.act || null, pointing: A.pointing || 0, carry: A.carry || null, posture: A.posture || null });
  person.overlay = null;
  if (A.ride) {
    if (!person._mount) setMount(person, A.ride);
  } else if (person._mount) { if (person._mount.g.parent) person._mount.g.parent.remove(person._mount.g); setMount(person, null); person.posture = A.posture || null; }
  if (!A.ride) person.rideLift = 0;
  sync();
}

const WEAR = ['hat_safari', 'hat_panda', 'horn_unicorn', 'cap_red', 'glasses_star', 'sunglasses', 'shirt_ranger', 'cape_royal', 'tee_red', 'bag_bear', 'wings_butterfly', 'jeans'];
const panel = document.getElementById('panel');
const btn = (k, v, label) => `<button type="button" data-${k}="${v}">${label || v}</button>`;
panel.innerHTML = `
  <b class="title">Nhân vật</b>
  <div class="btns">${IDS.map(i => btn('char', i)).join('')}</div>
  <h3>Động tác</h3>
  <div class="btns">${Object.keys(ANIMS).map(k => btn('anim', k)).join('')}</div>
  <h3>Nét mặt</h3>
  <div class="btns">${Object.keys(MOODS).map(k => btn('mood', k)).join('')}</div>
  <h3>Cảm xúc</h3>
  <div class="btns">${FEELINGS.map(k => btn('feel', k)).join('')}</div>
  <h3>Mặc đồ</h3>
  <div class="btns">${WEAR.map(id => btn('wear', id)).join('')}${btn('wear', '-', 'Cởi hết')}${btn('hair', 'ginger')}${btn('hair', 'black')}${btn('hair', '-', 'Tóc gốc')}${btn('hat', 'off', 'Bỏ mũ')}${btn('hat', 'on', 'Đội mũ')}</div>
  <h3>Máy quay</h3>
  <div class="btns">${['game', 'front', '3q', 'side', 'back', 'head'].map(k => btn('cam', k)).join('')}${btn('opt', 'turn', 'Quay')}${btn('opt', 'night', 'Đêm')}</div>`;
panel.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.char) { charId = b.dataset.char; make(); }
  else if (b.dataset.anim) setAnim(b.dataset.anim);
  else if (b.dataset.mood) setMood(b.dataset.mood);
  else if (b.dataset.feel) feel(person, b.dataset.feel, 2600);
  else if (b.dataset.hat) hatToggle(b.dataset.hat === 'off');
  else if (b.dataset.wear) { wear(b.dataset.wear); sync(); }
  else if (b.dataset.hair) { hairColour = b.dataset.hair === '-' ? null : b.dataset.hair; applyHair(person, hairColour ? { colour: hairColour } : null); sync(); }
  else if (b.dataset.cam) { cam = b.dataset.cam; turning = cam === 'game'; setCam(); sync(); }
  else if (b.dataset.opt === 'turn') { turning = !turning; sync(); }
  else if (b.dataset.opt === 'night') { night = !night; applySky(); sync(); }
});
/** A mood: Nana shows her own face for it; a person of the game is rebuilt with the matching pixel face. */
function setMood(id) {
  mood = MOODS[id] ? id : 'neutral';
  if (CHARACTERS[charId]) setFace(person, mood); else make();
  sync();
}
let looseHat = null; // the hat taken off (the prank game's thief would carry it): left lying beside her
function hatToggle(off) {
  if (looseHat) { looseHat.parent && looseHat.parent.remove(looseHat); looseHat = null; }
  if (off) {
    looseHat = detachHat(person);
    if (looseHat) { world.dynamicRoot.add(looseHat); looseHat.position.set(0.9, 0.1, 0.5); looseHat.quaternion.identity(); }
  } else restoreHat(person);
}
function wear(id) {
  const slot = id === '-' ? null : gameData.items[id].slot;
  if (!slot) outfit = {}; else outfit = { ...outfit, [slot]: outfit[slot] === id ? null : id };
  applyOutfit(person, outfit);
}
function sync() {
  panel.querySelectorAll('button').forEach(b => {
    const d = b.dataset;
    b.classList.toggle('on', d.char === charId || d.anim === anim || d.mood === mood || d.cam === cam || (d.wear && Object.values(outfit).includes(d.wear)) || (d.hair && d.hair === hairColour) || (d.opt === 'turn' && turning) || (d.opt === 'night' && night));
  });
}
if (Q.get('hud') === '0') panel.style.display = 'none';

function applySky() {
  const L = night ? LOOK.night : LOOK.day;
  engine.scene.background.setHex(Q.get('cmp') === '1' ? 0xeae5da : L.sky);
  if (engine.scene.fog) engine.scene.fog.color.setHex(L.sky);
  engine.sun.color.setHex(L.sun); engine.sun.intensity = L.sunI;
  engine.hemi.color.setHex(L.hemiSky); engine.hemi.groundColor.setHex(L.hemiGround); engine.hemi.intensity = L.hemiI;
  engine.sunOffset.set(...(night ? [14, 34, 16] : Q.get('sun') === 'old' ? [-18, 40, -6] : [28, 30, 12])); // the game's sun (game/ambience.js sunOffsetAt): in front, on the viewer's side
  if (Q.get('sun') === 'page') engine.sunOffset.set(5.2 * 4, 7.5 * 4, -4.5 * 4); // the drawing's page lit the front from the right (calibration)
  engine.followSun(0, 0);
}
// The drawing's four views (its page: a camera 8.8 units away, fov 38, looking at the middle of the figure)
const VIEWS = { front: [0, 0.04, 1], '3q': [0.55, 0.3, 0.75], side: [1, 0.04, 0], back: [0, 0.04, -1], head: [0.55, 0.3, 0.75] };
const CMP = { dist: 8.8, mid: 2.0, fov: 38 };
function setCam() {
  const def = CHARACTERS[charId] || { scale: 0.46 }, s = def.scale; // a person of the game is as tall as Nana (~1.9)
  if (VIEWS[cam]) {
    engine.setCameraType('perspective');
    engine.controls.enabled = false;
    const near = cam === 'head', d = new THREE.Vector3(...VIEWS[cam]).normalize().multiplyScalar((near ? 3.6 : CMP.dist) * s), mid = (near ? 3.1 : CMP.mid) * s;
    // the drawing's own views face +z; the game's people face +x, turned by `yaw` (here: a quarter turn so +x is "front")
    engine.camera.zoom = 1; engine.camera.fov = CMP.fov; engine.camera.updateProjectionMatrix();
    engine.camera.position.set(d.z, mid + d.y, -d.x); // +x is the person's front
    engine.camera.lookAt(0, mid, 0);
    return;
  }
  engine.setCameraType('ortho');
  engine.setView({ pos: new THREE.Vector3(26, 28, 30), target: new THREE.Vector3(0, 1, 0) });
  engine.setZoom(engine.baseZoom * (+Q.get('zoom') || 2.6));
  engine.setTilt(Q.get('pitch') === '20' ? 0.2517 : 0); // the game's camera looks down ~34 degrees; 20 is a lower one (polar 0.97 + 0.2517)
  engine.controls.update();
}

let last = 0;
function tick(dt) {
  t += dt;
  if (turning) yaw += dt * 0.8;
  for (const m of crowd) PersonAI.pose(m, dt, t);
  if (person) {
    if (person._mount) { person.vel = 0; placeRider(person, dt, t); settleRider(person); }
    person.heading = yaw; person.g.rotation.y = yaw;
    PersonAI.pose(person, dt, t);
  }
  updateFx(dt);
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  if (!paused) tick(dt);
  runFrameHooks(now);
  engine.followSun(0, 0);
  engine.render();
}
function makeCrowd(n, kind) {
  const sp = { y: 0, agents: [], x1: -50, x2: 50, z1: -50, z2: 50, obst: [] };
  const cols = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i++) {
    const look = kind === 'normal' ? randomLook() : characterLook(kind);
    const m = world.spawnPerson(sp, (i % cols - cols / 2) * 1.6, (Math.floor(i / cols) - cols / 2) * 1.6, look, 'plaza');
    m.vel = 1; m.heading = i * 0.7; m.g.rotation.y = m.heading; m.stride = i;
    crowd.push(m);
  }
}
applySky();
if (+Q.get('crowd') > 0) { makeCrowd(+Q.get('crowd'), Q.get('kind') || 'nana'); cam = 'game'; }
else make();
setCam(); sync();
if (Q.get('anim')) setAnim(Q.get('anim'));
if (Q.get('yaw')) yaw = +Q.get('yaw');
requestAnimationFrame(frame);
// Cost of what is on screen: mean frame ms (the page's own work: logic + draw submission), draw calls, triangles
function perf(sec = 4) {
  return new Promise(resolve => {
    const f = [], t0 = performance.now(); let calls = 0, tris = 0;
    const step = () => {
      if (performance.now() - t0 > sec * 1000) { const mean = f.reduce((a, b) => a + b, 0) / f.length; const st = engine.drawStats(); resolve({ frames: f.length, cpuMs: +mean.toFixed(2), calls: st.calls, tris: st.triangles ?? st.tris }); return; }
      const a = performance.now(); tick(1 / 60); engine.followSun(0, 0); engine.render(); f.push(performance.now() - a);
      requestAnimationFrame(step);
    };
    paused = true; requestAnimationFrame(step);
  });
}
window.__charlab = {
  perf,
  ready: true, engine, tick, get person() { return person; },
  hat: off => hatToggle(off),
  wear: id => { wear(id); sync(); }, hair: c => { hairColour = c; applyHair(person, c ? { colour: c } : null); },
  feel: (name, ms) => feel(person, name, ms),
  set: o => { if (o.char) { charId = o.char; make(); } if (o.anim) setAnim(o.anim); if (o.mood) setMood(o.mood); if (o.cam) { cam = o.cam; setCam(); } if (o.night !== undefined) { night = !!o.night; applySky(); } if (o.yaw !== undefined) yaw = o.yaw; if (o.turn !== undefined) turning = !!o.turn; if (o.pause !== undefined) paused = !!o.pause; sync(); },
  advance: sec => { for (let i = 0; i < Math.round(sec * 60); i++) tick(1 / 60); engine.render(); },
};
