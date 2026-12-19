/**
 * How a player of Đấu Linh Thú moves on (game-data duel.grades, duel.insure): both pure.
 *   gradeOf(data, wins)            the skill grade of a player with so many won rank hunts: only goes up (wins only grow); the top one gains a star every `star` wins
 *   wowPrize(data, seen, f)        the first-time wow moment a beast carried home brings (duel.wow): which one to show, which ones are now spent
 *   insurePick(data, has, dry, rnd) the Linh Thú a win surely brings once `insure.wins` wins have passed with none new (still the rarity odds of the ones not owned), else null
 */
import type { DuelData } from './types.ts';

export interface Grade { id: string; /** the index in the list */ at: number; /** stars of the top grade (0: below it, or just reached when the data says so) */ stars: number; /** the wins that bring the next grade or star */ next: number }
interface Species { [id: string]: { rarity: string } }
export interface Rules { duel: DuelData; spirits: { species: Species; rarities: Record<string, { weight: number }> } }

export function gradeOf(data: { duel: DuelData }, wins: number): Grade {
  const G = data.duel.grades, n = Math.max(0, Math.floor(wins) || 0);
  let at = 0;
  G.list.forEach((g, i) => { if (n >= g.wins) at = i; });
  const top = at === G.list.length - 1, stars = top ? 1 + Math.floor((n - G.list[at].wins) / G.star) : 0;
  return { id: G.list[at].id, at, stars, next: top ? G.list[at].wins + stars * G.star : G.list[at + 1].wins };
}

/** @param has whether the player owns a Linh Thú; @param dry the wins since the last new one */
export function insurePick(data: Rules, has: (id: string) => boolean, dry: number, rnd: () => number): string | null {
  const need = data.duel.insure.wins;
  if (!(need > 0) || dry < need) return null;
  const lacking = Object.keys(data.spirits.species).filter(id => !has(id));
  if (!lacking.length) return null;
  const weight = (id: string) => (data.spirits.rarities[data.spirits.species[id].rarity] || { weight: 1 }).weight;
  let at = rnd() * lacking.reduce((s, id) => s + weight(id), 0);
  for (const id of lacking) { at -= weight(id); if (at < 0) return id; }
  return lacking[lacking.length - 1];
}

/**
 * A beast was carried home: `f` says what it was (a Linh Thú, new to the player, its stars now, its rarity). Every wow it qualifies for and the
 * player has not seen is `mark`ed (spent for good), the first of them in the data's order is `show`n; none: show null. `seen`: the player's rating.wow.
 */
export function wowPrize(data: { duel: DuelData }, seen: Record<string, number>, f: { spirit: boolean; fresh: boolean; stars: number; rarity: string }): { show: string | null; mark: string[] } {
  const on: Record<string, boolean> = { legend: f.spirit && f.fresh && f.rarity === 'legendary', star3: f.spirit && f.stars === 3, star2: f.spirit && f.stars === 2, caught: f.spirit && f.fresh };
  const mark = data.duel.wow.list.filter(id => on[id] && !seen[id]);
  return { show: mark[0] || null, mark };
}

export function checkProgress(data: Rules): string[] {
  const D = data.duel, bad: string[] = [], G = D.grades;
  if (!G || !Array.isArray(G.list) || G.list.length < 2 || G.list[0].wins !== 0 || G.list.some((g, i) => i && !(g.wins > G.list[i - 1].wins))) bad.push('duel.grades.list: at least two, from 0 wins, rising');
  if (!G || !(G.star >= 1)) bad.push('duel.grades.star: wins a star');
  if (!D.insure || !(D.insure.wins >= 0) || D.insure.wins !== Math.floor(D.insure.wins)) bad.push('duel.insure.wins: a whole number (0: off)');
  const W = D.wow, C = D.signing, R = D.replay, ids = ['caught', 'star2', 'star3', 'summon', 'boss', 'legend'];
  if (!W || ids.some(id => !W.list.includes(id)) || W.list.length !== ids.length) bad.push('duel.wow.list: the six wow ids, once each');
  else if (ids.some(id => !(W.ms[id] >= 2500 && W.ms[id] <= 4000))) bad.push('duel.wow.ms: 2500..4000 each');
  if (!C || !(C.beats >= 1) || !(C.beatMs > 0) || !Array.isArray(C.scale) || C.scale.length < 3 || C.scale.some((f, i) => !(f > 0) || (i && f <= C.scale[i - 1]))) bad.push('duel.signing: beats, beatMs, a rising scale of at least 3 notes');
  else if (!(C.chordAt >= 1) || !Array.isArray(C.chord) || C.chord.some(k => !(k >= 0 && k < C.scale.length))) bad.push('duel.signing.chord: steps of the scale');
  if (!R || !(R.behind >= 1) || !(R.slow > 0 && R.slow <= 1) || !(R.rush >= 1) || !(R.ms >= 1000 && R.ms <= 4000)) bad.push('duel.replay: behind >= 1, slow in (0, 1], ms 1000..4000');
  return bad;
}
