/**
 * Race course geometry, shared by the server (race.js) and the client (race.js).
 * The one source: race-course.js only re-exports it for require.
 *
 * A race (game-data `race`, plan 7.5 A) runs from the start line through the stops of one course
 * in order and back to the start line. The way between them is free: no corridor, the map's own
 * obstacles decide the path.
 *   race.start            { at: [gx, gz], dir: [dx, dz] }  the centre of the finish ring, where the
 *                         race starts too (grid cells, .5 = the middle of a cell), and the way slot 0
 *                         of the start circle faces
 *   race.stopPool         [{ at: [gx, gz], name, r? }]     the places a stop can be; a race picks
 *                         its stops from it at random (server race-route.js) and sends their indices
 *                         (the route); `r` (m) overrides `race.stopRadiusM`
 * A stop counts when a racer's move touches its ring (a circle of radius r): only the next one.
 * The finish is the ring of `race.finishRadiusM` round the start line, once every stop is done.
 */
import { GRID } from './config.ts';
import { tx } from './text.ts';
import { showsBetween } from './venue-schedule.ts';
import type { VenueData, Show } from './venue-schedule.ts';

export interface Stop { at: number[]; name: string; r?: number; zone?: string }
export interface Course { id?: string; name?: string; stops: Stop[] }
export interface RaceCfg { start: { at: number[]; dir: number[] }; stopRadiusM: number; finishRadiusM: number }
export interface Start { x: number; z: number; dx: number; dz: number }
export interface Target { x: number; z: number; r: number; name: string; finish: boolean; zone?: string }
export interface GridCfg { radiusM: number }

export const toWorld = (gx: number, gz: number) => ({ x: GRID.ORIGIN_X + gx * GRID.CELL, z: GRID.ORIGIN_Z + gz * GRID.CELL });

/** The start line centre in metres and the way to face on the grid (unit vector). */
export function startOf(race: RaceCfg): Start {
  const p = toWorld(race.start.at[0], race.start.at[1]);
  const [dx, dz] = race.start.dir, len = Math.hypot(dx, dz) || 1;
  return { x: p.x, z: p.z, dx: dx / len, dz: dz / len };
}

/** Every ring of a course in order: its stops, then the finish. */
export function targetsOf(race: RaceCfg, course: Course): Target[] {
  const out: Target[] = course.stops.map(s => {
    const p = toWorld(s.at[0], s.at[1]);
    return { x: p.x, z: p.z, r: s.r || race.stopRadiusM, name: s.name, finish: false, zone: s.zone };
  });
  const st = startOf(race);
  out.push({ x: st.x, z: st.z, r: race.finishRadiusM, name: tx('finishLine'), finish: true });
  return out;
}

/** Did the move a → b come within the ring (distance from its centre to the segment ≤ r)? */
export function touches(t: { x: number; z: number; r: number }, ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
  const k = len2 > 0 ? Math.min(1, Math.max(0, ((t.x - ax) * dx + (t.z - az) * dz) / len2)) : 0;
  return Math.hypot(ax + dx * k - t.x, az + dz * k - t.z) <= t.r;
}

/**
 * Start slot `i` of `n` (0-based): the racers stand round the flag pole in the middle of the finish
 * ring, `radiusM` from the centre, evenly spaced, each facing outwards (slot 0 along `dir`): the race
 * starts from one point and spreads out, so there is no line and no front row.
 * @returns where to stand and the way to face
 */
export function gridSlot(st: Start, i: number, grid: GridCfg, n: number): Start {
  const a = Math.atan2(st.dz, st.dx) + i / n * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
  return { x: st.x + dx * grid.radiusM, z: st.z + dz * grid.radiusM, dx, dz };
}

/** A race's route (indices into `race.stopPool`, in order) as a course for targetsOf. */
export function routeCourse(race: { stopPool: Stop[] }, route: number[] | null | undefined): { stops: Stop[] } {
  return { stops: (route || []).map(i => race.stopPool[i]).filter(Boolean) };
}

export interface SpanCfg { inviteSec?: number; countdownSec?: number; maxRaceSec?: number; resultSec?: number }

/** Seconds a race may hold its riders from the lobby opening to the result (invite, countdown, longest race, result). */
export const raceSpanSec = (race: SpanCfg): number => (race.inviteSec || 0) + (race.countdownSec || 0) + (race.maxRaceSec || 0) + (race.resultSec || 0);

/**
 * The stage show a race opened at `now` would run into (riders would miss it), or null.
 * The race runs day and night; only the venue schedule's shows (the concert) pause new lobbies. No set-up time
 * is added: the race is not on the stage, it only must not keep its riders from the show.
 */
export function showBlock(venue: VenueData | null | undefined, race: SpanCfg, now: number): Show | null {
  return showsBetween(venue, now, now + raceSpanSec(race) * 1000)[0] || null;
}
