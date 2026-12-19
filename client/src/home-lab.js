/**
 * Phòng xem đồ nhà (dev, built but not linked): the new yard pieces (homestead/pieces.js: doghouse, cat_bed, trough,
 * water_bowl, mailbox, woodpile, flower_box) on the yard's grass and the new furniture (homestead/furniture-kit.js) on the
 * cabin's own floor, each standing next to an OLD piece of the same kind (hutch and coop, bench, well, lamp and sign,
 * logs and crates, flowers and a vegetable bed; inside: the real cabin interior.js with its table, cupboard, shelves,
 * stove and counter) so a new one that is out of tone shows at once. Orbit camera, day / night (ambience LOOK and the
 * lamps' glow), the graphics level (Settings quality: the yard's density as homestead/index.js reads it), baked like
 * the game (one merged mesh per item) or not, and per item: boxes, draw calls and triangles (renderer.info, the item
 * drawn alone) — the page's one frame runs the frame hooks (game/frame-hooks.js) as the other labs do.
 *
 *   ?item=doghouse&night=1&q=low|medium|high&bake=0&hud=0&yaw=49&pitch=35&zoom=1
 *
 * __homelab.items, .select(id), .cam({ yaw, pitch, zoom }), .night(on), .quality(q), .bake(on), .stats(id?) → { boxes,
 * calls, tris, meshes }, .all() → every item's stats, .shoot(id, opts) (select + draw once, paused), .resume().
 */
import './engine/look.js'; // three draws as r128 did (colours, lights): before anything makes a colour
import * as THREE from 'three';
import './styles/tokens.css';
import { createEngine, createGameEngine } from './engine/engine.js';
import { gpuWanted, pageGpuFacts } from './engine/renderer-choice.js';
import { kit, canMerge, mergeCopies } from './engine/kit.js';
import { staticShadowCaster, releaseStaticsUnder } from './engine/shadow-cache.js';
import { setEngine, setWorld } from './game/state.js';
import { World } from './game/world.js';
import { LOOK, glowMats } from './game/ambience.js';
import { Settings } from './game/settings.js';
import { runFrameHooks } from './game/frame-hooks.js';
import { homestead } from '@shared/homestead';
import { flags, group, rng, vary, pick, bx, PAL, WARM } from './game/homestead/paint.js';
import * as P from './game/homestead/pieces.js';
import * as A from './game/homestead/areas.js';
import { buildCabin } from './game/homestead/cabin.js';
import { buildInterior } from './game/homestead/interior.js';
import * as FK from './game/homestead/furniture-kit.js';
import { registerPack, setLang } from './i18n.js';

// the Vietnamese texts (a sign's words): the labs do not run i18n-load.js, only the bundled pack is needed
const viPacks = import.meta.glob('../../shared/i18n/vi/*.json', { eager: true, import: 'default' });
registerPack('vi', Object.fromEntries(Object.entries(viPacks).map(([f, v]) => [f.split('/').pop().replace(/\.json$/, ''), v])));
setLang('vi');

const Q = new URLSearchParams(location.search);
const QUALITIES = ['low', 'medium', 'high'];
if (QUALITIES.includes(Q.get('q'))) { try { Settings.set('quality', Q.get('q')); } catch (_) { /* keep */ } }

const engine = gpuWanted(pageGpuFacts()).want ? await createGameEngine(document.getElementById('stage')) : createEngine(document.getElementById('stage'));
if (!engine) throw new Error('WebGL không chạy được');
setEngine(engine);
const world = new World('home-lab');
kit.setRoot(world.staticRoot);

const data = homestead(), cabinData = data.buildings.cabin;
const D2R = Math.PI / 180, ZOOM_K = 2.2; // items' zoom × this: a pair fills the view

/* ── The ground: the yard's grass (2 m tiles in its tones), baked by the world ── */
{
  const r = rng(5);
  flags.cast = false;
  for (let x = -24; x <= 42; x += 2) for (let z = -16; z <= 16; z += 2) bx(world.staticRoot, vary(pick(PAL.grass, r), r, 0.03), x, -0.3, z, 2.02, 0.3, 2.02);
  for (let x = 2; x <= 38; x += 1.2) bx(world.staticRoot, pick(PAL.dirt, r), x, -0.02, 0.2, 1.22, 0.04, 1.4); // a path between the two rows
  flags.cast = true;
}
world.finalize();
world.mount(engine.scene);
setWorld(world);

/* ── What is shown: cells of old pieces, the new items next to them ── */
const root = new THREE.Group(); root.name = 'home-lab'; engine.scene.add(root);
const density = () => Math.min(1, (Settings.qualityProfile().scenery || 70) / 90); // homestead/index.js: low 0.5, medium 0.78, high 1
/** A yard builder called as homestead/index.js calls it: a group at the piece (turned), the piece at its origin. */
function piece(parent, fn, p) {
  const g = group(parent, p.x, p.y || 0, p.z, (p.rot || 0) * D2R);
  fn(g, { ...p, x: 0, z: 0 }, rng(Math.floor(p.x * 31 + p.z * 17) + 5), { H: parent, density: density(), fruits: [] });
  return g;
}
/** A furniture builder at [x, y, z], turned by ry (degrees; -90 faces +z). */
function thing(parent, fn, at, ry = 0) {
  const g = group(parent, at[0], 0, at[2], ry * D2R);
  fn(g, [0, at[1], 0]);
  return g;
}

// Yard cells: centre, the old pieces, the new ones (focus = between the new one and its old neighbour)
const CELLS = [
  { id: 'dogs', at: [8, -6], old: [[P.hutch, { x: -2.6, z: 0, w: 2, d: 2.2 }], [P.coop, { x: 3.4, z: -0.2, w: 2.6, d: 2.4 }]] },
  { id: 'cats', at: [20, -6], old: [[P.bench, { x: -0.8, z: 0, rot: 0 }]] },
  { id: 'water', at: [32, -6], old: [[P.well, { x: 0, z: 0 }]] },
  { id: 'mail', at: [8, 6], old: [[P.lamp, { x: -1.1, z: 0.2 }], [A.sign, { x: 0.4, z: -1.6, text: 'home.plotSign' }]] },
  { id: 'wood', at: [20, 6], old: [[P.logs, { x: -1.1, z: -0.6 }], [P.crates, { x: -1.0, z: 1.5 }]] },
  { id: 'flowers', at: [32, 6], old: [[P.flowers, { x: -1.6, z: -0.2, variant: 'tulip' }], [P.flowers, { x: -1.5, z: 1.3 }], [P.vegBed, { x: 2.0, z: 0, w: 2.0, d: 2.4 }]] },
];
const YARD = [
  { id: 'doghouse', label: 'Chuồng chó', next: 'chuồng thỏ, chuồng gà', cell: 'dogs', fn: P.doghouse, p: { x: 0.2, z: 0.3 }, mid: [0.4, 0], zoom: 1.5 },
  { id: 'cat_bed', label: 'Ổ mèo', next: 'ghế băng', cell: 'cats', fn: P.catBed, p: { x: 0.7, z: 0.5 }, zoom: 2.8 },
  { id: 'trough', label: 'Máng ăn', next: 'giếng', cell: 'water', fn: P.trough, p: { x: 2.1, z: 0.2 }, zoom: 2.0 },
  { id: 'water_bowl', label: 'Bát nước', next: 'giếng', cell: 'water', fn: P.waterBowl, p: { x: 0.7, z: 1.9 }, zoom: 2.2 },
  { id: 'mailbox', label: 'Hộp thư', next: 'đèn, bảng gỗ', cell: 'mail', fn: P.mailbox, p: { x: 0.5, z: 0.8 }, zoom: 2.0 },
  { id: 'woodpile', label: 'Đống củi', next: 'đống gỗ, thùng', cell: 'wood', fn: P.woodpile, p: { x: 0.9, z: -0.6 }, zoom: 2.1 },
  { id: 'flower_box', label: 'Bồn hoa', next: 'hoa, luống rau', cell: 'flowers', fn: P.flowerBox, p: { x: 0.2, z: 0 }, zoom: 2.0 },
];
// Indoor: the cabin's own floor, far walls and furniture (interior.js); the new things where they would sit by the old
const iz1 = cabinData.z - cabinData.d / 2 + cabinData.wall, ix1 = cabinData.x - cabinData.w / 2 + cabinData.wall, FLOOR = 0.07, COUNTER = 0.94, DESK = FLOOR + 0.78;
const HOME = [
  { id: 'desk', label: 'Bàn viết', next: 'tủ, bàn ăn', fn: FK.desk, at: [-12.55, FLOOR, iz1 + 0.33], ry: -90, focus: [-11.8, -1.6], zoom: 2.4, yaw: 105 },
  { id: 'chalkboard', label: 'Bảng phấn', next: 'bàn ăn, ghế', fn: FK.chalkboard, at: [-9.95, FLOOR, 3.2], focus: [-10.8, 2.2], zoom: 2.4 },
  { id: 'wall_shelf', label: 'Kệ treo', next: 'tủ, kệ bếp', fn: FK.wallShelf, at: [-11.7, 1.62, iz1], ry: -90, focus: [-11.3, -1.9], zoom: 2.6 },
  { id: 'potted_fern', label: 'Chậu dương xỉ', next: 'chậu cây cửa sổ, bếp', fn: FK.pottedFern, at: [-13.7, FLOOR, iz1 + 0.42], focus: [-13.6, -1.9], zoom: 3.0 },
  { id: 'potted_cactus', label: 'Chậu xương rồng', next: 'chậu cây cửa sổ', fn: FK.pottedCactus, at: [-12.15, DESK, iz1 + 0.3], focus: [-12.6, -2.1], zoom: 4.0, yaw: 105 },
  { id: 'diary', label: 'Sổ nhật ký', next: 'bàn viết, chậu cây', fn: FK.diary, at: [-12.85, DESK, iz1 + 0.42], focus: [-12.6, -2.1], zoom: 4.0, yaw: 105 },
  { id: 'broom', label: 'Chổi', next: 'quầy bếp, chậu rửa', fn: FK.broom, at: [-14.3, FLOOR, 2.86], focus: [-14.6, 2.6], zoom: 2.8 },
  { id: 'watering_can', label: 'Bình tưới', next: 'quầy bếp, xô gỗ', fn: FK.wateringCan, at: [-13.95, FLOOR, 0.75], focus: [-14.5, 0.9], zoom: 3.4 },
  { id: 'hammer', label: 'Búa', next: 'quầy bếp (bát, ống đũa)', fn: FK.hammer, at: [-15.0, COUNTER, 1.1], focus: [-15.0, 1.0], zoom: 4.6 },
  { id: 'wood_bucket', label: 'Xô gỗ', next: 'bếp, nồi', fn: FK.woodBucket, at: [-13.85, FLOOR, -0.15], focus: [-14.5, -0.9], zoom: 3.0 },
];
for (const it of YARD) it.where = 'yard';
for (const it of HOME) it.where = 'home';
const ITEMS = [...YARD, ...HOME];
const byId = new Map(ITEMS.map(i => [i.id, i]));
const cellOf = id => CELLS.find(c => c.id === id);
for (const it of YARD) { const c = cellOf(it.cell), m = it.mid || [(it.p.x + (c.old[0][1].x || 0)) / 2, it.p.z / 2]; it.focus = [c.at[0] + m[0], c.at[1] + m[1]]; }

let baked = Q.get('bake') !== '0';
const made = new Set();  // merged geometries this page made (disposed on a rebuild)
const groups = [];       // { id, g, item?: true }
let glowList = [];

/** Fold a group's boxes into one mesh per material (+ a shadow-only mesh), as homestead/index.js bakeRegions does. */
function bake(g) {
  g.updateMatrixWorld(true);
  const list = [];
  g.traverse(o => { if (o.isMesh && canMerge(o) && o.visible) list.push(o); });
  if (!baked || list.length < 2) return;
  const merged = mergeCopies(list, g, () => false);
  for (const o of list) if (o.parent) o.parent.remove(o);
  for (const m of merged) { made.add(m.geometry); g.add(m.userData.shadowOnly ? staticShadowCaster(m) : m); m.matrixAutoUpdate = false; }
  g.updateMatrixWorld(true);
}
const countBoxes = g => { let n = 0; g.traverse(o => { if (o.isMesh) n++; }); return n; };
const trisOf = g => { let n = 0; g.traverse(o => { if (o.isMesh && o.visible && o.layers.isEnabled(0)) { const geo = o.geometry; n += (geo.index ? geo.index.count : geo.attributes.position.count) / 3; } }); return n; };

function clear() {
  for (const { g } of groups) { releaseStaticsUnder(g); root.remove(g); }
  groups.length = 0;
  for (const geo of made) geo.dispose();
  made.clear();
  glowList = [];
}
function build() {
  clear();
  // yard: the old pieces of each cell (one group), then each new item (its own group)
  for (const c of CELLS) {
    const g = group(root, c.at[0], 0, c.at[1]);
    for (const [fn, p] of c.old) piece(g, fn, p);
    for (const lp of c.old.filter(([fn]) => fn === P.lamp)) { // the lamp's lantern: the yard's warm glow (ambience glowMats 'lamp')
      const m = new THREE.Mesh(kit.G.box(0.2, 0.34, 0.2), WARM()); m.position.set(lp[1].x + 0.78, 2.04 + 0.17, lp[1].z); g.add(m);
    }
    bake(g); groups.push({ id: 'old:' + c.id, g });
  }
  for (const it of YARD) {
    const c = cellOf(it.cell), g = group(root, c.at[0], 0, c.at[1]);
    piece(g, it.fn, it.p);
    it.boxes = countBoxes(g); bake(g); groups.push({ id: it.id, g, item: true });
  }
  // inside: the cabin's floor and far walls (the dollhouse view), its furniture and its two glows
  {
    const g = group(root);
    const cabin = buildCabin(cabinData);
    g.add(cabin.still);
    const inner = group(g), interior = buildInterior(inner, cabinData);
    for (const gl of interior.glows) {
      const m = new THREE.Mesh(kit.G.box(...gl.size), gl.lantern ? WARM() : kit.customMat('glow|fire', () => { const x = kit.mat(0xff9a3a).clone(); x.emissive.setHex(0xff7a1a); x.emissiveIntensity = 1.3; return x; }));
      m.position.set(gl.x, gl.y + gl.size[1] / 2, gl.z); g.add(m);
    }
    bake(g); groups.push({ id: 'old:cabin', g });
  }
  for (const it of HOME) {
    const g = group(root);
    thing(g, it.fn, it.at, it.ry || 0);
    it.boxes = countBoxes(g); bake(g); groups.push({ id: it.id, g, item: true });
  }
  root.updateMatrixWorld(true);
  for (const it of ITEMS) it.stat = null;
}

/* ── Stats: an item drawn alone (everything else hidden), renderer.info of the second frame (the shadow cache settled) ── */
function measureItem(id) {
  const it = byId.get(id), own = groups.find(x => x.id === id);
  if (!it || !own) return null;
  const was = groups.map(x => x.g.visible), sw = world.staticRoot.visible, before = current;
  current = id; setCam(); // framed as when it is picked: what is off screen is culled and costs nothing
  groups.forEach(x => { x.g.visible = x === own; });
  world.staticRoot.visible = false;
  engine.render(); engine.render();
  const st = engine.drawStats();
  groups.forEach((x, i) => { x.g.visible = was[i]; });
  world.staticRoot.visible = sw;
  if (before !== id) { current = before; setCam(); }
  let meshes = 0; own.g.traverse(o => { if (o.isMesh) meshes++; });
  it.stat = { boxes: it.boxes, meshes, calls: st.calls, tris: st.triangles, ownTris: trisOf(own.g) };
  return it.stat;
}
function measureAll() { for (const it of ITEMS) measureItem(it.id); engine.render(); showMeter(); return ITEMS.map(it => ({ id: it.id, ...it.stat })); }

/* ── Sky, camera ─────────────────────────────────────────────── */
let night = Q.get('night') === '1';
function applySky() {
  const L = night ? LOOK.night : LOOK.day;
  engine.scene.background.setHex(L.sky);
  if (engine.scene.fog) engine.scene.fog.color.setHex(L.sky);
  engine.sun.color.setHex(L.sun); engine.sun.intensity = L.sunI;
  engine.hemi.color.setHex(L.hemiSky); engine.hemi.groundColor.setHex(L.hemiGround); engine.hemi.intensity = L.hemiI;
  engine.sunOffset.set(...(night ? [14, 34, 16] : [28, 30, 12])); // the game's sun (ambience sunOffsetAt): in front, on the viewer's side
  for (const [key, m] of glowMats) if (key === 'lamp' || key === 'nightlamp' || key.startsWith('lamp:')) m.emissiveIntensity = 0.4 + 1.8 * L.night; // as ambience.js does
}
let current = byId.has(Q.get('item')) ? Q.get('item') : ITEMS[0].id;
const view = { yaw: Q.get('yaw') ? +Q.get('yaw') : null, pitch: +(Q.get('pitch') ?? 35), zoom: +(Q.get('zoom') || 1) }; // yaw null: the item's own (49: the game's camera)
function setCam() {
  const it = byId.get(current), [fx, fz] = it.focus, target = new THREE.Vector3(fx, it.where === 'home' ? 0.8 : 0.6, fz);
  const y = (view.yaw ?? it.yaw ?? 49) * D2R, p = view.pitch * D2R, d = 50;
  engine.setCameraType('ortho');
  engine.setView({ pos: target.clone().add(new THREE.Vector3(Math.cos(p) * Math.cos(y) * d, Math.sin(p) * d, Math.cos(p) * Math.sin(y) * d)), target });
  engine.setZoom(engine.baseZoom * it.zoom * ZOOM_K * view.zoom);
  const c = engine.controls;
  Object.assign(c, { enabled: true, enableZoom: true, minPolarAngle: 0.15, maxPolarAngle: 1.5, enableDamping: false });
  c.update();
  engine.followSun(fx, fz);
}

/* ── Panel ──────────────────────────────────────────────────── */
const panel = document.getElementById('panel');
function render() {
  const btn = it => `<button type="button" data-item="${it.id}" title="cạnh: ${it.next}">${it.label}</button>`;
  panel.innerHTML = `
  <b class="title">Đồ nhà mới (${ITEMS.length}) cạnh đồ cũ</b>
  <h3>Ngoài sân (pieces.js)</h3>
  <div class="btns">${YARD.map(btn).join('')}</div>
  <h3>Trong nhà (furniture-kit.js)</h3>
  <div class="btns">${HOME.map(btn).join('')}</div>
  <div class="desc" id="desc"></div>
  <h3>Mức đồ họa</h3>
  <div class="btns">${QUALITIES.map(q => `<button type="button" data-q="${q}">${q}</button>`).join('')}</div>
  <h3>Xem</h3>
  <div class="btns">
    <button type="button" data-opt="night">Đêm</button>
    <button type="button" data-opt="bake">Gộp như trong game</button>
    <button type="button" data-opt="turn">Xoay quanh</button>
    <button type="button" data-opt="measure">Đo lại</button>
  </div>`;
  sync();
}
let turning = Q.get('turn') === '1';
panel.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.item) select(d.item);
  else if (d.q) setQuality(d.q);
  else if (d.opt === 'night') { night = !night; applySky(); sync(); }
  else if (d.opt === 'bake') { baked = !baked; build(); measureAll(); sync(); }
  else if (d.opt === 'turn') { turning = !turning; sync(); }
  else if (d.opt === 'measure') { measureAll(); sync(); }
});
function sync() {
  const q = Settings.get('quality');
  panel.querySelectorAll('[data-item]').forEach(b => b.classList.toggle('on', b.dataset.item === current));
  panel.querySelectorAll('[data-q]').forEach(b => b.classList.toggle('on', b.dataset.q === q));
  const on = (k, v) => { const b = panel.querySelector(`[data-opt="${k}"]`); if (b) b.classList.toggle('on', v); };
  on('night', night); on('bake', baked); on('turn', turning);
  const it = byId.get(current), d = document.getElementById('desc');
  if (d && it) d.textContent = `${it.label} (${it.id}) — đứng cạnh: ${it.next}.`;
  showMeter();
}
if (Q.get('hud') === '0') { panel.style.display = 'none'; document.getElementById('meter').style.display = 'none'; }

const live = { calls: 0, tris: 0 };
function showMeter() {
  const el = document.getElementById('meter');
  if (!el) return;
  const row = it => { const s = it.stat || {}; return `<tr${it.id === current ? ' class="on"' : ''}><td>${it.id}</td><td>${it.boxes ?? '–'}</td><td>${s.calls ?? '–'}</td><td>${s.tris ?? '–'}</td></tr>`; };
  el.innerHTML = `<b>Cả cảnh:</b> ${live.calls} lệnh vẽ · ${live.tris} tam giác<br>
    Mức: ${Settings.get('quality')} · ${baked ? 'đã gộp' : 'chưa gộp'} · ${engine.backend === 'webgpu' ? 'WebGPU' : 'WebGL'}
    <table><tr><th>món (vẽ riêng)</th><th>hộp</th><th>lệnh vẽ</th><th>tam giác</th></tr>${ITEMS.map(row).join('')}</table>`;
}

function select(id) { if (!byId.has(id)) return; current = id; setCam(); sync(); }
function setQuality(q) { if (!QUALITIES.includes(q)) return; Settings.set('quality', q); build(); measureAll(); sync(); }

/* ── Frame: the page's one loop runs the frame hooks, as the other labs ── */
let paused = false, last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (paused) return;
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  if (turning) { view.yaw = ((view.yaw ?? byId.get(current).yaw ?? 49) + dt * 12) % 360; setCam(); }
  engine.controls.update();
  runFrameHooks(now);
  const t = engine.controls.target;
  engine.followSun(t.x, t.z);
  engine.render();
  const st = engine.drawStats(); live.calls = st.calls; live.tris = st.triangles;
}

applySky();
build();
setCam();
render();
measureAll();
setCam();
window.__homelab = {
  ready: true, engine,
  items: ITEMS.map(i => ({ id: i.id, where: i.where, label: i.label, next: i.next })),
  select,
  cam(o = {}) { for (const k of ['yaw', 'pitch', 'zoom']) if (o[k] !== undefined) view[k] = o[k] === null ? (k === 'yaw' ? null : view[k]) : +o[k]; setCam(); },
  night(on) { night = !!on; applySky(); sync(); },
  quality: setQuality,
  bake(on) { baked = !!on; build(); measureAll(); sync(); },
  stats: id => (id ? measureItem(id) : measureAll()),
  all: () => ITEMS.map(it => ({ id: it.id, ...(it.stat || measureItem(it.id)) })),
  /** Select `id`, place the camera, draw once and hold (a still picture for a script). */
  shoot(id, o = {}) {
    paused = true; turning = false;
    if (o.night !== undefined) { night = !!o.night; applySky(); }
    for (const k of ['yaw', 'pitch', 'zoom']) if (o[k] !== undefined) view[k] = o[k] === null ? (k === 'yaw' ? null : view[k]) : +o[k];
    current = byId.has(id) ? id : current; setCam(); sync();
    const t = engine.controls.target; engine.followSun(t.x, t.z);
    engine.render(); engine.render();
    const st = engine.drawStats(); live.calls = st.calls; live.tris = st.triangles; showMeter();
    return { calls: st.calls, tris: st.triangles };
  },
  resume() { paused = false; },
};
requestAnimationFrame(frame);
