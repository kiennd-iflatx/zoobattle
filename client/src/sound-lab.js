/**
 * Phòng nghe âm thanh (dev page client/sound-lab.html, also built, not linked from the game): every sample sound
 * candidate (audio/sfx-candidates.js, made by scripts/sfx-prep.js) next to the synth entry, one row per name.
 * "Cùng hiệu ứng" plays the effect that belongs to the moment on a small scene and starts the chosen sound
 * `startMs` before the impact frame, so the peak of the sound lands on the effect (the same lead a caller gets from
 * Sound.atPeak). The pick of each row is kept in localStorage; "Xuất lựa chọn" prints the picks as JSON.
 */
import './engine/look.js'; // three draws as r128 did: before anything makes a colour
import * as THREE from 'three';
import './styles/tokens.css';
import { createEngine, createGameEngine } from './engine/engine.js';
import { gpuWanted, pageGpuFacts } from './engine/renderer-choice.js';
import { kit, B } from './engine/kit.js';
import { setEngine, setWorld } from './game/state.js';
import { World } from './game/world.js';
import { C } from './game/config.js';
import { LOOK } from './game/ambience.js';
import { fxRing, fxPuffs, fxSparks, fxImpact, updateFx } from './game/fx.js';
import { pixelFx } from './game/pixel-fx.js';
import { Sound, SKILL_ELEMENTS, SKILL_PHASES, HIT_KINDS } from './audio/sound.js';
import { CHOSEN, MANIFEST, rateOf } from './audio/sfx-manifest.js';
import { CANDIDATES } from './audio/sfx-candidates.js';

const STORE = 'zoo.soundLab.picks';
const picks = (() => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (_) { return {}; } })();
/** This browser's pick, else what the game plays (CHOSEN; a name left out keeps the synth). */
const pickOf = name => picks[name] || CHOSEN[name] || 'synth';
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(picks)); } catch (_) { /* private mode */ } };

/* ── the little scene ── */
const engine = gpuWanted(pageGpuFacts()).want ? await createGameEngine(document.getElementById('stage')) : createEngine(document.getElementById('stage')); // WebGPU by default, ?gpu=0 classic: (engine/renderer-choice.js)
if (!engine) throw new Error('WebGL không chạy được');
setEngine(engine);
engine.controls.enabled = false;
const world = new World('sound-lab');
kit.setRoot(world.staticRoot);
for (let x = -8; x <= 8; x += 2) for (let z = -6; z <= 6; z += 2) {
  B(2.02, 0.28, 2.02, (Math.round(x / 2) + Math.round(z / 2)) % 5 === 0 ? 0x4f862c : C.GRASS, x, -0.28, z);
}
world.finalize();
world.mount(engine.scene);
setWorld(world);
{
  const L = LOOK.day;
  engine.scene.background.setHex(L.sky);
  if (engine.scene.fog) engine.scene.fog.color.setHex(L.sky);
  engine.sun.color.setHex(L.sun); engine.sun.intensity = L.sunI;
  engine.hemi.color.setHex(L.hemiSky); engine.hemi.groundColor.setHex(L.hemiGround); engine.hemi.intensity = L.hemiI;
  engine.sunOffset.set(-18, 40, -6);
  engine.setCameraType('ortho');
  const target = new THREE.Vector3(0, 0.6, 0);
  engine.setView({ pos: target.clone().add(new THREE.Vector3(14, 15, 16)), target });
  engine.setZoom(engine.fitZoom(9));
  engine.followSun(0, 0);
}

const SUN = 0xffd23f, RED = 0xc8452e, WATER = 0x6cb4e4, DUST = 0xd9c3a0, WHITE = 0xffffff, GREEN = 0x7bbf4a;
const flash = document.getElementById('flash');
function whiteFlash() { flash.style.transition = 'none'; flash.style.opacity = '0.85'; requestAnimationFrame(() => { flash.style.transition = 'opacity .25s'; flash.style.opacity = '0'; }); }

/** The effect of each moment, played at its impact frame (t = 0 of the effect). Names with no visual say so. */
const EFFECT = {
  pop: () => fxPuffs(0, 0, { count: 5, y: 0.5, spread: 0.5, color: WHITE, dur: 0.4, rise: 0.6 }),
  success: () => { fxSparks(0, 1, 0, { count: 10, color: SUN }); fxRing(0, 0, { color: SUN, from: 0.3, to: 1.8, dur: 0.6 }); },
  whoosh: () => fxPuffs(0, 0, { count: 6, y: 0.5, spread: 1.4, color: DUST, dur: 0.5, dir: { x: 1, z: 0 }, rise: 0.2 }),
  fanfare: () => { fxSparks(0, 1.2, 0, { count: 18, color: SUN, speed: 4 }); fxRing(0, 0, { color: SUN, from: 0.3, to: 2.6, dur: 0.8 }); },
  coin: () => fxSparks(0, 1, 0, { count: 6, color: SUN, speed: 2.5 }),
  coin_burst: () => { for (let i = 0; i < 3; i++) fxSparks(0, 0.8, 0, { count: 8, color: i % 2 ? 0xe39a1c : SUN, speed: 4.5, up: 3.5 }); },
  coin_tick: () => fxRing(0, 0, { color: SUN, from: 0.2, to: 0.7, dur: 0.2 }),
  alarm: () => { fxRing(0, 0, { color: RED, from: 0.4, to: 2.8, dur: 0.7 }); fxRing(0, 0, { color: RED, from: 0.4, to: 2.8, dur: 0.7, delay: 0.25 }); },
  click: null,
  thud: () => { fxPuffs(0, 0, { count: 6, y: 0.2, spread: 0.9, color: DUST, dur: 0.6 }); fxRing(0, 0, { color: DUST, from: 0.3, to: 1.2, dur: 0.4 }); },
  heavy_thud: () => { fxImpact(0, 0.6, 0, { size: 1.3, big: true }); fxRing(0, 0, { color: RED, from: 0.5, to: 3, dur: 0.6 }); fxPuffs(0, 0, { count: 10, y: 0.2, spread: 1.6, color: DUST, dur: 0.8 }); },
  tick: () => fxRing(0, 0, { color: WHITE, from: 0.2, to: 0.6, dur: 0.18 }),
  error: () => fxRing(0, 0, { color: RED, from: 0.3, to: 1.2, dur: 0.4 }),
  firework: () => { fxSparks(0, 3, 0, { count: 22, color: 0xff6f91, speed: 5, up: 1, glow: 1 }); fxSparks(0, 3, 0, { count: 16, color: SUN, speed: 3.5, up: 1, glow: 1 }); },
  box_stamp: () => { fxImpact(0, 0.3, 0, { size: 0.9 }); fxRing(0, 0, { color: SUN, from: 0.3, to: 1.6, dur: 0.5 }); },
  box_pop: () => { fxSparks(0, 0.8, 0, { count: 10, color: SUN }); fxRing(0, 0, { color: SUN, from: 0.3, to: 1.4, dur: 0.5 }); },
  egg_crack: () => fxSparks(0, 0.9, 0, { count: 5, color: WHITE, speed: 2, up: 1.5 }),
  egg_hatch: () => { pixelFx('collect-burst', 0, 0, 0, { scale: 1 }); fxRing(0, 0, { color: SUN, from: 0.3, to: 2.2, dur: 0.7 }); },
  splash: () => { fxPuffs(0, 0, { count: 9, y: 0.3, spread: 1.1, color: WATER, dur: 0.6, rise: 1 }); fxRing(0, 0, { color: WATER, from: 0.3, to: 1.6, dur: 0.5 }); },
  slip: () => fxPuffs(0, 0, { count: 6, y: 0.2, spread: 1, color: DUST, dur: 0.6, dir: { x: 1, z: 0 } }),
  bonk: () => { fxImpact(0, 1, 0, { size: 0.9 }); pixelFx('cartoon-pow', 0, 0.4, 0, { scale: 0.8 }); },
  cheer: () => { fxSparks(0, 1.2, 0, { count: 14, color: GREEN, speed: 3.5 }); fxSparks(0, 1.2, 0, { count: 10, color: SUN, speed: 3 }); },
  shutter: () => whiteFlash(),
  chest: () => { fxSparks(0, 0.8, 0, { count: 9, color: SUN, speed: 3, up: 3 }); },
  poof: () => { pixelFx('poof', 0, 0, 0, { scale: 1 }); fxPuffs(0, 0, { count: 8, y: 0.3, spread: 1.2, color: DUST, dur: 0.8 }); },
};

/** What each name is for (the moment it plays in), and the numbers its synth entry takes. */
const MOMENT = {
  pop: ['Bong bóng / chip nảy lên, thú phản ứng (nhẹ, vui)', {}],
  success: ['Làm xong một việc: đổi tên, nhận quà, trả lời đúng', {}],
  whoosh: ['Thú vồ, vung, thú cưỡi lướt qua', {}],
  fanfare: ['Thẻ lớn hiện ra: lên cấp, nâng Đền, thành tựu', {}],
  coin: ['Nhận xu (chữ +N bay lên đầu)', {}],
  coin_burst: ['Xu bắn ra từ nguồn rồi bay vào bộ đếm', {}],
  coin_tick: ['Bộ đếm xu nhảy số (lặp nhanh, cao dần theo k)', { k: 0.5 }],
  alarm: ['Báo động: có kẻ đột nhập, sự kiện sắp bắt đầu', {}],
  click: ['Bấm mọi nút (rất nhiều lần: phải nhẹ). Không có hiệu ứng hình', {}],
  thud: ['Ngã nhẹ, chạm đất: OÁI!, vỏ chuối', {}],
  heavy_thud: ['Cú đập nặng ở đấu trường (ẦM!)', {}],
  tick: ['Nhấp nhẹ: kỹ năng sẵn sàng, đặt đồ khi xây', {}],
  error: ['Việc không làm được (thiếu xu, bị từ chối)', {}],
  firework: ['Pháo hoa nổ: Đêm Nhạc, hộp cầu vồng, Đền lên cấp', {}],
  box_stamp: ['Con dấu đóng xuống thẻ / hộp: nhận thưởng', {}],
  box_pop: ['Hộp quà của người gần đó bật ra', { big: 1 }],
  egg_crack: ['Trứng nứt thêm một vết (cao dần theo k)', { k: 0.5 }],
  egg_hatch: ['Trứng nở, Linh Thú hiện ra', { tier: 1 }],
  splash: ['Chất lỏng bắn tung: Chồn Hôi xịt', {}],
  slip: ['Giẫm vỏ chuối, trượt chân', {}],
  bonk: ['Cú cốc hài: thú húc nhau khi cho ăn, đấu trường', {}],
  cheer: ['Khán giả reo hò: Đêm Nhạc kết màn', {}],
  shutter: ['Chụp ảnh (chớp trắng)', {}],
  chest: ['Mở rương trong Làng, xu bắn ra', {}],
  poof: ['Biến mất / hạ xuống cái phịch (bụi)', {}],
};

/* The shared skill / hit sounds (synth only so far: no recorded candidate, so the row has the synth button only). */
const ELEM_NAME = { hoa: 'Hỏa (lửa)', thuy: 'Thủy (nước)', kim: 'Kim (kim loại)', moc: 'Mộc (cây)', tho: 'Thổ (đá)', wind: 'Gió' };
const PHASE_NAME = { cast: 'tụ lực / xuất chiêu', travel: 'bay đi', impact: 'trúng đích (nổ)', loop: 'vòng lặp (vùng, khiên)' };
const ELEM_COLOR = { hoa: 0xe8541c, thuy: 0x4aa8e8, kim: 0xc9ced6, moc: 0x5aa83a, tho: 0x9a7248, wind: 0xdff3f0 };
for (const e of SKILL_ELEMENTS) for (const p of SKILL_PHASES) {
  MOMENT[`skill_${e}_${p}`] = [`Chiêu ${ELEM_NAME[e]}: ${PHASE_NAME[p]}`, {}];
  EFFECT[`skill_${e}_${p}`] = p === 'impact' ? () => { fxImpact(0, 0.6, 0, { size: 1.1 }); fxRing(0, 0, { color: ELEM_COLOR[e], from: 0.3, to: 2.2, dur: 0.5 }); fxSparks(0, 0.8, 0, { count: 10, color: ELEM_COLOR[e], speed: 3.5 }); }
    : () => fxRing(0, 0, { color: ELEM_COLOR[e], from: 0.3, to: 1.4, dur: 0.4 });
}
const HIT_NAME = { spin: 'quay vòng', toss: 'bị hất tung', bump: 'va mạnh', slow: 'bị làm chậm', burn: 'bị thiêu', stall: 'đứng khựng', freeze: 'đóng băng rồi vỡ', shock: 'giật điện', blind: 'chói loá', stun: 'choáng váng', knock: 'bị đẩy văng' };
for (const k of HIT_KINDS) {
  MOMENT[`hit_${k}`] = [`Trúng đòn: ${HIT_NAME[k]}`, {}];
  EFFECT[`hit_${k}`] = () => { fxImpact(0, 0.8, 0, { size: 0.9 }); fxRing(0, 0, { color: SUN, from: 0.3, to: 1.4, dur: 0.4 }); };
}

const warmed = new Set();
async function playCand(name, c, { silent = false } = {}) {
  const rate = rateOf(MANIFEST[name] || {}, MOMENT[name][1]);
  return Sound.playFile(c.file, { gain: silent ? 0 : c.gain, rate });
}
async function together(name) {
  const pick = pickOf(name);
  const arg = MOMENT[name][1];
  const fx = EFFECT[name];
  if (pick === 'synth') { Sound.playSynth(name, arg); if (fx) fx(); return; }
  if (!CANDIDATES[name]) { Sound.playSynth(name, arg); if (fx) fx(); return; }
  const c = CANDIDATES[name].find(x => x.id === pick) || CANDIDATES[name][0];
  if (!warmed.has(c.file)) { await playCand(name, c, { silent: true }); warmed.add(c.file); }
  await playCand(name, c);
  // the sound has started now: its body reaches the speaker startMs later, and that is the impact frame
  if (fx) setTimeout(fx, c.startMs);
}

/* ── the page ── */
const list = document.getElementById('list');
list.innerHTML = '<h1>Phòng nghe âm thanh</h1><p class="intro">▶ synth là âm thanh hiện tại. A / B / C là ba bản thu CC0 (ô được chọn sẵn = bản game đang dùng). "Cùng hiệu ứng" bấm hiệu ứng và âm thanh đã chọn, đỉnh âm đặt đúng khung hiệu ứng. Chọn một ô ở cuối mỗi dòng rồi bấm "Xuất lựa chọn".</p>';
for (const name of Object.keys(MOMENT)) {
  const row = document.createElement('div');
  row.className = 'row';
  const cands = CANDIDATES[name] || [];
  const synthArg = MOMENT[name][1];
  row.innerHTML = `<div class="head"><span class="nm">${name}</span><span class="mo">${MOMENT[name][0]}</span></div>
    <div class="btns">
      <button data-a="synth">▶ synth<small>âm thanh hiện tại</small></button>
      ${cands.map(c => `<button data-a="${c.id}">▶ ${c.id.toUpperCase()}<small>${c.pack.replace(/^[a-z]+-/, '')}/${c.src.split('/').pop()} · ${c.ms} ms · đỉnh ${c.startMs} ms</small></button>`).join('')}
      ${EFFECT[name] ? '<button data-a="together" class="together">▶ cùng hiệu ứng<small>đỉnh âm khớp khung hiệu ứng</small></button>' : ''}
    </div>
    <label class="pick">Chọn: ${['synth', 'a', 'b', 'c'].filter(v => v === 'synth' || cands.some(c => c.id === v)).map(v => `<span><input type="radio" name="pick-${name}" value="${v}"${pickOf(name) === v ? ' checked' : ''}> ${v === 'synth' ? 'giữ synth' : v.toUpperCase()}</span>`).join('')}</label>`;
  row.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const a = b.dataset.a;
    if (a === 'synth') Sound.playSynth(name, synthArg);
    else if (a === 'together') together(name);
    else playCand(name, cands.find(c => c.id === a));
  });
  row.addEventListener('change', e => { if (e.target.name === 'pick-' + name) { picks[name] = e.target.value; save(); } });
  list.appendChild(row);
}
const out = document.getElementById('out');
document.getElementById('export').addEventListener('click', () => {
  const res = {};
  for (const name of Object.keys(MOMENT)) {
    const p = pickOf(name);
    if (!p) continue;
    const c = p === 'synth' ? null : (CANDIDATES[name] || []).find(x => x.id === p);
    res[name] = p === 'synth' ? 'synth' : { id: p, file: c.file, src: `${c.pack}/${c.src}`, startMs: c.startMs };
  }
  out.style.display = out.style.display === 'block' && out.value ? 'none' : 'block';
  out.value = JSON.stringify(res, null, 2);
  out.select();
  try { navigator.clipboard && navigator.clipboard.writeText(out.value); } catch (_) { /* the text is selected anyway */ }
});

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  updateFx(dt);
  engine.render();
}
requestAnimationFrame(frame);
