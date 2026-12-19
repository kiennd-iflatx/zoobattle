/**
 * Which renderer draws the game (pure, tested: __tests__/renderer-choice.test.js).
 *
 * Devices with WebGPU may draw with three's WebGPURenderer (engine/gpu/); every other device keeps the classic
 * WebGLRenderer exactly as before. WebGPURenderer's own WebGL2 fallback is never used for the game (measured on a
 * 2015 iPad: ~30% more CPU per draw call than the classic renderer, shaders compiled in 8.3 s instead of 0.65 s):
 * where WebGPU is missing or fails, the classic renderer draws.
 *
 * WebGPU was the default wherever the browser has `navigator.gpu` (2026-12-08); since 2026-12-15 the classic renderer is the
 * default again (Sở Thú drew nothing on WebGPU phones) and WebGPU is only used when asked. `?gpu=0` or
 * localStorage `zoo.gpu` = '0' forces the classic one; `?gpu=1` / stored '1' still asks for WebGPU explicitly. A failed
 * start falls back to the classic renderer on the same page, a device lost while playing reloads it with `?gpu=0`;
 * both are remembered (`zoo.gpuFail`, a time): the default does not try WebGPU again on that browser for RETRY_MS.
 */

/** How long a browser whose WebGPU failed (start or device lost) stays on the classic renderer by default. */
export const RETRY_MS = 7 * 24 * 3600 * 1000;
const FAIL_KEY = 'zoo.gpuFail';

/** The `gpu` query parameter: '1', '0' or null (absent / anything else). */
export function gpuParam(search) {
  const m = /[?&]gpu=([^&#]*)/.exec(String(search || ''));
  if (!m) return null;
  return m[1] === '1' ? '1' : m[1] === '0' ? '0' : null;
}

/**
 * Should this page try WebGPU? Only the cheap synchronous checks: whether an adapter is granted is asked after
 * (engine/gpu/gpu-renderer.js), and its failure falls back to the classic renderer.
 * @param {{ search?: string, stored?: string|null, hasGpu?: boolean, secure?: boolean, failedAt?: number|null, now?: number }} o
 *   search = location.search, stored = localStorage 'zoo.gpu', hasGpu = !!navigator.gpu, secure = isSecureContext,
 *   failedAt = localStorage 'zoo.gpuFail' (ms) when WebGPU last failed on this browser
 * @returns {{ want: boolean, why: string }} why 'url' | 'stored' = asked explicitly, 'default' = the default try
 */
export function gpuWanted({ search = '', stored = null, hasGpu = false, secure = false, failedAt = null, now = Date.now() } = {}) {
  const p = gpuParam(search);
  if (p === '0') return { want: false, why: 'forced-off' };
  if (p !== '1' && stored === '0') return { want: false, why: 'stored-off' };
  if (!hasGpu) return { want: false, why: 'no-navigator-gpu' };
  if (!secure) return { want: false, why: 'insecure-context' };
  if (p === '1') return { want: true, why: 'url' };
  if (stored === '1') return { want: true, why: 'stored' };
  if (failedAt && now - failedAt >= 0 && now - failedAt < RETRY_MS) return { want: false, why: 'failed-recently' };
  // (2026-12-15) the classic renderer is the default again: on a WebGPU phone the Sở Thú drew nothing (a texture node without a texture); WebGPU only when asked (?gpu=1 / stored '1') until that is fixed
  return { want: false, why: 'default-classic' };
}

/** Remember that WebGPU failed on this browser (start refused / device lost): the default stays classic RETRY_MS. */
export function noteGpuFailure(now = Date.now()) {
  try { localStorage.setItem(FAIL_KEY, String(now)); } catch (_) { /* private mode */ }
}

/** The same address with `gpu=0` (the classic renderer forced), keeping every other parameter and the hash. */
export function classicUrl(href) {
  const u = new URL(href);
  u.searchParams.set('gpu', '0');
  return u.toString();
}

/** What the browser tells about this page, for gpuWanted (never throws). */
export function pageGpuFacts() {
  let stored = null, failedAt = null;
  try {
    stored = localStorage.getItem('zoo.gpu');
    failedAt = Number(localStorage.getItem(FAIL_KEY)) || null;
  } catch (_) { /* private mode */ }
  return {
    search: typeof location !== 'undefined' ? location.search : '',
    stored,
    failedAt,
    hasGpu: typeof navigator !== 'undefined' && !!navigator.gpu,
    secure: typeof isSecureContext !== 'undefined' ? !!isSecureContext : false,
  };
}

/**
 * Draw calls and triangles of the last frame, whatever the renderer: the classic renderer counts GL draw calls in
 * `info.render.calls` (shadow pass included); WebGPURenderer counts frames there and draw calls in
 * `info.render.drawCalls` (the engine resets it once a frame, shadow pass included too).
 */
export function drawStats(renderer) {
  const r = renderer && renderer.info && renderer.info.render;
  if (!r) return { calls: 0, triangles: 0 };
  return { calls: renderer.isWebGPURenderer ? r.drawCalls : r.calls, triangles: r.triangles };
}
