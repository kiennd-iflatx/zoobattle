/**
 * World chunks — the built items of a player's world drawn cheaply. A big build (the Safari showcase
 * has 1810 items) drew every box of every item as its own draw call, twice (main pass and shadow
 * pass): 1100–1450 + 1700–3700 draw calls a frame, too much for a weak phone.
 *
 * Here the still items are grouped by area (CHUNK_CELLS × CHUNK_CELLS cells) and the opaque meshes of
 * each area are merged per material (kit.js mergeCopies), plus one shadow-only mesh per area: a few
 * draw calls an area, and areas off camera are culled. Floor tiles cast no shadow (they lie flat).
 *
 * Every item keeps its own group for everything else (picking in build mode, removal, moving, seats,
 * Space points, collision): only its merged meshes are hidden. An area is rebuilt when one of its items
 * is added (lazily, a few areas a frame), or removed / hidden / shown (before the next render).
 * Transparent parts (tank glass) and textured multi-material ones (signs) keep their own meshes.
 *
 * Home batching (`batch`, on unless ?homebatch=0, which keeps the old rules):
 * - an item with moving parts (a toy's rig, a swing's arm) is merged too, all but those parts: markMoving tags
 *   them `userData.live` (kit.js canMerge leaves a live part out) and folds each moving group's own boxes into
 *   one mesh (kit.js mergeParts), so a carousel is a handful of draws, not 140;
 * - the models mergeParts already folded (every decoProp: the floor tiles, flower beds…) join the merge with
 *   their vertex colours (they were drawn one by one, twice: main and shadow pass);
 * - an item's parts left out that never move cast through the static shadow cache (shadow-cache.js), not every frame;
 * - a merged item's matrices are fixed (a still item never moves: a move draws it again), so the frame's world
 *   matrix update skips its hidden parts.
 *
 * Self-contained: player-zoo.js creates one per world and calls add / remove / shown / update / dispose.
 */
import * as THREE from 'three';
import { canMerge, mergeCopies, mergeParts, skipHiddenMatrices } from '../engine/kit.js';
import { staticShadowCaster } from '../engine/shadow-cache.js';
import { Perf } from '../ui/perf-stats.js';
import { runWorldLeave } from '../engine/world-leave.js';

/** Home batching on (the default); `?homebatch=0` keeps the old ways (measuring, or a device it hurts). */
export const HOME_BATCH = (() => { try { return !/[?&]homebatch=0\b/.test(location.search); } catch (_) { return true; } })();

const CHUNK_CELLS = 16;
const LAZY_BUDGET_MS = 4; // per frame, for areas that only gained items (they show their own meshes meanwhile)

/** The area of a stamp: by the centre of its (possibly rotated) footprint. */
export const chunkKey = (gx, gz) => `${Math.floor(gx / CHUNK_CELLS)},${Math.floor(gz / CHUNK_CELLS)}`;

/**
 * A stamp whose prop added seats with moving parts (a swing's arm): it keeps its own meshes with ?homebatch=0.
 * @param {{ pathSeats?: object[], roundSeats?: object[] }} side what the prop added while building
 */
export function seatsMove(side) {
  for (const seat of [...((side && side.pathSeats) || []), ...((side && side.roundSeats) || [])]) {
    for (const v of Object.values(seat)) if (v && v.isObject3D) return true;
  }
  return false;
}

/**
 * Home batching: tag the parts of a stamp that move after the build (`userData.live`, kit.js canMerge leaves them
 * out) and fold each moving group's own still boxes into one mesh. The moving parts are the 3D objects a toy's rig
 * names (world-toys.js addRig: beam, turn, horses, lid, mat, tiles, bulbs, speakers…) and those its seats carry (a
 * swing's arm). A rig mesh the animator recolours (a stage tile) stays a mesh of its own.
 * @param {object|null} rig the stamp's rig (world-toys.js rigOf), if any
 * @param {{ pathSeats?: object[], roundSeats?: object[] }} side what the prop added while building
 * @returns {number} moving parts found
 */
export function markMoving(rig, side) {
  const parts = new Set();
  const take = (v) => {
    if (Array.isArray(v)) { for (const x of v) take(x); return; }
    if (v && v.isObject3D) parts.add(v);
  };
  if (rig) for (const [k, v] of Object.entries(rig)) if (k !== 'root' && k !== 'world' && k !== 'seats') take(v);
  for (const seat of [...((rig && rig.seats) || []), ...((side && side.pathSeats) || []), ...((side && side.roundSeats) || [])]) {
    for (const [k, v] of Object.entries(seat)) if (k !== 'occ' && v && v.isObject3D) take(v);
  }
  for (const o of parts) o.userData.live = true;
  // deepest first: a horse folds its own boxes before the turning deck folds its own
  const depth = (o) => { let d = 0; for (let x = o; x.parent; x = x.parent) d++; return d; };
  for (const o of [...parts].sort((a, b) => depth(b) - depth(a))) {
    const m = o.isMesh ? null : mergeParts(o, null, (x) => !parts.has(x));
    if (m) m.userData.stampGeo = true; // this stamp's own geometry: freed when the stamp goes (remove)
  }
  return parts.size;
}

/**
 * Fixed matrices for a merged still item: the frame's world matrix update stops composing / multiplying them.
 * @returns {boolean} true when everything the item draws is in the merge (nothing of its own left to draw)
 */
function freeze(g) {
  const walk = (o) => { // true: everything under o is merged (hidden), nothing of it moves
    if (o.userData.live) return false;
    let all = !!o.userData.chunked || !(o.isMesh || o.isLight || o.isSprite || o.isLine || o.isPoints);
    for (const c of o.children) if (!walk(c)) all = false;
    if (all && o !== g) { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; o.userData.frozen = true; }
    return all;
  };
  const all = walk(g);
  g.matrixAutoUpdate = false; // a still item never moves: a move draws it again (player-zoo.js), a raid gap rebuilds it
  g.userData.frozen = true;
  return all;
}
function thaw(g) {
  g.traverse((o) => { if (o.userData.frozen) { o.matrixAutoUpdate = true; o.matrixWorldAutoUpdate = true; o.userData.frozen = false; } });
}

/**
 * The still parts of an item drawn on their own (see-through, textured signs) that cast: through the static
 * shadow cache, drawn into the sun's map only when the still world changes (shadow-cache.js).
 */
function stillCasters(g) {
  const walk = (o) => {
    if (o.userData.live || !o.visible) return;
    if (o.isMesh && !o.isSkinnedMesh && o.castShadow && !o.userData.chunked && !o.customDepthMaterial) staticShadowCaster(o, true);
    for (const c of o.children) walk(c);
  };
  walk(g);
}

/**
 * The merged areas of one world. `batch` false (?homebatch=0): the old rules (items with moving parts and
 * mergeParts models drawn one by one, every leftover caster every frame).
 */
export function createWorldChunks(parent, { batch = true } = {}) {
  const holder = new THREE.Group();
  holder.name = 'worldChunks';
  parent.add(holder);
  // The items whose every part is in the merge wait here, out of the drawn tree: neither pass nor the frame's matrix
  // update walks them (a big home: thousands of groups), while build-mode picking (raycasts ignore `visible`),
  // removal and rebuilding still find them where they are (same space as `parent`)
  const parked = skipHiddenMatrices(new THREE.Group());
  parked.name = 'worldChunksParked';
  parked.visible = false;
  parked.matrixAutoUpdate = false;
  if (batch) parent.add(parked);
  const items = new Map();  // stamp id -> { g, key, still, floor }
  const chunks = new Map(); // key -> { ids: Set, meshes: [], dirty: 0 | 1 (lazy) | 2 (before next render) }
  const areaOf = (key) => { let c = chunks.get(key); if (!c) chunks.set(key, c = { ids: new Set(), meshes: [], dirty: 0 }); return c; };

  // The item's meshes that go into the merge (hidden here); parts its prop hid on purpose stay out
  function collect(it, src, noCast) {
    const walk = (o, top) => {
      if (!top && !o.visible && !o.userData.chunked) return;
      if (o.isMesh && (o.userData.chunked || canMerge(o, batch))) {
        o.userData.chunked = true;
        o.visible = false;
        src.push(o);
        if (it.floor) noCast.add(o);
      }
      for (const c of o.children) walk(c, false);
    };
    walk(it.g, true);
  }

  function rebuild(c) {
    const t0 = Perf.now();
    try { rebuildArea(c); } finally { Perf.addExtra('chunk', t0); } // ?stats: areas merged again a second
  }
  function rebuildArea(c) {
    for (const m of c.meshes) { holder.remove(m); m.geometry.dispose(); }
    c.meshes = [];
    c.dirty = 0;
    const src = [], noCast = new Set(), merged = [];
    if (batch) { parent.updateWorldMatrix(true, false); parked.matrixWorld.copy(parent.matrixWorld); }
    for (const id of c.ids) {
      const it = items.get(id);
      if (!it || !it.still || !it.g.visible || !it.g.parent) continue;
      if (batch) thaw(it.g); // fresh matrices (a raid gap sank it)
      it.g.updateMatrixWorld(true);
      collect(it, src, noCast);
      merged.push(it);
    }
    if (batch) {
      for (const it of merged) {
        const home = freeze(it.g) ? parked : parent; // nothing of its own to draw: out of the drawn tree
        if (it.g.parent !== home) home.add(it.g);
        stillCasters(it.g);
      }
    }
    if (!src.length) return;
    c.meshes = mergeCopies(src, holder, (o) => noCast.has(o));
    for (const m of c.meshes) holder.add(m.userData.shadowOnly ? staticShadowCaster(m) : m); // still: shadow-cache.js
  }

  return {
    /** A stamp was drawn: `still` false for one never merged (moving parts with ?homebatch=0). */
    add(id, g, key, { still = true, floor = false } = {}) {
      items.set(id, { g, key, still, floor });
      const c = areaOf(key);
      c.ids.add(id);
      if (still && c.dirty < 1) c.dirty = 1;
    },
    /** A stamp is gone (removed, about to be redrawn): its area loses it before the next render. */
    remove(id) {
      const it = items.get(id);
      if (!it) return;
      items.delete(id);
      it.g.traverse((o) => { if (o.userData.stampGeo) o.geometry.dispose(); }); // markMoving's folded parts
      const c = chunks.get(it.key);
      if (!c) return;
      c.ids.delete(id);
      if (it.still) c.dirty = 2;
    },
    /** The stamp's group was shown or hidden (build mode moving it): redraw its area before the next render. */
    shown(id) {
      const it = items.get(id);
      if (!it || !it.still) return;
      const c = chunks.get(it.key);
      if (c) c.dirty = 2;
    },
    /** Once a frame, before rendering. `lazy` false while the world is still streaming in (no point merging yet). */
    update(lazy = true) {
      for (const c of chunks.values()) if (c.dirty === 2) rebuild(c);
      if (!lazy) return;
      const t0 = performance.now();
      for (const c of chunks.values()) {
        if (c.dirty !== 1) continue;
        rebuild(c);
        if (performance.now() - t0 > LAZY_BUDGET_MS) break;
      }
    },
    dispose() {
      for (const c of chunks.values()) for (const m of c.meshes) m.geometry.dispose();
      for (const it of items.values()) it.g.traverse((o) => { if (o.userData.stampGeo) o.geometry.dispose(); });
      runWorldLeave([holder, parked]); // (before they leave the world's roots: engine/world-leave.js)
      if (holder.parent) holder.parent.remove(holder);
      if (parked.parent) parked.parent.remove(parked);
      chunks.clear();
      items.clear();
    },
    /** For the perf overlay / tests: areas, merged meshes, items merged. */
    stats() {
      let meshes = 0, merged = 0, dirty = 0;
      for (const c of chunks.values()) { meshes += c.meshes.length; if (c.dirty) dirty++; }
      for (const it of items.values()) if (it.still) merged++;
      return { areas: chunks.size, meshes, items: items.size, still: merged, dirty };
    },
  };
}
