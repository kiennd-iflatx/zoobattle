/** The rules of what friends leave at a home that need no screen (unit tested): where the statue stands, how it sways, the pink house, the hens. */
import gameData from '@shared/game-data';

const STATUE = gameData.homeFriends.teases.statue;
export const HEN_COUNT = 4, HEN_SPEED = 2.3, HEN_GAP = 0.9, PINK_MOST = 0.78, WIGGLE = 14;

/** Where the statue stands, local to the home: inside the gate, on the path side of the pen's rope (z below the gate; above it the pen's fence hid it), clear of the bell. */
export function statueSpot(spots) { return { x: spots.gate.x - 3.4, z: spots.gate.z - 1.4 }; }
/** Which taunt: the statue's own line, then the next ones as it is passed again. */
export const tauntOf = (line, passes) => (line + passes) % STATUE.lines;
/** The sway of a wiggling statue at time `tt` (s): { roll, yaw, arm }. */
export const sway = tt => ({ roll: Math.sin(tt * WIGGLE) * 0.14, yaw: Math.sin(tt * WIGGLE * 0.5) * 0.35, arm: Math.sin(tt * WIGGLE * 1.3) * 0.5 });
/** How pink the house still is: all of it when nothing was scrubbed, none when it is done. */
export const pinkLeft = (done, need) => Math.max(0, Math.min(1, 1 - done / Math.max(1, need)));
/** How many hens still chase: one stops to peck for every handful of grain thrown. */
export const chasing = (done, hens = HEN_COUNT) => Math.max(0, hens - done);
/** One step of a hen towards (tx, tz): it keeps a gap away. Written into `out` { x, z, h, moved } (nothing made per frame). */
export function henStep(hen, tx, tz, dt, out) {
  const dx = tx - hen.x, dz = tz - hen.z, d = Math.hypot(dx, dz);
  out.h = d > 0.01 ? Math.atan2(dx, dz) : hen.h;
  out.moved = d > HEN_GAP;
  const k = out.moved ? Math.min(d - HEN_GAP, HEN_SPEED * dt) / d : 0;
  out.x = hen.x + dx * k; out.z = hen.z + dz * k;
  return out;
}
