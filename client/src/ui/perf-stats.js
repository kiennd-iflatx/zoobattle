/**
 * Perf overlay — bật bằng `?stats` trên URL (hoặc localStorage 'zoo.stats' = '1').
 * Đo ms mỗi frame, tách theo pha (ai / va chạm / pose / render / UI), draw call và tam giác.
 * Khi không bật, mọi hàm là no-op rẻ. Số liệu đọc được qua window.__perf.snapshot().
 */
import { drawStats } from '../engine/renderer-choice.js';
import { batteryLine, startBattery } from '../game/battery.js';

const enabled = (() => {
  try { return /[?&]stats\b/.test(location.search) || localStorage.getItem('zoo.stats') === '1'; } catch (_) { return false; }
})();

const phases = {};          // label → ms tích lũy trong cửa sổ 1 s
const extra = {};           // label → { ms, n } in the window, already inside a phase (spawn: in net or player)
let cur = {};               // this frame's phases (which one made a slow frame)
const slow = [];            // recent slow events { label, ms, at }, newest last
let longN = 0, longMs = 0;  // the browser's long tasks (> 50 ms) in the window, where it reports them
let frames = [], winStart = 0, lastFrame = 0, el = null, last = null;
let mini = (() => { try { return !!sessionStorage.getItem('zoo.statsMini'); } catch (_) { return false; } })(); // folded overlay
const SLOW_MS = 50;         // a frame or one handler call longer than this is remembered
const SLOW_KEEP_MS = 15000; // shown for this long
const history = [];
const gpu = { calls: 0, triangles: 0 };
let counts = () => ({});

const now = enabled ? () => performance.now() : () => 0;
/** Cộng thời gian từ t0 tới giờ vào pha `label`. */
function add(label, t0) { if (enabled) addMs(label, performance.now() - t0); }
/** Cộng `ms` vào pha `label`. */
function addMs(label, ms) {
  if (!enabled) return;
  phases[label] = (phases[label] || 0) + ms;
  cur[label] = (cur[label] || 0) + ms;
}
function noteSlow(label, ms) {
  slow.push({ label, ms, at: performance.now() });
  if (slow.length > 30) slow.shift();
}
/** Time from t0 counted apart (`spawn`: already inside the phase that called it), with how many. */
function addExtra(label, t0) {
  if (!enabled) return;
  const ms = performance.now() - t0, e = extra[label] || (extra[label] = { ms: 0, n: 0 });
  e.ms += ms; e.n++;
  if (ms > SLOW_MS) noteSlow(label, ms);
}
/** fn timed under phase `label` (work between frames: network messages); a slow call is remembered as label:name. */
function timed(label, name, fn) {
  if (!enabled) return fn;
  return function (...args) {
    const t0 = performance.now();
    try { return fn.apply(this, args); } finally {
      const ms = performance.now() - t0;
      addMs(label, ms);
      if (ms > SLOW_MS) noteSlow(`${label}:${name}`, ms);
    }
  };
}
if (enabled) startBattery(); // battery drain line (no battery API: nothing)
if (enabled && typeof PerformanceObserver !== 'undefined') {
  try { new PerformanceObserver(list => { for (const e of list.getEntries()) { longN++; longMs += e.duration; } }).observe({ type: 'longtask', buffered: false }); } catch (_) { /* Safari: no long tasks */ }
}
/** Số liệu phụ (số thú đang hoạt động, số người...), gọi mỗi cửa sổ. */
function setCounts(fn) { counts = fn; }

function frameEnd(renderer) {
  if (!enabled) return;
  const t = performance.now();
  if (lastFrame) {
    const dt = t - lastFrame;
    frames.push(dt);
    if (dt > SLOW_MS) { // a slow frame: its biggest phase, or `out` when the time went between the frames
      let top = 'out', topMs = dt;
      for (const k in cur) topMs -= cur[k];
      for (const k in cur) if (cur[k] > topMs) { top = k; topMs = cur[k]; }
      noteSlow(`frame>${top}=${topMs.toFixed(0)}`, dt);
    }
  }
  lastFrame = t;
  cur = {};
  // (WebGPURenderer counts draw calls in info.render.drawCalls: renderer-choice.js drawStats reads either)
  if (renderer) { const d = drawStats(renderer); gpu.calls = d.calls; gpu.triangles = d.triangles; }
  if (!winStart) winStart = t;
  if (t - winStart < 1000) return;
  // Chốt cửa sổ 1 s
  const sorted = frames.slice().sort((a, b) => a - b), n = sorted.length || 1;
  const avg = frames.reduce((s, v) => s + v, 0) / n;
  const p95 = sorted[Math.min(n - 1, Math.floor(n * 0.95))] || 0;
  const perFrame = {};
  let measured = 0;
  for (const k in phases) { perFrame[k] = phases[k] / n; measured += perFrame[k]; }
  perFrame.out = Math.max(0, avg - measured); // between the frames and not measured: waiting for the GPU or the screen, GC, the browser
  const sec = (t - winStart) / 1000, ex = {};
  for (const k in extra) ex[k] = { ms: extra[k].ms / sec, n: extra[k].n / sec };
  last = { fps: n / sec, avg, p95, max: sorted[n - 1] || 0, phases: perFrame, extra: ex, longN: longN / sec, longMs: longMs / sec, calls: gpu.calls, triangles: gpu.triangles, ...counts() };
  history.push(last); if (history.length > 120) history.shift();
  frames = []; for (const k in phases) phases[k] = 0; for (const k in extra) delete extra[k]; longN = longMs = 0; winStart = t;
  draw();
}

function draw() {
  if (!el) {
    el = document.createElement('pre');
    el.id = 'perfStats';
    el.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9999;margin:0;padding:6px 8px;font:11px/1.35 monospace;color:#dfe;background:rgba(0,0,0,.65);border-radius:6px;white-space:pre;cursor:pointer;user-select:none;-webkit-user-select:none';
    // A tap folds the overlay to its first lines (to see the game) and back; remembered for this tab
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      mini = !mini;
      try { sessionStorage.setItem('zoo.statsMini', mini ? '1' : ''); } catch (_) { /* private mode */ }
      draw();
    });
    document.body.appendChild(el);
  }
  const s = last, ph = Object.entries(s.phases).map(([k, v]) => `${k.padEnd(8)} ${v.toFixed(2)}`).join('\n');
  const ex = Object.entries(s.extra).map(([k, v]) => `${k} ${v.ms.toFixed(1)}ms/s ×${v.n.toFixed(1)}/s`).join('  ');
  const bat = batteryLine(), m = s.mem;
  const ram = m ? `${m.heapMB !== undefined ? `heap ${m.heapMB.toFixed(0)}MB  ` : ''}${m.geos !== undefined ? `geo ${m.geos}  tex ${m.texs}  ` : ''}dom ${m.dom}` : '';
  const head = `fps ${s.fps.toFixed(0)}  frame ${s.avg.toFixed(1)}ms  p95 ${s.p95.toFixed(1)}  max ${s.max.toFixed(1)}\n` +
    `calls ${s.calls}  tris ${(s.triangles / 1000).toFixed(0)}k${s.objects !== undefined ? `  obj ${s.objects}` : ''}${s.depth ? `  depth ${s.depth}` : ''}${bat ? `\n${bat}` : ''}${ram ? `\n${ram}` : ''}`;
  // Folded (a tap): the frame rate, the draw calls, the merges and still-shadow redraws only
  if (mini) {
    el.textContent = head + (ex ? `\n${ex}` : '') + (s.shadowRedraw !== undefined ? `\nstatic shadow redraw ${s.shadowRedraw}/s` : '') + '\n[tap: more]';
    return;
  }
  el.textContent = head + '\n' + ph +
    (ex ? `\n${ex}` : '') +
    `\nlongtask ${s.longN.toFixed(1)}/s ${s.longMs.toFixed(0)}ms/s` +
    (s.shadowRedraw !== undefined ? `\nstatic shadow redraw ${s.shadowRedraw}/s` : '') +
    (s.animalsActive !== undefined ? `\nanimals ${s.animalsActive}/${s.animals}  people ${s.peopleActive}/${s.people}` : '') +
    slowLines();
}

/** The 4 slowest events of the last SLOW_KEEP_MS, slowest first. */
function slowList() {
  const t = performance.now();
  return slow.filter(e => t - e.at < SLOW_KEEP_MS).sort((a, b) => b.ms - a.ms).slice(0, 4);
}
function slowLines() {
  const l = slowList();
  return l.length ? '\nslow: ' + l.map(e => `${e.label} ${e.ms.toFixed(0)}`).join('\n      ') : '';
}

/** One line for the server log (perf-beacon.js): the phases and the rest, averaged over the last `sec` windows. */
function summary(sec = 60) {
  const h = history.slice(-sec);
  if (!h.length) return '';
  const avg = f => h.reduce((a, w) => a + (f(w) || 0), 0) / h.length;
  const keys = new Set(); h.forEach(w => Object.keys(w.phases).forEach(k => keys.add(k)));
  const ph = [...keys].map(k => [k, avg(w => w.phases[k])]).filter(([, v]) => v >= 0.05).sort((a, b) => b[1] - a[1]);
  const xk = new Set(); h.forEach(w => Object.keys(w.extra || {}).forEach(k => xk.add(k)));
  const ex = [...xk].map(k => `${k}=${avg(w => w.extra[k] && w.extra[k].ms).toFixed(1)}ms/s×${avg(w => w.extra[k] && w.extra[k].n).toFixed(1)}`);
  const sl = slow.filter(e => performance.now() - e.at < sec * 1000).sort((a, b) => b.ms - a.ms).slice(0, 3).map(e => `${e.label}:${e.ms.toFixed(0)}`);
  const last = h[h.length - 1];
  return [ph.map(([k, v]) => `${k}=${v.toFixed(1)}`).join(','), ex.join(','), `lt=${avg(w => w.longN).toFixed(1)}/s:${avg(w => w.longMs).toFixed(0)}ms`,
    last.objects !== undefined ? `obj=${last.objects}` : '', last.depth ? `depth=${last.depth}` : '', last.shadowRedraw !== undefined ? `sdraw=${String(last.shadowRedraw).replace(/ /g, '/')}` : '', last.people !== undefined ? `ppl=${last.peopleActive}/${last.people}` : '', sl.length ? `slow=${sl.join(',')}` : ''].filter(Boolean).join(' ');
}

const Perf = { enabled, now, add, addMs, addExtra, timed, frameEnd, setCounts, summary, snapshot: () => last, history: () => history };
if (enabled) window.__perf = Perf;
export { Perf };
