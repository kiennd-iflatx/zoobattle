/**
 * Venue schedule — the shows on Sân Khấu Bất Ổn (concerts, performances…), worked out from the
 * wall clock alone, as world-clock does for the sky: the server and every client get the same
 * answer from the same timestamp. Data: game-data `venue` ({ utcOffsetMin, reserveBeforeSec,
 * schedule: [{ id, kind?, name, icon?, at: 'HH:MM', durationMin, days?: [1..7], night? }] }), times in the zoo's
 * own time zone (utcOffsetMin, Việt Nam = 420), days ISO weekdays (1 = thứ Hai, 7 = Chủ nhật; all
 * days when left out). kind: which program plays (default the id: several times of one show share it);
 * night: true = it must fall in the game's night (server/src/venue checks it at startup).
 * The one source: venue-schedule.js only re-exports it for require.
 */

const DAY = 24 * 60 * 60 * 1000;

export interface ScheduleEntry { id: string; kind?: string; name: string; icon?: string; at: string; durationMin: number; days?: number[]; night?: boolean }
export interface VenueData { utcOffsetMin?: number; reserveBeforeSec?: number; schedule?: ScheduleEntry[] }
export interface Show { id: string; kind: string; name: string; icon: string; startMs: number; endMs: number }

/** The show times of one entry that start between `from` and `to` (ms), with the day before it too. */
function occurrences(v: VenueData, s: ScheduleEntry, from: number, to: number): Show[] {
  const off = (v.utcOffsetMin || 0) * 60000;
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s.at || ''));
  if (!m) return [];
  const atMs = (Number(m[1]) * 60 + Number(m[2])) * 60000;
  const len = Math.max(1, Number(s.durationMin) || 0) * 60000;
  const out: Show[] = [];
  // Local midnights from the day before `from` (a show that started yesterday may still be on)
  for (let day = Math.floor((from + off) / DAY) - 1; day * DAY - off <= to; day++) {
    const start = day * DAY - off + atMs;
    const iso = ((new Date(day * DAY).getUTCDay() + 6) % 7) + 1;
    if (s.days && s.days.length && !s.days.includes(iso)) continue;
    if (start + len > from && start <= to) out.push({ id: s.id, kind: s.kind || s.id, name: s.name, icon: s.icon || '', startMs: start, endMs: start + len });
  }
  return out;
}

/** Every show that is on or starts between `from` and `to` (ms), earliest first. */
export function showsBetween(v: VenueData | null | undefined, from: number, to: number): Show[] {
  const out: Show[] = [];
  for (const s of (v && v.schedule) || []) out.push(...occurrences(v as VenueData, s, from, to));
  return out.sort((a, b) => a.startMs - b.startMs);
}

/** The show on at `now`, or null. */
export function showAt(v: VenueData | null | undefined, now: number): Show | null {
  return showsBetween(v, now, now).find(s => s.startMs <= now && now < s.endMs) || null;
}

/** The next show starting after `now` within `withinMs` (default a day), or null. */
export function nextShow(v: VenueData | null | undefined, now: number, withinMs = DAY): Show | null {
  return showsBetween(v, now, now + withinMs).find(s => s.startMs > now) || null;
}

/**
 * A show that keeps the venue from something lasting `forSec` from `now`: one on now, or one starting
 * before it would be over plus the setting-up time (reserveBeforeSec). null = the venue is free.
 */
export function showConflict(v: VenueData | null | undefined, now: number, forSec: number): Show | null {
  const until = now + (Math.max(0, forSec || 0) + ((v && v.reserveBeforeSec) || 0)) * 1000;
  return showsBetween(v, now, until)[0] || null;
}

/** "20:00" of a timestamp in the zoo's time zone. */
export function clockText(v: VenueData | null | undefined, ms: number): string {
  const d = new Date(ms + ((v && v.utcOffsetMin) || 0) * 60000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
