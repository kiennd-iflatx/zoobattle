/**
 * Client error reporter: an uncaught error or rejection on a player's device (e.g. an old Safari the dev
 * browsers can't reproduce) is posted once to /api/client-error, which logs one "[client-err]" line on the
 * server. No names or emails (only the page load's random id, to tie it to a player's trail): the message, the first lines of the stack, the browser and the screen.
 * At most 8 reports a page, each distinct message once.
 */
import { isNoise } from './report-issue.js';
import { sessionId } from './session-id.js';

const seen = new Set();
let sent = 0;

function report(kind, msg, stack) {
  try {
    if (isNoise(msg, stack)) return;
    const key = `${kind}|${msg}`;
    if (sent >= 8 || seen.has(key)) return;
    seen.add(key); sent++;
    const body = JSON.stringify({
      kind, msg: String(msg || '').slice(0, 300),
      stack: String(stack || '').split('\n').slice(0, 6).join('\n').slice(0, 900),
      ua: navigator.userAgent.slice(0, 200),
      screen: `${innerWidth}x${innerHeight}@${devicePixelRatio || 1}`,
      cls: document.documentElement.className.slice(0, 80),
      sid: sessionId,
      build: (import.meta.env && import.meta.env.MODE) || '',
    });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/client-error', new Blob([body], { type: 'application/json' }));
    else fetch('/api/client-error', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch (_) { /* never throw from the reporter */ }
}

// report-issue.js: problems that throw nothing (a shader that does not compile, a black map) come through here too
window.__zooReportIssue = report;

window.addEventListener('error', e => report('error', e.message || (e.error && e.error.message), (e.error && e.error.stack) || `${e.filename}:${e.lineno}:${e.colno}`));
window.addEventListener('unhandledrejection', e => { const r = e.reason; report('rejection', (r && r.message) || String(r), r && r.stack); });
