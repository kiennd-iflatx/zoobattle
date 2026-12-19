/**
 * Instant play rules: what the first page load does when the session check (account lookup) is slow.
 * Kept apart from mp-integration.js so the rule is testable.
 */

/** The session check took longer than its wait. Portal build (guests / device accounts only): go in as a guest and link
 *  later. Elsewhere a cookie account may be waiting: show the menu instead of joining as the wrong identity. */
export function onSessionSlow(portalActive) {
  return portalActive ? 'guest-join' : 'menu';
}

/** The session check ended after the wait ran out and a portal account linked: never reload (a reviewer who just landed
 *  must not see the page restart). The linked secret is already kept on the device, so the next natural moment (a join
 *  from the menu re-auths the socket, or the next load) is on the account. */
export function onSessionLate() {
  return 'keep-guest';
}

/** Portal build, first room-list request failed: ms to wait before asking again (0.5, 1, 2, 2, 2 s = ~7.5 s), or null to give up. */
export const FIRST_LOAD_BACKOFF = [500, 1000, 2000, 2000, 2000];
export function firstLoadRetry(portalActive, attempt) {
  return portalActive && attempt < FIRST_LOAD_BACKOFF.length ? FIRST_LOAD_BACKOFF[attempt] : null;
}

/** What the first page load does once the session check and the room list are known. The portal build has NO menu:
 *  it joins, or (the gate is down) shows the retry overlay. ?menu, an invite code and an account that still has to fix
 *  its name never matter there (the guest name and character are rolled, an account's are used as they are).
 *  @returns {'join'|'menu'|'retry'} */
export function startRoute({ portal, wantsMenu, needsLock, serverDown, firstVisit = false }) {
  if (portal) return serverDown ? 'retry' : 'join';
  return wantsMenu || needsLock || serverDown || firstVisit ? 'menu' : 'join';
}

/** A join that failed, hung, was refused or kicked: elsewhere the menu comes back with its message, on the portal the
 *  small retry overlay shows (never the menu).
 *  @returns {'menu'|'retry'} */
export function troubleRoute(portal) {
  return portal ? 'retry' : 'menu';
}

/** The retry overlay's message key (portal.json) for a kind of trouble. */
export function retryMessageKey(kind) {
  return { down: 'portal.retryDown', kicked: 'portal.retryKicked', replaced: 'portal.retryReplaced', error: 'portal.retryError', slow: 'portal.retrySlow' }[kind] || 'portal.retryError';
}
