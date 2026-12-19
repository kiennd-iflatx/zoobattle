/**
 * The placeholder body (until a brain drives her): in her own home, the player of this page walks a calm loop between a
 * few homestead spots (rules.js LOOP), and at each stands a few seconds doing an existing act (home_look, home_water)
 * or sits on the bench. Walking is AutoWalk's (the tap-to-walk path: the same steps as by hand, so the server's
 * move-guard sees a normal walk); the act is an overlay (ai.js tickOverlay), the seat Player.sitAt. Each step tells
 * the activity card what she does (`say(text)`).
 */
import { app, Player } from '../player.js';
import { getWorld } from '../state.js';
import { Games } from '../games.js';
import { AutoWalk } from '../auto-walk.js';
import { homesteadState } from '../homestead/index.js';
import { onFrame } from '../frame-hooks.js';
import { t } from '../../i18n.js';
import { LOOP, WALK_MAX_SEC, stepTarget } from './rules.js';

const SEAT_M = 3.5; // a free seat this near the bench spot
const RETRY_SEC = 3; // a step that could not start: the next one after this

/** A free seat near (x, z), or null. */
function seatNear(world, x, z) {
  let best = null, bd = SEAT_M;
  for (const list of [world.pathSeats, world.roundSeats, world.standSeats]) for (const s of list || []) {
    if (s.occ) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
/** Off the seat the way the game's own stand-up does it (player.js standUp): back to its front, then free. */
function standUp(me) {
  const s = me.seat;
  if (s && s.occ === me) s.occ = null;
  me.seat = null;
  me.state = 'stand';
  if (s) me.busy = { route: [{ x: s.ax, z: s.az }] };
}

/**
 * Start the loop. `say(text)`: the activity card. `home()`: this page is in its own home now. Returns the stop function.
 */
export function startBody({ say, home }) {
  let i = -1, phase = 'next', left = 0;
  const ready = () => {
    const me = app.player, h = homesteadState();
    return !!(me && me.g && app.screen === 'game' && home() && h && h.world === getWorld() && !Games.playing() && !app.link);
  };
  const stopHook = onFrame('live.body', (dt) => {
    if (!ready()) { if (phase !== 'next') { phase = 'next'; left = RETRY_SEC; } return; }
    const me = app.player, h = homesteadState(), step = LOOP[Math.max(0, i)];
    left -= Math.min(dt, 0.25);
    if (phase === 'next') {
      if (left > 0) return;
      if (me.state === 'sit') { standUp(me); phase = 'up'; left = 8; return; }
      if (me.busy) return; // (getting up: the route to the seat's front)
      i = (i + 1) % LOOP.length;
      const s = LOOP[i], to = stepTarget(s, h.data.spots, h.origin);
      const plan = to && AutoWalk.pick(to.x, to.z);
      if (!plan || plan.error || !AutoWalk.go({ quiet: true })) { left = RETRY_SEC; return; }
      say(t(s.walk));
      phase = 'walk'; left = WALK_MAX_SEC;
      return;
    }
    if (phase === 'up') { if (!me.busy || left <= 0) { phase = 'next'; left = 0; } return; }
    if (phase === 'walk') {
      if (AutoWalk.walking && left > 0) return;
      if (AutoWalk.walking) AutoWalk.cancel(null);
      const to = stepTarget(step, h.data.spots, h.origin), seat = step.sit && to ? seatNear(h.world, to.x, to.z) : null;
      if (seat) Player.sitAt(me, seat);
      else me.overlay = { id: 'live:' + (step.act || 'home_look'), act: step.act || 'home_look', t: step.sec };
      say(t(step.at));
      phase = 'stay'; left = step.sec;
      return;
    }
    if (phase === 'stay' && left <= 0) { phase = 'next'; left = 0; }
  });
  return () => { stopHook(); if (AutoWalk.walking) AutoWalk.cancel(null); };
}
