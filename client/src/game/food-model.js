/**
 * The small blocky model of each food (kit boxes): the piece flying through the air when it is thrown
 * (game/feed-toss.js) and the one in Nana's hand (homestead/carry.js, an item of the Registry per food).
 * Each call builds a new group; its boxes share kit's geometry and colours.
 */
import * as THREE from 'three';
import gameData from '@shared/game-data';
import { Registry } from '../engine/registry.js';
import { B, add, G } from '../engine/kit.js';
import { FOOD_COLORS } from './animal-actions.js';

const green = 0x5fa836, leaf = 0x478f2b;

const MODELS = {
  apple: p => { B(0.3, 0.28, 0.3, 0xd9433b, 0, -0.14, 0, p); B(0.04, 0.1, 0.04, 0x6b3f22, 0, 0.14, 0, p); B(0.12, 0.03, 0.07, green, 0.07, 0.17, 0, p); },
  orange: p => { B(0.3, 0.28, 0.3, 0xf0962c, 0, -0.14, 0, p); B(0.1, 0.05, 0.1, green, 0, 0.16, 0, p); B(0.12, 0.03, 0.07, green, 0.07, 0.19, 0, p); },
  lemon: p => { B(0.34, 0.24, 0.26, 0xf4d03a, 0, -0.12, 0, p); B(0.06, 0.06, 0.06, 0xf4d03a, 0.2, -0.12, 0, p); B(0.12, 0.03, 0.07, green, 0, 0.14, 0, p); },
  carrot: p => { const c = add(G.cone(0.13, 0.44, 6), 0xf08c28, 0, -0.06, 0, p); c.rotation.x = Math.PI; B(0.06, 0.16, 0.06, green, -0.04, 0.15, 0, p); B(0.06, 0.13, 0.06, leaf, 0.05, 0.15, 0, p); },
  corn: p => { B(0.15, 0.4, 0.15, 0xf0c93a, 0, -0.2, 0, p); B(0.17, 0.2, 0.17, 0x7aaa44, 0, -0.3, 0, p); B(0.05, 0.12, 0.05, 0xd9c46a, 0, 0.03, 0, p); },
  wheat: p => { B(0.04, 0.46, 0.04, 0xc8b24c, 0, -0.23, 0, p); B(0.1, 0.28, 0.1, 0xe6b83a, 0, 0.02, 0, p); B(0.04, 0.12, 0.04, 0xf2d060, 0, 0.3, 0, p); B(0.04, 0.4, 0.04, 0xc8b24c, 0.1, -0.2, 0, p); B(0.09, 0.22, 0.09, 0xe6b83a, 0.1, 0.0, 0, p); },
  grain: p => { B(0.3, 0.3, 0.2, 0xe8d8b4, 0, -0.15, 0, p); B(0.32, 0.06, 0.22, 0xb98a50, 0, 0.12, 0, p); B(0.1, 0.1, 0.02, 0xf6f1e4, 0, -0.12, 0.11, p); },
  sunflower: p => { B(0.04, 0.4, 0.04, 0x4f8f38, 0, -0.3, 0, p); B(0.34, 0.34, 0.06, 0xf5c21b, 0, -0.02, 0, p); B(0.16, 0.16, 0.08, 0x6b3c1c, 0, -0.02, 0, p); },
  cabbage: p => { B(0.34, 0.3, 0.34, 0x7fc055, 0, -0.15, 0, p); B(0.22, 0.1, 0.22, 0x9ad66c, 0, 0.13, 0, p); B(0.38, 0.1, 0.1, 0x5fa836, 0, -0.1, 0.12, p); },
  pumpkin: p => { B(0.38, 0.3, 0.38, 0xf08c2a, 0, -0.15, 0, p); B(0.12, 0.12, 0.12, 0x4c7a2c, 0, 0.15, 0, p); B(0.1, 0.3, 0.38, 0xd9761c, 0.14, -0.15, 0, p); },
  beet: p => { B(0.26, 0.26, 0.26, 0x8c2a52, 0, -0.22, 0, p); B(0.06, 0.18, 0.06, 0x6e1f40, 0, -0.38, 0, p); B(0.06, 0.2, 0.06, 0x3d8c3a, -0.04, 0.06, 0, p); B(0.06, 0.18, 0.06, 0x4c9a3c, 0.05, 0.05, 0, p); },
  fish: p => { B(0.38, 0.17, 0.11, 0x5dacde, 0, -0.08, 0, p); B(0.1, 0.18, 0.05, 0x3f8fc2, -0.24, -0.09, 0, p); B(0.04, 0.04, 0.12, 0x1d1d1d, 0.12, 0, 0, p); },
  meat: p => { B(0.3, 0.2, 0.22, 0xb5543a, 0, -0.1, 0, p); B(0.46, 0.07, 0.07, 0xf3e8cc, 0, -0.035, 0, p); },
  bamboo: p => { B(0.09, 0.46, 0.09, 0x5ea03c, 0, -0.23, 0, p); B(0.11, 0.03, 0.11, leaf, 0, -0.06, 0, p); B(0.14, 0.02, 0.06, 0x7ed957, 0.07, 0.15, 0, p); },
  insect: p => { B(0.22, 0.11, 0.15, 0x8a7430, 0, -0.06, 0, p); B(0.09, 0.09, 0.11, 0x5a4a20, 0.15, -0.05, 0, p); B(0.3, 0.02, 0.02, 0x33261a, 0, -0.07, 0, p); },
  shrimp: p => { B(0.28, 0.11, 0.11, 0xea7654, 0, -0.05, 0, p); B(0.09, 0.14, 0.14, 0xd65a3c, -0.17, -0.07, 0, p); },
  squid: p => { B(0.15, 0.26, 0.15, 0xcc6699, 0, -0.04, 0, p); B(0.13, 0.13, 0.13, 0xb0507f, 0, -0.17, 0, p); },
  plankton: p => { B(0.12, 0.12, 0.12, 0x70c490, -0.08, -0.06, 0, p); B(0.1, 0.1, 0.1, 0x8ad6a6, 0.07, -0.02, 0.04, p); B(0.09, 0.09, 0.09, 0x5aa878, 0.02, -0.1, -0.06, p); },
  premium_feed: p => { B(0.26, 0.3, 0.18, 0xf2c94c, 0, -0.15, 0, p); B(0.27, 0.06, 0.19, 0xc8322f, 0, -0.02, 0, p); },
};

/** A new model of `item` centred on its middle (a box of the food's colour when it has no model of its own). */
export function foodModel(item, scale = 1.3) {
  const g = new THREE.Group();
  const build = MODELS[item];
  if (build) build(g); else B(0.26, 0.26, 0.26, FOOD_COLORS[item] || 0xf2c94c, 0, -0.13, 0, g);
  g.scale.setScalar(scale);
  return g;
}

/** The Registry item that holds `item` in a hand (ai.js syncHeld). */
export const handItemId = item => 'hand_' + item;
for (const [id, def] of Object.entries(gameData.items)) {
  if (!def.food) continue;
  Registry.defineItem({ id: handItemId(id), name: id, model(g) { g.add(foodModel(id, 0.9)); } });
}
