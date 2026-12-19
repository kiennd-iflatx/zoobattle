/**
 * HUD frame — where the 8 zones end, measured once per change (never per frame) and handed to the CSS
 * (styles/hud/*.css) as variables on <html>:
 *
 *   1 Nơi chốn (#dayHud)   2 Sự kiện (#layersHeader)   3 Tôi & hệ thống (the HUD view's right anchor, data-ui hud-tr)
 *   4 Bản đồ (.mapOverlay, docked)   5 Thẻ tạm (#layersTop)
 *   6 chat bar / joystick   7 hint lane (#layersBottom)   8 actions (the controls' cluster, data-ui ctl-cluster)
 *
 *   ev-inrow (class)  the event banner fits the header row between zones 1 and 3; else it takes a
 *                     second row of its own, the full width (phones, upright tablets)
 *   z1-stack (class)  zone 1's buttons stand in a row under the place card (no room beside it)
 *   --ev-row2         that second row's height + gap (0 when there is none)
 *   --ev-home         the same, as tall as the banner is now (opened: more than a row): where the buttons under the card start
 *   --z1-r            right edge of zone 1 (the banner starts after it)
 *   --z3-l, --z3-w    left edge and width of zone 3 (the banner ends before it; phones size the place card by it)
 *   --topbar-bottom   where zone 3 ends (what hangs under the top row starts there)
 *   --z4-top          top of the docked map (under zone 3, and under the event row)
 *   --z5-top          top of zone 5 (under everything at the top)
 *   --dock-w, --dock-up  how far zone 8 reaches in from the right edge and up from the bottom edge
 *   --dial-fit        the largest docked map whose labels under it still end above zone 8
 *
 * Every number comes from fixed sizes (a folded banner is one row high whatever it says; an opened one
 * hangs over what is below it for a moment), so a changing text never moves another zone.
 */
import { screenClass, onScreenChange } from './screen.js';

const root = document.documentElement;
const style = root.style;
/** The narrowest event banner the header row may hold before it gets a row of its own. */
const MIN_EVENT = { desk: 320, tab: 260, low: 240, phone: 150 }; // phones: only the small chip of a booth game fits
/** The compass letters ride the docked map's ring, this far outside it. */
const COMPASS = 18;
/** Under the docked map (minimap.css .mapUnder): its offset, the place label and the how-to line; the smallest map. */
const UNDER_MAP = 16 + 34 + 6 + 24, DIAL_MIN = 140;

const visible = e => !!e && !e.hidden && e.getClientRects().length > 0;
// The size tokens (tokens.css) change only with the window and the screen class: read once for each
// (a crowd's badges and banners re-measure the HUD often, and reading computed style forces a style pass)
let tokenKey = '', tokenVals = new Map();
const tokenPx = name => {
  const key = `${window.innerWidth}x${window.innerHeight}|${screenClass()}`;
  if (key !== tokenKey) { tokenKey = key; tokenVals = new Map(); }
  if (!tokenVals.has(name)) tokenVals.set(name, parseFloat(getComputedStyle(root).getPropertyValue(name)) || 0);
  return tokenVals.get(name);
};
const set = (name, v) => { const s = Math.round(v) + 'px'; if (style.getPropertyValue(name) !== s) style.setProperty(name, s); };

const nextFrame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : f => setTimeout(f, 16);
let queued = false;
/** Measure again on the next frame (several calls in one frame measure once). */
export function relayout() {
  if (queued) return;
  queued = true;
  nextFrame(measure);
}

function measure() {
  queued = false;
  const W = window.innerWidth, H = window.innerHeight, cls = screenClass();
  const gap = tokenPx('--gap'), row = tokenPx('--row'), m = tokenPx('--m');
  const bar = document.querySelector('[data-ui="hud-tr"]');
  const hud = document.getElementById('dayHud');
  const card = document.getElementById('placeCard');
  const rowEl = hud && hud.querySelector('.dayRow');
  const b = visible(bar) ? bar.getBoundingClientRect() : null;
  const rowTop = b ? b.top : m, rowBottom = rowTop + row;

  // Zone 1: the place card and the buttons beside it. Where they would reach the system bar (phones, an upright
  // tablet in someone's world) the buttons stand in a row under the card instead (.z1-stack). Decided on a fixed
  // estimate of the buttons' width, not on their current one, so the choice never flips back and forth.
  let z1r = rowTop - gap, stackH = 0; // nothing on the left (a booth game hides it): the banner may start at the edge
  if (visible(hud) && visible(card)) {
    z1r = card.getBoundingClientRect().right;
    const shown = rowEl ? [...rowEl.children].filter(c => !c.hidden && getComputedStyle(c).display !== 'none') : [];
    // a button placed on its own (phones: Về nhà / Sở thú at the card's edge; the guestbook over the action cluster)
    // takes no room in the row
    const inRow = shown.filter(c => { const p = getComputedStyle(c).position; return p !== 'absolute' && p !== 'fixed'; });
    const besideW = shown.length * (row + 14 + gap);
    const stack = cls === 'phone' || z1r + besideW + gap > (b ? b.left : W - m);
    root.classList.toggle('z1-stack', stack);
    if (stack) stackH = inRow.length ? rowEl.offsetHeight + gap : 0;
    else for (const btn of shown) z1r = Math.max(z1r, btn.getBoundingClientRect().right);
  } else if (visible(hud) && rowEl) {
    // The card folds away (first-person view: "Thoát" alone holds the corner): the banner starts after what is left
    for (const btn of rowEl.children) if (visible(btn)) z1r = Math.max(z1r, btn.getBoundingClientRect().right);
  }

  // The bare home has no place card: the HUD's player card (ui/hud-view.js) is zone 1 (Sở Thú's boss card starts after it)
  const chipEl = !visible(card) ? document.querySelector('[data-ui="hud-card"]') : null;
  if (visible(chipEl)) z1r = Math.max(z1r, chipEl.getBoundingClientRect().right);

  // Zone 2: in the header row when it has the room, else a full-width row under it
  const head = document.getElementById('layersHeader');
  const hasEvent = !!head && [...head.children].some(visible); // not drawn (the banner steps aside during a boss fight) takes no row
  const z3l = b ? b.left : W - m;
  const inRow = z3l - z1r - 2 * gap >= MIN_EVENT[cls];
  root.classList.toggle('ev-inrow', inRow);
  // A folded banner is a row, plus its one action button while it has one (the concert's "Thôi xem"): the cards under it start below that
  const evEl = hasEvent ? [...head.children].find(visible) : null;
  const actEl = evEl && evEl.querySelector('.chaos-act-btn:not([hidden])');
  const evH = hasEvent ? (evEl.classList.contains('open') ? row + (actEl ? actEl.offsetHeight + 5 : 0) : Math.max(row, head.getBoundingClientRect().height)) : 0; // the whole stack: a boss's card sits under (or in place of) the banner
  const evRow2 = hasEvent && !inRow ? evH + gap : 0;
  const evExtra = hasEvent && inRow ? Math.max(0, evH - row) : 0;
  set('--ev-row2', evRow2);
  // The buttons stacked under the card (Về nhà…) sit below the banner as tall as it is now: opened (the first seconds
  // of an event, its results) it is more than one row and would cover them; the rest of the HUD keeps one row
  set('--ev-home', hasEvent && !inRow ? Math.max(row, head.getBoundingClientRect().height) + gap : 0);
  set('--z1-r', z1r);
  set('--z3-l', z3l);
  if (b && b.bottom > 0) set('--topbar-bottom', b.bottom);
  if (b) set('--z3-w', b.width); // phones size the place card to what the system bar leaves

  // Zones 4 and 5 hang under all that
  const z4top = rowBottom + evRow2 + gap + COMPASS;
  set('--z4-top', z4top);
  // A banner in its own row that is opened (an event's first seconds, its results) is taller than its row: the cards
  // under it start below what it really covers (phones used to hide this behind the Về nhà row)
  const evBottom = hasEvent && !inRow ? head.getBoundingClientRect().bottom + gap : 0;
  // The home game's own buttons hang just under that row at the edges (the quest line on the left, the Home / Hunt
  // button at the right edge): the cards start under them, so none is ever covered. A phone's cards run the whole
  // width, so there it is the taller right-hand button that counts; else the quest line.
  // (a round's one-line HUD stands in the quest line's spot while it runs: .raceLine)
  const lines = [...document.querySelectorAll('[data-ui="hud-quest"], .raceLine')];
  if (lines.length > hqWatched && mo) { hqWatched = lines.length; for (const l of lines) mo.observe(l, { attributes: true, attributeOldValue: true, attributeFilter: ['hidden'] }); }
  // the HUD's left stack (player card, quest line) ends where the cards of zone 5 may start
  const tl = document.querySelector('[data-ui="hud-tl"]');
  const tlBottom = visible(tl) ? tl.getBoundingClientRect().bottom + gap : 0;
  const raceLine = lines.find(l => visible(l) && !l.matches('[data-ui="hud-quest"]'));
  const raceBottom = raceLine ? raceLine.getBoundingClientRect().bottom + gap : 0;
  set('--z5-top', Math.max(rowBottom + evRow2 + evExtra + gap, evBottom, tlBottom, raceBottom) + stackH);

  // Zone 8, for the hint lane beside it (or above it on phones)
  const dock = document.querySelector('[data-ui="ctl-cluster"]');
  if (visible(dock)) {
    const r = dock.getBoundingClientRect();
    set('--dock-w', W - r.left);
    set('--dock-up', H - r.top);
    // The docked map, the place label and the how-to line under it end above the actions (a short landscape tablet)
    set('--dial-fit', Math.max(DIAL_MIN, r.top - gap - UNDER_MAP - COMPASS - z4top));
  }
}

// Only the zones themselves are watched (sizes, and a button or the banner shown or hidden in them):
// nothing here runs per frame, and nothing at all while they stand still
const ZONES = ['[data-ui="hud-tr"]', '[data-ui="hud-tl"]', '#dayHud', '[data-ui="ctl-cluster"]', '#layersHeader'];
const zoneEl = sel => document.querySelector(sel);
let watched = false, hqWatched = 0, mo = null;
function watch() {
  if (watched || !ZONES.every(zoneEl)) return;
  watched = true;
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(relayout);
    for (const sel of ZONES) ro.observe(zoneEl(sel));
  }
  if (typeof MutationObserver !== 'undefined') {
    // `el.hidden = x` (or a class set) with the value it already has still makes a mutation record:
    // those change nothing, and some modules write them several times a second (a booth game's HUD)
    // A text written into a zone (`textContent`: the people count, the action's label) swaps its text node: a
    // childList record of text nodes only. Its size change, if any, reaches the ResizeObserver above; measured on
    // every such record, a crowd (a count changing each snapshot) re-measured the HUD almost every frame (2026-12-08)
    const textOnly = m => m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every(n => n.nodeType === 3);
    const real = m => (m.type === 'attributes' ? m.oldValue !== m.target.getAttribute(m.attributeName) : !textOnly(m));
    mo = new MutationObserver(list => { if (list.some(real)) relayout(); });
    // the banner's own timer text changes every second: only things shown or hidden count there
    for (const sel of ZONES) mo.observe(zoneEl(sel), { subtree: true, childList: sel !== '#layersHeader', attributes: true, attributeOldValue: true, attributeFilter: ['hidden'] });
    // a state of the game (body.game-playing hides zone 1, zoo-building the dock…): measured once it applies
    mo.observe(document.body, { attributes: true, attributeOldValue: true, attributeFilter: ['class'] });
  }
}
// The zones are built by several modules at load: look for them once everything has run
nextFrame(watch);
setTimeout(watch, 500);
window.addEventListener('resize', relayout);
onScreenChange(relayout);
relayout();
