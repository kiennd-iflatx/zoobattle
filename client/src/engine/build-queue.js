/**
 * Cooperative build queue — builds a world in small steps instead of one long task.
 *
 * A builder is a generator: every `yield` is a point where the work may pause. `runSliced` runs it for about
 * `budget` ms, then hands the thread back (the browser draws, answers a tap) and goes on in the next task.
 * `drain` runs the same generator to the end at once (offline, menu scene, tests): one code path for both.
 * `makeYielder` is the same idea for async code: `await tick()` pauses only once the budget is used up.
 *
 * Next task: a MessageChannel (no 4 ms timer clamp, runs in a hidden tab too); setTimeout where there is none.
 */
const SLICE_MS = 7;

let channel = null, waiting = [];
function nextTask(fn) {
  if (typeof MessageChannel === 'undefined') { setTimeout(fn, 0); return; }
  if (!channel) {
    channel = new MessageChannel();
    channel.port1.onmessage = () => { const run = waiting; waiting = []; for (const f of run) f(); };
  }
  waiting.push(fn);
  channel.port2.postMessage(0);
}

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Run a generator to its end now; returns its value. */
export function drain(gen) {
  let r = gen.next();
  while (!r.done) r = gen.next();
  return r.value;
}

/**
 * Run a generator in slices of `budget` ms. Resolves with its return value, or with null when `alive()` turned
 * false (the build was overtaken: the generator is closed). `enter` / `leave` run around every slice (a builder that
 * keeps a global such as the kit root puts it back in `enter` and takes it out again in `leave`).
 * @returns {Promise<any>}
 */
export function runSliced(gen, { budget = SLICE_MS, alive = () => true, enter = null, leave = null, now = nowMs, next = nextTask } = {}) {
  return new Promise((resolve, reject) => {
    const slice = () => {
      if (!alive()) { try { gen.return(); } catch (_) { /* closing */ } resolve(null); return; }
      if (enter) enter();
      const t0 = now();
      try {
        let r = gen.next();
        while (!r.done && now() - t0 < budget) r = gen.next();
        if (leave) leave();
        if (r.done) resolve(r.value); else next(slice);
      } catch (err) {
        if (leave) leave();
        reject(err);
      }
    };
    slice();
  });
}

/** For async code: `await tick()` returns at once while this slice's budget lasts, else after the next task. */
export function makeYielder({ budget = SLICE_MS, now = nowMs, next = nextTask } = {}) {
  let t0 = now();
  return async function tick() {
    if (now() - t0 < budget) return;
    await new Promise(res => next(res));
    t0 = now();
  };
}
