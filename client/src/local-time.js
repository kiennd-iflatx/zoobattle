/**
 * Times shown to the player are in the player's own time zone (the browser's), whatever zone the
 * server's schedule is written in: a show is a UTC instant (shared/venue-schedule startMs), only the
 * words on screen are local. No imports, so i18n.js can use it too.
 */

/** "20:30" / "8:30 PM" of an instant in the browser's time zone, in the format of `locale`. */
export function localClock(ms, locale) {
  try { return new Date(ms).toLocaleTimeString(locale || undefined, { hour: 'numeric', minute: '2-digit' }); } catch { /* bad locale tag */ }
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Calendar days from `nowMs` to `ms` on the player's own calendar (0 = today, 1 = tomorrow). */
export function localDayDiff(ms, nowMs) {
  const a = new Date(ms), b = new Date(nowMs);
  return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 86400000);
}

/** Monday-first weekday index 0..6 of an instant on the player's calendar. */
export const localWeekday = ms => (new Date(ms).getDay() + 6) % 7;

/** Hour 0..23 of an instant on the player's clock. */
export const localHour = ms => new Date(ms).getHours();
