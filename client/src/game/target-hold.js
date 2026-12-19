/**
 * The target a Space prompt names (the nearest animal or player): it must not flip every frame as two things
 * walk about at about the same distance. The held target stays until it leaves the range, or another one is
 * clearly nearer (by `margin` metres) after the held one was held for `holdMs`. Pure: `st` is the caller's
 * { key, since } (changed in place), `cands` = [{ key, d }] in range, nearest first.
 * @returns {*} the key to name, or null when nothing is in range
 */
export const HOLD = { margin: 0.7, holdMs: 1000 };

export function holdTarget(st, cands, now, { margin, holdMs } = HOLD) {
  if (!cands.length) { st.key = null; return null; }
  const cur = st.key == null ? null : cands.find(c => c.key === st.key);
  const best = cands[0];
  if (!cur) { st.key = best.key; st.since = now; return st.key; }
  if (best.key !== cur.key && cur.d - best.d >= margin && now - st.since >= holdMs) { st.key = best.key; st.since = now; }
  return st.key;
}
