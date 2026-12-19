/**
 * Zones — Zone ground rendering, per-zone lighting, and minimap icons.
 * Zones are open (no fences, no level gates). Distinguished by ground color,
 * vegetation, and lighting.
 */
import { whileFrame } from './frame-hooks.js';
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { GRID, C } from './config.js';
import { kit } from '../engine/kit.js';
import { blendGroundSteps, SUB } from './ground-blend.js';
import { getEngine, getWorld } from './state.js';
import { Profile } from './profile-state.js';
import { Registry } from '../engine/registry.js';
import { seatView } from './player.js';
import '../ui/icons.js';
import './zone-icons.js';

let _UI = null;
export function setUI(ui) { _UI = ui; }

const { CELL, ORIGIN_X, ORIGIN_Z } = GRID;
const wx = gx => ORIGIN_X + gx * CELL;
const wz = gz => ORIGIN_Z + gz * CELL;

/* ── Zone grid (cell ownership) ────────────────────────────────── */
const W = GRID.W, H = GRID.H;
const zoneGrid = Array.from({ length: H }, () => Array(W).fill(null));
for (const z of gameData.zones) {
  for (const [rx, rz, w, h] of z.rects) {
    for (let gz = rz; gz < rz + h && gz < H; gz++)
      for (let gx = rx; gx < rx + w && gx < W; gx++)
        zoneGrid[gz][gx] = z.id;
  }
}

/* ── Zone lookup data ──────────────────────────────────────────── */
const ZONES_BY_ID = new Map();
const ZONES = gameData.zones.map(z => {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const [gx, gz, w, h] of z.rects) {
    const x1 = gx, z1 = gz, x2 = gx + w, z2 = gz + h;
    if (x1 < minX) minX = x1;
    if (z1 < minZ) minZ = z1;
    if (x2 > maxX) maxX = x2;
    if (z2 > maxZ) maxZ = z2;
  }
  const zone = {
    ...z,
    x1: wx(minX), z1: wz(minZ), x2: wx(maxX), z2: wz(maxZ),
  };
  ZONES_BY_ID.set(z.id, zone);
  return zone;
});

/** Zone containing a world position, or null on the open ground between zones. */
export function zoneAt(x, z) {
  const gx = Math.floor((x - ORIGIN_X) / CELL);
  const gz = Math.floor((z - ORIGIN_Z) / CELL);
  if (gx < 0 || gz < 0 || gx >= W || gz >= H) return null;
  const id = zoneGrid[gz][gx];
  return id ? ZONES_BY_ID.get(id) : null;
}

const GRASSY_ZONES = new Set(['plaza', 'stage', 'savanna', 'forest', 'tropical', 'temperate', 'wetland', 'farm', 'aquarium']);

/** Narrow a world's "is this grass" test: ice and indoor floors are not somewhere to lie down. */
export function grassOnlyInGrassyZones(isGrass) {
  return (x, z) => {
    const zone = zoneAt(x, z);
    return isGrass(x, z) && (!zone || GRASSY_ZONES.has(zone.id));
  };
}

/* ── Ground rendering ──────────────────────────────────────────── */

/**
 * The ground of every zone as one flat mesh of 0.6 m tiles in vertex colours (ground-blend.js picks
 * them): where two grounds meet, or a zone meets the open lawn, the colours step into each other in a
 * ragged band; paving stays a hard edge. Tiles the colour of the lawn underneath are left out.
 */
let groundMat = null;
/** Grounds whose colour never mixes with a neighbour's (a mixed tile would look muddy): snow dithers instead. */
const PURE_GROUNDS = new Set(['arctic']);
let blendMemo = null; // the last blend: the same piece of the zoo again (back from a trip) does not blend again
function* buildGround(root, paths, wall = null) {
  const grounds = [{ color: C.GRASS, mix: true }, ...ZONES.map(z => ({ color: Number(z.ground), mix: !PURE_GROUNDS.has(z.id) }))];
  const index = new Map(ZONES.map((z, i) => [z.id, i + 1]));
  // a piece cut out of the zoo (meta.cut): its zones' grounds stop at its own wall, the lawn runs on outside
  const inside = wall ? (gx, gz) => gx >= wall[0] && gz >= wall[1] && gx < wall[0] + wall[2] && gz < wall[1] + wall[3] : () => true;
  const memoKey = (wall ? wall.join(',') : '') + '|' + (paths ? paths.map(r => r.map(k => (k ? 1 : 0)).join('')).join('/') : '');
  let blend = blendMemo && blendMemo.key === memoKey ? blendMemo.value : null;
  if (!blend) {
    blend = yield* blendGroundSteps({
      W, H, grounds,
      groundAt: (gx, gz) => (inside(gx, gz) ? index.get(zoneGrid[gz][gx]) || 0 : 0),
      isPath: (gx, gz) => !!(paths && paths[gz] && paths[gz][gx]),
    });
    blendMemo = { key: memoKey, value: blend };
  }
  const { cols, rows, color } = blend;
  const T = CELL / SUB, Y = 0.02; // top at +0.02: below pen floors (+0.04), so the two never z-fight
  const pos = [], col = [], c = new THREE.Color();
  for (let tz = 0; tz < rows; tz++) {
    if (tz % 32 === 31) yield;
    for (let tx = 0; tx < cols;) {
      const hex = color[tz * cols + tx];
      let end = tx + 1;
      while (end < cols && color[tz * cols + end] === hex) end++;
      if (hex !== C.GRASS) {
        const x1 = ORIGIN_X + tx * T, x2 = ORIGIN_X + end * T, z1 = ORIGIN_Z + tz * T, z2 = z1 + T;
        pos.push(x1, Y, z1, x1, Y, z2, x2, Y, z2, x1, Y, z1, x2, Y, z2, x2, Y, z1);
        c.setHex(hex);
        for (let i = 0; i < 6; i++) col.push(c.r, c.g, c.b);
      }
      tx = end;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  if (!groundMat) groundMat = kit.toonMat({ color: 0xffffff, vertexColors: true });
  const m = new THREE.Mesh(g, groundMat);
  m.castShadow = false; m.receiveShadow = true;
  m.userData.baked = true; // already one mesh: bakeStatic leaves it, disposeBaked frees the geometry
  root.add(m);
}

/* ── Fog of War overlay ────────────────────────────────────────── */
const fogMeshes = new Map(); // zoneId → THREE.Group of overlay boxes

function buildFogOverlay(zone, parent) {
  // Dark semi-transparent boxes covering each of the zone's rectangles
  const mat = kit.toonMat({
    color: 0x111118, transparent: true, opacity: 0.7,
    depthWrite: false, flatShading: false,
  });
  const group = new THREE.Group();
  for (const [gx, gz, w, h] of zone.rects) {
    const x1 = wx(gx), z1 = wz(gz), x2 = wx(gx + w), z2 = wz(gz + h);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, 0.5, z2 - z1), mat);
    mesh.position.set((x1 + x2) / 2, 0.3, (z1 + z2) / 2);
    mesh.renderOrder = 100;
    group.add(mesh);
  }
  group.userData.mat = mat;
  parent.add(group);
  fogMeshes.set(zone.id, group);
}

function clearFog(zoneId, instant = false) {
  const group = fogMeshes.get(zoneId);
  if (!group) return;
  // Fade out animation (a zone the player appears in is lifted at once: no dark first frame)
  const mat = group.userData.mat;
  const start = performance.now();
  function fade() {
    const t = instant ? 1 : Math.min(1, (performance.now() - start) / 800);
    mat.opacity = 0.7 * (1 - t);
    if (t < 1) return true;
    if (group.parent) group.parent.remove(group);
    group.children.forEach(m => m.geometry.dispose());
    mat.dispose();
    fogMeshes.delete(zoneId);
    return false;
  }
  if (instant) fade(); else whileFrame('fogFade', fade);
}

/**
 * Add zone visuals to a world being built, as a generator (engine/build-queue.js: the ground is blended and meshed over
 * several slices). `paths` = the map's path grid [gz][gx] (paving keeps hard edges).
 * @returns the controller stored on world.zoneCtl
 */
export function* attachZonesSteps(world, meta, paths) {
  const cut = !!(meta && meta.cut && meta.enclosure); // a piece of the zoo: no fog of war (what lies outside its wall is not there)
  yield* buildGround(world.staticRoot, paths, cut ? meta.enclosure : null);
  // Fog of war: cover undiscovered zones
  const p = Profile.state;
  const discovered = (p && p.discoveredZones) || ['plaza']; // plaza always visible
  for (const zone of ZONES) {
    if (!cut && !discovered.includes(zone.id)) {
      buildFogOverlay(zone, world.dynamicRoot);
    }
  }
  const ctl = { meta, currentZone: undefined };
  world.zoneCtl = ctl;
  return ctl;
}

/** Per-frame: track the player's zone, show toast on zone change, follow sun. */
export function updateZones(dt, me) {
  if (!me) return;
  const p = me.g.position;
  // The shadow light keeps its 50×50 m box around the player (or what their seat shows) in every world, also one without
  // zones (the village): left behind, nothing near the player would cast a shadow
  const lit = seatView(me) || p;
  getEngine().followSun(lit.x, lit.z);
  const ctl = getWorld() && getWorld().zoneCtl;
  if (!ctl) return;
  const zone = zoneAt(p.x, p.z);
  if (zone !== ctl.currentZone) {
    // The area's name shows with a short glow — not a toast that
    // would slide into the top column over the event banner. `first`: the room just loaded, no glow.
    Registry.emit('zone:entered', zone ? zone.name : null, ctl.currentZone === undefined);
    // Lift fog on first visit
    if (zone && fogMeshes.has(zone.id)) clearFog(zone.id, ctl.currentZone === undefined); // (undefined: the room just loaded)
    ctl.currentZone = zone;
  }
}

/** The zone the player stands in (updateZones), or null; undefined in a world without zones. */
export function currentZone() {
  const ctl = getWorld() && getWorld().zoneCtl;
  return ctl ? (ctl.currentZone || null) : undefined;
}

/* Each zone's icon on a cream disc with the dark edge and a block shadow, painted once per icon size into
   its own little canvas; the map only blits them upright (the map turns with the camera). */
const sprites = new Map();
