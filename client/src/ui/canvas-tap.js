/**
 * One rule for "was that a tap on the canvas?" (animals, players, badges, booths, build mode).
 * A child's finger slides a little between down and up, so a touch gets more room than a mouse;
 * the time is measured from the events' own time stamps, so one long frame on a slow tablet does
 * not turn a quick tap into a press that is ignored.
 */
export const TAP_SLOP = { mouse: 6, pen: 10, touch: 14 };
export const TAP_MS = 600;

/** Where and when a pointer went down. */
export function tapStart(e) {
  return { x: e.clientX, y: e.clientY, t: e.timeStamp, type: e.pointerType || 'mouse' };
}

/** How far that pointer may slide and still be a tap. */
export function tapSlop(type) { return TAP_SLOP[type] ?? TAP_SLOP.pen; }

/** True when pointer `e` coming up ends a tap that started at `down` (from tapStart). */
export function isTap(down, e) {
  if (!down) return false;
  return Math.hypot(e.clientX - down.x, e.clientY - down.y) <= tapSlop(down.type)
    && e.timeStamp - down.t <= TAP_MS;
}
