/** Picking a thing by where the finger is on the screen (pure): its box projected to a rectangle, a pad round it, the nearest to the camera wins. */

/** The screen rectangle (px) of a 3D box: `project(x, y, z)` → `{x, y, ok}` (ok false: behind the camera). Null when no corner is in front. */
export function boxRect(min, max, project) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, seen = 0;
  for (let i = 0; i < 8; i++) {
    const p = project(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z);
    if (!p.ok) continue;
    seen++;
    if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
  }
  return seen ? { x0, y0, x1, y1 } : null;
}

/**
 * `items`: `[{ id, rect, dist, hit }]` (`hit`: how far along the camera ray through the tap its meshes were struck, null/absent when not).
 * One that the ray strikes wins, the nearest of them (its body is under the finger). Else the ids whose rectangle (grown by `pad` px) holds (px, py):
 * the one whose rectangle's middle lies nearest the finger (a box overlaps its neighbour's; the finger is on the one it centres on), then the nearer to the camera. Else null.
 */
export function pickByRect(items, px, py, pad = 12) {
  let struck = null, best = null, bd = Infinity;
  for (const it of items) {
    if (it.hit != null && (!struck || it.hit < struck.hit)) struck = it;
    const r = it.rect;
    if (!r || px < r.x0 - pad || px > r.x1 + pad || py < r.y0 - pad || py > r.y1 + pad) continue;
    const d = Math.hypot((r.x0 + r.x1) / 2 - px, (r.y0 + r.y1) / 2 - py);
    if (!best || d < bd - 1e-6 || (Math.abs(d - bd) <= 1e-6 && it.dist < best.dist)) { best = it; bd = d; }
  }
  const won = struck || best;
  return won ? won.id : null;
}
