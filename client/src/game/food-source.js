/**
 * Where a food comes from at home, from game data only (no DOM; client test food-source.test.js): a crop plot of the yard
 * (homestead.crops: a bed, a field, a tree), a hen's / cow's produce (linhPen.produce) or only the Sở Thú stall (plaza.stall.items).
 * The quick-food button with nothing to throw walks to that place (homequest/go.js, hook home.food).
 */
import gameData from '@shared/game-data';

/** @returns {{ type: 'crop', kinds: string[] } | { type: 'produce', kind: string } | { type: 'stall' } | null} */
export function foodSource(item, gd = gameData) {
  const crops = gd.homestead.crops, kinds = Object.keys(crops).filter(k => crops[k] && crops[k].items && Object.values(crops[k].items).includes(item));
  if (kinds.length) return { type: 'crop', kinds };
  const kind = Object.keys(gd.linhPen.produce).find(k => gd.linhPen.produce[k].item === item);
  if (kind) return { type: 'produce', kind };
  const stall = gd.plaza && gd.plaza.stall;
  return stall && stall.items.includes(item) ? { type: 'stall' } : null;
}

/** The point of a plot's rect [x1, z1, x2, z2] nearest to `from` (the edge: a plot is picked from beside it, and a tree's trunk is solid). */
export const edgeOf = (rect, from) => ({ x: Math.min(rect[2], Math.max(rect[0], from.x)), z: Math.min(rect[3], Math.max(rect[1], from.z)) });

/**
 * Which plot to go to for `item`: the nearest with something ripe (a plant whose `until` has passed), else how long until the first
 * one is. @param plots crops.js plots ({ item, rect, refs: [{ until }] }) @returns {{ plot } | { wait: ms } | null} null: no such plot
 */
export function cropPlot(plots, item, now, from) {
  const mine = plots.filter(p => p.item === item);
  if (!mine.length) return null;
  const dist = p => { const e = edgeOf(p.rect, from); return Math.hypot(e.x - from.x, e.z - from.z); };
  const ripe = mine.filter(p => p.refs.some(r => r.until <= now)).sort((a, b) => dist(a) - dist(b));
  if (ripe.length) return { plot: ripe[0] };
  return { wait: Math.min(...mine.flatMap(p => p.refs.map(r => r.until - now))) };
}
