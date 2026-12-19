/**
 * Coins flying out of a pocket (the slap, a caught thief): one small hook so the coin-flight system can
 * take over. emitCoins(x, y, z, amount, opts) does nothing until an emitter is set; the comedy library sets
 * its own placeholder burst (comedy-fx.js coinSpill) at load, and setCoinEmitter(fn) replaces it
 * (setCoinEmitter(null) = no coins at all). opts: { dir: {x, z} the way they fly, model: the victim }.
 */
let emitter = null;
let byDefault = true;

export function setCoinEmitter(fn) { emitter = typeof fn === 'function' ? fn : null; byDefault = false; }
/** The library's own placeholder, set only if nobody set an emitter first. */
export function defaultCoinEmitter(fn) { if (byDefault) emitter = fn; }
export function emitCoins(x, y, z, amount, opts = {}) {
  if (!emitter || !(amount > 0)) return;
  try { emitter(x, y, z, amount, opts); } catch (_) { /* a broken emitter must not stop the gag */ }
}
