/**
 * The live view's calm camera: the game's own camera framed through app.viewFocus (game/app.js eases to it), following
 * the player of this page slowly, turning round her a little at a time and breathing in and out (rules.js driftAt).
 * A moment that already holds app.viewFocus (a box opening, a photo) keeps it; the live camera takes it back after.
 * Only on the live view's page: it never touches a normal player's camera.
 */
import { app } from '../player.js';
import { getEngine } from '../state.js';
import { onFrame } from '../frame-hooks.js';
import { driftAt } from './rules.js';

const FOLLOW = 1.4; // how fast the frame catches up with her, per second (the app eases on top)

/** Start the camera; returns the stop function. */
export function startCamera() {
  let mine = null, sec = 0, yaw0 = null;
  const stopHook = onFrame('live.camera', (dt) => {
    const me = app.player, eng = getEngine();
    if (!me || !me.g || !eng || app.screen !== 'game') return;
    if (app.viewFocus && app.viewFocus !== mine) return; // another moment holds the frame
    const p = me.g.position;
    if (yaw0 === null) { const c = eng.camera.position, tg = eng.controls.target; yaw0 = Math.atan2(c.x - tg.x, c.z - tg.z); }
    if (!mine || app.viewFocus !== mine) mine = { x: p.x, y: p.y, z: p.z, closer: 1, yaw: yaw0 };
    sec += Math.min(dt, 0.1);
    const k = 1 - Math.exp(-FOLLOW * Math.min(dt, 0.1)), d = driftAt(sec, yaw0);
    mine.x += (p.x - mine.x) * k; mine.z += (p.z - mine.z) * k; mine.y += (p.y - mine.y) * k;
    mine.closer = d.closer; mine.yaw = d.yaw;
    app.viewFocus = mine;
  }, { order: -10 });
  return () => { stopHook(); if (mine && app.viewFocus === mine) app.viewFocus = null; mine = null; };
}
