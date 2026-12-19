/**
 * One place that runs when a world is thrown away (home <-> Sở Thú, a duel, a rejoin): every module that keeps
 * meshes or geometries of a world in a module-level Set / Map / WeakMap / array registers what to forget of that
 * world here. The hook gets the world's two roots and drops ONLY what stood under them: shared caches (models,
 * materials, textures, atlases) are used by the next world too and are never touched here.
 *   onWorldLeave(fn(roots))   register once, at module load
 *   runWorldLeave(roots)      World.dispose calls it (roots = [staticRoot, dynamicRoot]) after the scene let go
 * A part that takes a subtree out of the world BEFORE World.dispose (homestead detach, world-chunks dispose) calls it
for that subtree first: once off the roots, a parent walk can no longer find it.
A leaf: imports nothing.
 */
const hooks = [];
export function onWorldLeave(fn) { hooks.push(fn); }
export function runWorldLeave(roots) {
  for (const fn of hooks) {
    for (const r of roots) { if (!r) continue; try { fn(r); } catch (e) { console.error('world-leave', e); } } // (one root failing never skips the other)
  }
}
