/**
 * How near or far the player looks at the world: a factor on the camera's usual zoom (engine.baseZoom), kept in
 * Settings.viewZoom. It only frames the free walk; every moment that frames the view itself (the dollhouse view
 * of a building, a seat, a box opening, a photo, app.viewFocus) goes on from the usual zoom, so it reads the same
 * from any distance and gives the walk back its own when it ends.
 *   - wheel (a mouse notch or a trackpad scroll) and Ctrl+wheel (a trackpad pinch: the browser's page zoom is
 *     kept off the canvas), two fingers on the canvas (fingers on the joystick or a button do not count, the
 *     touch events list only the fingers that started on the canvas), + and − keys;
 *   - one smooth step per frame towards the wanted factor, so a wheel notch glides;
 *   - the far limit depends on the graphics level (Settings.qualityProfile().zoomOut): seeing farther draws more.
 * Pure helpers live in view-zoom-rules.js.
 */
import { Settings } from './settings.js';
import { clampFactor, wheelStep, pinchFactor, KEY_STEP } from './view-zoom-rules.js';

let want = null; // the factor asked for (null until read from Settings)
let cur = null;  // the factor shown now
let saveTimer = 0;

function limits() { const q = Settings.qualityProfile(); return { min: q.zoomOut, max: q.zoomIn }; }
function ask(f) {
  const { min, max } = limits();
  want = clampFactor(f, min, max);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => Settings.set('viewZoom', Math.round(want * 1000) / 1000), 500); // remembered, written once the gesture rests
}
function ensure() {
  if (want !== null) return;
  const { min, max } = limits();
  want = cur = clampFactor(Settings.get('viewZoom'), min, max);
}

Settings.on((key, v) => { if (key === 'viewZoom' && want !== null && Math.abs(v - want) > 0.002) want = clampFactor(v, limits().min, limits().max); });

export const ViewZoom = {
  /** The factor to apply this frame (eased towards what was asked); dt in seconds. */
  update(dt) {
    ensure();
    const { min, max } = limits();
    if (want < min || want > max) want = clampFactor(want, min, max); // a lower graphics level came in
    const gap = want - cur;
    cur = Math.abs(gap) < 0.0005 ? want : cur + gap * (1 - Math.exp(-10 * dt));
    return cur;
  },
  get factor() { ensure(); return cur; },
  zoomBy(k) { ensure(); ask(want * k); },
  reset() { ask(Settings.DEFAULTS.viewZoom); },
  /** Wire the inputs to the 3D canvas. `isFree()` says whether the walk view is the one showing (else the input is ignored). */
  install(canvas, isFree = () => true) {
    canvas.addEventListener('wheel', e => {
      if (e.ctrlKey) e.preventDefault(); // a trackpad pinch must not zoom the page
      if (!isFree()) return;
      e.preventDefault();
      ensure();
      ask(want * wheelStep(e.deltaY, e.deltaMode, e.ctrlKey));
    }, { passive: false });
    let p0 = 0, f0 = 1; // the finger distance and the factor when two fingers went down
    const span = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    canvas.addEventListener('touchstart', e => {
      if (e.targetTouches.length === 2) { ensure(); p0 = span(e.targetTouches); f0 = want; }
    }, { passive: true });
    canvas.addEventListener('touchmove', e => {
      if (e.targetTouches.length !== 2 || !p0 || !isFree()) return;
      ask(f0 * pinchFactor(span(e.targetTouches), p0));
    }, { passive: true });
    canvas.addEventListener('touchend', () => { p0 = 0; }, { passive: true });
    canvas.addEventListener('touchcancel', () => { p0 = 0; }, { passive: true });
    window.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || !isFree()) return;
      const ae = document.activeElement;
      if (ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT' || ae.isContentEditable)) return;
      if (e.code === 'Equal' || e.code === 'NumpadAdd') ViewZoom.zoomBy(KEY_STEP);
      else if (e.code === 'Minus' || e.code === 'NumpadSubtract') ViewZoom.zoomBy(1 / KEY_STEP);
      else if (e.code === 'Digit0' || e.code === 'Numpad0') ViewZoom.reset();
    });
  },
};
