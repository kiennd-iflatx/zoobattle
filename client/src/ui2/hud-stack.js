/**
 * Measures the bottom edge of the HUD's top-left stack (player card + quest line, 1-2 lines) once per change into
 * --ui-hud-stack-b (px from the top of the screen), so a portrait side panel starts below all of it.
 * Idempotent: call it as often as you like (a dock calls it when it is made). Writes only when the number changes.
 */
let ro = null;
let last = null;
let target = null;
let queued = false;

function measure() {
  queued = false;
  attach();
  const tl = target && target.isConnected ? target : null;
  const root = document.documentElement;
  let v = null;
  if (tl && !tl.hidden) {
    const r = tl.getBoundingClientRect();
    /* portrait: the button row's second line hangs at the right, a side panel starts under it too */
    const tr = document.querySelector('[data-ui="hud-tr"]');
    const b = Math.max(r.bottom, tr && !tr.hidden ? tr.getBoundingClientRect().bottom : 0);
    if (r.height > 0) v = Math.ceil(b) + 'px';
  }
  if (v === last) return;
  last = v;
  if (v) root.style.setProperty('--ui-hud-stack-b', v);
  else root.style.removeProperty('--ui-hud-stack-b');
}

function queue() {
  if (queued) return;
  queued = true;
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(measure); else measure();
}

function attach() {
  const tl = document.querySelector('[data-ui="hud-tl"]');
  if (!tl || tl === target) return;
  if (ro) ro.disconnect();
  target = tl;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(queue);
    ro.observe(tl);
    for (const c of tl.children) ro.observe(c);
    const tr = document.querySelector('[data-ui="hud-tr"]');
    if (tr) ro.observe(tr);
  }
}

export function watchHudStack() {
  attach();
  if (!watchHudStack.bound) {
    watchHudStack.bound = true;
    window.addEventListener('resize', queue);
  }
  queue();
}
