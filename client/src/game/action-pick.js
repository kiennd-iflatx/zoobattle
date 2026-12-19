/**
 * The ONE rule of the action button (Space; the round hand button). Pure (unit tested in __tests__/action-pick.test.js);
 * game/player.js context() gathers what is in reach and asks here.
 *
 * Every candidate is { id, dist (m), bias?, priority?, urgent?, self?, ... } and sits in a tier:
 *   0  urgent   a room event's own action (catch the monkey): beats everything while it lasts
 *   1  near     a thing she stands by (pick up, pat, ride, sit, enter, talk, a stall, a crop…): the NEAREST wins.
 *               `bias` (m) makes one kind count as further than it is (a gate, "Vào nhà…", gives way to anything else)
 *   2  self     a state action of her own (Xuống, Đứng dậy): only when nothing else is in reach
 * Ties (same distance) fall to the higher `priority`, then to the id, so the answer never depends on list order.
 * Hysteresis: the one offered last keeps the button unless a rival in the same tier is nearer by more than HYST_M, so the
 * label never flickers between two targets while she shuffles about.
 */
export const HYST_M = 0.4;

export const tierOf = c => (c.urgent ? 0 : c.self ? 2 : 1);
const score = c => c.dist + (c.bias || 0);
const cmp = (x, y) => {
  const tx = tierOf(x), ty = tierOf(y);
  if (tx !== ty) return tx - ty;
  if (tx === 1 && score(x) !== score(y)) return score(x) - score(y);
  if ((y.priority || 0) !== (x.priority || 0)) return (y.priority || 0) - (x.priority || 0);
  return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
};

/** The candidate that gets the button, or null. `prevId`: the id that had it last time. */
export function pickAction(cands, prevId = null, hyst = HYST_M) {
  let best = null;
  for (const c of cands) if (!best || cmp(c, best) < 0) best = c;
  if (!best || prevId == null || best.id === prevId || tierOf(best) !== 1) return best;
  const prev = cands.find(c => c.id === prevId);
  return prev && tierOf(prev) === 1 && score(prev) <= score(best) + hyst ? prev : best;
}

let last = null;
/** pickAction with the memory of the last winner (the local player's button; one per frame). */
export function chooseAction(cands) {
  const w = pickAction(cands, last);
  last = w ? w.id : null;
  return w;
}
/** Forget the last winner (a new room). */
export function resetPick() { last = null; }
/** The id that holds the button now (for a point's own choice among its kind: the old one keeps it a little). */
export const heldId = () => last;
