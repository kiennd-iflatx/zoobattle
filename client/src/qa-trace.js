/**
 * QA message-flow trace, client half (server half: server/src/qa-trace.js). Only network.js uses it, and only as
 * `import.meta.env.VITE_QA === '1' ? createNetTrace(window) : null`: a normal build drops this module, a QA build
 * (qa:smoke) runs it only when the smoke run exposed `window.__qaTraceSink` (`--trace`). It counts, per server channel,
 * what arrived and which Network handlers (registered with Network.on, with the place that registered them) got it.
 * Places are bundle positions; scripts/qa/flow-report.mjs turns them into source file:line with the source maps.
 * A line is a DELTA: { k: 'recv'|'handle', ch, ev?, fn?, at?, up?, n }, sent to the sink every 2 s and when the page hides.
 */
export function createNetTrace(win) {
  const sink = win && win.__qaTraceSink;
  if (typeof sink !== 'function') return null;
  const sites = new WeakMap();     // handler → { fn, at, up }
  const counts = new Map();        // key → line
  let cur = null;                  // the channel being delivered (socket.onAny runs before the socket's own listeners)

  const frames = () => {
    const lim = Error.stackTraceLimit;
    try { Error.stackTraceLimit = 8; return String(new Error().stack || '').split('\n').slice(1); } finally { Error.stackTraceLimit = lim; }
  };
  const parse = (line) => {
    const m = /^\s*at (?:(.*?) \()?(.*?):(\d+):(\d+)\)?$/.exec(line);
    return m ? { fn: m[1] || '', at: `${m[2].replace(/^https?:\/\/[^/]+\//, '')}:${m[3]}:${m[4]}` } : null;
  };
  const bump = (key, make) => { let l = counts.get(key); if (!l) counts.set(key, l = make()); l.n++; };

  const flush = () => {
    if (!counts.size) return;
    const out = [...counts.values()]; counts.clear();
    try { sink(out.map(l => JSON.stringify(l)).join('\n')); } catch { /* the trace never breaks the game */ }
  };
  const timer = setInterval(flush, 2000);
  win.addEventListener('pagehide', flush);
  win.addEventListener('visibilitychange', () => { if (win.document.hidden) flush(); });

  return {
    stop() { clearInterval(timer); flush(); },
    /** Network.on(event, handler) was called: remember who registered it (4 frames: frames, this, on, the caller). */
    reg(event, handler) {
      try {
        const f = frames().map(parse).filter(Boolean).slice(3);
        if (f[0]) sites.set(handler, { fn: f[0].fn, at: f[0].at, up: f.slice(1, 3).map(x => `${x.fn}@${x.at}`) });
      } catch { /* ignore */ }
    },
    /** socket.onAny: a message of the server arrived. */
    recv(ch) { cur = ch; bump('r|' + ch, () => ({ k: 'recv', ch, n: 0 })); },
    /** Network._emit(event): these handlers get it now. `ch` is the channel (null when it is a replay of a held message). */
    handled(event, fns, replay) {
      const ch = replay ? null : cur;
      for (const fn of fns) {
        const s = sites.get(fn) || { fn: fn.name || '', at: '?', up: [] };
        bump(`h|${ch}|${event}|${s.at}`, () => ({ k: 'handle', ch, ev: event, fn: s.fn, at: s.at, up: s.up, n: 0 }));
      }
    },
  };
}
