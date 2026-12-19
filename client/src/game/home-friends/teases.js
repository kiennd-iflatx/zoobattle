/**
 * What friends leave at a home (server/src/home-friends/teases.js, MSG.HOME_FRIENDS 'teases'): the statue of a hunter who beat the
 * home (tongue out, wiggling when someone walks past), the picture of two on the cabin wall, the beasts of a prank (kidnapped:
 * gone from the yard, a ransom note stands where it was; moustache: drawn on it), and, in ./tease-props.js, the pink house, the
 * mocking loudspeaker and the hens. Everything is a child of the home's group (gone with it), built when the home is there,
 * changed only when its part of the news changed, shared geometry and materials, nothing made per frame.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { kit } from '../../engine/kit.js';
import { characterModel } from '../characters/character-model.js';
import { getWorld, getEngine } from '../state.js';
import { app } from '../player.js';
import { onFrame } from '../frame-hooks.js';
import { onGroundTap, onScreenTap } from '../ground-tap.js';
import * as Hooks from '../feature-hooks.js';
import { fxPuffs, fxSparks } from '../fx.js';
import { floatOver } from '../animal-actions.js';
import { homesteadState } from '../homestead/index.js';
import { Sound } from '../../audio/sound.js';
import { t } from '../../i18n.js';
import { dressed } from './pieces.js';
import * as Props from './tease-props.js';
import { statueSpot, tauntOf, sway } from './tease-rules.js';
import { Portal } from '../../portal/index.js';

const STATUE = gameData.homeFriends.teases.statue;
const NEAR = 4.5, TAUNT_MS = 12000, FALL_SEC = 0.7, GONE_SEC = 2.6;
const BRUISE = 0x6a3c8c, STONE = 0x9a948a;

let wait = null;          // { data } the news to show once the home is there
let live = null;          // { home, data, statue, photo, beasts, ... }
let stopLoop = null;
let openCard = () => {};  // the card of my home's teases (./tease-card.js), set by the plug-in
export const onOpenCard = fn => { openCard = fn; };

/* ── What the home says ────────────────────────────────── */
/** The news of a home (null: another home, all gone). */
export function setTeases(data) {
  wait = { data };
  if (!stopLoop) stopLoop = onFrame('teasesWait', frame);
}
/** The statue falls (the owner won back, or kicked it over): a crash, a bruised face. */
export function fell() {
  const s = live && live.statue;
  if (!s || s.fall !== null) return;
  s.fall = 0;
  s.bruise.visible = true; s.tongue && (s.tongue.visible = false);
}
/** Hearts over the beasts of my home that a friend petted. */
export function hearts(species) {
  const h = homesteadState(), w = getWorld();
  if (!h || !w) return;
  for (const a of w.animals) if (a.isSpirit && a.g && a.g.visible && (!species || !species.length || species.includes(a.type))) floatOver(a, '❤️');
}

function frame(dt, now) {
  const h = homesteadState();
  if (wait && h && h.world === getWorld() && app.player) { const d = wait.data; wait = null; sync(h, d); }
  if (!live) { if (!wait && stopLoop) { stopLoop(); stopLoop = null; } return; }
  if (live.home !== h) { drop(); return; }
  const tt = now / 1000, p = app.player && app.player.g.position;
  if (live.statue) statueFrame(live.statue, dt, tt, now, p, h);
  if (live.beastsFor) tick(now);
  Props.frame(live.props, dt, tt, p, h);
}

function sync(home, data) {
  if (!live || live.home !== home) { drop(); live = { home, data: null, statue: null, photo: null, beasts: new Map(), beastsFor: null, props: Props.make(home), tap: null, tapPhoto: null, key: {} }; live.tap = onGroundTap(tapped); live.tapPhoto = onScreenTap(photoTapped); }
  const L = live, k = L.key, d = data || {};
  const same = (name, v) => { const s = JSON.stringify(v || null); if (k[name] === s) return true; k[name] = s; return false; };
  L.data = d;
  const st = d.statue && !d.statue.fell ? d.statue : null;
  if (!same('statue', st && [st.name, st.line])) { if (!(L.statue && L.statue.fall !== null)) raiseStatue(L, st); }
  if (!same('photo', d.photo)) raisePhoto(L, d.photo);
  const pr = d.prank || null;
  if (!same('prank', pr && [pr.kind, pr.species, pr.done])) {
    Props.set(L.props, pr, !!d.mine);
    setBeasts(L, pr);
  }
  if (!L.statue && !L.photo && !pr && !L.props.any()) drop();
}

function drop() {
  const L = live;
  live = null;
  if (!L) return;
  if (L.tap) L.tap();
  if (L.tapPhoto) L.tapPhoto();
  raiseStatue(L, null);
  raisePhoto(L, null);
  setBeasts(L, null);
  Props.drop(L.props);
}

/* ── The statue ────────────────────────────────────────── */
let plinthGeo = null, bruiseGeo = null;
function raiseStatue(L, s) {
  const was = L.statue;
  if (was) {
    was.g.removeFromParent();
    fxPuffs(L.home.origin.x + was.x, L.home.origin.z + was.z, { count: 8, base: L.home.data.slab.height, y: 0.2, spread: 0.7 });
    L.statue = null;
  }
  if (!s) return;
  const H = L.home.H, spot = statueSpot(L.home.data.spots);
  const m = characterModel(dressed(s.look, 'tongue')), g = new THREE.Group();
  plinthGeo = plinthGeo || kit.G.box(1.0, 0.22, 1.0);
  bruiseGeo = bruiseGeo || kit.G.box(0.22, 0.16, 0.05);
  const plinth = new THREE.Mesh(plinthGeo, kit.mat(STONE));
  plinth.position.y = 0.11; plinth.castShadow = plinth.receiveShadow = true;
  m.g.position.y = 0.22; m.g.scale.multiplyScalar(1.08);
  const bruise = new THREE.Mesh(bruiseGeo, kit.mat(BRUISE));
  bruise.position.set(0.3, 0.52, 0.64); bruise.visible = false; // (the face plate of the head: character-model's FZ)
  if (m.headG) m.headG.add(bruise);
  g.add(plinth, m.g);
  g.position.set(spot.x, 0, spot.z);
  g.rotation.y = Math.PI / 4; // (faces the camera: it looks from +x +z)
  H.add(g);
  L.statue = { g, m, x: spot.x, z: spot.z, name: s.name, line: s.line, bruise, tongue: null, fall: null, passes: 0, tauntAt: 0, near: false };
}

const _p = new THREE.Vector3();
function statueFrame(s, dt, tt, now, p, home) {
  if (s.fall !== null) { fallFrame(s, dt, home); return; }
  if (!p) return;
  const o = home.origin, near = Math.hypot(p.x - o.x - s.x, p.z - o.z - s.z) < NEAR;
  if (near && !s.near && now - s.tauntAt > TAUNT_MS) { // somebody walks past: it jeers
    s.tauntAt = now; s.passes++;
    floatOver({ g: { position: _p.set(s.x, 1.9, s.z), parent: home.H }, s: 0.5 }, t(`teases.statueLine_${tauntOf(s.line, s.passes)}`));
  }
  s.near = near;
  const w = near ? sway(tt) : { roll: 0, yaw: 0, arm: 0 };
  s.m.g.rotation.z = w.roll; s.m.g.rotation.y = w.yaw;
  if (s.m.arms) { s.m.arms[0].rotation.x = w.arm; s.m.arms[1].rotation.x = -w.arm; }
}
/** Over it goes: back first, a thud, dust, then it sinks and is gone. */
function fallFrame(s, dt, home) {
  const k0 = s.fall; s.fall += Math.min(0.05, dt);
  const k = Math.min(1, s.fall / FALL_SEC), e = k * k;
  s.g.rotation.x = -e * (Math.PI / 2);
  s.g.position.y = Math.sin(k * Math.PI) * 0.15;
  if (k0 < FALL_SEC && s.fall >= FALL_SEC) {
    const o = home.origin;
    Sound.at('heavy_thud', o.x + s.x, o.z + s.z);
    fxPuffs(o.x + s.x, o.z + s.z, { count: 12, base: home.data.slab.height, y: 0.2, spread: 1.0 });
    fxSparks(o.x + s.x, home.data.slab.height + 0.6, o.z + s.z, { count: 10, color: 0xffd23f, speed: 2, up: 2 });
    floatOver({ g: { position: _p.set(s.x, 1.2, s.z), parent: home.H }, s: 0.5 }, `${t('teases.rumble')} ${t(`teases.knockedLine_${s.line % STATUE.knocked}`)}`);
  }
  if (s.fall > GONE_SEC && live) {
    s.g.removeFromParent();
    if (live.statue === s) { live.statue = null; live.key.statue = null; }
    if (live.data && !live.data.statue) maybeEmpty();
  }
}
function maybeEmpty() { if (live && !live.statue && !live.photo && !live.data.prank && !live.props.any()) drop(); }

function tapped(x, z) { // the owner taps the statue: the card
  const L = live, s = L && L.statue;
  if (!s || !L.data.mine || s.fall !== null) return false;
  const o = L.home.origin;
  if (Math.hypot(x - o.x - s.x, z - o.z - s.z) > 1.7) return false;
  openCard();
  return true;
}

/* ── The picture of two on the wall (the south wall, between its two windows) ─ */
let frameGeo = null;
const _ray = new THREE.Raycaster(), _ndc = new THREE.Vector2();
/** A tap on the picture on the wall (found on the screen): the owner's opens the album, a visitor sees that one picture (the hook 'album.open'). */
function photoTapped(px, py, limit) {
  const L = live, eng = getEngine(), ph = L && L.photo;
  if (!ph || !ph.plane || !eng || !eng.camera || !L.data || !L.data.photo) return false;
  eng.camera.updateMatrixWorld();
  _ndc.set(px / window.innerWidth * 2 - 1, -(py / window.innerHeight) * 2 + 1);
  _ray.setFromCamera(_ndc, eng.camera);
  const hit = _ray.intersectObject(ph.g, true)[0];
  if (!hit || hit.distance > limit) return false;
  return !!Hooks.call('album.open', false, { mine: !!L.data.mine, url: L.data.photo.url });
}
function raisePhoto(L, photo) {
  if (L.photo) { L.photo.g.removeFromParent(); L.photo.map && L.photo.map.dispose(); L.photo.mat && L.photo.mat.dispose(); L.photo.plane && L.photo.plane.geometry.dispose(); L.photo = null; }
  const cabin = L.home.cabin, b = L.home.data.buildings.cabin;
  if (!photo || !cabin) return;
  const g = new THREE.Group(), H_ = 1.25, entry = { g, map: null, mat: null, plane: null };
  frameGeo = frameGeo || kit.G.box(1, 1, 0.07);
  const wood = new THREE.Mesh(frameGeo, kit.mat(0x8a5a2e));
  wood.scale.set(H_ * 0.8 + 0.16, H_ + 0.16, 1); wood.castShadow = false;
  g.add(wood);
  g.position.set(b.x - 0.1, 1.55, b.z + b.d / 2 + 0.3); // (u = 0.1 along the wall: the middle between the windows, outside the shutters)
  cabin.near.add(g);
  L.photo = entry;
  new THREE.TextureLoader().load(Portal.url(photo.url), (map) => { // (the server's own address: on a portal the page lives on another origin)
    if (L.photo !== entry) { map.dispose(); return; }
    map.colorSpace = THREE.SRGBColorSpace;
    const ratio = map.image && map.image.height ? map.image.width / map.image.height : 0.8, w = Math.min(1.5, H_ * ratio);
    const mat = new THREE.MeshBasicMaterial({ map });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, H_), mat);
    plane.position.z = 0.045;
    wood.scale.x = w + 0.16;
    g.add(plane);
    Object.assign(entry, { map, mat, plane });
  });
}

/* ── The beasts of a prank ─────────────────────────────── */
function setBeasts(L, pr) {
  for (const [a, e] of [...L.beasts]) { // all back to normal first (the ones still wanted are taken again below)
    if (e.stache) { e.stache.removeFromParent(); }
    if (e.hidden) a.g.visible = !!e.was;
    if (e.note) { e.note.removeFromParent(); }
    L.beasts.delete(a);
  }
  L.beastsFor = pr && (pr.kind === 'kidnap' || pr.kind === 'stache') ? pr : null;
}
let stacheGeo = null, noteGeo = null;
let nextLook = 0;
/** Every half second: the prank's beast is found (the yard and the pen make them late) and marked. */
function tick(now) {
  const L = live, pr = L && L.beastsFor, w = getWorld();
  if (!pr || !w || now < nextLook) return;
  nextLook = now + 400;
  for (const a of w.animals) {
    if (!a.isSpirit || a.type !== pr.species || !a.g) continue;
    let e = L.beasts.get(a);
    if (!e) { e = { was: a.g.visible, hidden: false, stache: null, note: null }; L.beasts.set(a, e); }
    if (pr.kind === 'kidnap') {
      if (!e.note) { e.note = ransomNote(L.home, a); }
      e.hidden = true; a.g.visible = false;
    } else if (!e.stache) e.stache = wearStache(a);
  }
}
const _box = new THREE.Box3(), _size = new THREE.Vector3();
/** A moustache on a beast: two dark boxes at the front of its head (found from its size; a beast faces +z). */
export function wearStache(a) {
  stacheGeo = stacheGeo || kit.G.box(1, 1, 1);
  const g = new THREE.Group(), mat = kit.mat(0x2b1a10);
  _box.setFromObject(a.g); _box.getSize(_size);
  const k = 1 / Math.max(1e-3, a.g.scale.x), len = _size.z * k, high = _size.y * k, wide = Math.max(0.2, _size.x * k * 0.5);
  for (const s of [-1, 1]) {
    const half = new THREE.Mesh(stacheGeo, mat);
    half.scale.set(wide * 0.5, high * 0.05, high * 0.04);
    half.position.set(s * wide * 0.26, 0, 0);
    half.rotation.z = s * -0.25;
    g.add(half);
  }
  g.position.set(0, high * 0.62, len * 0.5 + high * 0.02);
  a.g.add(g);
  return g;
}
/** A ransom note on a stick where the beast stood. */
function ransomNote(home, a) {
  noteGeo = noteGeo || kit.G.box(1, 1, 1);
  const g = new THREE.Group();
  const stick = new THREE.Mesh(noteGeo, kit.mat(0x6b4423)), paper = new THREE.Mesh(noteGeo, kit.mat(0xfff1cf));
  stick.scale.set(0.06, 0.9, 0.06); stick.position.y = 0.45;
  paper.scale.set(0.5, 0.4, 0.03); paper.position.set(0, 0.95, 0.03);
  g.add(stick, paper);
  const o = home.origin;
  g.position.set(a.g.position.x - o.x, 0, a.g.position.z - o.z);
  home.H.add(g);
  return g;
}

/** My Linh Thú beside me in Sở Thú wears the moustache too (it is made a moment after the room opens). */
export function stachePets(species) {
  let next = 0, tries = 0;
  const off = onFrame('stachePet', (dt, now) => {
    if (now < next) return;
    next = now + 500;
    const pet = app.player && app.player._plazaPet;
    if (pet && pet.type === species && !pet._stache) { pet._stache = wearStache(pet); off(); } else if (++tries > 40) off();
  });
}

/** (tests) What is shown now. */
export const _live = () => live;
