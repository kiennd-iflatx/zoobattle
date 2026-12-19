import { t as tt } from '../i18n.js';
/**
 * Photo together (duo.js 'photo'): the pure rules of the shot. No DOM, no three.js (unit tested).
 *   - the timeline of the moment (countdown, flash, card),
 *   - where the camera looks and how much it must show (the pair and their companions),
 *   - how the picture is cropped and laid out on its polaroid frame.
 */

/** Milliseconds from the start of the pose. */
export const TIMELINE = { countFrom: 700, countStep: 800, cheeseAt: 3100, shotAt: 3500, cardAt: 4300 };

/** What the counter says at `ms`: '3' | '2' | '1' | 'cheese', or null before and after. */
export function countdownAt(ms, t = TIMELINE) {
  if (ms < t.countFrom || ms >= t.shotAt) return null;
  if (ms >= t.cheeseAt) return 'cheese';
  return String(3 - Math.floor((ms - t.countFrom) / t.countStep));
}

/** Slightly low angle: radians added to the usual camera tilt. */
export const LOW_TILT = 0.2;
const PAD = 0.7;        // metres of room round the outermost body
const CLOSER = 7;       // the nearest zoom, x the usual
const BELOW = 1.05, ABOVE = 1.15; // round the point looked at: the middle of the bodies (the view looks 0.6 above that y) // metres under the feet / over the heads that must stay in view

/**
 * Where the view goes for a list of bodies `[{ x, z, y? }]` (both players, then their companions):
 * the middle of them, and the circle that has to fit (view-focus `fit`).
 */
export function focusFor(points) {
  const pts = points.filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.z));
  if (!pts.length) return null;
  const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2;
  let r = 0;
  for (const p of pts) r = Math.max(r, Math.hypot(p.x - x, p.z - z));
  return { x, y: (pts[0].y || 0) + 0.4, z, closer: CLOSER, tilt: LOW_TILT, fit: { r: r + PAD, below: BELOW, above: ABOVE } };
}

/** Companions of the pair that stand close enough to be in the picture. */
export function nearPets(pets, people, reach = 5) {
  return pets.filter(a => a && people.some(p => Math.hypot(a.x - p.x, a.z - p.z) <= reach));
}

/** The part of a w x h screen the picture keeps: centred, never wider than 4:3 nor taller than 4:5. */
export function cropRect(w, h) {
  const aspect = Math.min(4 / 3, Math.max(0.8, w / h));
  let cw = w, ch = h;
  if (w / h > aspect) cw = Math.round(h * aspect); else ch = Math.round(w / aspect);
  return { sx: Math.round((w - cw) / 2), sy: Math.round((h - ch) / 2), sw: cw, sh: ch, aspect: cw / ch };
}

/** The polaroid: a cream border round the picture, names and date under it, the game's stamp in the corner. */
export function polaroidLayout(aspect, width = 1024) {
  const side = Math.round(width * 0.047), top = side;
  const pw = width - side * 2, ph = Math.round(pw / aspect);
  const foot = Math.round(width * 0.17);
  const sw = Math.round(width * 0.23), sh = Math.round(width * 0.052);
  return {
    w: width, h: top + ph + foot,
    photo: { x: side, y: top, w: pw, h: ph },
    names: { x: width / 2, y: top + ph + Math.round(foot * 0.42), size: Math.round(width * 0.05) },
    date: { x: side, y: top + ph + Math.round(foot * 0.78), size: Math.round(width * 0.026) },
    stamp: { w: sw, h: sh, x: width - side - sw, y: top + ph + Math.round(foot * 0.58) },
  };
}

/** "A & B" for the caption: long names are cut so the line fits. */
export function namesLine(a, b, max = 14) {
  const cut = s => { const t = String(s || tt('play.ban2')); return t.length > max ? t.slice(0, max - 1) + '…' : t; };
  return `${cut(a)} & ${cut(b)}`;
}

/** dd/mm/yyyy */
export function dateLine(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Quality steps tried until the file fits the album's limit; then the narrower widths. */
export const QUALITY_STEPS = [0.85, 0.75, 0.65, 0.55, 0.45, 0.35];
export const WIDTH_STEPS = [1024, 800, 640];

/**
 * The pair stands on the line `axis` (a heading in the game's convention: forward = (cos h, -sin h)); the shot
 * is taken from the side of that line the camera is already on, so they stand side by side facing it, each turned a
 * little towards the other. Returns the camera azimuth (the camera sits at target + (sin yaw, cos yaw)) and one
 * heading per player (a, b).
 */
export function shotAngles(axis, camYaw, inward = 0.28) {
  const ax = Math.cos(axis), az = -Math.sin(axis);            // a -> b
  let cx = -az, cz = ax;                                       // perpendicular
  if (cx * Math.sin(camYaw) + cz * Math.cos(camYaw) < 0) { cx = -cx; cz = -cz; }
  const face = Math.atan2(-cz, cx);                            // heading whose forward is (cx, cz)
  // a stands on the -axis side, b on the +axis side: turning each towards the other
  const sideA = Math.sign(Math.sin(face - axis)) || 1;
  return { yaw: Math.atan2(cx, cz), headings: [face - inward * sideA, face + inward * sideA] };
}
