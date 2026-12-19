/**
 * Her Linh Thú in the yard: it can be petted (the hand button, Space); the newcomer's scenario (game/intro) lights the first
 * one up and has it petted. The animals themselves are the hunt's yard (game/duel/home.js: `isSpirit`).
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { Registry } from '../../engine/registry.js';
import { Network } from '../../network.js';
import { Sound } from '../../audio/sound.js';
import { getWorld } from '../state.js';
import { app } from '../player.js';
import { AnimalAI } from '../ai.js';
import { onFrame } from '../frame-hooks.js';
import { fxSparks } from '../fx.js';
import { headingTo } from '../util.js';
import { homesteadState } from '../homestead/index.js';
import { t } from '../../i18n.js';
import { Quest } from './state.js';
import * as Hooks from '../feature-hooks.js';

const KIND = 'beast_pet', LOOK_MS = 250, SPARK_MS = 1400, CALL_MS = 9000, STAY_SEC = 30, REACH = 0.9;
let mine = false; // the home is hers
let point = null, beast = null; // the point that follows the beast in reach
let doing = 'pet', lit = null, glow = null, lookAt = 0, sparkAt = 0, callAt = 0;

// (the bag may be empty: the press then says where food comes from and walks to the garden, game/linh-pen)
const feeding = () => !!beast && !document.body.classList.contains('intro-on') && !!Hooks.call('linh.canFeed', false, beast);
const beasts = h => h.mine.animals.filter(a => a.isSpirit && a.g && gameData.spirits.species[a.type]);
/** The first Linh Thú (the one the newcomer is given), where it stands. */
export function firstBeast() {
  const h = homesteadState(), id = Quest.state && Quest.state.beast;
  return (h && mine && beasts(h).find(a => a.type === id)) || null;
}
/** Lights one up (a ring, sparks; it keeps by her); none = out. */
export function lightBeast(an) { lit = an || null; }
/** The point that stands for the beast in reach (none: not near it yet). */
export const petPoint = an => (beast === an ? point : null);

function follow(h) {
  const p = app.player.g.position, world = getWorld();
  const d = a => Math.hypot(a.g.position.x - p.x, a.g.position.z - p.z);
  beast = beasts(h).sort((a, b) => d(a) - d(b))[0] || null;
  const at = point && world.points.includes(point);
  if (!beast) { if (at) world.points.splice(world.points.indexOf(point), 1); return; }
  if (!point) point = { kind: KIND, x: 0, z: 0, rect: null, face: 0, occ: null };
  const q = beast.g.position, r = Math.max(REACH, beast.r || 0);
  point.x = q.x; point.z = q.z; point.rect = [q.x - r, q.z - r, q.x + r, q.z + r]; // (an area: she pets it from where she stands)
  point.face = headingTo(q.x - p.x, q.z - p.z);
  if (!at) { world.points.push(point); if (!h.mine.points.includes(point)) h.mine.points.push(point); }
}

function shine(on, now) {
  if (!on) { if (glow) { glow.removeFromParent(); glow.geometry.dispose(); glow.material.dispose(); glow = null; } return; }
  const g = on.g.position;
  if (!glow) {
    const geo = new THREE.RingGeometry(0.62, 0.8, 28); geo.rotateX(-Math.PI / 2);
    glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, depthWrite: false }));
    glow.renderOrder = 5;
  }
  if (glow.parent !== getWorld().dynamicRoot) getWorld().dynamicRoot.add(glow);
  const k = 1 + Math.sin(now / 320) * 0.12;
  glow.position.set(g.x, g.y + 0.06, g.z); glow.scale.set(k, 1, k); glow.material.opacity = 0.55 + Math.sin(now / 320) * 0.25;
  if (now > sparkAt) { sparkAt = now + SPARK_MS; fxSparks(g.x, g.y + 1, g.z, { count: 5, color: 0xffe27a, speed: 1, up: 1.6 }); }
  if (now > callAt) { callAt = now + CALL_MS; AnimalAI.callAnimal(on, STAY_SEC); } // it keeps by her
}

export function initBeast() {
  Registry.defineInteraction({
    id: KIND, npc: false, range: 1.1, duration: 1.1, act: 'pet_animal',
    canUse: () => !!beast && !Hooks.call('ride.takes', false, beast), // (one that rides: Space is "Cưỡi", game/linh-ride)
    // The same button feeds it while the bag has a food it eats ("Cho ăn", game/linh-pen), else it is the pat
    label: () => t(feeding() ? 'pen.feedAct' : 'homequest.pet', { name: gameData.spirits.species[beast.type].name }),
    onStart() { if (beast) { doing = feeding() ? 'feed' : 'pet'; AnimalAI.callAnimal(beast, 4); } },
    onDone() {
      if (!beast) return;
      if (doing === 'feed') { Hooks.call('linh.feed', null, beast); return; } // (the pen answers: eats, heart, sound)
      const g = beast.g.position;
      fxSparks(g.x, g.y + 1.1, g.z, { count: 10, color: 0xff8fa8, speed: 1.6, up: 2.4 });
      Sound.animal(beast.type);
      Quest.pet(beast.type);
    },
  });
  Network.on('onDuel', d => { if (d && d.op === 'yard') mine = !!d.mine; });
  Network.on('onJoined', () => { mine = false; beast = null; lit = null; shine(null); });
  onFrame('homequestBeast', (dt, now) => {
    const h = mine && homesteadState();
    if (!h || !app.player || h.world !== getWorld()) return;
    if (now > lookAt) { lookAt = now + LOOK_MS; follow(h); }
    if (lit || glow) shine(lit, now);
  });
}
