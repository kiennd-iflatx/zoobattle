/**
 * Cho ăn: a short funny reaction after about one feed in four (rules: feed-react-rules.js, chance: game-data
 * feedPlay.react). Cosmetic only (≤ 1.5 s, never blocks input, never changes the pay): the animal leaps and
 * catches the food in the air, or the food bonks a neighbour on the head and it slaps me (the existing slap gag,
 * nothing moves), or two animals squabble over it.
 */
import { whileFrame } from './frame-hooks.js';
import gameData from '@shared/game-data';
import { getWorld } from './state.js';
import { app } from './player.js';
import { Sound } from '../audio/sound.js';
import { sfxText } from '../ui/sfx-text.js';
import { fxRing, fxSparks, fxStars } from './fx.js';
import { Comedy } from './comedy/index.js';
import { Settings } from './settings.js';
import { pickReaction, wordOf, hopAt } from './feed-react-rules.js';
import { feel } from '../ui/feeling-bubbles.js';

const NEAR = 5; // metres: a neighbour that can take part
const calm = () => !!Settings.get('reduceMotion');

function neighbourOf(an, world) {
  let best = null, bd = NEAR;
  for (const o of world.animals) {
    if (o === an || o.isPet || o._chaosEntity || !o.g || !o.g.visible) continue;
    const d = Math.hypot(o.g.position.x - an.g.position.x, o.g.position.z - an.g.position.z);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

/** Hop an animal for `sec` seconds (the AI keeps running; only its height is added). */
function hop(an, sec, n, h) {
  const t0 = performance.now();
  whileFrame('feedHop', () => {
    if (!an.g) return false;
    const k = (performance.now() - t0) / 1000 / sec;
    if (k >= 1) { if (an.hopLift) an.hopLift = 0; return false; }
    if (!an.wishHold) an.hopLift = hopAt(k, n, h);
    return true;
  });
}

function slapMe(v) {
  const me = app.player;
  if (!me || !v || !v.g) return;
  const still = { knock: 0, commit: false };
  const close = Math.hypot(v.g.position.x - me.g.position.x, v.g.position.z - me.g.position.z) < 1.8;
  if (close) Comedy.slap(v, me, still);
  else Comedy.play({ v: 1, kind: 'slap', victim: 'me', species: v.type }, { modelOf: () => me, opts: still });
}

let _forceNext = false;

/** @param {object} an  the animal just fed. @param {() => number} [rand] */
export function playFeedReaction(an, rand = Math.random) {
  const world = getWorld();
  if (!an || !an.g || !world || an.isPet) return null;
  const chance = _forceNext ? 1 : (gameData.feedPlay.react || {}).chance;
  _forceNext = false;
  const mate = neighbourOf(an, world);
  const kind = pickReaction(rand, chance, !!mate);
  if (!kind) return null;
  const i = Math.floor(rand() * 1000), p = an.g.position;
  const top = (an.r || 0.6) * 1.6;
  if (kind === 'leap') {
    hop(an, 0.7, 1, 0.55);
    setTimeout(() => {
      sfxText(an, wordOf('leap', i), 'leaf');
      feel(an, 'happy', 1600);
      Sound.at('pop', p.x, p.z);
      if (!calm()) { fxSparks(p.x, p.y + top, p.z, { count: 8, color: 0xffd23f, speed: 2.4, up: 2 }); fxRing(p.x, p.z, { color: 0x7ed957, from: 0.3, to: 1.6, dur: 0.5 }); }
    }, 300);
  } else if (kind === 'bonk') {
    setTimeout(() => {
      sfxText(mate, wordOf('bonk', i), 'roof');
      feel(mate, 'startled', 1600);
      Sound.at('bonk', mate.g.position.x, mate.g.position.z);
      if (!calm()) fxStars(mate, 1.2, (mate.r || 0.6) * 1.6 + 0.5);
      mate.heading = Math.atan2(-(app.player.g.position.z - mate.g.position.z), app.player.g.position.x - mate.g.position.x);
      setTimeout(() => slapMe(mate), 350);
    }, 350);
  } else {
    hop(an, 0.8, 2, 0.35); hop(mate, 0.8, 2, 0.35);
    setTimeout(() => {
      sfxText(an, wordOf('squabble', i), 'roof'); sfxText(mate, wordOf('squabble', i + 1), 'roof');
      feel(an, 'cross', 1600); feel(mate, 'cross', 1600);
      Sound.at('thud', p.x, p.z, { gain: 0.5 });
      if (!calm()) fxStars(mate, 0.9, (mate.r || 0.6) * 1.6 + 0.5);
    }, 250);
  }
  return kind;
}
