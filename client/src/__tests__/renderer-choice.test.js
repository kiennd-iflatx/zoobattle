/**
 * Which renderer draws the game (engine/renderer-choice.js): the classic one by default (WebGPU only when asked); ?gpu=0 always wins, a stored '0' opts out, a recent failure keeps the default classic a while.
 */
import { gpuParam, gpuWanted, classicUrl, drawStats, RETRY_MS } from '../engine/renderer-choice.js';

const ok = { hasGpu: true, secure: true };

describe('renderer choice', () => {
  it('reads the gpu parameter', () => {
    expect(gpuParam('?gpu=1')).toBe('1');
    expect(gpuParam('?a=2&gpu=0')).toBe('0');
    expect(gpuParam('?gpu=yes')).toBe(null);
    expect(gpuParam('?gpux=1')).toBe(null);
    expect(gpuParam('')).toBe(null);
    expect(gpuParam(undefined)).toBe(null);
  });

  it('keeps the classic renderer by default even where the browser has WebGPU', () => {
    expect(gpuWanted({ search: '', ...ok })).toEqual({ want: false, why: 'default-classic' });
    expect(gpuWanted({ search: '?stats', ...ok })).toEqual({ want: false, why: 'default-classic' });
  });

  it('keeps the classic renderer where WebGPU is missing (old Safari, old Android) or the page is not secure', () => {
    expect(gpuWanted()).toEqual({ want: false, why: 'no-navigator-gpu' });
    expect(gpuWanted({ search: '', hasGpu: false, secure: true })).toEqual({ want: false, why: 'no-navigator-gpu' });
    expect(gpuWanted({ search: '', hasGpu: true, secure: false })).toEqual({ want: false, why: 'insecure-context' });
    expect(gpuWanted({ search: '?gpu=1', hasGpu: false, secure: true })).toEqual({ want: false, why: 'no-navigator-gpu' });
    expect(gpuWanted({ search: '?gpu=1', hasGpu: true, secure: false })).toEqual({ want: false, why: 'insecure-context' });
  });

  it('?gpu=0 forces the classic renderer over everything; a stored 0 opts out unless the address asks', () => {
    expect(gpuWanted({ search: '?gpu=0', ...ok })).toEqual({ want: false, why: 'forced-off' });
    expect(gpuWanted({ search: '?gpu=0', stored: '1', ...ok })).toEqual({ want: false, why: 'forced-off' });
    expect(gpuWanted({ search: '', stored: '0', ...ok })).toEqual({ want: false, why: 'stored-off' });
    expect(gpuWanted({ search: '?gpu=1', stored: '0', ...ok })).toEqual({ want: true, why: 'url' });
  });

  it('asked explicitly by the address or by the stored switch', () => {
    expect(gpuWanted({ search: '?gpu=1', ...ok })).toEqual({ want: true, why: 'url' });
    expect(gpuWanted({ search: '', stored: '1', ...ok })).toEqual({ want: true, why: 'stored' });
  });

  it('after a failure the default stays classic for a while; an explicit ask still tries', () => {
    const now = 1e12;
    expect(gpuWanted({ ...ok, failedAt: now - 1000, now })).toEqual({ want: false, why: 'failed-recently' });
    expect(gpuWanted({ ...ok, failedAt: now - RETRY_MS - 1, now })).toEqual({ want: false, why: 'default-classic' });
    expect(gpuWanted({ ...ok, failedAt: now + 5000, now })).toEqual({ want: false, why: 'default-classic' }); // clock moved back
    expect(gpuWanted({ search: '?gpu=1', ...ok, failedAt: now - 1000, now })).toEqual({ want: true, why: 'url' });
    expect(gpuWanted({ stored: '1', ...ok, failedAt: now - 1000, now })).toEqual({ want: true, why: 'stored' });
  });

  it('the fallback address forces gpu=0 and keeps the rest', () => {
    expect(classicUrl('http://x.test/?gpu=1&stats#a')).toBe('http://x.test/?gpu=0&stats=#a');
    expect(classicUrl('https://x.test/play')).toBe('https://x.test/play?gpu=0');
  });

  it('counts draw calls the way each renderer does', () => {
    expect(drawStats({ info: { render: { calls: 12, triangles: 900 } } })).toEqual({ calls: 12, triangles: 900 });
    expect(drawStats({ isWebGPURenderer: true, info: { render: { calls: 4000, drawCalls: 33, triangles: 800 } } })).toEqual({ calls: 33, triangles: 800 });
    expect(drawStats(null)).toEqual({ calls: 0, triangles: 0 });
  });
});
