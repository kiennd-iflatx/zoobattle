/**
 * The live view's pure rules (game/live-view): when it is on, the chat list, the calm camera's drift and the
 * placeholder body's loop. No DOM, no game state: tested in __tests__/live-view.test.js.
 */

/**
 * Whether this page is the live view. On for a resident account (users.is_resident, /auth/me `resident`); on for any
 * account with `?live=1` only in a dev or QA build (`devBuild`), never in production for a normal account.
 * `body`: the placeholder body walks its loop (`body=0` turns it off: the brain drives her later).
 * @returns {{ on: boolean, body: boolean }}
 */
export function liveMode({ resident = false, search = '', devBuild = false } = {}) {
  const q = new URLSearchParams(search || '');
  const on = !!resident || (!!devBuild && q.get('live') === '1');
  return { on, body: on && q.get('body') !== '0' };
}

export const CHAT_MAX = 50;
/** The chat list with one more line at the bottom, the oldest dropped past `max`. Bad lines are ignored (the same list back). */
export function addChat(list, line, max = CHAT_MAX) {
  if (!line || typeof line !== 'object') return list;
  const name = String(line.name == null ? '' : line.name).trim().slice(0, 40);
  const text = String(line.text == null ? '' : line.text).trim().slice(0, 300);
  if (!text) return list;
  const next = list.concat([{ id: line.id != null ? String(line.id) : `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, text }]);
  return next.length > max ? next.slice(next.length - max) : next;
}

/** The calm camera at `sec` seconds: a slow turn round her (`yaw`, radians) and a slow breath in and out (`closer`). */
export const DRIFT = Object.freeze({ turn: 0.035, closer: 1.2, breath: 0.08, breathSec: 46 });
export function driftAt(sec, yaw0 = 0, d = DRIFT) {
  return { yaw: yaw0 + sec * d.turn, closer: d.closer + d.breath * Math.sin(sec * 2 * Math.PI / d.breathSec) };
}

/**
 * The placeholder body's calm loop between a few spots of the homestead (game-data homestead.spots): walk there, then
 * stand / sit a few seconds doing an existing act. `walk` / `at`: live.* text keys for the activity card. A stand-in
 * until the brain drives her: presentation only, no game rule reads these numbers.
 */
export const LOOP = Object.freeze([
  { spot: 'porch', walk: 'live.walkPorch', at: 'live.atPorch', act: 'home_look', sec: 7 },
  { spot: 'bedPumpkin', near: [0, 2.6], walk: 'live.walkGarden', at: 'live.atGarden', act: 'home_water', sec: 8 },
  { spot: 'coop', near: [0.6, -0.6], walk: 'live.walkCoop', at: 'live.atCoop', act: 'home_look', sec: 6 },
  { spot: 'bench', near: [1.4, 0], walk: 'live.walkBench', at: 'live.atBench', sit: true, sec: 10 },
]);
/** Longest a walk may take before the loop moves on (stuck, cancelled by a hand), seconds. */
export const WALK_MAX_SEC = 45;

/** Where step `i` stands in the world: the homestead's origin + its spot (+ `near`, a step aside from a solid), or null. */
export function stepTarget(step, spots, origin) {
  const s = step && spots && spots[step.spot];
  if (!s || !origin) return null;
  const [dx, dz] = step.near || [0, 0];
  return { x: origin.x + s.x + dx, z: origin.z + s.z + dz };
}
