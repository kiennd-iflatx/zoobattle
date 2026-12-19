/**
 * Out-of-food card — "Cho ăn" tapped in an animal's menu (ui/animal-icons.js) with no food in the bag
 * offers a choice instead of sending the player back across the zoo. Two block buttons (ui/choice-button.js,
 * the same look as the hot dog card, ui/meal-card.js):
 *   [⚡ Mua ngay: 🍎 táo ⭐        🪙8]   primary (green): one of the species' favourite foods
 *   [   Cho ăn: +🪙11 +10 XP        ]   (game/quick-food.js foodOffer) bought on the spot at
 *                                       round(price × shop.quickMult) (MSG.SHOP_BUY `quick` with the species),
 *                                       then fed to the animal at once (`onBought`); the second line is what
 *                                       that feed pays (shared/feed-reward; a companion: none)
 *   [🚶 Tới Cửa hàng Zoo          🪙5]   secondary: auto-walk to the nearest zoo shop (the `zoo_shop` point of
 *   [   34 m · giá thường           ]   a shop_stall) and buy there at the normal price; only where there is one
 * Once the species' rewarded feeds are used up today (known from feed results, or the server's `capped`
 * answer), the card says so and the buy button turns into the confirm step (sun): "Vẫn mua (chỉ +❤️) · 🪙8",
 * whose tap sends `confirm: true`. The server refuses, charging nothing, a buy whose feed could not happen
 * (away from the pen, the species' feed cooldown): its reason shows as a toast (multiplayer.js).
 * It opens where the animal's menu was (animal-icons.js hides the menu meanwhile) and stays put while it is
 * read: a shy animal walking off does not take it away. It closes with the menu (the player walking, another
 * animal's menu), with Esc, a tap outside it, or another overlay opening.
 */
import { MSG } from '@shared/protocol';
import gameData from '@shared/game-data';
import { Network } from '../network.js';
import { Profile } from '../game/profile-state.js';
import { getWorld } from '../game/state.js';
import { app } from '../game/player.js';
import { AutoWalk } from '../game/auto-walk.js';
import { foodOffer, quickBuyMessage, noteFeedResult, feedCappedToday } from '../game/quick-food.js';
import { setIconText, iconText, itemIcon, pixelIcon } from './icons.js';
import { el, viewport } from './dom.js';
import { registerCloser, closeOthers } from './overlays.js';
import { choiceButton, choiceHint, GHOST_TAP_MS } from './choice-button.js';
import { UI } from './hud.js';
import { formatBig } from './big-number.js';
import { t } from '../i18n.js';

const ITEMS = gameData.items;
const PENDING_MS = 5000; // a bought food is fed only if the server answers this soon
const M = 8;             // px kept free at the screen's edges

const card = el('div', 'playerMenu mealCard foodCard');
card.hidden = true;
card.setAttribute('role', 'menu');
document.body.append(card);

let opts = null;     // { species, name, pet, at, onBought, onWalk, stillThere } of the open card
let askCapped = false; // the server just said this species' rewarded feeds are used up (the card asks)
let shownAt = 0;     // when the card (or its confirm step) appeared: a tap sooner is the tap that opened it
let pending = null;  // { item, species, until, opts }: a quick buy waiting for the server's answer

/** The nearest zoo shop here: { x, z, d } (d along the walking route when one is found), or null. */
function nearestShop() {
  const w = getWorld(), me = app.player;
  if (!w || !me) return null;
  const p = me.g.position;
  let best = null;
  for (const pt of w.points || []) {
    if (pt.kind !== 'zoo_shop') continue;
    const d = Math.hypot(pt.x - p.x, pt.z - p.z);
    if (!best || d < best.d) best = { x: pt.x, z: pt.z, d };
  }
  if (!best) return null;
  // The paths wind round the pens: the route is the honest distance (planned only, not walked; a few ms)
  const plan = AutoWalk.pick(best.x, best.z);
  AutoWalk.clearPending();
  if (plan && !plan.error) best.d = plan.dist;
  return best;
}

/** A choice of this card: closing the card forgets its options, so they go along to `onClick`. */
function choice(kind, icon, line, sub, price, onClick, disabled) {
  return choiceButton({
    kind, icon, line, sub, price, disabled,
    onClick: () => {
      if (performance.now() - shownAt < GHOST_TAP_MS) return; // the second tap of a double tap on "Cho ăn"
      const o = opts;
      closeFoodCard();
      if (o) onClick(o);
    },
  });
}

const inline = node => { if (node && node.classList) node.classList.add('pix-inline'); return node; };
/** "🍎 táo ⭐" as nodes (the star only when asked: it does not show on the sun button). */
function foodName(offer, withStar = true) {
  const def = ITEMS[offer.item];
  const star = withStar && offer.favorite ? inline(pixelIcon('⭐')) : null;
  return [inline(itemIcon(offer.item, def.icon)), ` ${def.name.toLowerCase()}`, ...(star ? [' ', star] : [])];
}

function render() {
  const p = Profile.state;
  const offer = foodOffer(opts.species, {
    pet: opts.pet, capped: askCapped || feedCappedToday(opts.species),
    coins: p ? p.coins : null, bagTakes: id => Profile.bagTakes(id), online: Network.connected,
  });
  const head = el('b', 'pm-title');
  head.textContent = t('food.noFoodFor', { name: opts.name });
  card.replaceChildren(head);
  if (offer && offer.capped) {
    const note = el('small', 'fc-note');
    setIconText(note, t('food.cappedNote'));
    card.append(note);
  }
  if (offer) {
    const buy = offer.confirm
      // Rewarded feeds used up: the button is the confirm step, the food goes on its second line
      ? choice('confirm', '❤️', iconText(t('food.stillBuy')), [t('food.feedLabel') + ' ', ...foodName(offer, false)], offer.quick, o => buyNow(offer, o), !!offer.blocked)
      : choice('main', '⚡', [t('food.buyNow') + ' ', ...foodName(offer)], offer.pay ? iconText(t('food.feedPays', { coins: formatBig(offer.pay.coins), xp: offer.pay.xp })) : null,
        offer.quick, o => buyNow(offer, o), !!offer.blocked);
    buy.title = offer.confirm ? t('food.cappedTitle', { name: opts.name })
      : t(offer.favorite ? 'food.buyTitleFav' : 'food.buyTitle', { item: ITEMS[offer.item].name.toLowerCase() });
    card.append(buy);
    if (offer.blocked) card.append(choiceHint(offer.blocked));
  } else card.append(choiceHint(t('food.noShopFood')));
  const shop = nearestShop();
  if (shop) {
    card.append(choice('alt', '🚶', t('food.goShop'), t('food.shopDist', { d: Math.round(shop.d) }), offer ? offer.price : null,
      o => walkToShop(shop, o), false));
  }
  if (offer && !offer.blocked) card.append(choiceHint(shop ? t('food.shopCheaper') : t('food.buyThenFeed')));
}

function buyNow(offer, o) {
  pending = { item: offer.item, species: o.species, until: performance.now() + PENDING_MS, opts: o };
  Network.send(MSG.SHOP_BUY, quickBuyMessage(offer, o.species, o.pet));
}

function walkToShop(shop, o) {
  const plan = AutoWalk.pick(shop.x, shop.z);
  if (plan && plan.error) { UI.toast(plan.error); return; }
  if (AutoWalk.go() && o.onWalk) o.onWalk();
}

const closer = registerCloser(() => closeFoodCard(), () => !card.hidden);

/** Draw the card and place its bottom centre at `opts.at`, kept inside the screen. */
function show() {
  render();
  card.hidden = false;
  shownAt = performance.now();
  // Measured at the screen's left edge: placed where it last stood, it would wrap to the room left there
  card.style.left = '0px';
  card.style.top = '0px';
  const w = card.offsetWidth, h = card.offsetHeight;
  const at = opts.at || { x: viewport.w / 2, y: viewport.h / 2 };
  card.style.left = Math.max(M, Math.min(at.x - w / 2, viewport.w - w - M)) + 'px';
  card.style.top = Math.max(M, Math.min(at.y - h, viewport.h - h - M)) + 'px';
}

/**
 * Open the card for the animal whose menu is open, its bottom centre at `at` (the screen point over the
 * animal's head, where the menu stood), kept inside the screen.
 * @param {{ species: string, name: string, pet?: boolean, at: { x: number, y: number }|null,
 *   onBought: (itemId: string) => void, onWalk?: () => void, stillThere?: () => boolean }} o
 *   name: how the title calls it ("bé gấu nâu", a companion's own name); pet: my companion (its food pays no
 *   reward); onBought: the food is in the bag now (the server agreed it can be fed now); stillThere: the
 *   animal's menu is still open (the card may come back to ask when the server says the day is used up)
 * @returns {boolean} false when it cannot open (not online)
 */
export function openFoodCard(o) {
  if (!Profile.online || !app.player) return false;
  closeOthers(closer);
  opts = o;
  askCapped = false;
  show();
  return true;
}

/** Close it. The walk to the shop closes the animal's menu too (`onWalk`). */
export function closeFoodCard() { card.hidden = true; opts = null; askCapped = false; }

// Feed results tell which species pay no more today. The quick buy's answer: bought, the food is in the
// bag already (the profile update comes first), so feed it now; refused as `capped`, the card comes back as
// the confirm step (multiplayer.js leaves that refusal to this card)
Network.on('onGameResult', (r) => {
  noteFeedResult(r);
  if (!pending || !r || r.op !== 'buy') return;
  const p = pending;
  pending = null;
  const fresh = performance.now() < p.until;
  if (r.ok) {
    if (r.quick && r.itemId === p.item && fresh && p.opts.onBought) p.opts.onBought(r.itemId);
    return;
  }
  if (!r.capped) return;
  const back = fresh && r.species === p.species && (!p.opts.stillThere || p.opts.stillThere());
  if (!back) { UI.toast(t('food.cappedToast', { reason: r.reason })); return; }
  closeOthers(closer);
  opts = p.opts;
  askCapped = true;
  show();
});

document.addEventListener('pointerdown', (e) => {
  if (!card.hidden && !card.contains(e.target)) closeFoodCard();
}, { capture: true, passive: true });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFoodCard(); });
