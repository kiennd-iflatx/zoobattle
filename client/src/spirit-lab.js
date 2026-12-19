/**
 * Phòng xem Linh Thú (dev page, client/spirit-lab.html): every Linh Thú (game-data `spirits`) with the
 * game's own model, materials, lights and pose code (mounts.js animalModel / poseAnimal), at pen size,
 * each in its own card, walking on a slow turntable.
 *   ?id=<species>   one creature from four sides (3/4 front, side, front, from above behind)
 *   ?still=1        no turntable (fixed 3/4 view, for screenshots)  · ?walk=0  standing still
 */
import { oldLook } from './engine/look.js'; // three draws as r128 did (colours, lights): before anything makes a colour
import * as THREE from 'three';
import gameData from '@shared/game-data';
import './game/builders.js';
import './game/content.js';
import './game/species.js';
import './game/species-voxel.js';
import './game/species-extra.js';
import './game/species-redbook.js';
import './game/species-spirit.js';
import { animalModel, poseAnimal } from './game/mounts.js';
import { AnimalAI } from './game/ai.js';

const SP = gameData.spirits;
const q = new URLSearchParams(location.search);
const ONE = q.get('id');
const OTHERS = (q.get('ids') || '').split(',').filter(Boolean); // any registered animals, for comparison
const STILL = q.get('still') === '1';
const WALK = q.get('walk') !== '0';
const REST = q.get('state'); // sleep | rest | idle: stand in that pose (the rest-on-the-ground check)
const NIGHT = q.get('night') === '1';
const BIG = q.get('big') === '1'; // bigger cards, closer camera (screenshots)
const IDS = Object.keys(SP.species).sort((a, b) => SP.rarityOrder.indexOf(SP.species[a].rarity) - SP.rarityOrder.indexOf(SP.species[b].rarity));

/* ── header links ─────────────────────────────────────────────── */
const bar = document.getElementById('bar');
const link = (text, href, on) => { const a = document.createElement('a'); a.textContent = text; a.href = href; if (on) a.className = 'on'; bar.append(a); };
link('Tất cả', '?', !ONE);
for (const id of IDS) link(SP.species[id].name, `?id=${id}`, ONE === id);

/* ── one renderer, one viewport per card ─────────────────────── */
const grid = document.getElementById('grid');
const renderer = oldLook(new THREE.WebGLRenderer({ antialias: true, alpha: false }));
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.setScissorTest(true);
grid.append(renderer.domElement);

function makeScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(NIGHT ? 0x1a2238 : 0xbfe3f2);
  const hemi = new THREE.HemisphereLight(NIGHT ? 0x6f86c8 : 0xffffff, NIGHT ? 0x2a3350 : 0x9fae94, NIGHT ? 0.5 : 0.62);           // the game's daylight (engine.js)
  const sun = new THREE.DirectionalLight(0xfff6e6, 0.95);
  sun.position.set(-6, 12, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, far: 40 });
  scene.add(hemi, sun, sun.target);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(3.2, 32), new THREE.MeshToonMaterial({ color: 0x5a8a34 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);
  return scene;
}
const solid = o => o.isMesh && !(o.material && o.material.transparent);
const shadows = g => g.traverse(o => { if (solid(o)) { o.castShadow = true; o.receiveShadow = true; } });
/** The box round the solid parts (no glow shells, no aura motes). */
function solidBox(g) {
  g.updateMatrixWorld(true);
  const box = new THREE.Box3(), part = new THREE.Box3();
  g.traverse(o => { if (solid(o)) box.union(part.setFromObject(o)); });
  return box;
}

const cards = [];
function card(id, view, label) {
  const D = SP.species[id] || { name: (gameData.species[id] || {}).name || id, rarity: 'rare', element: 'kim', home: 'thú thường' };
  const R = SP.rarities[D.rarity], E = SP.elements[D.element];
  const box = document.createElement('div'); box.className = 'card';
  const v = document.createElement('div'); v.className = 'view'; box.append(v);
  const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = R.name; tag.style.background = R.egg; box.append(tag);
  const cap = document.createElement('div'); cap.className = 'cap';
  cap.innerHTML = '<b></b><small></small>';
  cap.querySelector('b').textContent = label || D.name;
  cap.querySelector('small').textContent = `Hệ ${E.name} · ${D.home}`;
  box.append(cap);
  grid.append(box);
  const scene = makeScene();
  const a = animalModel(id);
  shadows(a.g);
  if (q.get('fit') === '1') { // the pen's own size rule (game/linh-pen/pen-world.js fit): g.scale changes, a.s stays
    const bx = new THREE.Box3().setFromObject(a.g).getSize(new THREE.Vector3()), long = Math.max(bx.x, bx.y, bx.z) || 1;
    a.g.scale.multiplyScalar(Math.min(2.2, Math.max(1, 1.5 * Math.pow(long / 1.5, 0.35))) / long);
  }
  scene.add(a.g);
  // frame it by its size: the box round the model at rest
  const size = solidBox(a.g).getSize(new THREE.Vector3());
  const r = Math.max(size.x, size.y * 1.2, size.z) * 0.95 + 0.4;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  cards.push({ id, a, scene, cam, el: v, view, r, h: size.y });
}

if (OTHERS.length) {
  grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(300px, 1fr))';
  for (const id of OTHERS) card(id, { yaw: 0.6, up: 0.45, fixed: STILL });
} else if (ONE && SP.species[ONE]) {
  grid.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
  [['3/4 trước', 0.6], ['Bên hông', Math.PI / 2], ['Chính diện', 0], ['Trên cao, sau lưng', Math.PI + 0.7, 1.3]]
    .forEach(([label, yaw, up]) => card(ONE, { yaw, up: up || 0.45, fixed: true }, `${SP.species[ONE].name} · ${label}`));
  for (const c of cards) c.el.style.height = '420px';
} else {
  grid.style.gridTemplateColumns = BIG ? 'repeat(3, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(300px, 1fr))';
  for (const id of IDS) card(id, { yaw: 0.6, up: 0.4, fixed: STILL });
  if (BIG) for (const c of cards) c.el.style.height = '400px';
}

/* ── loop ─────────────────────────────────────────────────────── */
let last = performance.now(), t = 0;
function frame() {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  const W = grid.clientWidth, H = grid.clientHeight;
  if (renderer.domElement.width !== Math.round(W * renderer.getPixelRatio()) || renderer.domElement.height !== Math.round(H * renderer.getPixelRatio())) renderer.setSize(W, H, false);
  const top = grid.getBoundingClientRect();
  renderer.setClearColor(0xf3e8cc); renderer.setScissor(0, 0, W, H); renderer.setViewport(0, 0, W, H); renderer.clear();
  for (const c of cards) {
    // the model walks in place facing +x (heading 0); the camera turns round it
    if (REST) { c.a.sp.y = 0; c.a.heading = 0; c.a.vel = 0; c.a.state = REST; AnimalAI.pose(c.a, dt, t); } else
    poseAnimal(c.a, 0, 0, 0, WALK ? c.a.speed * 0.9 : 0, dt, t);
    const yaw = c.view.yaw + (c.view.fixed ? 0 : t * 0.35);
    const d = c.r * (BIG || ONE ? 2.1 : 2.6);
    c.cam.position.set(Math.cos(yaw) * d, c.h * 0.5 + d * c.view.up, Math.sin(yaw) * d);
    c.cam.lookAt(0, c.h * 0.42, 0);
    const b = c.el.getBoundingClientRect();
    const x = b.left - top.left, y = H - (b.bottom - top.top);
    c.cam.aspect = b.width / b.height; c.cam.updateProjectionMatrix();
    renderer.setViewport(x, y, b.width, b.height); renderer.setScissor(x, y, b.width, b.height);
    renderer.render(c.scene, c.cam);
  }
  window.__spiritLab = { ready: t > 0.6, calls: renderer.info.render.calls };
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
