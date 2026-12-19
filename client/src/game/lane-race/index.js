/**
 * Đua Mây làn on the client (FEATURES.cloudRace; server: server/src/lane-race, rules: shared/lane-race,
 * numbers: game-data cloudRace.lane). The 🎮 block, the lobby, the HUD and the result are game/lane-race/panel.js.
 *
 * The race runs in the sky over the zoo itself: the road (track-view.js, built from the lobby's seed while waiting)
 * spirals down round it, bending both ways and banked into the bends; the zoo below stays drawn, light in the
 * haze (the far plane and fog by quality, the shadow box at the road's height). Racers move along the road in the
 * world (worldPoint of the rules' s, lane x and height).
 * Each racer is a rider model on their Linh Thú (personModel + mounts.js setMount; a person's own looks, a Thú
 * máy a random one). The server runs every racer (mine too); my screen predicts mine on the same rules and the same
 * grid of steps, sends only my presses (`in`, each with its race time and number) and is put right by the tick's
 * whole state of my racer when they disagree (reconcile: back to the server's state, my unseen presses run again).
 * The others are drawn from the ticks, carried on at their speed between them. Every hit, box, seed, skill,
 * hazard and place is the server's; my screen plays them as it predicts them and as they come (`hit`, `box`, `use`, `hz`).
 * Controls: PC A/D or ←/→ lane, Space/W/↑ jump, E (J, Enter) or a left click the skill; touch: swipe ←/→ lane,
 * swipe ↑ jump, the round thumb button the skill (ui/game-hud.js through control.primary). The camera is the
 * game's own (control.camera: Games.placeCamera in app.js): low behind me, far down the road, the lens widening
 * with the speed. Effects come from the shared libraries (skill-fx, hit-react, fx.js, ./fx.js); the
 * screen shows no words for what happens (motion, effects, sound), only the HUD.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import * as LR from '@shared/lane-race';
import { MSG } from '@shared/protocol';
import { Network } from '../../network.js';
import { app } from '../player.js';
import { getWorld, getEngine } from '../state.js';
import { personModel, randomLook } from '../world.js';
import { PersonAI } from '../ai.js';
import { setMount, placeRider, settleRider, rideFitK } from '../mounts.js';
import { Settings } from '../settings.js';
import { Sound } from '../../audio/sound.js';
import { windBed } from './sounds.js'; // also defines the lane_* sounds
import { placeCue, inFinalStretch, windLevel } from './audio-rules.js';
import { Games } from '../games.js';
import { announceLobby } from '../../ui/lobby-notice.js';
import { t, textOf } from '../../i18n.js';
import { hitReaction, hitFilmIds } from '../hit-react.js';
import { impact, cast, playSkillFx, preloadSkillFx, warmSkillFx, statusFx, shieldFx } from '../skill-fx/index.js';
import { RECIPES } from '../skill-fx/skill-fx-rules.js';
import { warmPixelFxSoon } from '../pixel-fx.js';
import { sfxText } from '../../ui/sfx-text.js';
import { finishFireworks, boostWind } from './fx.js';
import { fxRing, fxSparks, warmFx as warmShaders } from '../fx.js';
import { Profile } from '../profile-state.js';
import { trackView, COL, ITEM_ICON, worldPoint } from './track-view.js';
import { rideTrail } from '../spirit-fx/index.js';
import { trailBudget } from '../spirit-ride-rules.js';
import { spiritMove, spiritRideDims } from '../species-spirit.js';
import { skillIcon, skillOf } from './skill-label.js';
import { Ambience, holdLook } from '../ambience.js';
import { onFrame } from '../frame-hooks.js';
import { spring, springYaw, bracket } from './smooth.js';

const C = gameData.cloudRace;
const ON = true; // the booth's race of the old zoo, or the timetable's of Sở Thú (./zoo-door.js)
const L = C.lane;
const H = C.hits;
const SP = gameData.spirits;
const SKD = gameData.skills;
const SUB = 1 / 60;
const RUNNING = new Set(['grid', 'race']);
const FAR = { low: 110, medium: 150, high: 210 }; // the zoo below fades into the haze before this (engine fog follows it)
const SHADOW_DEPTH_M = 8;
const NEAR_M = 45;                  // other racers' sounds and small effects this close to me
const TAG_M = 60;                   // name tags over rivals this close
const STRIDE_HZ = 4.5;              // the most strides a second shown on the ground (a run that matched 25 m/s would be a blur)
const PLAY_DELAY = 0.17;            // s: rivals are drawn this far in the past, between two of the server's reports (ticks are 0.1 s apart)
const DRAW_OMEGA = 18;              // 1/s: the drawn lane position chases the rules' (an eased curve, a velocity that ramps)
const RIVAL_LANE_OMEGA = 13;
const LEAN_OMEGA = 11;              // 1/s: the lean's own spring
const LEAN_K = 0.026;               // rad per m/s of sideways speed: the lean into a lane change
const CAM_OMEGA = { x: 7, y: 7, yBig: 4, fov: 5, yaw: 3.2 }; // critically damped springs of the camera (1/s)
const CAM_YAW_RATE = 0.9;           // rad/s: the most the view swings round a bend
const MY_BLOW = 0.45;               // a hit's blast on my own racer, × its usual size (it must not hide the road)
const MY_IMPACT = 0.55;
const RIVAL_BLOW = 0.6;             // a rival's blast and impact: about one body (a full-size one hid the riders round it)
const RIVAL_IMPACT = 0.7;
const SHOT_R = 0.6;                 // a thrown skill's size in flight
const FADE_ALPHA = 0.3;             // a racer on the camera's line to my racer shows at this opacity
const RIDE_K = 1.3;                 // Linh Thú a little bigger in the race than at home (mounts.js size factor)

const RACE_SKY = new THREE.Color(0x9fd3f2); // the race's sky: a clear warm blue over the ambience's (by day)
const F = { hit: 1, boost: 2, shield: 4, magnet: 8, done: 16, ready: 32, bump: 64, dash: 128 };
const CAM = {
  wide: { back: 13, up: 7.6, ahead: 16, aim: 0.4, fov: 54, follow: 0.6 }, // a little over the rider: the Linh Thú's head and back show
  tall: { back: 11.5, up: 7.8, ahead: 15, aim: 0.3, fov: 70, follow: 0.85 },
};
const nowMs = () => performance.now();
const calm = () => !!Settings.get('reduceMotion');
/** A library element (fire, ice, bolt…) → the effects' hành (kim moc thuy hoa tho, wind). */
const hanh = el => (el === 'wind' ? 'wind' : (SKD.elements[el] && SKD.elements[el].hanh) || (['kim', 'moc', 'thuy', 'hoa', 'tho'].includes(el) ? el : 'tho'));
const colOf = h => parseInt(((SP.elements[h] || {}).color || '#ffd23f').slice(1), 16);

/* ── Late-bound deps (multiplayer.js) ─────────────────────────── */
let modelOf = () => null;
let localId = () => null;
let _UI = null;
function setDeps({ model, me, UI }) { if (model) modelOf = model; if (me) localId = me; if (UI) _UI = UI; }
const send = (type, payload = {}) => Network.send(MSG.GAME, { game: 'cloud', type, payload });

/* ── State ────────────────────────────────────────────────────── */
const S = {
  state: { phase: 'idle' }, stateAt: 0, subs: new Set(),
  view: null, seed: 0, T: null,
  racers: new Map(),   // id → racer drawn: { id, e, m, mine, s, x, y, lane, mode, v, f, tg, pitch, built }
  hz: new Map(),       // id → hazard { kind, s, lane, y, len, hit, el, untilT, … }
  shots: new Map(),    // id → { sh, h, anchor }
  boxBack: new Map(),  // box index → race time it is back
  taken: new Set(),    // seeds I took
  tickAt: 0, finish: null, lastItem: null, inScene: false, queue: [],
};
const ME = { r: null, raceId: 0, t0: 0, simT: -9, hist: [], log: [], seq: 0, fixes: 0, boxes: new Set(), sCam: 0, d: null, pv: null, corr: null, cx: { x: 0, v: 0 }, cy: null, cf: { x: 1, v: 0 }, cyaw: null, kick: 0, punch: 0, lineBoost: 0, warn: null, camKind: null, keysHeld: new Set() };
const changed = () => { for (const fn of S.subs) fn(); };
const entryOf = id => (S.state.list || []).find(e => e.id === id) || null;
const raceT = () => (nowMs() - ME.t0) / 1000;

/* ── My Linh Thú to ride (the server's own pick, lane-race/lobby.js spiritFor: the one picked on this device while I own it,
   else the highest rank of my team, else of all I own, else a borrowed one) ── */
const PICK_KEY = 'zoo.cloudSpirit';
const spiritName = id => (SP.species[id] ? SP.species[id].name : id);
const spiritRank = id => SP.rarityOrder.indexOf(SP.species[id].rarity);
let ownList = null; // [{ id, s }]: my Linh Thú when the duel's collection holds them (Sở Thú: the server's 'mine'), fastest first
function mySpirits(ids) {
  const s = Profile.state && Profile.state.spirits;
  if (ownList && !ids) return ownList.map(b => b.id);
  return (ids || Object.keys((s && s.owned) || {})).filter(id => SP.species[id]).sort((a, b) => spiritRank(b) - spiritRank(a));
}
function myMount() {
  const s = Profile.state && Profile.state.spirits, owned = mySpirits();
  if (!owned.length) return { id: C.borrow, name: spiritName(C.borrow), borrowed: true };
  let saved = null;
  try { saved = localStorage.getItem(PICK_KEY); } catch { /* private mode */ }
  if (saved && owned.includes(saved)) return { id: saved, name: spiritName(saved), borrowed: false };
  const team = ownList ? [] : ((s && s.team) || []).filter(id => owned.includes(id)); // (the other store's: fastest first)
  const id = team.length ? mySpirits(team)[0] : owned[0];
  return { id, name: spiritName(id), borrowed: false };
}

/* ── The panel's view of the race ─────────────────────────────── */
export const LaneRace = {
  get state() { return S.state; },
  get phase() { return S.state.phase || 'idle'; },
  get me() { return entryOf(localId()); },
  get joined() { const e = this.me; return !!e && !e.left; },
  get isOrganizer() { return !!(S.state.organizer && S.state.organizer.id === localId()); },
  /** Everyone in the lobby or the race, people and Thú máy alike (what the texts count: nothing marks who is a machine). */
  get racers() { return (S.state.list || []).filter(e => !e.left).length; },
  get humans() { return (S.state.list || []).filter(e => !e.bot && !e.left).length; },
  get racerCount() { return (S.state.list || []).filter(e => !e.left).length; },
  get racing() { return !!ME.r && RUNNING.has(S.state.phase); },
  /** Seconds to the green light (grid), else null. */
  get countdown() { return ME.r && S.state.phase === 'grid' ? Math.max(0, -raceT()) : ME.r && raceT() < 0.8 ? 0 : null; },
  get place() { if (S.finish) return S.finish.place; const o = order(); const i = o.findIndex(x => x.id === localId()); return i >= 0 ? i + 1 : null; },
  /** Every racer's progress 0..1 for the HUD bar: [{ id, k, me, color }]. */
  /** Every racer on the ribbon: k 0..1 along the road, rank (1 = leading), the Linh Thú id for the portrait. */
  progress() {
    const o = order();
    return [...S.racers.values()].map(x => ({ id: x.id, k: Math.max(0, Math.min(1, (x.mine && ME.r ? ME.r.s : x.s) / (S.T ? S.T.finish : 1))), me: x.mine, spirit: x.e.spirit, rank: o.findIndex(q => q.id === x.id) + 1, color: (SP.elements[(SP.species[x.e.spirit] || {}).element] || {}).color }));
  },
  get charge() { return ME.r ? ME.r.charge : 0; },
  /** The item working on my racer now: { kind, icon, k (0..1 of its time left) } (boost, shield, magnet), else the
   *  one just used up (bolt, storm) for a moment, else null. */
  get item() {
    const r = ME.r, t = ME.simT;
    if (!r || t < 0) return null;
    for (const [kind, until] of [['shield', r.shieldUntil], ['boost', r.boostUntil], ['magnet', r.magnetUntil]]) {
      if (until > t && (kind !== 'boost' || r.boostMult === L.items.boost.mult)) return { kind, icon: ITEM_ICON[kind], k: Math.min(1, (until - t) / L.items[kind].sec) };
    }
    const it = S.lastItem;
    if (it && (it.kind === 'bolt' || it.kind === 'storm') && nowMs() - it.at < 1600) return { kind: it.kind, icon: it.icon, k: 1 - (nowMs() - it.at) / 1600 };
    return null;
  },
  get skill() { const e = this.me; return e && e.skill ? skillOf(e.skill) : null; },
  get act() { const e = this.me; return e ? e.act : null; },
  /** A thrown skill flying at me: { lane offset −2..2 from my lane, near 0..1 } for the warning arrow, or null. */
  get warn() { return ME.warn; },
  /** The last box I took: { kind, icon, at } (the HUD pops its icon). */
  get lastItem() { return S.lastItem; },
  itemIcon: kind => ITEM_ICON[kind],
  get finish() { return S.finish; },
  get result() { return S.state.phase === 'result' ? S.state : null; },
  secondsLeft() { return Math.max(0, (S.state.left || 0) - (nowMs() - S.stateAt) / 1000); },
  elapsed() { return ME.r && S.state.phase === 'race' ? Math.max(0, raceT()) : S.state.elapsed || 0; },
  myMount,
  mySpirits: () => mySpirits(),
  /** My Linh Thú from another store ([{ id, s }], Đua Mây at Sở Thú), fastest first; null: the profile's own. */
  setOwn(list) {
    const form = b => LR.racerCard(C, SP, b.id, false, null, { speed: gameData.creatures[b.id] && gameData.creatures[b.id].race ? gameData.creatures[b.id].race.speed : null, stars: b.s }).form;
    ownList = Array.isArray(list) ? list.filter(b => b && SP.species[b.id]).sort((a, b) => form(b) - form(a) || (a.id < b.id ? -1 : 1)) : null;
    changed();
  },
  /** My stars on a Linh Thú of the other store (1 when unknown). */
  starsOf: id => { const b = ownList && ownList.find(x => x.id === id); return b ? b.s : 1; },
  spiritName,
  pick(id) {
    if (!mySpirits().includes(id)) return;
    try { localStorage.setItem(PICK_KEY, id); } catch { /* private mode: this race only */ }
    if (LaneRace.joined && S.state.phase === 'invite') send('spirit', { spirit: id });
    changed();
  },
  open() { const m = myMount(); send('open', m.borrowed ? {} : { spirit: m.id }); },
  join() { const m = myMount(); send('join', m.borrowed ? {} : { spirit: m.id }); },
  start() { send('start'); },
  leave() { windBed(null); send('leave'); },
  skillPress: () => pressSkill(),
  subscribe(fn) { S.subs.add(fn); return () => S.subs.delete(fn); },
};

function order() {
  return LR.ranking([...S.racers.values()].map(x => ({ id: x.id, s: x.mine && ME.r ? ME.r.s : x.s, finished: x.mine ? !!S.finish : !!(x.f & F.done), finishT: x.mine && S.finish ? S.finish.ms : x.doneMs || 1e9 })));
}

/* ── Server messages ──────────────────────────────────────────── */
function onState(s) {
  const prev = S.state;
  S.state = s && s.phase ? s : { phase: 'idle' };
  S.stateAt = nowMs();
  const fresh = S.state.raceId && S.state.raceId !== prev.raceId;
  if (fresh) resetRace();
  const phase = S.state.phase;
  if (phase === 'invite' && fresh && S.state.organizer && S.state.organizer.id !== localId()) {
    announceLobby(S.state.announce, { icon: '☁️', text: t('cloud.lobbyNotice', { name: S.state.organizer.name }), game: 'cloud' });
  }
  if (LaneRace.joined && S.state.seed && S.seed !== S.state.seed) prepare(S.state.seed);
  if (LaneRace.joined && RUNNING.has(phase)) startMine();
  if (!RUNNING.has(phase) && ME.r) endMine();
  if (phase === 'result' && prev.phase === 'race' && S.finish) Sound.play(S.finish.place === 1 ? 'fanfare' : 'success');
  if (phase === 'idle') resetRace();
  changed();
}

function onMessage(type, d) {
  if (!d || !ME.r) return;
  const me = localId();
  if (type === 'tick') onTick(d);
  else if (type === 'hit') onHit(d, me);
  else if (type === 'box') onBox(d, me);
  else if (type === 'use') onUse(d, me);
  else if (type === 'hz') onHazard(d);
  else if (type === 'gone') { const e = S.shots.get(d.shot); if (e) endShot(d.shot, true); }
  else if (type === 'finish') {
    const x = S.racers.get(d.id);
    if (x) x.doneMs = d.ms;
    if (d.id === me) {
      S.finish = { place: d.place, ms: d.ms };
      Sound.play(d.place === 1 ? 'fanfare' : 'success');
      const p = worldOf(ME.r, 1, 3);
      finishFireworks(p.x, p.y, p.z);
    } else if (x && near(x)) Sound.play('cheer', { gain: 0.4 });
    changed();
  }
}

Network.on('onGameResult', (r) => {
  if (!ON || !r || typeof r.op !== 'string' || !r.op.startsWith('cloud_')) return;
  if (!r.ok && r.reason && _UI) _UI.toast(`☁️ ${textOf(r)}`);
  changed();
});

/** The ticks: where the others are (s, lane, height, mode, speed, flags) and the race clock. */
function onTick(d) {
  S.tickAt = nowMs();
  // the clock: my race time should be the server's at sending + half a trip (~50 ms); ease toward it, never jump back far
  const want = d.t + 0.05, have = raceT();
  if (Math.abs(have - want) > 0.25) ME.t0 += (have - want) * 500;
  const mine = (d.full || []).find(x => x[0] === localId());
  if (mine && ME.simT >= 0) reconcile(d.t, mine[1], mine.slice(2));
  for (const [id, s, lane, y, m, v, f] of d.rows || []) {
    const x = S.racers.get(id);
    if (!x || x.mine) continue;
    const prevF = x.f || 0;
    x.tg = { s, lane, y, mode: LR.MODES[m] || 'ground', v, at: S.tickAt, t: d.t };
    const sm = x.samples || (x.samples = []);
    if (!sm.length || d.t > sm[sm.length - 1].t) { sm.push(x.tg); if (sm.length > 12) sm.shift(); }
    x.f = f;
    if (!x.seen) { x.seen = true; x.s = s; x.x = LR.laneX(S.T, lane); x.y = y; x.mode = x.tg.mode; }
    // moments others see from their flags: a bump into a crate, a boost starting
    if ((f & F.bump) && x.m && near(x)) hitReaction(x.m, 'bump', { sec: 0.75, sound: near(x, 25) });
    if ((f & F.boost) && !(prevF & F.boost) && x.m && near(x)) boostWind(x.m, false);
  }
}

function onHit(d, me) {
  const x = S.racers.get(d.id);
  if (d.res === 'dodge' || d.res === 'deflect') {
    if (x && x.m) {
      const fo = falloff(x);
      if (fo > 0.02) Sound.play(d.res === 'dodge' ? 'lane_dodge' : 'whoosh', { gain: (x.mine ? 0.85 : 0.45) * fo }); // a shot that misses: its own cue
      const p = x.m.g.position;
      fxSparks(p.x, p.y + 1.2, p.z, { count: 6, color: d.res === 'dodge' ? 0xffffff : 0xc4ebf8 });
    }
    if (d.shot != null) endShot(d.shot, true);
    if (ME.warn && ME.warn.id === d.shot) ME.warn = null;
    return;
  }
  if (d.res === 'blocked') {
    if (x && x.shieldFx) { x.shieldFx.pop(); x.shieldFx = null; }
    if (x && x.m) { Sound.play('kart_whiff', { gain: x.mine ? 0.8 : 0.4 }); fxSparks(x.m.g.position.x, x.m.g.position.y + 1.2, x.m.g.position.z, { count: 8, color: 0xc4ebf8 }); }
    if (d.id === me) { const e = { t: Number.isFinite(d.t) ? d.t : ME.simT, hit: d.kind, res: 'blocked' }; ME.log.push(e); if (!rerun(e.t)) ME.r.shieldUntil = -1; }
    if (d.shot != null) landShot(d.shot, x);
    return;
  }
  if (d.id === me) {
    // the server decided: my racer takes it at the server's time, so my run since that step is done again with it
    const e = { t: Number.isFinite(d.t) ? d.t : ME.simT, hit: d.kind, res: d.res, ...(d.sec ? { sec: d.sec } : {}) };
    ME.log.push(e);
    if (!rerun(e.t)) {
      if (d.res === 'fall' && LR.aloft(L, S.T, ME.r)) LR.knockDown(L, ME.r, ME.simT);
      else LR.hitRacer(L, S.T, H, ME.r, d.kind, ME.simT, true, d.sec || 0);
    }
    ME.punch = d.res === 'fall' ? 1.4 : 1;
    if (ME.warn && ME.warn.id === d.shot) ME.warn = null;
  }
  if (d.shot != null) landShot(d.shot, x);
  if (!x || !x.m) return;
  const el = hanh(d.el || 'bolt'), mine = d.id === me, by = S.racers.get(d.by);
  if (d.bolt) playSkillFx({ recipe: 'strike', element: 'kim', tier: 2, from: worldOf(x, 0), to: worldOf(x, 0), r: 1.6 });
  const fall = d.res === 'fall';
  hitReaction(x.m, fall ? (d.kind === 'freeze' || d.kind === 'shock' ? d.kind : 'toss') : d.kind, {
    by: by && by.m ? by.m : null, element: el, sec: fall ? 1.2 : d.sec || (H[d.kind] || H.spin).sec, sound: near(x), feathers: fall,
    blowScale: mine ? MY_BLOW : RIVAL_BLOW, bare: mine,
  });
  impact(el, worldOf(x, mine ? 0.4 : 0.9, mine ? 2.5 : 0), mine ? MY_IMPACT : RIVAL_IMPACT); // one body's size; mine lands ahead of me
  if (d.by != null && d.by !== d.id) skillImpactSound(el, x, mine);
  hitMark(x, fall ? (d.kind === 'freeze' || d.kind === 'shock' ? d.kind : 'toss') : d.kind, fall ? 1.2 : d.sec || (H[d.kind] || H.spin).sec);
  markInvuln(x, d.res === 'blocked' ? 0.5 : 1);
}

/** A skill landing: its element's impact sound at the victim, as loud as the distance leaves it. */
function skillImpactSound(el, x, mine) {
  const g = (mine ? 0.9 : 0.55) * falloff(x);
  if (g > 0.02) Sound.play(`skill_${el === 'wind' ? 'wind' : el}_impact`, { gain: g });
}
/** Over a hit racer's head for the hit's seconds: the mark of its kind (cloudRace.hits.<kind>.mark: statusFx). */
function hitMark(x, kind, sec) {
  const mk = (H[kind] || {}).mark;
  if (!mk || !x || !x.m || !(x.mine || near(x)) || calm()) return;
  statusFx(x.m, mk, Math.min(3, Math.max(0.6, sec)), x.mine ? 2.5 : 2.3);
}
/** The invulnerability after a hit (L.hit.invSec; a shield-block half of it): the mount flashes through it. */
function markInvuln(x, k) { if (x) x.invUntilMs = nowMs() + L.hit.invSec * 1000 * k; }

function onBox(d, me) {
  S.boxBack.set(d.i, ME.simT + (d.back || L.items.backSec));
  const x = S.racers.get(d.id);
  if (d.id === me || !x || !x.m) return;            // mine played when I ran through it
  if (near(x)) { Sound.play('kart_box', { gain: 0.35 }); itemLook(x, d.kind, false); }
}

/** The shield dome's size round this racer: its mount's length and width, a little over, as tall as the rider on it. */
function shieldSize(x) {
  const d = spiritRideDims(x.e.spirit);
  return { len: Math.max(3.6, d.len * 1.3 + 1), wid: Math.max(2.8, d.w * 1.5 + 1), hgt: 3.4 };
}

/** What an item looks like on its taker (mine and others'). */
function itemLook(x, kind, mine) {
  const m = x.m;
  if (!m) return;
  const I = L.items[kind] || {};
  const p = m.g.position;
  fxSparks(p.x, p.y + 1.3, p.z, { count: mine ? 10 : 6, color: kind === 'storm' ? 0x9aa3ab : 0xffd23f });
  if (kind === 'boost' || kind === 'shield' || kind === 'magnet') Sound.play(`lane_${kind}`, { gain: mine ? 1 : 0.4 });
  if (kind === 'boost') { boostWind(m, mine); if (mine) { ME.kick = 1; ME.lineBoost = 1; } }
  else if (kind === 'shield') { if (x.shieldFx) x.shieldFx.dispose(); x.shieldFx = shieldFx(m, I.sec || 8, shieldSize(x)); }
  else if (kind === 'magnet') statusFx(m, 'haste', I.sec || 6, 1.4);
  else if (kind === 'bolt') { if (mine) Sound.play('kart_thunder', { gain: 0.8 }); }
  else if (kind === 'storm') { if (mine) Sound.play('kart_warn', { gain: 0.7 }); }
}

/** A skill used: what it looks like at the user; a thrown one flies on the shared rules until it is gone. */
function onUse(d, me) {
  const x = S.racers.get(d.id);
  if (!x) return;
  const sk = skillOf(d.sk), el = hanh(d.el || (sk && sk.element)), tier = (sk && sk.tier) || 1, mine = d.id === me;
  if (x.m && falloff(x) > 0.02) Sound.play(`skill_${el === 'wind' ? 'wind' : el}_cast`, { gain: (mine ? 0.9 : 0.55) * falloff(x) });
  const at = worldOf(x, 0), g = x.m ? (x.m._mount ? x.m._mount.g : x.m.g) : null;
  if (d.act === 'throw' && d.shot) {
    const sh = { ...d.shot, by: d.id, el: d.el, hit: null, age: 0, life: L.skill.life };
    // thrown at the server's time t: on to where the server has it by now (the message took a moment)
    const late = Number.isFinite(d.t) ? Math.max(0, Math.min(0.5, ME.simT - d.t)) : 0;
    if (late > 0) LR.stepShot(L, S.T, sh, late, []);
    const anchor = new THREE.Object3D();
    const e = { sh, anchor, h: null, fromLane: x.lane, look: { recipe: 'projectile', element: el, tier: 1 } };
    placeAnchor(e);
    S.shots.set(sh.id, e);
    if (sh.tgt === me) ME.warn = { id: sh.id, lane: sh.lane, near: 0 };
    const vic = sh.tgt != null ? S.racers.get(sh.tgt) : null;
    if (vic && vic.m && (vic.mine || near(vic))) sfxText(vic.m, '!', 'roof', vic.mine ? 2.6 : 2.9); // a homing shot is coming for them: a chance to jump or change lane
    if (x.m) cast(el, at);
  } else if (d.act === 'wave' && g) {
    playSkillFx({ recipe: recipeOf(sk, ['ring', 'tornado', 'flash', 'snare'], 'ring'), element: el, tier, from: at, to: at, r: L.skill.waveM * 0.6, follow: g, sec: 1.1 });
  } else if (d.act === 'dash' && g) {
    playSkillFx({ recipe: recipeOf(sk, ['dash', 'surf'], 'dash'), element: el, tier, from: at, to: { ...at, z: at.z - 8 }, dir: { x: 0, z: -1 }, follow: g, sec: L.skill.dashSec });
    if (x.m) boostWind(x.m, mine);
  } else if (x.m) cast(el, at);                       // strike / trap: their moment comes with the hazard
}
const recipeOf = (sk, fits, dflt) => (sk && fits.includes(sk.vfx) && RECIPES.includes(sk.vfx) ? sk.vfx : dflt);

/** A hazard on the road: a storm cloud (the item), a trap (a skill), a strike falling on a lane. */
function onHazard(d) {
  const z = { ...d, untilT: ME.simT + (d.sec || 0), atT: ME.simT + (d.in || 0), color: colOf(hanh(d.el || 'bolt')) };
  S.hz.set(d.id, z);
  const sk = skillOf(d.sk), el = hanh(d.el || 'bolt');
  if (d.kind === 'strike') {
    // it lands on the lane where the racer will be then: in the pack's frame that is about where they are now
    const spot = worldPoint(S.T, z.s, LR.laneX(S.T, z.lane), LR.hAt(S.T, z.s));
    fxRing(spot.x, spot.z, { color: 0xd8483c, from: 0.6, to: 2.2, dur: Math.max(0.4, d.in || 0.6), y: spot.y + 0.2 });
    playSkillFx({ recipe: recipeOf(sk, ['strike', 'snare'], 'strike'), element: el, tier: (sk && sk.tier) || 1, from: spot, to: spot, r: 2, sec: 0.9 });
  } else if (d.kind === 'cloud') {
    if (d.by === localId()) Sound.play('kart_warn', { gain: 0.5 });
  }
}

/* ── Building the race: the road from the seed, then the riders ── */
function prepare(seed) {
  if (S.view) S.view.dispose();
  S.seed = seed;
  S.T = LR.buildTrack(L, seed);
  S.view = trackView(S.T);
  warmFx();
}
let warmed = false;
function warmFx() {
  if (!warmed) { warmed = true; preloadSkillFx().catch(() => {}); }
  const list = [], seen = new Set();
  for (const e of S.state.list || []) {
    const sk = e.skill && skillOf(e.skill);
    if (!sk || seen.has(sk.id)) continue;
    seen.add(sk.id);
    list.push({ recipe: RECIPES.includes(sk.vfx) ? sk.vfx : 'flash', element: hanh(sk.element) });
  }
  list.push({ recipe: 'strike', element: 'kim' });
  // every element's landing and throw (the riders' skills hit in any element; Thú máy join only at the grid)
  for (const el of ['kim', 'moc', 'thuy', 'hoa', 'tho', 'wind']) list.push({ recipe: 'projectile', element: el });
  warmSkillFx(list).catch(() => {});
  warmPixelFxSoon(hitFilmIds());
}

/** My race starts (the grid): my racer on the shared rules, every racer queued for a model, the scene on. */
function startMine() {
  const e = LaneRace.me;
  if (!e || !S.T) return;
  if (!ME.r || ME.raceId !== S.state.raceId) {
    ME.raceId = S.state.raceId;
    ME.r = LR.newRacer(L, S.T, { lane: e.lane != null ? e.lane : 2, s: e.s || 0, form: e.form || 1, use: { act: e.act || 'throw' } });
    ME.r.id = localId();
    ME.simT = -9; ME.warmed = false; ME.warn = null; ME.cy = null; ME.cf = { x: 1, v: 0 }; ME.cyaw = null; ME.d = null; ME.pv = null; ME.corr = null; ME.hist = []; ME.log = []; ME.seq = 0; ME.fixes = 0; ME.boxes = new Set(); ME.placeNow = null; ME.placeAt = 0; ME.cueAt = -1e9; ME.finalCue = false;
    S.finish = null; S.taken.clear(); S.boxBack.clear(); S.hz.clear();
    for (const q of S.state.list || []) if (!q.left && !S.racers.has(q.id)) {
      S.racers.set(q.id, { id: q.id, e: q, m: null, mine: q.id === localId(), s: q.s || 0, x: LR.laneX(S.T, q.lane || 0), y: LR.hAt(S.T, q.s || 0), lane: q.lane || 0, mode: 'ground', v: 0, f: 0, tg: null, pitch: 0, doneMs: 0 });
      S.queue.push(q.id);
    }
    Sound.play('success');
    warmFx(); // the Thú máy's skills too (they joined at the grid)
  }
  if (S.state.phase === 'grid') ME.t0 = nowMs() + LaneRace.secondsLeft() * 1000;
  else if (ME.simT < -5) ME.t0 = nowMs() - (S.state.elapsed || 0) * 1000;
  for (const q of S.state.list || []) { const x = S.racers.get(q.id); if (x) x.e = q; }
  enterScene();
}

function endMine() {
  windBed(null);
  ME.r = null; ME.warn = null;
  exitScene();
  changed();
}

function resetRace() {
  if (ME.r) endMine();
  for (const x of S.racers.values()) dropModel(x);
  S.racers.clear(); S.queue.length = 0;
  for (const id of [...S.shots.keys()]) endShot(id, false);
  S.hz.clear(); S.boxBack.clear(); S.taken.clear(); S.finish = null; S.lastItem = null;
  if (S.view) { S.view.dispose(); S.view = null; }
  S.seed = 0; S.T = null;
}

function riderModel(x) {
  const world = getWorld();
  if (!world) return null;
  const mine = x.mine, src = mine ? app.player : x.id > 0 ? modelOf(x.id) : null;
  const look = (src && src.look) || randomLook();
  const m = Object.assign(personModel({ ...look, cap: null, backpack: false }), {
    sp: { y: 0 }, r: 0.36, heading: Math.PI / 2, vel: 0, stride: 0, amp: 0, state: 'stand', act: null, posture: null, place: null,
    overlay: null, tempItem: null, carry: null, seat: null, groundY: 0, ph: Math.random() * 6, name: '',
  });
  world.dynamicRoot.add(m.g);
  // mine a size up (the creature shows round its rider from the chase camera), but every beast fits the lane-sized frame
  const rank = (C.lane.fit.byRarity || {})[(SP.species[x.e.spirit] || {}).rarity] || 1; // (the rarer the bigger frame: game-data spirits.size)
  setMount(m, x.e.spirit, rideFitK(x.e.spirit, mine ? RIDE_K : 1, C.lane.fit.len * rank, C.lane.fit.height * rank));
  m.rideStyle = 'upright';
  // only my racer casts a sun shadow (each caster is one more draw call per part in the shadow pass; weak phones)
  if (!mine) for (const g of [m.g, m._mount && m._mount.g]) if (g) g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return m;
}
/**
 * See-through racer: its meshes swap to their own cloned materials (the models share their materials, so one racer's
 * alpha would show on all) at `alpha`; back to the shared ones at full opacity.
 */
function ghostRacer(x, alpha) {
  const m = x.m;
  if (!m) return;
  const full = alpha >= 0.99;
  if (full && !x.ghostOn) return;
  if (!x.ghost) {
    x.ghost = [];
    for (const root of [m.g, m._mount && m._mount.g]) if (root) root.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const mk = mat => { const c = mat.clone(); if (mat.onBeforeCompile) c.onBeforeCompile = mat.onBeforeCompile; c.transparent = true; c.depthWrite = false; return c; };
      x.ghost.push({ o, orig: o.material, ghost: Array.isArray(o.material) ? o.material.map(mk) : mk(o.material) });
    });
  }
  for (const e of x.ghost) {
    e.o.material = full ? e.orig : e.ghost;
    if (!full) for (const g of [].concat(e.ghost)) g.opacity = alpha;
  }
  x.ghostOn = !full;
}
function dropModel(x) {
  if (!x.m) return;
  const a = x.m._mount;
  if (x.ghost) { for (const e of x.ghost) for (const g of [].concat(e.ghost)) g.dispose(); x.ghost = null; }
  if (a && a.g && a.g.parent) a.g.parent.remove(a.g);
  if (x.m.g.parent) x.m.g.parent.remove(x.m.g);
  x.m = null;
}

/* ── The scene: the sky over the zoo, the camera mine ─────────── */
function enterScene() {
  if (S.inScene) return;
  const e = getEngine(), w = getWorld();
  if (!e || !w || !S.view) return;
  S.inScene = true;
  ME.camKind = e.cameraKind || 'ortho';
  e.setCameraType('perspective');
  if (e.setFarLimit) e.setFarLimit(FAR[Settings.get('quality')] || FAR.high);
  w.dynamicRoot.add(S.view.group);                  // the road over the zoo (the zoo below stays drawn, in the haze)
  ME.cyaw = null; ME.cy = null;
  document.body.classList.add('lane-racing');
  tags.hidden = false;
  ME.unholdLook = holdLook('lane-race'); // the road in the sky: always a clear bright day, whatever the zoo's clock and weather
}
function exitScene() {
  if (!S.inScene) return;
  S.inScene = false;
  const e = getEngine(), w = getWorld();
  clearRaceTrails();
  if (S.view && S.view.group.parent) S.view.group.parent.remove(S.view.group);
  for (const x of S.racers.values()) dropModel(x);
  if (e) { if (e.setFarLimit) e.setFarLimit(null); if (e.setShadowFocus) e.setShadowFocus(null); e.setCameraType(ME.camKind || 'ortho'); e.resetOrbit(); }
  bitMesh.count = 0; lineMesh.visible = false;
  document.body.classList.remove('lane-racing');
  tags.hidden = true;
  if (ME.unholdLook) { ME.unholdLook(); ME.unholdLook = null; }
}

/* ── Per frame ────────────────────────────────────────────────── */
function update(dt) {
  if (S.view && !S.view.done) S.view.step();
  if (!ME.r || !S.T) return;
  if (!S.inScene) { enterScene(); if (!S.inScene) return; }
  // one rider model a frame (a phone never builds six in one frame); then, still on the grid, every shader the race
  // will draw is built at once (the road, the boxes, the riders, the effects' pools): none stalls a frame later
  if (S.queue.length) {
    const x = S.racers.get(S.queue.shift());
    if (x && !x.m) x.m = riderModel(x);
  } else if (!ME.warmed && S.view.done) { ME.warmed = true; warmShaders(); }
  const t = raceT();
  simulate(t);
  raceSounds(t);
  const D = drawMine(t, dt);
  ME.sCam = D.s;
  const me = S.racers.get(localId());
  if (me) { me.s = D.s; me.x = D.x; me.y = D.y; me.lane = ME.r.lane; me.mode = ME.r.mode; me.v = D.v; me.xs = D.xs; }
  for (const x of S.racers.values()) { if (!x.mine) follow(x, dt, t); pose(x, dt, t); }
  stepShots(dt);
  stepHazards(t);
  S.view.frame(ME.sCam, t, S.taken, i => Math.max(0, (S.boxBack.get(i) || -1) - ME.simT));
  stepBits(dt);
  if (ME.warn) { const e = S.shots.get(ME.warn.id); if (!e) ME.warn = null; else { ME.warn.lane = e.sh.lane - ME.r.lane; ME.warn.near = Math.max(0, Math.min(1, 1 - (ME.r.s - e.sh.s) / -40)); } }
}

/** The race's small sounds: the wind bed (from go to finish), place-change blips, the final-stretch cue. */
function raceSounds(t) {
  const r = ME.r;
  if (t < 0 || S.finish || !S.T) { windBed(null); return; }
  windBed(windLevel(r.v, L.speed.v1));
  const now = nowMs();
  if (now - ME.placeAt >= 250) {
    ME.placeAt = now;
    const i = order().findIndex(x => x.id === localId()), place = i >= 0 ? i + 1 : null;
    const cue = placeCue(ME.placeNow, place, now, ME.cueAt);
    if (cue) { ME.cueAt = now; Sound.play(cue, { gain: 0.8 }); }
    if (place) ME.placeNow = place;
  }
  if (!ME.finalCue && inFinalStretch(r.s, S.T.finish)) { ME.finalCue = true; Sound.play('lane_final', { gain: 0.9 }); }
}

/** My racer on the shared rules up to race time t (fixed steps), its moments played as they happen. */
function simulate(t) {
  const r = ME.r;
  if (t < 0) { ME.simT = t; return; }
  if (ME.simT < 0) ME.simT = 0; // the server's steps start at 0: the same grid, so the same timeline
  const hz = hazardsNow();
  let n = 0;
  const out = [];
  while (ME.simT + SUB <= t && n++ < 20) {
    ME.hist.push({ t: ME.simT, snap: LR.snapRacer(r) });
    ME.pv = { s: r.s, x: r.x, y: r.y, v: r.v };
    out.length = 0;
    LR.stepRacer(L, S.T, H, r, ME.simT, SUB, out, hz);
    for (const ev of out) myEvent(ev);
    ME.simT += SUB;
  }
  while (ME.hist.length && ME.hist[0].t < ME.simT - 1.5) ME.hist.shift();
  ME.alpha = Math.max(0, Math.min(1, (t - ME.simT) / SUB)); // how far between the last two steps the screen is
  // a long stall (a tab in the background): the server ran on; the next tick puts my racer where it is
  if (n >= 20) ME.simT = t;
}
/**
 * My racer as drawn: the rules step in 1/60 s, a screen frame lands between two steps, so the drawn place is the
 * two last steps blended (a frame never gets 0 or 2 steps of travel); a correction (the server put me right, a hit
 * rerun) is carried off over 0.15 s instead of jumping; the lane position is a critically damped spring after the
 * rules' own (an eased change with a speed that ramps up). Returns { s, x, y, v, xs }.
 */
function drawMine(t, dt) {
  const r = ME.r, a = ME.alpha == null ? 1 : ME.alpha, p = ME.pv || r;
  const raw = { s: p.s + (r.s - p.s) * a, x: p.x + (r.x - p.x) * a, y: p.y + (r.y - p.y) * a, v: p.v + (r.v - p.v) * a };
  let D = ME.d;
  if (!D) D = ME.d = { s: raw.s, x: raw.x, y: raw.y, v: raw.v, xs: { x: raw.x, v: 0 } };
  const C0 = ME.corr || (ME.corr = { s: 0, x: 0, y: 0 });
  // a jump the rules did not walk (a correction): hold the drawn value and let the difference run out
  const jumpS = raw.s + C0.s - (D.s + D.v * dt), jumpY = raw.y + C0.y - D.y;
  if (Math.abs(jumpS) > 0.6 && Math.abs(jumpS) < 6) C0.s -= jumpS;
  if (Math.abs(jumpY) > 0.5 && Math.abs(jumpY) < 6 && r.mode !== 'fall') C0.y -= jumpY;
  const k = Math.exp(-dt / 0.15);
  C0.s *= k; C0.y *= k;
  D.s = raw.s + C0.s; D.y = raw.y + C0.y; D.v = raw.v;
  spring(D.xs, raw.x, DRAW_OMEGA, dt);
  D.x = D.xs.x;
  return D;
}
function hazardsNow() {
  const hz = [];
  for (const z of S.hz.values()) if ((z.kind === 'cloud' || z.kind === 'trap') && z.untilT > ME.simT) hz.push(z);
  return hz;
}

/**
 * The server ran my racer too (it runs every racer: my screen only predicts). Its tick has my whole state at its
 * time Ts and the last press it has (ack). If my own run was elsewhere at Ts (a hit I heard late, a box someone
 * took first, a press it put a step off), my racer goes to the server's state at Ts and my run since is done
 * again with the presses it has not seen yet. Not while a press of mine before Ts is still on its way.
 */
/** My run again from my own snapshot at step t up to now, my logged moments at their steps. False: t not kept. */
function rerun(t) {
  const k = ME.hist.findIndex(x => Math.abs(x.t - t) < SUB / 2);
  if (k < 0 || t > ME.simT) return false;
  const h = ME.hist[k];
  LR.restoreRacer(ME.r, h.snap);
  ME.hist.length = k;
  const log = ME.log.filter(e => e.t >= h.t - SUB / 2).sort((a, b) => a.t - b.t);
  replayMine(h.t, log);
  return true;
}
/** Run my racer from `from` to now with `log`, keeping snapshots; a box I took on the way gives its effect again. */
function replayMine(from, log) {
  const r = ME.r;
  LR.replay(L, S.T, H, r, from, ME.simT, SUB, log, hazardsNow(), (tt, out) => {
    if (!out) { ME.hist.push({ t: tt, snap: LR.snapRacer(r) }); return; }
    for (const ev of out) if (ev.e === 'box' && ME.boxes.has(ev.i)) LR.applyItem(L, r, ev.kind, tt - SUB);
  });
}

function reconcile(Ts, ack, packed) {
  const r = ME.r;
  ME.log = ME.log.filter(e => e.t > Ts - 1.5 || (e.n && e.n > ack));
  if (ME.log.some(e => e.n > ack && e.t <= Ts + SUB / 2)) return;
  const h = ME.hist.find(x => Math.abs(x.t - Ts) < SUB / 2);
  if (!h) return;
  const sv = {};
  LR.unpackRacer(sv, packed);
  const a = h.snap;
  const off = Math.abs(a.s - sv.s) > 0.25 || a.lane !== sv.lane || a.mode !== sv.mode || Math.abs(a.y - sv.y) > 0.3
    || Math.abs(a.charge - sv.charge) > 0.12 || (a.shieldUntil > Ts) !== (sv.shieldUntil > Ts) || (a.boostUntil > Ts) !== (sv.boostUntil > Ts);
  if (!off) return;
  const why = Math.abs(a.s - sv.s) > 0.25 ? 's' : a.lane !== sv.lane ? 'lane' : a.mode !== sv.mode ? 'mode' : Math.abs(a.y - sv.y) > 0.3 ? 'y' : Math.abs(a.charge - sv.charge) > 0.12 ? 'charge' : 'item';
  (ME.whyFix = ME.whyFix || {})[why] = (ME.whyFix[why] || 0) + 1; // (dev: __zoo.lane.me.whyFix)
  LR.unpackRacer(r, packed);
  ME.hist = ME.hist.filter(x => x.t < Ts - SUB / 2);
  const log = ME.log.filter(e => (e.hit && e.t > Ts + SUB / 2) || (e.n && e.n > ack)).map(e => ({ ...e, t: Math.max(e.t, Ts) })).sort((x, y) => x.t - y.t);
  replayMine(Ts, log);
  ME.fixes++;
}

function myEvent(ev) {
  const x = S.racers.get(localId()), m = x && x.m, r = ME.r;
  const at = (up = 0) => worldOf(r, up);
  switch (ev.e) {
    case 'lane': Sound.play('kart_slide', { gain: 0.35 }); if (r.mode === 'ground') burst(at(0.1), 4, { speed: 2, up: 1.5, life: 0.35 }); break;
    case 'wall': Sound.play('kart_whiff', { gain: 0.5 }); if (m) m._nudge = 0.25 * ev.d; break;
    case 'jump': Sound.play('kart_hop', { gain: 0.7 }); burst(at(0.1), 6, { speed: 2.4, up: 1.2, life: 0.4 }); break;
    case 'pad': {
      Sound.play('boing'); ME.kick = 1; ME.lineBoost = 1;
      const o = S.T.obs[ev.o]; if (o) { padSquash.set(o, nowMs()); }
      burst(at(0.4), 10, { color: COL.pad, speed: 4, up: 5, life: 0.6 });
      break;
    }
    case 'launch': Sound.play('spirit_fly', { gain: 0.7 }); burst(at(0), 12, { speed: 5, up: 3, life: 0.7, size: 0.22 }); ME.kick = 1; ME.lineBoost = 1; break;
    case 'touchdown': burst(at(0.1), 8, { speed: 3, up: 1.5, life: 0.5 }); Sound.play('thud', { gain: 0.5 }); break;
    case 'land':
      if (ev.hard) { burst(at(0.2), 18, { speed: 5, up: 4, life: 0.8, size: 0.28 }); const p = at(0.2); fxRing(p.x, p.z, { color: 0xffffff, from: 0.4, to: 3.2, dur: 0.6, y: p.y }); Sound.play('heavy_thud'); }
      else burst(at(0.1), 5, { speed: 2, up: 1, life: 0.35 });
      break;
    case 'pop': Sound.play('kart_hop', { gain: 0.35 }); break;
    case 'bump': {
      if (m) hitReaction(m, ev.fall ? 'shock' : 'bump', { sec: 0.75, blowScale: MY_BLOW, bare: true, feathers: !!ev.fall });
      ME.punch = 1;
      const o = S.T.obs[ev.o];
      if (o && o.type !== 'storm') breakObstacle(o);
      else Sound.play('zap');
      break;
    }
    case 'blocked': Sound.play('kart_whiff', { gain: 0.8 }); if (m) fxSparks(m.g.position.x, m.g.position.y + 1.2, m.g.position.z, { count: 10, color: 0xc4ebf8 }); { const o = S.T.obs[ev.o]; if (o && o.type !== 'storm') breakObstacle(o); } break;
    case 'near': Sound.play('whoosh', { gain: 0.45 }); ME.lineBoost = Math.max(ME.lineBoost, 0.7); break;
    case 'seed': {
      S.taken.add(ev.i);
      Sound.play('coin_tick', { gain: 0.5 });
      const sd = S.T.seeds[ev.i], p = worldPoint(S.T, sd.s, LR.laneX(S.T, sd.lane), LR.seedY(S.T, sd));
      burst(p, 6, { color: COL.seed, speed: 2.5, up: 2.5, life: 0.4, road: false, size: 0.12 });
      seedGulp++;
      changed();
      break;
    }
    case 'box': {
      if ((S.boxBack.get(ev.i) || -1) > ME.simT) break;   // taken a moment ago by someone else: nothing here
      S.boxBack.set(ev.i, ME.simT + L.items.backSec);
      ME.boxes.add(ev.i);
      LR.applyItem(L, r, ev.kind, ME.simT);
      Sound.play('kart_box', { gain: 0.8 });
      if (x) itemLook(x, ev.kind, true);
      S.lastItem = { kind: ev.kind, icon: ITEM_ICON[ev.kind], at: nowMs() };
      changed();
      break;
    }
    case 'hazard': {
      if (ev.res === 'miss') break;
      const z = S.hz.get(ev.id);
      if (m && ev.res !== 'blocked') hitReaction(m, ev.res === 'fall' ? 'shock' : ev.kind, { sec: 0.9, blowScale: MY_BLOW, bare: true, feathers: ev.res === 'fall', element: z ? hanh(z.el) : 'kim' });
      if (z) impact(hanh(z.el || 'bolt'), at(0.5), MY_IMPACT);
      if (z && ev.res !== 'blocked') { skillImpactSound(hanh(z.el || 'bolt'), x, true); hitMark(x, ev.res === 'fall' ? 'toss' : ev.kind, z.hitSec || (H[ev.kind] || H.spin).sec); }
      markInvuln(x, ev.res === 'blocked' ? 0.5 : 1);
      ME.punch = 1;
      break;
    }
    case 'finish': break; // the server's `finish` gives my place
    default: break;
  }
}
let seedGulp = 0;
const padSquash = new Map();
const broken = new Map();
function breakObstacle(o) {
  S.view.setObstacle(o, 0);
  broken.set(o, nowMs());
  const x = LR.laneX(S.T, o.lane), y = LR.hAt(S.T, o.s), cols = o.type === 'crate' ? [COL.crate, COL.crateL, COL.crateD] : [COL.hurdle, COL.hurdleW, 0x6b3f22];
  const at = worldPoint(S.T, o.s, x, y + 0.6), f = LR.frameAt(S.T, o.s);
  for (let i = 0; i < (calm() ? 5 : 14); i++) bit({ x: at.x + (Math.random() - 0.5) * 1.4, y: at.y + Math.random() * 1.2, z: at.z + (Math.random() - 0.5) * 1.4, vx: f.tx * ME.r.v * 0.4 + (Math.random() - 0.5) * 7, vy: 3 + Math.random() * 5, vz: f.tz * ME.r.v * 0.4 + (Math.random() - 0.5) * 7, g: 18, life: 0.9, size: 0.22 + Math.random() * 0.2, color: cols[i % 3] });
  Sound.play('box_thud', { gain: 0.8 });
}

/** A press of mine to the server: what, at which step of my race (its timeline), and its number (the ack). */
function sendPress(c) {
  const n = ++ME.seq;
  ME.log.push({ t: ME.simT, c: c === 'skill' ? null : c, skill: c === 'skill', dash: c === 'skill' && LaneRace.act === 'dash', n });
  send('in', { c, t: ME.simT, n });
}

/**
 * Another racer drawn from the server's reports: played back at one moment a little in the past (PLAY_DELAY), between
 * the two reports that bracket it, so it moves at the speed it really had and a tick never tugs it; the lane
 * position is a critically damped spring (no overshoot), the height the road's under it plus what the report had
 * over it (a jump, a hop), air and falls as sent.
 */
function follow(x, dt, t) {
  const B = x.samples && bracket(x.samples, t - PLAY_DELAY);
  if (!B) return;
  const { a, b, k, over } = B;
  const base = (g, s0) => { const A = g.mode === 'glide' ? LR.airAt(S.T, s0) : null; return A ? LR.yAir(S.T, A, s0) : LR.hAt(S.T, s0); };
  const s = a.s + (b.s - a.s) * k + (over ? a.v * over : 0);
  const v = a.v + (b.v - a.v) * k;
  x.s = s; x.v = v; x.lane = a.lane; x.mode = a.mode;
  const xs = x.xs || (x.xs = { x: LR.laneX(S.T, a.lane), v: 0 });
  x.x = spring(xs, LR.laneX(S.T, a.lane), RIVAL_LANE_OMEGA, dt);
  const hop = g => (g.mode === 'fall' || g.mode === 'air' ? g.y : Math.max(0, g.y - base(g, g.s)));
  const air = a.mode === 'fall' || a.mode === 'air';
  const want = air ? a.y + (b.y - a.y) * k : base(a, s) + hop(a) + (hop(b) - hop(a)) * k;
  if (!x.ys) x.ys = { x: want, v: 0 };
  x.y = spring(x.ys, want, a.mode === 'fall' ? 8 : 28, dt);
}

/** A racer's world point (up: metres over it; ahead: metres along the road). */
const worldOf = (x, up = 0, ahead = 0) => worldPoint(S.T, x.s + ahead, x.x, x.y + up);
const near = (x, m = NEAR_M) => !!x && (x.mine || Math.abs(x.s - ME.sCam) < m);
/** A sound's loudness by how far along the road its racer is from me (mine full; 0 past NEAR_M * 1.4; quadratic like the air). */
const falloff = x => { if (!x) return 0; if (x.mine) return 1; const k = 1 - Math.abs(x.s - ME.sCam) / (NEAR_M * 1.4); return k > 0 ? k * k : 0; };

/** A racer's pose: on its mount, along the road, pitched with the slope or the flight, legs tucked when flying. */
function pose(x, dt, t) {
  const m = x.m;
  if (!m) return;
  // a lean into a lane change: from the sideways speed, itself on a spring, so it eases in and out
  const ln = x.ln || (x.ln = { x: 0, v: 0 });
  const turn = spring(ln, Math.max(-0.4, Math.min(0.4, (x.xs ? x.xs.v : 0) * LEAN_K)), LEAN_OMEGA, dt);
  m._nudge = (m._nudge || 0) * Math.exp(-dt * 10);
  const f = LR.frameAt(S.T, x.s);
  const p = worldPoint(S.T, x.s, x.x + (m._nudge || 0), x.y);
  m.g.position.set(p.x, p.y, p.z);
  m.heading = Math.atan2(-f.tz, f.tx) - turn;          // models face (cos h, -sin h): along the road, a lean into a lane change
  m.groundY = p.y; m.sp.y = p.y;
  const a = m._mount;
  // the feet keep the ground's pace (a.gait: metres a stride) up to STRIDE_HZ strides a second, then keep that beat
  const wantVa = x.mode === 'ground' ? Math.min(x.v || 0, STRIDE_HZ * ((a && a.gait) || 1.4 * ((a && a.s) || 1))) : 1.2;
  x.va = x.va == null ? wantVa : x.va + (wantVa - x.va) * (1 - Math.exp(-dt * 8));
  m.vel = x.va;
  if (a) a.calmBody = true;                           // a vehicle on the lane, not a bounding beast: the stride barely lifts the back (ai.js CALM_BOB), legs still run
  placeRider(m, dt, t);
  settleRider(m);
  if (a && a.aura) a.aura.visible = !x.mine; // the element's ring under a rival (mine would sit in the lens)
  // a racer in the way of my view fades to a see-through ghost, never pops: one on the camera's line to my racer (a
  // beast between the lens and my back) at about a third opacity, one inside the lens' own near volume gone
  const eng = getEngine(), cp = eng && eng.camera ? eng.camera.position : null;
  let want = 1;
  const meM = S.racers.get(localId()), mp = meM && meM.m ? meM.m.g.position : null;
  if (!x.mine && cp) {
    const dc = Math.hypot(cp.x - p.x, cp.y - p.y, cp.z - p.z);
    if (dc < 1.6) want = 0;
    else if (mp) {
      // the segment lens → my racer's middle; the rival's middle is within its fitted half size of it
      const bx = mp.x - cp.x, by = mp.y + 0.9 - cp.y, bz = mp.z - cp.z, bb = bx * bx + by * by + bz * bz || 1;
      const ax = p.x - cp.x, ay = p.y + 0.9 - cp.y, az = p.z - cp.z, u = (ax * bx + ay * by + az * bz) / bb;
      if (u > 0 && u < 1.02) {
        const qx = ax - bx * u, qy = ay - by * u, qz = az - bz * u;
        if (Math.hypot(qx, qy, qz) < C.lane.fit.len * 0.5) want = FADE_ALPHA;
      }
    }
  }
  x.fade = x.fade == null ? want : x.fade + Math.sign(want - x.fade) * Math.min(Math.abs(want - x.fade), dt / 0.15);
  const hide = x.fade < 0.04;
  // flashing through the invulnerability after a hit (the mount blinks, the rider stays): fair play you can see; steady with reduced motion
  const inv = x.mine ? !!ME.r && ME.simT < ME.r.invUntil : (x.invUntilMs || 0) > nowMs();
  const blink = inv && !calm() && Math.floor(t * 12) % 2 === 0;
  m.g.visible = !hide; if (a) a.g.visible = !hide && !blink;
  PersonAI.pose(m, dt, t);
  if (a) {
    // the flying pose: up in a flight the mount tucks its legs and stretches out, nose along the path; it banks with the road
    const A = LR.airAt(S.T, x.s);
    const want = x.mode === 'ground' ? Math.atan(LR.slopeAt(S.T, x.s)) : x.mode === 'glide' && A ? Math.atan((LR.yAir(S.T, A, x.s + 1) - LR.yAir(S.T, A, x.s - 1)) / 2) * 0.8 - 0.12 : Math.max(-0.5, Math.min(0.5, x.mode === 'fall' ? -0.4 : 0.15));
    x.pitch += (want - x.pitch) * (1 - Math.exp(-dt * 10));
    const roll = (x.mode === 'ground' ? f.bank : f.bank * 1.6) + (x.mode === 'fall' ? Math.sin(t * 9) * 0.3 : x.mode === 'glide' ? Math.sin(t * 1.7 + x.id) * 0.06 : 0);
    x.roll = (x.roll || 0) + (roll - (x.roll || 0)) * (1 - Math.exp(-dt * 8));
    const up = x.mode !== 'ground';
    a.tuck = (a.tuck || 0) + ((up ? 1 : 0) - (a.tuck || 0)) * (1 - Math.exp(-dt * (up ? 16 : 9)));
    // (models face +x: the nose's pitch is a turn about z, the roll a turn about x; set, never added)
    a.g.rotation.order = 'YXZ'; a.g.rotation.z = x.pitch; a.g.rotation.x = -x.roll;
    // the mount turns about its own origin (pitch, then bank), so its seat moves: carry the rider to where the seat
    // went (forward / up with the pitch, sideways with the bank), or it floats off it on every slope and bend
    const sf = m.rideSeatX || 0, su = m.g.position.y - a.g.position.y, cp = Math.cos(x.pitch), sp = Math.sin(x.pitch), ph = -x.roll;
    const f1 = sf * cp - su * sp, u1 = sf * sp + su * cp;
    const lat = u1 * Math.sin(ph), ch = Math.cos(m.heading), sh = Math.sin(m.heading);
    m.g.position.x = a.g.position.x + f1 * ch + lat * sh;
    m.g.position.z = a.g.position.z - f1 * sh + lat * ch;
    m.g.position.y = a.g.position.y + u1 * Math.cos(ph);
    m.g.rotation.order = 'YXZ'; m.g.rotation.z = x.pitch * 0.8; m.g.rotation.x = -x.roll;
  }
  ghostRacer(x, hide ? 1 : x.fade);
  trail(x, dt, hide);
  // a skill ready: the rider's element shimmers under the mount (a few bits, cheap); dust on the ground, streaks in the air
  if (!hide && near(x)) {
    const el = hanh((SP.species[x.e.spirit] || {}).element), f = LR.frameAt(S.T, x.s);
    if (((x.mine && ME.r.charge >= 1) || (!x.mine && x.f & F.ready)) && Math.random() < dt * 6) bit({ x: p.x + (Math.random() - 0.5) * 1.2, y: p.y + 0.3, z: p.z + (Math.random() - 0.5) * 1.2, vx: f.tx * x.v, vz: f.tz * x.v, vy: 1.5, g: 0, life: 0.45, size: 0.1, color: colOf(el) });
    if (Math.random() < dt * (x.mode === 'ground' ? (x.mine ? 12 : 5) : 10)) {
      if (x.mode === 'ground') bit({ x: p.x - f.tx * 0.8 + (Math.random() - 0.5) * 0.8, y: p.y + 0.12, z: p.z - f.tz * 0.8 + (Math.random() - 0.5) * 0.8, vx: Math.random() - 0.5, vy: 1 + Math.random(), g: 3, life: 0.5, size: 0.18, color: 0xfff6e6 });
    }
  }
}

/* ── Each Linh Thú's own wake (spirit-fx rideTrail: leaves, bubbles, flames, crystals, dust by its element) ──
   mine always, rivals near me within the graphics level's budget (spirit-ride-rules trailBudget) */
const trails = new Map(); // racer id → { fx, a }
function trail(x, dt, hide) {
  const m = x.m, a = m && m._mount;
  const want = !!a && !hide && (x.mine || near(x, 40));
  let e = trails.get(x.id);
  if (e && (!want || e.a !== a)) { e.fx.dispose(); trails.delete(x.id); e = null; }
  if (!want) return;
  if (!e) {
    let others = 0;
    for (const id of trails.keys()) if (id !== localId()) others++;
    if (!x.mine && others >= trailBudget(Settings.qualityProfile().spirits)) return;
    const sp = x.e.spirit;
    // mine sits right under the lens: a few small specks at most; a rival's is slimmer too
    const len = spiritRideDims(sp).len;
    // the wake's pieces scale with the creature's length (a crow's is small, a dragon's longer) and no piece is bigger than 0.5 m
    const size = (x.mine ? 0.45 : 0.75) * Math.max(0.55, Math.min(1.25, len / 3));
    e = { fx: rideTrail(a.g, (SP.species[sp] || {}).element || 'kim', { beast: a, move: spiritMove(sp), len, density: x.mine ? 0.2 : 0.55, size, maxPiece: 0.5 }), a };
    trails.set(x.id, e);
  }
  e.fx.update(dt);
}
function clearRaceTrails() { for (const e of trails.values()) e.fx.dispose(); trails.clear(); }

/* ── Thrown skills (drawn on the shared rules until the server says gone / hit) ── */
function placeAnchor(e) {
  const p = worldPoint(S.T, e.sh.s, e.sh.x, e.sh.y), f = LR.frameAt(S.T, e.sh.s);
  e.anchor.position.set(p.x, p.y, p.z);
  e.anchor.rotation.y = Math.atan2(f.tx, f.tz); // its +z along the road
}
function stepShots(dt) {
  const list = [];
  for (const x of S.racers.values()) list.push(x.mine && ME.r ? { id: x.id, s: ME.r.s, x: ME.r.x, y: ME.r.y, lane: ME.r.lane } : { id: x.id, s: x.s, x: x.x, y: x.y, lane: x.lane });
  for (const [id, e] of S.shots) {
    // the shared flight: it chases the victim the server locked at the throw, wherever they go; there it waits for
    // the server's word (hit, block, deflect, dodge) on them
    if (!e.there) { const v = LR.stepShot(L, S.T, e.sh, dt, list); if (v) e.there = v.id; }
    else { const v = list.find(o => o.id === e.there); if (v) { e.sh.s = v.s - 0.6; e.sh.x = v.x; e.sh.y = v.y + 1; } e.sh.age += dt; }
    placeAnchor(e);
    // drawn from when it is in front of my racer: one thrown from behind would fly past the lens, filling the screen
    if (!e.h && e.sh.s > ME.sCam + 1.5) e.h = playSkillFx({ ...e.look, from: e.anchor.position, to: e.anchor.position, follow: e.anchor, r: SHOT_R, sec: Math.max(0.3, e.sh.life - e.sh.age) });
    // a thin dotted trail in its element's colour: the way it flies reads at a glance
    if (e.h) { const p = e.anchor.position; bit({ x: p.x, y: p.y, z: p.z, life: 0.4, size: 0.09, color: colOf(hanh(e.sh.el || 'bolt')) }); }
    if (e.sh.age > e.sh.life + 0.6) endShot(id, true);
  }
}
/** A thrown skill the server says hit `x`: its look jumps the last bit onto them, then the impact plays there. */
function landShot(id, x) {
  const e = S.shots.get(id);
  if (e && x) { e.sh.s = x.s; e.sh.x = x.x; e.sh.y = x.y + 1; placeAnchor(e); }
  if (e && x) S.landed = { id, victim: x.id, victimLane: x.lane, fromLane: e.fromLane, at: nowMs() }; // (dev: __zoo.lane.S.landed)
  endShot(id, false);
}
function endShot(id, fizzle) {
  const e = S.shots.get(id);
  if (!e) return;
  if (fizzle) burst({ x: e.anchor.position.x, y: e.anchor.position.y, z: e.anchor.position.z }, 6, { color: colOf(hanh(e.sh.el || 'bolt')), speed: 2, up: 1, life: 0.4, road: false });
  if (e.h) e.h.dispose();
  S.shots.delete(id);
  if (ME.warn && ME.warn.id === id) { ME.warn = null; if (fizzle) Sound.play('whoosh', { gain: 0.8 }); }
}

function stepHazards(t) {
  const list = [];
  for (const [id, z] of S.hz) {
    if (z.untilT < ME.simT) { S.hz.delete(id); continue; }
    if (z.kind === 'cloud' || z.kind === 'trap') list.push(z);
  }
  for (const z of list) {
    if (z.kind !== 'trap') continue;
    const rem = z.untilT - ME.simT;
    z.blink = rem < 1 && Math.floor(t * 8) % 2 === 0; // the trap flickers through its last second
    if (rem < 1 && !calm() && Math.abs(z.s - ME.sCam) < 90 && nowMs() - (z.ringAt || 0) > 330) {
      z.ringAt = nowMs();
      const spot = worldPoint(S.T, z.s, LR.laneX(S.T, z.lane), LR.hAt(S.T, z.s));
      fxRing(spot.x, spot.z, { color: z.color || 0xd8483c, from: 0.8, to: 2.4, dur: 0.3, y: spot.y + 0.2 });
    }
  }
  S.view.hazards(list, t);
  // pads squash, broken crates come back a moment later (they only broke on my screen)
  const now = nowMs();
  for (const [o, at] of padSquash) {
    const k = (now - at) / 350;
    if (k >= 1) { S.view.setObstacle(o, 1, 0); padSquash.delete(o); } else S.view.setObstacle(o, 1, Math.sin(k * Math.PI) * 0.6);
  }
  for (const [o, at] of broken) {
    const k = (now - at - 1500) / 300;
    if (k >= 1) { S.view.setObstacle(o, 1); broken.delete(o); } else if (k > 0) S.view.setObstacle(o, k);
  }
}

/* ── Bits: one particle pool in two frames: the road's (dust, debris: left behind = speed) or the pack's ── */
const BITS = 200;
const bitMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), null, BITS);
bitMesh.frustumCulled = false;
bitMesh.count = 0;
let bitMat = null;
const bits = [];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
function bit(o) {
  if (bits.length >= BITS) bits.shift();
  bits.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, life: 0.5, age: 0, size: 0.15, color: 0xffffff, road: true, stretch: 1, spin: Math.random() * 6, ...o });
}
function burst(at, n, o = {}) {
  const k = calm() ? 0.4 : Settings.get('quality') === 'low' ? 0.6 : 1;
  for (let i = 0; i < Math.round(n * k); i++) {
    const a = Math.random() * Math.PI * 2, sp = (o.speed || 3) * (0.5 + Math.random() * 0.7);
    bit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp * 0.6, vy: (o.up || 3) * (0.5 + Math.random()), g: o.g == null ? 14 : o.g, life: o.life || 0.6, size: (o.size || 0.16) * (0.7 + Math.random() * 0.6), color: o.color || 0xfff6e6, road: o.road !== false });
  }
}
function stepBits(dt) {
  if (!bitMat) { bitMat = new THREE.MeshToonMaterial({ color: 0xffffff }); bitMesh.material = bitMat; }
  const w = getWorld();
  if (w && bitMesh.parent !== w.dynamicRoot) w.dynamicRoot.add(bitMesh);
  let n = 0;
  for (let i = bits.length - 1; i >= 0; i--) { bits[i].age += dt; if (bits[i].age >= bits[i].life) bits.splice(i, 1); }
  for (const b of bits) {
    b.vy -= b.g * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const k = b.age / b.life, sc = b.size * (k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1);
    _e.set(b.spin + b.age * 5, b.spin, 0);
    _m.compose(_p.set(b.x, b.y, b.z), _q.setFromEuler(_e), _s.set(sc, sc, sc * b.stretch));
    bitMesh.setMatrixAt(n, _m);
    bitMesh.setColorAt(n, _c.setHex(b.color));
    n++;
  }
  bitMesh.count = n;
  bitMesh.instanceMatrix.needsUpdate = true;
  if (bitMesh.instanceColor) bitMesh.instanceColor.needsUpdate = true;
}

/* ── Speed lines round the camera: show only when fast (more in the air) ── */
const LINES = 30;
const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
const lineMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 1), lineMat, LINES);
lineMesh.frustumCulled = false; lineMesh.renderOrder = 5; lineMesh.visible = false;
const lines = [...Array(LINES)].map(() => ({ a: Math.random() * Math.PI * 2, r: 2.6 + Math.random() * 6, z: -Math.random() * 60, len: 2 + Math.random() * 3 }));
function stepLines(dt, cam, v, air) {
  const w = getWorld();
  if (w && lineMesh.parent !== w.dynamicRoot) w.dynamicRoot.add(lineMesh);
  const want = calm() ? 0 : Math.max(0, Math.min(1, (v - 22) / 9)) * 0.45 + (air ? 0.15 : 0) + ME.lineBoost * 0.4;
  lineMat.opacity += (Math.min(0.6, want) - lineMat.opacity) * (1 - Math.exp(-dt * 6));
  ME.lineBoost = Math.max(0, ME.lineBoost - dt * 1.8);
  lines.forEach((l, i) => {
    l.z += v * 1.4 * dt;
    if (l.z > 6) { l.z = -55 - Math.random() * 10; l.a = Math.random() * Math.PI * 2; l.r = 2.6 + Math.random() * 6; }
    _p.set(Math.cos(l.a) * l.r, -0.6 + Math.sin(l.a) * l.r * 0.7, l.z).applyMatrix4(cam.matrixWorld);
    _m.compose(_p, cam.quaternion, _s.set(1, 1, l.len * (0.6 + v / 30)));
    lineMesh.setMatrixAt(i, _m);
  });
  lineMesh.instanceMatrix.needsUpdate = true;
  lineMesh.visible = lineMat.opacity > 0.02;
}

/* ── The camera: low behind my racer, the road far ahead; speed sells through the lens, the streaks, the road ── */
const _look = new THREE.Vector3();
function placeCamera(engine, dt) {
  if (!ME.r || !S.inScene) return false;
  const cam = engine.camera, r = ME.r;
  const aspect = cam.aspect || innerWidth / Math.max(1, innerHeight);
  const k = Math.max(0, Math.min(1, (1.25 - aspect) / 0.7)); // 0 landscape … 1 tall portrait
  const P = {};
  for (const key of Object.keys(CAM.wide)) P[key] = CAM.wide[key] + (CAM.tall[key] - CAM.wide[key]) * k;
  // every axis is a critically damped spring on where my racer is DRAWN by the rules (never the mount's bob, never a
  // hit's knock): a speed that ramps up, no overshoot
  const D = ME.d || { s: r.s, x: r.x, y: r.y, v: r.v };
  const fall = r.mode === 'fall';
  if (!ME.cy) { ME.cy = { x: D.y, v: 0 }; ME.cx = { x: D.x * P.follow, v: 0 }; }
  const camX = spring(ME.cx, D.x * P.follow, CAM_OMEGA.x, dt);
  const camY = spring(ME.cy, D.y, fall ? CAM_OMEGA.yBig : CAM_OMEGA.y, dt);
  const air = r.mode === 'glide';
  ME.kick = Math.max(0, ME.kick - dt * 1.6); ME.punch = Math.max(0, ME.punch - dt * 3);
  const vk = calm() ? 0 : Math.max(0, Math.min(0.5, (D.v - 19) / 22));
  const wantK = 1 + vk * 0.55 + (air ? 0.06 : 0) + ME.kick * 0.1;
  const fovK = spring(ME.cf, wantK, CAM_OMEGA.fov, dt);
  const back = P.back * (1 + (fovK - 1) * -0.6);
  // the way the camera looks: the road a little ahead of me, on a spring with a turn-rate limit (a bend swings the view round steadily)
  const fA = LR.frameAt(S.T, D.s + 6), yawWant = Math.atan2(fA.tz, fA.tx);
  if (!ME.cyaw) ME.cyaw = { x: yawWant, v: 0 };
  const yaw = springYaw(ME.cyaw, yawWant, CAM_OMEGA.yaw, CAM_YAW_RATE, dt);
  const cx = Math.cos(yaw), cz = Math.sin(yaw);
  const me = worldPoint(S.T, D.s, camX, camY);
  cam.position.set(me.x - cx * back, me.y + P.up + (air ? 0.4 : 0), me.z - cz * back);
  const ahead = worldPoint(S.T, D.s + P.ahead, camX * 0.6 + D.x * 0.4, Math.min(camY, D.y + 1) + P.aim);
  _look.set(ahead.x, ahead.y - (LR.frameAt(S.T, D.s + P.ahead).alt - LR.frameAt(S.T, D.s).alt), ahead.z); // the dive's own descent does not tip the lens
  cam.lookAt(_look);
  engine.controls.target.copy(_look);
  cam.zoom = 1;
  cam.fov = Math.min(100, P.fov * fovK); // (a hit never pumps the lens)
  cam.updateProjectionMatrix();
  if (engine.setShadowFocus) engine.setShadowFocus(me.y, SHADOW_DEPTH_M);
  // the sky up here: a clearer blue (the ambience holds a clear day for the race and sets its sky every frame first)
  const day = 0.6 * (1 - (Ambience.night || 0));
  if (day > 0) { engine.scene.background.lerp(RACE_SKY, day); if (engine.scene.fog) engine.scene.fog.color.lerp(RACE_SKY, day); }
  stepLines(dt, cam, D.v, air);
  return true;
}

/* ── Name tags over the rivals near me (DOM, placed each frame) ── */
const tags = document.createElement('div');
tags.className = 'lrTags';
tags.hidden = true;
document.body.append(tags);
const tagEls = new Map();
// the tags are placed once the camera is (frame hooks run after it): with the camera of the frame they are drawn with
onFrame('lane-tags', () => { if (S.inScene && ME.r) stepTags(); });
const _v = new THREE.Vector3();
function stepTags() {
  const e = getEngine();
  if (!e) return;
  const seen = new Set();
  for (const x of S.racers.values()) {
    if (x.mine || !x.m || !x.m.g.visible || x.s < ME.sCam + 1 || x.s - ME.sCam > TAG_M) continue; // only those ahead: a tag behind me sat on my own racer
    const p = worldOf(x, 2.6);
    _v.set(p.x, p.y, p.z).project(e.camera);
    if (_v.z > 1 || _v.z < -1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) continue;
    let el = tagEls.get(x.id);
    if (!el) { el = document.createElement('span'); el.className = 'lrTag'; el.textContent = x.e.name; tags.append(el); tagEls.set(x.id, el); }
    el.style.transform = `translate(${((_v.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - _v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
    el.style.opacity = Math.min(1, (TAG_M - (x.s - ME.sCam)) / 14).toFixed(2); // fades in with the distance, never pops
    el.style.background = (SP.elements[(SP.species[x.e.spirit] || {}).element] || {}).color || '';
    seen.add(x.id);
  }
  for (const [id, el] of tagEls) { el.hidden = !seen.has(id); if (!S.racers.has(id)) { el.remove(); tagEls.delete(id); } }
}

/* ── Input: keys, swipes (acted on as soon as the finger has gone far enough), a left click, the thumb button ── */
function press(cmd) {
  if (!ME.r || ME.simT < 0 || S.state.phase !== 'race') return;
  LR.press(L, S.T, ME.r, cmd, ME.simT, pressOut);
  for (const ev of pressOut) myEvent(ev);
  pressOut.length = 0;
  sendPress(cmd);
}
const pressOut = [];
function pressSkill() {
  const r = ME.r;
  if (!r || ME.simT < 0 || S.state.phase !== 'race') return;
  if (r.charge < 1) { notReady++; changed(); Sound.play('kart_whiff', { gain: 0.3 }); return; }
  r.charge = 0;
  if (LaneRace.act === 'dash') LR.applyDash(L, r, ME.simT);
  sendPress('skill');
  changed();
}
let notReady = 0;
LaneRace.nudges = () => ({ seeds: seedGulp, notReady });
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyE: 'skill', KeyJ: 'skill', Enter: 'skill' };
function onKey(code, down, repeat) {
  const cmd = KEYS[code];
  if (!cmd) return false;
  if (!down) return true;
  if (repeat && cmd !== 'skill') return true;
  if (cmd === 'skill') pressSkill(); else press(cmd);
  return true;
}
let touch = null;
const SWIPE_PX = () => Math.max(24, Math.min(innerWidth, innerHeight) * 0.06);
function wirePointer() {
  const e = getEngine();
  const cv = e && e.renderer && e.renderer.domElement;
  if (!cv || cv._laneWired) return;
  cv._laneWired = true;
  cv.addEventListener('pointerdown', ev => {
    if (!LaneRace.racing) return;
    if (ev.pointerType === 'mouse') { if (ev.button === 0) pressSkill(); return; }
    touch = { x: ev.clientX, y: ev.clientY, used: false, id: ev.pointerId };
  }, { passive: true });
  cv.addEventListener('pointermove', ev => {
    if (!touch || touch.used || ev.pointerId !== touch.id || !LaneRace.racing) return;
    const dx = ev.clientX - touch.x, dy = ev.clientY - touch.y;
    if (Math.hypot(dx, dy) < SWIPE_PX()) return;
    touch.used = true;
    if (Math.abs(dx) > Math.abs(dy)) press(dx < 0 ? 'left' : 'right');
    else if (dy < 0) press('jump');
  }, { passive: true });
  const up = () => { touch = null; };
  cv.addEventListener('pointerup', up, { passive: true });
  cv.addEventListener('pointercancel', up, { passive: true });
}

const control = {
  frozen: () => true,
  act: () => null,
  noPush: true,
  focus: true,
  hideMarks: true,
  busyMsg: t('cloud.busy'),
  holdsKeys: () => true,
  onKey,
  keys: Object.keys(KEYS),
  ownsPointer: true,
  // touch screens: the skill on the big round thumb button (ui/game-hud.js); the bar shows its own on PC
  primary: () => {
    const sk = LaneRace.skill;
    return { label: sk ? skillIcon(sk.id) : '✨', sub: sk ? sk.name : t('cloud.lane.skill'), ready: ME.r ? ME.r.charge : 0, on: !!ME.r && ME.r.charge >= 1, run: pressSkill };
  },
  camera: (engine, dt) => placeCamera(engine, dt),
  status: () => null,
};

function reset() { resetRace(); S.state = { phase: 'idle' }; changed(); }

if (ON) {
  Games.define({
    id: 'cloud',
    order: 22,
    control: () => (ME.r && RUNNING.has(S.state.phase) && S.inScene ? (wirePointer(), control) : null),
    joined: () => LaneRace.joined && (S.state.phase === 'invite' || RUNNING.has(S.state.phase)),
    setDeps,
    update,
    reset,
    onState,
    onMessage,
    // MSG.RESUME of a held seat (a reload in the lobby or the race): the table is asked for again (the server keeps the racer: Linh Thú, lane, run); idempotent
    resume: () => send('sync'),
    // __zoo.lane: state, me, racers, track (dev)
    dev: { lane: { get state() { return S.state; }, get me() { return ME; }, get racers() { return S.racers; }, get track() { return S.T; }, get S() { return S; }, press, skill: pressSkill, race: LaneRace,
      /** QA: play a hit on my racer as the server would send it (kind, res: hit | fall). */
      /** QA: take an item's look on my racer (shield, boost, magnet). */
      item: kind => itemLook(S.racers.get(localId()), kind, true),
      hitMe: (kind = 'shock', res = 'hit', el = 'bolt') => onHit({ id: localId(), kind, res, el }, localId()) } },
  });
}
