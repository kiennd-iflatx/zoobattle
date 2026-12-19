/**
 * Tap-to-explain on touch screens. A small icon or number that does nothing when pressed (👥 3 in "Đi đâu?",
 * ❤️ hearts, a tag) says what it is through its `title`, which a mouse shows on hover but a finger never
 * sees. One listener on the whole page: a short tap on such an element (or inside one) shows its title in a
 * bubble over it for a few seconds; a tap elsewhere, a scroll or another tip takes it away.
 *
 * Buttons and other things that act on a tap are left alone (their title stays the mouse's hover text), so
 * a tip never comes in the way of an action. A new explained icon only needs a `title`; nothing to register.
 */
const ACTIVE = 'button, a[href], summary, label, input, select, textarea, [role="button"], [role="tab"], [role="menuitem"], [role="option"], canvas, #joyZone';
const SHOW_MS = 3200;
const TAP_MS = 450;   // longer is a press or a drag, not a tap
const TAP_PX = 12;

let bubble = null, hideTimer = 0, down = null;

function ensure() {
  if (bubble) return bubble;
  bubble = document.createElement('div');
  bubble.className = 'tapTip';
  bubble.setAttribute('role', 'tooltip');
  bubble.hidden = true;
  document.body.append(bubble);
  return bubble;
}

export function hideTip() {
  clearTimeout(hideTimer);
  if (bubble) bubble.hidden = true;
}

/** The element whose title explains this tap, or null when the tap belongs to something that acts. */
export function tipTarget(target) {
  if (!(target instanceof Element)) return null;
  const el = target.closest('[title]');
  if (!el || !el.getAttribute('title')) return null;
  if (el.closest(ACTIVE)) return null; // an action owns the tap (also an icon inside a button)
  return el;
}

/** Bubble above the element, inside the screen; below it when there is no room above. */
function show(el) {
  const b = ensure();
  b.textContent = el.getAttribute('title');
  b.hidden = false;
  b.style.left = '0px'; b.style.top = '0px';
  const r = el.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight;
  const vw = innerWidth, m = 8;
  const x = Math.max(m, Math.min(vw - w - m, r.left + r.width / 2 - w / 2));
  const above = r.top - h - 8;
  const y = above >= m ? above : r.bottom + 8;
  b.style.left = `${Math.round(x)}px`;
  b.style.top = `${Math.round(y)}px`;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hideTip, SHOW_MS);
}

function onDown(e) {
  if (bubble && !bubble.hidden) hideTip();
  down = e.pointerType === 'touch' && e.isPrimary ? { x: e.clientX, y: e.clientY, at: performance.now() } : null;
}

function onUp(e) {
  const d = down; down = null;
  if (!d || e.pointerType !== 'touch') return;
  if (performance.now() - d.at > TAP_MS || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_PX) return;
  const el = tipTarget(e.target);
  if (el) show(el);
}

/** Once, at start-up (main.ts). */
export function installTapTips() {
  document.addEventListener('pointerdown', onDown, { capture: true, passive: true });
  document.addEventListener('pointerup', onUp, { capture: true, passive: true });
  addEventListener('scroll', hideTip, { capture: true, passive: true });
}
