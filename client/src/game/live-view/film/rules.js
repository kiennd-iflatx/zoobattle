/**
 * The live view's "film look", its pure rules (no three, no DOM; tested in __tests__/live-film.test.js): which effects
 * exist and their defaults, the black bars of an aspect, the colour grade / haze / glow of an in-game hour, the shot
 * types that blur the background, and the game clock as an hour. The drawing is ./index.js (GLSL ./passes-gl.js,
 * WebGPU twins ./passes-gpu.js); the numbers here are the ones to tune by eye (docs/nana-live/camera-film-research.md 8).
 */
import { PHASES } from '@shared/world-clock';

/** The effects, in order of importance; each can be turned on or off alone (film.set(name, on)). */
export const EFFECTS = Object.freeze(['bars', 'grade', 'vignette', 'haze', 'glow', 'grain', 'blur']);
/** All on by default (the bars at 2.39:1). */
export const DEFAULTS = Object.freeze({ bars: true, grade: true, vignette: true, haze: true, glow: true, grain: true, blur: true, aspect: 2.39 });
/** The bar shapes offered (width / height of the picture); 0 = no bars. */
export const ASPECTS = Object.freeze([2.39, 2.0, 1.85, 0]);

/**
 * The picture's band on a canvas of w × h pixels at `aspect` (0 / falsy / not wider than the canvas: the whole canvas).
 * The band is centred and the two bars are the same height (so a renderer that counts y from the top or the bottom
 * draws the same rows). `bar` = height of one bar in pixels.
 * @returns {{ x: number, y: number, w: number, h: number, bar: number }}
 */
export function bandOf(w, h, aspect) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (!(aspect > 0) || w / h >= aspect) return { x: 0, y: 0, w, h, bar: 0 };
  const bar = Math.max(0, Math.round((h - w / aspect) / 2));
  return { x: 0, y: bar, w, h: h - 2 * bar, bar };
}
/** The share of the canvas's pixels the scene is drawn in (bars cost nothing): 1 - bars. */
export const drawnShare = (w, h, aspect) => { const b = bandOf(w, h, aspect); return (b.w * b.h) / (Math.max(1, Math.round(w)) * Math.max(1, Math.round(h))); };

/* ── The grade by hour ───────────────────────────────────────── */
/**
 * Keys over a 24-hour day (h). Per key:
 *   gain [r,g,b]  white balance (× colour), lift [r,g,b]  tint of the shadows (added towards 1 in the darks),
 *   gamma         mid-tones (>1 lighter), sat  saturation (toon colours are strong already: about 1),
 *   contrast      a gentle S-curve (0 none), vignette  darkening at the corners (0..1 of the corner),
 *   haze [r,g,b], hazeMax (the most the far haze covers), hazeFar (metres behind the subject to reach half of it),
 *   glow          strength of the lamps' / windows' glow (0 by day: the glow passes are skipped).
 * Morning warm, noon clear, late afternoon orange, night blue (the owner's brief); dawn and dusk in between.
 */
export const GRADE_KEYS = Object.freeze([
  { h: 3, gain: [0.98, 0.985, 1.02], lift: [0.004, 0.011, 0.034], gamma: 1.0, sat: 0.93, contrast: 0.16, vignette: 0.3, haze: [0.14, 0.17, 0.3], hazeMax: 0.14, hazeFar: 30, glow: 1 },
  { h: 6, gain: [1.06, 1.0, 0.92], lift: [0.022, 0.012, 0.004], gamma: 1.03, sat: 0.95, contrast: 0.06, vignette: 0.22, haze: [0.96, 0.86, 0.76], hazeMax: 0.26, hazeFar: 22, glow: 0 },
  { h: 8.5, gain: [1.04, 1.0, 0.95], lift: [0.014, 0.008, 0.003], gamma: 1.02, sat: 0.98, contrast: 0.08, vignette: 0.2, haze: [0.95, 0.9, 0.82], hazeMax: 0.18, hazeFar: 30, glow: 0 },
  { h: 12.5, gain: [1.0, 1.0, 1.0], lift: [0.0, 0.006, 0.014], gamma: 1.0, sat: 1.03, contrast: 0.1, vignette: 0.18, haze: [0.86, 0.91, 0.96], hazeMax: 0.12, hazeFar: 40, glow: 0 },
  { h: 16.5, gain: [1.06, 0.99, 0.9], lift: [0.016, 0.006, 0.0], gamma: 1.0, sat: 1.02, contrast: 0.12, vignette: 0.22, haze: [0.98, 0.85, 0.7], hazeMax: 0.16, hazeFar: 30, glow: 0 },
  { h: 19.2, gain: [1.03, 0.95, 0.96], lift: [0.012, 0.006, 0.028], gamma: 1.01, sat: 0.95, contrast: 0.12, vignette: 0.26, haze: [0.5, 0.42, 0.58], hazeMax: 0.18, hazeFar: 28, glow: 0.55 },
  { h: 21.5, gain: [0.98, 0.985, 1.02], lift: [0.004, 0.011, 0.034], gamma: 1.0, sat: 0.93, contrast: 0.16, vignette: 0.3, haze: [0.14, 0.17, 0.3], hazeMax: 0.14, hazeFar: 30, glow: 1 },
]);
const NUMS = ['gamma', 'sat', 'contrast', 'vignette', 'hazeMax', 'hazeFar', 'glow'], VECS = ['gain', 'lift', 'haze'];
/** The neutral grade (the effect off): the picture as drawn. */
export const NEUTRAL = Object.freeze({ gain: [1, 1, 1], lift: [0, 0, 0], gamma: 1, sat: 1, contrast: 0, vignette: 0, haze: [1, 1, 1], hazeMax: 0, hazeFar: 30, glow: 0 });

const wrap24 = h => ((h % 24) + 24) % 24;
/**
 * The grade at hour h (0..24, wraps), blended between the two keys around it with a smoothstep (no kink at a key).
 * `out` is reused when given (no garbage per frame).
 */
export function gradeAt(h, out = null, keys = GRADE_KEYS) {
  const t = wrap24(Number.isFinite(h) ? h : 12);
  const n = keys.length;
  let i = n - 1;
  for (let k = 0; k < n; k++) if (keys[k].h <= t) i = k;
  if (keys[0].h > t) i = n - 1; // before the first key: between the last (yesterday) and the first
  const a = keys[i], b = keys[(i + 1) % n];
  const span = wrap24(b.h - a.h) || 24, u = Math.min(1, Math.max(0, wrap24(t - a.h) / span));
  const s = u * u * (3 - 2 * u);
  const o = out || { gain: [0, 0, 0], lift: [0, 0, 0], haze: [0, 0, 0] };
  for (const k of NUMS) o[k] = a[k] + (b[k] - a[k]) * s;
  for (const k of VECS) { if (!o[k]) o[k] = [0, 0, 0]; for (let c = 0; c < 3; c++) o[k][c] = a[k][c] + (b[k][c] - a[k][c]) * s; }
  o.hour = t;
  return o;
}

/**
 * The grade applied to one colour (r, g, b in 0..1): the JS mirror of the shader's grade (tests, a look at a swatch).
 * Order as in the shader: gain, lift, gamma, saturation, S-curve.
 */
export function gradeColour(rgb, g) {
  let c = rgb.map((v, i) => Math.max(0, v * g.gain[i]));
  c = c.map((v, i) => v + g.lift[i] * (1 - Math.min(1, v)));
  c = c.map(v => Math.pow(Math.max(0, v), 1 / g.gamma));
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  c = c.map(v => l + (v - l) * g.sat);
  c = c.map(v => { const x = Math.min(1, Math.max(0, v)); return x + (x * x * (3 - 2 * x) - x) * g.contrast; });
  return c;
}

/* ── Grain ───────────────────────────────────────────────────── */
/** Grain changes 24 times a second (film), whatever the frame rate: the same pattern for every frame inside a step. */
export const GRAIN_HZ = 24;
/** Light: about 2 % at mid-grey, less in the darks and the lights (a stream encoder keeps it cheaply). */
export const GRAIN_AMOUNT = 0.018;
/** The grain's seed at time `sec` (a small whole number that repeats every 1000 steps: no float drift in the shader). */
export const grainStep = sec => Math.floor(Math.max(0, sec) * GRAIN_HZ) % 1000;
/** Grain cell size in canvas pixels: 1 up to 900 rows, 2 at 1080p and 1440p, 4 at 4K (a coarser grain survives the encoder's blur). */
export const grainCell = h => Math.max(1, Math.round(h / 600));

/* ── Background blur by shot ─────────────────────────────────── */
/** Shot types (director/): the ones that blur what is behind the subject, and how much (0..1). */
export const SHOT_BLUR = Object.freeze({ CLOSE: 1, INSERT: 1 });
export const SHOTS = Object.freeze(['EST', 'WIDE', 'MED', 'CLOSE', 'INSERT', 'OTS', 'FOLLOW']);
export const blurOfShot = type => SHOT_BLUR[String(type || '').toUpperCase()] || 0;
/** Metres behind the subject where the blur starts, and where it is full (a toon edge shimmers under a strong blur: keep it soft). */
export const BLUR_FROM = 1.2, BLUR_FULL = 7;

/* ── The game clock as an hour ───────────────────────────────── */
/** Where each game phase sits on a 24-hour clock: the morning starts at dawn (the game day's t = 0). */
export const PHASE_HOURS = Object.freeze({ morning: [6, 12], afternoon: [12, 17], evening: [17, 20], night: [20, 30] });
/** The hour (0..24) at game-day time t (0..1, world-clock timeOfDay().t). */
export function hourOfDayT(t, phases = PHASES) {
  const x = ((Number(t) % 1) + 1) % 1;
  const p = phases.find(q => x >= q.start && x < q.end) || phases[phases.length - 1];
  const [h0, h1] = PHASE_HOURS[p.id] || [0, 24];
  const u = (x - p.start) / Math.max(1e-9, p.end - p.start);
  return wrap24(h0 + (h1 - h0) * u);
}
/** The game-day time t (0..1) of hour h: the inverse of hourOfDayT (a lab pins the game's light to it, ambience holdLook). */
export function dayTOfHour(h, phases = PHASES) {
  let x = wrap24(h);
  if (x < 6) x += 24;
  for (const p of phases) {
    const [h0, h1] = PHASE_HOURS[p.id] || [0, 0];
    if (x >= h0 && x < h1) return p.start + (p.end - p.start) * (x - h0) / (h1 - h0);
  }
  return 0;
}
