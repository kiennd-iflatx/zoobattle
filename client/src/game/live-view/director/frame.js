/**
 * The director's camera maths (pure, plain { x, y, z } objects: no THREE, no DOM; tested in live-director.test.js).
 *
 * Conventions (the game's): a person's `heading` h walks them along (cos h, -sin h) in x, z (game/nav.js); an
 * AZIMUTH is the direction from a subject to the camera, az → (sin az, cos az), the same angle app.viewFocus.yaw and
 * building-view.js use (π/4 = the camera on the +x +z side). A pose is { pos, target, fov } for a perspective camera
 * with zoom 1 that looks from pos at target, world up +y.
 */

const DEG = Math.PI / 180;
export const PERSON_H = 1.9; // a person of the game (and Nana at scale 1) from feet to the top of the head, m

export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** The unit way a heading walks (x, z). */
export const forwardOf = h => ({ x: Math.cos(h), z: -Math.sin(h) });
/** The azimuth a person faces (a camera at this azimuth sees her face). */
export const facingAz = h => Math.atan2(Math.cos(h), -Math.sin(h));
/** Azimuth of `p` seen from `c` (x, z). */
export const azOf = (c, p) => Math.atan2(p.x - c.x, p.z - c.z);
/** Unsigned angle between two azimuths, degrees. */
export const angleDeg = (a, b) => Math.abs(wrap(a - b)) / DEG;
/** Which side of the line a→b the point p is on: > 0 left of it, < 0 right; |value| = distance from the line, m. */
export function lineSide(a, b, p) {
  const lx = b.x - a.x, lz = b.z - a.z, l = Math.hypot(lx, lz) || 1;
  return (lx * (p.z - a.z) - lz * (p.x - a.x)) / l;
}

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const norm = a => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
/** The camera's right and up for a look direction d (unit): right is horizontal, as a camera with world up has it. */
function basis(d) {
  const hl = Math.hypot(d.x, d.z) || 1e-6;
  const r = { x: -d.z / hl, y: 0, z: d.x / hl };
  const u = { x: r.y * d.z - r.z * d.y, y: r.z * d.x - r.x * d.z, z: r.x * d.y - r.y * d.x }; // r × d
  return { r, u };
}

/** Where `p` shows on screen for `pose` (normalised device coordinates -1..1, `behind` when it is behind the lens). */
export function project(pose, p, aspect = 16 / 9) {
  const d = norm(sub(pose.target, pose.pos)), { r, u } = basis(d), v = sub(p, pose.pos);
  const z = dot(v, d), tanV = Math.tan(pose.fov * DEG / 2), tanH = tanV * aspect;
  if (z <= 1e-3) return { x: 0, y: 0, depth: z, behind: true };
  return { x: dot(v, r) / (z * tanH), y: dot(v, u) / (z * tanV), depth: z, behind: false };
}
/** The unit direction through the screen point (nx, ny) (-1..1) of `pose`. */
export function rayDir(pose, nx, ny, aspect = 16 / 9) {
  const d = norm(sub(pose.target, pose.pos)), { r, u } = basis(d), tanV = Math.tan(pose.fov * DEG / 2), tanH = tanV * aspect;
  return norm(add(add(d, r, nx * tanH), u, ny * tanV));
}
/**
 * How much of the frame's near edge is filled by the scene (0 … 1): a few short rays from the lens through the
 * corners and the bottom middle, `reach` metres each. A tree trunk or a bush right before the lens (half the
 * picture a green blur) is what this catches; `blocked(from, to)` = the scene's sight test.
 */
export function foreground(pose, blocked, reach, aspect = 16 / 9) {
  if (!blocked) return 0;
  const pts = [[-0.85, -0.6], [0.85, -0.6], [-0.85, 0.55], [0.85, 0.55], [0, -0.8]];
  let hit = 0;
  for (const [nx, ny] of pts) {
    const dir = rayDir(pose, nx, ny, aspect), end = add(pose.pos, dir, reach);
    if (blocked(end, pose.pos)) hit++;
  }
  return hit / pts.length;
}
/** On screen (with a margin: 1 = the frame's edge). */
export function inFrame(pose, p, aspect = 16 / 9, edge = 1) {
  const s = project(pose, p, aspect);
  return !s.behind && Math.abs(s.x) <= edge && Math.abs(s.y) <= edge;
}

/**
 * The point to look at from `pos` so that `focus` shows at (sx, sy) on screen (rule of thirds, lead room). A couple of
 * corrections of the small-angle guess: exact to a fraction of a percent for the thirds and the lenses used here.
 */
export function aimAt(pos, focus, sx, sy, fov, aspect = 16 / 9) {
  const tanV = Math.tan(fov * DEG / 2), tanH = tanV * aspect, dist = Math.hypot(focus.x - pos.x, focus.y - pos.y, focus.z - pos.z) || 1;
  let g = norm(sub(focus, pos));
  for (let i = 0; i < 4; i++) {
    const { r, u } = basis(g), v = sub(focus, pos), z = Math.max(1e-3, dot(v, g));
    const ex = sx - dot(v, r) / (z * tanH), ey = sy - dot(v, u) / (z * tanV);
    if (Math.abs(ex) < 1e-4 && Math.abs(ey) < 1e-4) break;
    g = norm(add(add(g, r, -ex * tanH), u, -ey * tanV));
  }
  return add(pos, g, dist);
}

/** The subject's focus point for a shot (her eyes for a close-up, her hips for a wide, her hands a step ahead for an insert). */
export function focusOf(spec, subj) {
  const H = subj.height || PERSON_H, f = forwardOf(subj.heading || 0), ahead = spec.ahead || 0;
  return { x: subj.x + f.x * ahead, y: subj.y + spec.focusH * H, z: subj.z + f.z * ahead };
}

/**
 * Lead room: the screen side (x sign) her focus point goes to. Facing (or walking) to screen right → she sits on the
 * left third, and the other way round; facing the lens or away from it → `fallback`.
 */
export function leadSign(pos, focus, heading, fallback = 1) {
  const d = norm(sub(focus, pos)), { r } = basis(d), f = forwardOf(heading || 0);
  const s = f.x * r.x + f.z * r.z;
  return s > 0.25 ? -1 : s < -0.25 ? 1 : fallback;
}

/**
 * The pose of a one-subject shot from azimuth `az` (radians). `o`: aspect, pitchMin (degrees), floor (camera never
 * lower than subj.y + floor), sx (force the screen x sign), dist (metres, instead of spec.dist × height), focus (a point
 * instead of the subject's own: the dollhouse frames the room's middle).
 */
export function poseFor(spec, subj, az, o = {}) {
  const H = subj.height || PERSON_H, aspect = o.aspect || 16 / 9;
  const focus = o.focus || focusOf(spec, subj);
  const pitch = Math.max(spec.pitch, o.pitchMin || -90) * DEG, d = o.dist || spec.dist * H;
  const pos = { x: focus.x + Math.sin(az) * Math.cos(pitch) * d, y: focus.y + Math.sin(pitch) * d, z: focus.z + Math.cos(az) * Math.cos(pitch) * d };
  if (o.floor != null) pos.y = Math.max(pos.y, subj.y + o.floor);
  const sign = o.sx != null ? o.sx : leadSign(pos, focus, subj.heading, az >= 0 ? 1 : -1);
  const sx = Math.abs(spec.third[0]) * sign, sy = spec.third[1];
  return { pos, target: aimAt(pos, focus, sx, sy, spec.fov, aspect), fov: spec.fov, az, focus, sx, sy };
}

/**
 * Over the shoulder of `near` (the one whose back is to us) onto `far` (the one we see), on `side` (+1 / -1) of the line
 * from Nana to her guest. `nana`/`guest` decide the line, so both reverse shots keep the same side.
 */
export function otsPose(spec, near, far, side, line, o = {}) {
  const aspect = o.aspect || 16 / 9, Hn = near.height || PERSON_H;
  const lx = line.b.x - line.a.x, lz = line.b.z - line.a.z, ll = Math.hypot(lx, lz) || 1;
  const px = -lz / ll, pz = lx / ll; // left of the line a→b: lineSide(a, b, a + p) > 0
  const bx = near.x - far.x, bz = near.z - far.z, bl = Math.hypot(bx, bz) || 1; // from the far one through the near one
  const pos = {
    x: near.x + bx / bl * spec.back + px * side * spec.shoulder,
    y: near.y + Hn * 0.78,
    z: near.z + bz / bl * spec.back + pz * side * spec.shoulder,
  };
  const focus = focusOf(spec, far);
  // the near one's shoulder shows on one side of the frame: the far one goes to the third on the other side
  const look = { pos, target: focus, fov: spec.fov }, shoulder = project(look, { x: near.x, y: near.y + Hn * 0.8, z: near.z }, aspect);
  const sx = -Math.abs(spec.third[0]) * (shoulder.x >= 0 ? 1 : -1), sy = spec.third[1];
  return { pos, target: aimAt(pos, focus, sx, sy, spec.fov, aspect), fov: spec.fov, az: azOf(far, pos), focus, sx, sy };
}

/**
 * How much of her the scene hides from a camera at `pos` (0 clear … 1 hidden): six test rays, to her body and to her
 * face (left, middle, right); a face ray counts twice. `blocked(from, to)` = the scene's sight test; people (standing
 * cylinders) block too, but those in `skipIds` (her, the shoulder of an over-the-shoulder).
 */
export function blockedShare(pos, subj, blocked, people = [], skipIds = []) {
  const H = subj.height || PERSON_H, d = azOf(subj, pos), px = Math.cos(d), pz = -Math.sin(d); // sideways to the view
  let n = 0, hit = 0;
  for (const [up, w] of [[0.5, 1], [0.8, 2]]) for (const side of [-0.2, 0, 0.2]) {
    const p = { x: subj.x + px * side, y: subj.y + up * H, z: subj.z + pz * side };
    n += w;
    if ((blocked && blocked(pos, p)) || peopleBlock(pos, p, people, skipIds)) hit += w;
  }
  return hit / n;
}
/** Does a person (a standing cylinder) stand on the segment from → to? `skip`: ids that may (the shoulder of an over-the-shoulder). */
export function peopleBlock(from, to, people, skip = [], r = 0.3) {
  for (const q of people) {
    if (!q || skip.includes(q.id)) continue;
    const dx = to.x - from.x, dz = to.z - from.z, l2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((q.x - from.x) * dx + (q.z - from.z) * dz) / l2));
    if (t <= 0.02 || t >= 0.98) continue;
    const cx = from.x + dx * t, cz = from.z + dz * t, y = from.y + (to.y - from.y) * t;
    if (Math.hypot(q.x - cx, q.z - cz) < r && y > q.y && y < q.y + (q.height || PERSON_H)) return true;
  }
  return false;
}
