import { gpuOf } from '../perf-beacon.js';

describe('perf beacon: the GPU name', () => {
  it('reads the unmasked renderer when the browser allows it, else the plain one, never throws', () => {
    const ext = { UNMASKED_RENDERER_WEBGL: 1 };
    const gl = (withExt, name) => ({ RENDERER: 2, getExtension: () => (withExt ? ext : null), getParameter: p => (p === 1 ? name : 'WebKit WebGL') });
    expect(gpuOf(gl(true, 'Apple A9X GPU'))).toBe('Apple A9X GPU');
    expect(gpuOf(gl(false))).toBe('WebKit WebGL');
    expect(gpuOf(null)).toBe('');
    expect(gpuOf({ getExtension: () => { throw new Error('lost'); } })).toBe('');
  });
});
