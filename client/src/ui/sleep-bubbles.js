/**
 * Sleep bubbles — a floating 💤 over sleeping animals near the player.
 *
 * A fixed pool of MAX elements, given to the sleeping animals on screen nearest the player, so
 * the cost stays that of a few name tags however many animals sleep at night.
 */
import * as THREE from 'three';
import { Settings } from '../game/settings.js';
import { setIcon } from './icons.js';
import { viewport } from './dom.js';

const MAX = 6;
const RANGE = 18;       // m from the player
const SHOW_FROM = 0.6;  // a.sleep above this: clearly asleep, not just lying down

const layer = document.createElement('div');
layer.className = 'sleepBubbles';
layer.setAttribute('aria-hidden', 'true');
document.body.append(layer);
const pool = Array.from({ length: MAX }, (_, i) => {
  // The span is placed over the head; its <i> does the bobbing, so the two transforms do not clash
  const e = document.createElement('span'), z = document.createElement('i');
  setIcon(z, '💤');
  z.style.animationDelay = `${-i * 0.37}s`; // not all bobbing in step
  e.append(z);
  e.hidden = true;
  layer.append(e);
  return e;
});

const _v = new THREE.Vector3();
let reduceMotion = !!Settings.get('reduceMotion');
Settings.on(k => { if (k === 'reduceMotion') { reduceMotion = !!Settings.get('reduceMotion'); layer.classList.toggle('still', reduceMotion); } });
layer.classList.toggle('still', reduceMotion);

/**
 * Per frame.
 * @param {object|null} world null outside the game
 * @param {object|null} me the player's agent
 * @param {THREE.Camera} camera
 */
export function updateSleepBubbles(world, me, camera) {
  let used = 0;
  if (world && me) {
    const p = me.g.position;
    const sleepers = [];
    for (const a of world.animals) {
      if (a.state !== 'sleep' || (a.sleep || 0) < SHOW_FROM || !a.g.visible) continue;
      const d = Math.hypot(a.g.position.x - p.x, a.g.position.z - p.z);
      if (d < RANGE) sleepers.push([d, a]);
    }
    sleepers.sort((x, y) => x[0] - y[0]);
    const w = viewport.w, h = viewport.h;
    for (let i = 0; i < sleepers.length && used < MAX; i++) {
      const a = sleepers[i][1];
      (a.head || a.g).getWorldPosition(_v);
      _v.y += 0.5 * (a.s || 1);
      _v.project(camera);
      if (Math.abs(_v.x) > 1 || Math.abs(_v.y) > 1) continue;
      const e = pool[used++];
      e.hidden = false;
      e.style.transform = `translate(${((_v.x + 1) / 2 * w).toFixed(1)}px, ${((1 - _v.y) / 2 * h).toFixed(1)}px)`;
      e.style.opacity = String(Math.min(1, (a.sleep - SHOW_FROM) / (1 - SHOW_FROM) * 1.5));
    }
  }
  for (let i = used; i < MAX; i++) if (!pool[i].hidden) pool[i].hidden = true;
}
