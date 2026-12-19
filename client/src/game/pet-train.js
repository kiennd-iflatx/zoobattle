/**
 * How a Linh Thú team follows its owner (pure, unit tested; ai.js updatePet, spirit-pets.js).
 *
 * Walking: one file along the owner's own footprints (a trail of points), so the team goes only where
 * the owner went (never across a pen corner) and each keeps room for its own length. Standing a
 * moment: the team gathers in arcs behind the owner, one arc per rank (Huyền thoại nearest), each
 * creature facing out. The team comes sorted by rank (rankOrder), so the file is led by the highest.
 *
 * A heading h faces (cos h, −sin h) (nav.js steer).
 */
import { clamp, dist, headingTo } from './util.js';

export const TRAIL_STEP = 0.3;  // metres between two footprints
export const TRAIL_JUMP = 6;    // the owner moved this far at once (a teleport): the trail starts over
export const LEAD = 1.6;        // the file starts this far behind the owner (room for the companion)
export const FILE_GAP = 0.5;    // from one creature's tail to the next one's nose
export const STAND_SEC = 1;     // still this long = standing: the team gathers in arcs
export const RING_IN = 1.6;     // the first arc's inner edge, from the owner
export const RING_GAP = 0.4;    // between two arcs
export const SIDE_GAP = 0.35;   // between two neighbours on an arc
export const ARC_MAX = 2.4;     // an arc spans at most this angle (rad) round the owner's back: wider = it moves out
export const CATCH_UP = 1.25;   // closing a gap: at most this × the owner's pace
export const FAR_CATCH_UP = 1.5; // left far behind (> FAR metres from its place)
const FAR = 8;

/** The team's ids led by the highest rank (`order` = ranks lowest first); the same rank keeps the player's order. */
export function rankOrder(ids, rankOf, order) {
  const r = id => order.indexOf(rankOf(id));
  return ids.map((id, i) => ({ id, i })).sort((a, b) => r(b.id) - r(a.id) || a.i - b.i).map(e => e.id);
}

/** An empty trail; `movedAt` = when the owner last stepped (never: standing from the start), `h` = the way they face. */
export const newTrail = (h = 0) => ({ pts: [], movedAt: -Infinity, h });

/**
 * Note the owner at (x, z) at time `now`; only a step of TRAIL_STEP or more leaves a footprint, so it
 * may be called once per follower per frame. Keeps about `keep` metres of trail.
 */
export function trailPush(t, x, z, now, keep) {
  const pts = t.pts, last = pts[pts.length - 1];
  if (!last) { pts.push({ x, z }); return; }
  const d = dist(x, z, last.x, last.z);
  // A jump (a teleport: a booth game's ring, a seat, home) is a move too: `movedAt` keys the team's
  // standing arcs (ai.js updateSpirit), so without it they stayed round the spot the owner left
  if (d > TRAIL_JUMP) { t.pts = [{ x, z }]; t.movedAt = now; return; }
  if (d < TRAIL_STEP) return;
  t.h = headingTo(x - last.x, z - last.z);
  t.movedAt = now;
  pts.push({ x, z });
  // Drop footprints older than `keep` metres back
  let len = 0;
  for (let i = pts.length - 1; i > 0; i--) {
    len += dist(pts[i].x, pts[i].z, pts[i - 1].x, pts[i - 1].z);
    if (len > keep) { pts.splice(0, i - 1); break; }
  }
}

/** True when the owner has not stepped for STAND_SEC. */
export const standing = (t, now) => now - t.movedAt > STAND_SEC;

/**
 * The point `s` metres back along the trail from the owner at (ox, oz), with `h` the way the owner
 * walked there. Past the oldest footprint the spot stays on it (a team that just set off waits where
 * the owner started, instead of standing in whatever lies behind).
 */
export function trailAt(t, ox, oz, s) {
  let x = ox, z = oz, h = t.h, left = s;
  for (let i = t.pts.length - 1; i >= 0; i--) {
    const p = t.pts[i], d = dist(x, z, p.x, p.z);
    if (d > 1e-6) {
      h = headingTo(x - p.x, z - p.z);
      if (d >= left) { const k = left / d; return { x: x + (p.x - x) * k, z: z + (p.z - z) * k, h }; }
      left -= d;
    }
    x = p.x; z = p.z;
  }
  return { x, z, h };
}

/**
 * How far back along the trail each member walks (its middle); `lens` in team order, `k` spreads the gaps,
 * `lead` = where the file starts behind the owner (LEAD; a rider's: behind the tail of the Linh Thú ridden).
 */
export function fileOffsets(lens, k = 1, lead = LEAD * k) {
  const out = [];
  let s = lead;
  lens.forEach((len, i) => {
    s += (i ? lens[i - 1] / 2 + FILE_GAP * k : 0) + len / 2;
    out.push(s);
  });
  return out;
}

/** Metres of trail a team needs (the last member's tail and a little more). */
export const trailKeep = (lens, k = 1, lead = LEAD * k) => (lens.length ? fileOffsets(lens, k, lead)[lens.length - 1] + lens[lens.length - 1] / 2 : 0) + 2;

/**
 * Where the team stands round an owner at (ox, oz) who last walked heading h: `members` = [{ rank,
 * len, w }] in team order (sorted by rank), one arc per rank in that order, centred on the owner's
 * back, each member facing out. Returns [{ x, z, h }] in the same order.
 */
export function standSpots(members, ox, oz, h, k = 1, inner0 = RING_IN * k) {
  const rings = [];
  members.forEach((m, i) => {
    const ring = rings[rings.length - 1];
    if (ring && ring.rank === m.rank) ring.list.push(i);
    else rings.push({ rank: m.rank, list: [i] });
  });
  const out = new Array(members.length), back = h + Math.PI;
  let inner = Math.max(RING_IN * k, inner0); // a rider's team keeps clear of the Linh Thú under them
  for (const { list } of rings) {
    const deep = Math.max(...list.map(i => members[i].len));
    const arc = list.reduce((s, i) => s + members[i].w, 0) + SIDE_GAP * k * (list.length - 1);
    const r = Math.max(inner + deep / 2, arc / ARC_MAX);
    // Along the arc from one end to the other, the middle on the owner's back
    let at = -arc / 2;
    for (const i of list) {
      const a = back + (at + members[i].w / 2) / r;
      out[i] = { x: ox + Math.cos(a) * r, z: oz - Math.sin(a) * r, h: a };
      at += members[i].w + SIDE_GAP * k;
    }
    inner = r + deep / 2 + RING_GAP * k;
  }
  return out;
}

/*
 * Left far behind (the owner rode off on a fast Linh Thú, or went round a pen): from DASH_AT metres a member
 * "phóng vèo" — a dash at DASH_MULT × its pace until it is within DASH_END of its place; only past SNAP_AT
 * (a teleport, a long way round) or after DASH_MAX_SEC of dashing does it appear at its place.
 */
export const DASH_AT = 7, DASH_END = 1.8, DASH_MULT = 3, DASH_MAX_SEC = 3, SNAP_AT = 30;
/**
 * How a member closes `gap` metres to its place: 'walk' (followPace), 'dash' (a burst: × mult) or 'snap'
 * (appears there). `dashing` = seconds it has been dashing (0: not dashing).
 */
export function catchUp(gap, dashing = 0) {
  if (gap > SNAP_AT || (dashing > DASH_MAX_SEC && gap > DASH_END)) return { mode: 'snap', mult: 1 };
  if (dashing > 0 ? gap > DASH_END : gap > DASH_AT) return { mode: 'dash', mult: DASH_MULT };
  return { mode: 'walk', mult: 1 };
}

/** Walking speed toward its place `gap` metres away: the owner's pace (its own when they stand), a little more to close a gap. */
export function followPace(ownSpeed, ownerVel, gap) {
  return Math.max(ownSpeed, ownerVel) * clamp(1 + (gap - 1) * 0.1, 1, gap > FAR ? FAR_CATCH_UP : CATCH_UP);
}
