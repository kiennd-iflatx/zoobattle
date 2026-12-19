import { el } from './dom.js';
import { arm, blocked, need, node, setAttr, setClass, setText, setUi, shownNumber, view } from './live.js';

/** A screen's own tile: the shared look, then the screen class. The screen appends the children. */
export function tileEl(tag, cls, text) {
  const n = el(tag, 'ui-tile', text);
  if (cls) cls.split(/\s+/).forEach((c) => { if (c) n.classList.add(c); });
  return n;
}

/**
 * One beast tile. price is a number of coins. locked / owned / poor set the corner marks.
 * Corner marks (beast card, target 25): `tag` top-left text (Lv 3), `elem` top-right picture node, `plus` bottom-right
 * add mark, `stars` a star row node under the art, `selected` a lit frame.
 * Item tile (bag, stall): `pic` = the picture node filling the art, `n` = the count text in the art's bottom-right
 * corner, `buy` = a node (price / buy button) under the art at full width. A tile with `pic` drops the art frame.
 * A tile with no `name` shows no name line. `small` = the picture is a small icon (one tab-icon size) centred in a short art box, not
 * the whole square (a reward tile: coin + amount). A tile with a `price` keeps air under the art for the half of the pill that hangs below it.
 * Row tile (shops, target 15): `layout: 'row'` = the picture at the left, `name` and `sub` (a price text or node) at its
 * right, the `buy` node full width under both. `flag` = a small label on the top edge, `fav` = the lit gold frame and a small heart on the corner (the flag text is
 * then the heart's name, not drawn).
 */
export function tile(it) {
  const el = document.createElement('article');
  const art = document.createElement('div');
  const price = document.createElement('span');
  price.className = 'ui-tile-price';
  const ok = document.createElement('span');
  ok.className = 'ui-tile-ok';
  ok.textContent = '\u2713';
  const lock = document.createElement('span');
  lock.className = 'ui-tile-lock';
  const name = document.createElement('p');
  name.className = 'ui-tile-name';
  el.append(art, name);
  const tag = document.createElement('span');
  tag.className = 'ui-tile-tag';
  const elem = document.createElement('span');
  elem.className = 'ui-tile-elem';
  const plus = document.createElement('span');
  plus.className = 'ui-tile-plus';
  plus.textContent = '+';
  const sub = document.createElement('p');
  sub.className = 'ui-tile-sub';
  const flag = document.createElement('span');
  flag.className = 'ui-tile-flag';
  /* a favourite is a small heart on the tile's corner (no text box over the tile); the flag text is its name */
  const favMark = document.createElement('span');
  favMark.className = 'ui-tile-fav';
  favMark.setAttribute('role', 'img');
  let favOn = false;
  let subNode = null;
  let subOn = false;
  let flagOn = false;
  let tagOn = false;
  let elemNode = null;
  let plusOn = false;
  let starsNode = null;
  let priceOn = false;
  let okOn = false;
  let lockOn = false;
  let swatch = 0;
  const pic = document.createElement('span');
  pic.className = 'ui-tile-pic';
  const own = document.createElement('span');
  own.className = 'ui-tile-n';
  own.classList.add('ui-count');
  const buy = document.createElement('div');
  buy.className = 'ui-tile-buy';
  let picNode = null;
  let ownOn = false;
  let buyNode = null;
  const api = view(el, (d) => {
    setUi(el, d);
    const sw = ((d.swatch || 1) % 8) || 8;
    setClass(el, 'ui-tile', true);
    setClass(el, 'is-locked', !!d.locked);
    setClass(el, 'is-owned', !!d.owned);
    setClass(el, 'is-poor', !!d.poor);
    setClass(el, 'is-busy', !!(d.busy || d.pending));
    setClass(el, 'is-selected', !!d.selected);
    setClass(el, 'is-row', d.layout === 'row');
    setClass(el, 'is-fav', !!d.fav);
    setClass(el, 'is-smallpic', !!d.small);
    setClass(el, 'has-price', d.price != null && d.price !== '');
    setClass(art, 'ui-tile-art', true);
    const pn = node(d.pic);
    setClass(el, 'has-pic', !!pn);
    if (pn) { if (picNode !== pn) { pic.replaceChildren(pn); picNode = pn; } if (pic.parentNode !== art) art.prepend(pic); }
    else if (picNode) { pic.remove(); picNode = null; }
    if (d.n != null && d.n !== '') { setText(own, shownNumber(d.n, 'n')); if (!ownOn) { art.append(own); ownOn = true; } }
    else if (ownOn) { own.remove(); ownOn = false; }
    const bn = node(d.buy);
    if (bn) { if (buyNode !== bn) { buy.replaceChildren(bn); buyNode = bn; } if (buy.parentNode !== el) el.append(buy); }
    else if (buyNode) { buy.remove(); buyNode = null; }
    if (d.tag) { setText(tag, d.tag); if (!tagOn) { art.append(tag); tagOn = true; } }
    else if (tagOn) { tag.remove(); tagOn = false; }
    const en = node(d.elem);
    if (en) { if (elemNode !== en) { elem.replaceChildren(en); elemNode = en; } if (elem.parentNode !== art) art.append(elem); }
    else if (elemNode) { elem.remove(); elemNode = null; }
    if (d.plus) { if (!plusOn) { art.append(plus); plusOn = true; } }
    else if (plusOn) { plus.remove(); plusOn = false; }
    const sn = node(d.stars);
    if (sn) { if (starsNode !== sn) { if (starsNode) starsNode.remove(); name.before(sn); starsNode = sn; } }
    else if (starsNode) { starsNode.remove(); starsNode = null; }
    if (swatch !== sw) {
      if (swatch) setClass(art, 'ui-swatch-' + swatch, false);
      setClass(art, 'ui-swatch-' + sw, true);
      swatch = sw;
    }
    if (d.id != null) { if (el.dataset.id !== String(d.id)) el.dataset.id = String(d.id); }
    else setAttr(el, 'data-id', null);
    if (d.price != null && d.price !== '') {
      setText(price, shownNumber(d.price, 'price'));
      if (!priceOn) { art.append(price); priceOn = true; }
    } else if (priceOn) { price.remove(); priceOn = false; }
    if (d.owned) { if (!okOn) { art.append(ok); okOn = true; } }
    else if (okOn) { ok.remove(); okOn = false; }
    if (d.locked) {
      if (!d.lockText) need(null, 'lockText');
      setText(lock, d.lockText || '');
      if (!lockOn) { art.append(lock); lockOn = true; }
    } else if (lockOn) { lock.remove(); lockOn = false; }
    setText(name, d.name || '');
    setAttr(name, 'title', d.name || null);
    const subn = node(d.sub);
    if (subn != null && subn !== '') {
      if (subn && subn.nodeType) { if (subNode !== subn) { sub.replaceChildren(subn); subNode = subn; } }
      else { if (subNode) { sub.replaceChildren(); subNode = null; } setText(sub, subn); }
      if (!subOn) { name.after(sub); subOn = true; }
    } else if (subOn) { sub.remove(); subOn = false; subNode = null; }
    const favName = d.fav ? String(d.flag || '') : '';
    if (d.fav) {
      setAttr(favMark, 'aria-label', favName || null);
      setAttr(favMark, 'title', favName || null);
      if (!favOn) { el.append(favMark); favOn = true; }
    } else if (favOn) { favMark.remove(); favOn = false; }
    if (d.flag && !d.fav) { setText(flag, d.flag); if (!flagOn) { el.append(flag); flagOn = true; } }
    else if (flagOn) { flag.remove(); flagOn = false; }
    const clickable = !!(d.onClick || d.act);
    setAttr(el, 'role', clickable ? 'button' : null);
    if (clickable && el.tabIndex !== 0) el.tabIndex = 0;
    else if (!clickable && el.tabIndex !== -1 && el.hasAttribute('tabindex')) el.removeAttribute('tabindex');
    arm(el, { ...d, act: d.act || (d.onClick ? 'tile' : null) }, clickable ? () => {
      const live = api.bag.data || {};
      if (blocked(live)) return;
      if (live.onClick) live.onClick(live.id);
    } : null);
  });
  api.update(it || {});
  return api;
}

/**
 * A grid of tiles. `size`: '' (the beast card size), 'sm' (small item tile, ~6 per row on a phone) or 'md' (medium,
 * ~4 per row) or 'row' (the horizontal item tile, 2 per row on a phone) or 'shop' (the vertical buy card: picture, one-line name, the price
 * button full width at the bottom; 3 per row on a phone, equal heights). The columns come from the pack's
 * --ui-tile-sm-* / --ui-tile-md-* / --ui-tile-row-* / --ui-tile-shop-* tokens.
 */
export function tileGrid(items) {
  const initial = Array.isArray(items) ? { items } : (items || { items: [] });
  const g = document.createElement('div');
  g.className = 'ui-tiles';
  const byId = new Map();
  const api = view(g, (data) => {
    const list = data.items || [];
    setClass(g, 'is-sm', data.size === 'sm');
    setClass(g, 'is-md', data.size === 'md');
    setClass(g, 'is-row', data.size === 'row');
    setClass(g, 'is-shop', data.size === 'shop');
    const seen = new Set();
    list.forEach((it, i) => {
      const id = it && it.id != null ? String(it.id) : '#' + i;
      seen.add(id);
      let viewTile = byId.get(id);
      if (!viewTile) { viewTile = tile(it); byId.set(id, viewTile); }
      else viewTile.update(it);
      const child = viewTile.el;
      if (g.children[i] !== child) g.insertBefore(child, g.children[i] || null);
    });
    for (const [id, viewTile] of byId) {
      if (!seen.has(id)) { viewTile.el.remove(); byId.delete(id); }
    }
  });
  api.update(initial);
  return api;
}
