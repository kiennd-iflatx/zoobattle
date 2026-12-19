import { startBattery, batteryReading } from './game/battery.js';

/**
 * The player's own frame rate, sent once a minute while a game is on screen (server: one `[client-perf]` line,
 * http-app.js /api/client-perf): frames a second, the 95th / 99th percentile frame time, frames over 50 ms, the
 * renderer's draw calls, how many other players are drawn, the quality setting and pixel ratio, the screen, the device memory / cores and the graphics level the game picked by itself (`mem`, `cores`, `pick`: game/graphics-pick.js), the GPU
 * (read once: a browser drawing on the CPU — SwiftShader, llvmpipe — lags whatever we optimise) and the renderer's backend
 * (`be`: 'webgpu' = WebGPURenderer, 'webgl' = the classic one; engine/renderer-choice.js). No names, ids or emails. A hidden tab or a minute with no frames sends nothing; at most 90 reports a page.
 * Frames are the ones the game DRAWS (app.js noteDrawnFrame: the 60 fps cap skips callbacks); its own
 * requestAnimationFrame loop only measures the screen's refresh rate (`hz`: a 120 Hz phone drawing 60 is right).
 */
const SEND_SEC = 60;
let frames = [], last = 0, sent = 0, startedAt = 0;
let vsyncs = 0, vsyncFrom = 0, vsyncLast = 0; // the screen's refresh (callbacks), over the same minute
let deps = { calls: () => null, players: () => null, quality: () => '', ratio: () => devicePixelRatio || 1, playing: () => true, gl: () => null, backend: () => 'webgl', gpuName: () => '', stats: () => '', pick: () => '' };
let gpu = null;
startBattery(); // no battery API (iOS Safari, Firefox): nothing is read, nothing sent

/** The GPU's name as the browser tells it (the unmasked renderer when allowed, else the plain one); '' if unknown. */
export function gpuOf(gl) {
  try {
    if (!gl) return '';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '').slice(0, 80);
  } catch (_) { return ''; }
}

/** The game drew a frame at `t` (app.js, after the render): what the player sees. */
export function noteDrawnFrame(t) {
  if (document.hidden || !deps.playing()) { last = 0; return; }
  if (last) { const dt = t - last; if (dt > 0 && dt < 2000) frames.push(dt); }
  last = t;
  if (!startedAt) startedAt = t;
  if (t - startedAt >= SEND_SEC * 1000) { send(); startedAt = t; }
}

/** Every animation-frame callback: the screen's refresh rate only. */
function step(t) {
  requestAnimationFrame(step);
  if (document.hidden || (vsyncLast && t - vsyncLast > 1000)) { vsyncs = 0; vsyncFrom = 0; vsyncLast = 0; return; }
  if (!vsyncFrom) vsyncFrom = t; else vsyncs++;
  vsyncLast = t;
}

function send() {
  const f = frames; frames = [];
  if (f.length < 30 || sent >= 90) return;
  sent++;
  if (gpu === null) gpu = deps.gpuName() || gpuOf(deps.gl()); // WebGPU: the adapter's name (no WebGL context to ask)
  const s = f.slice().sort((a, b) => a - b), at = p => s[Math.min(s.length - 1, Math.floor(s.length * p))];
  const total = f.reduce((a, b) => a + b, 0);
  const hz = vsyncs && vsyncLast > vsyncFrom ? vsyncs / ((vsyncLast - vsyncFrom) / 1000) : null;
  vsyncs = 0; vsyncFrom = vsyncLast;
  const bat = batteryReading(); // { state: 'rate', perHour } | { state: 'charging' } | null
  try {
    const body = JSON.stringify({
      fps: f.length / (total / 1000), hz, p95: at(0.95), p99: at(0.99), long: f.filter(d => d > 50).length,
      calls: deps.calls(), players: deps.players(), q: deps.quality(), pr: deps.ratio(), be: deps.backend(), ph: deps.stats(),
      screen: `${innerWidth}x${innerHeight}@${devicePixelRatio || 1}`, cls: document.documentElement.className.slice(0, 60),
      ...(bat ? { chg: bat.state === 'charging' ? 1 : 0, ...(bat.state === 'rate' ? { drain: bat.perHour } : {}) } : {}),
      mem: navigator.deviceMemory || undefined, cores: navigator.hardwareConcurrency || undefined, // (not reported: left out, the log shows '-') pick: deps.pick(),
      gpu, ua: navigator.userAgent.slice(0, 160),
    });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/client-perf', new Blob([body], { type: 'application/json' }));
    else fetch('/api/client-perf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch (_) { /* never throw from the reporter */ }
}

/**
 * Start it (main.ts): `calls()` the renderer's draw calls, `players()` others drawn, `quality()`, `ratio()`, `playing()`,
 * `gl()` the WebGL context (null on WebGPU), `backend()` 'webgpu' | 'webgl', `gpuName()` the GPU when the engine knows it.
 */
export function initPerfBeacon(d) {
  deps = { ...deps, ...d };
  requestAnimationFrame(step);
}
