/**
 * A tiny fps number in the corner, only on a server that has debug tools (GET /api/debug/on says debug: true) and never in
 * the CrazyGames build. Updated twice a second from the frame loop; ?stats has its own big overlay.
 */
let on = false, el = null, n = 0, t0 = 0;

if (import.meta.env.VITE_PORTAL !== 'crazygames' && typeof fetch === 'function') {
  fetch('/api/debug/on', { cache: 'no-store' })
    .then(r => (r.ok ? r.json() : null))
    .then(j => { on = !!(j && j.debug === true); })
    .catch(() => { /* no debug tools here */ });
}

function frame() {
  if (!on) return;
  const t = performance.now();
  n++;
  if (!t0) { t0 = t; return; }
  if (t - t0 < 500) return;
  const fps = Math.round(n * 1000 / (t - t0));
  n = 0; t0 = t;
  if (!el) {
    el = document.createElement('div');
    el.id = 'fpsBadge';
    el.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:9998;padding:1px 5px;font:bold 11px/1.3 monospace;background:rgba(0,0,0,.55);border-radius:4px;pointer-events:none;user-select:none;-webkit-user-select:none';
    document.body.appendChild(el);
  }
  el.textContent = `${fps} fps`;
  el.style.color = fps >= 50 ? '#6f6' : fps >= 30 ? '#fd4' : '#f66';
}

export const FpsBadge = { frame };
