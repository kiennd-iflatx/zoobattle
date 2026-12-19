/**
 * Mutable shared state — holds references that change at runtime.
 * Modules import getters/setters instead of direct variables.
 */

/** @type {import('./world.js').World | null} */
let world = null;
/** @type {ReturnType<import('../engine/engine.js').createEngine> | null} */
let engine = null;

export function getWorld() { return world; }
export function setWorld(w) { world = w; }
const worldIds = new WeakMap();
let nextWorldId = 1;
/** A world's serial (0 for none). A module that must tell "is this the world I saw" keeps THIS number, never the world: a world held by a module variable stays alive after it is thrown away (world-leak-check.js). */
export function worldSerial(w) { if (!w) return 0; let id = worldIds.get(w); if (!id) worldIds.set(w, id = nextWorldId++); return id; }
export function getEngine() { return engine; }
export function setEngine(e) { engine = e; }
