/**
 * Racers on the open minimap (RACE_TICK carries a coarse x, z for each runner). Pure and allocation-free after the
 * first fill: the arrays are reused, `n` says how many are live. A tick from an old server has no x, z: no dots.
 */
export function makeDots() { return { n: 0, id: [], x: [], z: [], rank: [] }; }

export function clearDots(d) { d.n = 0; }

/** Take the runners of `tick` (those with a spot, not done, not gone). */
export function fillDots(d, tick) {
  d.n = 0;
  const rs = tick && tick.racers;
  if (!Array.isArray(rs)) return d;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    if (!r || r.done || r.status === 'left' || !Number.isFinite(r.x) || !Number.isFinite(r.z)) continue;
    const n = d.n++;
    d.id[n] = r.id; d.x[n] = r.x; d.z[n] = r.z; d.rank[n] = r.rank | 0;
  }
  return d;
}
