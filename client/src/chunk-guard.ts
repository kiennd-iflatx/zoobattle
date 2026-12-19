/**
 * chunk-guard.ts — a lazy chunk that fails to load because the build changed (a deploy while this tab was open).
 * One rule for every dynamic import (Vite fires `vite:preloadError` for each failed one): when the server's page
 * names another entry script than the one running, show the "new version" notice with its reload button;
 * the page never reloads by itself (the failed action just does nothing, the player presses the button when ready).
 * Offline (the page cannot be fetched) is NOT a changed build: nothing happens. Once per build id (sessionStorage):
 * never a reload loop. Imported first from boot.ts so it also covers the main chunk itself.
 */
import { t, hasText } from './i18n.js';

const KEY = 'zoo.chunkReload';

const entryOf = (html: string): string => {
  const m = /<script[^>]+type=["']module["'][^>]*\ssrc=["']([^"']+)["']/i.exec(html) || /<script[^>]+\ssrc=["']([^"']+\/assets\/[^"']+)["']/i.exec(html);
  return m ? m[1] : '';
};
const currentEntry = (): string => {
  const s = document.querySelector('script[type="module"][src*="/assets/"]') as HTMLScriptElement | null;
  return s ? new URL(s.src, location.href).pathname : '';
};
/** True when the server now serves another build than the one running. */
export function buildChanged(freshHtml: string, running: string): string {
  const fresh = entryOf(freshHtml);
  if (!fresh || !running) return '';
  const path = new URL(fresh, 'http://x/').pathname;
  return path !== running ? path : '';
}

/** One line to the server log before a reload (client/src/error-report.js), so a sudden reload leaves a reason. */
function reportReload(reason: string): void {
  try { (window as any).__zooReportIssue?.('reload', reason, ''); } catch { /* never block the reload */ }
}

let handled = false;
const say = (key: string, en: string): string => (hasText(key) ? t(key) : en);

function showNotice(reload: () => void): void {
  if (document.getElementById('buildNotice')) return;
  const box = document.createElement('div');
  box.id = 'buildNotice';
  box.className = 'build-notice';
  box.setAttribute('role', 'alert');
  const msg = document.createElement('span');
  msg.textContent = say('net.newVersion', 'A new version is ready — reload');
  const btn = document.createElement('button');
  btn.className = 'gp-btn build-notice-btn';
  btn.textContent = say('net.reloadNow', 'Reload');
  btn.onclick = reload;
  box.append(msg, btn);
  document.body.appendChild(box);
}

async function onFail(): Promise<void> {
  if (handled) return;
  handled = true;
  let html = '';
  try {
    const r = await fetch(location.pathname, { cache: 'no-store' });
    if (!r.ok) { handled = false; return; } // offline or a server hiccup: not a changed build
    html = await r.text();
  } catch { handled = false; return; }
  const id = buildChanged(html, currentEntry());
  if (!id) { handled = false; return; } // same build: the chunk failed for another reason
  let tried = '';
  try { tried = sessionStorage.getItem(KEY) || ''; } catch { /* storage blocked */ }
  if (tried === id) return; // already reloaded once for this build
  // never a reload by itself: the notice's button does it (the failed action just does nothing)
  const go = () => {
    try { sessionStorage.setItem(KEY, id); } catch { /* ignore */ }
    reportReload(`reload: chunk build ${currentEntry()}->${id}`);
    location.reload();
  };
  showNotice(go);
}

function installChunkGuard(): void {
  window.addEventListener('vite:preloadError', (e) => { e.preventDefault(); onFail(); });
}
if (typeof window !== 'undefined') installChunkGuard();
