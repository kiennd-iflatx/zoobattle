/** Taps on the ground of the world (app.js tapToWalk): a feature may take one before it becomes a walk. A leaf. */
let takers = [];
/** `fn(x, z)` → true when the tap is its own; `first`: asked before the others (a thing standing where another feature
 *  also takes taps: Sở Thú's portal in the home's gate). @returns the function that stops it */
export function onGroundTap(fn, { first = false } = {}) {
  takers = first ? [fn, ...takers] : [...takers, fn];
  return () => { takers = takers.filter(f => f !== fn); };
}
export function groundTapTaken(x, z) { for (const fn of takers) if (fn(x, z)) return true; return false; }

/** Taps on a person in the world (app.js: someone else's body under the pointer): `fn(model)` → true when it is its own. */
let personTakers = [];
export function onPersonTap(fn) { personTakers = [...personTakers, fn]; return () => { personTakers = personTakers.filter(f => f !== fn); }; }
export function personTapTaken(model) { for (const fn of personTakers) if (fn(model)) return true; return false; }

/** Taps by where the finger is on the screen (app.js tapToWalk, asked BEFORE the ground point is worked out): `fn(px, py)` in CSS px → true when it is its own
 *  (a thing the player taps on its body, not on the ground under it: my Linh Thú). @returns the function that stops it */
let screenTakers = [];
export function onScreenTap(fn) { screenTakers = [...screenTakers, fn]; return () => { screenTakers = screenTakers.filter(f => f !== fn); }; }
/** `limit`: only a thing nearer the camera than this (m along the finger's ray) may take it (app.js: a person already struck on it). */
export function screenTapTaken(px, py, limit = Infinity) { for (const fn of screenTakers) if (fn(px, py, limit)) return true; return false; }
