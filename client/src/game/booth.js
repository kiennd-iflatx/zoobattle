/**
 * The game booth in the plaza, south of Sân Khấu Bất Ổn (prop `game_booth`, builders.js addGameBooth): a place with
 * one lets a signed-in player open a minigame lobby from anywhere in it (minigame-lobby.js); the games lay
 * their ground by it. This side only finds the booth, its host and opens the games card.
 *
 *   - its two counter points ('game_booth' interaction, content.js) and a tap on the host open
 *     the card (game/hide-seek/panel.js listens through Booth.onOpen)
 *   - a 🎮 mark on the minimap shows where it is
 *   - in a player's own world the booth is a build item the owner placed (`game_booth` stamp): its
 *     Space point (player-zoo.js, buildItems.game_booth.point) opens the same card; spots() lists both
 */
import * as THREE from 'three';
import { getWorld, getEngine } from './state.js';
import { app } from './player.js';
import { Profile } from './profile-state.js';
import { mapMarks } from './map-marks.js';
import { drawPixelIcon } from '../ui/icons.js';

const listeners = new Set();
const v3 = new THREE.Vector3();

/**
 * Centres of the booths a player placed in their own world (a `game_booth` build item: player-zoo.js
 * puts its Space point in front of it with the booth's centre as `at`; the zoo's own counters have none).
 */
function placedSpots() {
  const w = getWorld();
  const out = [];
  if (w && Array.isArray(w.points)) for (const p of w.points) if (p.kind === 'game_booth' && p.at) out.push(p.at);
  return out;
}

export const Booth = {
  /** The host standing in the booth, or null (no booth on this map). */
  host() {
    const w = getWorld();
    return w ? w.vendors.find(v => v.greet) || null : null;
  },
  /** Every booth here as { x, z }: the zoo's (its host) and the ones placed in a player's world. */
  spots() {
    const list = placedSpots();
    const h = Booth.host();
    if (h) list.unshift(h.g.position);
    return list;
  },
  /** The booth nearest to the player ({ x, z }), or null without one. */
  spot() {
    const me = app.player;
    let best = null, bd = Infinity;
    for (const s of Booth.spots()) {
      const d = me ? Math.hypot(s.x - me.g.position.x, s.z - me.g.position.z) : 0;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  },
  /** Metres from the player to the nearest booth, Infinity without one. */
  distance() {
    const s = Booth.spot(), me = app.player;
    if (!s || !me) return Infinity;
    return Math.hypot(s.x - me.g.position.x, s.z - me.g.position.z);
  },
  /** This place has a booth: lobbies open from anywhere in it (a player's world needs one placed). */
  here() { return Booth.spots().length > 0; },
  /** Show the games card (the booth's own), with that game opened in the list when given ('race'). */
  open(game) { for (const fn of listeners) fn(game); },
  /** @param {(game?: string) => void} fn */
  onOpen(fn) { listeners.add(fn); },
};

/**
 * A tap on the booth host opens the card (from afar too: lobbies can be joined from anywhere,
 * the card says to come closer to open one).
 * @returns {boolean} the tap was on the host
 */
export function tapBoothHost(clientX, clientY) {
  const h = Booth.host(), engine = getEngine();
  if (!h || !engine || !Profile.online) return false;
  const rect = engine.renderer.domElement.getBoundingClientRect(), cam = engine.camera;
  const p = h.g.position;
  const screen = y => {
    v3.set(p.x, p.y + y, p.z).project(cam);
    return { x: rect.left + (v3.x + 1) / 2 * rect.width, y: rect.top + (1 - v3.y) / 2 * rect.height, z: v3.z };
  };
  const feet = screen(0), head = screen(2.0);
  if (feet.z > 1 || head.z > 1) return false;
  const half = Math.max(16, Math.abs(feet.y - head.y) * 0.3);
  const hit = clientY >= head.y - half * 0.5 && clientY <= feet.y && Math.abs(clientX - (feet.x + head.x) / 2) <= half;
  if (!hit) return false;
  Booth.open();
  return true;
}

/* The booths on the minimap (the zoo's, and those placed in a player's world) */
mapMarks.add((ctx, toBg, k) => {
  if (!Profile.online) return;
  const px = Math.max(1, Math.round(1.4 * k));
  for (const s of Booth.spots()) {
    const [x, y] = toBg(s.x, s.z);
    drawPixelIcon(ctx, 'game', Math.round(x - 6 * px), Math.round(y - 6 * px), px);
  }
});
