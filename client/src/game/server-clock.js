/**
 * The server's clock on this side: the local clock corrected by ROOM_JOINED.serverNow. A leaf (no
 * imports): day/night and weather (ambience.js), races, toys and buff timers all read it.
 */
let clockOffset = 0; // server time − local time
/** Correct the local clock by the server's (ROOM_JOINED.serverNow). */
export function syncServerClock(serverNow) {
  if (typeof serverNow === 'number' && isFinite(serverNow)) clockOffset = serverNow - Date.now();
}
/** Now, in the server's milliseconds. */
export const worldNow = () => Date.now() + clockOffset;
