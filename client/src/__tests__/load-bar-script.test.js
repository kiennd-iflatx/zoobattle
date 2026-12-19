// public/load-bar.js (the first screen's loading bar, a plain script): when it says "Network problem" and, above all, when it must NOT.
// The script runs in a vm with a small fake page and a virtual clock.
import fs from 'fs';
import path from 'path';
import vm from 'vm';

const SRC = fs.readFileSync(path.resolve(__dirname, '../../public/load-bar.js'), 'utf8');
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r)); };

function el() {
  const cls = new Set();
  const e = {
    hidden: false, style: { setProperty() {} }, textContent: '', children: [],
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) },
    querySelector: () => el(), appendChild(c) { e.children.push(c); }, setAttribute() {}, addEventListener() {},
  };
  return e;
}

/** A page with the script loaded. `fetchImpl(url)` answers a fetch with a Promise. */
function boot({ fetchImpl, observer = false, buffer = [] } = {}) {
  let now = 1e6, interval = null, timers = [];
  const listeners = {};
  const root = el();
  const fetched = [];
  const docListeners = {};
  const doc = { hidden: false, addEventListener: (t, f) => { (docListeners[t] = docListeners[t] || []).push(f); }, documentElement: { lang: 'vi' }, createElement: () => el(), querySelector: s => (s === '.menu-loading' ? root : null), querySelectorAll: () => [] };
  let obsCb = null;
  const perf = {
    setResourceTimingBufferSize() {}, addEventListener() {},
    getEntriesByType: () => buffer,
  };
  const win = {
    document: doc, performance: perf, location: { href: 'https://zoo.test/', origin: 'https://zoo.test', search: '', reload() {} },
    navigator: { languages: ['vi'] }, getComputedStyle: () => ({ display: 'flex' }),
    URL, URLSearchParams, Promise, Math, JSON, String, Set, Array, Object, Error, RegExp,
    Date: { now: () => now },
    setInterval: fn => { interval = fn; return 1; }, clearInterval() { interval = null; },
    setTimeout: (fn, ms) => { timers.push({ at: now + ms, fn }); return timers.length; }, clearTimeout() {},
    fetch: url => { fetched.push(String(url)); return fetchImpl ? fetchImpl(String(url)) : Promise.resolve({ ok: true }); },
    addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
  };
  if (observer) win.PerformanceObserver = function (cb) { obsCb = cb; this.observe = () => {}; };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(SRC, win);
  const emit = (type, ev) => (listeners[type] || []).forEach(f => f(ev));
  return {
    win, root, fetched, emit,
    get bad() { return root.classList.contains('bad'); },
    get reason() { return win.zooLoadBar.reason; },
    /** More entries for the observer (as the browser would deliver them). */
    entries: (n, shape) => obsCb && obsCb({ getEntries: () => Array.from({ length: n }, (_, i) => ({ name: 'https://zoo.test/f' + now + '-' + i, responseStatus: 200, transferSize: 500, decodedBodySize: 900, ...shape })) }),
    hide: h => { doc.hidden = h; if (!h) (docListeners.visibilitychange || []).forEach(f => f()); },
    async advance(ms, each) {
      for (let t = 0; t < ms; t += 120) {
        now += 120;
        if (each) each(now);
        if (interval) interval();
        const due = timers.filter(x => x.at <= now); timers = timers.filter(x => x.at > now);
        due.forEach(x => x.fn());
        await flush();
      }
    },
  };
}
const deadNet = () => Promise.reject(new TypeError('Failed to fetch'));
const fileError = (tag, url, rel) => ({ target: { tagName: tag, src: tag === 'SCRIPT' ? url : undefined, href: tag === 'LINK' ? url : undefined, rel } });

describe('stall (no sign of life)', () => {
  test('the link is really dead: Network problem, with the reason; and it goes when the files move again', async () => {
    const p = boot({ fetchImpl: deadNet, observer: true });
    await p.advance(20500);
    expect(p.bad).toBe(false); // the first probe failed, the second is 2.5 s away
    await p.advance(6000);
    expect(p.bad).toBe(true);
    expect(p.reason).toMatch(/^stall .*probe=fetch-error x2/);
    p.entries(1); // a file arrives: the line goes away
    await p.advance(500);
    expect(p.bad).toBe(false);
  });
  test('a merely slow link (the small request answers): nothing', async () => {
    const p = boot({ observer: true });
    await p.advance(90000);
    expect(p.bad).toBe(false);
    expect(p.fetched.length).toBeGreaterThan(0);
  });
  test('one failed probe, the next answers: nothing', async () => {
    let n = 0;
    const p = boot({ fetchImpl: () => (n++ === 0 ? deadNet() : Promise.resolve({ ok: true })) });
    await p.advance(60000);
    expect(p.bad).toBe(false);
  });
  test('a hidden page or a frozen one does not count as silence', async () => {
    const p = boot({ fetchImpl: deadNet });
    await p.advance(5000);
    p.hide(true);
    await p.advance(120000);
    p.hide(false);
    await p.advance(3000);
    expect(p.bad).toBe(false);
    expect(p.fetched).toHaveLength(0);
  });
  test('the browser buffer full (250) does not freeze the count: files still arriving never probe', async () => {
    const buffer = Array.from({ length: 250 }, (_, i) => ({ name: 'f' + i, responseEnd: 1, responseStatus: 200, transferSize: 5 }));
    const p = boot({ fetchImpl: deadNet, observer: true, buffer });
    await p.advance(200000, now => { if (now % 5040 < 120) p.entries(1); });
    expect(p.fetched).toHaveLength(0);
    expect(p.bad).toBe(false);
  });
});

describe('review fixes', () => {
  test('pagehide that was not a real leaving does not mute the alarms for good', async () => {
    const p = boot();
    p.emit('pagehide', {});
    await p.advance(4000); // the page lived on (old iOS fires pagehide on backgrounding)
    p.emit('error', fileError('SCRIPT', 'https://zoo.test/assets/a-1.js'));
    expect(p.bad).toBe(true);
    const q = boot({ fetchImpl: deadNet });
    q.emit('pagehide', {});
    q.hide(true); q.hide(false); // back on screen
    q.emit('error', fileError('SCRIPT', 'https://zoo.test/assets/a-1.js'));
    expect(q.bad).toBe(true);
  });
  test('failed requests (socket.io polling retries, dead network) are not progress: the stall alarm shows and stays', async () => {
    const p = boot({ fetchImpl: deadNet, observer: true });
    const failed = { responseStatus: 0, transferSize: 0, decodedBodySize: 0 };
    await p.advance(40000, now => { if (now % 2040 < 120) p.entries(1, failed); });
    expect(p.bad).toBe(true);
    await p.advance(20000, now => { if (now % 2040 < 120) p.entries(1, failed); });
    expect(p.bad).toBe(true); // no flapping
    p.entries(1); // a real file
    await p.advance(500);
    expect(p.bad).toBe(false);
  });
  test('the entries count by status, then by size (a cache hit has a body and no transfer)', async () => {
    const p = boot({ fetchImpl: deadNet, observer: true });
    await p.advance(1000);
    p.entries(1, { responseStatus: 500, transferSize: 100 });
    p.entries(1, { responseStatus: 0, transferSize: 0, decodedBodySize: 0 });
    await p.advance(25000);
    expect(p.fetched.length).toBeGreaterThan(0); // none of them moved the clock
    const q = boot({ observer: true });
    await q.advance(19000);
    q.entries(1, { responseStatus: undefined, transferSize: 0, decodedBodySize: 900 }); // cache hit
    await q.advance(19000);
    expect(q.fetched).toHaveLength(0);
  });
  test('an answered probe is not followed by another one on the next tick', async () => {
    const p = boot({ observer: true });
    await p.advance(22000);
    const n = p.fetched.length;
    expect(n).toBe(1);
    await p.advance(15000);
    expect(p.fetched).toHaveLength(1);
    await p.advance(10000); // a full stall later: the next question
    expect(p.fetched).toHaveLength(2);
  });
});

describe('a failed file', () => {
  test('a script / stylesheet of our own: bad, with the address', () => {
    const p = boot();
    p.emit('error', fileError('SCRIPT', 'https://zoo.test/assets/a-1.js'));
    expect(p.bad).toBe(true);
    expect(p.reason).toBe('file SCRIPT https://zoo.test/assets/a-1.js');
    const q = boot();
    q.emit('error', fileError('LINK', 'https://zoo.test/assets/a.css', 'stylesheet'));
    expect(q.bad).toBe(true);
  });
  test('the server socket.io script counts from another origin; anything else foreign does not', () => {
    const a = boot(); a.emit('error', fileError('SCRIPT', 'https://api.zoosaga.test/socket.io/socket.io.js')); expect(a.bad).toBe(true);
    const b = boot(); b.emit('error', fileError('SCRIPT', 'https://challenges.cloudflare.com/turnstile/v0/api.js')); expect(b.bad).toBe(false);
    const c = boot(); c.emit('error', fileError('SCRIPT', 'https://sdk.crazygames.com/crazygames-sdk-v3.js')); expect(c.bad).toBe(false);
  });
  test('errors while the page is being left (reload) say nothing', () => {
    const p = boot();
    p.emit('pagehide', {});
    p.emit('error', fileError('SCRIPT', 'https://zoo.test/assets/a-1.js'));
    p.emit('unhandledrejection', { reason: new TypeError('Failed to fetch dynamically imported module: x') });
    expect(p.bad).toBe(false);
  });
  test('a modulepreload that fails but can be had again: nothing; one really missing: bad', async () => {
    const ok = boot();
    ok.emit('error', fileError('LINK', 'https://zoo.test/assets/m-1.js', 'modulepreload'));
    await flush();
    expect(ok.bad).toBe(false);
    const gone = boot({ fetchImpl: () => Promise.resolve({ ok: false, status: 404 }) });
    gone.emit('error', fileError('LINK', 'https://zoo.test/assets/m-1.js', 'modulepreload'));
    await flush();
    expect(gone.bad).toBe(true);
    expect(gone.reason).toMatch(/HTTP 404/);
    const off = boot({ fetchImpl: deadNet });
    off.emit('error', fileError('LINK', 'https://zoo.test/assets/m-1.js', 'modulepreload'));
    await flush();
    expect(off.bad).toBe(true);
  });
  test('a dynamic import that failed: bad (the chunk is stale after a deploy)', () => {
    const p = boot();
    p.emit('unhandledrejection', { reason: new TypeError('Failed to fetch dynamically imported module: https://zoo.test/assets/x.js') });
    expect(p.bad).toBe(true);
    expect(p.reason).toMatch(/^import /);
  });
  test('after the player is in the world nothing is shown', () => {
    const p = boot();
    p.win.zooLoadBar.done();
    p.emit('error', fileError('SCRIPT', 'https://zoo.test/assets/a-1.js'));
    expect(p.bad).toBe(false);
  });
});
