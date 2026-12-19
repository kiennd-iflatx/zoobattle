/**
 * Taps on UI while another finger is already on the screen.
 *
 * Phones only turn a touch into a `click` when it is the only finger down, so with one thumb on the
 * joystick, every button pressed by the other hand (dock, ⚙️, 🔔, panels…) stayed dead. This listens
 * once on the whole document: when a finger goes down on UI (not the 3D canvas) while other fingers are
 * already down, and lifts on that same element, it calls element.click() itself. Buttons keep their
 * ordinary `click` listeners. A browser that does send the native click anyway gets it swallowed, so
 * the action runs once — also when that click lands on something else that appeared under the finger
 * meanwhile (Gửi closes the sticker bar and the "Gửi sticker" row takes its place).
 *
 * "Another finger is down" is the browser's own answer (a touch that is not the primary pointer), not a
 * count of ours: on iPad a finger taken over by a system gesture (a swipe from the edge, next to the
 * joystick) never sent its pointerup, so a count stayed at one forever and every later tap was clicked
 * twice, the second click landing on whatever had just appeared.
 */
const CLICKABLE = 'button, a[href], summary, label, [role="button"], [role="tab"], [role="menuitem"], [role="option"], input[type="checkbox"], input[type="radio"]';
const NATIVE_CLICK_WINDOW_MS = 700;

const NATIVE_CLICK_PX = 32;  // a native click this close to our own one, in that window, is the same tap
const pending = new Map();  // pointerId → clickable element it went down on (only when another finger was down)
let synthesized = null;     // { el, at, x, y }: the last element we clicked ourselves, where

/** Not UI to click: the 3D view and the joystick read pointer events themselves; text fields need focus, not a click. */
const SKIP = 'canvas, #joyZone, #joy, input:not([type="checkbox"]):not([type="radio"]), textarea, select';

/** The element a tap should click: the nearest button-like ancestor, else the touched element itself
 * (cards, list rows and clocks built from divs listen for `click` too). */
function clickableAt(target) {
  if (!(target instanceof Element) || target === document.body || target === document.documentElement) return null;
  if (target.closest(SKIP)) return null;
  const el = target.closest(CLICKABLE) || target;
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') return null;
  return el;
}

function onDown(e) {
  if (e.pointerType !== 'touch') return;
  if (e.isPrimary) { pending.clear(); return; } // the only finger: the browser's own click does the job
  const el = clickableAt(e.target);
  if (el) pending.set(e.pointerId, el);
}

function onUp(e) {
  if (e.pointerType !== 'touch') return;
  const el = pending.get(e.pointerId);
  pending.delete(e.pointerId);
  if (!el || !el.isConnected) return;
  // Touches are captured by the element they started on, so check where the finger actually lifted
  const r = el.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
  if (clickableAt(el) !== el) return; // became disabled meanwhile
  synthesized = { el, at: performance.now(), x: e.clientX, y: e.clientY };
  el.click();
}

function onCancel(e) { pending.delete(e.pointerId); }

/** A native click right after our own one on the same element is the browser catching up: drop it. */
function onClick(e) {
  if (!e.isTrusted || !synthesized) return;
  const { el, at, x, y } = synthesized;
  if (performance.now() - at > NATIVE_CLICK_WINDOW_MS) { synthesized = null; return; }
  if (el === e.target || el.contains(e.target) || Math.hypot(e.clientX - x, e.clientY - y) < NATIVE_CLICK_PX) {
    synthesized = null;
    e.stopImmediatePropagation(); e.preventDefault();
  }
}

let installed = false;
export function installMultiTouchTaps() {
  if (installed) return;
  installed = true;
  window.addEventListener('pointerdown', onDown, { capture: true, passive: true });
  window.addEventListener('pointerup', onUp, { capture: true, passive: true });
  window.addEventListener('pointercancel', onCancel, { capture: true, passive: true });
  window.addEventListener('click', onClick, { capture: true });
  window.addEventListener('blur', () => { pending.clear(); });
}
