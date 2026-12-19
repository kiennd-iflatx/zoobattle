/**
 * Clothes in the wardrobe (ui/wardrobe.js): what a piece is to the player (worn, kept, sold in the Cửa hàng Zoo or neither) and buying
 * one. The server sells anywhere (MSG.SHOP_BUY) and never sells a piece the player already has. Clothes are kept in the wardrobe
 * (state.wardrobe, no slots), so buying or taking off is never refused for space. A piece bought here is put on as soon as the wardrobe
 * has it; a refused buy forgets it. The Cửa hàng Zoo keeps selling the same pieces.
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { Network } from '../network.js';
import { Profile } from '../game/profile-state.js';
import './flair-panel.js';

const { items, shop } = gameData;

let pendingWear = null; // bought here: put on once the bag has it

const inWardrobe = (p, id) => !!(p.wardrobe && p.wardrobe[id] > 0);

/** What a piece is to this player: 'worn' | 'bag' (in the wardrobe) | 'shop' (can buy it) | null. */
export function pieceState(p, id) {
  const it = items[id];
  if (!it || it.type !== 'equipment') return null;
  if (p.equipped[it.slot] === id) return 'worn';
  if (inWardrobe(p, id)) return 'bag';
  if (shop.items.includes(id)) return 'shop';
  return null;
}

/** Buy a piece from the shop (put on once the wardrobe has it). */
export function buyPiece(id) {
  pendingWear = id;
  Network.send(MSG.SHOP_BUY, { itemId: id });
}

// A piece bought here goes on as soon as the wardrobe has it; a refused buy forgets it
Profile.on((state) => {
  if (!pendingWear || !state || !inWardrobe(state, pendingWear)) return;
  const item = pendingWear;
  pendingWear = null;
  Network.send(MSG.INV_EQUIP, { item });
});
Network.on('onGameResult', (r) => { if (r && r.op === 'buy' && !r.ok) pendingWear = null; });
