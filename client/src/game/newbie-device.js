/**
 * Người mới, the device side: is this the first time anyone plays on this device? The join says so (network.js
 * `newbie`), and only then does a guest get the newcomer's first minutes (server/src/newbie.js). A device that
 * kept anything of a game before (the tips seen, a game's rules read, a box opened, a ride) has been played on.
 * Marked once the server starts the minutes for me (game/newbie.js), so they come once per device.
 */
const SEEN = 'zoo.newbieSeen';
const PLAYED = ['zoo.tips', 'zoo.howToSeen', 'zoo.boxOpened', 'zoo.lastRide'];

export function newDevice() {
  try {
    if (localStorage.getItem(SEEN)) return false;
    return !PLAYED.some(k => localStorage.getItem(k) != null);
  } catch (_) { return false; } // no storage (private mode): never guessed new
}

export function markDevice() {
  try { localStorage.setItem(SEEN, '1'); } catch (_) { /* private mode */ }
}

/**
 * One fixed id per device (a guest's telemetry counts a person by it, not by the socket: a reload is the same
 * player). Random, made once, kept in localStorage; without storage nothing is sent (the server falls back to the socket).
 */
const DEVICE = 'zoo.deviceId';
export function deviceId() {
  try {
    let id = localStorage.getItem(DEVICE);
    if (!id || !/^[a-z0-9]{8,32}$/.test(id)) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
      localStorage.setItem(DEVICE, id);
    }
    return id;
  } catch (_) { return undefined; }
}

/** A browser driven by a script (tests, crawlers): the join says so and the server counts nothing for it. */
export const automated = () => typeof navigator !== 'undefined' && navigator.webdriver === true;
