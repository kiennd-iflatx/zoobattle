import * as THREE from 'three';
/**
 * The bag at home: what Nana has picked (game/homestead/carry.js) as a small panel hanging under the bag button: 6 columns of
 * square picture tiles with a count badge, kind tabs when it grows, a tap names the item and says which home animals like it.
 * The screen itself is the pure view in bag-view.js; this file is the glue: it keeps the bag's state (the kind picked, the extra
 * tab, the picked tile), feeds the view the data, and turns its callbacks into the same moves as before.
 * Only the home's own panel: the old game's bag (game-panels.js) is another one.
 */
import gameData from '@shared/game-data';
import { Carry } from '../game/homestead/carry.js';
import { Profile } from '../game/profile-state.js';
import { el } from './panel-shell.js';
import { sideShell } from './side-shell.js';
import { createBagView } from './bag-view.js';
import { HudBar } from './hud-registry.js';
import { itemIcon, pixelIcon } from './icons.js';
import { getEngine } from '../game/state.js';
import { canvasRect } from './canvas-rect.js';
import { t, tn, hasText } from '../i18n.js';
import { groupBag, showKindTabs, likedBy } from './home-bag-rules.js';

const MAX_NAMES = 3;
let kindFilter = null; // a kind picked on a tab (null: all, the "All" tab is on)
const extras = [];      // other screens' tabs (Bag.tab): { id, icon, label, items() → [[id, n]], describe(id) }
let extra = null;       // the extra tab shown (null: what she picked at home)
let picked = null;     // the tile whose name and use show at the foot
let footRun = null;     // the foot button of the picked tile in an extra tab: { label, run }
const pics = new Map(); // item id → its picture node (made once, so a redraw of the same bag writes nothing)

function describe(id) {
  const it = gameData.items[id] || { name: id };
  const names = likedBy(id, gameData.homestead.animals || [], gameData.species).map(s => gameData.species[s].name);
  const shown = names.slice(0, MAX_NAMES).join(', ') + (names.length > MAX_NAMES ? '…' : '');
  return names.length ? t('home.bagLikes', { name: it.name, animals: shown }) : t('home.bagLikesNone', { name: it.name });
}

function tileOf(id, n) {
  let pic = pics.get(id);
  if (!pic) { pic = itemIcon(id, gameData.items[id]?.icon || ''); pics.set(id, pic); }
  return { id, icon: pic, count: String(n), name: gameData.items[id]?.name || id, picked: picked === id };
}

/** What the view shows now, from the bag's state (the same decisions as the old render). */
function data() {
  footRun = null;
  const entries = Carry.entries(), more = extras.filter(x => x.items().length || (x.always && x.always()));
  const base = { title: t('home.bagTitle'), tabs: [], items: [], emptyText: null, foot: null, ways: [] };
  if (extra && !more.includes(extra)) extra = null;
  if (!entries.length && !more.length) { picked = null; return { ...base, emptyText: t('home.bagEmpty') }; }
  const groups = groupBag(entries, gameData.homestead.crops);
  if (kindFilter && !groups.some(g => g.kind === kindFilter)) kindFilter = null;
  const shown = extra ? extra.items() : null;
  if (picked && !(shown ? shown.some(([id]) => id === picked) : Carry.countOf(picked))) picked = null; // (gone: no stale highlight or foot)
  const kinds = showKindTabs(groups.length);
  // one tab row, the same whichever tab is picked: the home's kinds (or its own tab), then other screens' tabs
  const tabs = [];
  if (kinds || more.length) {
    if (!kinds) tabs.push({ id: 'home', label: t('home.bagHomeTab'), title: t('home.bagTitle'), on: !extra });
    else {
      tabs.push({ id: 'all', label: t('home.kindAll'), title: t('home.kindAll'), on: !extra && !kindFilter });
      for (const g of groups) {
        const name = 'home.kind' + g.kind[0].toUpperCase() + g.kind.slice(1);
        tabs.push({ id: g.kind, label: t(name), title: hasText(name + 'Full') ? t(name + 'Full') : t(name), on: !extra && kindFilter === g.kind });
      }
    }
    for (const x of more) tabs.push({ id: x.id, label: x.label, title: x.title || x.label, on: extra === x });
  }
  if (extra) {
    let foot = null;
    if (picked) {
      const a = extra.action && extra.action(picked);
      footRun = a || null;
      foot = { text: extra.describe(picked), action: a ? { label: a.label } : null };
    }
    return { ...base, tabs, items: shown.map(([id, n]) => tileOf(id, n)), emptyText: !shown.length && extra.empty ? extra.empty() : null, foot };
  }
  if (!entries.length) return { ...base, tabs, emptyText: t('home.bagEmpty') };
  const items = [];
  for (const g of groups) {
    if (kindFilter && g.kind !== kindFilter) continue;
    for (const [id, n] of g.items) items.push(tileOf(id, n));
  }
  return { ...base, tabs, items, foot: picked ? { text: describe(picked), action: null } : null };
}

const draw = () => view.update(data());
const redraw = () => { if (panel.isOpen) draw(); };

/** The view's callbacks: the same moves the old tabs, tiles and buttons made. */
function onTab(id) {
  const x = extras.find(e => e.id === id);
  if (id === 'home') extra = null;
  else if (x) extra = extra === x ? null : x;
  else { kindFilter = id === 'all' ? null : id; extra = null; } // (a kind tab picks that kind; "All" goes back: no toggle-off)
  picked = null;
  redraw();
}
function onPick(id) { picked = id; redraw(); } // (the tile's tap sound comes from the kit: ui2/live.js listen)
function onFootAction() { if (footRun) footRun.run(); }

const view = createBagView({ t, tn, icon: pixelIcon, onTab, onPick, onFootAction, onClose: () => panel.close() });
const panel = sideShell({ view, render: draw, onOpen: () => { picked = null; }, button: () => handle.el });

Carry.on(() => panel.refresh());
const handle = HudBar.define({ id: 'bag', order: 45, icon: '🎒', label: t('home.bagTitle'), onClick: () => panel.toggle(), visible: () => Profile.online });

export const Bag = {
  /**
   * Another screen's tab in the bag (Sở Thú: what was picked up there), shown while `items()` has anything:
   * { id, icon (a pixel icon), label, items() → [[item id, count | '']], describe(item id) → the words at the foot,
   *   optional: always() (shown while empty too), empty() (the words then), action(item id) → { label, run } (a button at the foot) }.
   * Bag.refresh() after its items change.
   */
  tab(def) { extras.push(def); panel.refresh(); },
  refresh() { panel.refresh(); },
  /**
   * A picked fruit hops out of Nana (a world point {x, y, z}) and flies to the bag button, which gives a small bump when it
   * lands. A short film in the DOM: nothing is kept.
   */
  fly(item, at) {
    const eng = getEngine(), to = handle.el.getBoundingClientRect();
    if (!eng || !eng.camera || handle.el.hidden) return;
    const v = new THREE.Vector3(at.x, at.y + 1.4, at.z).project(eng.camera), r = canvasRect(eng.renderer.domElement);
    const x0 = r.left + (v.x + 1) / 2 * r.width, y0 = r.top + (1 - v.y) / 2 * r.height;
    const f = el('span', 'bag-fly');
    f.append(itemIcon(item, ''));
    f.style.left = x0 + 'px'; f.style.top = y0 + 'px';
    document.body.append(f);
    const dx = to.left + to.width / 2 - x0, dy = to.top + to.height / 2 - y0;
    const anim = f.animate([
      { transform: 'translate(-50%, -50%) scale(1)', offset: 0 },
      { transform: `translate(-50%, calc(-50% - 36px)) scale(1.25)`, offset: 0.3 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6)`, offset: 1 },
    ], { duration: 650, easing: 'ease-in' });
    anim.onfinish = () => {
      f.remove();
      handle.el.classList.remove('bump'); void handle.el.offsetWidth; handle.el.classList.add('bump');
    };
  },
};
