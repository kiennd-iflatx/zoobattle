/**
 * The props of a friend's prank on a home (./teases.js holds the rest): the house painted pink with white dots (the two walls the
 * camera sees are tinted, a dot mesh goes in front, a stroke of the brush takes some away), the mocking loudspeaker by the porch
 * (it pulses and roasts the home in a line now and then), the hens that chase the owner (one instanced-free mesh each, one shared
 * geometry with colours in its vertices). Each is a child of the home's group: gone with it.
 */
import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { kit, vertexColorMat } from '../../engine/kit.js';
import { getWorld } from '../state.js';
import { floatOver } from '../animal-actions.js';
import { fxPuffs } from '../fx.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import { PINK_MOST, HEN_COUNT, pinkLeft, chasing, henStep } from './tease-rules.js';

const PINK = new THREE.Color(0xf27aa8), DOTS = 30;
const SPEAK_EVERY = 7, SPEAKER_LINES = 6, HENS = HEN_COUNT;

export function make(home) {
  return { home, pink: null, speaker: null, hens: null, any() { return !!(this.pink || this.speaker || this.hens); } };
}
/** `pr` = the prank of the news (or null), `mine`: it is my home. */
export function set(P, pr, mine) {
  const kind = pr && pr.kind;
  if (kind === 'pink') pink(P, pr); else unpink(P);
  if (kind === 'speaker') speaker(P, pr); else unspeaker(P);
  if (kind === 'hens') hens(P, pr, mine); else unhens(P);
}
export function drop(P) { unpink(P); unspeaker(P); unhens(P); }
export function frame(P, dt, tt, p, home) {
  if (P.speaker) speakerFrame(P.speaker, tt, home);
  if (P.hens) hensFrame(P.hens, dt, tt, p, home);
}

/* ── The house in pink ─────────────────────────────────── */
function wallMeshes(home) {
  const out = [];
  home.cabin.near.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.color && !o.userData.stain) out.push(o); });
  return out;
}
const _c = new THREE.Color();
function tint(P, k) {
  for (const m of P.pink.meshes) {
    const col = m.geometry.attributes.color, was = m.userData.colours;
    for (let i = 0; i < col.count; i++) {
      _c.setRGB(was[i * 3], was[i * 3 + 1], was[i * 3 + 2]).lerp(PINK, PINK_MOST * k);
      col.setXYZ(i, _c.r, _c.g, _c.b);
    }
    col.needsUpdate = true;
  }
  if (P.pink.dots) P.pink.dots.visible = k > 0.2;
}
function dotsMesh(b) {
  const parts = [], hx = b.w / 2, hz = b.d / 2;
  for (let i = 0; i < DOTS; i++) {
    const east = i % 2 === 0, g = new THREE.CircleGeometry(0.2 + (i % 3) * 0.05, 8), f = (i * 0.618) % 1, hgt = 0.9 + ((i * 0.37) % 1) * 1.9;
    if (east) { g.rotateY(Math.PI / 2); g.translate(b.x + hx + 0.33, hgt, b.z - hz + 0.5 + f * (b.d - 1)); } else { g.translate(b.x - hx + 0.5 + f * (b.w - 1), hgt, b.z + hz + 0.33); }
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  const m = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(parts), kit.mat(0xffffff));
  m.userData.stain = true; m.castShadow = false;
  return m;
}
function pink(P, pr) {
  const home = P.home;
  if (!home.cabin) return;
  if (!P.pink) {
    const meshes = wallMeshes(home);
    for (const m of meshes) { // (their own colours kept, to give back)
      const col = m.geometry.attributes.color, a = new Float32Array(col.count * 3);
      for (let i = 0; i < col.count; i++) { a[i * 3] = col.getX(i); a[i * 3 + 1] = col.getY(i); a[i * 3 + 2] = col.getZ(i); }
      m.userData.colours = a;
    }
    const dots = dotsMesh(home.data.buildings.cabin);
    home.cabin.near.add(dots);
    P.pink = { meshes, dots, k: 1 };
    { const b = home.data.buildings.cabin, o = home.origin; Sound.at('pop', o.x + b.x + b.w / 2, o.z + b.z); }
  }
  const k = pinkLeft(pr.done, pr.need);
  if (k < P.pink.k) { const b = home.data.buildings.cabin, o = home.origin; fxPuffs(o.x + b.x + b.w / 2 + 0.6, o.z + b.z, { count: 6, base: home.data.slab.height + 1, y: 0.2, spread: 1.4, color: 0xffffff }); Sound.play('pop'); }
  P.pink.k = k;
  tint(P, k);
}
function unpink(P) {
  const p = P.pink;
  if (!p) return;
  P.pink = null;
  for (const m of p.meshes) { // (the walls back to their own colours)
    const col = m.geometry.attributes.color, was = m.userData.colours;
    for (let i = 0; i < col.count; i++) col.setXYZ(i, was[i * 3], was[i * 3 + 1], was[i * 3 + 2]);
    col.needsUpdate = true;
  }
  p.dots.removeFromParent(); p.dots.geometry.dispose();
}

/* ── The loudspeaker ───────────────────────────────────── */
let boxGeo = null;
function speaker(P, pr) {
  if (P.speaker) { // a vegetable hit it: a puff, a pop
    if (pr.done > P.speaker.done) { const o = P.home.origin; fxPuffs(o.x + P.speaker.x, o.z + P.speaker.z, { count: 7, base: P.home.data.slab.height + 2.2, y: 0.1, spread: 0.6, color: 0xb8d86a }); Sound.at('pop', o.x + P.speaker.x, o.z + P.speaker.z); }
    P.speaker.done = pr.done;
    return;
  }
  const home = P.home, at = home.data.spots.steps;
  boxGeo = boxGeo || kit.G.box(1, 1, 1);
  const g = new THREE.Group(), part = (c, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(boxGeo, kit.mat(c)); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  part(0x6b4423, 0.14, 2.3, 0.14, 0, 1.15, 0);
  const horn = new THREE.Group(); horn.position.set(0, 2.4, 0); g.add(horn);
  const sub = (c, sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(boxGeo, kit.mat(c)); m.scale.set(sx, sy, sz); m.position.set(x, y, z); horn.add(m); };
  sub(0x3a3a44, 0.7, 0.5, 0.45, 0, 0, 0);
  sub(0xd8483c, 0.5, 0.34, 0.1, 0, 0, 0.27);
  sub(0xfff1cf, 0.3, 0.18, 0.06, 0, 0, 0.33);
  g.position.set(at.x + 1.8, 0, at.z + 3.4);
  g.rotation.y = Math.PI / 4;
  home.H.add(g);
  P.speaker = { g, horn, x: g.position.x, z: g.position.z, next: 0, said: 0, done: pr.done };
  Sound.play('error');
}
function unspeaker(P) { if (P.speaker) { P.speaker.g.removeFromParent(); P.speaker = null; } }
const _at = new THREE.Vector3();
function speakerFrame(s, tt, home) {
  const talk = tt < s.next - SPEAK_EVERY + 2.4; // (it pulses while a line is on)
  s.horn.scale.setScalar(talk ? 1 + Math.abs(Math.sin(tt * 18)) * 0.12 : 1);
  if (tt < s.next) return;
  s.next = tt + SPEAK_EVERY;
  floatOver({ g: { position: _at.set(s.x, 2.6, s.z), parent: home.H }, s: 0.5 }, t(`teases.speakerLine_${s.said++ % SPEAKER_LINES}`));
  Sound.play('error');
}

/* ── The hens ──────────────────────────────────────────── */
let henGeo = null;
function henGeometry() {
  if (henGeo) return henGeo;
  const part = (c, w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); const col = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < g.attributes.position.count; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  henGeo = BufferGeometryUtils.mergeGeometries([
    part(0xfff6e4, 0.46, 0.38, 0.62, 0, 0.5, 0), part(0xfff6e4, 0.22, 0.24, 0.22, 0, 0.84, 0.3), part(0xd8483c, 0.07, 0.12, 0.16, 0, 1.02, 0.3),
    part(0xe9a21e, 0.1, 0.07, 0.12, 0, 0.82, 0.46), part(0xe9a21e, 0.06, 0.3, 0.06, -0.1, 0.15, 0), part(0xe9a21e, 0.06, 0.3, 0.06, 0.1, 0.15, 0), part(0xe8dcc0, 0.3, 0.3, 0.1, 0, 0.62, -0.34),
  ]);
  return henGeo;
}
function hens(P, pr, mine) {
  const home = P.home, o = home.origin;
  if (!P.hens) {
    const list = [], at = home.data.spots.coop || { x: 0, z: 0 };
    for (let i = 0; i < HENS; i++) {
      const m = new THREE.Mesh(henGeometry(), vertexColorMat());
      m.castShadow = true; m.scale.setScalar(0.9);
      m.position.set(at.x + i * 0.7, 0, at.z); home.H.add(m);
      list.push({ m, x: at.x + i * 0.7, z: at.z, h: 0, ph: i * 1.7, peck: false });
    }
    P.hens = { list, mine, out: { x: 0, z: 0, h: 0, moved: false }, cluck: 0 };
    Sound.animalAt('chicken', o.x + at.x, o.z + at.z);
    fxPuffs(o.x + at.x, o.z + at.z, { count: 8, base: home.data.slab.height, y: 0.2, spread: 0.8 });
  }
  P.hens.mine = mine;
  const left = chasing(pr.done);
  P.hens.list.forEach((h, i) => { const peck = i >= left; if (peck && !h.peck) { Sound.animalAt('chicken', o.x + h.x, o.z + h.z); fxPuffs(o.x + h.x, o.z + h.z, { count: 5, base: home.data.slab.height, y: 0.1, spread: 0.4, color: 0xe9c860 }); } h.peck = peck; });
}
function unhens(P) {
  const H = P.hens;
  if (!H) return;
  P.hens = null;
  for (const h of H.list) { fxPuffs(P.home.origin.x + h.x, P.home.origin.z + h.z, { count: 4, base: P.home.data.slab.height, y: 0.1, spread: 0.4 }); h.m.removeFromParent(); }
}
function hensFrame(H, dt, tt, p, home) {
  const o = home.origin, w = getWorld();
  if (!w) return;
  const step = Math.min(0.1, dt), spots = home.data.spots;
  H.list.forEach((h, i) => {
    let tx, tz;
    if (H.mine && p) { tx = p.x - o.x; tz = p.z - o.z; } // they chase the owner...
    else { const a = tt * 0.5 + i * 1.57; tx = spots.steps.x + Math.cos(a) * 3.5; tz = spots.steps.z + Math.sin(a) * 3.5; } // ...and run round the porch for everyone else
    const s = henStep(h, tx, tz, h.peck ? 0 : step, H.out);
    h.x = s.x; h.z = s.z; h.h = s.h;
    const hop = s.moved ? Math.abs(Math.sin(tt * 11 + h.ph)) * 0.14 : 0, peck = h.peck ? Math.max(0, Math.sin(tt * 9 + h.ph)) * 0.3 : 0;
    h.m.position.set(h.x, hop, h.z);
    h.m.rotation.set(peck, h.h, 0);
  });
  if (H.mine && tt > H.cluck) { H.cluck = tt + 2.8; Sound.animalAt('chicken', o.x + H.list[0].x, o.z + H.list[0].z); }
}
