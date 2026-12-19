/**
 * Leaf door to the client error reporter (error-report.js, imported first by main.ts, sets the hook): a problem
 * seen on a device that throws nothing (a shader that does not compile, a black map) becomes one server log line.
 * Kept apart so engine/game modules and their tests never load error-report.js (import.meta).
 */
export function reportIssue(kind, msg, detail) {
  try { const r = typeof window !== 'undefined' && window.__zooReportIssue; if (r) r(kind, msg, detail); } catch (_) { /* never throw */ }
}

/** Noise that is not ours: a cross-origin "Script error." with no line, or anything thrown by a browser extension. */
export function isNoise(msg, stack) {
  const m = String(msg || ''), st = String(stack || '');
  if (/^Script error\.?$/i.test(m.trim()) && (!st || /^[^\n]*:0:0$/.test(st.trim()))) return true;
  return /(chrome|moz|safari(-web)?)-extension:\/\//.test(st) || /(chrome|moz|safari(-web)?)-extension:\/\//.test(m);
}
