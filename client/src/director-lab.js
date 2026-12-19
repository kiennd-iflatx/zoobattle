/**
 * Phòng thử đạo diễn máy quay (dev, built but not linked): the live view's film director (game/live-view/director) on
 * the real homestead yard (homestead/index.js attachHomestead, the same build as the game's), with Nana (characters/
 * nana.js) living a made-up day: yawning on the porch, watering the pumpkins, feeding the hens, cooking inside (the
 * dollhouse view opens the cabin), a guest walking in from the gate to chat with her, reading and sitting on the porch
 * at dusk, writing her diary at night, then a new day (black). Fake chat lines come in now and then. The director
 * that runs is the real one (live.js startDirector with the lab's own clock); every cut is listed with its reason.
 *
 *   ?speed=4  &seed=1  &hud=0  &shot=EST|WIDE|MED|CLOSE|INSERT|OTS|FOLLOW (forced and locked)  &q=low|medium|high
 *
 * window.__dirlab (for scripts): start(), stop(), speed(k), force(type), lock(on), hint({ mood, focus }), chat(text?),
 * guest(), goto(beatName), advance(sec) (fast, renders once at the end), render(), log(), stats(), shot(), state(),
 * perf(sec) → Promise<{ frames, ms, p95, calls, tris }>, beats.
 * The page's one frame loop runs the frame hooks (game/frame-hooks.js), as the other labs do.
 */
import './engine/look.js'; // three draws as r128 did (colours, lights): before anything makes a colour
import './styles/tokens.css';
import { createEngine, createGameEngine } from './engine/engine.js';
import { gpuWanted, pageGpuFacts } from './engine/renderer-choice.js';
import { kit, B } from './engine/kit.js';
import { setEngine, setWorld } from './game/state.js';
import { World, personModel, setPersonAI } from './game/world.js';
import { PersonAI } from './game/ai.js';
import './game/content.js';
import './game/species.js';
import './game/species-voxel.js';
import './game/species-extra.js';
import './game/life-acts.js';
import { LOOK, glowMats } from './game/ambience.js';
import { Settings } from './game/settings.js';
import { runFrameHooks, onFrame } from './game/frame-hooks.js';
import { createFilmLook, mountFilmPanel } from './game/live-view/film/index.js';
import { updateFx } from './game/fx.js';
import { attachHomestead } from './game/homestead/index.js';
import { rng, PAL, vary, pick } from './game/homestead/paint.js';
import { app } from './game/player.js';
import { characterLook } from './game/characters/character-model.js';
import { startDirector, readGameState } from './game/live-view/director/live.js';
import { SHOT_IDS, SHOTS, MOODS } from './game/live-view/director/shots.js';
import { registerPack, setLang } from './i18n.js';

// the Vietnamese texts (a sign's words): the labs do not run i18n-load.js, only the bundled pack is needed
const viPacks = import.meta.glob('../../shared/i18n/vi/*.json', { eager: true, import: 'default' });
registerPack('vi', Object.fromEntries(Object.entries(viPacks).map(([f, v]) => [f.split('/').pop().replace(/\.json$/, ''), v])));
setLang('vi');

const Q = new URLSearchParams(location.search);
if (['low', 'medium', 'high'].includes(Q.get('q'))) { try { Settings.set('quality', Q.get('q')); } catch (_) { /* keep */ } }
setPersonAI(PersonAI);

const stage = document.getElementById('stage');
const engine = gpuWanted(pageGpuFacts()).want ? await createGameEngine(stage) : createEngine(stage);
if (!engine) throw new Error('WebGL không chạy được');
setEngine(engine);
const world = new World('director-lab');
kit.setRoot(world.staticRoot);
{ // the land round the yard (the homestead's slab stands on it), in the yard's grass tones
  const r = rng(11);
  for (let x = -90; x <= 80; x += 10) for (let z = -80; z <= 80; z += 10) B(10.02, 0.3, 10.02, vary(pick(PAL.grass, r), r, 0.03), x, -0.32, z);
}
world.finalize();
world.mount(engine.scene);
setWorld(world);
app.screen = 'game';
const yard = attachHomestead(world, { spawn: { x: -0.8, z: 0.9 } }, { app, UI: null }); // origin (0, 0): the data's metres are the world's

/* ── People: Nana (the page's player) and a guest (a person of the game) ── */
const DEF = { r: 0.36, heading: 0, vel: 0, stride: 0, amp: 0, state: 'stand', act: null, posture: null, place: null, overlay: null, tempItem: null, carry: null, seat: null, groundY: 0, ph: 0.4, _rigid: true };
const nana = Object.assign(personModel(characterLook('nana')), { ...DEF, sp: { y: 0 }, name: 'Nana', id: 'nana' });
world.dynamicRoot.add(nana.g);
app.player = nana;
const GUEST_LOOK = { shirt: 0x4f86c6, pants: 0x46506b, hair: 0x3b2716, hairStyle: 'short', skin: 0xe2ad83, girl: false, eyes: 'brown', face: 'plain' };
const guest = Object.assign(personModel(GUEST_LOOK), { ...DEF, sp: { y: 0 }, name: 'Khách', id: 'khach', ph: 1.7 });
guest.g.visible = false;
world.dynamicRoot.add(guest.g);

/* ── The made-up day (sim seconds; at ×1 about four and a half minutes) ── */
const PI = Math.PI, EAST = 0, WEST = PI, SOUTH = -PI / 2; // headings: EAST walks +x, SOUTH walks +z
const PORCH = [-6.9, 0.7], STEPS = [-5.3, 0.5];
const BEATS = [
  { name: 'morning', phase: 'morning', at: PORCH, face: EAST },
  { act: 'life_yawn', sec: 7, label: 'ngáp trên hiên' },
  { say: 'Chào buổi sáng cả nhà!', sec: 3 },
  { name: 'garden', from: [STEPS, EAST], walk: [STEPS, [-3.9, -1.6], [-3.6, -4.8], [-18.6, -4.8], [-18.6, -10.2]], label: 'ra vườn bí' },
  { act: 'life_water', sec: 16, face: EAST, label: 'tưới bí' },
  { walk: [[-18.6, -4.8], [-3.6, -4.8], [-3.6, -1.4], [-4.8, 1.6], [-4.8, 9.0], [-4.8, 10.6], [-9.2, 11.0]], label: 'sang chuồng gà' },
  { act: 'life_feed_hens', sec: 14, face: WEST, label: 'cho gà ăn' },
  { name: 'cook', from: [[-4.8, 10.6], SOUTH], walk: [[-4.8, 10.6], [-4.8, 9.0], [-4.8, 1.6], [-6.1, -0.2], [-9, -0.2], [-10.3, -0.2], [-13.3, -1.3]], label: 'vào bếp' },
  { act: 'life_cook', sec: 14, face: WEST, label: 'nấu ăn' },
  { act: 'life_stir', sec: 12, face: WEST, label: 'khuấy nồi', say: ['Thơm quá đi!', 3, 5] },
  { walk: [[-10.3, -0.2], [-9, -0.2], [-6.1, -0.2], [-5.2, 0.4]], label: 'ra hiên' },
  { name: 'guest', from: [[-5.2, 0.4], EAST], phase: 'afternoon', face: EAST, guest: 'come' },
  { waitGuest: true, label: 'có khách' },
  { talk: [['g', 'Chào Nana! Vườn nhà bạn đẹp quá.', 3.5], [null, 1], ['n', 'Cảm ơn bạn! Vào uống trà nhé?', 4], [null, 1.2], ['g', 'Hôm nay mình bận mất rồi.', 3], [null, 0.8], ['n', 'Vậy hẹn hôm khác nha!', 3.2]], label: 'trò chuyện' },
  { act: 'life_clap', sec: 4, label: 'vỗ tay' },
  { guest: 'go', walk: [[-6.3, 0.9]], label: 'về hiên' },
  { act: 'life_read', sec: 16, face: EAST, label: 'đọc sách' },
  { name: 'evening', from: [[-6.3, 0.9], EAST], phase: 'evening' },
  { act: 'life_sit_porch', posture: true, sec: 18, face: EAST, label: 'ngồi hiên' },
  { name: 'night', from: [[-6.3, 0.9], EAST], phase: 'night' },
  { walk: [[-6.1, -0.2], [-9, -0.2], [-10.3, -0.2], [-11.4, -0.35]], label: 'vào nhà' },
  { act: 'life_write', sec: 16, face: SOUTH, label: 'viết nhật ký' },
  { act: 'life_yawn', sec: 6, label: 'buồn ngủ' },
  { name: 'newday', newDay: true },
];
const SPEED = 1.25, GUEST_SPEED = 1.3, GATE = [31.5, 0.3], GUEST_STOP = [-3.5, 0.5];
const PHASES = ['morning', 'afternoon', 'evening', 'night'];
const SKY = { morning: 'day', afternoon: 'warm', evening: 'golden', night: 'night' };

const sim = { t: 0, beat: -1, left: 0, route: null, talk: null, talkI: 0, sayAt: null, day: 1, phase: 'morning', speaking: { nana: null, guest: null }, guest: null, chatAt: 25 };
const chatRnd = rng(Number(Q.get('seed')) || 7);
const CHAT_LINES = ['Nana ơi hôm nay nấu gì thế?', 'Gà nhà Nana béo quá!', 'Chào buổi sáng ạ', 'Cho xem vườn bí với', 'Nana dễ thương ghê', 'Hôm nay trời đẹp nhỉ', 'Mèo đâu rồi Nana?'];
const chatLog = [];

const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const headTo = (dx, dz) => Math.atan2(-dz, dx); // the heading that walks (dx, dz) (game/nav.js: x += cos h, z -= sin h)
/** Step a person along a route (a list of [x, z]); true once at its end. */
function walkStep(a, route, speed, dt) {
  if (!route || !route.length) { a.vel = 0; return true; }
  const p = a.g.position, [tx, tz] = route[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d < 0.12) { route.shift(); if (!route.length) { a.vel = 0; return true; } return false; }
  const want = headTo(dx, dz), turn = wrapA(want - a.heading);
  a.heading += Math.max(-6 * dt, Math.min(6 * dt, turn));
  const v = Math.abs(turn) > 1.2 ? speed * 0.3 : speed, s = Math.min(d, v * dt);
  p.x += dx / d * s; p.z += dz / d * s; a.vel = v;
  return false;
}
function turnTo(a, h, dt) { a.heading += Math.max(-4 * dt, Math.min(4 * dt, wrapA(h - a.heading))); }
function say(who, text, sec) { sim.speaking[who] = text ? { text, until: sim.t + sec } : null; }

function setSky(phase) {
  const L = LOOK[SKY[phase] || 'day'];
  engine.scene.background.setHex(L.sky);
  if (engine.scene.fog) engine.scene.fog.color.setHex(L.sky);
  engine.sun.color.setHex(L.sun); engine.sun.intensity = L.sunI;
  engine.hemi.color.setHex(L.hemiSky); engine.hemi.groundColor.setHex(L.hemiGround); engine.hemi.intensity = L.hemiI;
  engine.sunOffset.set(...(phase === 'night' ? [14, 34, 16] : phase === 'evening' ? [30, 16, 18] : [28, 30, 12]));
  for (const [key, m] of glowMats) if (key === 'lamp' || key === 'nightlamp' || key.startsWith('lamp:')) m.emissiveIntensity = 0.4 + 1.8 * (L.night || 0);
}
function place(a, [x, z], h) { a.g.position.set(x, 0, z); if (h != null) a.heading = h; a.g.rotation.y = a.heading; }

function startBeat(i) {
  sim.beat = i % BEATS.length;
  const b = BEATS[sim.beat];
  nana.act = null; nana.posture = null; sim.route = null; sim.talk = null; sim.sayAt = null;
  if (b.phase) { sim.phase = b.phase; setSky(b.phase); }
  if (b.at) place(nana, b.at, b.face);
  if (b.act) { nana.act = b.act; if (b.posture) nana.posture = b.act; sim.left = b.sec; if (b.say) sim.sayAt = { t: sim.t + b.say[2], text: b.say[0], sec: b.say[1] }; }
  if (b.say && !b.act) { say('nana', b.say, b.sec); sim.left = b.sec + 0.6; }
  if (b.walk) sim.route = b.walk.map(p => [...p]);
  if (b.guest === 'come') { place(guest, GATE, WEST); guest.g.visible = true; sim.guest = { route: [GUEST_STOP.slice()] }; if (!world.people.includes(guest)) world.people.push(guest); }
  if (b.guest === 'go') sim.guest = { route: [[2, 0.4], GATE.slice(), [40, 0.3]], leaving: true };
  if (b.talk) { sim.talk = b.talk; sim.talkI = -1; sim.left = 0; }
  if (b.newDay) { sim.day++; sim.phase = 'morning'; sim.left = 0; }
  if (!b.act && !b.walk && !b.talk && !b.waitGuest && !(b.say && !b.act)) sim.left = 0.5;
}
function simStep(dt) {
  sim.t += dt;
  const b = BEATS[sim.beat];
  if (b.face != null && !sim.route) turnTo(nana, b.face, dt);
  let done = false;
  if (sim.route) done = walkStep(nana, sim.route, SPEED, dt);
  else if (b.waitGuest) done = !sim.guest || !sim.guest.route.length;
  else if (sim.talk) {
    sim.left -= dt;
    if (sim.left <= 0) {
      sim.talkI++;
      const line = sim.talk[sim.talkI];
      if (!line) done = true;
      else { const [who, text, sec] = line; if (who) say(who === 'n' ? 'nana' : 'guest', text, sec); sim.left = who ? sec : text; }
    }
  } else { sim.left -= dt; done = sim.left <= 0; }
  if (sim.sayAt && sim.t >= sim.sayAt.t) { say('nana', sim.sayAt.text, sim.sayAt.sec); sim.sayAt = null; }
  // the guest walks on their own
  if (sim.guest) {
    const g = sim.guest;
    if (walkStep(guest, g.route, GUEST_SPEED, dt)) {
      if (g.leaving) { guest.g.visible = false; const i = world.people.indexOf(guest); if (i >= 0) world.people.splice(i, 1); sim.guest = null; }
      else { const p = guest.g.position, n = nana.g.position; turnTo(guest, headTo(n.x - p.x, n.z - p.z), dt); }
    }
    if (sim.talk || (BEATS[sim.beat].waitGuest && guest.vel === 0)) { const p = guest.g.position, n = nana.g.position; turnTo(nana, headTo(p.x - n.x, p.z - n.z), dt); }
  }
  // fake chat lines from the viewers, now and then (seeded)
  if (sim.t >= sim.chatAt) { pushChat(CHAT_LINES[Math.floor(chatRnd() * CHAT_LINES.length)]); sim.chatAt = sim.t + 28 + chatRnd() * 30; }
  for (const who of ['nana', 'guest']) if (sim.speaking[who] && sim.t > sim.speaking[who].until) sim.speaking[who] = null;
  PersonAI.pose(nana, dt, sim.t);
  if (guest.g.visible) PersonAI.pose(guest, dt, sim.t);
  if (done) startBeat(sim.beat + 1);
}

/* ── The director: the real one, with the lab's clock and speech ── */
const cuts = [];
const ctl = startDirector({
  seed: Number(Q.get('seed')) || 1, engine, world, stage, hook: false, wire: false,
  read: () => ctlRead(),
  onCut(e) { cuts.push(e); if (cuts.length > 400) cuts.shift(); drawLog(); },
});
/** What the director reads: the game's own reader on the lab's Nana, with the lab's clock and speech (sim time). */
function ctlRead() {
  const st = readGameState({ me: nana, world, clock: { day: sim.day, phase: sim.phase }, inRoom: app.inRoom });
  if (!st) return null;
  st.nana.talking = !!sim.speaking.nana;
  for (const p of st.people) if (p.id === 'khach') p.talking = !!sim.speaking.guest;
  return st;
}
function pushChat(text) {
  chatLog.push({ t: sim.t, text }); if (chatLog.length > 20) chatLog.shift();
  ctl.event({ kind: 'chat' });
  drawLog();
}

/* ── Panel ── */
const panel = document.getElementById('panel'), tagEl = document.getElementById('tag'), subEl = document.getElementById('sub');
let running = Q.get('run') !== '0', speed = Number(Q.get('speed')) || 1, lockOn = false;
const NAMES = { EST: 'Toàn cảnh', WIDE: 'Rộng', MED: 'Trung', CLOSE: 'Cận', INSERT: 'Đặc tả', OTS: 'Qua vai', FOLLOW: 'Theo' };
const REASONS = { start: 'mở đầu', force: 'bấm nút', 'move-start': 'bắt đầu đi', 'move-stop': 'dừng lại', 'line-end': 'hết câu', 'guest-in': 'khách tới gần', 'guest-out': 'khách đi', 'exit-frame': 'ra khỏi khung', hidden: 'bị che', 'hold-max': 'giữ quá lâu', 'insert-end': 'hết cảnh chèn', day: 'sang ngày mới' };
const reasonText = r => REASONS[r] || r.replace(/^act-start:/, 'bắt đầu ').replace(/^act-end:/, 'xong ').replace(/^event:chat/, 'chat bất ngờ').replace(/^event:guest/, 'khách tới').replace(/^place:/, 'đổi nơi → ').replace(/^phase:/, 'đổi buổi → ').replace(/^no-fit:/, 'góc không hợp cảnh ');
panel.innerHTML = `
  <b class="title">Đạo diễn máy quay (live)</b>
  <div class="btns">
    <button type="button" data-run>Chạy</button>
    <button type="button" data-speed="1">×1</button><button type="button" data-speed="4">×4</button>
  </div>
  <h3>Góc máy (cắt ngay)</h3>
  <div class="btns">${SHOT_IDS.map(id => `<button type="button" data-shot="${id}" title="${SHOTS[id].use}">${id} · ${NAMES[id]}</button>`).join('')}<button type="button" data-lock>Khoá góc</button></div>
  <h3>Gợi ý của não (mood)</h3>
  <div class="btns">${Object.keys(MOODS).map(m => `<button type="button" data-mood="${m}">${m}</button>`).join('')}<button type="button" data-focus>focus: khách</button></div>
  <h3>Sự kiện</h3>
  <div class="btns"><button type="button" data-chat>Chat giả</button><button type="button" data-goto="guest">Khách tới</button><button type="button" data-goto="cook">Vào bếp</button><button type="button" data-goto="evening">Chiều tối</button><button type="button" data-goto="newday">Sang ngày</button></div>
  <h3>Đang chiếu</h3>
  <div class="stat" id="now"></div>
  <h3>Các lần cắt (vì sao)</h3>
  <ol id="log" reversed></ol>
  <section id="film-panel"></section>`;
panel.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.run !== undefined) running = !running;
  else if (d.speed) speed = +d.speed;
  else if (d.shot) ctl.director.force(d.shot);
  else if (d.lock !== undefined) { lockOn = !lockOn; ctl.director.lock(lockOn); }
  else if (d.mood) ctl.hint({ mood: d.mood });
  else if (d.focus !== undefined) ctl.hint({ focus: ctl.director.current && ctl.director.current.subject === 'khach' ? null : 'khach' });
  else if (d.chat !== undefined) pushChat(CHAT_LINES[Math.floor(chatRnd() * CHAT_LINES.length)]);
  else if (d.goto) goto(d.goto);
  syncPanel();
});
function syncPanel() {
  panel.querySelectorAll('button').forEach(b => {
    const d = b.dataset;
    b.classList.toggle('on', (d.run !== undefined && running) || (d.speed && +d.speed === speed) || (d.lock !== undefined && lockOn) || (d.mood && d.mood === ctl.director.mood) || (!!d.shot && !!ctl.director.current && d.shot === ctl.director.current.type));
  });
}
function drawLog() {
  const el = document.getElementById('log');
  if (!el) return;
  el.innerHTML = cuts.slice(-16).reverse().map(c => `<li><b>${c.t.toFixed(1)}s</b> ${c.from || '–'} → <b>${c.to}</b> <i>${reasonText(c.reason)}${c.transition !== 'cut' ? ` (${c.transition === 'fade' ? 'mờ dần' : c.transition === 'black' ? 'tối đen' : c.transition})` : ''}${c.turn != null && c.transition === 'cut' ? ` · ${c.turn}°` : ''}${c.wait != null ? ` · chờ ${c.wait}s` : ''}</i></li>`).join('');
}
const meter = { ms: 0, calls: 0, tris: 0, n: 0, acc: 0 };

/* ── The film look (game/live-view/film): the live tab's picture; each cut tells it the shot, each part of the day its hour ── */
const film = createFilmLook(engine); // its own frame hook (runFrameHooks below, before draw)
const PHASE_HOUR = { morning: 8, noon: 12, afternoon: 16, evening: 18.5, night: 22 };
let filmPhase = null;
mountFilmPanel(document.getElementById('film-panel'), film, { measure: () => meter });
onFrame('dirlab.film', () => {
  const cur = ctl.director.current;
  film.setShot(cur ? cur.type : 'WIDE');
  if (sim.phase !== filmPhase) { filmPhase = sim.phase; if (PHASE_HOUR[sim.phase] !== undefined) film.setHour(PHASE_HOUR[sim.phase]); } // (the panel's hour slider wins until the next part of the day)
}, { order: 999 });
function drawNow(out) {
  const cur = ctl.director.current, st = ctl.stats(), b = BEATS[sim.beat];
  const el = document.getElementById('now');
  const shot = cur ? `${cur.type} · ${NAMES[cur.type]}${cur.subject !== 'nana' ? ' (khách)' : ''}` : '–';
  if (el) el.innerHTML = `${shot} · giữ ${out && out.shot ? out.shot.held.toFixed(1) : 0}s (min ${cur ? cur.holdMin : 0}, đích ${cur ? cur.holdTarget.toFixed(1) : 0})<br>
    Nana: ${b.label || b.name || ''} · ${sim.phase} · ngày ${sim.day} · ${app.inRoom ? 'trong nhà' : 'ngoài sân'} · mood ${ctl.director.mood}<br>
    ${st.cuts} lần cắt · ASL ${st.asl ?? '–'}s · mờ ${st.fades} · đen ${st.blacks} · sự kiện ${st.events} (gộp ${st.merged}, chờ max ${st.eventMaxWait}s)<br>
    ${meter.ms.toFixed(2)} ms/khung · ${meter.calls} lệnh vẽ · ${meter.tris} tam giác · ×${speed} · ${engine.backend}`;
  tagEl.textContent = cur ? `${cur.type}${out && out.transition ? ` · ${out.transition.kind}` : ''}` : '';
  const s = sim.speaking.guest || sim.speaking.nana;
  const text = s ? `${sim.speaking.guest ? 'Khách' : 'Nana'}: ${s.text}` : '';
  if (subEl.textContent !== text) subEl.textContent = text;
}
if (Q.get('hud') === '0') panel.style.display = 'none';
if (Q.get('tag') === '0') tagEl.style.display = 'none';

/* ── Frame: the sim and the director in small steps (fast-forward = more steps), then one draw ── */
const SUB = 1 / 30;
let simOut = null;
const rec = { on: false, cpu: [], dir: [] }; // perf(): the frames' own cost
let useDirector = true, dirMs = 0;
function advanceSim(sec) {
  let left = sec;
  while (left > 1e-6) {
    const dt = Math.min(SUB, left);
    left -= dt;
    simStep(dt);
    if (!useDirector) continue;
    const a = performance.now();
    simOut = ctl.step(dt) || simOut;
    dirMs += performance.now() - a;
  }
}
function draw() {
  const t = engine.controls.target;
  engine.followSun(t.x, t.z);
  engine.render();
}
let last = 0, uiAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  const a = performance.now();
  dirMs = 0;
  if (running) advanceSim(dt * speed);
  runFrameHooks(now);
  updateFx(dt);
  draw();
  const ms = performance.now() - a;
  if (rec.on) { rec.cpu.push(ms); rec.dir.push(dirMs); }
  meter.acc += ms; meter.n++;
  if (now > uiAt) {
    const s = engine.drawStats();
    meter.ms = meter.acc / Math.max(1, meter.n); meter.acc = 0; meter.n = 0; meter.calls = s.calls; meter.tris = s.triangles ?? s.tris ?? 0;
    drawNow(simOut); syncPanel(); uiAt = now + 400;
  }
}

function goto(name) {
  const i = BEATS.findIndex(b => b.name === name);
  if (i < 0) return false;
  const b = BEATS[i];
  if (b.from) place(nana, b.from[0], b.from[1]);
  nana.vel = 0;
  sim.speaking.nana = sim.speaking.guest = null;
  if (name !== 'guest' && sim.guest) { guest.g.visible = false; const k = world.people.indexOf(guest); if (k >= 0) world.people.splice(k, 1); sim.guest = null; }
  if (name === 'cook' || name === 'garden') { sim.phase = 'morning'; setSky('morning'); }
  startBeat(i);
  return true;
}

// start: the first beat, then the shot asked in the address (forced and held), else the director's own
startBeat(0);
for (let i = 0; i < 400 && !(ctl.sight && ctl.sight.ready); i++) { ctl.step(0); if (ctl.sight) ctl.sight.step(25); } // the sight test folded before the first shot
simStep(SUB); simOut = ctl.step(SUB);
if (SHOT_IDS.includes(Q.get('shot'))) { ctl.director.force(Q.get('shot')); lockOn = true; ctl.director.lock(true); simOut = ctl.step(SUB); }
syncPanel(); drawLog(); drawNow(simOut);
requestAnimationFrame(frame);

/**
 * Cost of the page's own frames while the day runs (`warm` s first, not counted: shaders, the sight grid), for `sec` s:
 * { fps, frames, cpu: { mean, median, p95, max } (ms of the frame's JS: the sim, the director, the hooks, the draw
 * submission), director: { mean, p95, max } (ms of the director's own step), calls, tris }. `director: false` leaves
 * the director out (the camera stays where it is): the same frames without it, to compare.
 */
function perf(sec = 4, warm = 1.5, { director = true } = {}) {
  return new Promise(resolve => {
    const was = running; running = true; useDirector = director;
    setTimeout(() => {
      rec.on = true; rec.cpu.length = 0; rec.dir.length = 0;
      const t0 = performance.now();
      setTimeout(() => {
        rec.on = false; running = was; useDirector = true;
        const q = (v, k) => { const g = v.slice().sort((x, y) => x - y); return g.length ? +g[Math.min(g.length - 1, Math.floor(g.length * k))].toFixed(2) : 0; };
        const mean = v => +(v.reduce((x, y) => x + y, 0) / Math.max(1, v.length)).toFixed(3), st = engine.drawStats();
        resolve({ fps: +(rec.cpu.length / ((performance.now() - t0) / 1000)).toFixed(1), frames: rec.cpu.length,
          cpu: { mean: mean(rec.cpu), median: q(rec.cpu, 0.5), p95: q(rec.cpu, 0.95), max: q(rec.cpu, 1) },
          director: { mean: mean(rec.dir), p95: q(rec.dir, 0.95), max: q(rec.dir, 1) }, calls: st.calls, tris: st.triangles ?? st.tris });
      }, sec * 1000);
    }, warm * 1000);
  });
}

window.__dirlab = {
  ready: true, engine, ctl, beats: BEATS.map((b, i) => b.name || `#${i}`),
  start() { running = true; syncPanel(); }, stop() { running = false; syncPanel(); },
  speed(k) { speed = k > 0 ? k : 1; syncPanel(); },
  force(type) { ctl.director.force(type); simOut = ctl.step(SUB) || simOut; draw(); return ctl.director.current; },
  lock(on) { lockOn = !!on; ctl.director.lock(lockOn); syncPanel(); },
  hint: h => ctl.hint(h),
  chat: text => pushChat(text || CHAT_LINES[Math.floor(chatRnd() * CHAT_LINES.length)]),
  guest: () => goto('guest'),
  goto,
  /** Run the day `sec` seconds ahead (fast: no drawing on the way), then draw once. */
  advance(sec) { advanceSim(sec); runFrameHooks(performance.now()); draw(); drawNow(simOut); return ctl.director.current; },
  /** Run until the next cut (at most `max` s): the cut's log entry, the picture drawn on it. */
  nextCut(max = 60) {
    const n0 = cuts.length;
    for (let t = 0; t < max && cuts.length === n0; t += SUB) advanceSim(SUB);
    for (let i = 0; i < 2; i++) { runFrameHooks(performance.now()); draw(); }
    drawNow(simOut);
    return cuts.length > n0 ? cuts[cuts.length - 1] : null;
  },
  render() { runFrameHooks(performance.now()); draw(); },
  /** Why a shot has no clean angle now: each candidate's refusal. */
  explain: type => ctl.director.explain(type, ctlRead()),
  log: () => cuts.slice(),
  stats: () => ctl.stats(),
  shot: () => ctl.director.current,
  state: () => ({ t: sim.t, beat: BEATS[sim.beat].name || BEATS[sim.beat].label || sim.beat, phase: sim.phase, day: sim.day, inRoom: !!app.inRoom, nana: { x: nana.g.position.x, z: nana.g.position.z, act: nana.act }, curtain: simOut ? simOut.curtain : 0 }),
  perf,
  yard,
};
