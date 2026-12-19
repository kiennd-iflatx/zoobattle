/**
 * Cà khịa on the screen, the pure part (no DOM, no THREE, no network): what the show does when, what the card's section says,
 * what a result notice holds, a history row, the bandage left. Tested in client/src/__tests__/ca-khia-rules.test.js.
 * Times are the server's ms (worldNow()); a fight is the server's view { id, at, lockAt, endAt, seed, x, z, sides, helpers, win }.
 */
import { scriptOf } from '@shared/ca-khia';

export const RUN_MS = 1500;        // the squads run in together this long from the start
export const CLOUD = [0.36, 0.62]; // the dust cloud from / to (share of the fight's length): it straddles the lock (the suspense)
export const AFTER_MS = 3200;      // the beaten ones lie dizzy this long after the end, then everyone goes home
export const LATE_MS = 900;        // a blow older than this (a hidden tab came back) is skipped, not played at once
export const DRAW_M = 32;          // a fight further than this from me is only on the map
export const HELP_SHOW_M = 14;     // the "Giúp" buttons show this near (caKhia.helpM: the server checks it)

/** The show's phase at server time `t`: wait (not begun) | run | blows | cloud | done (lying dizzy) | gone (over). */
export function phaseAt(f, t) {
  if (t < f.at) return 'wait';
  if (t >= f.endAt + AFTER_MS) return 'gone';
  if (t >= f.endAt) return 'done';
  if (t < f.at + RUN_MS) return 'run';
  const [a, b] = cloudOf(f);
  return t >= a && t < b ? 'cloud' : 'blows';
}
/** [from, to] server ms of the dust cloud of this fight. */
export function cloudOf(f) {
  const len = f.endAt - f.at;
  return [f.at + Math.round(len * CLOUD[0]), f.at + Math.round(len * CLOUD[1])];
}

/** The blows of `script` ([ms after at, side, hitter slot, hit slot, kind]) whose time came in (from, to] (server ms), not older than LATE_MS. */
export function dueBlows(f, script, from, to) {
  const out = [];
  for (const h of script || []) {
    const at = f.at + h[0];
    if (at > from && at <= to && to - at <= LATE_MS) out.push(h);
  }
  return out;
}

/**
 * The whole script of a fight, rebuilt as the server built it (shared/ca-khia scriptOf with its seed): the blows to the lock, and once
 * the winner is known the blows to the end. A screen that came in mid-fight (the room's `fights`) has no script of its own.
 */
export function scriptFor(data, f) {
  const sizes = [(f.sides[0].squad || []).length, (f.sides[1].squad || []).length];
  const head = scriptOf(data, f.seed, 0, f.lockAt - f.at, sizes);
  return f.win === null || f.win === undefined ? head : head.concat(scriptOf(data, f.seed, f.lockAt - f.at, f.endAt - f.at, sizes, f.win));
}

/** Where each side stands: the middle of the fight (the server puts it half way between the owners) and a point on each side of it,
 *  on the line between the owners (`from` side 0's owner, `to` side 1's), `gap` m out: the room the two squads face each other across. */
export const RING_GAP = 2.2;
export function standOf(f, from, to, gap = RING_GAP) {
  let dx = (to ? to.x : f.x + 1) - (from ? from.x : f.x - 1), dz = (to ? to.z : f.z) - (from ? from.z : f.z);
  const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  return { x: f.x, z: f.z, dx, dz, sides: [{ x: f.x - dx * gap, z: f.z - dz * gap }, { x: f.x + dx * gap, z: f.z + dz * gap }] };
}
/** The spot of the i-th of n beasts of a side: on a ring round the middle, its side's half (an arc about 1 m a beast, facing the other
 *  side across the room), a helper's beasts on a wider ring behind. */
const ARC_STEP = 0.45; // rad between two beasts of a row (≈ 1 m on the ring)
export function slotSpot(stand, side, i, n, back = 0) {
  const r = Math.hypot(stand.sides[side].x - stand.x, stand.sides[side].z - stand.z) + back * 1.1, away = side === 0 ? -1 : 1;
  const ang = Math.atan2(stand.dz * away, stand.dx * away) + away * (i - (n - 1) / 2) * ARC_STEP * (RING_GAP / Math.max(1, r)); // (slot i faces the other side's slot i)
  return { x: stand.x + Math.cos(ang) * r, z: stand.z + Math.sin(ang) * r };
}

/** The Cà khịa section of the Tương tác card, from the server's `look` answer (null: not asked yet). */
export function sectionOf(look) {
  if (!look) return { busy: true, can: false, lineKey: 'khia.asking', params: {} };
  if (!look.can) return { busy: false, can: false, line: look.reason || '', lineKey: look.reason ? null : 'khia.restToday', params: {} };
  return { busy: false, can: true, lineKey: look.left > 0 ? 'khia.leftToday' : 'khia.noneToday', params: { n: look.left } };
}

/** Minutes of bandage left (rounded up), 0 when none. */
export const bandLeftMin = (band, now) => (band > now ? Math.ceil((band - now) / 60000) : 0);

/** A history row { at, k, v, name, min } → { key, params, date } (the text is khia.h_<k>_<v>). */
export function historyRow(row) {
  return { key: `khia.h_${row.k}_${row.v}`, params: { name: row.name || '', min: row.min || 0 }, at: row.at };
}

/** Did I win the fight of this history row (k: startWin / targetWin / helpWin …)? */
export const historyWon = row => /Win$/.test(String((row && row.k) || ''));

/**
 * What a result notice holds (op 'result'): its title key and params, the history line, the bandage minutes, the revenge button.
 * `now` the server ms. revenge: null (none), or { agent, can, min } (can: no bandage left on me).
 */
export function noticeOf(r, now) {
  const min = bandLeftMin(r.band || 0, now);
  const title = r.role === 'target' ? { key: 'khia.teasedYou', params: { name: r.by || '' } } : { key: r.won ? 'khia.win' : 'khia.loss', params: {} };
  return {
    title, won: !!r.won, line: r.line ? historyRow(r.line) : null, min,
    revenge: r.role === 'target' && r.revenge != null ? { agent: r.revenge, can: min === 0, min } : null,
    titleUp: r.titleUp || null,
  };
}

/** The title shown over a head: { key, tierKey, tier } or null. */
export function titleLabel(title) {
  if (!title || !title.id) return null;
  return { key: `khia.title_${title.id}`, tierKey: `khia.tier_${Math.max(1, Math.min(3, title.tier | 0))}`, tier: Math.max(1, Math.min(3, title.tier | 0)) };
}

/** The 8 titles for the picker: every title of game-data caKhia.titles with what I have of it (op 'me'). */
export function titleRows(K, me) {
  const have = new Map(((me && me.titles) || []).map(x => [x.id, x]));
  const counts = (me && me.counts) || {};
  return Object.entries(K.titles || {}).map(([id, d]) => {
    const got = have.get(id), n = counts[d.counts] || 0, tier = got ? got.tier : 0, need = d.tiers[Math.min(tier, d.tiers.length - 1)];
    return { id, tier, n, need, max: tier >= d.tiers.length, chosen: !!(me && me.title === id) };
  });
}

/**
 * The bandage of a home's Linh Thú: in my home mine (op 'me'), in a visited one its owner's (op 'home'); null elsewhere or not known.
 * { key, band (server ms), mine, on: band > now } — `on` turns off by itself when the time comes (a poof then).
 */
export function homeBandOf(where, me, home, now) {
  if (where === 'home' && me) return { key: 'me', band: me.band || 0, mine: true, on: (me.band || 0) > now };
  if (where === 'visit' && home) return { key: `h:${home.owner}`, band: home.band || 0, mine: false, on: (home.band || 0) > now };
  return null;
}

/** The live fights as the map's marks: [{ id, x, z }]. */
export const mapMarks = fights => [...fights.values()].filter(f => !f.over).map(f => ({ id: f.id, x: f.x, z: f.z }));
