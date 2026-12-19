/**
 * The id of this page load: random, no name or device behind it. network.js sends it with the join (telemetry's
 * session_start) and error-report.js with every /api/client-error, so a player's trail shows the errors of that page.
 * Two tabs, two ids; a reload, a new one.
 */
export const sessionId = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
