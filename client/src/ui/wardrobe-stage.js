/**
 * The wardrobe's 3D: the big figure on its wooden stand, and the tile pictures. Both are the people of the game itself,
 * dressed by the same code as in the world (personModel, applyHair, applyOutfit, CharacterFlair), drawn by the game's own
 * renderer on the game's own canvas (engine.drawOver: after the world's own draw, inside the hole only), so a picture can never differ
 * from what is worn, WebGPU needs nothing of its own, and nothing is left running once the wardrobe closes.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { G, add, grp } from '../engine/kit.js';
import { Registry } from '../engine/registry.js';
import { getEngine } from '../game/state.js';
import { personModel, splitHead } from '../game/world.js';
import { PersonAI } from '../game/ai.js';
import { applyOutfit, applyHair } from '../game/outfits.js';
import { CharacterFlair } from '../game/flair/flair.js';
import { Stage } from '../game/flair/flair-kit.js';
import { LUXE_U } from '../game/flair/luxe-metal.js';
import { Settings } from '../game/settings.js';
import { paintsNow, readBuffer, settle, dropPicture } from './wardrobe-paint.js';

/** The canvas behind the figure and the round behind it, by day and at dusk (glowing looks need a darker room); a tile by day (wardrobe.css has the same). */
const DAY = { back: new THREE.Color(0xf0e3c2), disc: new THREE.Color(0xfff8e7) }, DUSK = { back: new THREE.Color(0x4d4a63), disc: new THREE.Color(0x625e7c) };
const TILE = 0xfbf3df, TILE_DUSK = 0x4d4a63;
const FRONT = -Math.PI / 2; // people face +x: turned to the camera
const FACING = 0.35, FACING_BACK = Math.PI - 0.5;
const HOP = 0.4;            // seconds
const PIC = 192;            // a tile picture, px
const PLATE = PIC * 2;      // drawn twice as large, shrunk smooth (a whole number of WebGPU's 256-byte steps a row); a weak device draws PIC at once
const QUIET = 150;          // ms after the last scroll of the grid before a picture is painted (a picture and its readback on the frames of a scroll make the figure stutter)
const KEPT = 120;           // tile pictures kept
const PAINTS = 2;           // pictures on their way at once

let scene = null, shelf = null, spin = null, disc = null, cam = null, shot = null, shotRoot = null, stage = null, shotStage = null;
let person = null, flair = null, who = null; // the figure, its looks, whose it is
let dressed = '';           // what it wears, as one text
let view = null;            // the element the figure is framed in
let turn = FACING, turnTo = null, hopT = 0, time = 0, last = 0;
let dusk = false, duskK = 0, reserve = 0, reserveK = 0, topK = 2.3, wideK = 0.95;

function build() {
  if (scene) return;
  scene = new THREE.Scene();
  scene.background = new THREE.Color();
  const sun = new THREE.DirectionalLight(0xfff4e2, 0.62);
  sun.position.set(-2.4, 4.2, 4.6);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xeadfc8, 0.74), sun);
  shelf = grp(0, 0, 0, 0, 1, scene);
  disc = new THREE.Mesh(new THREE.CircleGeometry(0.95, 48), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  disc.position.set(0, 1.0, -3);
  shelf.add(disc);
  spin = grp(0, 0, 0, 0, 1, shelf); // the stand turns with the figure
  add(G.cyl(0.76, 0.8, 0.09, 24), 0x5a3920, 0, -0.145, 0, spin);
  add(G.cyl(0.7, 0.73, 0.1, 24), 0x9c6a3a, 0, -0.05, 0, spin);
  const shade = new THREE.Mesh(new THREE.CircleGeometry(0.4, 24), new THREE.MeshBasicMaterial({ color: 0x3a2410, transparent: true, opacity: 0.22, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2; shade.position.y = 0.006;
  spin.add(shade);
  stage = new Stage(shelf, 1);
  shotRoot = grp(0, 0, 0, 0, 1, scene);
  shotRoot.visible = false;
  shotStage = new Stage(shotRoot, 1);
  cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  shot = new THREE.PerspectiveCamera(18, 1, 0.1, 60);
}

/** A person of the game, standing: the same model, hair and clothes the world makes. */
function makePerson(character, outfit, hair) {
  const m = Object.assign(personModel(Registry.characters.get(character).look), {
    sp: { y: 0 }, heading: 0, vel: 0, stride: 0, amp: 0, state: 'stand', act: null, posture: null, place: null, overlay: null,
    tempItem: null, carry: null, seat: null, groundY: 0, ph: 0, toolItem: null,
  });
  applyHair(m, hair); // before the clothes: both repaint the same body
  applyOutfit(m, outfit);
  return m;
}
/** Pose it for this frame, standing at (x, y, z) (the pose itself stands it on the world's ground). */
function pose(m, dt, t, x = 0, y = 0, z = 0) {
  PersonAI.pose(m, dt, t);
  m.g.position.set(x, y, z); m.g.rotation.set(0, m.heading, 0);
}

/* ── The figure ─────────────────────────────────────────── */
/** @param {{ outfit: object, hair: object|null, flair: object }} wear */
function show(character, wear) {
  const key = JSON.stringify(wear);
  if (who === character && dressed === key) return;
  build();
  if (who !== character || !person) {
    if (flair) flair.dispose();
    if (person) shelf.remove(person.g);
    person = makePerson(character, wear.outfit, wear.hair);
    splitHead(person); // the head looks round a little
    person.heading = FRONT + turn;
    shelf.add(person.g);
    flair = new CharacterFlair(person, shelf, { stage });
  } else {
    applyHair(person, wear.hair);
    applyOutfit(person, wear.outfit);
  }
  flair.wear(wear.flair);
  who = character; dressed = key;
  hopT = HOP;
}

const near = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

function frameFigure(r, W, H, dt) {
  const A = person.anchors, s = (person.look && person.look.scale) || 1;
  const top = Math.max(2.3, (A.headFront[1] + (person.hairLift || 0)) * s + (person.flairLift || 0) + 0.35);
  const w = flair.worn, wide = w.has('wing') || w.has('aura') || w.has('feet') ? 1.1 : 0.72;
  topK = near(topK, top, 6, dt); wideK = near(wideK, wide, 6, dt);
  const tan = Math.tan(cam.fov / 2 * Math.PI / 180), mid = (topK - 0.3) / 2, lift = 0.14;
  const d = Math.max((topK + 0.3) / 2 / tan, wideK / (tan * r.width / r.height));
  cam.position.set(0, mid + Math.sin(lift) * d, Math.cos(lift) * d);
  cam.lookAt(0, mid, 0);
  cam.setViewOffset(r.width, r.height, -r.left, -r.top, W, H);
}

function drawFigure(renderer, W, H, dt) {
  if (!person) return;
  time += dt;
  if (turnTo !== null) {
    turn = near(turn, turnTo, 7, dt);
    if (Math.abs(turnTo - turn) < 0.01) turnTo = null;
  }
  // idling: a slow breath, the arms and the head with it; a hop when something new is on
  const breath = Math.sin(time * 2.1);
  let y = 0, sy = 1 + breath * 0.008;
  if (hopT > 0) {
    hopT = Math.max(0, hopT - dt);
    const k = 1 - hopT / HOP;
    y = Math.sin(Math.min(1, k / 0.8) * Math.PI) * 0.2;
    if (k > 0.8) sy *= 1 - Math.sin((k - 0.8) / 0.2 * Math.PI) * 0.06; // the landing
  }
  person.heading = FRONT + turn;
  spin.rotation.y = person.heading;
  pose(person, dt, time, 0, y);
  person.arms[0].rotation.z += breath * 0.05; person.arms[1].rotation.z -= breath * 0.05;
  if (person.headG) person.headG.rotation.y = Math.sin(time * 0.7) * 0.14;
  const s = (person.look && person.look.scale) || 1;
  person.g.scale.set(s * (2 - sy), s * sy, s * (2 - sy));

  duskK = near(duskK, dusk ? 1 : 0, 6, dt); reserveK = near(reserveK, reserve, 8, dt);
  const c = renderer.domElement.getBoundingClientRect(), v = view.getBoundingClientRect();
  frameFigure({ left: v.left - c.left, top: v.top - c.top, width: v.width, height: Math.max(80, v.height - reserveK) }, W, H, dt);
  flair.update(dt, time, cam, true);
  stage.update(dt, cam);
  scene.background.lerpColors(DAY.back, DUSK.back, duskK);
  disc.material.color.lerpColors(DAY.disc, DUSK.disc, duskK);
  // only the hole is drawn (scissor): the world stays on the canvas round the panel
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, W, H);
  renderer.setScissor(v.left - c.left, H - (v.top - c.top) - v.height, v.width, v.height);
  renderer.render(scene, cam);
  renderer.setScissorTest(false);
}

/* ── The tile pictures ──────────────────────────────────── */
/**
 * What a picture shows for each place (wardrobe.js), from the body's own heights: the middle `y` and the `span` of the
 * square (m), the way the person is turned, `up` how far the camera looks down.
 */
const bust = A => ({ y: (A.neckY + A.headFront[1]) / 2 + 0.1, span: 1.28 });
const SHOTS = {
  character: bust,
  'h:style': A => ({ y: (A.neckY + A.headFront[1]) / 2 + 0.16, span: 1.5 }),
  'h:colour': bust,
  'h:face': A => ({ y: (A.neckY + A.headFront[1]) / 2, span: 0.86, turn: 0.2 }),
  'h:shape': A => ({ y: A.headFront[1] / 2 + 0.06, span: A.headFront[1] + 0.6 }),
  'c:hat': A => ({ y: A.headFront[1] + 0.04, span: 1.18 }),
  'c:face': A => ({ y: (A.neckY + A.headFront[1]) / 2, span: 0.86 }),
  'c:body': A => ({ y: (A.hipY + A.torsoTop) / 2 - 0.05, span: 0.92 }),
  'c:legs': A => ({ y: A.hipY * 0.72, span: 1.12 }),
  'c:back': A => ({ y: (A.hipY + A.torsoTop) / 2 + 0.04, span: 1.4, turn: FACING_BACK }),
  'f:head': A => ({ y: A.headFront[1] + 0.2, span: 1.8 }),
  'f:wing': A => ({ y: A.torsoTop, span: 2.9, turn: FACING_BACK }),
  'f:aura': A => ({ y: A.headFront[1] / 2 + 0.12, span: 2.9 }),
  'f:body': A => ({ y: A.headFront[1] / 2 + 0.06, span: 2.4 }),
  'f:feet': () => ({ y: 0.35, span: 2.2, up: 0.5 }),
};
const pictures = new Map(); // key → { canvas, spec, done, queued, img, url }
const byCanvas = new WeakMap();
let queue = [], plates = [], quietAt = 0, weak = false;

/**
 * The picture of a tile, a canvas (shown in one tile at a time); blank until it has been asked for (`ask`, once the tile
 * is on screen) and painted, once; then kept. @param {{ place: string, id: string|null, character: string, hair: object|null }} spec
 */
function picture(spec) {
  const key = JSON.stringify(spec);
  let p = pictures.get(key);
  if (!p) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PIC;
    p = { canvas, spec, done: false, queued: false };
    pictures.set(key, p); byCanvas.set(canvas, p);
    if (pictures.size > KEPT) for (const [k, old] of pictures) {
      if (pictures.size <= KEPT) break;
      if (old !== p && !old.canvas.isConnected && !(old.img && old.img.isConnected)) { dropPicture(old); pictures.delete(k); }
    }
  }
  return p.img || p.canvas; // (a painted picture is a plain image: a canvas in a scrolling list is a compositing layer each on iOS Safari)
}
function ask(canvas) {
  const p = byCanvas.get(canvas);
  if (p && !p.done && !p.queued) { p.queued = true; queue.push(p); }
}

/** Run a worn look for a while before its picture: particles out, wings open, prints on the ground. */
function playLook(m, looks, walk) {
  const fx = new CharacterFlair(m, shotRoot, { stage: shotStage });
  fx.wear(looks);
  const dt = 0.05, steps = walk ? 60 : 45, ahead = 28, dx = Math.cos(m.heading), dz = -Math.sin(m.heading);
  for (let i = 1; i <= steps; i++) {
    const back = walk ? Math.max(0, 1 - i / ahead) * 1.5 : 0; // the feet's looks answer steps: it walks in, then stands
    pose(m, dt, i * dt, -dx * back, 0, -dz * back);
    fx.update(dt, i * dt, shot, true);
    shotStage.update(dt, shot);
  }
  return () => {
    fx.dispose();
    for (const pool of shotStage.pools.values()) {
      for (const i of pool.live) pool.list[i].alive = false;
      pool.live.length = 0; pool.mesh.count = 0; pool.mesh.visible = false;
    }
  };
}

/** Draw one waiting picture off screen and bring it over to its canvas (the pixels come a frame or two later, on either renderer). */
function paintNext(renderer, plate) {
  const p = queue.shift();
  p.queued = false;
  if (!p.canvas.isConnected) return false; // scrolled or switched away meanwhile: asked again when it comes back
  const { place, id, character, hair } = p.spec, [kind, part] = place.split(':');
  const look = kind === 'f' ? gameData.flair.items[id] : null;
  const m = makePerson(character, kind === 'c' ? { [part]: id } : {}, kind === 'h' ? { ...hair, [part]: id } : hair);
  shotRoot.add(m.g);
  const s = { turn: 0.4, up: 0.12, ...SHOTS[place](m.anchors) }, k = m.g.scale.y;
  if (look && look.front) s.turn = 0.4;
  const d = s.span * k / 2 / Math.tan(shot.fov / 2 * Math.PI / 180);
  m.heading = FRONT + s.turn;
  shot.position.set(0, s.y * k + d * s.up, d);
  shot.lookAt(0, s.y * k, 0);
  shot.updateMatrixWorld();
  const tidy = look ? playLook(m, { [part]: id }, part === 'feet') : null;
  if (!look) pose(m, 1 / 60, 0);
  shelf.visible = false; shotRoot.visible = true;
  scene.background.setHex(look ? TILE_DUSK : TILE);
  plate.busy = true;
  const PLATE = plate.size;
  renderer.setRenderTarget(plate.target);
  renderer.render(scene, shot);
  renderer.setRenderTarget(null);
  shelf.visible = true; shotRoot.visible = false;
  if (tidy) tidy();
  shotRoot.remove(m.g);
  // (the sixth argument is the buffer to fill on the classic renderer, another thing on WebGPU, which makes its own)
  const read = renderer.isWebGPURenderer ? renderer.readRenderTargetPixelsAsync(plate.target, 0, 0, PLATE, PLATE)
    : renderer.readRenderTargetPixelsAsync(plate.target, 0, 0, PLATE, PLATE, readBuffer(plate));
  read.then(px => {
    if (plate.dead || !p.canvas.isConnected) return; // closed or switched away during the read: nothing to write (asked again when it comes back)
    const sheet = plate.sheet || (plate.sheet = document.createElement('canvas'));
    sheet.width = sheet.height = PLATE;
    const g = sheet.getContext('2d'), img = g.createImageData(PLATE, PLATE), row = PLATE * 4;
    // (the classic renderer reads from the bottom row up, WebGPU from the top down)
    for (let y = 0; y < PLATE; y++) img.data.set(px.subarray(y * row, (y + 1) * row), (renderer.isWebGPURenderer ? y : PLATE - 1 - y) * row);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255; // (a glow adds to the alpha too)
    g.putImageData(img, 0, 0);
    const to = p.canvas.getContext('2d');
    to.imageSmoothingQuality = 'high';
    to.drawImage(sheet, 0, 0, PIC, PIC);
    p.done = true;
    settle(p, () => pictures.get(JSON.stringify(p.spec)) === p);
  }).catch(e => console.error(e)) // not done: painted when its tab is next opened
    .finally(() => { plate.busy = false; });
  return true;
}

/* ── Every frame while the wardrobe is open ─────────────── */
function draw(renderer) {
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const el = renderer.domElement, W = el.clientWidth, H = el.clientHeight;
  if (!W || !H) return;
  // the Xa Xi metal (flair/luxe-metal.js): always by day in here
  const night = LUXE_U.uLuxNight.value;
  LUXE_U.uLuxNight.value = 0;
  while (queue.length && !queue[0].canvas.isConnected) queue.shift().queued = false; // an old tab's tiles: dropped
  let n = paintsNow(now, quietAt, weak, plates.filter(p => !p.busy).length);
  for (const plate of plates) {
    if (n <= 0 || !queue.length) break;
    if (!plate.busy) { if (paintNext(renderer, plate)) n--; }
  }
  drawFigure(renderer, W, H, dt);
  LUXE_U.uLuxNight.value = night;
}

export const WardrobeStage = {
  /** Draw on the game's canvas from now on, the figure inside `el`'s box. */
  start(el) {
    build();
    weak = Settings.get('quality') !== 'high'; quietAt = 0;
    const size = weak ? PIC : PLATE;
    plates = Array.from({ length: PAINTS }, () => ({ busy: false, size, buf: null, sheet: null, dead: false, target: new THREE.WebGLRenderTarget(size, size, { samples: weak ? 2 : 4 }) }));
    view = el; last = performance.now(); 
    turn = FACING; turnTo = null; reserve = reserveK = 0; duskK = dusk ? 1 : 0;
    getEngine().drawOver(draw);
  },
  stop() {
    const e = getEngine();
    if (e) e.drawOver(null);
    for (const p of plates) { p.dead = true; p.buf = p.sheet = null; p.target.dispose(); }
    plates = [];
  },
  show, picture, ask,
  /** The grid is scrolling: no picture is painted until it has rested. */
  scrolling() { quietAt = performance.now() + QUIET; },
  /** A finger turns the figure. */
  drag(dx) { turnTo = null; turn += dx * 0.012; },
  /** Show its front or its back (what hangs there). */
  face(back) {
    const to = back ? FACING_BACK : FACING, lap = Math.PI * 2;
    turnTo = to + Math.round((turn - to) / lap) * lap;
  },
  /** A darker room (glowing looks), and how many pixels at the foot of its half are taken (the buy button). */
  room({ dark, foot }) { dusk = dark; reserve = foot; },
  /** What the figure is now (checks). */
  get now() { return { character: who, dressed, person, pictures, waiting: queue.length + plates.filter(p => p.busy).length }; },
};
