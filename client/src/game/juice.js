/**
 * Đấu trường thú (game/arena/index.js, the arena lab) — "juice" timing rules, local to my screen only (pure; unit tested):
 *   - HitStop: my blow lands → the two models involved hold their pose 40–90 ms (by weight of the
 *     blow). The simulation keeps running; only what my screen animates stops.
 *   - Shake: a capped, short camera shake (my hit taken / my heavy blow), ≤ 150 ms decay, a budget
 *     per second so a brawl never turns into a blur, off with one switch.
 *   - squash(): the squash & stretch curve of a model knocked back.
 */
export const HITSTOP_MS = { light: 40, mid: 65, heavy: 90 };

export class Shake {
  /** maxAmp: metres at most at once; decayMs: gone after this; perSecond: sum of kicks allowed per second. */
  constructor({ maxAmp = 0.3, decayMs = 150, perSecond = 0.6 } = {}) {
    Object.assign(this, { maxAmp, decayMs, perSecond });
    this.enabled = true; this.amp = 0; this.t0 = 0; this.log = []; // [at, amount]
  }
  current(now) { return this.amp * Math.max(0, 1 - (now - this.t0) / this.decayMs); }
  /** Ask for a kick of `amp` m; → what was granted after the caps (0 when off or out of budget). */
  kick(amp, now) {
    if (!this.enabled || !(amp > 0)) return 0;
    this.log = this.log.filter(([at]) => now - at < 1000);
    const spent = this.log.reduce((s, [, a]) => s + a, 0), cur = this.current(now);
    const add = Math.min(amp, this.perSecond - spent, this.maxAmp - cur);
    if (add <= 1e-6) return 0;
    this.amp = cur + add; this.t0 = now;
    this.log.push([now, add]);
    return add;
  }
  /** The camera offset now: x/y along the screen's right/up, in metres. */
  offset(now) {
    const a = this.enabled ? this.current(now) : 0;
    if (a <= 0) return { x: 0, y: 0 };
    return { x: a * Math.sin(now * 0.37), y: a * Math.cos(now * 0.53) };
  }
}

/**
 * Squash & stretch of a model knocked back, `t` ms after the blow, over `dur` ms: squashed flat at
 * first, a small overshoot (taller) after, back to 1 at the end. → { y, xz } scale factors.
 */
export function squash(t, dur = 220, strength = 0.2) {
  if (!(t >= 0) || t >= dur) return { y: 1, xz: 1 };
  const p = t / dur, e = Math.sin(p * Math.PI * 1.5) * (1 - p); // > 0 squash, < 0 overshoot
  return { y: 1 - strength * e, xz: 1 + strength * 0.5 * e };
}
