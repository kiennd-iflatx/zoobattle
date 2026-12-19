import { onFrame, whileFrame, runFrameHooks, frameHookLabels } from '../game/frame-hooks.js';

describe('frame hooks', () => {
  let t = 1000;
  const tick = (ms = 16, perf) => { t += ms; runFrameHooks(t, perf); };
  afterEach(() => expect(frameHookLabels()).toEqual([])); // every test stops what it started

  test('runs each frame with dt (s) and now (ms) until stopped; stopping twice is harmless', () => {
    const seen = [];
    tick();
    const off = onFrame('a', (dt, now) => seen.push([Math.round(dt * 1000), now]));
    tick(20); const a = t;
    tick(10); const b = t;
    off(); off();
    tick();
    expect(seen).toEqual([[20, a], [10, b]]);
  });

  test('lower order first, then the order added', () => {
    const seen = [];
    const offs = [onFrame('b', () => seen.push('b')), onFrame('c', () => seen.push('c'), { order: -1 }), onFrame('d', () => seen.push('d'))];
    tick();
    offs.forEach(f => f());
    expect(seen).toEqual(['c', 'b', 'd']);
  });

  test('whileFrame stops when the hook returns false', () => {
    let n = 0;
    whileFrame('w', () => ++n < 3);
    for (let i = 0; i < 5; i++) tick();
    expect(n).toBe(3);
  });

  test('a hook added during the run starts next frame', () => {
    const seen = [];
    let offB = null;
    const offA = onFrame('a', () => { seen.push('a'); if (!offB) offB = onFrame('b', () => seen.push('b')); });
    tick(); tick();
    offA(); offB();
    expect(seen).toEqual(['a', 'a', 'b']);
  });

  test('a hook removed by an earlier one this frame does not run', () => {
    const seen = [];
    let offB = null;
    const offA = onFrame('a', () => { seen.push('a'); if (offB) offB(); });
    offB = onFrame('b', () => seen.push('b'));
    tick();
    offA();
    expect(seen).toEqual(['a']);
  });

  test('a throwing hook stays registered (logged once), the others go on; perf times each hook by label', () => {
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    let n = 0;
    const offBad = onFrame('bad', () => { throw new Error('x'); });
    const off = onFrame('ok', () => n++);
    const labels = [];
    const perf = { now: () => 0, addExtra: l => labels.push(l) };
    tick(16, perf); tick(16, perf);
    off(); offBad();
    expect(n).toBe(2);
    expect(labels).toEqual(['bad', 'ok', 'bad', 'ok']);
    expect(err).toHaveBeenCalledTimes(1);
    err.mockRestore();
  });
});
