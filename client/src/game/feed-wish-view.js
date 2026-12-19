/**
 * Thú đòi món (client view; rules: shared/feed-play wishOf, numbers: game-data feedPlay.wish, pay:
 * rewards.feedAnimal.wish). Now and then a species asks for one of its favourite foods: the food's pixel icon (no box, a dark outline, a "!" badge) floats over the nearest animals of it (at most MAX, near me, not during a care moment
 * or a booth game). The animal menu's "Cho ăn" picks that food first when the bag has it (ui/animal-icons.js
 * wishedSlot). Fed the right food, the animal dances (hops and spins, confetti, "ĐÚNG MÓN!") and the server pays
 * the bonus once per wish.
 */
import { onFrame, whileFrame } from './frame-hooks.js';
import { canvasRect } from '../ui/canvas-rect.js';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { wishOf } from '@shared/feed-play';
import { getWorld, getEngine } from './state.js';
import { app } from './player.js';
import { worldNow } from './server-clock.js';
import { Games } from './games.js';
import { Sound } from '../audio/sound.js';
import { sfxText } from '../ui/sfx-text.js';
import { fxRing, fxSparks } from './fx.js';
import { Settings } from './settings.js';
import { SIM_SPEED } from './config.js';
import { pixelIcon } from '../ui/icons.js';
import { el } from '../ui/dom.js';

import { t as tt } from '../i18n.js';
const RANGE = 14, MAX = 3, NEAR = 6; // m
const layer = el('div', 'wishLayer');
layer.setAttribute('aria-hidden', 'true');
document.body.append(layer);
const bubbles = new Map(); // animal → element
const v3 = new THREE.Vector3();
let pickAt = 0, shown = [];

/** The wish of an animal's species now (or null). */
export const wishFor = species => wishOf(gameData, species, worldNow());

function bubbleOf(an, item) {
  let b = bubbles.get(an);
  if (!b) {
    b = el('div', 'wish-bubble');
    layer.append(b);
    bubbles.set(an, b);
  }
  if (b.dataset.item !== item) {
    b.dataset.item = item;
    b.replaceChildren(pixelIcon('item:' + item) || document.createTextNode('?'), el('b', null, '!'));
    b.title = tt('play.muonAn', { p0: (gameData.items[item] || {}).name || '' });
  }
  return b;
}
function drop(an) { const b = bubbles.get(an); if (b) b.remove(); bubbles.delete(an); }

/** Which animals ask now: the nearest of species with a wish, round me. */
function pick() {
  const world = getWorld(), me = app.player;
  if (!world || !me || !me.g) return [];
  const p = me.g.position, list = [];
  const cache = new Map();
  for (const an of world.animals) {
    if (an.isPet || an.isSpirit || an._chaosEntity || !an.g || !an.g.visible || !gameData.species[an.type]) continue;
    const d = Math.hypot(an.g.position.x - p.x, an.g.position.z - p.z);
    if (d > RANGE) continue;
    if (!cache.has(an.type)) cache.set(an.type, wishFor(an.type));
    const w = cache.get(an.type);
    if (w) list.push({ an, d, item: w.item });
  }
  // one bubble per species (its nearest animal), the nearest species first
  const seen = new Set();
  return list.sort((a, b) => a.d - b.d).filter(x => (seen.has(x.an.type) ? false : seen.add(x.an.type))).slice(0, MAX);
}

function frame() {
  const off = app.screen !== 'game' || app.paused || document.body.classList.contains('care-on') || Games.focus() || !getWorld();
  if (off) { for (const an of [...bubbles.keys()]) drop(an); shown = []; return; }
  const t = performance.now();
  if (t >= pickAt) {
    pickAt = t + 400;
    shown = pick();
    const keep = new Set(shown.map(x => x.an));
    for (const an of [...bubbles.keys()]) if (!keep.has(an)) drop(an);
  }
  const eng = getEngine();
  if (!eng || !eng.camera) return;
  const r = canvasRect(eng.renderer.domElement);
  for (const { an, item, d } of shown) {
    if (!an.g) continue;
    const b = bubbleOf(an, item);
    const p = an.g.position;
    v3.set(p.x, p.y + (an.r || 0.6) * 1.6 + 0.9, p.z).project(eng.camera);
    const sx = r.left + (v3.x + 1) / 2 * r.width, sy = r.top + (1 - v3.y) / 2 * r.height;
    // only over the open world: off screen, under the top bars or down by the thumb buttons it hides (never over the HUD)
    if (v3.z > 1 || sx < 28 || sx > innerWidth - 28 || sy < 150 || sy > innerHeight - 190) { b.hidden = true; continue; }
    b.hidden = false;
    b.style.opacity = d < NEAR ? '1' : '.85'; // full when I am close, a little lighter when far
    const bob = Settings.get('reduceMotion') ? 0 : Math.sin(t / 260 + p.x) * 3;
    b.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy + bob)}px) translate(-50%, -100%)`;
  }
}
onFrame('feedWish', frame);

/** The nearest shown animal of a species round me. */
function nearestOf(species) {
  const world = getWorld(), me = app.player;
  if (!world || !me) return null;
  let best = null, bd = Infinity;
  for (const an of world.animals) {
    if (an.type !== species || an.isPet || !an.g || !an.g.visible) continue;
    const d = Math.hypot(an.g.position.x - me.g.position.x, an.g.position.z - me.g.position.z);
    if (d < bd) { bd = d; best = an; }
  }
  return best;
}

/** The right food: the animal dances (three hops, a spin on each, confetti) then is happy. */
export function celebrateWish(species, wish, at = null) {
  const an = at && at.g ? at : nearestOf(species);
  drop(an);
  if (!an) return;
  sfxText(an, tt('play.dungMon'), 'sun', 2.6);
  Sound.play('fanfare');
  const calm = !!Settings.get('reduceMotion');
  const p = an.g.position;
  fxRing(p.x, p.z, { color: 0xffd23f, from: 0.4, to: 2.4, dur: 0.7 });
  if (calm) return;
  const h0 = an.heading || 0, hops = 3, hop = 0.42;
  const step = () => {
    if (!an.g) return false;
    if (!an._wishDance) { an._wishDance = { t0: performance.now() }; an.wishHold = true; }
    const k = (performance.now() - an._wishDance.t0) / 1000;
    const i = Math.floor(k / hop), f = (k % hop) / hop;
    if (i >= hops) {
      an.hopLift = 0; an.heading = h0; an.wishHold = null; an._wishDance = null; an.vel = 0;
      an.careQueue = [['happy', 4 * SIM_SPEED]]; an.timer = 0; an.state = 'care';
      return false;
    }
    an.hopLift = Math.sin(f * Math.PI) * 0.55;
    an.heading = h0 + (i + f) * Math.PI * 2 * (i % 2 ? -1 : 1);
    if (f < 0.08 && !an._wishDance['b' + i]) {
      an._wishDance['b' + i] = 1;
      fxSparks(p.x, p.y + 1.2, p.z, { count: 10, color: [0xffd23f, 0xe85a71, 0x7ed957][i % 3], speed: 2.4, up: 3 });
      Sound.play('pop', { gain: 0.5 });
    }
    return true;
  };
  setTimeout(() => whileFrame('wishDance', step), 120);
}
export function resetWishes() { for (const an of [...bubbles.keys()]) drop(an); shown = []; }
