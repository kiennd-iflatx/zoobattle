/**
 * The show's clock: every move of the duel is a tween on it, so speed ×2, skipping a clip and closing at any moment are
 * one number each. Promises resolve when the tween ends; a closed clock never resolves again (what waits on it is dropped).
 */
export const E = {
  line: k => k,
  in: k => k * k * k,
  out: k => 1 - (1 - k) ** 3,
  both: k => k * k * (3 - 2 * k),
  back: k => { const u = k - 1; return 1 + u * u * (2.9 * u + 1.9); },
  /** Springs past 1 and settles. */
  spring: k => (k >= 1 ? 1 : 1 - Math.cos(k * 9.5) * (1 - k) ** 3.4),
  /** 0 → 1 → 0. */
  hop: k => 4 * k * (1 - k),
};

const NOTHING = () => {};

export class Clock {
  constructor() { this.list = []; this.speed = 1; this.fast = false; this.dead = false; }
  /** fn(eased k) every frame for `ms`; resolves at the end. */
  run(ms, fn, ease = E.both) {
    return new Promise(done => {
      if (this.dead) return;
      if (!(ms > 0)) { fn(ease(1)); done(); return; }
      this.list.push({ t: 0, ms, fn, ease, done });
    });
  }
  wait(ms) { return this.run(ms, NOTHING, E.line); }
  /** Something moves (a wait does not). */
  get moving() { for (let i = 0; i < this.list.length; i++) if (this.list[i].fn !== NOTHING) return true; return false; }
  /** @param {number} dt seconds */
  update(dt) {
    if (this.dead) return;
    const r = this.ramp; // (a speed change eased over real time, so a slowed beat is a sweep, never a lurch)
    if (r) { r.t += dt * 1000; const k = Math.min(1, r.t / r.ms); this.speed = r.from + (r.to - r.from) * k * (2 - k); if (k >= 1) this.ramp = null; }
    const d = dt * 1000 * this.speed * (this.fast ? 40 : 1), list = this.list, n = list.length;
    let kept = 0;
    for (let i = 0; i < n; i++) {
      const x = list[i];
      x.t += d;
      const k = Math.min(1, x.t / x.ms);
      try { x.fn(x.ease(k)); } catch (e) { console.error(e); }
      if (k >= 1) x.done(); else list[kept++] = x;
    }
    for (let i = n; i < list.length; i++) list[kept++] = list[i]; // (added while they ran)
    list.length = kept;
  }
  /** The screen changed shape: every move on the way ends where it was headed now (waits go on), so what runs next starts from a place. */
  settle() {
    const run = [];
    this.list = this.list.filter(x => x.fn === NOTHING || (run.push(x), false));
    for (const x of run) { try { x.fn(x.ease(1)); } catch (e) { console.error(e); } x.done(); }
  }
  /** The speed goes to `to` over `ms` of real time (0: at once). */
  speedTo(to, ms = 0) { if (!(ms > 0)) { this.ramp = null; this.speed = to; } else this.ramp = { from: this.speed, to, t: 0, ms }; }
  /** The tap: the clip on screen hurries to its end. */
  skip() { this.fast = true; }
  stop() { this.dead = true; this.list.length = 0; }
}
