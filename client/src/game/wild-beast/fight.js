/**
 * Thú Hoang's fight on the screen, "Đại Chiến Thú Hoang" (downloaded the first time one stands in Sở Thú: ./plugin.js). The server
 * decides everything (server/src/wild-beast/fight.js: every tap's and skill's damage, the combo, Sơ Hở, the tug of war, the health);
 * this draws it and sends my taps (batched: one message every tap.batchMs with the count, never one per tap) and my skill presses:
 *   - the giant: its own Linh Thú model (./beast-body.js), falling onto the stage, tinted red in its rage, glowing GOLD all over in
 *     Sơ Hở (and when stunned), rearing and trembling while it gathers its big attack, staggering and flashing on big hits, slumping into
 *     sparks when beaten;
 *   - the brawl (./brawl.js): every fighter's lead carries its tamer (the real avatar on the real mount code), the team joust: charge,
 *     ram, bounce, circle; they dodge its swats on their own (a few fail, comically); nobody steers (no joystick);
 *   - my ONE button (./pad.js): ĐÁNH! (a tap = my mount rams, the ring fills) → the same button shows the next beast's skill when the
 *     ring is full → its REAL 3D show (./show.js, the duel's library) plays in the event of the press, before the server has heard of
 *     it (the server stays the authority: its answer corrects a refusal and settles the damage); the others' skills play short / mini /
 *     a flash by quality;
 *   - SƠ HỞ (the giant flashes gold, ×2, the button blinks), the TUG OF WAR (a bar on the giant and the button's ring: the room
 *     out-taps it and it falls stunned, or everyone is thrown), the COMBO (anyone's skills within a second chain), the RAGE;
 *   - hit juice: hit-stop 60–120 ms, flash, knockback and stagger of the giant, shake scaled to the hit, layered sound, dust;
 *   - the end: the finisher in slow motion with the slanted cut-in and the giant knocked far, the beasts cheer, then the SCENE (./hud.js:
 *     one result line, chips, the finisher and the top contributor apart) and the catch (a shrinking ring: tap ĐÁNH in the sweet spot,
 *     the ball, three shakes, caught or it breaks free).
 * Cheap on an old iPad: puppets are rigid-skinned world animals (one draw for all), the effect kits are the library's, the numbers
 * are a pool of sprites, the weakest quality plays no show but mine (and that one cheap) and the others' as a flash.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import * as R from '@shared/wild-beast';
import { formatGain } from '@shared/big-number';
import { Network } from '../../network.js';
import { kit } from '../../engine/kit.js';
import { Multiplayer } from '../../multiplayer.js';
import { app } from '../player.js';
import { getWorld, getEngine } from '../state.js';
import { Settings } from '../settings.js';
import { Sound } from '../../audio/sound.js';
import { sfxText } from '../../ui/sfx-text.js';
import { onFrame, whileFrame } from '../frame-hooks.js';
import { fxRing, fxSparks, fxPuffs } from '../fx.js';
import { createVfx } from '../arena/fx.js';
import { screenShake } from '../screen-shake.js';
import { setTagRange } from '../../ui/tag-anchor.js';
import { skillName } from '../duel/cutin.js';
import { t, shownName } from '../../i18n.js';
import * as Beast from './beast-body.js';
import { headingOf } from './beast-math.js';
import { createHud } from './hud.js';
import { createNumbers } from './numbers.js';
import { createPad, PAD_KEYS } from './pad.js';
import { Games } from '../games.js';
import { createBrawl } from './brawl.js';
import { createShows, entryOf } from './show.js';
import { playSkillFx } from '../skill-fx/index.js';
import { skillSound } from '../skill-fx/skill-fx-rules.js';
import '../duel/sounds.js'; // (the duel skills' own sounds)

const F = () => gameData.wildBeast.fight;
const NAMES_FAR_M = 14;
const COLORS = [0xc8452f, 0x4fb3e8, 0x6cc24a, 0xf2d16b, 0xb06cd8, 0xf28c3a, 0x4fd0b0, 0xe86aa0];
const now = () => performance.now();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mineId = () => Multiplayer.localAgentId;
const modelOf = id => (id === mineId() ? app.player : ((Multiplayer.remoteAgents.get(id) || {}).model || null));
const meAt = () => (app.player && app.player.g && app.player.g.position) || null;
const quality = () => Settings.get('quality') || 'high';
const calm = () => !!Settings.get('reduceMotion');
const hashOf = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return h; };

let S = null;            // the round on this screen
let FX = null;           // { w, vfx, numbers, shows } built once per world
let soon = null;         // MSG.WILD 'soon': whether I own the one coming
let level = 1;           // mine (for the predicted numbers)
let hud = null, pad = null;
Network.on('onProfile', p => { if (p && p.level) level = p.level; });

/* ── Effects, built once per world ─────────────────────── */
function fx() {
  const w = getWorld(), eng = getEngine();
  if (!w || !w.dynamicRoot || !eng) return null;
  if (FX && FX.w === w) return FX;
  dropFx();
  const lv = quality(), low = lv === 'low';
  FX = { w, vfx: createVfx(w.dynamicRoot, lv), numbers: createNumbers(w.dynamicRoot, low ? 12 : 22), shows: createShows({ engine: eng, quality: lv }) };
  return FX;
}
function dropFx() {
  if (!FX) return;
  try { FX.vfx.dispose(); FX.numbers.dispose(); FX.shows.dispose(); } catch (e) { console.error(e); }
  FX = null;
}

/* ── Words: at most two at a time over the beast ───────── */
const words = [];
function word(model, text, tone, height, prio = 0) {
  if (!model || !text) return;
  const t0 = now();
  while (words.length && words[0] < t0) words.shift();
  if (words.length >= 2 && prio < 2) return;
  if (sfxText(model, text, tone, height + words.length * 0.8)) words.push(t0 + 900);
}
const bossModel = () => (S && S.rig ? { g: S.rig.root } : null);
const chest = (out = new THREE.Vector3()) => Beast.partWorld(S.rig, 'chest', out);
const elHex = sp => Beast.HANH_HEX[R.elementOf(sp, gameData)] || 0xffffff;
const call = (text, tone) => { if (hud) hud.callout(text, tone); };
const nameOf = id => shownName(S.names.get(id) || (modelOf(id) || {}).name || '');

/* ── The round ─────────────────────────────────────────── */
const T = () => F().tap;
function begin(d) {
  const w = getWorld(), f = fx();
  if (!w || !f) return;
  if (S) endCleanup();
  const t0 = now(), lv = quality();
  const rig = Beast.buildRig(d.species, d.size);
  w.dynamicRoot.add(rig.root);
  rig.root.position.set(d.x, 0, d.z);
  S = {
    species: d.species, x: d.x, z: d.z, size: d.size, br: d.br, max: d.max, hp: d.hp, ph: d.ph, m: d.m, f: d.f, weak: d.weak,
    stunUntil: t0 + (d.stun || 0), soUntil: t0 + (d.so || 0), tug: null, endAt: t0 + d.end, fightAt: t0 + d.fightIn, startAt: t0 - Math.max(0, F().enterSec * 1000 - d.fightIn),
    rig, built: d.size, heading: headingOf(d.f), modeAt: t0, board: d.board || [], names: new Map(), teams: new Map(),
    en: 0, rot: 0, chain: { n: 0, at: 0 }, pend: 0, sentAt: 0, tapTimes: [], taps: 0, hudAt: 0, defeatSlow: 0, stopUntil: 0, ended: false, last: null, tintAt: 0, rage: 0,
    watch: d.role === 'watch', focus: null, helpers: new Set(d.helpers || []), cutAt: 0, touched: false, finished: false, comboAt: 0, shown: 0, shownAt: 0, kick: null, ramFx: 0, ramAt: 0, soWas: false,
  };
  S.brawl = createBrawl({ boss: () => S, quality: lv, onRam });
  if (!hud) hud = createHud();
  if (!pad) pad = createPad({ onTap: tapMine, onSkill: skillMine, onThrow: () => throwBall() });
  S.focus = { _wild: true, x: S.x, y: 0.9, z: S.z, closer: 1, fit: { r: clamp(S.br + 7.5, 11, 22), below: 0.5, above: Math.max(4.6, rig.h) } }; // (the camera frame of the arena: Games.viewFocus asks for it)
  hud.mount(); if (!S.watch) pad.mount(); // (busy in a match or a race: the beast is drawn, no pad, no camera pull, no body hidden)
  setTagRange(NAMES_FAR_M);
  for (const [id, team] of Object.entries(d.teams || {})) join(Number(id), team, '');
  if (d.fightIn > 0) { Sound.play('roar'); word(bossModel(), t('wild.enter'), 'roof', 6, 2); }
  if (d.tug) S.tug = { until: t0 + d.tug[0], total: d.tug[1], room: d.tug[2], need: d.tug[3] };
  takeRow();
}

/** A fighter's team (or a late one's): puppets for it; mine also makes my button. */
function join(id, team, name) {
  if (!S || !team.length) return;
  const me = id === mineId();
  if (name) S.names.set(id, name);
  S.teams.set(id, team);
  S.brawl.add(id, team, { mine: me, name: me ? '' : nameOf(id), color: COLORS[Math.abs(hashOf(id)) % COLORS.length] });
  S.brawl.relayout();
  if (me) { S.myTeam = team; pad.set(team); }
}

function ingest(d) {
  if (!S) return;
  const t0 = now();
  if (d.m !== S.m) {
    S.modeAt = t0;
    if (d.m === 'roar') { call(t('wild.rage'), 'big warn'); Sound.play('roar'); screenShake.kick(0.3); fxRing(S.x, S.z, { color: 0xd8452f, from: 1, to: S.br + 9, dur: 0.9, width: 0.35 }); }
    if (d.m === 'stun') { call(t('wild.stunCall'), 'big'); Sound.play('heavy_thud'); screenShake.kick(0.25); fxPuffs(S.x, S.z, { count: 8, spread: S.br, dur: 0.9 }); S.brawl.volley(1); S.brawl.frenzy(true); }
    else if (S.m === 'stun') S.brawl.frenzy(!!d.tug);
    if (d.m === 'gather') { call(t('wild.tugCall'), 'warn'); Sound.play('wb_gather'); S.brawl.frenzy(true); S.tugTaps = 0; }
  }
  if (d.max) S.max = d.max;
  if (d.sz && d.br && d.sz !== S.size) { S.size = d.sz; S.br = d.br; S.rig.grow(d.sz / S.built); S.brawl.relayout(); } // (the crowd made it bigger)
  const was = S.ph;
  Object.assign(S, { hp: d.hp, ph: d.ph, m: d.m, f: d.f, weak: d.weak, stunUntil: t0 + (d.stun || 0), soUntil: t0 + (d.so || 0), endAt: t0 + d.end });
  S.tug = d.tug ? { until: t0 + d.tug[0], total: d.tug[1], room: d.tug[2], need: d.tug[3], at: t0 } : null;
  if (!S.tug && d.m !== 'stun') S.brawl.frenzy(false);
  if (d.ph > was) S.brawl.relayout();
  if (d.board) S.board = d.board;
  for (const [id, team, name] of d.joins || []) { if (!S.teams.has(id)) join(id, team, name); else if (name) S.names.set(id, name); }
  for (const [id, kind, a] of d.land || []) landed(kind, a, id);
  for (const [id, kind, a, due] of d.atks || []) telegraphed(kind, a, due);
  for (const w of d.words || []) {
    if (w === 'last') { call(t('wild.lastCall'), 'big warn'); Sound.play('roar'); }
    if (w === 'so') exposed();
  }
  for (const row of d.tp || []) tapRow(row);
  for (const row of d.sk || []) skillRow(row, t0);
  for (const won of d.tugs || []) tugDone(won);
  if (d.last && !S.finished) { S.last = d.last; finisher(d.last, d.lastSp); }
}

/** SƠ HỞ: the whole giant flashes gold, a big callout, the swarm goes in; the button turns gold (./pad.js, from `so` in the frame). */
function exposed() {
  call(t('wild.soCall'), 'big');
  S.brawl.volley(0.8);
  S.flashT = 0.14;
  if (!calm() && quality() !== 'low') FX.shows.flash('#ffe28a', 0.25, 260);
  word(bossModel(), t('wild.soWord'), 'sun', S.rig.h + 1.2, 2);
}

/** The tug of war ended (server): the room won (it is stunned: ./ingest's mode change makes the burst) or it lands (the throw is `landed('big')`). */
function tugDone(won) {
  if (won) { call(t('wild.tugWin'), 'save'); Sound.play('fanfare'); screenShake.kick(0.4); kickBoss(5, 0.5); hitStop(110); fxRing(S.x, S.z, { color: 0xffd23f, from: 1, to: S.br + 10, dur: 0.8, width: 0.4 }); S.brawl.volley(1); }
  else call(t('wild.tugLose'), 'warn');
}

/** A swat is telegraphed (kind, heading a, ms to land): the beasts in its shape dodge, a few fail. */
function telegraphed(kind, a, due) {
  const A = F().attacks[kind];
  if (!A) return;
  const tx = S.x + Math.cos(a) * (S.br + 4), tz = S.z + Math.sin(a) * (S.br + 4);
  S.brawl.telegraph(R.shapeOf(kind, F(), S.x, S.z, S.br, tx, tz), due);
}

/** One of its swats came down (kind, heading a), or the big attack (kind 'big'): the beasts that did not dodge are thrown. */
function landed(kind, a) {
  if (kind === 'big') {
    S.brawl.knockAll(1.4);
    screenShake.kick(0.6); Sound.play('heavy_thud'); hitStop(90);
    fxRing(S.x, S.z, { color: 0xff6a3a, from: 1, to: S.br + 14, dur: 0.9, width: 0.5 });
    FX.vfx.shock(S.x, 0, S.z, { r: Math.min(8, S.br + 3) });
    S.rig.lungeT = 0.15;
    call(t('wild.ouch'), 'warn');
    return;
  }
  const A = F().attacks[kind];
  if (!A) return;
  const tx = S.x + Math.cos(a) * (S.br + 4), tz = S.z + Math.sin(a) * (S.br + 4), shape = R.shapeOf(kind, F(), S.x, S.z, S.br, tx, tz);
  S.brawl.knock(shape, kind === 'skill' ? 1.25 : 1, kind === 'slam' ? 1 : 0.7);
  S.rig.lungeT = 0.15;
  if (quality() !== 'low') {
    const at = kind === 'slam' ? { x: tx, z: tz, r: shape.r } : { x: S.x + Math.cos(a) * (S.br + 2), z: S.z + Math.sin(a) * (S.br + 2), r: shape.r };
    FX.vfx.shock(at.x, 0, at.z, { r: Math.min(6, shape.r) });
    if (kind === 'skill') { try { S.rig.land(at); } catch (e) { console.error(e); } word(bossModel(), skillName(S.species), 'roof', S.rig.h + 1.2, 2); }
  }
  screenShake.kick(kind === 'skill' ? 0.35 : 0.18);
  Sound.play('heavy_thud', { gain: 0.5 });
}

/* ── Hit juice ─────────────────────────────────────────── */
/** Everything but the screen's own UI freezes for `ms` (60–120): a big hit has weight. */
function hitStop(ms) { if (!calm()) S.stopUntil = Math.max(S.stopUntil, now() + clamp(ms, 60, 120)); }
/** The giant is knocked back `m` metres from the way the blow came (it staggers and comes back), `k` the lean. */
function kickBoss(m, k = 0.3) {
  const a = Math.random() * Math.PI * 2;
  S.kick = { dx: Math.cos(a) * m, dz: Math.sin(a) * m, t: 0, T: m > 5 ? 1.3 : 0.4, k };
}
/** A beast of any team rammed the giant (./brawl.js): mine always shows; the others by a budget a frame (no crowd of effects). */
function onRam(p) {
  if (!S || S.ended) return;
  const mine = p.team.mine, t0 = now();
  if (mine) {
    S.rig.hit(0.5); S.flashT = 0.05;
    Sound.play('hit_knock', { gain: p.lead ? 0.5 : 0.3 });
    if (quality() !== 'low') fxPuffs(p.x, p.z, { count: 2, spread: 0.6, dur: 0.45 });
    if (!calm()) screenShake.kick(p.lead ? 0.1 : 0.05);
    return;
  }
  if (t0 !== S.ramAt) { S.ramAt = t0; S.ramFx = 0; }
  if (S.ramFx++ >= (quality() === 'high' ? 2 : 1)) return;
  S.rig.hit(0.25);
  if (quality() === 'high' && Math.random() < 0.5) fxPuffs(p.x, p.z, { count: 1, spread: 0.5, dur: 0.4 });
  if (t0 - (S.ramSnd || 0) > 140) { S.ramSnd = t0; Sound.play('hit_knock', { gain: 0.1 }); }
}

/* ── Taps and skills ───────────────────────────────────── */
const stunned = t0 => t0 < S.stunUntil;
const exposedNow = t0 => t0 < S.soUntil;
/** The giant's body at the side a beast stands on (where its skill goes to). */
function route(from) {
  const dx = from.x - S.x, dz = from.z - S.z, d = Math.hypot(dx, dz) || 1, r = S.br * 0.78;
  return { x: S.x + dx / d * r, z: S.z + dz / d * r };
}
const fallbackFrom = id => { const m = modelOf(id), p = m && m.g ? m.g.position : null; return p ? { x: p.x, z: p.z } : { x: S.x + S.br + 3, z: S.z + 3 }; };
const canHit = t0 => !!S && !S.ended && !!S.myTeam && t0 >= S.fightAt && !['enter', 'fall', 'flee'].includes(S.m);

/** Send the taps not sent yet as ONE count (every tap.batchMs, and before a skill press): the network stays cheap. */
function flushTaps(force) {
  if (!S || !S.pend) return;
  const t0 = now();
  if (!force && t0 - S.sentAt < T().batchMs) return;
  Network.send(MSG.WILD, { op: 'tap', n: S.pend });
  S.pend = 0; S.sentAt = t0;
}

/** A tap of mine: my mount rams at once, the ring fills, a gold number; the count goes to the server in the next batch. Always true (the pad plays the squash). */
function tapMine() {
  const t0 = now();
  if (!canHit(t0)) return true;
  S.touched = true; S.pend++; S.taps++;
  S.tapTimes.push(t0);
  S.en = Math.min(T().energy, S.en + 1);
  S.brawl.strike(mineId());
  const so = exposedNow(t0), stun = stunned(t0), dmg = R.tapDmg({ power: R.powerOf(level, F()), so, stun }, F());
  const c = chest();
  FX.numbers.show('meTap', c.x, c.y + 1, c.z, dmg, so || stun ? 'skill' : 'mine');
  if (so || stun) { S.rig.hit(0.6); if (!calm() && quality() !== 'low' && S.taps % 3 === 0) FX.shows.flash('#ffe28a', 0.1, 120); }
  if (S.tug) S.tugMine = (S.tugMine || 0) + 1;
  return true;
}

/** A press of the skill button, the ring full: the next beast's skill, at once and optimistically; false when it is not ready. */
function skillMine() {
  const t0 = now();
  if (!canHit(t0) || S.en < T().energy - T().slack) return false;
  flushTaps(true);
  const i = R.slotOf(S.rot, S.myTeam.length), sp = S.myTeam[i];
  S.rot++; S.en = 0; S.touched = true;
  Network.send(MSG.WILD, { op: 'skill' });
  // the combo as I can tell it: skills within windowMs of the last one I know of chain
  const chain = t0 - S.chain.at <= F().combo.windowMs ? S.chain.n + 1 : 1;
  S.chain = { n: chain, at: t0 };
  pad.combo = chain - 1;
  if (chain >= 2) combo(chain, R.comboMult(chain, F()), false);
  const stun = stunned(t0), so = exposedNow(t0), weak = R.elementOf(sp, gameData) === S.weak, rarity = (gameData.spirits.species[sp] || {}).rarity;
  const b = R.skillDmg({ slot: i, rarity, chain, stun, so, weak, power: R.powerOf(level, F()) }, F());
  castShow(mineId(), i, sp, b.dmg, true, so || stun ? 'crit' : 'skill');
  return true;
}

/** The show of a beast's skill: its puppet casts, the library's show flies from it to the giant, the blow lands with a number. */
function castShow(id, slot, sp, dmg, mine, kind) {
  const f = FX, at = S.brawl.cast(id, slot), from = at ? { x: at.x, z: at.z } : fallbackFrom(id), to = route(from);
  const t0 = now();
  let numbered = false;
  const onHit = (h, k) => {
    if (!S) return;
    S.rig.hit(mine ? 0.9 : 0.4); S.flashT = 0.07;
    const c = chest();
    if (!numbered) { numbered = true; f.numbers.show(mine ? 'meSk' : `sk${id}`, c.x, c.y + (mine ? 1.4 : 0.6), c.z, dmg, mine ? kind : 'room'); }
    if (mine || k === 0) Sound.play(`skill_${(entryOf(sp) || { el: 'tho' }).el}_impact`, { gain: mine ? 0.7 : 0.18 });
    if (mine) {
      Sound.play('wb_thump', { gain: 0.6 });
      kickBoss(kind === 'crit' ? 2.6 : 1.6, 0.4); hitStop(kind === 'crit' ? 100 : 70);
      if (!calm()) screenShake.kick(kind === 'crit' ? 0.3 : 0.16);
      if (quality() !== 'low') fxPuffs(to.x, to.z, { count: 4, spread: 1.2, dur: 0.6 });
    }
  };
  let ms = 0;
  try { ms = f.shows.play({ species: sp, mine, from, to, onHit }); } catch (e) { console.error('wild show', e); }
  if (!ms) { // no show here (Low, too many at once): a flash and a number; mine at Low its own cheap skill look
    const sk = Beast.skillOf(sp);
    if (mine && quality() === 'low') playSkillFx({ recipe: sk.recipe, element: sk.element, from: { x: from.x, y: 0, z: from.z }, to: { x: to.x, y: 0, z: to.z }, tier: 2, size: 1, r: Math.min(4, S.br), onHit: el => Sound.play(skillSound(el), { gain: 0.7 }) });
    else fxRing(to.x, to.z, { color: elHex(sp), from: 0.4, to: mine ? 2.6 : 1.8, dur: 0.4, width: 0.16 });
    setTimeout(() => onHit({}, 0), mine ? 220 : 120);
  }
  if (mine) {
    if (t0 - S.cutAt > 2500 && S.chain.n < 2 && quality() !== 'low') { S.cutAt = t0; f.shows.cut(sp, { big: false }); }
    if (!calm() && quality() !== 'low') f.shows.flash(`#${elHex(sp).toString(16).padStart(6, '0')}`, 0.12, 160);
  }
}

/** The taps of others (and mine, already felt) in the last 250 ms: their lead rams, a small white number (mine is big and gold, from the tap itself). */
function tapRow([a, n, dmg]) {
  if (a === mineId()) return;
  const c = chest();
  FX.numbers.show('room', c.x, c.y + S.rig.h * 0.45, c.z, dmg, 'room');
  for (let k = 0; k < Math.min(2, n); k++) S.brawl.strike(a);
}

/** A skill row of the server: others' (mine I played when I pressed them, but the auto ones), and the combo it made. */
function skillRow([a, slot, sp, dmg, chain, flags, mult], t0) {
  const me = a === mineId(), auto = !!(flags & 4);
  S.chain = { n: Math.max(chain, me ? S.chain.n : 0), at: t0 };
  if (chain >= 2 && !auto) { combo(chain, mult, mult > (S.comboMult || 1)); S.comboMult = mult; S.comboAt = t0; }
  if (chain < 2 && t0 - S.comboAt > 1500) S.comboMult = 1;
  if (me) { S.rot = Math.max(S.rot, slot + 1); if (auto) S.en = 0; }
  if (me && !auto) return;
  // the others': a few shows, the rest a flash and a number
  if (t0 - S.shownAt > 260) { S.shownAt = t0; S.shown = 0; }
  if (++S.shown <= 4) castShow(a, slot, sp, dmg, me, 'room');
  else { const c = chest(); FX.numbers.show('room', c.x, c.y + S.rig.h * 0.5, c.z, dmg, 'room'); S.brawl.cast(a, slot); }
}
/** The chain grows: the one counter pops (./hud.js combo), a rising sound when the multiplier rose. */
function combo(chain, mult, sound) {
  hud.combo(`COMBO ×${Number.isInteger(mult) ? mult : mult.toFixed(1)}`, chain);
  if (sound) Sound.play('combo_up');
  if (pad) pad.combo = Math.min(8, chain - 1);
}

/** The last blow: slow motion, a hit-stop, the finisher's slanted cut-in, the giant knocked far, everyone cheers. */
function finisher(a, sp) {
  S.finished = true;
  S.defeatSlow = now() + 1100;
  Sound.play('fanfare'); Sound.play('wb_thump'); screenShake.kick(0.55);
  hitStop(120); kickBoss(9, 0.7);
  if (sp && quality() !== 'low') FX.shows.cut(sp, { big: true, side: a === mineId() ? 'L' : 'R' });
  if (!calm()) FX.shows.flash('#fff2d0', 0.5, 420);
  S.brawl.cheer();
  const m = modelOf(a);
  if (m) word(m, t('wild.finish'), 'sun', 2.6, 2);
  const c = chest();
  fxSparks(c.x, c.y, c.z, { count: quality() === 'low' ? 10 : 26, color: S.rig.color, speed: 5, up: 6, dur: 1.2, size: 1.4, glow: 1 });
}

/* ── Every frame ───────────────────────────────────────── */
const _white = new THREE.Color(0xffffff);
let classOn = false; // body.wb-fight as this view set it (touched only on a change)
function fightClass(on) { if (on !== classOn) { classOn = on; document.body.classList.toggle('wb-fight', on); } }
let lastFrame = 0;
onFrame('wildFight', () => {
  const t0 = now(), dtRaw = lastFrame ? Math.min(0.1, (t0 - lastFrame) / 1000) : 0.016;
  lastFrame = t0;
  if (!S || !FX) { fightClass(false); return; }
  try { frame(dtRaw, t0); } catch (e) { console.error('wild fight', e); }
});
const POSE = { windup: 'windup', stun: 'dizzy', roar: 'roar', gather: 'gather' };
function frame(dt, t0) {
  fightClass(!S.ended && !S.watch);
  const frozen = t0 < S.stopUntil, slow = S.defeatSlow > t0 ? 0.3 : 1, sdt = frozen ? 0 : dt * slow;
  const stun = stunned(t0), so = exposedNow(t0);
  const wind = S.m === 'windup' ? clamp((t0 - S.modeAt) / (F().windSec * 1000), 0, 1) : 0;
  const st = { mode: POSE[S.m] || 'walk', moving: 0, open: stun || so || S.m === 'gather', rage: S.ph, modeT: (t0 - S.modeAt) / 1000, wind };
  const want = headingOf(S.f);
  let dh = want - S.heading;
  while (dh > Math.PI) dh -= 2 * Math.PI;
  while (dh < -Math.PI) dh += 2 * Math.PI;
  S.heading += dh * Math.min(1, dt * 10);
  S.rig.root.rotation.y = S.heading;
  S.rig.root.position.y = Beast.enterY((t0 - S.startAt) / 1000);
  if (S.rig.root.position.y === 0 && !S.landed) { S.landed = true; screenShake.kick(0.45); Sound.play('heavy_thud'); fxPuffs(S.x, S.z, { count: 14, spread: S.br, dur: 1 }); }
  // knockback and stagger: a push away that eases back (a big blow's flash and lean)
  let kx = 0, kz = 0, lean = 0;
  if (S.kick) {
    S.kick.t += sdt;
    const u = clamp(S.kick.t / S.kick.T, 0, 1), e = Math.sin(u * Math.PI) * (1 - u * 0.3);
    kx = S.kick.dx * e; kz = S.kick.dz * e; lean = S.kick.k * e;
    if (u >= 1) S.kick = null;
  }
  S.rig.root.position.x = S.x + kx; S.rig.root.position.z = S.z + kz;
  S.rig.root.rotation.z = lean * 0.4;
  Beast.poseRig(S.rig, st, sdt);
  if (!S.ended) tintStep(t0, stun, so);
  if (S.flashT > 0) { S.flashT -= dt; S.rig.aura.material.color.setHex(S.rig.color).lerp(_white, 0.45); } else S.rig.aura.material.color.setHex(so || stun ? 0xffd23f : S.ph ? 0xd8452f : S.rig.color);
  S.brawl.hide(true);
  S.brawl.step(sdt, t0 / 1000, S.m);
  FX.shows.update(sdt);
  FX.vfx.update(sdt);
  FX.numbers.update(dt);
  flushTaps(false);
  if (S.ended) {
    if (S.holdBody && S.rig.defeat) S.rig.defeat.t = Math.min(S.rig.defeat.t, 1.4); // (the catch comes: it lies slumped until the ball takes it)
    if (S.rig.defeat && Beast.defeatDone(S.rig) && !S.gone) { S.gone = true; S.rig.root.visible = false; }
    return;
  }
  // the HUD and the button, ten times a second (and the ring on every frame a tap changed it: the button is updated by `tapMine` through this too)
  if (t0 - S.hudAt > 100) {
    S.hudAt = t0;
    const sp = gameData.spirits.species[S.species], lack = !!soon && soon.species === S.species && !soon.has;
    const mine = S.board.findIndex(r => r[0] === mineId());
    hud.set({
      title: `${t('wild.title', { name: sp ? sp.name : S.species })}${lack ? ` · ${t('wild.isNew')}` : ''}`, hp: S.hp, max: S.max, weak: S.weak, open: stun || so,
      final: S.hp > 0 && S.hp <= S.max * F().lastHitAt, clock: R.clockOf(Math.max(0, S.endAt - t0)),
      rankText: mine >= 0 ? t('wild.rank', { n: mine + 1 }) : '',
    });
    if (S.tug) {
      const k = tugPull(t0), time = clamp((t0 - (S.tug.until - S.tug.total)) / S.tug.total, 0, 1);
      hud.tug(k, time, t('wild.tugBar', { n: Math.min(S.tug.need, Math.round(k * S.tug.need)), need: S.tug.need }));
    } else { hud.tug(null); S.tugMine = 0; }
    if (S.hp > 0 && S.hp <= S.max * F().lastHitAt && !S.finalSaid) { S.finalSaid = true; word(bossModel(), t('wild.final'), 'roof', S.rig.h + 1, 2); }
    if (t0 - S.chain.at > 1300 && pad.combo) pad.combo = 0;
  }
  if (S.myTeam) {
    while (S.tapTimes.length && t0 - S.tapTimes[0] > 350) S.tapTimes.shift();
    pad.tick({ energy: S.en / T().energy, next: S.myTeam[R.slotOf(S.rot, S.myTeam.length)], so, tug: S.tug ? tugPull(t0) : -1 });
  }
}
/** The room's pull 0..1: what the server counted plus my taps of the last third of a second (they are on their way). */
function tugPull(t0) {
  const tg = S.tug, pend = S.tapTimes.length;
  return clamp((tg.room + (S.m === 'gather' ? pend : 0)) / Math.max(1, tg.need), 0, 1);
  void t0;
}
/** The giant's own colours: red in its rage, GOLD all over in Sơ Hở and when stunned, a red pulse while it gathers (only when it changed, 15 times a second). */
function tintStep(t0, stun, so) {
  if (t0 - S.tintAt < 66) return;
  S.tintAt = t0;
  const rage = S.ph > 0 ? Math.min(1, S.rage + 0.12) : 0;
  const glow = S.m === 'gather' ? 0.35 + 0.35 * Math.sin(t0 / 90) : so ? 0.85 + 0.15 * Math.sin(t0 / 50) : stun ? 0.45 + 0.15 * Math.sin(t0 / 140) : 0;
  const key = `${Math.round(rage * 20)}|${Math.round(glow * 30)}|${S.m === 'gather' ? 'g' : 's'}|${so ? 1 : 0}`;
  S.rage = rage;
  if (key === S.tintKey) return;
  S.tintKey = key;
  S.rig.tint(so ? 0xffd23f : 0xc8301f, so ? Math.max(rage * 0.5, 0.35) : rage * 0.5, S.m === 'gather' ? 0xff4020 : 0xffc840, glow);
}
/* ── The end ───────────────────────────────────────────── */
let pendingResult = null, pendingCatch = null;
const teamLead = id => { const tm = S && S.teams.get(id); return (tm && tm[0]) || ''; };
function endRound(d) {
  if (!S) return;
  flushTaps(true);
  S.ended = true;
  fightClass(false);
  S.rig.tint(0xc8301f, 0, 0xffc840, 0);
  S.rig.startDefeat();
  const sp = gameData.spirits.species[d.species], name = sp ? sp.name : d.species;
  S.brawl.cheer(); S.brawl.hide(false);
  if (d.won && !S.finished) finisher(d.last, d.lastSp);
  else if (!d.won) word(bossModel(), t('wild.ranAway'), 'roof', S.rig.h + 1, 2);
  if (d.won) for (const id of S.helpers) { const m = modelOf(id); if (m) word(m, t('wild.cheer'), 'leaf', 2.4); }
  // the SCENE: Thắng rồi! / Thua rồi!, one line of what I got, one line of the catch, my place: nothing else
  const mine = (d.tiers || []).find(r => r[0] === mineId());
  S.expect = !!(d.won && mine); // a won round I earned a tier in: the catch ring (or a reason) comes next
  if (S.touched || mine) hud.end({ title: d.won ? t('wild.won') : t('wild.lost'), win: !!d.won, rank: mine ? mine[3] || mine[2] : 0 });
  else hud.hideTop();
  S.endName = name; S.endAt2 = now();
  if (pendingResult) { const r = pendingResult; pendingResult = null; showResult(r); }
}
/** MSG.WILD 'result': what I got (coins, egg) on its one line; the catch ring when I may throw. Caught / escaped come with 'catch'. */
function showResult(r) {
  if (!hud) return;
  if (!S || !S.ended) { pendingResult = r; return; }
  const name = S.endName || r.species;
  if (!r.did) hud.end({ title: r.won ? t('wild.won') : t('wild.lost'), win: !!r.won, line: t('wild.idle') });
  if (r.gain) hud.reward({ coins: formatGain(r.gain) });
  if (r.egg) hud.reward({ egg: t(`duel.rank_${r.egg}`) });
  if (r.why === 'today') { hud.catchLine(t('wild.todayLine'), S.species, 'dim'); call(t('wild.today'), 'save'); }
  if (r.ring) ringStart(r, name);
}
/** MSG.WILD 'catch': the roll after my throw. */
function showCatch(c) {
  if (!S) { pendingCatch = c; return; }
  S.catchRes = c;
}

/* ── The catch ring: tap ĐÁNH when the shrinking ring is in the sweet spot (the more of the fight was mine the wider it is) ── */
let ringState = null;
function ringStart(r, name) {
  if (!S || !hud || ringState) return;
  const C = gameData.wildBeast.catch, mine = S.board.find(x => x[0] === mineId()), share = mine ? mine[1] / 1000 : 0.1, sweet = R.sweetOf(share, C), at = 0.3;
  const box = document.createElement('div'), tgt = document.createElement('i'), run = document.createElement('i'), tip = document.createElement('b');
  box.className = 'wb-ring'; tgt.className = 'tgt'; run.className = 'run'; tip.textContent = t('wild.ringHint');
  const D = 220, outer = (at + sweet / 2) * D, band = Math.max(8, sweet * D / 2);
  Object.assign(tgt.style, { left: `${(D - outer) / 2}px`, top: `${(D - outer) / 2}px`, width: `${outer}px`, height: `${outer}px`, borderWidth: `${band / 2}px`, inset: 'auto' });
  Object.assign(run.style, { animation: `wb-shrink ${C.ring.sec}s linear forwards` });
  box.append(tgt, run, tip);
  document.body.append(box);
  hud.compact(true);
  oddsShow(r);
  document.body.classList.add('wb-throw'); pad.throwing(true);
  ringState = { box, run, tgt, start: now(), sweet, at, name, r, done: false, q: 0 };
  const timer = setTimeout(() => throwBall(), C.ring.sec * 1000 + 80);
  ringState.timer = timer;
}
/* ── The odds, built before the player's eyes: the beast's rarity, my place, the total; after the throw the ring's multiplier and the final percent ── */
let oddsEl = null, oddsBar = null, oddsTxt = null, oddsRun = 0, oddsTimers = [];
const pctOf = x => Math.round(x * 100);
function oddsClear() { oddsTimers.forEach(clearTimeout); oddsTimers = []; oddsRun++; if (oddsEl) { oddsEl.remove(); oddsEl = null; } }
function oddsPaint(n) { if (oddsTxt) oddsTxt.textContent = t('wild.odds', { n }); if (oddsBar) oddsBar.style.width = `${n}%`; }
/** ONE number under the ring ("Cơ hội bắt: 70%") with a small filling bar: it fills when the catch starts (the weakest quality and reduced motion: just there). */
function oddsShow(r) {
  oddsClear();
  const to = pctOf(r.odds || 0);
  oddsEl = document.createElement('div'); oddsEl.className = 'wb-odds'; oddsTxt = document.createElement('b'); const bar = document.createElement('i'); oddsBar = document.createElement('u');
  bar.append(oddsBar); oddsEl.append(oddsTxt, bar); document.body.append(oddsEl);
  if (quality() === 'low' || calm()) { oddsPaint(to); return; }
  oddsTween(0, to, 500);
}
/** The number runs from `from` to `to` (about `ms`). */
function oddsTween(from, to, ms) {
  const id = ++oddsRun, t0 = performance.now();
  const step = () => { if (id !== oddsRun || !oddsEl) return; const k = Math.min(1, (performance.now() - t0) / ms); oddsPaint(Math.round(from + (to - from) * k)); if (k < 1) setTimeout(step, 33); };
  step();
}
/** After the tap: the number goes to its final value (the ring's multiplier is in it, never named). */
function oddsThrow(r, q) {
  if (!oddsEl) return;
  const m = R.ringMult(q, gameData.wildBeast.catch), from = pctOf(r.odds || 0), to = pctOf(Math.min(1, (r.odds || 0) * m));
  if (quality() === 'low' || calm()) oddsPaint(to); else oddsTween(from, to, 700);
}
/** The throw: the ring's result (0 missed, 1 inside, 2 in the middle) goes to the server with the throw; the ball flies. */
function throwBall() {
  const g = ringState;
  if (!g || g.done) return;
  g.done = true; clearTimeout(g.timer);
  const C = gameData.wildBeast.catch, size = R.ringAt(now() - g.start, C), q = size <= 0.01 ? 0 : R.ringQ(size, g.sweet, g.at);
  Network.send(MSG.WILD, { op: 'throw', q });
  oddsThrow(g.r, q);
  g.box.classList.add('out'); g.run.style.animation = 'none'; g.run.style.scale = String(size);
  if (q) g.box.classList.add('hit');
  g.box.lastChild.textContent = '';
  if (q === 2) { Sound.play('wb_ting'); screenShake.kick(0.1); } else Sound.play(q ? 'wb_tap' : 'wb_no');
  document.body.classList.remove('wb-throw'); pad.throwing(false); pad.set([]);
  setTimeout(() => { g.box.remove(); }, 650);
  ringState = null;
  catchBall(g.r, g.name, q);
}

/* ── The catch: a ball flies to where it lay, the beast is drawn into it, it shakes three times, then holds it or breaks open ── */
let ballGeo = null;
function catchBall(r, name, q) {
  const w = getWorld(), p = meAt();
  if (!w || !p || !S) return;
  if (pendingCatch) { S.catchRes = pendingCatch; pendingCatch = null; }
  if (!ballGeo) ballGeo = { top: new THREE.SphereGeometry(0.5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), bot: new THREE.SphereGeometry(0.5, 8, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), band: new THREE.CylinderGeometry(0.52, 0.52, 0.09, 8) };
  const g = new THREE.Group(), mats = [kit.toonMat({ color: 0xd8483c }), kit.toonMat({ color: 0xfff8e7 }), kit.toonMat({ color: 0x4a3320 })];
  g.add(new THREE.Mesh(ballGeo.top, mats[0]), new THREE.Mesh(ballGeo.bot, mats[1]), new THREE.Mesh(ballGeo.band, mats[2]));
  w.dynamicRoot.add(g);
  const from = { x: p.x, z: p.z }, to = { x: S.x, z: S.z }, species = S.species, size = S.built, color = S.rig.color, root = S.rig.root, round = S;
  const start = now() + 80, FLY = 650, SUCK = 700, SHAKE = 520;
  let done = false, rig2 = null;
  whileFrame('wildBall', () => {
    const ms = now() - start;
    if (ms < 0) { g.visible = false; return true; }
    g.visible = true;
    const fly = clamp(ms / FLY, 0, 1);
    if (fly < 1) { g.position.set(from.x + (to.x - from.x) * fly, 0.5 + Math.sin(fly * Math.PI) * 4, from.z + (to.z - from.z) * fly); g.rotation.x += 0.3; return true; }
    g.rotation.x = 0;
    // the beast is drawn in: it shrinks into the ball, sparks stream towards it
    const suck = clamp((ms - FLY) / SUCK, 0, 1);
    g.position.set(to.x, 0.5 + (1 - suck) * 1.4, to.z);
    if (suck < 1) {
      root.scale.setScalar(Math.max(0.03, 1 - suck));
      if (Math.random() < 0.5) fxSparks(to.x, 1 + Math.random() * 2, to.z, { count: 2, color, speed: 2, up: 1, dur: 0.5, size: 1, glow: 1 });
      return true;
    }
    root.visible = false; round.gone = true;
    const s = (ms - FLY - SUCK) / SHAKE;
    if (s < 3) { const i = Math.floor(s), q = s - i; g.rotation.z = q < 0.6 ? Math.sin(q / 0.6 * Math.PI * 2) * 0.5 : 0; if (q < 0.05 && !g[`s${i}`]) { g[`s${i}`] = 1; Sound.play('pop'); } return true; }
    if (!done) {
      const res = round.catchRes;
      if (!res) { g.rotation.z = Math.sin(ms / 90) * 0.35; return true; } // (the roll is on its way: the ball wobbles)
      done = true; round.holdBody = false;
      g.rotation.z = 0;
      if (res.caught) { // it holds: a gold flash, stars, a fanfare
        fxSparks(to.x, 0.9, to.z, { count: 26, color: 0xffd23f, speed: 4, up: 5, dur: 1.2, size: 1.4, glow: 1 });
        fxRing(to.x, to.z, { color: 0xffd23f, from: 0.5, to: 4, dur: 0.9, width: 0.25 });
        Sound.play('fanfare');
        word({ g }, t('wild.caughtWord'), 'sun', 1.6, 2);
        hud.compact(false); hud.catchLine(t('wild.caughtLine'), species, 'gold'); oddsTimers.push(setTimeout(oddsClear, 1800));
      } else { // it breaks free: the ball bursts, the beast pops out and runs for it
        fxSparks(to.x, 0.9, to.z, { count: 18, color: 0xd8483c, speed: 5, up: 4, dur: 0.8, size: 1.2 });
        fxPuffs(to.x, to.z, { count: 12, spread: 1.5, dur: 0.8 });
        Sound.play('boing');
        word({ g }, t('wild.missWord'), 'roof', 1.6, 2);
        hud.compact(false); hud.catchLine(t('wild.missLine'), species, 'dim'); oddsTimers.push(setTimeout(oddsClear, 1800));
        g.visible = false;
        try {
          rig2 = Beast.buildRig(species, size * 0.7);
          w.dynamicRoot.add(rig2.root);
          rig2.root.position.set(to.x, 0, to.z);
          rig2.run = Math.random() * 6.28;
        } catch (e) { console.error(e); rig2 = null; }
      }
    }
    const since = (ms - FLY - SUCK - SHAKE * 3) / 1000;
    if (rig2) { // running off, gone in a puff
      rig2.root.rotation.y = headingOf(rig2.run);
      rig2.root.position.x += Math.cos(rig2.run) * 9 * 0.016; rig2.root.position.z += Math.sin(rig2.run) * 9 * 0.016;
      Beast.poseRig(rig2, { mode: 'walk', moving: 9, open: false, rage: 0, modeT: 0, wind: 0 }, 0.016);
      if (since > 1.6) { fxPuffs(rig2.root.position.x, rig2.root.position.z, { count: 8, spread: 1, dur: 0.6 }); rig2.dispose(); rig2 = null; }
    }
    if (since > 4 && !rig2) { g.removeFromParent(); for (const m of mats) m.dispose(); return false; }
    return true;
  });
}
function endCleanup() {
  if (!S) return;
  try { S.brawl.hide(false); S.brawl.dispose(); } catch (e) { console.error(e); }
  try { S.rig.dispose(); } catch (e) { console.error(e); }
  if (ringState) { ringState.box.remove(); clearTimeout(ringState.timer); ringState = null; }
  oddsClear();
  document.body.classList.remove('wb-throw');
  if (FX) { FX.numbers.clear(); FX.shows.clear(); }
  if (pad) { pad.throwing(false); pad.set([]); }
  setTagRange(null);
  fightClass(false);
  S = null;
}
/** The scene is left when the catch is done (never in the middle of a ring, a ball or a roll on its way): at 12 s, then every 3 s up to 45 s. */
function cleanupSoon(round, waited = 12000) {
  setTimeout(() => {
    if (S !== round || !S.ended) return;
    if ((ringState || S.holdBody || (S.expect && !S.catchRes && !S.noCatch)) && waited < 45000) { cleanupSoon(round, waited + 3000); return; }
    endCleanup();
  }, waited === 12000 ? 12000 : 3000);
}

/* ── From ./plugin.js ──────────────────────────────────── */
/** MSG.WILD of this room. */
export function wild(d) {
  if (!d) return;
  if (d.op === 'soon') { soon = d; return; }
  if (d.op === 'start') { begin(d); return; }
  if (d.op === 'upd') { ingest(d); return; }
  if (d.op === 'role') { // the server moved me between watching and fighting (my other game started / ended)
    if (S && pad) { S.watch = d.role === 'watch'; if (S.watch) pad.unmount(); else { pad.mount(); if (S.myTeam) pad.set(S.myTeam); } }
    return;
  }
  if (d.op === 'no') { // my skill press was refused: the ring as the server counts it; the button shakes
    if (S && pad) { if (Number.isFinite(d.en)) S.en = Math.min(S.en, d.en); S.rot = Math.max(0, S.rot - 1); pad.shake(); }
    return;
  }
  if (d.op === 'end') {
    if (S) {
      ingest({ ...d, hp: d.won ? 0 : S.hp, ph: S.ph, m: d.won ? 'fall' : 'flee', f: S.f, weak: S.weak, stun: 0, so: 0, tug: 0, end: 0, sk: null, tp: null, tugs: null, joins: null, land: null, atks: null, words: null, last: d.won ? S.last : null });
      endRound(d);
      S.holdBody = !!S.expect;
      cleanupSoon(S);
    }
    return;
  }
  if (d.op === 'result') { if (S && S.ended && !d.ring) { S.noCatch = true; S.holdBody = false; } showResult(d); return; }
  if (d.op === 'catch') showCatch(d);
}
/** The fight holds my screen now (the quest line steps aside). */
export const busy = () => !!S && !S.ended && !S.watch;
export function reset() { heldRow = null; endCleanup(); soon = null; pendingResult = null; pendingCatch = null; if (hud) { hud.unmount(); hud = null; } if (pad) { pad.dispose(); pad = null; } }
/** (developers, measuring) the state. */
export const wildDev = {
  get state() { return S; }, get fx() { return FX; }, tap: () => tapMine(), skill: () => skillMine(), brawl: () => S && S.brawl,
  /** Play the catch ring and scene now, whatever the roll will be: 'caught' | 'missed'. */
  fake: kind => { if (S) { showResult({ op: 'result', won: true, did: true, species: S.species, ring: true, gain: 100000 }); setTimeout(() => showCatch(kind === 'caught' ? { op: 'catch', species: S.species, caught: { stars: 1, copies: 1, fresh: true } } : { op: 'catch', species: S.species, missed: true }), 3500); } },
};
if (import.meta.env.DEV && window.__zoo) window.__zoo.wildFight = wildDev; // (scripts/qa/wild-beast.mjs reads it)
/* ── The game's control (game/games.js): the slot, the keys and the camera go through the Registry, never through listeners of this file ── */
/** Mine to own the slot: a round I fight (not one I only watch), until its scene is cleaned up (the end scene and the catch keep the camera). */
const mine = () => !!S && !S.watch;
/** The pad is on the screen and answers: the round is on, or the catch ring is. */
const padLive = () => !!pad && pad.mounted && !!S && (!S.ended || document.body.classList.contains('wb-throw'));
const control = {
  level: 'ambient', // the server's seat level of Thú Hoang: a race or a match owns the slot over it; being ambient it is not "playing" (a rider stays mounted, the shortcuts work)
  keys: PAD_KEYS,   // (only these keys are the game's)
  frozen: () => !!S && !S.ended, // the fight is the teams' own: nobody steers (the movement keys do nothing); the rider, if any, stays on its Linh Thú
  onKey(code, down, repeat) {
    if (!PAD_KEYS.includes(code) || !padLive()) return false;
    if (down && !repeat) pad.press();
    return true;
  },
  skill() { if (padLive()) pad.press(); },
  primary: () => (padLive() ? { el: pad.root } : null),
  viewFocus: () => (S && !S.watch && !app.fpv ? S.focus : null), // (kept through the end scene and the catch)
};
/** MSG.RESUME of a held seat: my row as the server holds it (the ring's energy, the next beast of my team); the round's own `start` came with the join and built the screen. Kept until the screen is up. */
let heldRow = null;
function takeRow() {
  if (!heldRow || !S || S.watch) return;
  S.en = Math.max(S.en, Number(heldRow.energy) || 0);
  S.rot = Number(heldRow.rot) || 0;
  heldRow = null;
}
if (!Games.list().some(d => d.id === 'wildBeast')) Games.define({ id: 'wildBeast', order: 60, control: () => (mine() ? control : null), resume: row => { heldRow = row; takeRow(); } });
