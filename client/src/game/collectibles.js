/**
 * Collectibles — Items lying in the zoo, shown as floating icons. The server places each one
 * for this player at a random spot of its zone, and again somewhere new after it comes back.
 */
import { drawPixelIcon } from '../ui/icons.js';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../network.js';
import { Registry } from '../engine/registry.js';
import { kit } from '../engine/kit.js';
import { getWorld, getEngine } from './state.js';
import { Profile } from './profile-state.js';
import { app } from './player.js';
import { Games } from './games.js';
import { AutoWalk } from './auto-walk.js';

import { t as tt } from '../i18n.js';
// The HUD's toast, handed over by app.js setUI (importing ui/hud.js here ran it before the characters existed)
let _UI = null;
export function setUI(ui) { _UI = ui; }

const TAG_W = 80, TAG_H = 92;   // canvas of one marker: a 76px badge and a pointer under it
const PICKUP_RANGE = gameData.ranges.collect; // the server's own limit (the client used 2.4 against the data's 3: the data value now rules)
const WALK_RANGE = 9;           // metres: a tap on something farther than this only asks the player to come closer
const STOP_SHORT = 1.2;         // metres before a tapped collectible the walk ends (inside PICKUP_RANGE)
const PICK_TOLERANCE = 28;      // px around a marker that still counts as pointing at it
const HOVER_Y = 1.25;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v3 = new THREE.Vector3();

/**
 * A collectible is shown as a cream badge with a dark edge (the same look as the HUD) carrying
 * the item's pixel icon, with a pointer under it, so it stands out from the scenery.
 */
const iconMaterial = item => kit.customMat('collect|' + item, () => {
  const tex = kit.canvasTex(TAG_W, TAG_H, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#4a3320';
    g.fillRect(0, 0, 80, 80);
    g.beginPath(); g.moveTo(26, 78); g.lineTo(54, 78); g.lineTo(40, 92); g.closePath(); g.fill();
    g.fillStyle = '#ffd23f';
    g.fillRect(5, 5, 70, 70);
    g.fillStyle = '#fff8e7';
    g.fillRect(9, 9, 62, 62);
    // Pixel icon, 5 canvas pixels per icon pixel; the emoji only when an item has none
    if (drawPixelIcon(g, 'item:' + item, 10, 10, 5)) return;
    g.font = '44px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(gameData.items[item].icon, 40, 43);
  });
  tex.magFilter = THREE.NearestFilter;
  // Drawn over the scenery: a tree crown or a fence must not hide something to pick up
  return new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
});

/** A yellow ring on the ground under each collectible, pulsing. */
const ringGeo = new THREE.RingGeometry(0.42, 0.6, 20);
ringGeo.rotateX(-Math.PI / 2);
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });

/** Every collectible of the current room, found or not (the collection tracker lists it all). */
let roomList = [];

/**
 * A new room: remember its collectibles (id, item, zone). Where each one lies for this player
 * comes from the server right after (MSG.COLLECT_SPAWN, showCollectSpawns): a random spot each
 * time it shows up, and it comes back somewhere new a while after being picked up.
 */
export function attachCollectibles(world, meta) {
  roomList = (meta.collectibles || []).map(c => ({ id: c.id, item: c.item, zone: c.zone }));
  world.collectibles = [];
}

function addMarker(world, c) {
  const sprite = new THREE.Sprite(iconMaterial(c.item));
  sprite.scale.set(0.95, 0.95 * TAG_H / TAG_W, 1);
  sprite.position.set(c.x, HOVER_Y, c.z);
  sprite.userData.phase = c.x + c.z;
  sprite.renderOrder = 5;
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.set(c.x, 0.2, c.z);
  ring.renderOrder = 1;
  world.dynamicRoot.add(sprite, ring);
  world.collectibles.push({ id: c.id, item: c.item, zone: c.zone, x: c.x, z: c.z, sprite, ring });
}

/** Collectibles showing up for this player: { spawns: [{ id, item, zone, x, z }], reset? } (reset = the whole list). */
export function showCollectSpawns({ spawns = [], reset = false } = {}) {
  const world = getWorld();
  if (!world || !world.collectibles) return;
  if (reset) for (const c of [...world.collectibles]) removeCollectible(c.id);
  for (const c of spawns) {
    if (!gameData.items[c.item] || typeof c.x !== 'number' || typeof c.z !== 'number') continue;
    removeCollectible(c.id); // shown before: it moves to its new spot
    addMarker(world, c);
  }
}

export function updateCollectibles(time) {
  const world = getWorld();
  if (!world || !world.collectibles) return;
  const show = !Games.hideMarks(); // they draw over everything: a game high above the zoo turns them off
  for (const c of world.collectibles) {
    c.sprite.visible = c.ring.visible = !!show;
    const wave = Math.sin(time * 2.4 + c.sprite.userData.phase);
    c.sprite.position.y = HOVER_Y + wave * 0.14;
    const s = 1 + wave * 0.15;
    c.ring.scale.set(s, 1, s);
  }
}

export function removeCollectible(id) {
  const world = getWorld();
  if (!world || !world.collectibles) return;
  const i = world.collectibles.findIndex(c => c.id === id);
  if (i < 0) return;
  world.dynamicRoot.remove(world.collectibles[i].sprite, world.collectibles[i].ring);
  world.collectibles.splice(i, 1);
}

/** The collectible under a screen point: its badge or ring, else the marker closest on screen within a few pixels. */
function pickCollectible(clientX, clientY) {
  const world = getWorld(), engine = getEngine();
  if (!engine || !world || !world.collectibles || !world.collectibles.length) return null;
  const { camera, renderer } = engine;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const owner = new Map();
  for (const c of world.collectibles) { owner.set(c.sprite, c); owner.set(c.ring, c); }
  const hits = ray.intersectObjects([...owner.keys()], false);
  if (hits.length) return owner.get(hits[0].object);
  const tol = PICK_TOLERANCE * (document.documentElement.classList.contains('touch') ? 1.5 : 1); // fingers are less precise
  let best = null, bestD = tol;
  for (const c of world.collectibles) {
    v3.copy(c.sprite.position).project(camera);
    if (v3.z > 1 || v3.z < -1) continue;
    const d = Math.hypot(r.left + (v3.x + 1) / 2 * r.width - clientX, r.top + (1 - v3.y) / 2 * r.height - clientY);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

/**
 * A tap on a collectible: picked up at once when in range, else the player walks over and picks it
 * up on arrival (any movement input cancels the walk). Returns what happened ('collect', 'walk',
 * 'far', 'unreachable') or null when the tap was not on a collectible, so the caller can show a hint.
 */
export function tapCollectible(clientX, clientY) {
  const a = app.player, world = getWorld();
  if (!Profile.online || !a || Games.focus() || (a.busy && !a.busy.cancelOnMove)) return null; // not in a game's focus mode (hide and seek)
  const c = pickCollectible(clientX, clientY);
  if (!c) return null;
  const p = a.g.position, d = Math.hypot(c.x - p.x, c.z - p.z);
  if (d <= PICKUP_RANGE) { Network.send(MSG.COLLECT, { id: c.id }); return 'collect'; }
  if (d > WALK_RANGE) return 'far';
  const t = (d - STOP_SHORT) / d;
  // Round fences and pens on the way (the map's route grid), not straight into them: a straight walk
  // pushed against a fence until the player took the stick. Plain ground: the straight line, as before.
  let route = [{ x: p.x + (c.x - p.x) * t, z: p.z + (c.z - p.z) * t }];
  const plan = AutoWalk.pick(c.x, c.z);
  AutoWalk.clearPending();
  if (plan && plan.error) return 'unreachable';
  if (plan && plan.path && plan.path.length > 2) route = plan.path.slice(1);
  a.busy = {
    route, cancelOnMove: true,
    then: () => {
      a.busy = null;
      if (world.collectibles && world.collectibles.includes(c)) Network.send(MSG.COLLECT, { id: c.id });
    }
  };
  return 'walk';
}

function nearest(a) {
  const world = getWorld();
  if (!world || !world.collectibles) return null;
  const p = a.g.position;
  let best = null, bestD = PICKUP_RANGE;
  for (const c of world.collectibles) {
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

// Finds go to the finds store (Túi đồ › Vật phẩm › Đồ nhặt), which has no slots: a pickup is never refused for space
Registry.defineAction({
  id: 'collect', label: a => {
    const c = nearest(a);
    return c ? tt('play.nhat', { p0: gameData.items[c.item].name.toLowerCase() }) : tt('play.nhat2');
  },
  prompt: a => Profile.online && !!nearest(a), priority: 12, mounted: true, // (a pick-up is done from the saddle)
  near: a => { const c = nearest(a), p = a.g.position; return c ? Math.hypot(c.x - p.x, c.z - p.z) : Infinity; },
  run(a) {
    const c = nearest(a);
    if (!c) return;
    Network.send(MSG.COLLECT, { id: c.id });
  }
});
