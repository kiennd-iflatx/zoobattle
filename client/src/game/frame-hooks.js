/**
 * Frame hooks (pure, unit tested): the one place a module runs code every frame outside app.js.
 * app.js `frame` (paced by frame-pacer.js: 60 fps, 30 with the battery saver) runs every hook once per
 * drawn frame, after the camera is placed and before the render, on the menu as well as in the zoo.
 * A module never starts a requestAnimationFrame loop of its own (static test: frame-loop.test.js).
 *
 *   const off = onFrame('ghostZap', (dt, now) => { ...; if (done) off(); });
 *
 * `dt` = seconds since the last drawn frame (not clamped: clamp it as the effect needs), `now` = the frame's
 * time in ms (the animation-frame timestamp, same clock as performance.now()). Hooks run by `order`
 * (lower first), then in the order they were added. A hook that throws stays registered (its module still holds
 * the stop function and would never start again) and is logged once per label. A hook added or removed while the hooks run takes effect from the next frame.
 */
let hooks = []; // { label, fn, order, seq, live }
let seq = 0, lastNow = null;
const logged = new Set(); // labels whose throw was logged (once each)

/** Run `fn(dt, now)` every frame from the next one; returns the function that stops it (safe to call twice). */
export function onFrame(label, fn, { order = 0 } = {}) {
  const h = { label, fn, order, seq: seq++, live: true };
  hooks = hooks.concat(h).sort((a, b) => a.order - b.order || a.seq - b.seq);
  return () => {
    if (!h.live) return;
    h.live = false;
    hooks = hooks.filter(x => x !== h);
  };
}

/** Run `fn(dt, now)` every frame from the next one for as long as it returns true (a short animation). */
export function whileFrame(label, fn) {
  const off = onFrame(label, (dt, now) => { if (!fn(dt, now)) off(); });
  return off;
}

/**
 * app.js, once per drawn frame. `perf` (ui/perf-stats Perf) times each hook under its label
 * (?stats extra lines); app.js times the whole call as the `hooks` phase.
 */
export function runFrameHooks(now, perf = null) {
  const dt = lastNow === null || now < lastNow ? 0 : (now - lastNow) / 1000;
  lastNow = now;
  const list = hooks;
  for (let i = 0; i < list.length; i++) {
    const h = list[i];
    if (!h.live) continue;
    const t0 = perf ? perf.now() : 0;
    try { h.fn(dt, now); } catch (e) {
      if (!logged.has(h.label)) { logged.add(h.label); console.error(`frame hook ${h.label}`, e); }
    }
    if (perf) perf.addExtra(h.label, t0);
  }
}

/** Labels of the hooks now running (tests, ?stats). */
export function frameHookLabels() { return hooks.map(h => h.label); }

/**
 * Run `fn(now)` once on the next animation frame (one-shot DOM timing: layout exists, a transition starts, a read-then-write
 * after the next paint). Returns a cancel function (safe to call after it ran). When there is no requestAnimationFrame
 * (a test, a worker) `miss` decides: 'timer' (default) runs it after 16 ms, 'sync' runs it now and returns null, 'skip' never
 * runs it and returns null.
 */
export function nextFrame(fn, miss = 'timer') {
  if (typeof requestAnimationFrame !== 'function') {
    if (miss === 'skip') return null;
    if (miss === 'sync') { fn(); return null; }
    const id = setTimeout(fn, 16);
    return () => clearTimeout(id);
  }
  const id = requestAnimationFrame(fn);
  return () => { if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); };
}
