/**
 * The aura of the Linh Thú at home (the yard's: duel/home.js, the pen's: linh-pen/pen-world.js). A Linh Thú is made with
 * `aura: NO_AURA`; here the nearest few (as many as the graphics level allows) put their real aura on, the rest take it off
 * (species-spirit.js makes it at the first pose of one that has none). One loop for every source, so the yard and the pen share
 * the budget. A source is `() => animals[] | null` (null: it is gone, drop it).
 */
import * as THREE from 'three';
import { onFrame } from './frame-hooks.js';
import { app } from './player.js';
import { Settings } from './settings.js';

export const NO_AURA = { position: new THREE.Vector3(), scale: new THREE.Vector3(1, 1, 1), step() {}, free() {} };
// the Linh Thú that wear their aura on each graphics level: the nearest (NEAR_BY m nearer while it has one, so two at about the
// same distance do not take turns), looked at every LOOK_MS; the levels not here: all of them
const GLOWING = { low: 2, medium: 3 }, NEAR_BY = 2, LOOK_MS = 500;
const sources = new Set();
let stop = null, next = 0;

function wear(a, on) {
  if ((a.aura !== NO_AURA) === on) return;
  if (on) { a.aura = a.kept || null; if (a.kept) a.g.add(a.kept); } else { if (a.aura) { a.kept = a.aura; a.g.remove(a.aura); } a.aura = NO_AURA; }
}
function look(dt, now) {
  if (now < next || !app.player) return;
  next = now + LOOK_MS;
  const all = [];
  for (const f of [...sources]) { const list = f(); if (!list) sources.delete(f); else for (const a of list) if (a.def && a.def.aura) all.push(a); }
  if (!sources.size) { stop(); stop = null; return; }
  const most = GLOWING[Settings.get('quality')] ?? Infinity, me = app.player.g.position;
  const far = a => Math.hypot(a.g.position.x - me.x, a.g.position.z - me.z) - (a.aura === NO_AURA ? 0 : NEAR_BY);
  all.sort((a, b) => far(a) - far(b)).forEach((a, i) => wear(a, i < most));
}
/** `list()` gives the Linh Thú of one place; null when the place is gone. */
export function auraSource(list) {
  sources.add(list);
  if (!stop) stop = onFrame('linhAuras', look);
}
