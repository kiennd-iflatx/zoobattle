/**
 * Bag screen (target 08, contract contracts/08-bag.md). Pure view: no game, sound, storage or network.
 * Every word arrives already translated in the data (contract); the view only adds the close mark's label.
 * Side panel: header (title, close) · body (word tabs, then 6 tiles per row; the only part that scrolls) ·
 * foot (one line with an optional button, then the "ways" buttons), fixed under the body.
 *
 * createBagView({ t, tn, icon, onTab, onPick, onFootAction, onWay, onClose })
 *   -> { el, update(data), destroy() }
 * data: { title, tabs: [{ id, label, title, on }], items: [{ id, icon, count, name, picked }], emptyText,
 *         foot: null | { text, action: null | { label } }, ways: [{ icon, text }] }
 */
import { node, setAttr } from '../ui2/live.js';
import { panel } from '../ui2/panel.js';
import { button } from '../ui2/button.js';
import { tabs } from '../ui2/tabs.js';
import { empty as emptyEl } from '../ui2/kit.js';
import { tileGrid } from '../ui2/tiles.js';
import { btnGroup, liveLine } from '../ui2/parts.js';

const str = (v) => (v == null ? '' : String(v));

export function createBagView({ t, tn, icon, onTab, onPick, onFootAction, onWay, onClose }) {
  void tn;
  const fire = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };
  const pic = (name) => (typeof icon === 'function' ? icon(name) : null);
  const closeLabel = typeof t === 'function' ? t('hud.close') : '';

  /* Tab row: word tabs in the folder look. Several kind tabs may all be off (= all items shown), so the row
     is a set of toggles, not a one-of-many choice. */
  const pickTab = (id) => fire(onTab, id);
  /* The grid and the empty line sit in one content box under the row (the kit's tabs `body`), chosen tab or not. */
  const box = document.createElement('div');
  const tabBar = tabs({ items: [], className: 'ui-tabs-folder', toggle: true, act: 'tab', onPick: pickTab, body: box });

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

  /* Tiles: the kit's small item grid (picture + count; the name is only the accessible name). */
  const grid = tileGrid({ size: 'sm', items: [] });

  /* One muted line: an empty bag, or an extra tab with nothing in it yet. */
  const empty = emptyEl({ text: ' ' });

  /* Foot line: one line of text and an optional button at its right end; then the ways buttons. */
  const line = liveLine({ text: ' ' });
  const act = button({ label: ' ', kind: 'primary', act: 'foot', onClick: () => fire(onFootAction) });
  const wayGroup = btnGroup({ items: [] });
  const ways = [];
  function drawWays(list) {
    list.forEach((w, i) => {
      let way = ways[i];
      if (!way) {
        way = { btn: button({ label: ' ', kind: 'primary' }), name: undefined, pic: null };
        ways[i] = way;
      }
      const name = str(w.icon);
      if (way.name !== name) { way.name = name; way.pic = name ? pic(name) : null; }
      way.btn.update({ label: str(w.text) || ' ', kind: 'primary', act: 'way', id: String(i), icon: way.pic, onClick: () => fire(onWay, i) });
    });
    ways.length = list.length;
    wayGroup.update({ items: ways.map((w) => w.btn.el) });
  }

  const shell = {
    kind: 'side',
    fit: 'content',
    ui: 'bag-panel',
    closeUi: 'bag-close',
    title: ' ',
    closeLabel,
    onClose: () => fire(onClose),
    body: [],
    foot: [],
  };
  const frame = panel(shell);
  let shape = '';

  function update(data) {
    const d = data && typeof data === 'object' ? data : {};
    const tabList = Array.isArray(d.tabs) ? d.tabs : [];
    const items = Array.isArray(d.items) ? d.items : [];
    const wayList = Array.isArray(d.ways) ? d.ways : [];
    const f = d.foot && typeof d.foot === 'object' ? d.foot : null;
    const emptyText = str(d.emptyText);

    tabBar.update({
      items: tabList.map((tb) => ({
        id: str(tb.id),
        label: str(tb.label),
        title: str(tb.title || tb.label),
        selected: !!tb.on,
        pressed: !!tb.on,
      })),
      className: 'ui-tabs-folder',
      toggle: true,
      act: 'tab',
      onPick: pickTab,
      body: box,
    });
    grid.update({
      size: 'sm',
      items: items.map((it, i) => {
        const o = it || {};
        const id = o.id != null ? String(o.id) : '#' + i;
        return { id, pic: artFor(id, o.icon), n: str(o.count), selected: !!o.picked, act: 'pick', onClick: (id) => fire(onPick, id) };
      }),
    });
    /* The tile is the kit's; its accessible name and pressed state are set here (the kit tile has none). */
    items.forEach((it, i) => {
      const o = it || {};
      const tl = grid.el.children[i];
      if (!tl) return;
      const count = str(o.count);
      setAttr(tl, 'aria-label', count ? str(o.name) + ' \u00d7' + count : str(o.name));
      setAttr(tl, 'aria-pressed', o.picked ? 'true' : 'false');
    });
    empty.update({ text: emptyText });

    const parts = [];
    if (f) {
      const a = f.action && typeof f.action === 'object' ? f.action : null;
      if (a) act.update({ label: str(a.label) || ' ', kind: 'primary', act: 'foot', onClick: () => fire(onFootAction) });
      line.update({ text: str(f.text), action: a ? act : null });
      parts.push(line.el);
    }
    drawWays(wayList);
    if (wayList.length) parts.push(wayGroup.el);

    /* Rebuild the shell lists only when the panel's shape changes (tabs / grid / line / foot shown or not). */
    const title = str(d.title) || ' ';
    const next = [title, tabList.length > 0, items.length > 0, !!emptyText, f ? 1 : 0, wayList.length].join('|');
    if (next !== shape) {
      shape = next;
      const body = [];
      const inner = [];
      if (items.length) inner.push(grid.el);
      if (emptyText) inner.push(empty.el);
      if (tabList.length) {
        box.replaceChildren(...inner);
        body.push(tabBar.el, box);
      } else body.push(...inner);
      frame.update({ ...shell, title, body, foot: parts });
    }
  }

  function destroy() {
    frame.destroy();
  }

  return { el: frame.el, update, destroy };
}
