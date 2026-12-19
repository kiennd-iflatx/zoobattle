/**
 * coinBurst(source, amount, opts) for any module, with no dependencies: the coin juice (game/coin-juice.js,
 * three.js, the 2D layer) registers itself here when it loads (multiplayer.js imports it), so panels and
 * pure-ish UI modules can ask for a burst without pulling the 3D in (and stay unit-testable).
 * Before it loads (tests, the menu) a burst does nothing and returns ''.
 */
let impl = null;

/** coin-juice.js hands its burst over once. */
export function setCoinBurst(fn) { impl = typeof fn === 'function' ? fn : null; }

/** See game/coin-juice.js coinBurst. @returns {string} the burst size ('s'…'xl') or '' */
export function coinBurst(source, amount, opts) { return impl ? impl(source, amount, opts) : ''; }
