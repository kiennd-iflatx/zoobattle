/**
 * Sở Thú's portal: one plane that fills a gate's opening with a slow swirl (warm cream, gold and leaf green, a few pixel
 * sparkles), the home's gate sign written over ("SỞ THÚ" / "ZOO"). No shader of its own: a plain unlit material whose picture (a canvas drawn once) turns
 * (texture.rotation) under a still soft-edged alpha picture, so WebGL and WebGPU draw it alike. One frame hook turns
 * every portal there is and stops when none is left. Also the swirl over the whole screen while a trip is on (cover()).
 */
import * as THREE from 'three';
import { kit, add, G } from '../../engine/kit.js';
import { onFrame } from '../frame-hooks.js';
import { getWorld } from '../state.js';
import { Settings } from '../settings.js';
import { t } from '../../i18n.js';
import { app } from '../player.js';
import { fxPuffs, fxSparks } from '../fx.js';

const SPIN = 0.55; // turns of the swirl a second, about

let swirlTex = null, edgeTex = null;
function textures() {
  if (swirlTex) return;
  const S = 256;
  swirlTex = kit.canvasTex(S, S, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const glow = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    glow.addColorStop(0, 'rgba(255,248,214,1)'); glow.addColorStop(0.55, 'rgba(255,224,130,.85)'); glow.addColorStop(1, 'rgba(150,205,110,.75)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    // three arms of small blocks (the game's pixel look), cream → gold → green outwards
    const cols = ['#fff6d8', '#ffd23f', '#f2b52e', '#9fd46d', '#6fb44a'];
    for (let arm = 0; arm < 3; arm++) {
      for (let i = 0; i < 70; i++) {
        const k = i / 70, a = arm * (Math.PI * 2 / 3) + k * Math.PI * 3.2, r = 6 + k * (w * 0.52);
        const x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r, s = 5 + k * 9;
        g.fillStyle = cols[Math.min(cols.length - 1, Math.floor(k * cols.length))];
        g.globalAlpha = 0.75; g.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 26; i++) { // sparkles
      const a = i * 2.39996, r = 18 + (i * 37) % (w * 0.45), x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r;
      g.fillStyle = i % 3 ? '#ffffff' : '#fff1a8';
      g.fillRect(x - 2, y - 2, 4, 4); g.fillRect(x - 5, y - 1, 10, 2); g.fillRect(x - 1, y - 5, 2, 10);
    }
  });
  swirlTex.center.set(0.5, 0.5);
  swirlTex.magFilter = THREE.LinearFilter; // (it turns: smooth, not pixel steps)
  swirlTex.wrapS = swirlTex.wrapT = THREE.ClampToEdgeWrapping;
  edgeTex = kit.canvasTex(64, 64, (g, w, h) => { // white in the middle, soft to nothing at the edges (alphaMap reads green)
    const r = g.createRadialGradient(w / 2, h * 0.58, 4, w / 2, h * 0.58, w * 0.62);
    r.addColorStop(0, '#ffffff'); r.addColorStop(0.62, '#f0f0f0'); r.addColorStop(1, '#000000');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
}

const live = new Set(); // { g, mat, world }
let stop = null;
function spin(dt) {
  const w = getWorld(), calm = !!Settings.get('reduceMotion');
  for (const p of live) {
    if (p.world !== w || !p.g.parent) { live.delete(p); continue; }
    p.t += dt;
    if (!calm) p.mat.map.rotation -= dt * SPIN * Math.PI * 2 / 4;
    p.mat.opacity = 0.82 + Math.sin(p.t * 2.2) * 0.08;
  }
  if (!live.size && stop) { stop(); stop = null; }
}

/**
 * A portal's swirl, `w` × `h` m, its foot at y 0, facing +z (turn the group to face elsewhere). `sign`: a text key written on a board over it.
 * @returns the group (added to the world by the caller)
 */
export function makePortal({ w, h, sign = null }) {
  textures();
  // one material a portal (its opacity breathes on its own; the swirl picture is shared, so all turn together)
  const mat = new THREE.MeshBasicMaterial({ map: swirlTex, alphaMap: edgeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const g = new THREE.Group();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  plane.position.y = h / 2;
  plane.renderOrder = 3;
  g.add(plane);
  if (sign) {
    const b = add(G.box(Math.min(2.5, w + 0.4), 0.7, 0.12), kit.signMats(t(sign), { w: 320, h: 96, size: 40 }), 0, h + 0.45, 0.02, g);
    b.castShadow = true;
  }
  const p = { g, mat, world: getWorld(), t: Math.random() * 3 };
  live.add(p);
  if (!stop) stop = onFrame('plazaPortal', dt => spin(Math.min(0.1, dt)));
  g.userData.dispose = () => { live.delete(p); plane.geometry.dispose(); mat.dispose(); if (g.parent) g.parent.remove(g); };
  return g;
}

/** The board written over the home gate's own (its sign faces +x): what the gate leads to now. */
export function signOver(text) {
  return add(G.box(2.54, 0.84, 0.15), kit.signMats(text, { w: 320, h: 96, size: 40 }), 0, 0, 0, null);
}

/* ── The swirl over the screen while the trip is on ───────── */
// Only transform / opacity move (CSS, compositor): the heavy build in the middle of a trip cannot stall it. See portal.css.
let cover = null, coverTimer = 0, slowTimer = 0, doneTimer = 0, openTimer = 0, since = 0;
const CLOSE_MS = 600; // the disc's own growth (portal.css pz-grow .55 s)
const MIN_MS = 1250;  // the swirl stays at least this long from the first frame, so a fast load is still a trip, not a blink
const OPEN_MS = 800;  // the iris opening on the new place (pz-iris)
const LEAVES = 9, SPARKS = 9;
function buildCover() {
  cover = document.createElement('div');
  cover.className = 'pz-swirl';
  cover.setAttribute('role', 'status');
  const disc = document.createElement('div'); disc.className = 'pz-disc';
  const hole = document.createElement('div'); hole.className = 'pz-hole';
  const bits = document.createElement('div'); bits.className = 'pz-bits'; // leaves and sparkles flying past (High only)
  for (let i = 0; i < LEAVES + SPARKS; i++) {
    const b = document.createElement('i'), leaf = i < LEAVES, k = leaf ? i / LEAVES : (i - LEAVES) / SPARKS;
    const a = k * Math.PI * 2 + (leaf ? 0.3 : 0.9) + ((i * 37) % 11) / 25, far = 52 + ((i * 53) % 30); // (deterministic: no random)
    b.className = leaf ? 'pz-leaf' : 'pz-spark';
    b.style.cssText = `--dx:${(Math.cos(a) * far).toFixed(1)}vmax;--dy:${(Math.sin(a) * far).toFixed(1)}vmax;--r:${((i * 97) % 360) + 200}deg;--d:${(0.03 + (i % 5) * 0.06).toFixed(2)}s`;
    bits.append(b);
  }
  const box = document.createElement('div'); box.className = 'pz-box';
  const name = document.createElement('div'); name.className = 'pz-name';
  const say = document.createElement('div'); say.className = 'pz-say';
  box.append(name, say);
  cover.append(disc, bits, box, hole);
}
let oldWk = null;
/** WebKit before 17 (Safari 16 and every browser on iOS / iPadOS 16): its huge scaled, masked layers of the iris come out wrong. */
function oldWebKit() {
  if (oldWk !== null) return oldWk;
  const ua = navigator.userAgent || '', ios = /\b(iPhone|iPad|iPod)\b/.test(ua) || (/\bMacintosh\b/.test(ua) && navigator.maxTouchPoints > 1);
  const m = ios ? /\bOS (\d+)_/.exec(ua) || /\bVersion\/(\d+)/.exec(ua) : /\bVersion\/(\d+)[\d.]* Safari\//.exec(ua) && !/Chrome|Chromium|Edg/.test(ua) ? /\bVersion\/(\d+)/.exec(ua) : null;
  return (oldWk = !!m && Number(m[1]) < 17);
}

/**
 * Up: the swirl closes over the screen (the name of the place at once, words after a moment: it is still coming); `ms` at most.
 * Returns a promise that keeps until the swirl has closed: the heavy part of a trip (building the new world, one long stretch
 * of the main thread) must start after it, so the turning swirl (compositor only) hides it instead of a half-grown disc and a frozen frame.
 * @param name the place it leads to ("SỞ THÚ" / "NHÀ"), written on the swirl
 */
export function coverUp(words, ms = 12000, name = '') {
  clearTimeout(coverTimer); clearTimeout(slowTimer); clearTimeout(doneTimer); clearTimeout(openTimer);
  if (!cover) { buildCover(); document.body.append(cover); }
  const calm = !!Settings.get('reduceMotion'), q = Settings.get('quality');
  cover.dataset.q = calm || q === 'low' || oldWebKit() ? 'low' : q === 'medium' ? 'medium' : 'high'; // (Safari / iOS before 17 drew the 20× scaled iris as a skewed beige sheet: it gets the plain fade)
  cover.querySelector('.pz-name').textContent = name || words;
  cover.querySelector('.pz-say').textContent = '';
  cover.classList.remove('on', 'off');
  void cover.offsetWidth;
  cover.classList.add('on');
  since = performance.now();
  slowTimer = setTimeout(() => { if (cover) cover.querySelector('.pz-say').textContent = name ? words : ''; }, 1000);
  coverTimer = setTimeout(coverDown, ms);
  return new Promise(ok => { setTimeout(ok, 1200); let n = 0; const off = onFrame('plazaPortalWait', () => { if (++n < 2) return; off(); setTimeout(ok, calm || cover.dataset.q === 'low' ? 150 : CLOSE_MS); }); }); // (a hidden tab draws no frame: it goes on after a second)
}
/** Down: the iris opens on the new place (not before the swirl has been up MIN_MS), a puff of leaves at the player's feet. */
export function coverDown() {
  clearTimeout(coverTimer); clearTimeout(slowTimer);
  if (!cover || !cover.classList.contains('on')) return;
  const wait = MIN_MS - (performance.now() - since);
  if (wait > 30) { clearTimeout(openTimer); openTimer = setTimeout(coverDown, wait); return; }
  cover.classList.remove('on');
  cover.classList.add('off');
  try {
    const p = app.player && app.player.g && app.player.g.position;
    if (p && getWorld()) { // (after the iris has begun: the puff is seen as the new place appears)
      setTimeout(() => { if (getWorld()) { fxPuffs(p.x, p.z, { count: 7, y: 0.4, color: 0xfff1b8, dur: 0.8, spread: 1.1, rise: 0.9 }); fxSparks(p.x, 0.4, p.z, { count: 7, color: 0x9fd46d, speed: 2.6, up: 3, dur: 0.8 }); } }, 280);
    }
  } catch (_) { /* a puff is only decoration */ }
  clearTimeout(doneTimer);
  doneTimer = setTimeout(() => { if (cover) cover.classList.remove('off'); }, OPEN_MS + 80);
}
