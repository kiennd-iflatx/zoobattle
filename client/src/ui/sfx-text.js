/**
 * Comic sound-effect words ("VÚT!", "ẦM!", "ÙM!") over a model in the world, like a comic panel:
 * a short bold word with a dark wooden outline that pops, tilts, rises a little and fades (~0.8 s).
 * Used by the race (skills, splashes, bumps, the finish); any feature may use it for a short,
 * loud moment. One word per model at a time (a new one replaces the old).
 *
 * DOM, not 3D text (art style: bubbles over heads are DOM layers). The animation is CSS
 * (styles/features/world-fx.css `.sfxText`); here we only put each word over its model every frame.
 */
import * as THREE from 'three';
import { getEngine } from '../game/state.js';
import { setIconText } from './icons.js';
import { nameTagTop } from './tag-anchor.js';
import { formatGain } from './big-number.js';
import { coinBurst } from '../game/coin-burst.js';
import { bigWordRects, keepOut } from './big-word.js';
import { nearBudget } from './notice-rules.js';

const LIFE_MS = 850;
const WORDS_MAX = 8;       // comic words alive at once, all models together
const POP_LIFE_MS = 1800;  // a reward pop stays a little longer: it is read, not just seen
const POP_MERGE_MS = 450;  // rewards this close together (a hit and its bonus) add up in one pop
const POP_READ_MS = 2400;  // a pop that says why ("Ghé chuồng mới") stays long enough to read it
const POP_OVER_TAG_PX = 30; // a pop starts over the name tag (its bottom edge is nameTagTop), never on it
const POP_GAP_PX = 4;       // between a pop and the newer one under it
const POP_EASE = 14;        // how fast a pop slides up to make room for a newer one (per second)
const POP_HEAD_GAP_PX = 10; // between the lowest pop and the tag or bubble over the head (the outline of the words is thick)
const POP_RISE_PX = 25;     // how far a pop floats before it is gone
const POP_SPREAD_DEG = 30;  // it flies off straight, up to this far either side of straight up (random per pop)
const layer = document.createElement('div');
layer.className = 'sfxLayer';
document.body.append(layer);

const live = [];
const v3 = new THREE.Vector3();

/**
 * Show `text` over `model` (anything with g.position). tone: 'sun' (speed), 'roof' (a hit, a roar),
 * 'water' (a splash), 'leaf' (the panda), 'gold' / 'rainbow' (a rare box opening, game/boxes).
 * height: metres above the model's feet. @returns {HTMLElement|undefined} the word (to colour its letters)
 */
export function sfxText(model, text, tone = 'sun', height = 2.4) {
  if (!model || !model.g || !text) return;
  for (const e of live) if (e.model === model && !e.pop) e.until = 0;
  // Crowd rule (ui/notice-rules.js nearBudget): a pile of comic words at once reads as noise; the newest beyond the cap is skipped
  if (!nearBudget(live.filter(e => !e.pop && e.until > performance.now()).length, WORDS_MAX)) return;
  const el = document.createElement('b');
  el.className = `sfxText sfx-${tone}`;
  el.textContent = text;
  el.style.setProperty('--tilt', `${(Math.random() * 16 - 8).toFixed(1)}deg`);
  layer.append(el);
  if (tone === 'rainbow') { // each letter its own warm colour (the box's six ribbons)
    el.textContent = '';
    [...text].forEach((ch, i) => { const s = document.createElement('span'); s.textContent = ch; s.className = 'rb' + (i % 6); el.append(s); });
  }
  live.push({ el, model, height, until: performance.now() + LIFE_MS });
  place(live[live.length - 1]);
  return el;
}

/**
 * A reward rising over `model` ("+10 🪙 +5 XP", and under it in small words why: "Ghé chuồng mới"),
 * every reward of the game, instead of a toast line in the middle of the screen. Rewards within
 * POP_MERGE_MS add up in one pop (a hit and its bonus); a later one starts a new pop and lifts the
 * ones still rising, so they never sit on top of each other. Lives next to the comic words, never
 * replaces one.
 * Coins also spring out of the model and fly into the HUD counter (game/coin-juice.js, which plays the coin
 * sounds); the words grow with the burst (rp-s … rp-xl).
 * @param {{ coins?: number, xp?: number, reason?: string, item?: string, from?: object }} r  item = an icon to show (🎩);
 *   from = where the coins spring from when not the model (the animal fed, a claim button)
 * @returns {boolean} true when a new pop with no coins started (the caller plays the coin sound once per pop)
 */
/** A reward's reason without the icon in front and the spaces round it. */
export const reasonKey = r => String(r || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();

export function rewardPop(model, { coins = 0, xp = 0, reason = '', item = '', from = null } = {}) {
  if (!model || !model.g || !(coins || xp || item)) return false;
  const now = performance.now();
  let e = live.find(x => x.pop && x.model === model && now - x.born < POP_MERGE_MS);
  const fresh = !e;
  if (fresh) {
    const el = document.createElement('b');
    el.className = 'rewardPop';
    const amount = document.createElement('span');
    const why = document.createElement('small');
    el.append(amount, why);
    layer.append(el);
    e = { el, amount, why, model, height: 0, h: 0, pop: { coins: 0, xp: 0, items: [], reasons: [] }, born: now, until: 0 };
    live.push(e);
  }
  const P = e.pop;
  P.coins += coins; P.xp += xp;
  const tier = coins > 0 ? coinBurst(from || model, coins) : '';
  if (tier && TIER_RANK[tier] > (TIER_RANK[e.tier] || 0)) { if (e.tier) e.el.classList.remove('rp-' + e.tier); e.tier = tier; e.el.classList.add('rp-' + tier); }
  if (item && !P.items.includes(item)) P.items.push(item);
  // one reason once: the same words with or without their icon (an achievement's coins say "🏆 Thành tích: X",
  // the box it gives says "Thành tích: X") are one line
  const same = (r) => reasonKey(r) === reasonKey(reason);
  if (reason && !P.reasons.some(same)) P.reasons.push(reason);
  const life = P.reasons.length ? POP_READ_MS : POP_LIFE_MS;
  // Its life is set once, when it starts (a duration changed mid-way would make it jump); a reason that
  // comes with a later reward of the same pop only adds words
  if (fresh) {
    e.until = e.born + life; e.el.style.setProperty('--life', life + 'ms');
    // One straight line, its own random slant: two pops in a row drift apart instead of on one track
    const a = (Math.random() * 2 - 1) * POP_SPREAD_DEG * Math.PI / 180;
    e.el.style.setProperty('--dx', (Math.sin(a) * POP_RISE_PX).toFixed(1) + 'px');
    e.el.style.setProperty('--dy', (-Math.cos(a) * POP_RISE_PX).toFixed(1) + 'px');
  }
  setIconText(e.amount, [P.coins ? `${formatGain(P.coins)} 🪙` : '', P.xp ? `+${P.xp} XP` : '', ...P.items.map(i => `+${i}`)].filter(Boolean).join(' '));
  const why = P.reasons.length > 2 ? `${P.reasons.slice(0, 2).join(', ')}…` : P.reasons.join(', ');
  setIconText(e.why, why);
  e.why.hidden = !why;
  e.h = e.el.offsetHeight; // the pops above it stand on this (place)
  e.w = e.el.offsetWidth;  // and keep out of speech bubbles this wide
  for (const x of live) if (x.pop && x.model === model) place(x);
  return fresh && !tier;
}

const TIER_RANK = { s: 1, m: 2, l: 3, xl: 4 };

function place(e) {
  const eng = getEngine();
  if (!eng) return;
  const p = e.model.g.position;
  // A reward pop rises from over the name tag; newer pops of the same model stand under it, so a
  // pop starts as high as the ones that came after it are tall (no two on top of each other)
  let lift = 0;
  if (e.pop) {
    for (const x of live) if (x.pop && x.model === e.model && x.born > e.born) lift += x.h + POP_GAP_PX;
    lift += POP_OVER_TAG_PX;
    // A newer pop pushes it up smoothly, not in one jump (the rise itself is the CSS animation)
    const t = performance.now(), dt = e.at ? Math.min(0.1, (t - e.at) / 1000) : 1;
    e.at = t;
    e.lift = e.lift == null ? lift : e.lift + (lift - e.lift) * Math.min(1, dt * POP_EASE);
    lift = e.lift;
  }
  v3.set(p.x, p.y + (e.pop ? nameTagTop(e.model, true) : e.height), p.z).project(eng.camera);
  const off = v3.z > 1 || Math.abs(v3.x) > 1.2 || Math.abs(v3.y) > 1.2;
  e.el.style.display = off ? 'none' : '';
  if (off) return;
  e.el.style.left = `${((v3.x + 1) / 2 * window.innerWidth).toFixed(1)}px`;
  // Over what is over the head right now (the name tag, or a speech bubble, which is taller), else
  // over where the name tag sits
  const head = e.pop && e.model.headTop != null ? e.model.headTop - POP_HEAD_GAP_PX - lift + POP_OVER_TAG_PX : null;
  let y = head ?? (1 - v3.y) / 2 * window.innerHeight - lift;
  // never under the big word in the middle of the screen (ui/big-word.js): just above (or below) its band
  if (_bands.length) y = keepOut(y, e.pop ? (e.h || 30) / 2 : 22, _bands);
  // nor over someone else's speech bubble beside the head (the guide's parrot talking as the pay rises):
  // a pop's `top` is its bottom edge (translate -100%), so it goes up to just over the bubble
  if (e.pop && _bubbles.length) {
    const x = (v3.x + 1) / 2 * window.innerWidth, half = (e.w || 120) / 2, h = e.h || 30;
    for (let i = 0; i < 2; i++) for (const r of _bubbles) {
      if (x + half > r.left && x - half < r.right && y > r.top && y - h < r.bottom) y = r.top - POP_GAP_PX;
    }
  }
  e.el.style.top = `${y.toFixed(1)}px`;
}
let _bands = [];
let _bubbles = [];

/** Every frame: follow the models, drop the words that are over. */
export function updateSfxText() {
  if (!live.length) return;
  _bands = bigWordRects();
  _bubbles = live.some(e => e.pop) ? [...document.querySelectorAll('#nameTags .bubble:not([hidden])')].map(b => b.getBoundingClientRect()) : [];
  const now = performance.now();
  for (let i = live.length - 1; i >= 0; i--) {
    const e = live[i];
    // A model taken off the scene drops its word; a plain spot ({ g: { position } }, a tile, a
    // ring) is no scene object and keeps its word to the end
    const gone = e.model.g.isObject3D && !e.model.g.parent;
    if (now >= e.until || gone) { e.el.remove(); live.splice(i, 1); continue; }
    place(e);
  }
}

/** Leaving the room: no word stays. */
export function clearSfxText() {
  for (const e of live) e.el.remove();
  live.length = 0;
}
