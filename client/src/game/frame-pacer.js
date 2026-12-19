/**
 * Frame pacer (pure, unit tested): the game draws at most FPS_CAP frames a second, evenly spaced.
 * app.js calls shouldRender(timestamp) at the top of every animation-frame callback and returns early
 * on false (the callback is skipped, nothing is simulated or drawn). A 60 Hz screen draws every vsync,
 * 120 Hz every 2nd, 90 / 144 Hz as evenly as the refresh rate allows.
 *
 * The next frame is due at `due += interval` (no drift: the average is exactly the cap however the
 * vsync timestamps jitter); a callback may come TOLERANCE_MS early. A stall (tab hidden, a long hitch:
 * we are over STALL_FRAMES intervals behind) restarts the clock from now: no burst of catch-up frames.
 */
export const FPS_CAP = 60;
export const SAVER_FPS_CAP = 30; // the player's "Tiết kiệm pin" setting
export const TOLERANCE_MS = 2;   // vsync timestamps jitter; a callback this early still counts as on time
export const STALL_FRAMES = 1.5; // further behind than this many intervals: restart, do not catch up

/** @param {number} fps the cap; 0 (or not a number) = no cap */
export function createPacer(fps = FPS_CAP) {
  let interval = fps > 0 ? 1000 / fps : 0;
  let due = null;
  return {
    get interval() { return interval; },
    /** Change the cap on the fly (the battery saver): the clock restarts at the next frame. */
    setFps(f) { interval = f > 0 ? 1000 / f : 0; due = null; },
    /** true: draw this frame. `ts` = the animation-frame timestamp (ms). */
    shouldRender(ts) {
      if (!interval || due === null) { due = ts + interval; return true; }
      if (ts < due - TOLERANCE_MS) return false;
      due = ts - due > interval * STALL_FRAMES ? ts + interval : due + interval;
      return true;
    },
  };
}

/** The cap from the url: ?fpscap=0 turns it off (dev), ?fpscap=30 caps at 30; null when the url says nothing. */
export function capFromSearch(search) {
  const m = /[?&]fpscap=(\d+)/.exec(search || '');
  return m ? Number(m[1]) : null;
}

/** The cap in force: the dev url param wins, else the battery saver (30), else FPS_CAP. */
export function effectiveCap(search, saver) {
  const u = capFromSearch(search);
  return u !== null ? u : saver ? SAVER_FPS_CAP : FPS_CAP;
}
