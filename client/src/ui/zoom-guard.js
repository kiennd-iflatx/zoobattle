/**
 * The page never zooms (iPad / iPhone Safari). iOS ignores `maximum-scale` and `user-scalable` for pinches, and
 * `touch-action: manipulation` (base.css) only stops the double-tap: two fingers on the HUD (a thumb on the joystick,
 * another on a button) pinched the whole game in, and since the 3D canvas takes every touch (`touch-action: none`)
 * there was nothing left to pinch it back out: the player stayed stuck zoomed in.
 * - Safari's pinch runs on its own gesture events: cancelled here, everywhere (the game's own two-finger controls —
 *   camera, previews — read pointer events, which still arrive).
 * - Zoomed anyway (an old Safari, a text field it zoomed into): the viewport is set again, which makes Safari go back
 *   to scale 1, when the zoom is seen and when a text field loses focus.
 */
const VIEWPORT = 'width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover';

/** @param {Document} doc @param {Window} win */
export function installZoomGuard(doc = typeof document !== 'undefined' ? document : null, win = typeof window !== 'undefined' ? window : null) {
  if (!doc || !win) return null;
  const stop = e => { if (e.cancelable !== false) e.preventDefault(); };
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) doc.addEventListener(type, stop, { passive: false });

  let pending = 0;
  /** Back to scale 1: Safari applies the viewport again when its content changes (set it off and back). */
  function unzoom() {
    const vv = win.visualViewport;
    if (!vv || !(vv.scale > 1.01)) return false;
    const meta = doc.querySelector('meta[name="viewport"]');
    if (!meta) return false;
    meta.setAttribute('content', VIEWPORT.replace('maximum-scale=1', 'maximum-scale=1.0001'));
    win.setTimeout(() => meta.setAttribute('content', VIEWPORT), 30);
    return true;
  }
  const later = () => { if (!pending) pending = win.setTimeout(() => { pending = 0; unzoom(); }, 250); };
  if (win.visualViewport) win.visualViewport.addEventListener('resize', later);
  // a text field Safari zoomed into: back out once the keyboard goes
  doc.addEventListener('focusout', e => { const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) later(); });
  return { unzoom };
}

installZoomGuard();
