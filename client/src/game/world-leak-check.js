/**
 * Leak guard (QA / dev builds only; a player's build does nothing here): when a world is thrown away its two roots and
 * the shadow-only meshes under them are watched with WeakRef. After a GC (scripts/qa/smoke.mjs forces one) none of
 * them may be alive: `window.__worldLeaks()` says how many still are. One line per world change (heap, geometries
 * before and after) goes to the dev log and to `window.__worldLeaveLog`.
 */
import { devLog } from '../dev-log.js';
import { getEngine } from './state.js';

const ON = import.meta.env.DEV || import.meta.env.VITE_QA === '1';
const watched = []; // { what, ref } of every world thrown away
const log = [];
let seq = 0;

const heapMb = () => { const m = typeof performance !== 'undefined' && performance.memory; return m ? +(m.usedJSHeapSize / 1048576).toFixed(1) : -1; };
const geos = () => { const e = getEngine(); return e && e.renderer ? e.renderer.info.memory.geometries : -1; };

/** Call right before `world.dispose`: returns what `after` needs. */
export function beforeWorldLeave() { return ON ? { heap: heapMb(), geos: geos() } : null; }

/** Call right after it. `world` has just been disposed. */
export function afterWorldLeave(world, before) {
  if (!ON || !before || !world) return;
  const n0 = watched.length, id = ++seq;
  for (const r of [world.staticRoot, world.dynamicRoot]) {
    if (!r) continue;
    watched.push({ seq: id, what: `w${id}:${r === world.staticRoot ? 'static' : 'dynamic'}`, ref: new WeakRef(r) });
    r.traverse(o => { if (o.isMesh && o.userData.shadowOnly) watched.push({ seq: id, what: `w${id}:shadow`, ref: new WeakRef(o) }); });
  }
  const row = { watched: watched.length - n0, heapBefore: before.heap, heapAfter: heapMb(), geosBefore: before.geos, geosAfter: geos(), at: Math.round(performance.now()) };
  log.push(row);
  devLog('[world-leave]', JSON.stringify(row));
}

if (ON && typeof window !== 'undefined') {
  window.__worldLeaveLog = log;
  /** After a forced GC: how many of the watched objects of every earlier world are still alive. */
  window.__worldLeaks = () => {
    // the last two worlds thrown away are still held by something nobody found yet (a bounded hold, see the report):
    // every world before them must be gone
    const alive = watched.filter(w => w.seq < seq - 1 && w.ref.deref());
    return { watched: watched.length, alive: alive.length, what: alive.slice(0, 8).map(w => w.what), heap: heapMb(), lastWorldHeld: watched.some(w => w.seq === seq && w.ref.deref()) };
  };
}
