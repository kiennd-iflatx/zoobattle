/**
 * The scenes of the duel in which the real beasts come out of their cards: a fight, the loser carried off, the comic
 * traps, the baits; the people of the end. Each is an async clip on the show's clock; who won and by how much comes in the event.
 * `show` is player.js Show.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { Registry } from '../../engine/registry.js';
import { personModel, rigidPerson, splitHead } from '../world.js';
import { PersonAI } from '../ai.js';
import { applyOutfit, applyHair } from '../outfits.js';
import { CharacterFlair } from '../flair/flair.js';
import { Stage } from '../flair/flair-kit.js';
import { outfitOf } from '../wear.js';
import { Profile } from '../profile-state.js';
import { colourOf } from './cards.js';
import { prop, swarm } from './props.js';
import { E } from './clock.js';
import { playSkill, entryOf, lengthOf, matchOf } from './skill-act.js';
import { rear } from './moves.js';
import { snd, call } from './sounds.js';
import { feel } from './moods.js';
import { TRAP_ACTS, BAIT_ACTS } from './trick-acts.js';
import { JUICE, springBack, holdMs, mocAir, replayBlow } from './juice.js';
import { numberClass, tierOf } from './impact-rules.js';
import { landing, shake } from './impact.js';
import { t } from '../../i18n.js';
import { Settings } from '../settings.js';
import { ambush, clinchNames, clinchOver } from './v3/moments.js';
import { planNow } from './v3/mood.js';
import { vibe } from './v3/vibe.js';
import { beginSlow, endSlow } from './slowmo.js';

const TAU = Math.PI * 2, FLAT = -Math.PI / 2;
/** The fighters' cards lie this high (over the rows' own), the beasts stand on them. */
const LIE = 0.1, STAND = 0.135;
/** A fight goes no faster than this (what happened must be read). */
const FASTEST = 2;
/** How big a beast weeps on the card it is dragged off on, m. */
const SOB = 0.62;
const lerp = (a, b, k) => a + (b - a) * k;
/** The heading that looks along (dx, dz): the models look down +x. */
export const facing = (dx, dz) => Math.atan2(-dz, dx);
export const nameOf = id => ((gameData.spirits.species[id] || gameData.species[id] || (gameData.wildlife && gameData.wildlife.species && gameData.wildlife.species[id]) || {}).name) || id;

/* ── One fighter's moves ───────────────────────────────── */
/** Out of its card with a leap and a turn. */
export async function burst(show, f, ms) {
  const { clock, fx } = show, m = f.beast.m, el = f.card.el;
  Object.assign(m, { x: f.home.x, z: f.home.z, h: f.face, s: 0.06, y: 0.05 });
  f.beast.glow = true;
  show.beasts.add(f.beast);
  fx.ring(f.home.x, f.home.z, { color: colourOf(el), from: 0.2, to: 1.5 * show.T.beast, dur: 0.5, y: 0.2, width: 0.3 });
  fx.puffs(f.home.x, f.home.z, { count: 10, base: 0.1, spread: 0.8, color: 0xfff2d0, dur: 0.6 });
  fx.sparks(f.home.x, 0.3, f.home.z, { count: 10, color: colourOf(el), speed: 2.2, up: 3, glow: 0.6, size: 0.9 });
  snd('pop'); call(f.card.id);
  await clock.run(ms, k => {
    m.s = lerp(0.06, 1, E.spring(Math.min(1, k * 1.25)));
    m.y = E.hop(Math.min(1, k * 1.3)) * 0.8;
    m.spin = (1 - E.out(Math.min(1, k * 1.4))) * -TAU;
    const land = Math.max(0, (k - 0.77) / 0.23);
    m.sy = 1 - Math.sin(land * Math.PI) * 0.22; m.sx = 1 + Math.sin(land * Math.PI) * 0.12;
    m.wing = E.hop(k) * 0.9;
  }, E.line);
  Object.assign(m, { s: 1, y: 0, spin: 0, sy: 1, sx: 1, wing: 0 });
  show.stage.kick(0.035);
}
/** It rears and roars (a bird spreads, a swimmer coils up). */
export async function roar(show, f, ms, big = false) {
  const { clock, stage, fx } = show, b = f.beast, m = b.m;
  if (big) { call(f.card.id); fx.ring(f.home.x, f.home.z, { color: 0xfff2d0, from: 0.5, to: 2, dur: 0.4, y: 0.2, width: 0.12 }); stage.kick(0.05, 0.05); }
  await clock.run(ms, k => {
    m.y = 0; m.sx = m.sy = 1;
    rear(m, b.manner, Math.sin(Math.min(1, k * 1.15) * Math.PI), k);
  }, E.line);
  Object.assign(m, { tilt: 0, paw: 0, head: 0, wing: 0, roll: 0, y: 0, sx: 1, sy: 1 });
}
/** Drawn back, low: about to spring. */
function windUp(show, a, dir, ms) {
  const m = a.beast.m, how = a.beast.manner, x = m.x, z = m.z;
  return show.clock.run(ms, k => {
    m.x = x - dir.x * 0.34 * k; m.z = z - dir.z * 0.34 * k;
    m.sy = 1 - (1 - JUICE.wind.sy) * k; m.sx = 1 + (JUICE.wind.sx - 1) * k;
    if (how === 'walk') { m.tilt = 0.12 * k; m.head = -0.25 * k; } else if (how === 'bird') { m.y = 0.6 * k; m.tilt = 0.32 * k; m.wing = k; m.sy = 1; } else if (how === 'swim') { m.y = 0.25 * k; m.tilt = 0.3 * k; m.sx = 1 - 0.14 * k; m.sy = 1 + 0.1 * k; } else { m.tilt = 0.28 * k; }
  }, E.out);
}
/** The leap that lands the blow, `gap` m short of the other. */
function lunge(show, a, to, ms) {
  const m = a.beast.m, how = a.beast.manner, x = m.x, z = m.z, y = m.y;
  snd('duel_dash');
  return show.clock.run(ms, k => {
    m.x = lerp(x, to.x, k); m.z = lerp(z, to.z, k);
    m.sx = 1.1 + 0.18 * Math.sin(k * Math.PI); m.sy = 0.86 + 0.1 * k;
    if (how === 'walk') { m.y = E.hop(k) * 0.34; m.tilt = lerp(0.3, -0.16, k); m.paw = lerp(0, 1.1, k); m.head = 0.15; } else if (how === 'bird') { m.y = lerp(y, 0.2, k); m.tilt = lerp(0.3, -0.55, k); m.wing = 1 - k * 0.6; } else if (how === 'swim') { m.y = y * (1 - k) + E.hop(k) * 0.4; m.tilt = lerp(0.5, -0.3, k); m.roll = k * TAU; } else { m.y = E.hop(k) * 0.4; m.tilt = lerp(0.2, -0.55, k); }
  }, E.in);
}
/** Back to its place, in a hop. */
function back(show, a, ms) {
  const m = a.beast.m, from = { ...m }, turn = Math.atan2(Math.sin(a.face - m.h), Math.cos(a.face - m.h));
  const high = Math.hypot(m.x - a.home.x, m.z - a.home.z) > 0.05 ? 0.26 : 0; // (there already: it only turns and settles)
  return show.clock.run(ms, k => {
    m.x = lerp(from.x, a.home.x, k); m.z = lerp(from.z, a.home.z, k);
    m.y = lerp(from.y, 0, k) + E.hop(k) * high; m.h = from.h + turn * k;
    for (const key of ['tilt', 'paw', 'wing', 'head']) m[key] = from[key] * (1 - k);
    m.roll = how(from.roll) * (1 - k);
    m.sx = lerp(from.sx, 1, k); m.sy = lerp(from.sy, 1, k); m.s = lerp(from.s, 1, k);
  }, E.out);
}
const how = roll => ((roll % TAU) + TAU) % TAU < 0.01 ? 0 : roll;
/** Knocked back and shaken, then up again. */
function knocked(show, v, dir, ms, far = 0.45) {
  const m = v.beast.m;
  return show.clock.run(ms, k => {
    const u = E.hop(Math.min(1, k)) * (1 - k * 0.3);
    m.x = v.home.x + dir.x * far * u; m.z = v.home.z + dir.z * far * u; m.y = u * 0.22;
    m.tilt = 0.5 * u; m.roll = Math.sin(k * 20) * 0.16 * (1 - k);
    m.sy = springBack(JUICE.hit.sy, k); m.sx = springBack(JUICE.hit.sx, k);
  }, E.line).then(() => { Object.assign(m, { x: v.home.x, z: v.home.z, y: 0, tilt: 0, roll: 0, sx: 1, sy: 1 }); });
}
/** Out: round and round, smaller and smaller, into its card. */
async function faint(show, v, dir, ms) {
  const { clock, fx } = show, b = v.beast, m = b.m, p = { x: m.x, z: m.z };
  snd('kart_slide');
  show.hud.bars[v.side].el.hidden = true;
  show.dizzy(p.x, p.z);
  const sy0 = m.sy, sx0 = m.sx; // (the hit's squash springs back first, then the wobble)
  await clock.run(ms, k => {
    const fly = E.hop(Math.min(1, k * 1.05)), rec = Math.min(1, k * 4);
    m.spin = k * k * TAU * 3; m.roll = k * 0.9;
    m.x = p.x + dir.x * 0.5 * Math.sin(k * Math.PI); m.z = p.z + dir.z * 0.5 * Math.sin(k * Math.PI);
    m.y = fly * 0.95; m.s = k < 0.45 ? 1 : lerp(1, 0.04, (k - 0.45) / 0.55);
    m.sy = springBack(sy0, rec) + Math.sin(k * 30) * 0.1 * (1 - k); m.sx = springBack(sx0, rec);
  }, E.line);
  fx.film('poof', p.x, 0.1, p.z, { scale: 0.75 * show.T.beast, lean: 0.8 });
  fx.puffs(p.x, p.z, { count: 10, base: 0.1, spread: 0.9, color: 0xf3e8cc });
  snd('poof');
  show.dropBeast(b);
}

/** The pot on its head (a rice cooker's shield): where it sits this frame. */
export function hatOn(f) {
  const b = f.beast, m = b.m, h = f.hat;
  h.visible = !b.gone && m.s > 0.2;
  h.position.set(m.x + Math.cos(m.h) * b.length * 0.26 * m.s, b.floor + m.y + b.height * m.s * m.sy * 0.82, m.z - Math.sin(m.h) * b.length * 0.26 * m.s);
  h.rotation.set(-0.35, Math.cos(m.h) * 0.6, 0.1); h.scale.setScalar(Math.max(0.01, 0.72 * m.s));
}
/* ── A blow ─────────────────────────────────────────────── */
const mid = (f, k = 0.55) => ({ x: f.beast.m.x, y: f.beast.m.y + Math.max(0.35, f.beast.height * k), z: f.beast.m.z });

/** The counter element's picture joke on the one who is hit. */
const GAG = {
  async hoa(show, v) { // burnt black and smoking
    v.beast.paint('soot');
    show.fx.puffs(v.home.x, v.home.z, { count: 12, base: 0.6, spread: 0.7, color: 0x4a4038, rise: 1.6, drift: 0.2, dur: 1.1 });
    show.fx.status({ g: v.beast.root }, 'burn', 0.9, Math.max(1, v.beast.height));
    await shiver(show, v, 620);
  },
  async thuy(show, v) { // a bucket of water over the head
    const b = prop('bucket', show.stage.scene), top = v.beast.height + 0.75;
    b.position.set(v.home.x, top, v.home.z); b.scale.setScalar(show.T.beast);
    await show.clock.run(220, k => { b.rotation.z = k * 2.4; b.position.x = v.home.x + k * 0.1; }, E.in);
    show.fx.impact('thuy', { x: v.home.x, y: 0.1, z: v.home.z }, 1); snd('splash');
    v.beast.paint('wet');
    await shiver(show, v, 480);
    b.free();
  },
  async kim(show, v) { // cut round: a spinning top
    show.fx.sparks(v.home.x, 0.7, v.home.z, { count: 16, color: 0xffe9a0, speed: 4, up: 3, glow: 0.8 });
    snd('clang');
    const m = v.beast.m;
    await show.clock.run(620, k => { m.spin = E.out(k) * TAU * 3; m.sx = 0.82; m.sy = 1.1; m.y = E.hop(k) * 0.2; }, E.line);
    Object.assign(m, { spin: 0, sx: 1, sy: 1, y: 0 });
  },
  async moc(show, v) { // roots throw it into the air
    const m = v.beast.m;
    show.fx.skill({ recipe: 'strike', element: 'moc', tier: 2, from: { ...v.home, y: 0.08 }, to: { ...v.home, y: 0.08 }, r: 0.9, size: 0.7 });
    snd('boing');
    const J = JUICE.moc;
    await show.clock.run(700, k => { m.y = E.hop(k) * 1.5; m.roll = k * TAU; const a = mocAir(k, J); m.sy = a.sy; m.sx = a.sx; }, E.line);
    Object.assign(m, { y: 0, roll: 0, sy: J.landSy, sx: J.landSx });
    show.stage.kick(J.kick); snd('thud'); // (flat where it lands, like the rock: the sound, the kick and the squash on one frame)
    await show.clock.wait(J.landMs);
    await show.clock.run(J.springMs, k => { m.sy = springBack(J.landSy, k); m.sx = springBack(J.landSx, k); }, E.line);
    Object.assign(m, { sy: 1, sx: 1 });
  },
  async tho(show, v) { // a rock: flat as a card
    const r = prop('rock', show.stage.scene), m = v.beast.m, size = show.T.beast;
    r.scale.setScalar(size);
    await show.clock.run(170, k => { r.position.set(v.home.x, lerp(3.4, 0.25, k), v.home.z); }, E.in);
    m.sy = 0.2; m.sx = 1.45;
    show.stage.kick(0.12); snd('heavy_thud'); show.fx.puffs(v.home.x, v.home.z, { count: 12, spread: 1 });
    await show.clock.wait(260);
    show.clock.run(260, k => { r.position.set(v.home.x + k * 1.6, 0.25 + E.hop(k) * 0.9, v.home.z + k * 0.6); r.rotation.z = -k * 4; r.scale.setScalar(size * (1 - k * 0.9)); }, E.line).then(() => r.free());
    await show.clock.run(280, k => { m.sy = lerp(0.2, 1, E.back(k)); m.sx = lerp(1.45, 1, k); }, E.line);
  },
};
async function shiver(show, v, ms) {
  const m = v.beast.m;
  await show.clock.run(ms, k => { m.x = v.home.x + Math.sin(k * 70) * 0.035; m.sy = 0.94 + Math.sin(k * 50) * 0.02; }, E.line);
  m.x = v.home.x; m.sy = 1;
}

/** The damage number of a blow, sized by how much of the victim's health it took; a counter also says its bonus. */
function numbers(show, v, at, b, tier) {
  const { hud } = show, F = gameData.duelFeel, n = numberClass(F, { tier: tierOf({ skill: tier === 'skill' }), dmg: b.dmg, max: v.card.hp || v.hp, counter: b.counter });
  hud.pop(at.x, at.y - 10, `-${b.dmg}`, n.cls, n.scale);
  if (b.counter) hud.pop(at.x, at.y + 26, t('duel.counterPct', { pct: Math.round(gameData.duel.fight.counter * 100) }), 'counter mini', 1);
}

/** How big an element's effects are here: the library's are drawn for the open field, and fire and earth fill a phone. */
const sizeOf = el => (el === 'hoa' || el === 'tho' ? 0.42 : 0.58) * gameData.duel.show.beast;
async function hit(show, a, v, b, state) {
  const { clock, hud, stage, fx, T } = show, p = mid(v), el = a.card.el, at = stage.toScreen(p.x, p.y, p.z);
  const dir = state.dir(a);
  if (b.shield) { // the pot takes it
    show.clang({ x: v.home.x, z: v.home.z }, v);
    Object.assign(v.beast.m, { sy: 0.82, sx: 1.1 });
    a.beast.still = v.beast.still = true;
    await clock.wait(T.counterStop);
    a.beast.still = v.beast.still = false;
    Object.assign(v.beast.m, { sx: 1, sy: 1 });
    return;
  }
  endSlow(show); // (the finisher's slow beat ends on the impact)
  v.hp = b.hp;
  vibe('hit');
  hud.hp(v.side, b.hp);
  numbers(show, v, at, b, 'hit');
  v.beast.paint('white');
  Object.assign(v.beast.m, { sy: JUICE.hit.sy, sx: JUICE.hit.sx });
  a.beast.still = v.beast.still = true;
  shake(show, 'hit');
  fx.blow(p.x, p.y, p.z, { dir, size: 0.8 * T.beast });
  if (!b.counter) fx.sparks(p.x, p.y, p.z, { ...JUICE.hit.spark, color: colourOf(el) }); // (a counter has its element's own hit below)
  if (b.counter) { fx.impact(el, { x: v.home.x, y: 0.2, z: v.home.z }, sizeOf(el)); snd(`skill_${el}_impact`); }
  landing(show, el, { x: v.home.x, y: p.y, z: v.home.z }, 'hit');
  snd('duel_hit');
  const first = b.counter && !state.gag;
  await clock.wait(holdMs(T, { first, final: state.final, rate: state.rate }));
  v.beast.paint(null);
  a.beast.still = v.beast.still = false;
  if (first) { Object.assign(v.beast.m, { sx: 1, sy: 1 }); await countered(show, a, v, state); } // (the joke starts from a plain body; else knocked / faint spring back from the squash)
}
/** The first blow of a counter element: the word, and the joke on the one hit. */
async function countered(show, a, v, state) {
  const { hud, stage, T } = show, el = a.card.el;
  state.gag = true;
  hud.say(t('duel.counter'), el, 1000); hud.flashOnce('#' + colourOf(el).getHexString(), 260, 0.42);
  snd('duel_counter'); stage.kick(0.14, 0.12);
  await Promise.all([back(show, a, T.back), (GAG[el] || GAG.tho)(show, v)]);
  v.beast.paint(null);
}

async function blow(show, a, v, b, state) {
  const { T } = show, dir = state.dir(a), r = state.rate;
  if (b.skill) { await skill(show, a, v, b, state); return; }
  const far = Math.hypot(v.home.x - a.home.x, v.home.z - a.home.z), gap = Math.min(far * 0.85, (a.beast.length + v.beast.length) * 0.54), contact = { x: v.home.x - dir.x * gap, z: v.home.z - dir.z * gap };
  await windUp(show, a, dir, T.wind / r);
  await lunge(show, a, contact, T.lunge / r);
  await hit(show, a, v, b, state);
  const rest = [back(show, a, T.back / r)];
  if (b.hp > 0) rest.push(knocked(show, v, dir, T.back * 1.15 / r)); else rest.push(faint(show, v, dir, T.faint));
  await Promise.all(rest);
}

/** A skill: its show (act.js), the blow landing in it; a Linh Thú's first of the fight with its painting and its name. */
async function skill(show, a, v, b, state) {
  const { hud, stage, T } = show, r = state.rate, was = v.hp;
  const land = share => {
    if (b.shield) { if (share >= 1) show.clang({ x: v.home.x, z: v.home.z }, v); return; }
    const p = mid(v), at = stage.toScreen(p.x, p.y, p.z), done = share >= 1;
    v.hp = done ? b.hp : Math.round(lerp(was, b.hp, share));
    hud.hp(v.side, v.hp);
    snd('duel_hit');
    if (done) {
      endSlow(show);
      numbers(show, v, at, b, 'skill');
      snd(`skill_${a.card.el}_impact`);
      landing(show, a.card.el, { x: v.home.x, y: p.y, z: v.home.z }, 'skill');
      snd(`duel_tail_${a.card.el}`);
      if (b.counter) snd('duel_crit');
    }
  };
  const first = !state.seen.has(a);
  state.seen.add(a);
  if (state.shouted !== a) hud.hush();
  if (Settings.get('quality') !== 'low') show.fx.ring(a.home.x, a.home.z, { color: colourOf(a.card.el), from: 0.3, to: 1.3 * T.beast, dur: 0.4 / r, y: 0.2, width: 0.3 }); // (the wind-up: the element's colour at the feet before the show's own)
  const act = { play: () => playSkill(show, a.card, { me: a, foe: v }, { rate: r, hit: land, rarity: a.card.rarity, bigTurn: !!(show.v3 && (show.v3.fin !== null || show.v3.mult >= 2)), first }) };
  await act.play();
  if (v.hp !== b.hp) land(1);
  if (b.counter && !b.shield && !state.gag) { await back(show, v, T.back * 0.6); await countered(show, a, v, state); }
  await Promise.all([back(show, a, T.back / r), b.hp > 0 ? back(show, v, T.back * 1.15 / r) : faint(show, v, state.dir(a), T.faint)]);
}

/** How much faster than ×1 a fight must go: all the shows of a turn within their ceiling (duel.show.caps.turn). */
function pace(show, ev) {
  const { T } = show, cards = [ev.a.card, ev.b.card], seen = new Set(matchOf(show).seen);
  let ms = 0;
  for (const b of ev.blows) {
    if (!b.skill) { ms += T.caps.blow; continue; }
    const id = entryOf(cards[b.by]).id;
    ms += lengthOf(cards[b.by]) * (seen.has(id) ? T.again : 1) + T.back;
    seen.add(id);
  }
  const rate = Math.min(FASTEST, Math.max(1, ms / Math.max(T.caps.blow, T.caps.turn - show.spent)));
  show.spent += ms / rate;
  show.budget.add(ms / rate);
  return rate;
}

/* ── A fight ────────────────────────────────────────────── */
export async function fight(show, ev) {
  const { stage, table, clock, hud, fx, T } = show;
  // the two beasts are made first: their real sizes set the ring and the camera's frame
  const made = [];
  for (const x of [ev.a, ev.b]) {
    if (made.length && !show.ready.has(x.card.id)) await clock.wait(1); // (two to build: one a frame)
    const b = show.beast(x.card.id, (show.tall ? 1.4 : 1.5) * T.beast);
    b.floor = STAND;
    made.push(b);
  }
  table.setRing((made[0].length + made[1].length) / T.beast);
  const sides = [ev.a, ev.b].map((x, i) => {
    const spot = table.ring[x.side], o = table.ring[1 - x.side];
    return { ...x, beast: made[i], home: { x: spot.x, z: spot.z }, face: facing((o.x - spot.x) * (show.tall ? 2.2 : 1), o.z - spot.z), obj: show.cardAt(x.side, x.slot, x.card), hp: x.hp };
  });
  show.sign(0); show.arena(sides.map(f => f.obj));
  show.duo = sides; show.fitFight(show.fightMargin);
  show.hands(false, 'fight', 560);
  const turnOver = f => f.obj.move(clock, { x: f.home.x, z: f.home.z, y: LIE, pitch: FLAT, flip: Math.PI, roll: 0, s: 1.1 }, 520, { arc: 0.9 });
  snd('whoosh');
  await Promise.all([stage.glide(clock, 'fight', 560), ...sides.map(turnOver)]);
  snd('duel_glow');
  for (const f of sides) { fx.ring(f.home.x, f.home.z, { color: colourOf(f.card.el), from: 0.4, to: 1.2, dur: 0.45, y: 0.2, width: 0.35 }); f.obj.set({ ...f.card, hpNow: f.hp }); }
  const nextFin = show.queue.slice(0, 4).find(e => e.e === 'finisher'); // (the capture that wins is coming: its blow is the slow one)
  if (nextFin && show.v3.fin === null) show.v3.fin = nextFin.side;
  const amb = ev.first === 'ambush', clinch = show.v3.clinch; // (card rules v3: the hunted card stays face down till it springs its ambush)
  await Promise.all(sides.filter(f => !(amb && f === sides[1])).map(f => f.obj.move(clock, { flip: 0 }, T.flip, { arc: 0.35, ease: E.back })));
  // both burst out, the hunted a little later
  for (const f of sides) if (f.card.shield) { f.hat = f.obj.hat || prop('ricecooker', stage.scene); f.obj.hat = null; }
  show.fighters = sides;
  const [a, v] = sides;
  if (clinch) { clinchNames(show, sides, nameOf); await clock.wait(gameData.duelStage.clinch.nameMs * 0.8); } // (the names first, over the two cards, the room dark)
  if (show.bumped) { // a bell called it: it comes running and bumps its head
    show.bumped = false;
    const d = { x: v.home.x - a.home.x, z: v.home.z - a.home.z };
    await Promise.all([burst(show, a, T.burst), burst(show, v, T.burst)]);
    v.beast.m.run = 6;
    const z0 = v.beast.m.z, x0 = v.beast.m.x;
    await clock.run(360, k => { v.beast.m.x = lerp(x0 + d.x * 0.9, x0 - d.x * 0.62, k); v.beast.m.z = lerp(z0 + d.z * 0.9, z0 - d.z * 0.62, k); v.beast.m.y = Math.abs(Math.sin(k * 12)) * 0.12; }, E.in);
    v.beast.m.run = 0;
    snd('bonk'); stage.kick(0.1, 0.06);
    const p = mid(a), s = stage.toScreen(p.x, p.y, p.z);
    hud.pop(s.x, s.y, t('duel.bump'), 'skill');
    fx.blow(p.x, p.y, p.z, { size: 1.1, big: true });
    await Promise.all([knocked(show, a, { x: -d.x / 2, z: -d.z / 2 }, 320), back(show, v, 320)]);
  } else await Promise.all([burst(show, a, T.burst), clock.wait(130).then(async () => { if (amb) await ambush(show, v); await burst(show, v, T.burst); })]);
  // (their health shows once they have landed: never over a leaping beast)
  for (const f of sides) { hud.fighter(f.side, nameOf(f.card.id), f.hp, f.card.hp, '#' + colourOf(f.card.el).getHexString()); }
  await Promise.all([roar(show, a, T.roar, true), clock.wait(T.roar * 0.5).then(() => roar(show, v, T.roar, true))]);
  const state = { gag: false, seen: new Set(), rate: pace(show, ev) * (clinch ? gameData.duelStage.clinch.paceMul : 1), dir: f => { const g = f === a ? v : a, dx = g.home.x - f.home.x, dz = g.home.z - f.home.z, d = Math.hypot(dx, dz) || 1; return { x: dx / d, z: dz / d }; } };
  for (let i = 0; i < ev.blows.length; i++) {
    const b = ev.blows[i], at = sides[b.by];
    if (replayBlow(i, ev.blows.length, show.finale).final) { clock.speedTo(show.finale.speed, 0); state.rate = 1; state.final = true; } // (a replay: only the deciding blow leaves the rush)
    const fin = show.v3.fin !== null && i === ev.blows.length - 1; // (the finishing blow: slow, hard, the camera drawn back)
    if (fin) { show.v3.slowed = true; const F = gameData.duelStage.finisher, plan = planNow(); beginSlow(show); state.rate = 1; show.stage.kick(F.shake * plan.shake, F.pull); vibe('finisher'); }
    await blow(show, at, sides[1 - b.by], b, state);
    if (fin) { endSlow(show); clock.speedTo(show.speed, 0); }
    await clock.wait(T.gap / state.rate);
  }
  clinchOver(show);
  const loser = sides[ev.loser], winner = sides[1 - ev.loser];
  if (ev.grit) { await grit(show, ev, sides, loser, winner); return; }
  if (!loser.beast.gone) await faint(show, loser, state.dir(winner), T.faint); // (out of blows: the weaker one gives up)
  hud.bars[loser.side].el.hidden = true;
  for (const f of sides) if (f.hat) { if (f === winner) f.obj.wear(f.hat); else f.hat.free(); f.hat = null; }
  show.after = { winner, loser };
  loser.obj.set({ ...loser.card, hpNow: 0 });
  await roar(show, winner, T.roar * 0.8, true);
}

/**
 * A well-fed Linh Thú is knocked out and does not fall (the engine's `grit`): it sags, finds its feet shaking, and both cards go back
 * to their places (no carry follows); the loser at the 1 health the data says, the winner at what the blows left it.
 */
async function grit(show, ev, sides, loser, winner) {
  const { clock, stage, hud, fx, table, T } = show, m = loser.beast.m, G = gameData.duel.grit, ms = T.grit;
  const left = ev.blows.filter(b => b.by === ev.loser).pop(), hp = new Map([[loser, G.hp], [winner, left ? left.hp : winner.hp]]);
  snd('kart_slide');
  show.dizzy(m.x, m.z);
  await clock.run(ms * 0.3, k => { m.roll = k * 0.9; m.sy = 1 - k * 0.3; m.y = 0; }, E.out);
  const s = stage.toScreen(m.x, 0.8, m.z);
  hud.pop(s.x, s.y, t('duel.grit'), 'heal');
  fx.sparks(m.x, 0.5, m.z, { count: 10, color: 0xffd23f, speed: 1.4, up: 2.4, glow: 0.7 });
  snd('kart_ding');
  await clock.run(ms * 0.3, k => { m.roll = 0.9 * (1 - k) + Math.sin(k * 40) * 0.08 * (1 - k); m.sy = 0.7 + 0.3 * E.back(k); m.y = E.hop(k) * 0.18; }, E.line);
  hud.hideBars();
  show.arena(null); hud.hush(); show.duo = null;
  for (const f of sides) { f.obj.set({ ...f.card, hpNow: hp.get(f) }); f.obj.move(clock, { ...table.slot(f.side, f.slot), pitch: FLAT, flip: 0, roll: 0, s: 1 }, T.carry * 0.9, { arc: 0.5 }); }
  stage.glide(clock, 'board', T.carry * 1.1);
  show.hands(true, null, T.carry * 1.1);
  await clock.wait(T.carry * 0.9);
  for (const f of sides) show.dropBeast(f.beast);
  show.sign(1);
}

/** The loser's card goes home with the winner, dragged along the table. */
export async function carry(show, ev) {
  const { clock, stage, hud, fx, T } = show, A = show.after;
  show.after = null;
  show.arena(null); hud.hush();
  if (!A) { hud.carry(ev.side, ev.count, show.cards.picture(ev.card.id)); return; }
  const { winner: w, loser: l } = A, m = w.beast.m;
  hud.hideBars();
  const dx = l.home.x - w.home.x, dz = l.home.z - w.home.z;
  m.run = 6; m.h = facing(dx, dz);
  await clock.run(240, k => { m.x = lerp(w.home.x, l.home.x - dx * 0.3, k); m.z = lerp(w.home.z, l.home.z - dz * 0.3, k); m.y = Math.abs(Math.sin(k * 9)) * 0.1; }, E.both);
  snd('pop');
  const x0 = m.x, z0 = m.z, plate = hud.plateAt(ev.side), goal = stage.groundAt('board', plate.x, plate.y), x1 = goal.x * 0.9, z1 = goal.z * 0.95, obj = l.obj, p = obj.p;
  m.h = facing(x1 - x0, z1 - z0);
  const tx = x1 - x0, tz = z1 - z0, d = Math.hypot(tx, tz), tail = { x: tx / d * 0.95, z: tz / d * 0.95 };
  // the winner's own card goes back to its place, with the health it has left
  feel(show, 'carry', ev.side);
  // mine, dragged off: it looks back at me and weeps
  const sob = ev.side === 1 ? show.beast(l.card.id, SOB) : null;
  if (sob) { sob.floor = LIE + 0.03; sob.m.s = 1; show.beasts.add(sob); }
  const slot = w.slot >= 0 ? show.table.slot(w.side, w.slot) : null;
  if (slot) { w.obj.set({ ...w.card, hpNow: w.hp, hp: w.card.hp }); show.after2 = w.obj; w.obj.move(clock, { ...slot, pitch: FLAT, flip: 0, roll: 0, s: 1 }, T.carry * 0.9, { arc: 0.5 }); }
  let puff = 0;
  show.duo = null;
  stage.glide(clock, 'board', T.carry * 1.1);
  show.hands(true, null, T.carry * 1.1);
  await clock.run(T.carry, k => {
    m.x = lerp(x0, x1, k); m.z = lerp(z0, z1, k); m.y = Math.abs(Math.sin(k * 26)) * 0.11; m.tilt = Math.sin(k * 26) * 0.05;
    p.x = lerp(p.x, m.x - tail.x, 0.35); p.z = lerp(p.z, m.z - tail.z, 0.35); p.y = LIE; p.roll = Math.sin(k * 20) * 0.25; p.s = lerp(1.1, 0.62, k);
    if (sob) Object.assign(sob.m, { x: p.x, z: p.z, h: facing(-tx, -tz) + Math.sin(k * 24) * 0.2, y: Math.abs(Math.sin(k * 26)) * 0.06, head: -0.2, sy: 0.92 + Math.sin(k * 40) * 0.04 });
    if (k > puff) {
      puff += 0.18;
      fx.puffs(p.x, p.z, { count: 3, spread: 0.5, base: 0.05 });
      if (sob) fx.sparks(p.x, LIE + sob.height * 0.8, p.z, { count: 6, color: 0x7fc8ff, speed: 0.9, up: 2.2, glow: 0.5, size: 0.7 });
    }
  }, E.both);
  if (sob) show.dropBeast(sob);
  show.dropBeast(w.beast);
  if (w.slot < 0) show.dropCard(w.obj);
  show.dropCard(obj);
  show.clearSlot(l.side, l.slot, obj);
  hud.carry(ev.side, ev.count, show.cards.picture(ev.card.id));
  snd('kart_ding');
  show.sign(1);
  await clock.wait(160);
}

/* ── Traps ──────────────────────────────────────────────── */
const TRAPS = {
  /** A step on the peel: across the whole table, off the edge, and back with stars. */
  async banana(show, c) {
    const { clock, fx, hud, stage } = show, b = c.beast, m = b.m, peel = prop('banana', stage.scene);
    const px = lerp(c.from.x, c.to.x, 0.6), pz = lerp(c.from.z, c.to.z, 0.6);
    snd('pop');
    await clock.run(260, k => { peel.position.set(lerp(c.to.x, px, k), 0.1 + E.hop(k) * 0.9, lerp(c.to.z, pz, k)); peel.rotation.y = k * 6; peel.scale.setScalar(1.5); }, E.line);
    m.run = 7;
    await clock.run(330, k => { m.x = lerp(c.from.x, px, k); m.z = lerp(c.from.z, pz, k); m.y = Math.abs(Math.sin(k * 12)) * 0.12; }, E.line);
    m.run = 12; snd('slip');
    const way = c.from.x > 0 ? -1 : 1, s = stage.toScreen(px, 0.8, pz);
    hud.pop(s.x, s.y, t('duel.slip'), 'skill');
    let puff = 0;
    await clock.run(900, k => {
      m.x = px + way * (Math.sin(k * 2.2) * 0.6 + k * 3.4); m.z = pz + Math.sin(k * 5) * 0.5; m.spin = k * TAU * 3; m.roll = Math.sin(k * 14) * 0.4; m.y = 0.05; m.tilt = 0.9;
      peel.position.x = m.x - way * 0.3; peel.position.z = m.z;
      if (k > puff) { puff += 0.12; fx.puffs(m.x, m.z, { count: 3, spread: 0.6, base: 0.05 }); }
    }, E.in);
    peel.free();
    snd('bonk'); stage.kick(0.14);
    const w = stage.size.w;
    hud.pop(way > 0 ? w - 70 : 70, s.y, t('duel.crash'), 'counter');
    const B = JUICE.banana;
    m.spin = 0; m.roll = 0; // (it hits the edge flat and wide, held, before it is back)
    await clock.run(B.stopMs, k => { m.sy = lerp(1, B.sy, E.out(Math.min(1, k * 4))); m.sx = lerp(1, B.sx, E.out(Math.min(1, k * 4))); }, E.line);
    Object.assign(m, { x: c.from.x, z: c.from.z, y: 0, spin: 0, roll: 0, tilt: 0, run: 0 });
    show.dizzy(c.from.x, c.from.z);
    await clock.run(420, k => { m.y = E.hop(k) * 0.7; m.roll = Math.sin(k * 12) * 0.2; m.s = 0.4 + 0.6 * E.back(k); m.sy = springBack(B.sy, k); m.sx = springBack(B.sx, k); }, E.line);
    Object.assign(m, { sy: 1, sx: 1 });
  },
  /** Bees: twice round the table, then swollen like a ball. */
  async bees(show, c) {
    const { clock, hud, stage } = show, m = c.beast.m, bees = swarm(12, stage.scene), lag = { x: c.to.x, z: c.to.z };
    snd('buzz');
    let tt = 0;
    await clock.run(320, k => { tt += 0.016; bees.place(lerp(c.to.x, c.from.x, k * 0.5), 0.6, lerp(c.to.z, c.from.z, k * 0.5), 0.3 + k * 0.3, tt, k); }, E.line);
    m.run = 11; call(c.card.id);
    const a0 = Math.atan2(c.from.z, c.from.x), rx = 1.5, rz = show.table.row * 0.8;
    let buzz = 0;
    await clock.run(1500, k => {
      const a = a0 + k * TAU * 1.75, r = Math.min(1, k * 5);
      const x = lerp(c.from.x, Math.cos(a) * rx, r), z = lerp(c.from.z, Math.sin(a) * rz, r);
      m.h = facing(x - m.x || 0.01, z - m.z); m.x = x; m.z = z; m.y = Math.abs(Math.sin(k * 60)) * 0.12;
      lag.x += (x - lag.x) * 0.16; lag.z += (z - lag.z) * 0.16; tt += 0.016;
      bees.place(lag.x, 0.75, lag.z, 0.45, tt, 1.15);
      if (k > buzz) { buzz += 0.3; snd('buzz'); }
    }, E.line);
    m.run = 0;
    c.beast.paint('red');
    snd('boing');
    const at = { x: m.x, z: m.z };
    await clock.run(520, k => { const u = E.spring(k); m.sx = 1 + 0.55 * u; m.sy = 1 + 0.25 * u; m.y = E.hop(k) * 0.3; bees.place(at.x, 1 + k * 2, at.z, 0.6 + k, tt, 1.15 * (1 - k)); }, E.line);
    bees.free();
    const s = stage.toScreen(m.x, 1, m.z), hurt = c.ev.fx.find(f => f.op === 'hurt');
    if (hurt) hud.pop(s.x, s.y, `-${hurt.was - hurt.hp}`, 'counter');
    c.told = true;
    snd('duel_hit');
    await clock.wait(380);
  },
  /** The bell: it rings over the whole table, and another animal comes running. */
  async bell(show, c) {
    const { clock, hud, fx, stage } = show, bell = prop('bell', stage.scene), x = c.to.x, z = c.to.z, s = stage.toScreen(x, 1, z);
    for (let i = 0; i < 3; i++) {
      if (i === 0) snd('duel_bell');
      fx.ring(x, z, { color: 0xffd23f, from: 0.4, to: 2.2, dur: 0.5, y: 0.2, width: 0.15 });
      if (i === 0) hud.pop(s.x, s.y, t('duel.ding'), 'skill');
      stage.kick(0.05);
      await clock.run(280, k => { bell.scale.setScalar(i ? 1.3 : 1.3 * E.back(k)); bell.position.set(x, 0.35, z); bell.rotation.z = Math.sin(k * TAU) * 0.5; c.beast.m.y = E.hop(k) * 0.5; }, E.line);
    }
    c.beast.m.y = 0;
    const guard = c.ev.guard !== null && c.ev.guard >= 0 ? show.cardAt(c.ev.side, c.ev.guard) : null;
    if (guard) { show.bumped = true; snd('pop'); await guard.move(clock, { y: 0.6, roll: 0.2 }, 160, { ease: E.out }); await guard.move(clock, { y: 0.05, roll: 0 }, 160, { ease: E.in }); }
    bell.free();
  },
};

export async function trap(show, ev) {
  const { clock, hud, stage, fx } = show;
  const trapCard = show.cardAt(ev.side, ev.slot, ev.card), hunter = show.cardAt(ev.foe.side, ev.foe.slot);
  const from = show.table.slot(ev.foe.side, ev.foe.slot), to = show.table.slot(ev.side, ev.slot), card = hunter.card;
  show.hands(false);
  const beast = show.beast(card.id, 1.25 * show.T.beast); beast.floor = 0.075;
  const f = { beast, card, home: from, face: facing(to.x - from.x, to.z - from.z) };
  await burst(show, f, 380);
  trapCard.set(ev.card);
  snd('duel_flip');
  await trapCard.move(clock, { flip: 0, y: 0.06 }, 300, { arc: 0.8, ease: E.back });
  hud.say(t('duel.trapped'), 'trap', 900); snd('hit_stun');
  fx.sparks(to.x, 0.4, to.z, { count: 10, color: 0xc08af0, glow: 0.7 });
  stage.kick(0.05);
  await clock.wait(480);
  const c = { ev, beast, card, from, to, hunter }, hurt = ev.fx.find(x => x.op === 'hurt' || x.op === 'reflect');
  await (TRAPS[ev.card.id] || TRAP_ACTS[ev.card.id] || (async () => { show.dizzy(from.x, from.z); await clock.wait(700); }))(show, c);
  if (hurt && !c.told) { const s = stage.toScreen(beast.m.x, 0.8, beast.m.z); hud.pop(s.x, s.y, `-${hurt.was - hurt.hp}`, 'counter'); }
  feel(show, 'trap', ev.side);
  // the trap is spent; the hunter goes back into its card, with what is left of its health
  fx.film('poof', to.x, 0.1, to.z, { scale: 0.7, lean: 0.8 }); snd('poof');
  trapCard.move(clock, { s: 0.02, y: 0.6, roll: 2 }, 240, { ease: E.in }).then(() => { show.dropCard(trapCard); show.clearSlot(ev.side, ev.slot, trapCard); });
  const m = beast.m, x0 = m.x, z0 = m.z, s0 = m.s;
  m.h = facing(from.x - x0 || 0.01, from.z - z0);
  await clock.run(320, k => { m.x = lerp(x0, from.x, k); m.z = lerp(z0, from.z, k); m.y = E.hop(k) * 0.5; m.s = s0 * (1 - k * 0.95); m.spin = k * TAU; }, E.line);
  show.dropBeast(beast);
  if (hurt) hunter.set({ ...hunter.card, hpNow: hurt.hp });
  if (!show.bumped) show.hands(true);
}

/* ── Baits ──────────────────────────────────────────────── */
const BAITS = {
  async carrot(show, b) {
    const { clock, hud, fx, stage } = show, { at, obj, ev } = b, c = prop('carrot', stage.scene);
    // (a face-down beast of the foe's is nobody the screen may know: the carrot is eaten by nobody it shows)
    const known = !!(obj.card && obj.card.id), beast = known ? show.beast(obj.card.id, 1.15 * show.T.beast) : null;
    if (beast) {
      beast.floor = 0.08;
      await burst(show, { beast, card: obj.card, home: at, face: -Math.PI / 2 }, 380);
    }
    c.position.set(at.x, 2.2, at.z + 0.75); c.scale.setScalar(1.2);
    await clock.run(220, k => { c.position.y = lerp(2.2, 0.35, k); c.rotation.z = k * 3; }, E.in);
    for (let i = 0; i < 3; i++) {
      snd('crunch');
      const s = stage.toScreen(at.x, 0.9, at.z + 0.6);
      if (i === 0) hud.pop(s.x, s.y, t('duel.munch'), 'heal');
      fx.sparks(at.x, 0.45, at.z + 0.6, { count: 6, color: 0xf0822a, speed: 1.6, up: 2 });
      await clock.run(200, k => { if (beast) { beast.m.tilt = -0.5 * E.hop(k); beast.m.sy = 1 - 0.12 * E.hop(k); } c.scale.setScalar(1.2 * (1 - (i + k) / 3) + 0.01); }, E.line);
    }
    c.free();
    const heal = ev.fx.find(x => x.op === 'heal'), s = stage.toScreen(at.x, 1, at.z);
    if (heal) { hud.pop(s.x, s.y, `+${heal.hp - heal.was}`, 'heal'); if (known) obj.set({ ...obj.card, hpNow: heal.hp }); }
    fx.film('heart-pickup', at.x, 0.3, at.z, { scale: 0.8, lean: 0.8 }); snd('success');
    if (beast) {
      await clock.run(360, k => { beast.m.y = E.hop(k) * 0.5; beast.m.s = k < 0.5 ? 1 : lerp(1, 0.05, (k - 0.5) * 2); }, E.line);
      show.dropBeast(beast);
    } else await clock.wait(360);
  },
  async spyglass(show, b) {
    const { clock, stage } = show, { at } = b, g = prop('spyglass', stage.scene);
    snd('duel_peek');
    g.rotation.z = -0.9;
    await clock.run(420, k => { g.position.set(lerp(at.x - 2.4, at.x - 0.5, k), lerp(1.9, 0.95, k), at.z + 0.2); g.scale.setScalar(1.15); }, E.out);
    b.prop = g;
    await clock.run(360, k => { g.position.x = at.x - 0.5 + Math.sin(k * TAU) * 0.25; }, E.line);
    show.after3 = g; // (the peek event that follows lifts the card, then puts the glass away)
  },
  async drum(show, b) {
    const { clock, hud, fx, stage } = show, { at, obj, ev } = b, g = prop('drum', stage.scene), boost = ev.fx.find(x => x.op === 'boost');
    g.position.set(at.x, 0.35, at.z);
    for (let i = 0; i < 3; i++) {
      snd('duel_drum'); stage.kick(0.06);
      fx.ring(at.x, at.z, { color: 0xff8a4a, from: 0.4, to: 1.7, dur: 0.4, y: 0.2, width: 0.25 });
      const s = stage.toScreen(at.x, 0.9, at.z);
      if (i === 0) hud.pop(s.x, s.y, t('duel.boom'), 'counter');
      await clock.run(240, k => { const u = E.hop(k); g.scale.set(0.95 + u * 0.3, 0.95 - u * 0.25, 0.95 + u * 0.3); obj.p.y = 0.04 + u * 0.22; }, E.line);
    }
    g.free();
    if (boost) { const s = stage.toScreen(at.x, 0.6, at.z); hud.pop(s.x, s.y, `×${boost.mult}`, 'skill'); }
    fx.sparks(at.x, 0.4, at.z, { count: 14, color: 0xff8a4a, glow: 0.8, up: 3 });
    await obj.move(clock, { s: 1.14, y: 0.12 }, 160); await obj.move(clock, { s: 1, y: 0.035 }, 160);
  },
};
export async function bait(show, ev, trick) {
  const { clock, stage, fx } = show, all = ev.on.slot < 0, at = show.table.slot(ev.on.side, all ? 1 : ev.on.slot), obj = all ? null : show.cardAt(ev.on.side, ev.on.slot); // (all: on the foe itself)
  // the bait's own card shows itself over the table, then bursts into the thing
  const front = stage.fromScreen('board', stage.size.w / 2, stage.size.h * 0.45, stage.views.board.d * 0.62);
  trick.set(ev.card);
  snd('duel_flip');
  await trick.move(clock, { x: front.x, y: front.y, z: front.z, pitch: -stage.views.board.pitch, flip: 0, roll: 0, s: 1.1 }, 380, { ease: E.out });
  await clock.wait(380);
  await trick.move(clock, { x: at.x, y: 0.5, z: at.z, s: 0.05 }, 220, { ease: E.in });
  show.dropCard(trick);
  fx.puffs(at.x, at.z, { count: 8, base: 0.2, spread: 0.7, color: 0xfff2d0 });
  if (obj || all) await (BAITS[ev.card.id] || BAIT_ACTS[ev.card.id] || (() => clock.wait(300)))(show, { ev, at, obj });
}

/* ── The people of the portraits (portrait.js) ──────────────────── */
/** What someone wears at the table: mine (`true`: my profile) or the foe's own saved look ({ worn, hair } of the match's `foe`; null: the character's own). */
function dressOf(who) {
  if (who === true) { const p = Profile.state; return p ? { worn: p.equipped, hair: p.hair && p.hair.worn } : null; }
  return who && (who.worn || who.hair) ? { worn: who.worn || null, hair: who.hair || null } : null;
}
/** The key a cast person is kept under. */
export const castKey = (id, dress) => `${id}${dress ? JSON.stringify(dressOf(dress === true ? true : dress)) : ''}`;
/** A person built from a character and what it wears (one function for every screen of the duel). */
export function makePerson(id, dress) {
  const c = Registry.characters.get(id) || [...Registry.characters.values()][0];
  const m = Object.assign(personModel({ ...c.look, whole: true }), { sp: { y: 0 }, heading: -Math.PI / 2, vel: 0, stride: 0, amp: 0, state: 'stand', act: null, posture: null, place: null, overlay: null, tempItem: null, carry: null, seat: null, groundY: 0, ph: 0, toolItem: null });
  const d = dress === true ? dressOf(true) : dress;
  if (d) { try { applyHair(m, d.hair); applyOutfit(m, outfitOf(d.worn)); } catch (e) { console.error(e); } }
  m._rigid = true;
  try { if (m.headG) rigidPerson(m); else splitHead(m); } catch (e) { console.error(e); } // (its head turns)
  const root = new THREE.Group(), o = { m, root, armUp: 0, t: 0, eyes: (m.anchors && m.anchors.headFront && m.anchors.headFront[1]) || 1.8, top: ((m.anchors && m.anchors.headFront && m.anchors.headFront[1]) || 1.8) + (m.hairLift || 0), x: 0, y: 0, z: 0, s: 0.82, tilt: 0 };
  root.add(m.g);
  // my own Phong cách (aura, wings, feet looks…) on the person of the end: one look set, one shared particle stage, in this scene
  const mine = dress === true ? Profile.state : null; // (only mine is known: the foe's Phong cách is not sent)
  if (mine && mine.flair && mine.flair.worn && Object.keys(mine.flair.worn).length) {
    try { o.stage = new Stage(root, 1.2); o.flair = new CharacterFlair(m, root, { scale: 1.2, stage: o.stage }); o.flair.wear(mine.flair.worn); } catch (e) { console.error(e); }
  }
  o.update = dt => {
    o.t += dt;
    PersonAI.pose(m, dt, o.t);
    if (o.armUp) for (let i = 0; i < 2; i++) { m.arms[i].rotation.z = lerp(m.arms[i].rotation.z, 2.7 + Math.sin(o.t * 12 + i) * 0.25, o.armUp); }
    root.position.set(o.x, o.y, o.z); root.scale.setScalar(o.s); root.rotation.z = o.tilt;
    if (o.flair && o.camera) { o.stage.update(dt, o.camera); o.flair.update(dt, o.t, o.camera, true); }
  };
  o.drop = () => { if (o.flair) { o.flair.dispose(); o.stage.dispose(); o.flair = null; } m.g.removeFromParent(); }; // (taken out of its root, its skin lets its texture go)
  return o;
}
