/**
 * Screen classes — the one place that names the HUD's breakpoints. Sets exactly one size class on <html>
 * (styles/tokens.css reads it) and the HUD's input style, and gives JS the same answers:
 *
 *   scr-low    ≤ 500 px high (a phone on its side, a very short window) — wins over the others
 *   scr-phone  ≤ 560 px wide (a phone held upright)
 *   scr-desk   ≥ 1180 px wide with a mouse (or no pointer)
 *   scr-tab    everything else (touch tablets either way up, narrow desktop windows)
 *
 *   hud-touch  a touch screen that is not a desktop, or any phone-sized screen: joystick + thumb cluster
 *   hud-mouse  otherwise: action bar with key caps + one-line chat bar
 *
 * `touch` on <html> (any touch input, game/player.js) is kept as it was: name tags and pickers read it.
 * No imports: any module may read these at load.
 */
const mm = q => (typeof matchMedia === 'function' ? matchMedia(q) : { matches: false, addEventListener() {} });

export const QUERIES = {
  low: '(max-height: 500px)',
  phone: '(max-width: 560px)',
  desk: '(min-width: 1180px) and (pointer: fine), (min-width: 1180px) and (pointer: none)',
};
export const LOW = mm(QUERIES.low);
export const PHONE = mm(QUERIES.phone);
const DESK_WIDE = mm(QUERIES.desk);
/** A desktop: wide, with a mouse, and not short (the same answer as the scr-desk class). */
export const DESKTOP = mm('(min-width: 1180px) and (min-height: 501px) and (pointer: fine), (min-width: 1180px) and (min-height: 501px) and (pointer: none)');
// The same test as game/player.js (which sets `touch` on <html>), so the answer does not depend on which module loads first
const HAS_TOUCH = typeof window !== 'undefined' && ((window.matchMedia && matchMedia('(any-pointer: coarse)').matches) || navigator.maxTouchPoints > 0 || 'ontouchstart' in window);
const ANY_TOUCH = () => HAS_TOUCH || (typeof document !== 'undefined' && document.documentElement.classList.contains('touch'));

/** 'low' | 'phone' | 'desk' | 'tab' */
export function screenClass() {
  if (LOW.matches) return 'low';
  if (PHONE.matches) return 'phone';
  if (DESK_WIDE.matches) return 'desk';
  return 'tab';
}
/** True when the HUD is the touch one (joystick, thumb cluster, chat behind the cluster's button). */
export function hudTouch() {
  const c = screenClass();
  return c === 'phone' || (ANY_TOUCH() && c !== 'desk');
}

const listeners = [];
/** Called with no arguments whenever the size class or the input style changes. */
export function onScreenChange(fn) { listeners.push(fn); }

let last = '';
function sync() {
  if (typeof document === 'undefined') return;
  const c = screenClass(), touch = hudTouch(), key = c + (touch ? ':t' : ':m');
  if (key === last) return;
  last = key;
  const cl = document.documentElement.classList;
  for (const k of ['low', 'phone', 'desk', 'tab']) cl.toggle('scr-' + k, k === c);
  cl.toggle('hud-touch', touch);
  cl.toggle('hud-mouse', !touch);
  for (const f of listeners) f();
}
for (const q of [LOW, PHONE, DESK_WIDE]) q.addEventListener('change', sync);
// game/player.js adds `touch` on the first finger: the HUD turns to its touch form then
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') queueMicrotask(sync); }, { capture: true, passive: true });
}
sync();

/*
 * The live layout width as `--vw` on <html>. Panels size themselves with `calc(var(--vw, 100vw) - 32px)`, not `100vw`:
 * Safari on iPad leaves `vw` at the old orientation's value (or at a width with the toolbar in a different state) for a
 * while after a rotation or a toolbar change, which left a wide panel (the wardrobe) wider than the screen until the
 * next rotation. clientWidth follows the real layout, and it is read again whenever the window, the visual viewport or
 * the orientation changes (twice more after a rotation, while Safari settles).
 */
if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.documentElement && document.documentElement.style && document.documentElement.style.getPropertyValue) {
  const de = document.documentElement;
  const syncSize = () => {
    const w = de.clientWidth || window.innerWidth;
    if (w && de.style.getPropertyValue('--vw') !== w + 'px') de.style.setProperty('--vw', w + 'px');
  };
  const later = () => { syncSize(); setTimeout(syncSize, 250); setTimeout(syncSize, 800); };
  window.addEventListener('resize', syncSize, { passive: true });
  window.addEventListener('orientationchange', later, { passive: true });
  window.addEventListener('pageshow', syncSize, { passive: true });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', syncSize, { passive: true });
  syncSize();
}
