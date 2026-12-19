/**
 * Feeling bubbles — a sticker over a head for a moment, for any person or animal: `feel(agent, 'startled')`.
 * What the game already had for pictures over heads (ui/sleep-bubbles.js: a small pool of DOM elements placed from the
 * projected head, nothing drawn in the 3D scene) is extended here: a pool of at most MAX bubbles, every one a <i> that
 * shows a cell of ONE atlas image (game/feelings.js: the drawn stickers of the characters + the game's painted faces),
 * so the cost is MAX transforms a frame whatever is on screen, and none when nothing shows (no frame hook then).
 *  - a bubble pops in with a spring (CSS, ~0.4 s) and pops out; `reduceMotion` shows and hides it without the spring;
 *  - it stands above the name tag of a person (ui/tag-anchor.js), above the head of an animal, and moves up
 *    from another bubble it would cover; kept inside the screen;
 *  - a person of a character with drawn stickers (Nana, Ba Nana) shows their own, everyone else the painted ones.
 */
import * as THREE from 'three';
import { onFrame } from '../game/frame-hooks.js';
import { getEngine } from '../game/state.js';
import { app } from '../game/player.js';
import { Settings } from '../game/settings.js';
import { nameTagTop, tagScale } from './tag-anchor.js';
import { viewport } from './dom.js';
import { ATLAS, ROWS, FEELINGS, slotOf, setOfLook, genericCell, paintFeeling } from '../game/feelings.js';
import stickerUrl from '../assets/stickers.webp';

const MAX = 14;                 // bubbles at once; the oldest makes room
const POP_OUT = 240; // ms
const tagPx = a => (a === app.player || a.title ? 46 : 26); // a name tag's height over the point where its bottom stands: two lines with a title, else one
const SIZE = () => (typeof window !== 'undefined' && window.__feelSize) || (viewport.w < 700 ? 72 : 84); // css px: big enough to read at game size (a person is ~100 px tall)

let layer = null, stop = null, atlasReady = false;
const live = new Map();         // agent → { el, t0, dur, out, slot }
const free = [];
const _v = new THREE.Vector3();
let calm = !!Settings.get('reduceMotion');
Settings.on(k => { if (k === 'reduceMotion') { calm = !!Settings.get('reduceMotion'); if (layer) layer.classList.toggle('still', calm); } });

/** The atlas image, built once: the drawn stickers (the webp) and the painted faces, on one canvas → one image for every bubble. */
function buildAtlas() {
  if (atlasReady) return;
  atlasReady = true;
  const cv = document.createElement('canvas');
  cv.width = ATLAS.cols * ATLAS.cell; cv.height = ROWS * ATLAS.cell;
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  FEELINGS.forEach(id => { const i = genericCell(id); paintFeeling(g, id, (i % ATLAS.cols) * ATLAS.cell, Math.floor(i / ATLAS.cols) * ATLAS.cell); });
  const apply = () => cv.toBlob(b => { if (b && layer) layer.style.setProperty('--feel-atlas', `url(${URL.createObjectURL(b)})`); });
  const img = new Image();
  img.onload = () => { g.imageSmoothingEnabled = true; g.drawImage(img, 0, 0); apply(); };
  img.onerror = apply;       // the painted faces still work without the drawn ones
  img.src = stickerUrl;
  apply();                   // the painted faces at once
}

function ensureLayer() {
  if (layer) return;
  layer = document.createElement('div');
  layer.className = 'feelings' + (calm ? ' still' : '');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--feel-cols', ATLAS.cols);
  layer.style.setProperty('--feel-rows', ROWS);
  document.body.append(layer);
  buildAtlas();
}

const isPerson = a => !!(a && a.look);

/** Where the bubble's tail stands, in px (null: not on screen). */
function place(a, size, out) {
  const eng = getEngine();
  if (!eng || !a.g || !a.g.visible || !a.g.parent) return null;
  const cam = eng.camera;
  if (isPerson(a)) {
    _v.copy(a.g.position); _v.y += nameTagTop(a, a === app.player);
  } else {
    (a.head || a.g).getWorldPosition(_v); _v.y += 0.5 * (a.s || 1);
  }
  _v.project(cam);
  if (Math.abs(_v.x) > 1.05 || _v.y > 1.2 || _v.y < -1.05) return null;
  const w = viewport.w, h = viewport.h;
  out.x = (_v.x + 1) / 2 * w;
  out.y = (1 - _v.y) / 2 * h - (isPerson(a) ? tagPx(a) * tagScale(cam) + 4 : 8);
  return out;
}

const _p = { x: 0, y: 0 };
function update(dt, now) {
  const size = SIZE(), placed = [];
  const list = [...live.entries()].sort((a, b) => a[1].t0 - b[1].t0);
  for (const [a, e] of list) {
    const age = now - e.t0;
    if (age > e.dur + POP_OUT || !a.g || !a.g.parent) { drop(a, e); continue; }
    if (age > e.dur && !e.out) { e.out = true; e.el.classList.add('out'); }
    const at = place(a, size, _p);
    if (!at) { e.el.hidden = true; continue; }
    e.el.hidden = false;
    let x = at.x, y = at.y;
    x = Math.min(viewport.w - size / 2 - 2, Math.max(size / 2 + 2, x));
    // not on another bubble: move up by half a bubble until clear
    for (let n = 0; n < 4 && placed.some(p => Math.abs(p.x - x) < size * 0.85 && Math.abs(p.y - y) < size * 0.8); n++) y -= size * 0.55;
    y = Math.max(size + 2, y);
    placed.push({ x, y });
    e.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
  if (!live.size && stop) { stop(); stop = null; }
}

function drop(a, e) { e.el.hidden = true; e.el.className = 'feel'; live.delete(a); free.push(e.el); }

/**
 * Show a feeling over a person or an animal for `ms` (default 2.2 s). A second call over the same head swaps the
 * sticker with a new pop. Returns false for a name that is no feeling (game/feelings.js FEELINGS) or a model not in the world.
 */
export function feel(agent, name, ms = 2200) {
  const slot = agent && agent.g ? slotOf(setOfLook(agent.look), name) : null;
  if (!slot) return false;
  ensureLayer();
  let e = live.get(agent);
  if (!e) {
    if (live.size >= MAX) { const [a0, e0] = [...live.entries()].sort((x, y) => x[1].t0 - y[1].t0)[0]; drop(a0, e0); }
    const el = free.pop() || (() => { const s = document.createElement('span'); s.append(document.createElement('i')); layer.append(s); return s; })();
    e = { el };
    live.set(agent, e);
  }
  Object.assign(e, { t0: performance.now(), dur: Math.max(600, ms), out: false, slot });
  const { el } = e;
  el.className = 'feel';
  void el.offsetWidth;                   // restart the pop
  el.className = 'feel in';
  const i = el.firstChild;
  i.style.setProperty('--col', slot.col); i.style.setProperty('--row', slot.row);
  i.style.setProperty('--size', SIZE() + 'px');
  el.hidden = true;                      // shown by the first update, in place
  if (!stop) stop = onFrame('feelings', update);
  return true;
}
