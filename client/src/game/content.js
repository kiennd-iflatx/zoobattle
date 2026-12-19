/**
 * 11. CONTENT — mọi đối tượng trong game được khai báo ở đây.
 *     Thêm đối tượng mới: viết một khối define*(...) — không cần sửa lõi.
 */

import { characterLook } from './characters/character-model.js';
import { hudTouch } from '../ui/screen.js';
import * as THREE from 'three';
import { C } from './config.js';
import { TAU, rand, pick, dist, headingTo, hash01, toWorld, rotatedRect, damp } from './util.js';
import { kit, B, grp, add, limb, G } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { PersonAI, AnimalAI } from './ai.js';
import { getWorld, getEngine } from './state.js';
import { Profile } from './profile-state.js';
import gameData from '@shared/game-data';
import { pairZ, trough, pond, grassTuft, bush, rock, roundTree, addBench, addRoundBench, addKiosk, addGameBooth, addGate, fenceLoop, guidepost } from './builders.js';
import { Booth } from './booth.js';
import { waterBox } from './water.js';
import { Network } from '../network.js';
import { MSG } from '@shared/protocol';

/* Late-bound UI — set after UI module initialises */
let _UI = null;
export function setUI(ui) { _UI = ui; }

/* Late-bound zooMap — set after map-model initialises */
let _zooMap = null;

/* ---------- helpers needed from other extracted sections ---------- */
import { quadLegs, DEFAULT_FENCE } from './builders.js';
import { randPoint } from './nav.js';
import { SIGN_LABELS } from './config.js';
import { Sound } from '../audio/sound.js';
import { formatFull } from '../ui/big-number.js';
import { t } from '../i18n.js';

/* ---------- 11a. Tư thế tay dùng chung ---------- */
Registry.defineArmPose('eat', (t, a) => Math.sin(t * 1.4 + a.ph) > 0.35 ? 2.4 : 0.8);
Registry.defineArmPose('point', (t, a) => a.pointing ? 1.55 : null);
// A make-believe visitor watching a chaos event: one arm out, a small hop (zoo-walkers.js)
Registry.defineArmPose('chaos_watch', t => [1.35 + Math.sin(t * 6) * 0.25, 0.35]);
Registry.defineActBody('chaos_watch', t => ({ y: Math.abs(Math.sin(t * 8)) * 0.22 }));

/* ---------- 11a'. Tư thế toàn thân ---------- */
Registry.definePosture('sit', {
  arms: [0.5, 0.5],
  apply(a, k) { a.legs[0].rotation.z += 1.5 * k; a.legs[1].rotation.z += 1.5 * k; }
});
Registry.definePosture('sit_ground', { // sitting on the ground, legs out in front
  blend: 5, lift: -0.46, arms: [0.6, 0.6],
  apply(a, k) { a.legs[0].rotation.z += 1.45 * k; a.legs[1].rotation.z += 1.3 * k; }
});
Registry.definePosture('lie', { // MẪU MỚI: nằm ngửa, tay gối sau đầu
  blend: 4, lift: 0.27, arms: [2.7, 2.7],
  apply(a, k, t) {
    a.g.rotation.z = Math.PI / 2 * k;
    a.legs[0].rotation.z += 0.12 * k; a.legs[1].rotation.z -= 0.05 * k;
    a.legs[1].rotation.z += Math.sin(t * 0.8 + a.ph) * 0.06 * k; // đung đưa chân
  }
});

/* ---------- 11b. Món ăn ---------- */
Registry.defineItem({
  id: 'hotdog', name: 'hot dog', eatTime: 4.5, litter: true,
  doneToast: t('play.ngonThungRacO'),
  model(g) { B(0.14, 0.12, 0.42, 0xe0a24e, 0, 0, 0, g); B(0.1, 0.08, 0.5, 0xc0392b, 0, 0.08, 0, g); },
  roof(g) { B(0.9, 0.26, 0.4, 0xe0a24e, 0, 0, 0, g); B(1.15, 0.18, 0.22, 0xc0392b, 0, 0.14, 0, g); B(0.8, 0.05, 0.08, 0xf2c335, 0, 0.32, 0, g); }
});
Registry.defineItem({ // MẪU MỚI
  id: 'icecream', name: 'kem', eatTime: 3.5, litter: false,
  model(g) {
    add(G.cone(0.09, 0.26, 6), 0xd9a25a, 0, -0.02, 0, g).rotation.x = Math.PI;
    add(G.ico(0.11), 0xf7a8c8, 0, 0.16, 0, g);
  },
  roof(g) { add(G.cone(0.32, 0.8, 6), 0xd9a25a, 0, 0.3, 0, g).rotation.x = Math.PI; add(G.ico(0.4), 0xf7a8c8, 0, 0.85, 0, g); add(G.ico(0.3), 0xfff4d6, 0.1, 1.2, 0, g); }
});

Registry.defineItem({ // máy ảnh — món cầm tạm khi chụp
  id: 'camera', name: t('play.mayAnh'),
  model(g) { B(0.2, 0.15, 0.3, 0x2b2b33, 0.06, 0.04, 0, g); add(G.cyl(0.07, 0.07, 0.1, 8), 0x111111, 0.2, 0.11, 0, g).rotation.z = Math.PI / 2; }
});
Registry.defineItem({ // ống nhòm — cầm trên tay (ô Dụng cụ của Trang phục cho thấy món đang dùng / đang thử)
  id: 'binoculars', name: t('play.ongNhom'),
  model(g) {
    [-0.065, 0.065].forEach(z => {
      add(G.cyl(0.05, 0.05, 0.2, 8), 0x2b2b33, 0.08, 0.07, z, g).rotation.z = Math.PI / 2;
      add(G.cyl(0.056, 0.056, 0.03, 8), 0x111111, 0.19, 0.07, z, g).rotation.z = Math.PI / 2;
    });
    B(0.07, 0.05, 0.08, 0x5a6270, 0.06, 0.045, 0, g);
  }
});

/* ---------- 11c. Tương tác ---------- */
const SPIRIT_CALL_RANGE = 20; // metres: a wave calls every Linh Thú roaming within this (they are big and seen from afar)
const itemName = p => Registry.items.get(p.item).name;
// Online the stall sells for coins (game-data snacks); the item is handed over when the
// server's answer arrives (multiplayer.js, op 'snack', which marks it `paidSnack`), and the
// stomach fills when it has been eaten (the eat action sends MSG.SNACK_EAT)
const snackPrice = p => (gameData.snacks.items[p.item] || {}).price;
const paidSnack = (a, p) => !!(a && a.controlled && Profile.online && snackPrice(p));
Registry.defineInteraction({
  id: 'shop', act: 'buy',
  label: p => t('play2.buyItem', { name: itemName(p) }) + (Profile.online && snackPrice(p) ? ` · 🪙${formatFull(snackPrice(p))}` : ''),
  canUse: a => !a.carry && !a.litter,
  onDone: (a, p) => {
    if (paidSnack(a, p)) Network.send(MSG.SNACK_BUY, { item: p.item });
    else a.carry = p.item;
  },
  doneToast: (p, a) => (paidSnack(a, p) ? null : t('play.daMua6', { p0: itemName(p), p1: hudTouch() ? t('play.bamNutTronDe') : t('play.nhanSpaceDeAn') })),
  duration: 2.6, npcDuration: [3, 5], reserve: true, npcWeight: 2.5,
  armPose: (t, a) => 0.7 + Math.sin(t * 5 + a.ph) * 0.45
});
Registry.defineInteraction({ // the counter of the game booth: opens the games card
  id: 'game_booth', act: 'booth', label: t('play.quayTroChoi'), npc: false, mounted: true,
  canUse: () => Profile.online, duration: 0.4, range: 3,
  onDone: () => Booth.open(),
});
Registry.defineInteraction({
  id: 'trash', act: 'toss', label: t('play.boVoVaoThung'),
  canUse: a => a.litter, onDone: a => { a.litter = false; if (a.controlled) Registry.emit('tip', 'found', 'trash'); }, doneToast: t('play.sachSeQua'),
  duration: 1.1, npcDuration: 1.3, npcUrgent: true, jitter: [0.3, 0.2],
  armPose: () => 1.2
});
Registry.defineInteraction({
  id: 'viewpoint', act: 'point', player: false, canUse: () => true,
  npcDuration: [3, 6], npcWeight: 1, jitter: [1.5, 0.6], faceJitter: 0.3
});
Registry.defineInteraction({ // MẪU MỚI: vòi nước uống
  id: 'drink', act: 'drink', label: t('play.uongNuoc'),
  canUse: a => !a.carry, doneToast: t('play.matQua'),
  duration: 2.2, npcDuration: [2, 3], range: 2.2, reserve: true, npcWeight: 1,
  armPose: (t, a) => 1.9 + Math.sin(t * 3 + a.ph) * 0.1
});

// MẪU MỚI: nằm dài trên ghế dài — mỗi ghế dài tự có điểm này nhờ móc onBuild('bench')
Registry.defineInteraction({
  id: 'bench_lie', label: t('play.namDaiTrenGhe'), player: false /* người chơi dùng qua phím Nằm */,
  posture: 'lie', hold: true, npcDuration: [8, 14], npcWeight: 0.35, range: 1.8,
  canUse: (a, p) => !a.carry && p.seats.every(s => !s.occ || s.occ === a),
  place: p => p.bed,
  onStart: (a, p) => p.seats.forEach(s => { s.occ = a; }),
  onEnd: (a, p) => p.seats.forEach(s => { if (s.occ === a) s.occ = null; })
});
Registry.onBuild('bench', (w, b) => {
  const [s0, s1] = b.seats, feet = toWorld(b.x, b.z, b.yaw, 0.9, 0);
  // điểm tiếp cận: giữa hai chỗ ngồi, cách tâm ghế ≥ 1,6 để không lọt vào vùng va chạm của ghế
  let ax = (s0.ax + s1.ax) / 2 - b.x, az = (s0.az + s1.az) / 2 - b.z;
  const len = Math.hypot(ax, az) || 1, k = Math.max(len, 1.6) / len;
  w.addPoint('bench_lie', {
    x: b.x + ax * k, z: b.z + az * k, seats: b.seats,
    bed: { x: feet.x, z: feet.z, y: b.y + 0.57, heading: b.yaw } // chân ở một đầu ghế, đầu hướng về đầu kia
  });
});

/* ---------- 11c'. Hành động của người chơi & NPC ---------- */
const nearestAnimal = (a, maxD) => {
  const p = a.g.position;
  let best = null, bd = maxD;
  for (const an of getWorld().animals) {
    if (an.isPet) continue; // a follower pet trails right behind its owner and would always win
    const d = dist(an.g.position.x, an.g.position.z, p.x, p.z);
    if (d < bd) { bd = d; best = an; }
  }
  return best;
};
const headingToAgent = (a, b) => headingTo(b.g.position.x - a.g.position.x, b.g.position.z - a.g.position.z);
/**
 * The animal a photo is of: the nearest one (≤ maxD m) that is inside the picture the album keeps, a 4:3
 * crop of the middle of the screen (animal-actions.js captureScreenshot). The nearest one in range was
 * often outside that crop on a narrow screen, so the album said "Gấu nâu" under a picture of no bear.
 */
const PHOTO_ASPECT = 4 / 3;
const _shotV = new THREE.Vector3();
function photoSubject(a, maxD) {
  const e = getEngine && getEngine(), cam = e && e.camera;
  if (!cam) return nearestAnimal(a, maxD);
  const W = innerWidth, H = innerHeight;
  const fx = W / H > PHOTO_ASPECT ? PHOTO_ASPECT * H / W : 1, fy = W / H > PHOTO_ASPECT ? 1 : W / (PHOTO_ASPECT * H);
  const p = a.g.position;
  let best = null, bd = maxD;
  for (const an of getWorld().animals) {
    if (an.isPet || !an.g.visible) continue;
    const d = dist(an.g.position.x, an.g.position.z, p.x, p.z);
    if (d >= bd) continue;
    _shotV.set(an.g.position.x, an.g.position.y + 0.5, an.g.position.z).project(cam);
    if (_shotV.z > 1 || Math.abs(_shotV.x) > fx * 0.95 || Math.abs(_shotV.y) > fy * 0.95) continue;
    bd = d; best = an;
  }
  return best;
}
function grassSpot(a) {
  for (let i = 0; i < 25; i++) { const q = randPoint(a.sp, a.r); if (getWorld().isGrass(q.x, q.z)) return q; }
  return null;
}

Registry.defineAction({
  id: 'eat', label: a => t('play.an', { name: Registry.items.get(a.carry).name }),
  prompt: true, whileSitting: true, priority: 10, overlay: true, act: 'eat',
  near: () => 1, // what is in her hand counts as 1 m away: it beats whatever she is not standing right by (action-pick.js)
  available: a => !!a.carry && !(a.overlay && a.overlay.id === 'eat'),
  duration: a => Registry.items.get(a.carry).eatTime,
  onDone(a) {
    if (!a.carry) return;
    const item = Registry.items.get(a.carry);
    const paid = a.controlled && a.paidSnack && Profile.online;
    if (a.controlled && a.paidSnack) { a.paidSnack = false; if (Profile.online) Network.send(MSG.SNACK_EAT, {}); }
    PersonAI.finishEating(a);
    // A paid snack: the server's answer says what it gave (multiplayer.js op 'snack_eat')
    if (a.controlled && !paid) _UI.toast(item.doneToast || (item.litter ? t('play.ngonNhoBoVo') : t('play.ngonQua')));
  }
});
Registry.defineAction({
  id: 'wave', label: t('play.vayTayGoiThu'), key: 'KeyQ', button: t('play.vayThu'), icon: '👋', group: t('play.giaoTiep'), order: 10, quick: true, overlay: true, whileSitting: true, act: 'wave', duration: 1.6,
  armPose: (t, a) => 2.75 + Math.sin(t * 12 + a.ph) * 0.35,
  onStart(me) { // du khách gần đó vẫy lại + thú gần chạy đến
    if (!me.controlled) return;
    const p = me.g.position;
    Registry.emit('waved', me); // the newcomer chain's wave step (game/guide-chain.js), whether an animal comes or not
    // NPCs wave back
    for (const n of getWorld().people) {
      if (n === me || n.controlled || n.isRemotePlayer || !n.sp || n.transit) continue;
      if (dist(n.g.position.x, n.g.position.z, p.x, p.z) > 5 || Math.random() < 0.2) continue;
      n.overlay = { id: 'wave', act: 'wave', t: 1.5 };
      if (Math.random() < 0.35) _UI.sayStickers(n, pick([['👋'], ['👋', '😀'], ['🙌']]));
      if (n.state === 'sit' || n.slot || n.posture || (n.act && n.act !== 'hold' && n.act !== 'point')) continue;
      if (n.state === 'stand' || (n.state === 'go' && !n.seat)) PersonAI.stand(n, rand(1.6, 2.4), PersonAI.faceAgent(n, me), null);
    }
    // Animals nearby run toward player
    if (Profile.online) {
      const nearby = getWorld().animals.filter(an => {
        if (an.isPet || !gameData.species[an.type] || an.careQueue) return false;
        if (an.state === 'called' || an.state === 'greet' || an.state === 'attentive') return false;
        return dist(an.g.position.x, an.g.position.z, p.x, p.z) < 7;
      });
      if (nearby.length > 0) {
        const best = Math.max(...nearby.map(an => Profile.friendshipOf(an.type)));
        const count = best >= 60 ? 3 : best >= 20 ? 2 : 1;
        const chosen = nearby.sort(() => Math.random() - 0.5).slice(0, count);
        for (const an of chosen) AnimalAI.callAnimal(an);
        Registry.emit('tip', 'found', 'wave'); // game/tips.js: the "wave to call" secret
      }
      // Linh Thú roaming a world (game/spirit-nest.js) need no friendship: every one in sight comes running
      for (const an of getWorld().animals) {
        if (!an.homeSpirit || !an.g.visible || an.careQueue) continue;
        if (an.state === 'called' || an.state === 'greet' || an.state === 'attentive') continue;
        if (dist(an.g.position.x, an.g.position.z, p.x, p.z) < SPIRIT_CALL_RANGE) AnimalAI.callAnimal(an);
      }
    }
  }
});
// Sit on the ground: anywhere (X); on grass it is what the Space key offers
Registry.defineAction({
  id: 'sit_ground', label: t('play.ngoiBet'), key: 'KeyX', button: t('play.ngoi'), icon: '🧘', group: t('play.nghiNgoi'), order: 15, quick: true, posture: 'sit_ground', hold: true,
  available: a => a.state !== 'sit',
  ...({}), // (the bare home: Space is only for what is in reach)
  npc: { weight: 0.4, roles: ['plaza'], duration: [6, 12], when: a => !a.carry, spot: grassSpot }
});
// Lie down: anywhere (Z) from the action panel; near a long bench, on the bench
Registry.defineAction({
  id: 'lie', label: t('play.namNghi'), key: 'KeyZ', button: t('play.nam'), icon: '🛌', group: t('play.nghiNgoi'), order: 20, posture: 'lie', hold: true,
  run(a, api) {
    const bench = api.nearestPoint(a, { kind: 'bench_lie', ignorePlayerFlag: true });
    if (bench) { api.leaveSeat(a); return api.usePoint(a, bench); }
    if (a.state === 'sit') return; // ghế tròn: không nằm được
    api.begin(a, Registry.actions.get('lie'));
  },
  npc: { weight: 0.2, roles: ['plaza'], duration: [6, 12], when: a => !a.carry, spot: grassSpot }
});
Registry.defineAction({ // MẪU MỚI: chụp ảnh thú gần nhất
  id: 'photo', label: t('play.chupAnh'), key: 'KeyC', button: t('play.chup'), icon: '📸', group: t('play.vuiChoi'), order: 12, quick: true, act: 'photo', item: 'camera', duration: 1.4, // order 12: second default pin, so phones (2 slots) get Vẫy + Chụp
  available: a => a.state !== 'sit',
  armPose: () => [1.45, 1.45],
  face: a => { const an = nearestAnimal(a, 14); return an ? headingToAgent(a, an) : a.heading; },
  onDone(a) {
    if (!a.controlled) return;
    _UI.flash();
    Sound.play('shutter');
    const an = photoSubject(a, 14);
    // Only a photo of an animal goes in the album: say so when there is none in range (or in the picture)
    _UI.toast(an ? t('play.tachAnhDepQua', { p0: an.def.name.toLowerCase() }) : t('play.tachLaiGanMot'));
    if (an) Registry.emit('photo', a, an);
    Registry.emit('photo:shot', a); // every shot, animal or not: chaos events listen (wild-photo.js, ghost-zap.js)
  },
  npc: { weight: 0.8, roles: ['plaza', 'path'], duration: [1.5, 2.5], when: a => !!nearestAnimal(a, 12) }
});

// MẪU MỚI: thêm hành động chỉ là khai báo — tự vào bảng hành động (phím G), ghim được lên dock
Registry.defineAction({
  id: 'clap', label: t('play.voTay'), button: t('play.voTay'), icon: '👏', group: t('play.giaoTiep'), order: 40, quick: true,
  overlay: true, whileSitting: true, act: 'clap', duration: 2,
  armPose: (t, a) => { const w = Math.sin(t * 16 + a.ph) * 0.2; return [1.3 + w, 1.3 - w]; },
  npc: { weight: 0.3, roles: ['plaza', 'path'], duration: 2, when: a => !!nearestAnimal(a, 8) }
});
Registry.definePosture('jump', {
  blend: 14,
  yOffset: (a, k, t) => Math.abs(Math.sin(t * 7 + a.ph)) * 0.5 * k,
  apply(a, k, t) { const air = Math.abs(Math.sin(t * 7 + a.ph)); a.legs[0].rotation.z += 0.5 * air * k; a.legs[1].rotation.z -= 0.3 * air * k; }
});
Registry.defineAction({
  id: 'jump', label: t('play.nhayLen'), button: t('play.nhay'), icon: '🤸', group: t('play.vuiChoi'), order: 50,
  act: 'cheer', posture: 'jump', duration: 1.35,
  armPose: () => [2.9, 2.9],
  doneToast: () => pick(['Yeah! 🎉', t('play.vuiQua'), t('play.huHu')]),
  npc: { weight: 0.15, roles: ['plaza'], duration: 1.35 }
});
Registry.definePosture('dance', {
  blend: 8,
  yOffset: (a, k, t) => Math.abs(Math.sin(t * 6 + a.ph)) * 0.08 * k,
  apply(a, k, t) {
    const s = Math.sin(t * 6 + a.ph);
    a.g.rotation.x = s * 0.14 * k;
    a.legs[0].rotation.z += s * 0.45 * k; a.legs[1].rotation.z -= s * 0.45 * k;
  }
});
Registry.defineAction({
  id: 'dance', label: t('play.nhayMua'), button: t('play.mua'), icon: '💃', group: t('play.vuiChoi'), order: 60,
  act: 'dance', posture: 'dance', duration: 3.2,
  armPose: (t, a) => { const s = Math.sin(t * 6 + a.ph); return [2.2 + s * 0.6, 2.2 - s * 0.6]; },
  npc: { weight: 0.15, roles: ['plaza', 'path'], duration: [2.5, 4] }
});

/* ---------- 11d. Động vật ---------- */
const eyes = (h, w, x, y, z, c = C.EYE) => pairZ(z, zz => B(w, w * 2.5, w * 2.5, c, x, y, zz, h));
const CARNIVORE = a => [['wander', 3], ['idle', 3], ['rest', a.state === 'rest' ? 0.5 : 3]];
const elephantHead = (a, m, t) => [0.3, a.state === 'graze' ? -0.15 + Math.sin(t * 1.5 + a.ph) * 0.05 : Math.sin(t * 0.8 + a.ph) * 0.04];
function elephantParts(a, moving, t, dt) {
  // Skip trunk override when chaos spray controls it directly
  if (!a._spraying || a.state === 'goDrink' || a.state === 'drinking') {
    let tz;
    if (a.state === 'drinking') tz = (t + a.ph) % 3.4 < 2.3 ? 0.15 + Math.sin(t * 4) * 0.05 : 2.5;
    else if (a.state === 'graze') tz = 0.25 + Math.sin(t * 2 + a.ph) * 0.4;
    else if (moving) tz = 0.1 + Math.sin(a.stride) * 0.3;
    else tz = 0.1 + Math.sin(t * 1.3 + a.ph) * 0.3;
    a.trunk.rotation.z = damp(a.trunk.rotation.z, tz, 4, dt);
  }
  a.ears.forEach((e, i) => { e.rotation.y = (i ? 1 : -1) * (0.15 + Math.sin(t * 2.2 + a.ph) * 0.18); });
}

function lionModel(s) {
  const g = grp(0, 0, 0, 0, s, null), Co = 0xe3ad3f, M = 0xc0761a;
  const legs = quadLegs(g, 0.5, 0.25, 0.28, 0.55, Co);
  B(1.6, 0.75, 0.8, Co, 0, 0.5, 0, g);
  const h = grp(0.85, 0.95, 0, 0, 1, g);
  if (s > 0.8) B(0.5, 1.2, 1.2, M, 0, -0.6, 0, h);
  B(0.55, 0.75, 0.8, Co, 0.38, -0.4, 0, h);
  B(0.22, 0.3, 0.46, 0xf4d896, 0.72, -0.45, 0, h);
  B(0.06, 0.1, 0.18, 0x3a2412, 0.84, -0.22, 0, h);
  eyes(h, 0.04, 0.66, 0.0, 0.2);
  pairZ(0.3, z => B(0.14, 0.2, 0.2, M, 0.2, 0.3, z, h));
  const tail = grp(-0.8, 1.05, 0, 0, 1, g);
  B(0.7, 0.1, 0.1, Co, -0.3, 0, 0, tail).rotation.z = 0.6;
  B(0.2, 0.22, 0.22, M, -0.6, 0.3, 0, tail);
  return { g, head: h, legs, tail, legH: 0.55, s };
}
Registry.defineAnimal({
  id: 'lion', speed: 1.2, r: 0.9, reach: 1.3, model: lionModel, behavior: CARNIVORE,
  editor: { color: '#e3ad3f', hint: t('play.nhapDeDatSu') }
});
Registry.defineAnimal({
  id: 'cub', speed: 1.5, r: 0.55, reach: 0.8, model: lionModel,
  behavior: () => [['wander', 3], ['run', 2], ['idle', 2], ['rest', 1.2]],
  editor: { color: '#e3ad3f', scale: 0.55, tag: 'Con' }
});
Registry.defineAnimal({
  id: 'bear', speed: 0.9, r: 0.95, reach: 1.3, behavior: CARNIVORE, editor: { color: '#7a4a26' },
  model() {
    const g = grp(0, 0, 0, 0, 1, null), Co = 0x7a4a26;
    const legs = quadLegs(g, 0.5, 0.28, 0.34, 0.55, Co);
    B(1.6, 0.95, 0.95, Co, 0, 0.45, 0, g);
    const h = grp(0.8, 1.0, 0, 0, 1, g);
    B(0.7, 0.75, 0.8, Co, 0.2, -0.3, 0, h);
    B(0.25, 0.3, 0.42, 0xa8774a, 0.65, -0.3, 0, h);
    B(0.06, 0.1, 0.16, C.EYE, 0.78, -0.1, 0, h);
    eyes(h, 0.04, 0.56, 0.12, 0.2);
    pairZ(0.3, z => B(0.18, 0.22, 0.22, Co, 0.15, 0.45, z, h));
    return { g, head: h, legs, legH: 0.55, s: 1 };
  }
});
Registry.defineAnimal({
  id: 'zebra', speed: 1.1, r: 0.8, reach: 1.15,
  behavior: (a, w) => [['wander', 3], ['graze', 4], ['idle', 1.5], ['run', 0.7], ['goDrink', 1.2 * w]],
  headPose: (a, m, t) => [0.5, (a.state === 'graze' || a.state === 'drinking') ? -1.8 + Math.sin(t * 3 + a.ph) * 0.06 : a.state === 'run' ? 0.15 : m ? -0.2 : -0.05],
  editor: { color: '#444', mapColor: '#333', scale: 0.95, tag: t('play.ngua') },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null);
    const S = kit.patternMat('zebra', 32, 32, (c, w, h) => {
      c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); c.fillStyle = '#23252a';
      for (let x = 1; x < w; x += 6) c.fillRect(x, 0, 3, h);
    });
    const legs = quadLegs(g, 0.5, 0.2, 0.22, 0.75, S);
    B(1.5, 0.72, 0.62, S, 0, 0.7, 0, g);
    const h = grp(0.65, 1.2, 0, 0, 1, g);
    B(0.36, 0.8, 0.36, S, 0, 0, 0, h);
    B(0.12, 0.85, 0.12, 0x222428, -0.2, 0.05, 0, h);
    B(0.65, 0.36, 0.36, S, 0.25, 0.6, 0, h);
    B(0.2, 0.3, 0.32, 0x34363b, 0.6, 0.62, 0, h);
    pairZ(0.18, z => B(0.04, 0.08, 0.08, 0x111111, 0.4, 0.82, z, h));
    pairZ(0.12, z => B(0.08, 0.2, 0.1, 0xf4f4f0, 0.05, 0.95, z, h));
    const tail = grp(-0.75, 1.35, 0, 0, 1, g);
    B(0.08, 0.55, 0.08, 0x222428, -0.05, -0.55, 0, tail).rotation.z = -0.2;
    return { g, head: h, legs, tail, legH: 0.75, s };
  }
});
Registry.defineAnimal({
  id: 'giraffe', speed: 0.95, r: 1.0, reach: 1.55,
  behavior: (a, w) => [['wander', 3], ['idle', 3], ['goDrink', 1.3 * w]],
  headPose: (a, m, t) => [0.4, a.state === 'drinking' ? -1.25 : m ? -0.3 : -0.12 + Math.sin(t * 0.7 + a.ph) * 0.1],
  editor: { color: '#ebbd4e', scale: 0.95, tag: t('play.huou') },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null);
    const S = kit.patternMat('giraffe', 32, 32, c => {
      c.fillStyle = '#ebbd4e'; c.fillRect(0, 0, 32, 32); c.fillStyle = '#a3612a';
      [[2, 2], [12, 4], [22, 1], [6, 13], [17, 12], [26, 14], [3, 23], [13, 22], [23, 24]].forEach(([x, y], i) => c.fillRect(x, y, 6 + (i % 2), 5 + ((i + 1) % 2)));
    });
    const legs = quadLegs(g, 0.6, 0.25, 0.26, 1.7, S);
    B(1.7, 0.9, 0.85, S, 0, 1.6, 0, g);
    const h = grp(0.7, 2.3, 0, 0, 1, g);
    h.rotation.z = -0.12;
    B(0.4, 2.0, 0.4, S, 0, 0, 0, h);
    B(0.1, 1.8, 0.12, 0x8a4f1c, -0.24, 0.1, 0, h);
    B(0.78, 0.42, 0.44, S, 0.25, 1.95, 0, h);
    B(0.26, 0.34, 0.4, 0xe9cf98, 0.66, 1.93, 0, h);
    pairZ(0.23, z => B(0.04, 0.09, 0.09, 0x111111, 0.45, 2.2, z, h));
    pairZ(0.12, z => { B(0.08, 0.28, 0.08, 0x6b3e1a, 0.08, 2.37, z, h); B(0.14, 0.14, 0.14, 0x4a2a12, 0.08, 2.65, z, h); });
    pairZ(0.32, z => B(0.1, 0.12, 0.26, 0xebbd4e, -0.02, 2.2, z, h));
    const tail = grp(-0.85, 2.4, 0, 0, 1, g);
    B(0.08, 0.7, 0.08, 0xa3612a, -0.05, -0.7, 0, tail).rotation.z = -0.15;
    return { g, head: h, legs, tail, legH: 1.7, s };
  }
});
function elephantModel(s) {
  const g = grp(0, 0, 0, 0, s, null), Gr = 0x9ca2a8, D = 0x868d94;
  const legs = quadLegs(g, 0.85, 0.48, 0.62, 1.1, Gr);
  B(2.8, 1.65, 1.6, Gr, 0, 0.9, 0, g);
  const h = grp(1.5, 1.7, 0, 0, 1, g);
  B(1.1, 1.3, 1.3, Gr, 0.35, -0.35, 0, h);
  const ears = [0.72, -0.72].map(z => { const e = grp(0.1, 0, z, 0, 1, h); B(0.85, 1.2, 0.14, D, -0.4, -0.55, 0, e); return e; });
  pairZ(0.4, z => B(0.05, 0.12, 0.12, C.EYE, 0.91, 0.25, z, h));
  if (s > 0.7) pairZ(0.3, z => { B(0.5, 0.13, 0.13, 0xf5efe0, 1.05, -0.75, z, h).rotation.z = 0.45; });
  const trunk = grp(0.85, -0.2, 0, 0, 1, h);
  B(0.42, 0.6, 0.42, Gr, 0.05, -0.6, 0, trunk);
  B(0.34, 0.5, 0.34, Gr, 0.1, -1.05, 0, trunk);
  B(0.3, 0.3, 0.3, Gr, 0.22, -1.3, 0, trunk);
  const tail = grp(-1.4, 2.2, 0, 0, 1, g);
  B(0.1, 0.8, 0.1, Gr, -0.08, -0.8, 0, tail).rotation.z = -0.25;
  return { g, head: h, legs, tail, trunk, ears, legH: 1.1, s };
}
Registry.defineAnimal({
  id: 'elephant', speed: 0.7, r: 1.7, reach: 2.6, model: elephantModel, headPose: elephantHead, pose: elephantParts,
  editor: { color: '#9ca2a8', size: [2, 2], scale: 0.9 }
});
Registry.defineAnimal({
  id: 'baby', speed: 0.95, r: 0.95, reach: 1.4, model: elephantModel, headPose: elephantHead, pose: elephantParts,
  behavior: (a, w) => [['wander', 4], ['idle', 1.5], ['graze', 1.5], ['goDrink', 1 * w], ['run', 0.6]],
  follows: 'elephant', // on generated maps the calf keeps near an adult of this species in its pen
  editor: { color: '#9ca2a8', scale: 0.5, tag: 'Con', hint: t('play.nhapDeDatVoi') }
});
Registry.defineAnimal({
  id: 'hippo', speed: 0.55, r: 1.45, reach: 2.1,
  headPose: (a, m, t) => [0.4, (a.state === 'drinking' || a.state === 'graze') ? -0.55 + Math.sin(t * 2 + a.ph) * 0.08 : m ? -0.15 : Math.sin(t * 0.6 + a.ph) * 0.08],
  editor: { color: '#8b9198', size: [2, 2], scale: 0.9 },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), Co = 0x8b9198;
    const legs = quadLegs(g, 0.75, 0.42, 0.5, 0.65, Co);
    B(2.4, 1.35, 1.45, Co, 0, 0.55, 0, g);
    const h = grp(1.25, 1.35, 0, 0, 1, g);
    B(1.05, 0.95, 1.15, Co, 0.25, -0.25, 0, h);
    B(0.7, 0.4, 0.95, 0x6d747c, 0.85, -0.55, 0, h);
    pairZ(0.38, z => B(0.08, 0.12, 0.12, C.EYE, 0.75, 0.15, z, h));
    pairZ(0.42, z => B(0.22, 0.28, 0.18, Co, 0.05, 0.55, z, h));
    const tail = grp(-1.2, 1.5, 0, 0, 1, g);
    B(0.12, 0.45, 0.12, Co, -0.05, -0.4, 0, tail).rotation.z = -0.2;
    return { g, head: h, legs, tail, legH: 0.65, s };
  }
});
Registry.defineAnimal({ // MẪU MỚI: chim cánh cụt — hai chân, vỗ cánh
  id: 'penguin', speed: 0.7, r: 0.45, reach: 0.7,
  behavior: (a, w) => [['wander', 3], ['idle', 2], ['run', 0.8], ['goDrink', 2 * w]],
  headPose: (a, m, t) => [0.8, a.state === 'drinking' ? -0.6 : Math.sin(t * 1.7 + a.ph) * 0.08],
  pose(a, moving, t) { a.wings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * (0.15 + Math.abs(Math.sin(t * (moving ? 9 : 2) + a.ph)) * (moving ? 0.5 : 0.15)); }); },
  editor: { color: '#23262b', size: [1, 1], tag: t('play.cut') },
  model(s) {
    const g = grp(0, 0, 0, 0, s, null), K = 0x23262b, O = 0xf0962e;
    const legs = [0.12, -0.12].map(z => limb(g, 0.04, z, 0.13, 0.18, O));
    B(0.55, 0.75, 0.55, K, 0, 0.18, 0, g);
    B(0.06, 0.6, 0.42, 0xf4f4f0, 0.28, 0.2, 0, g);
    const h = grp(0.05, 0.93, 0, 0, 1, g);
    B(0.42, 0.36, 0.42, K, 0, 0, 0, h);
    pairZ(0.12, z => B(0.05, 0.08, 0.08, 0xffffff, 0.21, 0.18, z, h));
    B(0.16, 0.07, 0.1, O, 0.28, 0.1, 0, h);
    const wings = [0.3, -0.3].map(z => { const w = grp(0, 0.85, z, 0, 1, g); B(0.3, 0.55, 0.06, K, 0, -0.55, 0, w); return w; });
    return { g, head: h, legs, wings, legH: 0.18, s };
  }
});

/* ---------- 11e. Vật thể đặt trên bản đồ ----------
 * build(ctx, x, z, yaw, stamp) — ctx: { world, y, cell, fence, block(...obstacles), penAt(x,z), addWater(x,z,r,drinkR) }
 * draw2D(g, w, h, stamp, tool) — vẽ trên editor (bỏ trống sẽ dùng ô màu + tên). */
export const draw = {
  text(g, s, x, y, color, size) { g.fillStyle = color; g.font = `800 ${size}px Nunito, sans-serif`; g.textAlign = 'center'; g.fillText(s, x, y); },
  ellipse(g, color, x, y, rx, ry) { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); },
  rect(g, color, x, y, w, h) { g.fillStyle = color; g.fillRect(x, y, w, h); }
};

/* ---------- 11e-0. Kiểu hàng rào chuồng ---------- */
const railBox = (parent, side, w, h, d, c, dy) => { const m = B(w, h, d, c, side.cx, side.y + dy, side.cz, parent); m.rotation.y = side.ang; return m; };
const segBox = (parent, side, sx, sz, w, h, d, c, dy) => { const m = B(w, h, d, c, sx, side.y + dy, sz, parent); m.rotation.y = side.ang; return m; };

Registry.defineFence({
  id: 'wood', name: t('play.go'), color: '#6b3f22',
  post: (g, x, y, z) => B(0.26, 1.15, 0.26, C.WOOD, x, y, z, g),
  rail(g, side) { [[0.9, 0.14], [0.48, 0.12]].forEach(([h, t]) => railBox(g, side, side.len, t, t, C.WOOD_D, h)); }
});
Registry.defineFence({ // MẪU MỚI
  id: 'metal', name: t('play.luoiThep'), color: '#6d747c',
  post: (g, x, y, z) => B(0.14, 1.55, 0.14, 0x6d747c, x, y, z, g),
  rail(g, side) {
    const net = kit.customMat('chainlink', () => {
      const t = kit.canvasTex(32, 32, (c, w, h) => {
        c.clearRect(0, 0, w, h); c.strokeStyle = '#c3c9cf'; c.lineWidth = 2;
        for (let i = -w; i < w * 2; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.moveTo(i + h, 0); c.lineTo(i, h); c.stroke(); }
      });
      return kit.toonMat({ map: t, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, flatShading: false });
    });
    side.segments((sx, sz, l) => segBox(g, side, sx, sz, l - 0.08, 1.3, 0.03, net, 0.12));
    railBox(g, side, side.len, 0.06, 0.06, 0x6d747c, 1.45);
  }
});
Registry.defineFence({ // MẪU MỚI
  id: 'stone', name: t('play.tuongDa'), color: '#8f8a80',
  post: (g, x, y, z) => B(0.55, 1.25, 0.55, 0x9b9a96, x, y, z, g),
  rail(g, side) {
    side.segments((sx, sz, l, i) => {
      segBox(g, side, sx, sz, l, 0.95, 0.38, i % 2 ? C.STONE2 : 0xb3a98f, 0);
      segBox(g, side, sx, sz, l, 0.1, 0.48, C.STONE, 0.95);
    });
  }
});
Registry.defineFence({ // MẪU MỚI
  id: 'bamboo', name: 'Tre', color: '#a8a04a', spacing: 2.0,
  post: (g, x, y, z) => B(0.18, 1.5, 0.18, 0x9c7a3c, x, y, z, g),
  rail(g, side) {
    const poles = Math.max(2, Math.round(side.len / 0.24)), ux = Math.cos(side.ang), uz = -Math.sin(side.ang);
    for (let i = 0; i < poles; i++) {
      const t = (i + 0.5) / poles - 0.5;
      B(0.09, 1.15 + (i % 3) * 0.08, 0.09, i % 2 ? 0xc9b458 : 0xa8a04a, side.cx + ux * t * side.len, side.y, side.cz + uz * t * side.len, g);
    }
    [0.35, 0.95].forEach(h => railBox(g, side, side.len, 0.05, 0.14, 0x7a5a2a, h));
  }
});
Registry.defineFence({ // MẪU MỚI — hợp với cánh cụt / hà mã
  id: 'glass', name: t('play.kinh'), color: '#5fa8c8',
  post: (g, x, y, z) => B(0.16, 1.7, 0.16, 0xd7e6ee, x, y, z, g),
  rail(g, side) {
    const glass = kit.customMat('glass', () => {
      const m = new THREE.MeshStandardMaterial({ color: 0xa8dcef, transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.1, depthWrite: false });
      m.userData.noShadow = true;
      return m;
    });
    railBox(g, side, side.len, 0.22, 0.3, 0xcfd6da, 0);
    side.segments((sx, sz, l) => segBox(g, side, sx, sz, l - 0.06, 1.35, 0.05, glass, 0.22));
    railBox(g, side, side.len, 0.07, 0.1, 0xd7e6ee, 1.57);
  }
});
export const fenceName = id => (Registry.fences.get(id || DEFAULT_FENCE) || Registry.fences.get(DEFAULT_FENCE)).name;
const fenceColor = id => (Registry.fences.get(id || DEFAULT_FENCE) || Registry.fences.get(DEFAULT_FENCE)).color;

[['pen_s', t('play.nho44'), [4, 4], '#8a5530', t('play.chuongNho')], ['pen_m', t('play.vua66'), [6, 6], '#8a5530', t('play.chuongVua')],
 ['pen_l', t('play.lon88'), [8, 8], '#6b3f22', t('play.chuongLon')], ['pen_xl', t('play.rong106'), [10, 6], '#6b3f22', t('play.chuongRong')]]
  .forEach(([id, name, size, color, what]) => Registry.defineProp({
    id, cat: 'pen', name, size, color, hint: t('play.nhapDeDat') + what, buildFirst: true,
    build(ctx, x, z, yaw, s) {
      const ww = s.w * ctx.cell, dd = s.h * ctx.cell, hs = ww / 2, ds = dd / 2;
      const root = grp(x, ctx.y, z, yaw, 1);
      fenceLoop(-hs, -ds, hs, ds, 0, root, s.fence || ctx.fence); // mặc định cả map một kiểu rào; map zone chọn theo chuồng
      // nền cát giữa chuồng, chừa viền cỏ phía trong (như map mặc định); kích thước & độ lệch cố định theo ô
      const r = k => hash01(s.gx, s.gz, k);
      const sw = ww * (0.58 + r(1) * 0.1), sd = dd * (0.56 + r(2) * 0.1);
      const ox = (r(3) - 0.5) * (ww - sw) * 0.6, oz = (r(4) - 0.5) * (dd - sd) * 0.6;
      B(sw, 0.04, sd, s.floor ? Number(s.floor) : C.SAND, ox, 0, oz, root);
      // bụi cỏ rải trong chuồng, ưu tiên phần viền cỏ
      const tufts = 2 + Math.round(s.w * s.h / 9);
      for (let i = 0; i < tufts; i++) {
        let px = (r(10 + i * 3) - 0.5) * (ww - 1.1), pz = (r(11 + i * 3) - 0.5) * (dd - 1.1);
        if (Math.abs(px - ox) < sw / 2 - 0.3 && Math.abs(pz - oz) < sd / 2 - 0.3 && r(12 + i * 3) < 0.7) {
          px = ox + Math.sign(px - ox || 1) * (sw / 2 + 0.35); // đẩy ra mép cát → nằm trên cỏ
        }
        const t = toWorld(x, z, yaw, px, pz);
        grassTuft(t.x, t.z, ctx.y, r(12 + i * 3) * 6);
      }
      const quarter = Math.round(yaw / (Math.PI / 2)) % 2 !== 0;
      const [ex, ez] = quarter ? [ds, hs] : [hs, ds];
      ctx.world.addSpace(x - ex + 0.5, z - ez + 0.5, x + ex - 0.5, z + ez - 0.5, ctx.y, []);
      ctx.block({ rect: [x - ex, z - ez, x + ex, z + ez] });
    },
    draw2D(g, w, h) {
      const c = fenceColor(_zooMap ? _zooMap.fence : null);
      g.fillStyle = 'rgba(217,168,90,0.3)'; g.strokeStyle = c; g.lineWidth = 3;
      g.fillRect(2, 2, w - 4, h - 4); g.strokeRect(2, 2, w - 4, h - 4);
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(4, 4, w - 8, 14);
      draw.text(g, t('play.chuong') + fenceName(_zooMap ? _zooMap.fence : null), w / 2, 15, '#4a2e17', 10); // nhãn ở mép trên, không bị thú che
    }
  }));

Registry.defineProp({
  id: 'bench_long', cat: 'prop', name: t('play.gheDai'), size: [2, 1], color: '#8a5530', hint: t('play.nhapDatGheR'),
  build(ctx, x, z, yaw) {
    // Block the bench's own footprint (1.9 × 0.62): a circle reached 0.8 past its narrow sides
    const ob = { rect: rotatedRect(x, z, yaw, -1.0, -0.4, 1.0, 0.4) };
    addBench(ctx.world, x, ctx.y, z, yaw).forEach(seat => { seat.ob = ob; });
    ctx.block(ob);
  },
  draw2D: (g, w, h) => draw.rect(g, '#8a5530', 4, h * 0.3, w - 8, h * 0.4)
});
Registry.defineProp({
  id: 'bench_round', cat: 'prop', name: t('play.gheTron'), size: [2, 2], color: '#8a5530', hint: t('play.nhapDatGheTron'),
  build(ctx, x, z) { ctx.block(addRoundBench(ctx.world, x, ctx.y, z)); },
  draw2D: (g, w, h) => draw.ellipse(g, '#8a5530', w / 2, h / 2, Math.min(w, h) * 0.35, Math.min(w, h) * 0.35)
});
Registry.defineProp({
  id: 'trough', cat: 'prop', name: t('play.mangAn'), size: [2, 1], color: '#9ea8b0',
  build(ctx, x, z, yaw) { trough(x, z, yaw, ctx.y); ctx.block({ x, z, r: 1.0 }); ctx.addWater(x, z, 1.0, 0.55); },
  draw2D(g, w, h) { draw.rect(g, '#9ea8b0', 4, h * 0.25, w - 8, h * 0.5); draw.rect(g, '#4fb0e6', 8, h * 0.35, w - 16, h * 0.25); }
});
Registry.defineProp({
  id: 'pond', cat: 'prop', name: t('play.hoNuoc'), size: [3, 3], color: '#4fa9df',
  build(ctx, x, z) { pond(x, z, 1.45, 10, ctx.y); ctx.block({ x, z, r: 1.5 }); ctx.addWater(x, z, 1.6, 1.2); },
  draw2D: (g, w, h) => draw.ellipse(g, '#4fa9df', w / 2, h / 2, w * 0.42, h * 0.42)
});
Registry.defineProp({
  id: 'snack', cat: 'prop', name: t('play.cuaHang'), size: [3, 2], color: '#3fa34d', hint: t('play.nhapDatSnackBar'),
  build(ctx, x, z, yaw) { ctx.block(...addKiosk(ctx.world, x, ctx.y, z, yaw, { decorative: ctx.decorative })); },
  draw2D(g, w, h) { draw.rect(g, '#3fa34d', 4, 4, w - 8, h - 8); draw.text(g, 'SHOP', w / 2, h / 2 + 4, '#fff', 11); }
});
Registry.defineProp({ // MẪU MỚI: quầy kem — tái dùng addKiosk với món & màu khác
  id: 'icecream', cat: 'prop', name: t('play.quayKem'), size: [3, 2], color: '#f28dbb', hint: t('play.nhapDatQuayKem'),
  random: { zone: 'plaza', weight: 0.6 },
  build(ctx, x, z, yaw) {
    ctx.block(...addKiosk(ctx.world, x, ctx.y, z, yaw, {
      item: 'icecream', sign: 'ICE CREAM', body: 0xf28dbb, roof: 0xd9668f,
      stripe: ['#f9c6dc', '#ffffff'], signBg: '#d9668f', signBorder: '#a8436b', bin: false, decorative: ctx.decorative
    }));
  },
  draw2D(g, w, h) { draw.rect(g, '#f28dbb', 4, 4, w - 8, h - 8); draw.text(g, 'KEM', w / 2, h / 2 + 4, '#fff', 11); }
});
Registry.defineProp({ // ki-ốt mái đỏ — cùng addKiosk, khác màu
  id: 'kiosk_red', cat: 'prop', name: t('play.kiOtMaiDo'), size: [3, 2], color: '#c8322f', hint: t('play.nhapDatKiOt'),
  build(ctx, x, z, yaw) {
    ctx.block(...addKiosk(ctx.world, x, ctx.y, z, yaw, {
      item: 'hotdog', sign: 'KIOSK', body: 0xf2e6cf, roof: 0xc8322f,
      stripe: ['#d8483c', '#f6f3ea'], signBg: '#c8322f', signBorder: '#8f211f', decorative: ctx.decorative
    }));
  },
  draw2D(g, w, h) { draw.rect(g, '#c8322f', 4, 4, w - 8, h - 8); draw.text(g, 'KIOSK', w / 2, h / 2 + 4, '#fff', 10); }
});
Registry.defineProp({ // the game booth: lobbies for room minigames open here (game/booth.js, server minigame-lobby.js)
  id: 'game_booth', cat: 'prop', name: t('play.quayTroChoi2'), size: [3, 2], color: '#4fa9df', hint: t('play.nhapDatQuayTro'),
  build(ctx, x, z, yaw) { ctx.block(...addGameBooth(ctx.world, x, ctx.y, z, yaw, ctx.decorative)); },
  draw2D(g, w, h) { draw.rect(g, '#4fa9df', 4, 4, w - 8, h - 8); draw.text(g, 'GAME', w / 2, h / 2 + 4, '#fff', 10); }
});
Registry.defineProp({ // MẪU MỚI: vòi nước uống — vật có tương tác riêng
  id: 'fountain', cat: 'prop', name: t('play.voiNuoc'), size: [1, 1], color: '#7fb8d9', hint: t('play.nhapDatVoiNuoc'),
  random: { zone: 'plaza', weight: 0.8 },
  build(ctx, x, z, yaw) {
    const g = grp(x, ctx.y, z, yaw, 1);
    B(0.5, 0.9, 0.5, 0xb7ab8b, 0, 0, 0, g);
    B(0.7, 0.12, 0.6, 0x9aa3ab, 0, 0.9, 0, g);
    waterBox(0.5, 0.05, 0.4, 0, 1.0, 0, g, x, z);
    B(0.08, 0.22, 0.08, 0x6d747c, 0, 1.02, -0.12, g);
    ctx.world.addPoint('drink', Object.assign(toWorld(x, z, yaw, 0, 0.85), { face: headingTo(-Math.sin(yaw), -Math.cos(yaw)) }));
    ctx.block({ x, z, r: 0.45 });
  },
  draw2D(g, w, h) { draw.ellipse(g, '#9aa3ab', w / 2, h / 2, w * 0.35, h * 0.35); draw.ellipse(g, '#4fa9df', w / 2, h / 2, w * 0.2, h * 0.2); }
});
Registry.defineProp({
  id: 'gate', cat: 'prop', name: t('play.congVao'), size: [5, 2], color: '#c8322f', hint: t('play.nhapDatCongSo'),
  build(ctx, x, z, yaw) { ctx.block(...addGate(ctx.world, x, ctx.y, z, yaw)); },
  draw2D(g, w, h) {
    g.fillStyle = '#8a5530'; g.fillRect(w * 0.08, h * 0.25, w * 0.16, h * 0.7); g.fillRect(w * 0.76, h * 0.25, w * 0.16, h * 0.7);
    g.fillStyle = '#c8322f'; g.beginPath(); g.moveTo(w * 0.05, h * 0.28); g.lineTo(w * 0.5, h * 0.08); g.lineTo(w * 0.95, h * 0.28); g.closePath(); g.fill();
    draw.rect(g, '#efe3c4', w * 0.28, h * 0.32, w * 0.44, h * 0.22);
    draw.text(g, 'ZOO', w / 2, h * 0.48, '#4a2e17', 10);
  }
});
Registry.defineProp({
  id: 'sign', cat: 'prop', name: t('play.bienChiDan'), size: [2, 1], color: '#efe3c4', hint: t('play.nhapDatBienChi'),
  build(ctx, x, z, yaw, s) {
    guidepost(x, ctx.y, z, yaw, s.label || pick(SIGN_LABELS), { style: s.style, seed: hash01(s.gx || 0, s.gz || 0, 7) });
    ctx.block({ x, z, r: 0.35 });
  },
  draw2D(g, w, h, s) {
    draw.rect(g, '#8a5530', w * 0.42, h * 0.15, w * 0.16, h * 0.75);
    draw.rect(g, '#efe3c4', w * 0.1, h * 0.12, w * 0.8, h * 0.38);
    g.strokeStyle = '#8a5530'; g.lineWidth = 2; g.strokeRect(w * 0.1, h * 0.12, w * 0.8, h * 0.38);
    draw.text(g, (s.label || '→').slice(0, 10), w / 2, h * 0.36, '#4a2e17', 9);
  }
});

Registry.defineProp({
  id: 'tree', cat: 'nature', name: t('play.cay'), size: [1, 1], color: '#5aa82e', random: { zone: 'nature', weight: 2 },
  build(ctx, x, z) { // loại cây cố định theo vị trí → cùng map luôn cùng cây
    roundTree(x, z, 0.85, ctx.y);
    ctx.block({ x, z, r: 0.45 }); // trunk only: the crown is above the player
  },
  draw2D(g, w, h) { draw.rect(g, '#7a4b28', w * 0.4, h * 0.45, w * 0.2, h * 0.4); draw.ellipse(g, '#5aa82e', w / 2, h * 0.35, w * 0.35, w * 0.35); }
});
Registry.defineProp({ // MẪU MỚI: cây thông
  id: 'tree_pine', cat: 'nature', name: t('play.cayThong'), size: [1, 1], color: '#2f7d4a', random: { zone: 'nature', weight: 1 },
  build(ctx, x, z) {
    const g = grp(x, ctx.y, z, Math.random() * TAU, rand(0.8, 1.0));
    add(G.cyl(0.2, 0.3, 1.1, 6), C.TRUNK, 0, 0.55, 0, g);
    // Four skirts of needles, alternating greens, each turned a little against the one below
    [[1.45, 1.25, 1.45], [1.15, 1.15, 2.2], [0.85, 1.05, 2.95], [0.52, 1.0, 3.7]].forEach(([r, h, y], i) => {
      add(G.cone(r, h, 6), i % 2 ? 0x2a7044 : 0x358a52, 0, y, 0, g).rotation.y = i * 0.5;
    });
    ctx.block({ x, z, r: 0.55 });
  },
  draw2D(g, w, h) {
    g.fillStyle = '#2f7d4a'; g.beginPath(); g.moveTo(w / 2, h * 0.08); g.lineTo(w * 0.85, h * 0.8); g.lineTo(w * 0.15, h * 0.8); g.closePath(); g.fill();
    draw.rect(g, '#7a4b28', w * 0.43, h * 0.8, w * 0.14, h * 0.15);
  }
});
Registry.defineProp({
  id: 'bush', cat: 'nature', name: t('play.bui'), size: [1, 1], color: '#4fa634', random: { zone: 'nature', weight: 3 },
  build(ctx, x, z) { bush(x, z, 0.75, ctx.y); }, // low greenery: players walk through it
  draw2D: (g, w, h) => draw.ellipse(g, '#4fa634', w / 2, h / 2, w * 0.35, w * 0.35)
});
Registry.defineProp({
  id: 'rock', cat: 'nature', name: t('play.da'), size: [1, 1], color: '#b9a68a', random: { zone: 'nature', weight: 1 },
  build(ctx, x, z) { rock(x, z, 0.85, ctx.y); ctx.block({ x, z, r: 0.7 }); },
  draw2D: (g, w, h) => draw.ellipse(g, '#b9a68a', w / 2, h / 2, w * 0.35, h * 0.28)
});

/* ---------- 11f. Nhân vật chọn được ----------
 * Mỗi du khách của map mặc định là một nhân vật (vị trí đặt ở DEFAULT_VISITORS, mục 12).
 * Each starting character is a persona: a clothes design (`design`, game/person-designs.js), hair style,
 * face, eye colour, a hair accessory (`hairAcc`) and accent colours; no cap and no backpack (bought in
 * the shop: game-data items `wear`, game/wear.js, which still recolours shirt / pants). Skin, hair,
 * sex (`girl`) and age (`scale`) belong to the character; clothes never change them. 6 boys, 6 girls.
 * Declaration order = card order. */
[
  { id: 'nana', name: t('characters.nana.name'), desc: t('characters.nana.desc'), look: characterLook('nana') }, // built from data (game/characters), the default look
  { id: 'hero', name: t('characters.hero.name'), desc: t('characters.hero.desc'),
    look: { shirt: 0x2fa3a6, pants: 0x2b2b33, hair: 0x1f1a16, skin: 0xe0ac7e, girl: false, design: 'explorer', hairStyle: 'parted', face: 'brows', eyes: 'brown' } },
  { id: 'w1', name: t('characters.w1.name'), desc: t('characters.w1.desc'),
    look: { shirt: 0xf0b23b, pants: 0x3f6d4a, hair: 0x4a2a12, skin: 0xf1c49b, girl: false, design: 'sporty', hairStyle: 'spiky', face: 'smile', eyes: 'hazel', hairAcc: 'band', accent2: 0xd8483c } },
  { id: 'bluecoat', name: t('characters.bluecoat.name'), desc: t('characters.bluecoat.desc'),
    look: { shirt: 0x6f8fd8, pants: 0x5a5a66, hair: 0x1f1a16, skin: 0xc68a5c, longHair: true, girl: true, design: 'bookish', hairStyle: 'pigtails', face: 'roundglass', eyes: 'dark', hairAcc: 'bow', accent2: 0xe8647c } },
  { id: 'violet', name: t('characters.violet.name'), desc: t('characters.violet.desc'),
    look: { shirt: 0x8e6bd1, pants: 0x7aa3d6, hair: 0xb5833f, skin: 0xf1c49b, longHair: true, girl: true, design: 'pastel', hairStyle: 'long', face: 'sparkle', eyes: 'blue', hairAcc: 'bow', accent2: 0xf2a7c3 } },
  { id: 'grandpa', name: t('characters.grandpa.name'), desc: t('characters.grandpa.desc'),
    look: { shirt: 0xf2f2ee, pants: 0x6b4a2f, hair: 0x7a4a26, skin: 0xe0ac7e, girl: false, design: 'keeper', hairStyle: 'buzz', face: 'moustache', eyes: 'grey' } },
  { id: 'dad', name: t('characters.dad.name'), desc: t('characters.dad.desc'),
    look: { shirt: 0x7aa3d6, pants: 0x2b2b33, hair: 0x3a2213, skin: 0xc68a5c, girl: false, design: 'tourist', hairStyle: 'parted', face: 'smile', eyes: 'brown' } },
  { id: 'kid', name: t('characters.kid.name'), desc: t('characters.kid.desc'),
    look: { shirt: 0xff8a3d, pants: 0x2f5ea8, hair: 0x3a2213, skin: 0xc68a5c, scale: 0.72, girl: false, design: 'gamer', hairStyle: 'curly', face: 'tongue', eyes: 'dark', hairAcc: 'headphones', accent2: 0x2fa3a6 } },
  { id: 'hotdogfan', name: t('characters.hotdogfan.name'), desc: t('characters.hotdogfan.desc'),
    look: { shirt: 0x58b05a, pants: 0x2f5ea8, hair: 0x5a3416, skin: 0xf1c49b, girl: false, design: 'rocker', hairStyle: 'mohawk', face: 'cool', eyes: 'green' } },
  { id: 'pink', name: t('characters.pink.name'), desc: t('characters.pink.desc'),
    look: { shirt: 0xe86e8f, pants: 0x7aa3d6, hair: 0x3a2213, skin: 0xf5d0ae, longHair: true, girl: true, design: 'artist', hairStyle: 'bun', face: 'blush', eyes: 'brown', hairAcc: 'flower', accent2: 0xf3e2c4, accent: 0xf2a7c3 } },
  { id: 'redcap', name: t('characters.redcap.name'), desc: t('characters.redcap.desc'),
    look: { shirt: 0xd8483c, pants: 0x2b2b33, hair: 0x4a2a12, skin: 0xe0ac7e, longHair: true, girl: true, design: 'skater', hairStyle: 'bob', face: 'cool', eyes: 'hazel', hairAcc: 'clip', accent2: 0xffd23f } },
  { id: 'sunny', name: t('characters.sunny.name'), desc: t('characters.sunny.desc'),
    look: { shirt: 0xf0b23b, pants: 0x6b4a2f, hair: 0x1f1a16, skin: 0xc68a5c, longHair: true, girl: true, design: 'tennis', hairStyle: 'ponytail', face: 'happy', eyes: 'dark', hairAcc: 'scrunchie', accent2: 0xd8483c } },
  { id: 'guide', name: t('characters.guide.name'), desc: t('characters.guide.desc'),
    look: { shirt: 0x58b05a, pants: 0x6b4a2f, hair: 0x5a3416, skin: 0xf1c49b, longHair: true, girl: true, design: 'ranger', hairStyle: 'braid', face: 'freckles', eyes: 'green', hairAcc: 'bow', accent2: 0xff8a3d } }
].forEach(c => Registry.defineCharacter(c));

/* ---------- 11f'. Bộ sticker chat (người chơi chỉ chat bằng sticker) ---------- */
// One tab per sticker group in game-data.json → chat: the server accepts exactly these
for (const g of gameData.chat.groups) {
  const items = Object.keys(gameData.chat.emoji).filter(e => gameData.chat.emoji[e][0] === g.id);
  Registry.defineStickerSet({ id: g.id, name: g.name, icon: g.icon, items });
}

/* ---------- 11g. Khu trưng bày cho map ngẫu nhiên ---------- */
Registry.defineExhibit({ id: 'lions', w: 6, h: 6, animals: ['animal_lion', 'animal_lion', 'animal_cub'], nature: ['rock', 'bush'] });
Registry.defineExhibit({ id: 'bears', w: 6, h: 6, animals: ['animal_bear'], nature: ['rock', 'tree'] });
Registry.defineExhibit({ id: 'zebras', w: 6, h: 6, animals: ['animal_zebra', 'animal_zebra', 'animal_zebra'], nature: ['tree', 'bush'] });
Registry.defineExhibit({ id: 'giraffes', w: 8, h: 7, animals: ['animal_giraffe', 'animal_giraffe'], nature: ['tree'] });
Registry.defineExhibit({ id: 'elephants', w: 10, h: 6, animals: ['animal_elephant', 'animal_baby'], water: 'pond', nature: ['tree', 'rock'] });
Registry.defineExhibit({ id: 'hippos', w: 8, h: 7, animals: ['animal_hippo', 'animal_hippo'], water: 'pond', nature: ['rock', 'bush'] });
Registry.defineExhibit({ id: 'penguins', w: 6, h: 6, animals: ['animal_penguin', 'animal_penguin', 'animal_penguin'], water: 'pond', nature: ['rock', 'tree_pine'] }); // MẪU MỚI

/* setUI and setZooMap already exported inline above */
