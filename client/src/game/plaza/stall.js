/**
 * The food stall of Sở Thú (game-data plaza.stall): the old shop_stall prop (game/animal-actions.js, its "Open shop" action
 * beside the stall) opens this little shop instead of the old game's one, which the bare home does not carry. It lists only the
 * foods the zoo animals eat (plaza.stall.items) at the Cửa hàng Zoo's own price; a tap buys one into the food bag (MSG.SHOP_BUY
 * with `stall`: the server charges it through profile.buyStallFood and checks one stands at the stall). Then the home's own
 * feeding throws it (game/feed-toss.js). The screen itself is the pure view in ui/stall-view.js (the kit's row tiles, two to a row); this file is the glue (what the shelves hold, the buy, the walk-away close).
 */
import gameData from '@shared/game-data';
import { MSG } from '@shared/protocol';
import { stallFoods, stallLinhFoods } from '@shared/homestead';
import { Network } from '../../network.js';
import { Profile } from '../profile-state.js';
import { app } from '../player.js';
import { tie } from '../leash.js';
import { onShop } from '../animal-actions.js';
import { sideShell } from '../../ui/side-shell.js';
import { createStallView } from '../../ui/stall-view.js';
import { itemIcon, pixelIcon } from '../../ui/icons.js';
import { formatBig, formatFull } from '../../ui/big-number.js';
import { t, tn } from '../../i18n.js';
import * as Hooks from '../feature-hooks.js';
import { canAfford, missingOf } from '../../ui/spend-rules.js';

let panel = null;
let view = null;
let want = new Set(); // the foods the animal I stand by likes (a tile of one is ringed in gold: the one to buy)
const pics = new Map(); // item id → its picture node (made once, so a redraw of the same shelf writes nothing)

/** One shelf of the stall: a tile a food (what the animal I stand by likes comes first); the price on the buy button, "poor" while the purse is short. */
function shelf(p, ids, heading) {
  const tiles = [];
  for (const id of [...ids].sort((a, b) => want.has(b) - want.has(a))) {
    const def = gameData.items[id], have = (p.food && p.food[id]) || 0, poor = !canAfford(def.price, p.coins);
    let icon = pics.get(id);
    if (!icon) { icon = itemIcon(id, def.icon); pics.set(id, icon); }
    tiles.push({
      id, name: def.name, icon, owned: have ? formatBig(have) : '', favorite: want.has(id),
      priceText: `🪙 ${formatBig(def.price)}`, poor, shortText: poor ? t('spend.missing', { n: formatBig(missingOf(def.price, p.coins)) }) : '',
      label: t('bag.shopTileTitle', { name: def.name, note: have ? ` · ${t('bag.owning', { n: have })}` : '', price: formatFull(def.price) }),
    });
  }
  return { heading, tiles };
}

/** What the view shows now: nothing until the profile is there (no spinner), else the zoo foods and (when sold) the Linh Thú treats. */
function data() {
  const p = Profile.state, shelves = [];
  if (p) {
    shelves.push(shelf(p, stallFoods(), null));
    if (stallLinhFoods().length) shelves.push(shelf(p, stallLinhFoods(), t('pen.stallLinh'))); // (treats for Linh Thú: fed to them, never thrown)
  }
  return {
    title: t('bag.shopTitle'), shelves,
    coinsText: p ? t('bag.shopCoins', { n: formatBig(p.coins) }) : '', buyText: t('bag.shopBuy'), favText: t('bag.shopFav'),
  };
}

/** One unit per tap, charged on the server at once (a second tap sends a second buy); a short purse never sends. */
function buy(id, via) {
  const p = Profile.state, def = gameData.items[id];
  if (!p || !def || !canAfford(def.price, p.coins)) return;
  Network.send(MSG.SHOP_BUY, { itemId: id, stall: true });
}

function open(species) {
  const sp = species && gameData.species[species];
  want = new Set(sp && sp.favorite ? sp.favorite : []);
  if (!panel) {
    view = createStallView({ t, tn, icon: pixelIcon, onBuy: buy, onClose: () => panel.close() });
    panel = sideShell({ view, render: () => view.update(data()), outsideClose: false }); // (a tap outside does not close the stall)
    Profile.on(() => panel.refresh());
  }
  panel.open();
  const me = app.player, at = me ? { x: me.g.position.x, z: me.g.position.z } : null;
  tie('shop', () => at, { radius: 2, slack: 3, onAway: () => panel.close() });
}

/** The stall answers the stall's action while one is in Sở Thú (zoo.js enter / leave). */
export const stallOn = () => { onShop(() => open()); Hooks.define('stall.open', species => { open(species); return true; }); }; // (hook stall.open: a Linh Thú with no food to eat opens the stall here, linh-feed.js)
export const stallOff = () => { onShop(null); Hooks.define('stall.open', null); if (panel) panel.close(); };
