// Pure bag rules for the client (unit tested). Túi đồ has three parts, as on the server (profile.js storeOf):
// the bag's slots (Vật phẩm: food, tickets, cards), the wardrobe (Trang phục: clothes owned and not worn,
// { id: count }) and the finds store (Đồ nhặt: collectibles, { id: count }); only the bag has slots.
// The server decides every change of clothes.

/** Where an item is kept: 'wardrobe' (clothes), 'finds' (collectibles) or 'bag'. */
export const storeOf = def => (!def ? 'bag' : def.type === 'equipment' ? 'wardrobe' : def.type === 'collectible' ? 'finds' : 'bag');

/** How many finds are held in all (the exchange needs boxes.findExchange.need). */
export function findTotal(finds) {
  let n = 0;
  for (const v of Object.values(finds || {})) if (v > 0) n += v;
  return n;
}

/** The rows of the Đồ nhặt section, in game-data order: [{ id, qty }]. */
export function findRows(finds, items) {
  const order = Object.keys(items);
  return Object.entries(finds || {})
    .filter(([id, n]) => items[id] && n > 0)
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([id, qty]) => ({ id, qty }));
}

/**
 * The Trang phục tab: every piece the player owns, worn or in the wardrobe, by wearing place in `places`
 * order (only places with something), each place in game-data order. [{ slot, pieces: [{ id, worn, qty }] }]
 * qty = copies in the wardrobe (a worn piece is not in it).
 */
export function wardrobeGroups(state, items, places) {
  const order = Object.keys(items);
  const wardrobe = (state && state.wardrobe) || {}, equipped = (state && state.equipped) || {};
  const out = [];
  for (const slot of places) {
    const ids = new Set(Object.keys(wardrobe).filter(id => items[id] && items[id].slot === slot && wardrobe[id] > 0));
    const worn = equipped[slot];
    if (worn && items[worn]) ids.add(worn);
    if (!ids.size) continue;
    const pieces = [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b))
      .map(id => ({ id, worn: id === worn, qty: wardrobe[id] || 0 }));
    out.push({ slot, pieces });
  }
  return out;
}

/** Whether an item has a "Dùng" button in the bag: game-data `consume` (tickets and buffs from Hộp quà). */
export const isConsumable = def => !!(def && def.consume);
