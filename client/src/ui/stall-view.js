/**
 * Food stall screen "Zoo Shop" (target 15, contract contracts/15-stall.md). Pure view: no game, sound,
 * storage or network. Every word and amount arrives already translated / formatted in the data (contract);
 * the view only adds the close mark's label.
 * Side panel: header (title, the player's coins line, close) · body (1 or 2 shelves of the kit's shop cards, 3 a row on a phone;
 * the only part that scrolls). Shop card = picture (owned count as a small badge on it) · one-line name, the price button
 * at the bottom, full width, a "Favourite" flag on the liked food. The whole tile buys one. Short of coins (Tile.poor): the button is
 * dimmed (grey, the price stays), a tap shows the short-by line in the button for a moment and nothing buys.
 *
 * createStallView({ t, tn, icon, onBuy, onClose }) -> { el, update(data), destroy() }
 * data: { title, coinsText, buyText, favText, shelves: [{ heading: string|null, tiles: [{ id, name, icon, owned, favorite,
 *         priceText, poor, shortText, label }] }] }
 */
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { purse } from '../ui2/widgets.js';
import { node, setAttr, setClass, setText } from '../ui2/live.js';
import { el } from '../ui2/dom.js';
import { tileGrid } from '../ui2/tiles.js';

const str = (v) => (v == null ? '' : String(v));

export function createStallView({ t, tn, icon, onBuy, onClose }) {
  void tn;
  const pic = (name) => (typeof icon === 'function' && name ? icon(name) : null);
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const closeLabel = typeof t === 'function' ? t('hud.close') : '';

  /* The picture slot takes a node; an emoji string becomes a span, kept while the value stays the same. */
  const arts = new Map();
  function artFor(id, v) {
    const old = arts.get(id);
    if (old && old.v === v) return old.n;
    const made = node(v);
    const n = made && made.nodeType ? made : document.createElement('span');
    if (!(made && made.nodeType)) n.textContent = str(v);
    arts.set(id, { v, n });
    return n;
  }

  /* ---- one buy button per tile id (kept, so it updates in place) ---- */
  const buys = new Map();
  function buyFor(it, id, buyText) {
    let b = buys.get(id);
    if (!b) { b = button(' ', { kind: 'price', act: 'buy', id }); b.coin = pic('coin'); buys.set(id, b); }
    const poor = !!it.poor;
    /* the one money button: coin picture + the price (a short purse: a tap says what is missing); "Buy" is its accessible name */
    const price = str(it.priceText).replace(/\u{1FA99}\s*/gu, '').trim();
    b.update({
      kind: 'price',
      label: (b.coin && price ? [b.coin, ' ', price] : (price || str(buyText) || ' ')),
      ariaLabel: [str(buyText), price].filter(Boolean).join(' ') || str(it.label) || null,
      poor,
      shortText: poor && str(it.shortText) ? str(it.shortText) : null,
      act: 'buy',
      id,
      onClick: () => fire(onBuy, id),
    });
    return b.el;
  }

  /* ---- shelves: heading (shelf 2 only) + the kit's row-tile grid (2 a row), tiles keyed by id ---- */
  const shelves = [];
  function makeShelf() {
    const box = el('section', 'ui-section qa-shelf');
    const head = el('h3', 'ui-section-title qa-head');
    const grid = tileGrid({ size: 'shop', items: [] });
    grid.el.classList.add('qa-grid');
    box.append(grid.el);
    return { el: box, head, grid, headOn: false };
  }

  function drawShelf(shelf, s, d) {
    const heading = str(s.heading);
    if (heading) {
      setText(shelf.head, heading);
      if (!shelf.headOn) { shelf.el.insertBefore(shelf.head, shelf.grid.el); shelf.headOn = true; }
    } else if (shelf.headOn) { shelf.head.remove(); shelf.headOn = false; }
    const list = (Array.isArray(s.tiles) ? s.tiles : []).map((x, i) => x || { id: '#' + i });
    const ids = list.map((it, i) => (it.id != null ? String(it.id) : '#' + i));
    shelf.grid.update({
      size: 'shop',
      items: list.map((it, i) => ({
        id: ids[i],
        pic: artFor(ids[i], it.icon),
        n: str(it.owned),
        name: str(it.name),
        sub: '',
        buy: buyFor(it, ids[i], d.buyText),
        poor: !!it.poor,
        fav: !!it.favorite,
        flag: it.favorite ? str(d.favText) : '',
        act: 'buy-tile',
        onClick: (id) => fire(onBuy, id, 'tile'),
      })),
    });
    /* hooks for tests and smoke (no style), and the accessible name */
    list.forEach((it, i) => {
      const tl = shelf.grid.el.children[i];
      if (!tl) return;
      setClass(tl, 'qa-fav', !!it.favorite);
      setAttr(tl, 'aria-label', str(it.label) || null);
    });
  }

  const shell = {
    kind: 'side',
    fit: 'content',
    ui: 'stall-panel',
    closeUi: 'stall-close',
    title: ' ',
    closeLabel,
    onClose: () => fire(onClose),
    body: [],
  };
  const coins = purse({ text: ' ' });
  const frame = panel(shell);
  let shape = '';

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    const list = Array.isArray(d.shelves) ? d.shelves : [];
    list.forEach((s, i) => {
      if (!shelves[i]) shelves[i] = makeShelf();
      drawShelf(shelves[i], s || {}, d);
    });
    while (shelves.length > list.length) shelves.pop().el.remove();

    const title = str(d.title) || ' ';
    coins.update({ text: str(d.coinsText) });
    const next = title + '|' + shelves.length;
    if (next !== shape) {
      shape = next;
      frame.update({ ...shell, title, actions: [coins.el], body: shelves.map((s) => s.el) });
    }
  }

  function destroy() {
    frame.destroy();
    shelves.length = 0;
  }

  return { el: frame.el, update, destroy };
}
