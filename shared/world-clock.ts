/**
 * World clock — time of day and weather, worked out from the wall clock alone.
 *
 * Every client and the server compute the same answer from the same timestamp, so the whole
 * game shares one sky without any network message: clients only correct their clock by the
 * server's (ROOM_JOINED.serverNow). The one source: world-clock.js only re-exports it for require.
 */

import { tx } from './text.ts';
import gameData from './game-data.ts';

// The numbers are game-data `clock` (rules.json): a server deploy changes them, never a client build.
const CLOCK = gameData.clock;
const PHASE_LIST = CLOCK.phases as { id: PhaseId; icon: string; minutes: number }[];
export const DAY_MS: number = PHASE_LIST.reduce((n, p) => n + p.minutes, 0) * 60 * 1000; // one game day in real ms (the sum of the phases' minutes)
/**
 * Where the game day starts on the wall clock. A game day is 90 minutes (it divides 24 h, so every real day
 * repeats the same sky) and night is its last 30: 00:00–00:30, 01:30–02:00… UTC. A show booked at a night's
 * start (checked by server/src/venue) always plays in the dark.
 */
export const DAY_OFFSET_MS: number = CLOCK.offsetMs;

export type PhaseId = 'morning' | 'afternoon' | 'evening' | 'night';
export type WeatherKind = 'clear' | 'rain' | 'snow';

export interface Phase { id: PhaseId; name: string; icon: string; minutes: number; start: number; end: number }

function withBounds(list: Omit<Phase, 'start' | 'end'>[]): Phase[] {
  const total = list.reduce((s, p) => s + p.minutes, 0);
  let at = 0;
  return list.map(p => { const start = at; at += p.minutes / total; return Object.defineProperties({ start, end: at }, Object.getOwnPropertyDescriptors(p)) as Phase; });
}

/**
 * The phases in order from the start of the game day, with their length in real minutes (they
 * add up to 90). Night is long enough for a show on Sân Khấu Bất Ổn.
 * start/end: where each phase sits in the day, 0..1.
 */
const PHASE_NAME: Record<PhaseId, () => string> = {
  morning: () => tx('phaseMorning'), afternoon: () => tx('phaseAfternoon'), evening: () => tx('phaseEvening'), night: () => tx('phaseNight'),
};
export const PHASES: readonly Phase[] = withBounds(PHASE_LIST.map(p => ({ id: p.id, get name() { return PHASE_NAME[p.id](); }, icon: p.icon, minutes: p.minutes })));

export const WEATHER: { slotMs: number; chance: number; minMs: number; maxMs: number; fadeMs: number; snowMonths: number[]; stormChance: number; wind: { slotMs: number; chance: number; minMs: number; maxMs: number; fadeMs: number } } = CLOCK.weather;

export interface TimeOfDay {
  t: number;            // 0..1 through the game day
  phase: PhaseId;
  phaseIndex: number;
  phaseT: number;       // 0..1 through the current phase
  isNight: boolean;
  msToNextPhase: number;
}

export interface Weather {
  kind: WeatherKind;
  storm?: boolean;      // a rain with thunder clouds and lightning (never snow)
  intensity: number;    // 0..1, ramping over WEATHER.fadeMs at both ends
  start?: number;
  end?: number;
}

/** Deterministic 0..1 from an integer and a salt. */
function hashInt(n: number, salt: number): number {
  let h = (Math.imul(n | 0, 374761393) + Math.imul(salt | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * @param now ms since epoch
 * @returns t: 0..1 through the game day; phaseT: 0..1 through the current phase
 */
export function timeOfDay(now: number): TimeOfDay {
  const ms = (((now - DAY_OFFSET_MS) % DAY_MS) + DAY_MS) % DAY_MS;
  const t = ms / DAY_MS;
  let phaseIndex = 0;
  while (phaseIndex < PHASES.length - 1 && t >= PHASES[phaseIndex].end) phaseIndex++;
  const ph = PHASES[phaseIndex];
  return {
    t,
    phase: ph.id,
    phaseIndex,
    phaseT: (t - ph.start) / (ph.end - ph.start),
    isNight: ph.id === 'night',
    msToNextPhase: Math.round(ph.end * DAY_MS - ms),
  };
}

/** The shower planned for a slot, or null. */
function showerInSlot(slot: number): { start: number; end: number } | null {
  if (hashInt(slot, 1) >= WEATHER.chance) return null;
  const dur = WEATHER.minMs + hashInt(slot, 2) * (WEATHER.maxMs - WEATHER.minMs);
  const start = slot * WEATHER.slotMs + hashInt(slot, 3) * (WEATHER.slotMs - dur);
  return { start, end: start + dur };
}

/**
 * @param now ms since epoch
 * @returns intensity 0..1, ramping over WEATHER.fadeMs at both ends
 */
export function weatherAt(now: number): Weather {
  const shower = showerInSlot(Math.floor(now / WEATHER.slotMs));
  if (!shower || now < shower.start || now >= shower.end) return { kind: 'clear', intensity: 0 };
  const month = new Date(now).getUTCMonth() + 1;
  const kind: WeatherKind = WEATHER.snowMonths.includes(month) ? 'snow' : 'rain';
  const edge = Math.min(now - shower.start, shower.end - now);
  const slot = Math.floor(now / WEATHER.slotMs);
  return { kind, storm: kind === 'rain' && hashInt(slot, 4) < WEATHER.stormChance, intensity: Math.min(1, edge / WEATHER.fadeMs), start: shower.start, end: shower.end };
}

/** The wind, 0..1: its own slots (WEATHER.wind), so a breeze can blow on a sunny day or in the rain. */
export function windAt(now: number): number {
  const W = WEATHER.wind, slot = Math.floor(now / W.slotMs);
  if (hashInt(slot, 11) >= W.chance) return 0;
  const dur = W.minMs + hashInt(slot, 12) * (W.maxMs - W.minMs);
  const start = slot * W.slotMs + hashInt(slot, 13) * (W.slotMs - dur);
  if (now < start || now >= start + dur) return 0;
  return Math.min(1, Math.min(now - start, start + dur - now) / W.fadeMs);
}
