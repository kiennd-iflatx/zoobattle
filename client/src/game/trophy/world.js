/**
 * The yard's trophies and the fence slippers in the world: built from the server's 'look' (everyone in the home sees it), lazily (the
 * models and the sparkle come only once something stands there), on the home's own slab at homestead metres + its origin.
 *   showYard(look) / dropYard() / trophyAtRay(origin, dir) (the finger's ray against each trophy's box and the fence → { id } | { slippers } | null)
 * No frame hook while nothing stands; with something there, one hook, a sparkle every few seconds on one trophy and the wobble of a tap.
 */
import gameData from '@shared/game-data';
import { getWorld } from '../state.js';
import { app } from '../player.js';
import { onFrame } from '../frame-hooks.js';
import { fxSparks } from '../fx.js';
import { homesteadState } from '../homestead/index.js';
import { Settings } from '../settings.js';
import { boxOfTrophy, pickBoxes } from './hit.js';
import * as THREE from 'three';

const T = gameData.trophy;
const SPARK_EVERY = 2.4, SLIPPERS = '@slippers';
const calm = () => Settings.get('reduceMotion');
let live = null; // { h, world, root, y, stand: Map id → { g, top, x, z, wob }, slip: { g, list, n, plate } | null, stop, next }
let models = null;
const loadModels = () => models || (models = import('./models.js'));

async function homeDrawn() {
  for (let i = 0; i < 40; i++) { const h = homesteadState(); if (h && app.player && h.world === getWorld()) return h; await new Promise(r => setTimeout(r, 250)); }
  return null;
}

function start(h) {
  const root = new THREE.Group();
  root.position.set(h.origin.x, h.data.slab.height, h.origin.z);
  h.world.dynamicRoot.add(root);
  live = { h, world: h.world, root, y: h.data.slab.height, stand: new Map(), slip: null, stop: null, next: 0 };
  live.stop = onFrame('trophyYard', (dt, now) => {
    if (!live || getWorld() !== live.world || homesteadState() !== live.h) { dropYard(); return; }
    tick(dt, now / 1000);
  });
}

function tick(dt, t) {
  for (const s of live.stand.values()) {
    if (s.wob > 0) { // a tap: a hop, a squash-and-stretch and a shake that dies away
      s.wob = Math.max(0, s.wob - dt);
      const k = s.wob / 0.7, hop = Math.sin(k * Math.PI);
      s.body.rotation.z = Math.sin(s.wob * 34) * 0.16 * k; s.body.position.y = hop * 0.14;
      s.body.scale.set(1 + hop * 0.1, 1 + hop * 0.2, 1 + hop * 0.1);
    } else if (s.body.rotation.z || s.body.position.y) { s.body.rotation.z = 0; s.body.position.y = 0; s.body.scale.setScalar(1); }
  }
  if (live.slip && live.slip.swing > 0) {
    live.slip.swing = Math.max(0, live.slip.swing - dt);
    live.slip.list.forEach((g, i) => { g.rotation.z = 0.08 + Math.sin(t * 9 + i) * 0.35 * (live.slip.swing / 1.2); });
  }
  if (!calm() && t >= live.next && live.stand.size) {
    live.next = t + SPARK_EVERY + Math.random();
    const ids = [...live.stand.keys()], s = live.stand.get(ids[Math.floor(Math.random() * ids.length)]);
    fxSparks(live.h.origin.x + s.x + (Math.random() - 0.5) * 0.4, live.y + s.top * (0.7 + Math.random() * 0.4), live.h.origin.z + s.z, { count: 3, color: 0xfff3b0, speed: 0.6, up: 0.8, dur: 0.7, size: 0.7, glow: 1, min: 2 });
  }
}

/** What the server says stands: built once the home stands, then kept up to date (only the changes). */
export async function showYard(look) {
  const [h, m] = await Promise.all([homeDrawn(), loadModels()]);
  if (!h || h !== homesteadState()) return;
  const any = (look.placed && look.placed.length) || look.slippers > 0;
  if (!live || live.h !== h) { dropYard(); if (!any) return; start(h); }
  for (const [id, s] of live.stand) if (!look.placed.some(p => p.id === id)) { live.root.remove(s.g); live.stand.delete(id); }
  for (const p of look.placed) {
    let s = live.stand.get(p.id);
    if (!s) {
      const b = m.buildTrophy(p.id);
      if (!b) continue;
      s = { g: b.g, body: b.body, top: b.top, x: 0, z: 0, wob: 0 };
      live.root.add(b.g); live.stand.set(p.id, s);
    }
    s.x = p.x; s.z = p.z; s.g.position.set(p.x, 0, p.z); s.g.rotation.y = p.yaw || 0;
  }
  hang(look.slippers || 0, m);
}

/** The slippers on the fence (at most trophy.slippers.shown) and the board with the real count. */
function hang(n, m) {
  const S = T.slippers, shown = Math.min(n, S.shown);
  if (live.slip && live.slip.n === n) return;
  if (live.slip) { live.root.remove(live.slip.g); live.slip.plate.material.dispose(); }
  if (!n) { live.slip = null; return; }
  const g = new THREE.Group(), list = [];
  for (let i = 0; i < shown; i++) {
    const sl = m.buildSlipper();
    sl.position.set(S.at[0] + S.step[0] * i, 1.0, S.at[1] + S.step[1] * i);
    sl.rotation.y = -Math.PI / 2; // facing the yard (west)
    g.add(sl); list.push(sl);
  }
  const plate = m.numberPlate(n);
  plate.position.set(S.at[0] - 0.1, 1.9, S.at[1] - S.step[1] * 0 + S.step[1] * (Math.max(shown, 1) - 1) / 2);
  g.add(plate);
  live.root.add(g);
  live.slip = { g, list, n, plate, swing: 0 };
}

export function dropYard() {
  if (!live) return;
  live.stop && live.stop();
  live.root.traverse(o => { if (o.isSprite) o.material.dispose(); });
  if (live.root.parent) live.root.parent.remove(live.root);
  live = null;
}

/** The finger's ray (world origin + direction) against each placed trophy's own box (any visible part counts) and the slippers' fence: what it strikes first. */
export function trophyAtRay(o, d) {
  if (!live) return null;
  const boxes = [];
  for (const [id, s] of live.stand) boxes.push({ id, box: boxOfTrophy({ x: live.h.origin.x + s.x, z: live.h.origin.z + s.z }, s.top, live.y) });
  if (live.slip) {
    const S = T.slippers, last = Math.min(live.slip.n, S.shown) - 1, x0 = live.h.origin.x + S.at[0], z0 = live.h.origin.z + S.at[1], z1 = z0 + S.step[1] * last;
    boxes.push({ id: SLIPPERS, box: { min: [x0 - 0.35, live.y + 0.6, Math.min(z0, z1) - 0.3], max: [x0 + 0.35, live.y + 2.2, Math.max(z0, z1) + 0.3] } });
  }
  const id = pickBoxes(o, d, boxes);
  return id === SLIPPERS ? { slippers: live.slip.n } : id ? { id } : null;
}
/** The wobble of a tap on a trophy (or the slippers when `id` is null). */
export function wobble(id) {
  if (!live) return;
  if (!id) { if (live.slip) live.slip.swing = 1.2; return; }
  const s = live.stand.get(id);
  if (s) s.wob = 0.7;
}
/** Where a trophy stands in the world (for its sparks). */
export function spotOf(id) { const s = live && live.stand.get(id); return s ? { x: live.h.origin.x + s.x, y: live.y + s.top, z: live.h.origin.z + s.z } : null; }
/** The yard's metres of a world point (the player's place), or null away from a home. */
export function yardPoint(x, z) { const h = homesteadState(); return h && h.world === getWorld() ? { x: x - h.origin.x, z: z - h.origin.z } : null; }
