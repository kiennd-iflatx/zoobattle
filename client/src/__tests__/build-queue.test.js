/** @jest-environment node */
const { drain, runSliced, makeYielder } = require('../engine/build-queue.js');

function* counter(n, log) { for (let i = 0; i < n; i++) { log.push(i); yield; } return 'done'; }

describe('build queue', () => {
  test('drain runs a builder to its end and returns its value', () => {
    const log = [];
    expect(drain(counter(5, log))).toBe('done');
    expect(log).toEqual([0, 1, 2, 3, 4]);
  });

  test('runSliced spreads the steps over tasks by the budget and answers the value', async () => {
    let t = 0, tasks = 0;
    const log = [];
    const next = fn => { tasks++; setTimeout(fn, 0); };
    const r = await runSliced(counter(10, log), { budget: 3, now: () => (t += 1), next }); // every check costs 1 ms: ~3 steps a slice
    expect(r).toBe('done');
    expect(log).toHaveLength(10);
    expect(tasks).toBeGreaterThan(2);
  });

  test('enter / leave wrap every slice', async () => {
    const calls = [];
    let t = 0;
    await runSliced(counter(6, []), { budget: 2, now: () => (t += 1), next: fn => setTimeout(fn, 0), enter: () => calls.push('in'), leave: () => calls.push('out') });
    expect(calls.length % 2).toBe(0);
    expect(calls.filter(c => c === 'in').length).toBe(calls.filter(c => c === 'out').length);
    expect(calls[0]).toBe('in');
  });

  test('an overtaken build stops and answers null', async () => {
    const log = [];
    let alive = true, t = 0;
    const r = await runSliced(counter(100, log), { budget: 2, now: () => (t += 1), next: fn => { alive = false; setTimeout(fn, 0); }, alive: () => alive });
    expect(r).toBeNull();
    expect(log.length).toBeLessThan(100);
  });

  test('a throwing builder rejects', async () => {
    function* bad() { yield; throw new Error('boom'); }
    await expect(runSliced(bad(), { next: fn => setTimeout(fn, 0) })).rejects.toThrow('boom');
  });

  test('the yielder pauses only once the budget is used', async () => {
    let t = 0, tasks = 0;
    const tick = makeYielder({ budget: 5, now: () => t, next: fn => { tasks++; setTimeout(fn, 0); } });
    await tick(); t = 4; await tick();
    expect(tasks).toBe(0);
    t = 6; await tick();
    expect(tasks).toBe(1);
  });
});
