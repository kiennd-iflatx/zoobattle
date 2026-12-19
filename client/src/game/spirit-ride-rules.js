/**
 * Cưỡi Linh Thú — the pure rules (unit tested in __tests__/spirit-ride-rules.test.js); game/spirit-ride.js
 * draws them. The server's side is server/src/spirit-ride.js (who may ride, the speed budget).
 *
 *   rideMult(data, id)    how much faster a rider of this Linh Thú goes than walking (game-data spirits.ride.byRarity, by rank)
 *   hopFrame(kind, u)     getting on ('on') / off ('off'): the seat's share, the arc, the mount's pop
 *   toppleFrame(u)        a knocked-off mount: its tip, its drop and its shrink as it goes
 *   offReason(state)      why a local rider gets off now (sitting, a pose, a game, a link, hiding)
 *   stunOff(act)          what a stun does to a rider: a chaos knock topples both, anything else is a hop off
 *   vSlot / vSpot         fliers of a rider's team fly in a V behind and above
 *   riderLead             where a rider's walking file starts: behind the tail of the Linh Thú ridden
 *   pickRide              which Linh Thú the "Cưỡi" button rides
 *
 * A heading h faces (cos h, −sin h) (nav.js steer).
 */

export const HOP_SEC = 0.45;  // getting on or off: one hop this long (s), ≤ 0.6
export const HOP_H = 0.55;    // the hop's top over the line from ground to seat (m)
/** A knocked-off mount (s from the knock): tips over by `tip`, lies there until `lie`, shrinks away by `gone`. */
export const TOPPLE = { tip: 0.3, lie: 0.95, gone: 1.3, roll: 1.35 };
/** Stuns that knock a rider off with their Linh Thú (the chaos events' hits); any other stun is a plain hop off. */
export const TOPPLE_ACTS = new Set(['banana_slip', 'panda_blown', 'ghost_zap', 'skunk_stunk']);

const clamp01 = u => (u < 0 ? 0 : u > 1 ? 1 : u);
const smooth = u => u * u * (3 - 2 * u);

/** × walking speed while riding (checked 1..2 at server start). */
export const rideMult = (data, id) => {
  const S = data.spirits, d = S.species[id];
  return (d && S.ride.byRarity[d.rarity]) || S.ride.byRarity[S.rarityOrder[0]];
};

/** Walkers go in one file on the footprints; fliers, swimmers, dragons and serpents fly the V. */
/**
 * How many of a team another player's screen draws. Mine is drawn whole; others' up to the quality cap
 * (`cap`), but a rider's team always up to `RIDER_TEAM`: the one ridden is already off the team and a
 * phone ('low': 1) would show a rider with nobody behind them.
 */
export const RIDER_TEAM = 3;
export const teamCap = (mine, count, cap, riding) => (mine ? count : Math.max(0, riding ? Math.max(cap, RIDER_TEAM) : cap));

export const isWalker = mv => mv === 'walk' || mv === 'waddle';

/**
 * One frame of a hop, u = 0..1 of HOP_SEC. `lift` = the share of the seat's height the rider is at (0 on the
 * ground, 1 seated), `up` = metres of arc over that, `scale` = the mount's size (it pops up under the
 * rider getting on, shrinks away under them getting off).
 */
export function hopFrame(kind, u) {
  u = clamp01(u);
  const up = Math.sin(Math.PI * u) * HOP_H;
  if (kind === 'on') {
    // 0.25 → 1.12 (overshoot at u 0.7) → 1
    const scale = u < 0.7 ? 0.25 + (1.12 - 0.25) * smooth(u / 0.7) : 1.12 - 0.12 * smooth((u - 0.7) / 0.3);
    return { lift: smooth(u), up, scale };
  }
  return { lift: 1 - smooth(u), up, scale: 1 - 0.9 * smooth(clamp01((u - 0.15) / 0.85)) };
}

/** A toppled mount, `t` seconds after the knock: `roll` (rad about its own forward), `scale`, `done`. */
export function toppleFrame(t) {
  if (t >= TOPPLE.gone) return { roll: TOPPLE.roll, scale: 0, done: true };
  // tips over with one small bounce, lies there, then shrinks into a puff
  let roll;
  if (t < TOPPLE.tip) roll = TOPPLE.roll * smooth(t / TOPPLE.tip);
  else {
    const b = (t - TOPPLE.tip) / 0.25;
    roll = TOPPLE.roll - (b < 1 ? Math.sin(Math.PI * b) * 0.18 : 0);
  }
  const scale = t < TOPPLE.lie ? 1 : 1 - smooth((t - TOPPLE.lie) / (TOPPLE.gone - TOPPLE.lie));
  return { roll, scale, done: false };
}

/**
 * Why the local rider gets off now, or null. `state` = { sitting (on a bench / seat), pose (an action holding a
 * posture: lying, sitting on the ground, dancing…), game (in a booth game's lobby or round), link (holding
 * hands, a piggyback, a train), hidden (disguised in hide and seek) }.
 */
export function offReason({ sitting = false, pose = false, game = false, link = false, hidden = false } = {}) {
  if (game) return 'game';
  if (link) return 'link';
  if (hidden) return 'hide';
  if (sitting) return 'sit';
  if (pose) return 'pose';
  return null;
}

/** What a stun (Player.stun's act) does to a rider: 'topple' (both fall over) or 'hop' (a plain hop off). */
export const stunOff = act => (TOPPLE_ACTS.has(act) ? 'topple' : 'hop');

/** The V of a rider's fliers (m): rows `back` apart behind the lead, `side` apart, `up` over their hover. */
export const V = { back: 1.4, side: 1.25, up: 1.1, rise: 0.35 };
/** Slot i (0-based) of the V behind an owner whose file starts `lead` metres back; `k` spreads it (team petSize). */
export function vSlot(i, lead = 0, k = 1) {
  const row = Math.floor(i / 2) + 1, side = i % 2 ? -1 : 1;
  return { back: lead + (row - 1) * V.back * k, side: side * (0.5 + row * 0.5) * V.side * k, up: V.up + (row - 1) * V.rise };
}
/** The world spot of a V slot behind an owner at (ox, oz) heading h; it faces the way the owner goes. */
export function vSpot(ox, oz, h, slot) {
  const fx = Math.cos(h), fz = -Math.sin(h), sx = Math.sin(h), sz = Math.cos(h); // forward, and square to it
  return { x: ox - fx * slot.back + sx * slot.side, z: oz - fz * slot.back + sz * slot.side, h };
}

/**
 * Where a rider's walking file starts behind them (m): past the tail of the Linh Thú they sit on. `seatX` = the
 * rider's place along the mount from its middle (+ forward), `len` = the mount's length, `gap` the usual
 * gap; never nearer than `min` (pet-train LEAD).
 */
export const riderLead = (seatX, len, gap, min) => Math.max(min, seatX + len / 2 + gap);

/**
 * The Linh Thú the "Cưỡi" button rides: one standing near me first (`near` = ids of mine in reach, nearest first),
 * else the last one ridden if still owned, else the team's first, else the first owned (in hatch order).
 * `owned` = { id: hatchedAt }, `team` = [id…]. null when none is owned.
 */
export function pickRide(owned, team, last, near) {
  const ids = Object.keys(owned || {});
  if (!ids.length) return null;
  const n = (near || []).find(id => ids.includes(id));
  if (n) return n;
  if (last && ids.includes(last)) return last;
  const t = (team || []).find(id => ids.includes(id));
  if (t) return t;
  return ids.sort((a, b) => (owned[a] || 0) - (owned[b] || 0))[0];
}

/**
 * Of the Linh Thú in reach (`cands` = [{ id, d }], d in m) the one "Cưỡi" mounts: the nearest. The one I just got off
 * (`lastOff`) is set down right at my feet, so it counts `bias` m further: standing by another, I ride that one. Null when none.
 */
export function nearestRide(cands, lastOff, bias) {
  let best = null, bd = Infinity;
  for (const c of cands || []) {
    const d = c.d + (c.id === lastOff ? bias : 0);
    if (d < bd) { best = c; bd = d; }
  }
  return best;
}

/** How many OTHER riders may leave an element trail at once on a graphics level (`Settings.qualityProfile().spirits`: low 1, medium 3, high 5). Mine is always drawn. */
export const trailBudget = spirits => Math.max(0, (spirits | 0) - 1);

/* ── Nét riêng theo dáng: one skill a way (game-data spirits.ride.ways / skills; the server checks the same) ── */
/** A Linh Thú's way of moving (species.<id>.way: walk / fly / dragon / serpent / swim; the shape's `mv`). */
export const wayOf = (data, id) => {
  const d = data.spirits.species[id], W = data.spirits.ride.ways;
  return d && W[d.way] ? d.way : 'walk';
};
/** The skill on the rider's button: 'dash' (walk), 'soar' (fly, dragon, serpent), 'splash' (swim). */
export const skillOf = (data, id) => data.spirits.ride.ways[wayOf(data, id)].skill;
/** May a rider of it cross water (the river, the lakes): fliers, dragons, serpents, swimmers. */
export const wadesOn = (data, id) => !!(id && data.spirits.ride.ways[wayOf(data, id)].water);
/** The skill's cooldown (s). */
export const skillSec = data => data.spirits.ride.skillSec;
/** Seconds left before the skill is ready again, from the press at `at` (ms; 0 = never), now `now` (ms). */
export const skillLeft = (data, at, now) => (at ? Math.max(0, skillSec(data) - (now - at) / 1000) : 0);

/**
 * × walking speed of a rider now: the rank's byRarity, × skills.dash.mult while dashing, × the way's waterMult in
 * water (a swimmer). The server's move-guard budget is the same product (server/src/spirit-ride.js speedMultOf).
 */
export function rideSpeed(data, id, { dashing = false, inWater = false } = {}) {
  const R = data.spirits.ride, w = R.ways[wayOf(data, id)];
  let m = rideMult(data, id);
  if (dashing) m *= R.skills.dash.mult;
  if (inWater && w.waterMult) m *= w.waterMult;
  return m;
}

/** Is (x, z) in water: a blocker tagged `water` (the river: world.playerObst rects), `pad` metres round it too. */
export function inWaterAt(obst, x, z, pad = 0) {
  for (const o of obst || []) {
    if (!o.water || !o.rect) continue;
    if (x > o.rect[0] - pad && x < o.rect[2] + pad && z > o.rect[1] - pad && z < o.rect[3] + pad) return true;
  }
  return false;
}

/**
 * Vút: how high (m) over its hover the mount is `t` s into the skill (skills.soar: up m over sec s). It climbs in
 * the first quarter (eased out), then glides back down (eased in-out); 0 before and after.
 */
export const SOAR_RISE = 0.25;
export function soarLift(t, up, sec) {
  if (!(t > 0) || t >= sec) return 0;
  const u = t / sec;
  if (u < SOAR_RISE) { const k = u / SOAR_RISE; return up * (1 - (1 - k) * (1 - k)); }
  return up * (1 - smooth((u - SOAR_RISE) / (1 - SOAR_RISE)));
}

/** Té nước: who gets wet, of `points` [{ x, z }], within `r` m of the splash at (x, z) (the splasher excluded by the caller). */
export const wetOf = (points, x, z, r) => points.filter(p => Math.hypot(p.x - x, p.z - z) <= r);

/** The button: shown while seated on a Linh Thú, ready when nothing holds the rider and the cooldown is over. */
export function skillButton(data, id, { phase = null, left = 0, held = false } = {}) {
  if (!id || phase !== 'ride') return null;
  const skill = skillOf(data, id);
  return { skill, ready: !held && left <= 0, left, frac: Math.min(1, left / skillSec(data)) };
}
