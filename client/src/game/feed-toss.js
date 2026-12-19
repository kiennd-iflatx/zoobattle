/**
 * Ném đồ ăn (game-data feedPlay.toss): feed from a distance, with one button, what Nana holds (homestead/carry.js: the crops
 * she picked: of those, what the animal likes). The throw is the same feed as a hand feed (MSG.ANIMAL_FEED + `item` + `toss` = the
 * landing point; the server pays it through profile.feed, judged first by server/src/feed-toss.js), so it never pays
 * more; the fun is how the animal takes it.
 *
 *   Button  ui/toss-button.js, at the foot of the thumb cluster (a tile after Space with a mouse, key R). Shown while
 *           the hand holds something (its face and count); grey while no animal is in reach (a pen's reach).
 *   Aim     auto (rules: feed-toss-rules.js pickTarget): an animal that likes what is in the hand first, in front of me,
 *           near. A quick tap throws at once. Hold = a dotted arc and a ring under the target; drag toward another
 *           animal (or point at it with the mouse while R is held) to switch; let go = throw; dragged back onto the
 *           button = cancel (Esc with the key).
 *   Landing a far animal that likes it runs over to the food on the ground and eats (outcome run); a near one is held
 *           still and looks up while the food flies. Then one reaction (pickOutcome): catch, bonk (off its head, caught
 *           on the rebound), squabble (a pen-mate jumps in), run, spit (a food it does not like: PHÌ!), refuse (the
 *           server said no: it turns its back, the food bounces off and goes back in the hand), ground (a miss). The
 *           pay pop / wish dance come at the moment it eats (multiplayer.js feedShown).
 * Others see my arm swing (act 'toss'); the flying food is drawn on my screen only. Cosmetic numbers stay here;
 * every rule worth testing is pure in feed-toss-rules.js.
 */
import { onFrame } from './frame-hooks.js';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { isFavoriteFood } from '@shared/feed-reward';
import { Network } from '../network.js';
import { Registry } from '../engine/registry.js';
import { kit } from '../engine/kit.js';
import { getWorld, getEngine } from './state.js';
import { app, Player } from './player.js';
import { Profile } from './profile-state.js';
import { Games } from './games.js';
import { Sound } from '../audio/sound.js';
import { sfxText } from '../ui/sfx-text.js';
import { fxPuffs, fxSparks, fxStars } from './fx.js';
import { Settings } from './settings.js';
import { ridingId } from '../home-doors.js'; // (loaded only when a feature is switched on)
import { wishFor, celebrateWish } from './feed-wish-view.js';
import { foodModel, handItemId } from './food-model.js';
import { Carry } from './homestead/carry.js';
import { heldFoods } from '@shared/homestead';
import { AnimalAI } from './ai.js';
import { canvasRect } from '../ui/canvas-rect.js';
import { syncToss, onTossGesture, tossButtonRect, nudgeToss } from '../ui/toss-button.js';
import { hopAt, wordOf } from './feed-react-rules.js';
import {
  penDist, chooseFood, pickTarget, pickByDirection, pickNearPointer, flySec, arcHeight, arcPoint, judgeLanding, pickOutcome, OUTCOME_SEC,
} from './feed-toss-rules.js';
import { t } from '../i18n.js';
import { UI } from '../ui/hud.js';
import * as Hooks from './feature-hooks.js';

const T = gameData.feedPlay.toss;
const INTERACT = gameData.ranges.interact;
const RUN_M = 3.5, RUN_BACK_M = 3; // m: a liked food thrown to an animal further than this lands on the ground and it runs to it, this far short of it
const WAIT_MS = 1200;  // landed before the server answered: hover at the mouth this long, then go on
const DRAG_PX = 14;    // a drag shorter than this keeps the auto target
const now = () => performance.now();
const calm = () => !!Settings.get('reduceMotion');
const touch = () => document.documentElement.classList.contains('hud-touch') || document.body.classList.contains('hud-touch');

// the throwing arm (others see the act); no dock entry: the button is ui/toss-button.js
Registry.defineArmPose('toss', t0 => (t0 < 0.16 ? -1.7 : 2.6 - Math.min(1, (t0 - 0.16) * 4) * 1.3));
Registry.defineAction({ id: 'toss_food', label: t('play.tossBtn'), act: 'toss', duration: 0.5, overlay: true, whileSitting: true, available: () => true });

/* ── Candidates ── */
let list = [], auto = null, scanAt = 0;
let aim = null;   // { pick, moved, key }
let shots = [];   // throws in the air or reacting
let mouse = { x: -1e4, y: -1e4 };

function usable() {
  const me = app.player;
  return app.screen === 'game' && !app.paused && !app.fpv && !app.scope && Profile.online && !!(me && me.g) && !Games.playing()
    && !document.body.classList.contains('care-on') && !ridingId(me);
}

function scan() {
  list = [];
  const world = getWorld(), me = app.player;
  if (!world || !me || !me.g) return;
  const p = me.g.position, near = nearM(), fence = nearFenceM();
  for (const an of world.animals) {
    if (an.isPet || an._chaosEntity || !an.g || !an.g.visible || !gameData.species[an.type]) continue;
    const x = an.g.position.x, z = an.g.position.z, d = Math.hypot(x - p.x, z - p.z);
    const penD = penDist(an.sp, p.x, p.z);
    if (d > T.range || penD > INTERACT || (d > near && penD > fence)) continue; // near it, or at its pen's fence
    const food = foodFor(an.type);
    list.push({ an, x, z, penD, species: an.type, item: food.item, count: food.count, wish: food.asking, has: food.count > 0 });
  }
}
/** The food shown and thrown for a species: what it asks for when she has it, else one it likes (feed-toss-rules chooseFood). */
function foodFor(species) {
  const w = wishFor(species), fav = (gameData.species[species].favorite || []).filter(id => heldFoods().includes(id));
  return chooseFood({ bag: Carry.entries(), likes: id => likes(species, id), wished: w && w.item, fallback: fav[0] || 'apple' });
}
const BTN_M = 6, BTN_KEEP_M = 1.5, BTN_FENCE_M = 1.5; // m: the button shows within BTN_M of an animal or BTN_FENCE_M of its fence, held BTN_KEEP_M / 0.5 m further
const nearM = () => BTN_M + (shownBtn ? BTN_KEEP_M : 0), nearFenceM = () => BTN_FENCE_M + (shownBtn ? 0.5 : 0);
let shownBtn = false;
/** Does the species love this food (its own favourite, or a food every animal loves)? The same test the server pays by (shared/feed-reward). */
const likes = (species, item) => isFavoriteFood(gameData, item, species);
const foodOf = item => ((gameData.items[item] || {}).name || '').toLowerCase();
const meAt = () => { const a = app.player; return { x: a.g.position.x, z: a.g.position.z, heading: a.heading || 0 }; };

/* ── Screen ── */
const v3 = new THREE.Vector3();
function screenOf(x, y, z) {
  const eng = getEngine();
  if (!eng || !eng.camera) return null;
  v3.set(x, y, z).project(eng.camera);
  if (v3.z > 1) return null;
  const r = canvasRect(eng.renderer.domElement);
  return { sx: r.left + (v3.x + 1) / 2 * r.width, sy: r.top + (1 - v3.y) / 2 * r.height };
}
function onScreen() {
  const out = [];
  for (const c of list) {
    const s = c.an.g && screenOf(c.an.g.position.x, c.an.g.position.y + 0.6, c.an.g.position.z);
    if (s) out.push(Object.assign(c, s));
  }
  return out;
}

/* ── Aim preview: one ring and a row of dots, built once (one geometry, one material) ── */
const DOTS = 11;
let aimG = null, ring = null, dots = null, dotMat = null;
function aimParts() {
  if (aimG) return aimG;
  aimG = new THREE.Group();
  const rg = new THREE.RingGeometry(0.55, 0.8, 24); rg.rotateX(-Math.PI / 2);
  ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  ring.renderOrder = 2;
  const dg = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  dotMat = kit.toonMat({ color: 0xffd23f });
  dots = [];
  for (let i = 0; i < DOTS; i++) { const m = new THREE.Mesh(dg, dotMat); dots.push(m); aimG.add(m); }
  aimG.add(ring);
  return aimG;
}
function hideAim() { if (aimG) aimG.visible = false; }
const headTop = an => (an.r || 0.6) * 1.6;
const mouthOf = an => ({ x: an.g.position.x, y: an.g.position.y + headTop(an) * 0.85 + 0.15, z: an.g.position.z });
const handOf = me => ({ x: me.g.position.x, y: me.g.position.y + 1.4, z: me.g.position.z });

function drawAim(c, tm) {
  const world = getWorld(), me = app.player;
  if (!c || !c.an.g || !world) return hideAim();
  const g = aimParts();
  if (g.parent !== world.dynamicRoot) world.dynamicRoot.add(g);
  g.visible = true;
  const an = c.an, col = c.wish ? 0x7ed957 : 0xffd23f;
  ring.material.color.setHex(col);
  ring.position.set(an.g.position.x, (an.sp && typeof an.sp.y === 'number' ? an.sp.y : an.g.position.y) + 0.18, an.g.position.z);
  ring.scale.setScalar(Math.max(0.7, (an.r || 0.6) * 1.4) * (1 + Math.sin(tm / 110) * 0.07));
  const a = handOf(me), b = mouthOf(an), h = arcHeight(Math.hypot(b.x - a.x, b.z - a.z));
  const crawl = (tm / 700) % 1; // the dots creep toward the animal
  for (let i = 0; i < DOTS; i++) {
    const k = (i + crawl) / DOTS, q = arcPoint(a, b, k, h);
    dots[i].position.set(q.x, q.y, q.z);
    dots[i].scale.setScalar(0.7 + 0.5 * Math.sin(Math.min(1, k) * Math.PI)); // bigger at the top of the arc
  }
  dotMat.color.setHex(col);
  // I face the one I aim at
  me.heading = Math.atan2(-(an.g.position.z - me.g.position.z), an.g.position.x - me.g.position.x);
}

/* ── Throws in the air: mine (s.mine, paid by the server) and the ones others threw near me (FEED_TOSS, shown only) ── */
const SEE_M = 32, NEAR_M = 14, MAX_SEEN = 3; // others' throws: seen within SEE_M, heard/worded within NEAR_M, at most MAX_SEEN at once
let deps = { model: () => null };
/** multiplayer.js: agentId → person model. */
export function setTossDeps(d) { deps = { ...deps, ...d }; }
const mineShot = () => shots.find(s => s.mine) || null;
const groundOf = (an, y) => (an && an.sp && typeof an.sp.y === 'number' ? an.sp.y : y);

/** Start a throw from `who`'s hand to `an` (or to the landing point when no animal of mine stands there). `o.run`: it lands on the ground and the animal runs to it. */
function launch(o) {
  const world = getWorld(), who = o.who, an = o.an;
  const from = handOf(who);
  const to = o.run ? { x: o.land.x, y: groundOf(an, an.g.position.y) + 0.15, z: o.land.z } : an ? mouthOf(an) : { x: o.land.x, y: who.g.position.y + 0.3, z: o.land.z };
  if (an && !o.run) {
    // the animal stops and looks up at the food coming
    an.wishHold = true; an.vel = 0;
    an.heading = Math.atan2(-(who.g.position.z - an.g.position.z), who.g.position.x - an.g.position.x);
  }
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  const food = foodModel(o.item);
  food.position.set(from.x, from.y, from.z);
  world.dynamicRoot.add(food);
  const s = { ...o, from, to, h: arcHeight(d), dur: flySec(d, T) * 1000, t0: now(), phase: 'fly', show: null, food, hops: [], beats: new Set(),
    seed: Math.floor(Math.random() * 1000), back0: { x: who.g.position.x, z: who.g.position.z } };
  shots.push(s);
  return s;
}

/** Where food thrown to a far animal that likes it lands: short of it, towards me, inside its pen. */
function runLanding(an, p, d) {
  const a = an.g.position, back = Math.min(RUN_BACK_M, d * 0.6), sp = an.sp;
  const x = a.x + (p.x - a.x) / d * back, z = a.z + (p.z - a.z) / d * back;
  return sp ? { x: Math.min(sp.x2 - 0.4, Math.max(sp.x1 + 0.4, x)), z: Math.min(sp.z2 - 0.4, Math.max(sp.z1 + 0.4, z)) } : { x, z };
}

function throwAt(c) {
  const me = app.player;
  if (!c || !c.an.g || mineShot() || !usable() || c.count < 1 || !Carry.take(c.item)) return nudgeToss(); // only what it likes goes
  const item = c.item, an = c.an, p = me.g.position, d = Math.hypot(an.g.position.x - p.x, an.g.position.z - p.z);
  const run = likes(c.species, item) && d > RUN_M;
  const land = run ? runLanding(an, p, d) : { x: an.g.position.x, z: an.g.position.z };
  Network.send(MSG.ANIMAL_FEED, { species: c.species, free: true, item, ...(an.isSpirit ? { yard: true } : {}), toss: { x: Math.round(land.x * 100) / 100, z: Math.round(land.z * 100) / 100 } });
  me.heading = Math.atan2(-(land.z - p.z), land.x - p.x);
  const def = Registry.actions.get('toss_food');
  if (def) Player.startAction(me, def);
  Sound.play('whoosh');
  launch({ mine: true, who: me, an, species: c.species, item, land, run, result: undefined, quiet: false });
}

/** A tap or R on the button: throw; with nothing to throw it leads to where food comes from (Sở Thú: the food stall panel right here, every food a zoo animal likes is on its shelf; at home: the garden, as a Linh Thú's "Cho ăn" does). */
function tapToss(c) {
  if (c && c.count < 1 && usable()) {
    const at = Hooks.call('stall.open', false, c.species);
    if (at === true) return;
    if (Hooks.call('home.food', false, c.item)) return; // (where that very food is got: its plot, the nest, the cow, or the wait)
    UI.toast(t('pen.feedNone'), 5200); Hooks.call('home.go', null, 'garden');
    return;
  }
  throwAt(c);
}

Network.on('onFeedToss', d => tossSeen(d));

/** Throws what `an` likes at it, when it is in reach (the newcomer's scenario). @returns whether it flies */
export function tossTo(an) {
  scan();
  throwAt(list.find(c => c.an === an));
  return !!mineShot();
}

/** Someone near threw food into a pen (MSG.FEED_TOSS): the same arc and a reaction on my screen, nothing paid. */
export function tossSeen(d) {
  if (!d || typeof d.s !== 'string' || !gameData.species[d.s] || !Number.isFinite(d.x) || !Number.isFinite(d.z)) return;
  const me = app.player, who = deps.model(d.a), world = getWorld();
  if (app.screen !== 'game' || !me || !me.g || !who || !who.g || who === me || !world) return;
  const dm = Math.hypot(who.g.position.x - me.g.position.x, who.g.position.z - me.g.position.z);
  // crowd rule: far ones and more than MAX_SEEN at once are skipped (the arm swing still shows)
  if (dm > SEE_M || shots.filter(s => !s.mine).length >= MAX_SEEN) return;
  // animals are simulated on each screen: the one of that species nearest the landing takes it here
  let an = null, bd = 4;
  for (const o of world.animals) {
    if (o.type !== d.s || o.isPet || !o.g || !o.g.visible || o.wishHold) continue;
    const dd = Math.hypot(o.g.position.x - d.x, o.g.position.z - d.z);
    if (dd < bd) { bd = dd; an = o; }
  }
  const item = gameData.items[d.i] && gameData.items[d.i].food ? d.i : 'apple';
  if (dm <= NEAR_M) Sound.play('whoosh', { gain: 0.5 });
  launch({ mine: false, who, an, species: d.s, item, land: { x: d.x, z: d.z }, result: { favorite: !!d.f, wish: !!d.w }, quiet: dm > NEAR_M });
}

/** The server accepted the feed of my throw in the air: show it when the food lands (multiplayer.js 'feed'). */
export function tossFed(r, show) {
  const s = mineShot();
  if (!s || s.species !== r.species || s.result !== undefined) return false;
  s.result = r; s.show = show;
  return true;
}
/** The server refused a feed: if it was my throw, the food bounces back and goes into the hand again. */
export function tossRefused() {
  const s = mineShot();
  if (!s || s.result !== undefined) return;
  s.result = null;
  Carry.resync(); // the server said no: its numbers
}

function hop(s, an, sec, n, h) { if (an && an.g) s.hops.push({ an, t0: now(), sec, n, h }); }
const beat = (s, id) => (s.beats.has(id) ? false : (s.beats.add(id), true));
// others' far throws: no words, sounds or particles (only the food and the animal)
const fx = s => !calm() && !s.quiet;
const snd = (s, name, opts) => { if (!s.quiet) Sound.play(name, opts); };
const say = (s, model, text, tone) => { if (!s.quiet && model && model.g) sfxText(model, text, tone); };

/** A neighbour in the same pen that can jump in. */
function mateOf(an) {
  const world = getWorld();
  let best = null, bd = 3.5;
  for (const o of world.animals) {
    if (o === an || o.sp !== an.sp || o.isPet || !o.g || !o.g.visible || o.wishHold) continue;
    const d = Math.hypot(o.g.position.x - an.g.position.x, o.g.position.z - an.g.position.z);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

function land(s) {
  const an = s.an;
  s.phase = 'react'; s.t1 = now();
  if (!an) { s.outcome = 'ground'; return; }
  const r = s.result && typeof s.result === 'object' ? s.result : null; // 'late': no word from the server in time
  const it = gameData.items[s.item] || {};
  const fav = r ? !!r.favorite : (!!it.universalFavorite || (gameData.species[s.species].favorite || []).includes(s.item));
  s.mate = s.result !== null && fav && !(r && r.wish) ? mateOf(an) : null;
  // someone else's throw flies to my animal's mouth (it stands where mine does on their screen): always a hit
  const hit = !s.mine || s.run || judgeLanding(s.land, { x: an.g.position.x, z: an.g.position.z, r: an.r }) === 'hit';
  s.outcome = pickOutcome({ hit, refused: s.result === null, favorite: fav, wish: !!(r && r.wish), neighbour: !!s.mate, run: !!s.run }, Math.random, T);
  if (s.mate) s.mate.wishHold = true;
}

const eat = s => {
  if (s.show) { const f = s.show; s.show = null; f(s.an); }
  // someone else's throw of the food the animal asks for: the dance on my screen too (near only)
  else if (!s.mine && s.result && s.result.wish && !s.quiet && s.an && beat(s, 'dance')) celebrateWish(s.species, null, s.an);
};
const snap = (s, word) => {
  const an = s.an, p = an.g.position;
  s.food.visible = false;
  say(s, an, word, 'leaf');
  snd(s, 'pop');
  if (fx(s)) fxSparks(p.x, p.y + headTop(an), p.z, { count: 7, color: 0xffd23f, speed: 2.2, up: 2 });
  eat(s);
};
/** Where the thrower stands (the reactions turn to or from them). */
const throwerAt = s => (s.who && s.who.g ? s.who.g.position : s.back0);

function react(s, u) {
  const an = s.an, f = s.food;
  if (!an) { // nobody of mine stands there: the food thuds down and is gone
    if (beat(s, 'thud')) { f.position.set(s.land.x, s.to.y - 0.2, s.land.z); snd(s, 'thud', { gain: 0.4 }); if (fx(s)) fxPuffs(s.land.x, s.land.z, { count: 5, base: s.to.y - 0.3 }); }
    if (u >= 0.5 && beat(s, 'gone')) f.visible = false;
    return;
  }
  const p = an.g.position, top = headTop(an);
  const word = k => wordOf(k, s.seed);
  switch (s.outcome) {
    case 'catch':
      if (beat(s, 'snap')) { hop(s, an, 0.45, 1, 0.5); snap(s, word('leap')); }
      break;
    case 'bonk':
      if (beat(s, 'bonk')) {
        say(s, an, t('play.cop'), 'roof'); snd(s, 'bonk');
        if (fx(s)) fxStars(an, 0.9, top + 0.5);
      }
      if (u < 0.55) { // up off its head and back down
        const k = u / 0.55, y = p.y + top + 0.2 + Math.sin(k * Math.PI) * 1.2;
        f.position.set(p.x, y, p.z); f.rotation.z += 0.3 * spinK;
      } else if (beat(s, 'snap')) { hop(s, an, 0.4, 1, 0.45); snap(s, word('leap')); }
      break;
    case 'squabble': {
      const m = s.mate;
      if (beat(s, 'fight')) {
        hop(s, an, 0.8, 2, 0.35); hop(s, m, 0.8, 2, 0.35);
        if (m && m.g) { m.heading = Math.atan2(-(p.z - m.g.position.z), p.x - m.g.position.x); say(s, m, t('play.cuaTao'), 'roof'); }
        say(s, an, t('play.gru'), 'roof');
        snd(s, 'thud', { gain: 0.5 });
        if (fx(s) && m && m.g) fxPuffs((p.x + m.g.position.x) / 2, (p.z + m.g.position.z) / 2, { count: 8, spread: 0.8, base: p.y });
      }
      if (u < 0.8) f.position.set(p.x + Math.sin(u * 40) * 0.12, p.y + top + 0.35, p.z); // jostled between them
      else if (beat(s, 'snap')) { snap(s, word('leap')); if (m && m.g && fx(s)) fxStars(m, 0.7, headTop(m) + 0.5); }
      break;
    }
    case 'run': // it trots over to the food on the ground and eats it
      if (beat(s, 'go')) { an.wishHold = null; AnimalAI.runTo(an, s.land.x, s.land.z, 3); }
      if ((Math.hypot(p.x - s.land.x, p.z - s.land.z) < 0.9 || u > 1.9) && beat(s, 'snap')) { hop(s, an, 0.45, 1, 0.5); snap(s, word('leap')); }
      break;
    case 'spit': {
      if (beat(s, 'chomp')) { f.visible = false; snd(s, 'crunch', { gain: 0.6 }); eat(s); hop(s, an, 0.45, 3, 0.08); }
      if (u >= 0.5) {
        if (beat(s, 'spit')) {
          say(s, an, t('play.tossPhi'), 'leaf'); snd(s, 'yuck');
          f.visible = true;
          const w = throwerAt(s), dx = p.x - w.x, dz = p.z - w.z, n = Math.hypot(dx, dz) || 1;
          s.spit = { a: mouthOf(an), b: { x: p.x + dx / n * 1.8, y: groundOf(an, p.y) + 0.1, z: p.z + dz / n * 1.8 } };
          if (fx(s)) fxPuffs(s.spit.a.x, s.spit.a.z, { count: 5, base: s.spit.a.y - 0.3, color: 0x9ccf6a, spread: 0.3 });
        }
        const k = Math.min(1, (u - 0.5) / 0.4), q = arcPoint(s.spit.a, s.spit.b, k, 0.6);
        f.position.set(q.x, q.y, q.z); f.rotation.x += 0.35 * spinK;
        if (k >= 1 && beat(s, 'gone')) { f.visible = false; if (fx(s)) fxPuffs(s.spit.b.x, s.spit.b.z, { count: 5, base: s.spit.b.y }); }
      }
      break;
    }
    case 'refuse': {
      if (beat(s, 'turn')) {
        const w = throwerAt(s);
        an.heading = Math.atan2(-(p.z - w.z), p.x - w.x); // its back to the thrower
        say(s, an, t('play.tossHu'), 'roof'); snd(s, 'boing');
        const dx = w.x - p.x, dz = w.z - p.z, n = Math.hypot(dx, dz) || 1;
        s.back = { a: mouthOf(an), b: { x: p.x + dx / n * 1.4, y: groundOf(an, p.y) + 0.1, z: p.z + dz / n * 1.4 } };
      }
      const k = Math.min(1, u / 0.5), q = arcPoint(s.back.a, s.back.b, k, 0.7);
      f.position.set(q.x, q.y, q.z); f.rotation.z -= 0.3;
      if (u >= 0.75 && beat(s, 'gone')) { f.visible = false; if (fx(s)) fxPuffs(s.back.b.x, s.back.b.z, { count: 6, base: s.back.b.y }); }
      break;
    }
    default: { // ground: it was taken away mid-flight; the food thuds down, then it is eaten
      if (beat(s, 'thud')) {
        const y = groundOf(an, p.y) + 0.1;
        f.position.set(s.land.x, y, s.land.z);
        say(s, an, t('play.tossBich'), 'sun'); snd(s, 'thud', { gain: 0.5 });
        if (fx(s)) fxPuffs(s.land.x, s.land.z, { count: 6, base: y });
      }
      if (u >= 0.6 && beat(s, 'eat')) { f.visible = false; snd(s, 'pop'); eat(s); }
    }
  }
}

function finish(s) {
  const i = shots.indexOf(s);
  if (i < 0) return;
  shots.splice(i, 1);
  if (s.food.parent) s.food.parent.remove(s.food);
  for (const a of [s.an, s.mate]) {
    if (!a) continue;
    if (!a._wishDance) { a.wishHold = null; a.hopLift = 0; }
  }
  if (s.show) eat(s); // never lose the pay pop
}

function shotFrame(s, tm) {
  const an = s.an;
  if ((an && !an.g) || !getWorld()) return finish(s);
  // hops (the AI is held, so only the height is ours)
  s.hops = s.hops.filter(h => {
    const k = (tm - h.t0) / 1000 / h.sec;
    if (k >= 1) { if (!h.an._wishDance) h.an.hopLift = 0; return false; }
    if (!h.an._wishDance) h.an.hopLift = hopAt(k, h.n, h.h);
    return true;
  });
  if (s.phase === 'fly') {
    const k = Math.min(1, (tm - s.t0) / s.dur);
    const q = arcPoint(s.from, an && !s.run ? mouthOf(an) : s.to, k, s.h);
    s.food.position.set(q.x, q.y, q.z);
    s.food.rotation.x += 0.25 * spinK; s.food.rotation.z += 0.18 * spinK;
    if (k >= 1) {
      // landed: wait a moment for the server's word if it has not come (my throw only)
      if (s.result === undefined && tm - s.t0 - s.dur < WAIT_MS) { s.food.position.y += Math.sin(tm / 60) * 0.05; return; }
      if (s.result === undefined) s.result = 'late';
      land(s);
    }
    return;
  }
  const u = (tm - s.t1) / 1000;
  react(s, u);
  if (u >= OUTCOME_SEC[s.outcome]) finish(s);
}

/* ── Gestures ── */
function beginAim(key) {
  if (aim || !usable() || !list.length) return false;
  if (!list.some(c => c.count > 0)) { tapToss(auto || list[0]); return false; } // nothing in the bag that animal likes: lead to where food comes from
  aim = { pick: null, moved: 0, key };
  return true;
}
function endAim() { aim = null; hideAim(); }

onTossGesture({
  down() { beginAim(false); },
  move(dx, dy) {
    if (!aim) return;
    const len = Math.hypot(dx, dy);
    aim.moved = Math.max(aim.moved, len);
    if (len < DRAG_PX) { aim.pick = null; return; }
    const me = app.player, o = me && screenOf(me.g.position.x, me.g.position.y + 0.6, me.g.position.z);
    if (o) aim.pick = pickByDirection(onScreen(), o, dx, dy) || aim.pick;
  },
  up(dx, dy) {
    if (!aim) return;
    const r = tossButtonRect();
    const back = aim.moved > DRAG_PX * 2 && Math.hypot(dx, dy) < (r ? Math.min(r.width, r.height) / 2 : 12);
    const c = aim.pick || auto;
    endAim();
    if (!back) tapToss(c);
  },
  cancel() { endAim(); },
});

const typing = e => e.target && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
window.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse = { x: e.clientX, y: e.clientY }; } }, { passive: true });
window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && aim && aim.key) { endAim(); return; }
  if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e) || Games.holdsKeys()) return;
  if (beginAim(true)) e.preventDefault();
});
window.addEventListener('keyup', e => {
  if (e.code !== 'KeyR' || !aim || !aim.key) return;
  const c = aim.pick || auto;
  endAim();
  tapToss(c);
});
window.addEventListener('blur', () => { if (aim) endAim(); });

/* ── Every frame ── */
let spinK = 1; // this frame's spin step against a 60 fps frame (spins below were tuned per 60 fps frame)
function frame(dt) {
  spinK = Math.min(dt || 1 / 60, 0.05) * 60;
  const tm = now();
  for (const s of [...shots]) shotFrame(s, tm);
  const me = app.player;
  if (!usable()) { if (aim) endAim(); list = []; auto = null; shownBtn = false; syncToss(null); if (me) me.handItem = null; return; }
  if (tm >= scanAt) { scanAt = tm + 200; scan(); auto = pickTarget(list, meAt(), T, INTERACT); }
  if (aim && aim.key) {
    const p = pickNearPointer(onScreen(), mouse.x, mouse.y);
    aim.pick = p || null;
  }
  const c = aim ? (aim.pick || auto) : auto;
  shownBtn = !!c;
  if (!c) { if (aim) endAim(); syncToss(null); if (me) me.handItem = null; return; } // away from animals: no button, empty hands
  syncToss({ item: c.item, count: c.count, food: foodOf(c.item), species: (gameData.species[c.species].name || '').toLowerCase(), aiming: !!aim }, touch());
  if (me) me.handItem = c.count > 0 ? handItemId(c.item) : null; // the food she would throw is in her hand
  if (aim) drawAim(c, tm); else hideAim();
}
onFrame('feedToss', frame);

/** A room change: drop the throw in the air and what I knew. */
export function resetToss() {
  for (const s of [...shots]) { s.show = null; finish(s); }
  endAim(); list = []; auto = null;
  if (aimG && aimG.parent) aimG.parent.remove(aimG);
}
