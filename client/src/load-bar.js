/**
 * The first screen's loading bar is a plain script (public/load-bar.js, linked in index.html: it starts while the files
 * still arrive); the game reports the steps of its start here. Nothing happens where the script is not (labs, tests).
 */
const bar = () => (typeof window !== 'undefined' && window.zooLoadBar) || null;
/** A step of the start is done: 'lang' | 'code' | 'world'. */
export function loadStep(name) { const b = bar(); if (b) b.step(name); }
/** The player is in the world: the bar fills up. */
export function loadDone() { const b = bar(); if (b) b.done(); }
/** The start waits for the socket (true) / has it (false): a quiet line under the bar after about 2 s. */
export function loadWaiting(on) { const b = bar(); if (b && b.waiting) b.waiting(!!on); }
