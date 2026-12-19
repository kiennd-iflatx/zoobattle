/**
 * The loading bar of the first screen (index.html .menu-loading, styles/features/menu.css): a real one, and a plain script of
 * its own (not part of the bundle) so it runs the moment the page is parsed, while the game's files are still arriving. It fills
 * as they arrive (the page's modulepreload files, counted by the browser's resource timings) and as the start passes its steps
 * (the language, the code run, the world built: client/src/load-bar.js reports them); between steps it creeps on, so it never
 * sits still. It never goes backwards and ends when the player is in the world. Without it the bar stays the sliding one.
 * The portal's loadingStart / loadingStop are Portal.loading (portal/crazygames.js, game/app.js).
 *
 * A lost network (it must work when the game's own files never arrived, so it lives here and not in the bundle): a file of the
 * page that fails to load, a dynamic import that fails, or no sign of life for a long while with the network really dead
 * -> "Network problem" and one "Try again" button that reloads the page (the only reload: never automatic). A merely slow link is
 * not an error: a stall alone shows nothing, it must also fail a small request of the page's own. While the start waits for the
 * socket (client/src/multiplayer.js) a quiet "Waiting for connection…" line shows under the bar.
 * What is NOT a lost network (each of these was a false alarm on a good link): files that fail because the page is being left (reload,
 * navigation), a file of someone else's (only our own origin and the socket.io script count), a modulepreload that failed once but
 * answers when asked again (a preload is only a hint; the real import is watched by onRejection), a stall that spans a hidden or frozen
 * page, a single failed probe (it is asked twice), and the browser's resource-timing buffer filling up (250 entries: the count of
 * finished files is kept by an observer and the buffer is made larger).
 * Plain ES2015 on purpose (this file is not transpiled; iPad Safari 16 and older).
 */
(function () {
'use strict';
const FILES = 0.55; // the share of the bar that is files; the rest are the steps below
const STEPS = { lang: 0.62, code: 0.74, world: 0.9 }; // the bar's value when each step is done

let root = null, fill = null, pct = null, timer = 0;
let steps = 0, files = 0, shown = 0, over = false;
let wanted = []; // the preload files' addresses
let bad = false, hard = false; // the network-problem line is shown / it came from a failed file (stays) and not from a stall (goes if the files move again)
let leftAt = 0; // when pagehide came: files aborted in the next moments are not a failure (it does not stick: a page may live on after pagehide)
const LEAVE_MS = 3000;
function unloading() { return leftAt > 0 && Date.now() - leftAt < LEAVE_MS; }
let reasonLog = ''; // why the network-problem line came (window.zooLoadBar.reason, for QA; never shown)
let netEl = null, waitEl = null, waitTimer = 0;

// Texts: this script runs before the language packs. Same choice as the game (i18n.js chooseLang): ?lang=, the saved language,
// the page's own (the CrazyGames page is lang="en"), the browser's; only vi and en here, anything else reads English.
const TEXT = {
  vi: { bad: 'Mạng có vấn đề', retry: 'Thử lại', wait: 'Đang chờ kết nối…' },
  en: { bad: 'Network problem', retry: 'Try again', wait: 'Waiting for connection…' },
};
function pickLang() {
  try {
    const q = (new URLSearchParams(location.search).get('lang') || '').toLowerCase();
    if (q === 'vi' || q === 'en') return q;
    if (q) return 'en';
    let saved = '';
    try { saved = (JSON.parse(localStorage.getItem('zoo.settings') || 'null') || {}).lang || ''; } catch (e) { /* storage blocked */ }
    if (saved && saved !== 'auto') return saved === 'vi' ? 'vi' : 'en';
    if (document.documentElement.lang === 'en') return 'en'; // the CrazyGames page
    const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (let i = 0; i < langs.length; i++) if (String(langs[i]).toLowerCase().split('-')[0] === 'vi') return 'vi';
    return 'en';
  } catch (e) { return 'vi'; }
}

// The browser keeps 250 resource entries by default; a full buffer stops the count the stall watch looks at. Ask for more room, and
// count the entries by an observer too (it still sees them when the buffer is full).
/** A resource entry that clearly succeeded (a failed request, such as socket.io polling with the network dead, is an entry too and is no progress). */
function good(e) {
  if (!e || String(e.name).indexOf('probe=') >= 0) return false;
  if (e.responseStatus > 0) return e.responseStatus >= 200 && e.responseStatus < 400;
  if (typeof e.transferSize !== 'number') return e.responseEnd > 0; // an old browser without sizes (Safari < 16.4): finished counts, as before
  return e.transferSize > 0 || e.decodedBodySize > 0; // a cache hit has a body size and no transfer
}
let seen = -1; // resource entries seen by the observer (-1: no observer, count the buffer)
try {
  if (performance.setResourceTimingBufferSize) performance.setResourceTimingBufferSize(2000);
  if (performance.addEventListener) performance.addEventListener('resourcetimingbufferfull', function () { try { performance.setResourceTimingBufferSize(performance.getEntriesByType('resource').length + 1000); } catch (e) { /* old browser */ } });
  if (typeof PerformanceObserver === 'function') {
    const obs = new PerformanceObserver(function (list) { const l = list.getEntries(); for (let i = 0; i < l.length; i++) if (good(l[i])) seen = Math.max(seen, 0) + 1; });
    obs.observe({ type: 'resource', buffered: true });
    seen = Math.max(seen, 0);
  }
} catch (e) { seen = -1; /* no observer of this kind: the buffer is counted */ }

function find() {
  if (root || typeof document === 'undefined') return !!root;
  root = document.querySelector('.menu-loading');
  fill = root && root.querySelector('.ml-bar i');
  pct = root && root.querySelector('.ml-pct');
  if (!root || !fill) { root = null; return false; }
  wanted = [...document.querySelectorAll('link[rel="modulepreload"]')].map(l => l.href).filter(Boolean);
  root.classList.add('det'); // a bar with a value (menu.css)
  return true;
}

function arrived() {
  if (!wanted.length || !performance.getEntriesByType) return 0;
  const done = new Set(performance.getEntriesByType('resource').filter(r => r.responseEnd > 0 && good(r)).map(r => r.name));
  let n = 0;
  for (const w of wanted) if (done.has(w)) n++;
  return n / wanted.length;
}

function tick() {
  if (!find()) return;
  watchStall();
  files = Math.max(files, arrived() * FILES);
  const base = Math.max(steps, files);
  const goal = over ? 1 : Math.min(0.97, base + 0.06); // a little ahead of what is known: it creeps, never stops
  shown = Math.max(shown, shown + (goal - shown) * (over ? 0.5 : 0.08));
  const p = Math.min(1, over && goal - shown < 0.01 ? 1 : shown);
  root.style.setProperty('--p', p.toFixed(3));
  if (pct) pct.textContent = Math.round(p * 100) + '%';
  if (p >= 1) stop();
}

/** The two lines the loading box can carry besides the bar; made once, on the first need. */
function makeLines() {
  if (netEl || !find()) return;
  const tx = TEXT[pickLang()];
  waitEl = document.createElement('small');
  waitEl.className = 'ml-wait';
  waitEl.hidden = true;
  waitEl.setAttribute('role', 'status');
  waitEl.textContent = tx.wait;
  netEl = document.createElement('div');
  netEl.className = 'ml-net';
  netEl.hidden = true;
  netEl.setAttribute('role', 'alert');
  const msg = document.createElement('b');
  msg.textContent = tx.bad;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ml-retry';
  btn.textContent = tx.retry;
  btn.addEventListener('click', function () { location.reload(); }); // the one reload of this screen
  netEl.appendChild(msg);
  netEl.appendChild(btn);
  root.appendChild(waitEl);
  root.appendChild(netEl);
}

/** The network-problem line (and its button) on, or off. A problem ends the creeping: the bar would lie. */
function showBad(on, fromFile, why) {
  if (on && why && !reasonLog) reasonLog = why; // QA only: the first cause
  if (on && (over || bad)) { if (fromFile) hard = true; return; }
  if (!on && (!bad || hard)) return;
  makeLines();
  if (!netEl) return;
  bad = on;
  hard = on && !!fromFile;
  netEl.hidden = !on;
  if (waitEl) waitEl.hidden = true;
  root.classList.toggle('bad', on);
}

/** The start is waiting for the socket: a quiet line after about 2 s, gone the moment it connects. */
function waiting(on) {
  clearTimeout(waitTimer);
  waitTimer = 0;
  if (!on) { if (waitEl) waitEl.hidden = true; return; }
  if (over) return;
  waitTimer = setTimeout(function () {
    waitTimer = 0;
    if (over || bad) return;
    makeLines();
    if (waitEl) waitEl.hidden = false;
  }, 2000);
}

// A failed file of the page: a script / stylesheet of our own, or a modulepreload that fails again when asked (capture: load errors do
// not bubble). Not ours: the portal's SDK, a sign-in or captcha script, anything another origin serves (only the socket.io script of
// the game's server counts from outside).
function ours(url) {
  try {
    if (url.indexOf('/socket.io/') >= 0) return true;
    return new URL(url, location.href).origin === location.origin;
  } catch (e) { return false; }
}
function onFileError(e) {
  const t = e && e.target;
  if (!t || !t.tagName || over || unloading()) return;
  const tag = t.tagName;
  const url = String(t.src || t.href || '');
  if (!url || url.indexOf('sdk.crazygames.com') >= 0 || !ours(url)) return;
  const rel = String(t.rel || '').toLowerCase();
  if (tag === 'SCRIPT' || (tag === 'LINK' && rel === 'stylesheet')) showBad(true, true, 'file ' + tag + ' ' + url);
  else if (tag === 'LINK' && rel === 'modulepreload') recheck(url);
}
// A preload is only a hint (the import asks for the file itself); one that failed counts only when the file cannot be had now either.
function recheck(url) {
  if (typeof fetch !== 'function') { showBad(true, true, 'file LINK ' + url); return; }
  const lost = function (how) { if (!over && !unloading()) showBad(true, true, 'file LINK ' + url + ' (' + how + ')'); };
  fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) lost('HTTP ' + r.status); }, function () { lost('fetch error'); });
}
// A dynamic import that failed to fetch (the chain in boot.ts ends in import('./main.ts')); each browser words it its own way.
const IMPORT_FAIL = /dynamically imported module|Importing a module script failed|error loading dynamically|Loading chunk|Failed to load module script/i;
function onRejection(e) {
  const r = e && e.reason;
  const m = r && (r.message || String(r));
  if (!over && !unloading() && m && IMPORT_FAIL.test(String(m))) showBad(true, true, 'import ' + String(m).slice(0, 200));
}

// No sign of life for a long while (no step, no new file, no new request finished) AND the page's own tiny file cannot be fetched
// = the network is gone. A slow link keeps finishing files or answers the small request, so it never lands here.
const STALL_MS = 20000, LONG_STALL_MS = 60000;
let sig = '', sigAt = 0, probing = false;
function signature() {
  let n = seen;
  if (seen < 0 && performance.getEntriesByType) { n = 0; const list = performance.getEntriesByType('resource'); for (let i = 0; i < list.length; i++) if (good(list[i])) n++; } // (not our own probe, not a failed one)
  return steps + '/' + n;
}
let tickAt = 0;
function watchStall() {
  if (over || typeof fetch !== 'function') return;
  const now = Date.now(), gap = tickAt ? now - tickAt : 0;
  tickAt = now;
  // A hidden page, or one that did not run for seconds (frozen, throttled, the phone asleep), has said nothing: silence is not measured over it.
  if (gap > 5000 || document.hidden) sigAt = 0;
  if (getComputedStyle(root).display === 'none') { sigAt = 0; return; } // the menu card is up: this box is not shown, nothing to say
  const s = signature();
  if (!sigAt || s !== sig) { sig = s; sigAt = now; if (bad && !hard) showBad(false); return; }
  const idle = now - sigAt;
  if (idle < STALL_MS || bad || probing || document.hidden) return;
  probing = true;
  let done = false;
  const end = function (dead, how) {
    if (done) return;
    done = true; probing = false;
    if (!dead) sigAt = Date.now(); // answered: the next question is a full stall away (not on the next tick)
    if (dead && !over && !unloading() && !document.hidden) showBad(true, false, 'stall ' + idle + 'ms sig=' + sig + ' probe=' + how);
  };
  const ask = function () { return fetch('load-bar.js?probe=' + Date.now(), { cache: 'no-store' }).then(function () { return true; }, function () { return false; }); };
  // asked twice (a blip of the link is not a dead one)
  ask().then(function (ok) {
    if (ok) return end(false, 'ok');
    setTimeout(function () { ask().then(function (ok2) { end(!ok2, ok2 ? 'ok (2nd)' : 'fetch-error x2'); }); }, 2500);
  });
  setTimeout(function () { end(idle >= LONG_STALL_MS, 'no-answer'); }, 12000); // no answer at all: only a very long silence counts
}
function stop() { if (timer) { clearInterval(timer); timer = 0; } }

/** Start counting (once, at once). */
function startLoadBar() {
  if (timer || over || typeof setInterval === 'undefined') return;
  timer = setInterval(tick, 120);
  tick();
}
/** A step of the start is done: the bar is at least there. */
function loadStep(name) { steps = Math.max(steps, STEPS[name] || 0); }
/** The player is in the world: the bar fills up. */
function loadDone() { over = true; waiting(false); hard = false; showBad(false); if (!timer) tick(); }

window.addEventListener('error', onFileError, true);
window.addEventListener('unhandledrejection', onRejection);
// Leaving the page (reload, navigation) aborts its files: those errors say nothing. A page restored from the back/forward cache starts
// its silence clock again.
window.addEventListener('pagehide', function () { leftAt = Date.now(); });
window.addEventListener('pageshow', function (e) { leftAt = 0; if (e && e.persisted) { sigAt = 0; if (bad && !hard) showBad(false); } });
document.addEventListener('visibilitychange', function () { if (!document.hidden) { leftAt = 0; sigAt = 0; } }); // back on screen: it was not left after all
window.addEventListener('online', function () { sigAt = 0; });
startLoadBar();
window.zooLoadBar = { step: loadStep, done: loadDone, waiting: waiting, get reason() { return reasonLog; } };
})();
