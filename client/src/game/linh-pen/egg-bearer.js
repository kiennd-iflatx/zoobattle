/**
 * When an egg of the nest is about to hatch (game-data linhPen.cue.eggSoonMin), one of the owner's Linh Thú keeps by her with a small
 * egg of that rank on its head; the egg trembles when it is ready (the same look as the nest's). One egg mesh at a time, made when
 * the cue starts and taken off when it ends; the check runs a few times a second, nothing per frame but the trembling. Server: none
 * (the pen's look says the eggs, ./pen-cue.js). Not for visitors' homes.
 */
import * as THREE from 'three';
import { onFrame } from '../frame-hooks.js';
import { app } from '../player.js';
import { getWorld } from '../state.js';
import { homesteadState } from '../homestead/index.js';
import { spiritEgg } from '../spirit-egg.js';
import { AnimalAI } from '../ai.js';
import { Settings } from '../settings.js';
import { PenCue } from './pen-cue.js';
import { penMine } from './pen-world.js';

const CHECK_MS = 600, CALL_MS = 9000, STAY_SEC = 30, EGG_M = 0.34; // (EGG_M: its height, metres, as the world sees it)
let carrier = null, egg = null, rarity = null, ready = false, checkAt = 0, callAt = 0;

/** The Linh Thú of the yard nearest to her (one loose in the pen only when no other is out). */
function pick(h) {
  const p = app.player && app.player.g.position;
  if (!p) return null;
  const d = a => Math.hypot(a.g.position.x - p.x, a.g.position.z - p.z) + (a._pen ? 1000 : 0);
  return h.mine.animals.filter(a => a.isSpirit && a.g && a.g.parent && a.g.visible).sort((a, b) => d(a) - d(b))[0] || null;
}
function drop() {
  if (egg) { egg.g.removeFromParent(); egg = null; }
  carrier = null; rarity = null; ready = false;
}
function carry(an, tier) {
  drop();
  egg = spiritEgg(tier);
  egg.g.traverse(o => { o.castShadow = false; });
  const s = an.g.scale.x || 1, box = new THREE.Box3().setFromObject(an.g);
  egg.g.scale.multiplyScalar(EGG_M / egg.top / s); // (the egg's own size, whatever the animal's)
  egg.g.position.set(0, (box.max.y - an.g.position.y) / s, 0);
  an.g.add(egg.g);
  carrier = an; rarity = tier;
}

export function initEggBearer() {
  onFrame('linhEggBearer', (dt, now) => {
    if (egg && carrier) { egg.update(now / 1000); egg.g.rotation.z = ready && !Settings.get('reduceMotion') ? Math.sin(now / 1000 * 9) * 0.12 * Math.max(0, Math.sin(now / 1000 * 1.4)) : 0; } // (ready: it trembles now and then)
    if (now < checkAt) return;
    checkAt = now + CHECK_MS;
    const h = homesteadState(), cue = penMine() && h && getWorld() === h.world ? PenCue.get() : null, e = cue && cue.egg;
    if (!e) { if (egg) drop(); return; }
    if (carrier && (!carrier.g.parent || !h.mine.animals.includes(carrier))) drop(); // (it went: the pen took it, another room)
    if (!carrier || rarity !== e.rarity) { const an = pick(h); if (!an) { drop(); return; } carry(an, e.rarity); }
    egg.cracks(e.ready ? 0.6 : 0);
    ready = e.ready;
    if (now > callAt) { callAt = now + CALL_MS; AnimalAI.callAnimal(carrier, STAY_SEC); } // it keeps by her
  });
}
