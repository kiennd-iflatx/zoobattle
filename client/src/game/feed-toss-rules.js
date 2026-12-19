/**
 * Ném đồ ăn — the pure part (no three.js, no DOM; test client/src/__tests__/feed-toss-rules.test.js).
 * A throw is a feed from a distance: the server pays it exactly like "Cho ăn" (profile.feed), so nothing here
 * touches money. Numbers: game-data feedPlay.toss (range, flySec, bonk, squabble) and ranges.interact.
 *
 *   aim      which animal a tap throws at (auto-aim) and which one a drag points to
 *   flight   the arc and its length
 *   landing  hit or miss (the target is held still while the food flies, so a miss means it was taken away)
 *   outcome  the funny reaction: catch | bonk | squabble | spit | refuse | ground
 */

/** Distance (m) from (x, z) to a pen space { x1, z1, x2, z2 } (0 inside). */
export function penDist(sp, x, z) {
  if (!sp || !(sp.x2 > sp.x1)) return Infinity;
  const dx = Math.max(sp.x1 - x, 0, x - sp.x2), dz = Math.max(sp.z1 - z, 0, z - sp.z2);
  return Math.hypot(dx, dz);
}

/**
 * Can this animal be thrown at from `me` {x, z, heading}? c = { x, z, penD } (penD = me to its pen).
 * Same reach as feeding by hand (ranges.interact from the pen, the server's rule) and within the throw's range.
 */
export const reachable = (c, me, T, interact) => c.penD <= interact && Math.hypot(c.x - me.x, c.z - me.z) <= T.range;

/**
 * The food the Ném button shows and throws for one animal. `bag` = [[item, count]] in the order picked, `likes(item)` =
 * the species loves it, `wished` = the food it is asking for now (or null), `fallback` = a food to show with nothing.
 * The wished food first when she has it; else the food she picked last that it likes; else (count 0) the wished food or
 * the fallback, so the picture is what to go and pick. `count` is how many of THAT food she has, `asking` = it is the wish.
 */
export function chooseFood({ bag, likes, wished, fallback }) {
  const n = id => (bag.find(([k]) => k === id) || [0, 0])[1];
  if (wished && n(wished) > 0) return { item: wished, count: n(wished), asking: true };
  const have = bag.filter(([k]) => likes(k));
  if (have.length) { const item = have[have.length - 1][0]; return { item, count: n(item), asking: false }; }
  return { item: wished || fallback, count: 0, asking: false };
}

/**
 * Auto-aim score of a candidate (higher = picked first). c = { x, z, wish, has }: `wish` = it asks for a food she has,
 * `has` = she has a food it likes. Order: one asking for what she has, one she has a food for, then the one in front of
 * me, then the nearest.
 */
export function aimScore(c, me) {
  const dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz) || 0.001;
  // heading convention of the game: facing +x at 0, atan2(-dz, dx)
  const front = Math.cos(Math.atan2(-dz, dx) - (me.heading || 0));
  return (c.wish ? 200 : 0) + (c.has ? 100 : 0) + front * 6 - d * 0.8;
}

/** The auto-aim target among `list` (each { x, z, penD, wish }) or null. */
export function pickTarget(list, me, T, interact) {
  let best = null, bs = -Infinity;
  for (const c of list) {
    if (!reachable(c, me, T, interact)) continue;
    const s = aimScore(c, me);
    if (s > bs) { bs = s; best = c; }
  }
  return best;
}

/**
 * The candidate a drag points to: on screen, from `origin` {sx, sy} (me) along the drag (dx, dy, screen px),
 * the one whose bearing is closest, within `maxDeg`; a tie goes to the nearer. null = nothing that way.
 */
export function pickByDirection(list, origin, dx, dy, maxDeg = 50) {
  const dl = Math.hypot(dx, dy);
  if (dl < 1) return null;
  let best = null, bs = Infinity;
  for (const c of list) {
    const vx = c.sx - origin.sx, vy = c.sy - origin.sy, vl = Math.hypot(vx, vy);
    if (vl < 1) continue;
    const cos = (vx * dx + vy * dy) / (vl * dl);
    const deg = Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
    if (deg > maxDeg) continue;
    const s = deg + vl * 0.02;
    if (s < bs) { bs = s; best = c; }
  }
  return best;
}

/** The candidate nearest a screen point (the mouse while R is held), within `px`; null = none. */
export function pickNearPointer(list, x, y, px = 90) {
  let best = null, bd = px;
  for (const c of list) {
    const d = Math.hypot(c.sx - x, c.sy - y);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/** Flight time (s) for a throw of `d` metres: flySec[0] close, flySec[1] at full range. */
export function flySec(d, T) {
  const k = Math.max(0, Math.min(1, d / T.range));
  return T.flySec[0] + (T.flySec[1] - T.flySec[0]) * k;
}

/** The arc's peak height (m) over the straight line for a throw of `d` metres: a lob, higher when further. */
export const arcHeight = d => 1 + d * 0.2;

/** A point on the arc at k (0..1) from a {x, y, z} to b {x, y, z}. */
export function arcPoint(a, b, k, h) {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k + 4 * h * k * (1 - k), z: a.z + (b.z - a.z) * k };
}

/** Hit when the target's mouth is still within `catchM` (+ its size) of the landing spot. */
export function judgeLanding(land, target, catchM = 1.1) {
  const d = Math.hypot(land.x - target.x, land.z - target.z);
  return d <= catchM + (target.r || 0) ? 'hit' : 'miss';
}

/**
 * The reaction once the food arrives. f = { hit, refused, favorite, wish, neighbour, run }; rand 0..1.
 *   refuse    the server said no (it ate a moment ago, or the throw was not allowed): it turns its back, the food bounces off
 *   ground    a miss: the food thuds down and it trots over
 *   spit      not a food it likes: it chews and spits it out (pays like a plain feed by hand)
 *   run       a liked food thrown to a far animal (f.run): it lands on the ground and the animal runs over and eats it
 *   catch     snapped out of the air (always for a wish: the dance follows)
 *   bonk      it lands on its head first, then it catches the rebound
 *   squabble  a pen-mate jumps in for it, the target wins
 */
export function pickOutcome(f, rand, T) {
  if (f.refused) return 'refuse';
  if (!f.hit) return 'ground';
  if (!f.favorite) return 'spit';
  if (f.run) return 'run';
  if (f.wish) return 'catch';
  const r = rand();
  if (r < T.bonk) return 'bonk';
  if (f.neighbour && r < T.bonk + T.squabble) return 'squabble';
  return 'catch';
}

/** How long each reaction takes (s) before the animal walks on: ≤ 1.5 s (art-style effects budget), the run to the food 2.4 s. */
export const OUTCOME_SEC = { catch: 0.6, bonk: 1.1, squabble: 1.3, run: 2.4, spit: 1.2, refuse: 1, ground: 1.1 };
