/**
 * Overlay coordinator — one in-game overlay at a time (Hub, shop, animal card, action panel,
 * sticker bar, notification list). Every overlay registers how it closes; whoever opens
 * calls closeOthers() with its own closer, so the rest go away. Esc closes them all, plus the
 * cards that only Esc should dismiss (onEscape). No imports.
 *
 * One main layer at a time (notice-rules.js layerRule): an overlay that registers `isOpen` is a main
 * layer. While one is open the centre cards wait (notifications.js asks anyOpen() and shows them when
 * the last one closes) and opening one folds the chat window (onLayerOpen). The action panel and the
 * sticker bar register no isOpen: small popovers of the dock, not main layers.
 */

const closers = new Set();
const escapers = new Set();
/** closer → isOpen() of the main layers */
const layers = new Map();
const openers = new Set();

/**
 * @param {() => void} fn closes one overlay; returns it, to pass to closeOthers later
 * @param {() => boolean} [isOpen] the overlay is a main layer and is on screen now
 */
export function registerCloser(fn, isOpen) {
  closers.add(fn);
  if (isOpen) layers.set(fn, isOpen);
  return fn;
}

/** closer → () => true while that layer lets taps on the 3D world through (a side panel on a wide screen) */
const through = new Map();
/** The layer opened with `closer` leaves the world clickable while `fn()` is true (a panel that sits beside the world, not over it). */
export function worldTapsThrough(closer, fn) { through.set(closer, fn); }
/** A main layer is on screen that does NOT let taps through to the world (the world's taps wait while it is open). */
export function blocksWorld() {
  for (const [closer, isOpen] of layers) {
    try { if (isOpen() && !(through.has(closer) && through.get(closer)())) return true; } catch (_) { /* half built: not open */ }
  }
  return false;
}

/** Close every registered overlay except `except`; `except` a main layer = it is opening now. */
export function closeOthers(except) {
  for (const fn of closers) if (fn !== except) fn();
  if (except && layers.has(except)) {
    for (const f of openers) f();
    Promise.resolve().then(watchLayers); // the opener shows itself right after this call
  }
}

/** A main layer (panel, Hub, games card…) is on screen. */
export function anyOpen() {
  for (const isOpen of layers.values()) { try { if (isOpen()) return true; } catch (_) { /* half built: not open */ } }
  return false;
}

/** Called each time a main layer opens (the chat window folds). */
export function onLayerOpen(fn) { openers.add(fn); return fn; }

/** Called once the last main layer has closed (the cards held for it show). */
const closedFns = new Set();

// body.layer-open while a main layer is on screen (phones hide zone 5's cards under it: hud.css). Panels close in
// many ways (✕, Esc, a tap outside, a feature closing its own), so the end is asked for while one is open, not told.
let watch = 0;
/** Check now, and keep checking while a main layer is open. */
export function watchLayers() {
  if (typeof document === 'undefined') return;
  const open = anyOpen();
  document.body.classList.toggle('layer-open', open);
  if (open && !watch) watch = setInterval(watchLayers, 300);
  if (!open && watch) {
    clearInterval(watch); watch = 0;
    for (const f of closedFns) { try { f(); } catch (e) { console.error(e); } }
  }
}

/** Close everything (leaving the game, Esc). */
export function closeAllOverlays() {
  closeOthers(null);
}

/** A popup that Esc dismisses but opening another overlay should not (a result card…). */
export function onEscape(fn) {
  escapers.add(fn);
  return fn;
}

// One Esc for every popup. A text field handles its own Esc (the chat box closes the chat, not the Hub).
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  closeAllOverlays();
  for (const fn of escapers) fn();
});
