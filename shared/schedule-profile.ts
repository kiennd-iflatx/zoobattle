/**
 * Schedule profile — which clock the timed events follow on this server. Data: game-data
 * `scheduleProfiles.<name>` ({ venue, bots }); no name = the bundled Vietnam
 * schedule (game-data `venue`, `bots`), unchanged.
 *
 * The server and the bots runner call `applyScheduleProfile(gameData, process.env.ZOO_SCHEDULE)` once at
 * startup, before anything reads those sections (they are changed in place, so every consumer sees
 * the chosen values). The server then sends `scheduleOf(gameData)` to every client (MSG.SCHEDULE) and
 * the client lays it over its data with `applyServerSchedule` (the boot sync of game-data already carries the same values; this message covers a server restarted mid-session), so changing times needs a
 * server deploy only.
 */

interface Sched { utcOffsetMin?: number; reserveBeforeSec?: number; schedule?: unknown[] }
interface Data {
  venue: Sched;
  bots?: { dayOffsetMin?: number; director?: { hourFactor?: number[] }; hourProfiles?: Record<string, number[]>; concert?: Record<string, unknown> };
  scheduleProfiles?: Record<string, { venue?: Sched; bots?: Record<string, unknown> }>;
}

export interface ServerSchedule { utcOffsetMin: number; schedule: unknown[] }

/** Names of the profiles in the data (besides the default Vietnam one). */
export function scheduleProfileNames(data: Data): string[] {
  return Object.keys(data.scheduleProfiles || {}).filter(k => !k.startsWith('_'));
}

/** Lay profile `name` over `data` in place. '' / undefined / 'vn' = nothing changes. Throws on an unknown name. */
export function applyScheduleProfile(data: Data, name?: string | null): string {
  const key = String(name || '').trim().toLowerCase();
  if (!key || key === 'vn') return 'vn';
  const p = data.scheduleProfiles && data.scheduleProfiles[key];
  if (!p || key.startsWith('_')) throw new Error(`ZOO_SCHEDULE=${key}: unknown schedule profile (known: vn, ${scheduleProfileNames(data).join(', ')})`);
  if (p.venue) Object.assign(data.venue, JSON.parse(JSON.stringify(p.venue)));
  const b = p.bots;
  if (b && data.bots) {
    const copy = JSON.parse(JSON.stringify(b));
    if (copy.dayOffsetMin != null) data.bots.dayOffsetMin = copy.dayOffsetMin;
    if (copy.hourFactor && data.bots.director) data.bots.director.hourFactor = copy.hourFactor;
    if (copy.hourProfiles) data.bots.hourProfiles = copy.hourProfiles;
  }
  return key;
}

/** The schedule the server sends to clients: what is in force now. */
export function scheduleOf(data: Data): ServerSchedule {
  return { utcOffsetMin: data.venue.utcOffsetMin || 0, schedule: JSON.parse(JSON.stringify(data.venue.schedule || [])) };
}

/** Client side: lay what the server sent over the bundled data (in place). Anything malformed is ignored. */
export function applyServerSchedule(data: Data, s: Partial<ServerSchedule> | null | undefined): boolean {
  if (!s || !Array.isArray(s.schedule) || typeof s.utcOffsetMin !== 'number') return false;
  data.venue.utcOffsetMin = s.utcOffsetMin;
  data.venue.schedule = s.schedule;
  return true;
}
