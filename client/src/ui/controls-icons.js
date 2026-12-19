/** The pictures of the controls: shared by the game's glue and the gallery. */
import { itemIcon, pixelIcon } from './icons.js';
import { packIcon } from './pack-icon.js';

/** Pictures by name: the pack's framed icons for the buttons, the food and the ride skills from the 12x12 pixel set. */
const PACK = new Set(['hunt', 'interact', 'pawprint', 'handshake', 'highfive', 'hug', 'dance', 'camera', 'wand', 'holdhands', 'piggyback']);
const PIXEL = new Set(['coinChest', 'sit', 'lie', 'wave', 'clap', 'jump', 'bag', 'hotdog', 'house', 'gate', 'pen_land', 'drop', 'trash', 'shopping', 'game', 'eye', 'pond']);
export function controlsIcon(name) {
  if (PACK.has(name) || (typeof name === 'string' && name.startsWith('act-'))) return packIcon(name);
  if (typeof name === 'string' && (name.startsWith('ride') || PIXEL.has(name))) return pixelIcon(name);
  return itemIcon(name, '🍎');
}

/* The Space button's pictures: one designed set (pack icons act-<id>, 96 px, one size inside the face). */
/** The face of the big button for what a tap does now (the action's id from game/player.js context); no picture -> the hand. */
const KIND_ICON = {
  pet_animal: 'act-pet', pet_companion: 'act-pet', pet_spirit: 'act-pet', feed_companion: 'act-feed', eat: 'act-eat',
  ride_linh: 'act-ride', 'self:standUp': 'act-standup', seat: 'act-sit', sit_ground: 'act-sit', lie: 'act-lie', bench_lie: 'act-lie',
  wave: 'act-wave', clap: 'act-clap', jump: 'act-jump', dance: 'act-dance', photo: 'act-photo', collect: 'act-pickup', player_menu: 'act-handshake',
  building_door: 'act-house', plaza_gate: 'act-gate', linh_pen: 'act-pen', drink: 'act-drink', trash: 'act-trash',
  shop: 'act-shop', zoo_shop: 'act-shop', game_booth: 'act-game', viewpoint: 'act-lookout', touch_pool: 'act-pond',
};
const DUO_ICON = { hug: 'act-hug', highfive: 'act-highfive', handshake: 'act-handshake', holdhands: 'act-holdhands', piggyback: 'act-piggyback' };
export function kindIcon(id) {
  if (!id || typeof id !== 'string') return 'act-use';
  const k = id.replace(/^(action|point):/, '').replace(/@.*$/, '');
  if (k.startsWith('duo_')) return DUO_ICON[k.slice(4)] || 'act-handshake';
  return KIND_ICON[k] || 'act-use';
}

