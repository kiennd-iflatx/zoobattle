/**
 * The 3D canvas's place on the page, for code that pins DOM to the 3D picture every frame (an arrow, a bubble).
 * Reading getBoundingClientRect() in a frame after other DOM writes forces the browser to lay the page out there
 * and then (in a crowd ~5% of a phone's CPU, 2026-12-08); the canvas only moves when the window or the screen
 * changes, so it is measured once and again only after that.
 */
let cached = null, el = null;
const forget = () => { cached = null; };
if (typeof window !== 'undefined') {
  window.addEventListener('resize', forget);
  window.addEventListener('orientationchange', forget);
}

/** { left, top, width, height } of `canvas` (the renderer's domElement), cached until it resizes. */
export function canvasRect(canvas) {
  if (canvas !== el) {
    el = canvas; cached = null;
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(forget).observe(canvas);
  }
  if (!cached) { const r = canvas.getBoundingClientRect(); cached = { left: r.left, top: r.top, width: r.width, height: r.height }; }
  return cached;
}
