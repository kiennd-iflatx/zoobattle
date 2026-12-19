/**
 * Frame budget rules (pure, unit tested): dynamic resolution. The canvas resolution steps down while the device
 * stays under ~28 fps and back up (to the level's own cap) while it has room to spare; game/frame-budget.js measures
 * the frames and applies them. On a 2015 iPad at Cao the screen is 2732×2048 pixels a frame and the GPU spent its
 * time painting them (19 ms for 150 draw calls), the case this is for.
 */
export const SLOW_MS = 36;      // the middle frame of a window above this: too slow (under ~28 a second; a phone capped at 30 stays out)
export const WINDOW_MS = 4000;  // one judgement per window, the first one after the new size shows
export const STEP = 0.8;        // each step keeps this share of the pixel ratio
export const FLOOR = 1;         // never under one pixel per CSS pixel
export const SLOW_WINDOWS = 2;  // that many slow windows in a row before a step
export const SETTLE_MS = 10000; // after the world stands  // a new world's first seconds (building models, shaders) are not judged
export const HITCH_MS = 150;        // a frame this long while a world loads is a compile or a spawn wave, not the device's pace
export const HITCH_SETTLE_MS = 4000; // the settle period runs this long after each such hitch…
export const SETTLE_MAX_MS = 30000;  // …but never past this from entering the world
export const GAP_MS = 1000;     // a frame longer than this is a pause (tab hidden), not a slow frame

/** The middle frame time of a window: a few hitches (a shader built, a model loaded) do not count. */
export function median(list) {
  if (!list.length) return 0;
  const s = list.slice().sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** The frame time 70% of the window's frames stay under: a device that alternates 33 / 50 ms (a 30 fps pace slipping to 20) is slow although its middle frame is 33 ms; a few hitches still do not count. */
export function upper(list, q = 0.7) {
  if (!list.length) return 0;
  const s = list.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * q))];
}

/** The pixel ratio after a window whose middle frame took `midMs` at `ratio` (the same when fine). */
export function nextRatio(midMs, ratio) {
  if (!(midMs > SLOW_MS) || !(ratio > FLOOR + 0.01)) return ratio;
  return Math.max(FLOOR, Math.floor(ratio * STEP * 20) / 20);
}

/*
 * The crowd steps (crowd-lod.js): once the resolution is at its floor and the screen is still slow in a crowd, FAR PEOPLE
 * turn to pictures sooner: 1 half as many players shown (and half as many batched, pictures from 0.6 of the distance),
 * 2 fewer still (a third as many plain or batched, pictures from 0.45 of the distance). No step ever touches a Linh Thú
 * or a companion (hiding other players' beasts is the player's own choice: Settings hideOthersBeasts), nor how many
 * players are drawn in full. A step is taken only when it cuts something on this screen. After FAST_MS frames for `up`
 * windows in a row a step comes back (before the resolution does); one that comes back and is slow again waits twice as long.
 */
export const CROWD_MAX = 2;
const SEVERE_MS = 50;   // a window this slow (under ~20 a second) takes a step at once, not after two windows (a heavy crowd took half a minute to settle)
export const FAST_MS = 28;      // a window's middle frame under this (36+ a second): smooth
export const UP_WINDOWS = 8;    // 8 × 4 s smooth before a crowd step comes back
export const UP_MAX = 64;
export const BOUNCE_MS = 20000; // slow again this soon after a step came back: it bounced
export const RATIO_UP_MS = 20;  // the resolution steps back up only with frames under this (50+ a second)…
export const RATIO_GAP_MS = 15000; // the resolution changes at most once in this long, either way (each change resizes the canvas)
export const RATIO_UP_WINDOWS = 6; // …for this many windows in a row; a raise slow again within BOUNCE_MS stays down

/** The crowd limits (crowd-lod.js CROWD row) at crowd step `level` (pure): only the far people's limits move, never spirits, pets or full. */
export function crowdLimits(lim, level) {
  if (!level) return lim;
  return {
    ...lim,
    shown: level >= 2 ? Math.max(8, Math.round(lim.shown / 3)) : Math.max(8, Math.round(lim.shown / 2)),
    keepM: level >= 2 ? Math.round(lim.keepM * 0.45) : Math.round(lim.keepM * 0.6),
    inst: level >= 2 ? Math.round((lim.inst || 0) / 3) : Math.round((lim.inst || 0) / 2),
  };
}
/** How many players a crowd row draws as people (models or the batch, crowd-lod.js): the rest are pictures or hidden. */
export const peopleCap = lim => Math.max(lim.shown, lim.full + (lim.inst || 0));

/** True when crowd step level+1 would turn more far people to pictures than step `level` on this screen (pure). seen: { others }. */
export function crowdWouldCut(lim, level, seen) {
  if (level >= CROWD_MAX || !seen) return false;
  const a = crowdLimits(lim, level), b = crowdLimits(lim, level + 1);
  return (b.shown < a.shown || b.keepM < a.keepM || b.inst < a.inst) && seen.others > peopleCap(b);
}

/** The first crowd step from `level` on whose next step cuts something on this screen, or -1 (pure): a step that cuts nothing is jumped over, else a crowd of walkers without Linh Thú never left step 0. */
export function cutAt(lim, level, seen) {
  for (let n = level; n < CROWD_MAX; n++) if (crowdWouldCut(lim, n, seen)) return n;
  return -1;
}

/** One step back up from `ratio` towards `cap` (the level's cap, never over the screen's own ratio). */
export function raiseRatio(ratio, cap) {
  return Math.min(cap, Math.ceil((ratio / STEP) * 20) / 20);
}

/**
 * One window's judgement (pure). st: { ratio, crowd, slow, fast, up, upAt, rUp, rUpAt, rLock } (upAt / rUpAt: when
 * a crowd step / the resolution last came back; rLock: a raise bounced, the resolution stays); canCut: crowdWouldCut
 * now; cap: the highest ratio allowed (the level's, the screen's). Returns the next state (a new object).
 * Slow: the resolution down first (to its floor), then a crowd step (far people to pictures). Smooth: crowd steps come back first, then the resolution.
 */
export function judge(midMs, st, canCut, now, cap = st.ratio) {
  const s = { rUp: 0, rUpAt: 0, rLock: false, rAt: 0, ...st };
  const rested = !s.rAt || now - s.rAt >= RATIO_GAP_MS;
  if (midMs > SLOW_MS) {
    s.fast = 0; s.rUp = 0;
    const lower = nextRatio(midMs, s.ratio) !== s.ratio;
    if (++s.slow < ((lower || canCut) && midMs > SEVERE_MS ? 1 : SLOW_WINDOWS)) return s;
    s.slow = 0;
    if (lower && !rested) return s; // changed a moment ago: wait
    if (lower) {
      s.rAt = now;
      if (s.rUpAt && now - s.rUpAt < BOUNCE_MS) s.rLock = true; // the raise was too much
      s.ratio = nextRatio(midMs, s.ratio);
    } else if (canCut) {
      if (s.upAt && now - s.upAt < BOUNCE_MS) s.up = Math.min(UP_MAX, s.up * 2); // it came back too soon
      s.crowd++; s.upAt = 0;
    }
    return s;
  }
  s.slow = 0;
  if (midMs < FAST_MS && s.crowd > 0) {
    s.rUp = 0;
    if (++s.fast >= s.up) { s.fast = 0; s.crowd--; s.upAt = now; }
    return s;
  }
  s.fast = 0;
  if (midMs > 0 && midMs < RATIO_UP_MS && !s.rLock && s.ratio < cap - 0.01) {
    if (++s.rUp >= RATIO_UP_WINDOWS && rested) { s.rUp = 0; s.ratio = raiseRatio(s.ratio, cap); s.rUpAt = now; s.rAt = now; }
  } else s.rUp = 0;
  return s;
}
