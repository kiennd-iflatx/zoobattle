/**
 * Cà khịa (a squad brawl in Sở Thú): the pure rules both sides read. A person (or a bot) taps another; their squads of Linh Thú
 * (the ones that walk beside them: server/src/plaza/squad.js) brawl for 15–30 s. The server decides everything here: how strong a
 * squad is, the seeded luck, the helpers, who wins, the bandage minutes, the pay with its caps, what counts for the titles, the
 * script the screens act out. Numbers: game-data caKhia + rewards.khia. Rules: docs/nana/luat-choi.md "Cà khịa".
 */
import { beastCard, worthOfCard } from './duel/cards.ts';

type G = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/* ── Dice ──────────────────────────────────────────────── */
/** A seeded dice (mulberry32): the same seed rolls the same on every machine. */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── How strong ────────────────────────────────────────── */
export interface Beast { id: string; s?: number }

/** One beast's power: the duel's one-number worth of its card at its stars (duel.card.atkWorth), 0 for an unknown one. */
export function beastPower(data: G, b: Beast): number {
  const c = b && typeof b.id === 'string' ? beastCard(data as never, b.id, b.s || 1) : null;
  return c ? Math.max(0, worthOfCard(data as never, c)) : 0;
}

/** A squad's power (the beasts that walk beside a person): the sum of its beasts. An empty squad is 0 (it cannot brawl). */
export const squadPower = (data: G, squad: Beast[] | null | undefined): number => (squad || []).reduce((n, b) => n + beastPower(data, b), 0);

/** The squad row Sở Thú sends ({ id, s, sq? }) as a list of beasts. */
export const squadOfRow = (row: { id?: string; s?: number; sq?: Beast[] } | null | undefined): Beast[] => (row && row.id ? [{ id: row.id, s: row.s || 1 }, ...(row.sq || [])] : []);

/** 'even' when mine / theirs lies in caKhia.even, 'strong' when clearly stronger, 'weak' when clearly weaker. */
export function edgeOf(data: G, mine: number, theirs: number): 'even' | 'strong' | 'weak' {
  const [lo, hi] = data.caKhia.even, r = theirs > 0 ? mine / theirs : Infinity;
  return r > hi ? 'strong' : r < lo ? 'weak' : 'even';
}

/* ── The fight ─────────────────────────────────────────── */
export interface Plan {
  /** the seed of the luck and of the script */
  seed: number;
  /** length of the fight (ms), 15–30 s: the closer the squads, the longer */
  ms: number;
  /** when the result is locked (ms after the start): helpers come only before */
  lockMs: number;
  /** each side's luck factor, 1 ± caKhia.luck */
  luck: [number, number];
}

/** The fight's plan at the start (from the two squads' powers and a seed). */
export function planOf(data: G, seed: number, a: number, b: number): Plan {
  const K = data.caKhia, r = dice(seed), close = Math.max(a, b) > 0 ? Math.min(a, b) / Math.max(a, b) : 0;
  const luck: [number, number] = [1 + K.luck * (2 * r() - 1), 1 + K.luck * (2 * r() - 1)];
  const sec = K.fightSec[0] + (K.fightSec[1] - K.fightSec[0]) * clamp(0.6 * close + 0.4 * r(), 0, 1);
  const ms = Math.round(sec * 1000);
  return { seed, ms, lockMs: Math.round(ms * K.helpOpen), luck };
}

/**
 * Who wins, at the lock: each side's squad × its luck + what its helpers bring (caKhia.helpShare of each helper's own squad).
 * @param help [sum of side 0's helpers' squads, sum of side 1's]
 * @returns win: the winning side (0 the starter, 1 the target; a tie goes to the target), power: each side's total, r: loser / winner (0..1)
 */
export function outcomeOf(data: G, plan: Plan, a: number, b: number, help: [number, number] = [0, 0]): { win: 0 | 1; power: [number, number]; r: number } {
  const S = data.caKhia.helpShare, power: [number, number] = [a * plan.luck[0] + S * help[0], b * plan.luck[1] + S * help[1]];
  const win: 0 | 1 = power[0] > power[1] ? 0 : 1, hi = power[win], lo = power[1 - win];
  return { win, power, r: hi > 0 ? clamp(lo / hi, 0, 1) : 1 };
}

/* ── The bandage (minutes; only a picture and a shield) ── */
/**
 * Minutes of bandage for the loser. A target who loses (the "meek" one): meekBase + meekSpan × (1 − r), clamped. The starter who
 * loses: starterBase × (close | middle | crushed) × (strongerMult when it was the stronger squad before the fight) × lossStep^n,
 * n = its losses today before this one (at most lossMax), clamped. r = the loser's power / the winner's at the lock.
 */
export function bandageMin(data: G, role: 'start' | 'target', r: number, { stronger = false, lostToday = 0 }: { stronger?: boolean; lostToday?: number } = {}): number {
  const B = data.caKhia.bandage;
  if (role === 'target') return clamp(B.meekBase + B.meekSpan * (1 - clamp(r, 0, 1)), B.meek[0], B.meek[1]);
  const how = r >= B.close ? B.closeMult : r < B.crush ? B.crushMult : 1;
  const m = B.starterBase * how * (stronger ? B.strongerMult : 1) * Math.pow(B.lossStep, clamp(lostToday, 0, B.lossMax));
  return clamp(m, B.starter[0], B.starter[1]);
}

/* ── The pay (rewards.khia) ────────────────────────────── */
export interface Pay { coins: number; xp: number }
/**
 * What a fighter is paid before the day's caps: a win by how the squads stood before the fight (even / clearly stronger / clearly
 * weaker), a loss the small comfort; × botMult when the other side is a bot. A helper: the side helped won (rescue: it was clearly
 * the weaker one) or lost.
 */
export function payOf(R: G, role: 'start' | 'target' | 'help', { won, edge, bot }: { won: boolean; edge: 'even' | 'strong' | 'weak'; bot: boolean }): Pay {
  const K = R.khia, base = role === 'help' ? (won ? (edge === 'weak' ? K.help.rescue : K.help.win) : K.help.loss) : won ? K.win[edge] : K.loss;
  const m = bot ? K.botMult : 1;
  return { coins: Math.round(base.coins * m), xp: Math.round(base.xp * m) };
}

/** The coins of a pay under the day's cap: what fits under rewards.khia.dayCap whole, what is over at the soft daily floor. */
export function capCoins(R: G, coins: number, gotToday: number): number {
  if (!(coins > 0)) return 0;
  const room = Math.max(0, R.khia.dayCap - Math.max(0, gotToday)), whole = Math.min(coins, room);
  return whole + (coins > whole ? Math.max(1, Math.round((coins - whole) * R.softDaily.floor)) : 0);
}

/* ── Titles ────────────────────────────────────────────── */
/** What one person counts from one fight (the titles' counters: caKhia.titles.<id>.counts). */
export interface Did { role: 'start' | 'target' | 'help'; won: boolean; stronger?: boolean; rescue?: boolean; helpers?: number }
export function countsOf(data: G, d: Did): string[] {
  const out: string[] = [];
  if (d.role === 'help') { out.push('help'); if (d.won && d.rescue) out.push('rescue'); return out; }
  if (d.role === 'start') { out.push('start'); if (d.won) out.push('startWin'); else if (d.stronger) out.push('cockyLoss'); }
  if (!d.won) { out.push('loss'); if (d.role === 'target') out.push('targetLoss'); }
  if (d.won && (d.helpers || 0) >= data.caKhia.gangMin) out.push('gangWin');
  return out;
}

/** The titles earned from these counters: [{ id, tier (1..3), n }], highest tier first. */
export function titlesOf(data: G, counts: Record<string, number>): Array<{ id: string; tier: number; n: number }> {
  const out: Array<{ id: string; tier: number; n: number }> = [];
  for (const [id, t] of Object.entries(data.caKhia.titles as Record<string, { counts: string; tiers: number[] }>)) {
    const n = (counts && counts[t.counts]) || 0, tier = t.tiers.filter(x => n >= x).length;
    if (tier > 0) out.push({ id, tier, n });
  }
  return out.sort((a, b) => b.tier - a.tier);
}

/** The title shown over a person's head: the chosen one when it is earned, else the highest earned, else null. */
export function shownTitle(data: G, counts: Record<string, number>, chosen: string | null | undefined): { id: string; tier: number } | null {
  const all = titlesOf(data, counts), pick = (chosen && all.find(t => t.id === chosen)) || all[0];
  return pick ? { id: pick.id, tier: pick.tier } : null;
}

/* ── The script (what the screens act out) ─────────────── */
/** One blow: [ms after the start, side hitting (0 | 1), beast slot of the hitter, beast slot hit, kind 0 hit | 1 big | 2 fly (knocked away)]. */
export type Hit = [number, 0 | 1, number, number, 0 | 1 | 2];
/**
 * The blows between `from` and `to` ms (seeded): before the lock both sides alike; after it (`win` given) the loser takes most of
 * them, and the winner's last blows knock each beast of the loser away (kind 2) in caKhia.script.flyMs before the end.
 * @param sizes how many beasts each side has (≥ 1)
 */
export function scriptOf(data: G, seed: number, from: number, to: number, sizes: [number, number], win: 0 | 1 | null = null): Hit[] {
  const S = data.caKhia.script, r = dice(seed ^ (from * 2654435761)), out: Hit[] = [];
  const n = [Math.max(1, sizes[0]), Math.max(1, sizes[1])], flyAt = win === null ? Infinity : to - S.flyMs;
  for (let t = from + Math.round(S.hitSec[0] * 1000 * r()); t < Math.min(to, flyAt); t += Math.round(1000 * (S.hitSec[0] + (S.hitSec[1] - S.hitSec[0]) * r()))) {
    const side: 0 | 1 = win === null ? (r() < 0.5 ? 0 : 1) : r() < 0.75 ? win : ((1 - win) as 0 | 1);
    out.push([t, side, Math.floor(r() * n[side]), Math.floor(r() * n[1 - side]), r() < 0.2 ? 1 : 0]);
  }
  if (win !== null) {
    const lose = 1 - win, step = Math.floor(S.flyMs / (n[lose] + 1));
    for (let i = 0; i < n[lose]; i++) out.push([Math.max(from, flyAt) + step * i, win, i % n[win], i, 2]);
  }
  return out;
}

/* ── The startup check ─────────────────────────────────── */
/** What is wrong with game-data caKhia and rewards.khia (empty when usable). */
export function checkKhia(data: G): string[] {
  const K = data.caKhia, bad: string[] = [];
  if (!K) return ['caKhia: missing'];
  const pos = (v: unknown) => typeof v === 'number' && v > 0, whole = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
  const span = (v: unknown, lo: number, hi: number) => Array.isArray(v) && v.length === 2 && v[0] >= lo && v[1] >= v[0] && v[1] <= hi;
  if (typeof K.open !== 'boolean') bad.push('caKhia.open: true | false');
  for (const k of ['startM', 'helpM']) if (!pos(K[k])) bad.push(`caKhia.${k}: metres > 0`);
  if (!span(K.even, 0.01, 100) || !(K.even[0] < 1 && K.even[1] > 1)) bad.push('caKhia.even: [lo < 1, hi > 1]');
  if (!(K.luck >= 0 && K.luck < 0.5)) bad.push('caKhia.luck: 0..0.5');
  if (!span(K.fightSec, 5, 120)) bad.push('caKhia.fightSec: [lo, hi] seconds 5..120');
  if (!(K.helpOpen > 0 && K.helpOpen < 1) || !(K.helpShare >= 0 && K.helpShare <= 2)) bad.push('caKhia.helpOpen: 0..1, helpShare: 0..2');
  for (const k of ['targetPerDay', 'countPerDay', 'countHelpPerDay', 'pairCountPerDay', 'historyMax', 'gangMin']) if (!whole(K[k], 1, 1000)) bad.push(`caKhia.${k}: a whole number ≥ 1`);
  const B = K.bandage || {};
  if (!span(B.meek, 0, 600) || !span(B.starter, 0, 600) || !(B.meekBase >= 0 && B.meekSpan >= 0 && B.starterBase > 0)) bad.push('caKhia.bandage: meek / starter [lo, hi] minutes, meekBase, meekSpan, starterBase');
  if (!(B.crush > 0 && B.crush < B.close && B.close <= 1) || !(B.lossStep >= 1) || !whole(B.lossMax, 0, 20)) bad.push('caKhia.bandage: 0 < crush < close ≤ 1, lossStep ≥ 1, lossMax 0..20');
  const T = K.bots || {};
  if (typeof T.on !== 'boolean') bad.push('caKhia.bots.on: true | false');
  for (const k of ['restMin', 'everySec', 'reachM', 'helpM', 'walkM', 'walkSec']) if (!pos(T[k])) bad.push(`caKhia.bots.${k}: > 0`);
  if (!(T.grudgeMin >= 0)) bad.push('caKhia.bots.grudgeMin: minutes ≥ 0 (0: a beaten bot forgets)');
  const Wt = T.watch || {};
  if (!pos(Wt.m) || !pos(Wt.r) || !whole(Wt.max, 0, 12) || !(Wt.chance >= 0 && Wt.chance <= 1)) bad.push('caKhia.bots.watch: { m > 0, r > 0, max 0..12, chance 0..1 }');
  const Rg = T.ring || {};
  if (!pos(Rg.from) || !pos(Rg.to) || !(Rg.to >= Rg.from) || !pos(Rg.everySec)) bad.push('caKhia.bots.ring: { 0 < from <= to, everySec > 0 }');
  if (!whole(T.maxFights, 1, 50) || !whole(T.maxBotFights, 0, T.maxFights) || !whole(T.personPerHour, 0, 60) || !whole(T.helpMax, 0, 20)) bad.push('caKhia.bots: maxFights 1..50, maxBotFights ≤ maxFights, personPerHour, helpMax');
  for (const k of ['preferBots', 'helpChance']) if (!(T[k] >= 0 && T[k] <= 1)) bad.push(`caKhia.bots.${k}: 0..1`);
  const KINDS = ['start', 'startWin', 'loss', 'targetLoss', 'help', 'rescue', 'gangWin', 'cockyLoss'];
  for (const [id, t] of Object.entries((K.titles || {}) as Record<string, G>)) {
    if (!KINDS.includes(t.counts)) bad.push(`caKhia.titles.${id}.counts: one of ${KINDS.join(' ')}`);
    if (!Array.isArray(t.tiers) || t.tiers.length !== 3 || !t.tiers.every((n: number, i: number) => whole(n, 1, 100000) && (i === 0 || n > t.tiers[i - 1]))) bad.push(`caKhia.titles.${id}.tiers: three rising whole numbers`);
    // its three achievements (data: the event khia:fought counts them; the gold one gives a cup of the yard)
    const ach = data.achievements || {};
    if (!Array.isArray(t.achievements) || t.achievements.length !== 3) { bad.push(`caKhia.titles.${id}.achievements: three ids`); continue; }
    t.achievements.forEach((aid: string, i: number) => {
      const a = ach[aid], w = a && a.when;
      if (!a || !a.live || a.title !== id || !w || w.event !== 'khia:fought' || !w.match || w.match[t.counts] !== true || w.count !== t.tiers[i]) bad.push(`achievements.${aid}: live, title "${id}", when { event khia:fought, match { ${t.counts}: true }, count ${t.tiers[i]} }`);
      else if (i === 2 && !(a.gift && a.gift.trophy && data.trophy && data.trophy.items[a.gift.trophy])) bad.push(`achievements.${aid}.gift.trophy: a trophy of the yard`);
    });
  }
  if (!span(K.script && K.script.hitSec, 0.1, 10) || !pos(K.script && K.script.flyMs)) bad.push('caKhia.script: hitSec [lo, hi], flyMs');
  const R = data.rewards && data.rewards.khia;
  if (!R) bad.push('rewards.khia: missing');
  else {
    const p = (w: string, a: G) => { if (!a || !(a.coins >= 0) || !(a.xp >= 0)) bad.push(`rewards.khia.${w}: { coins, xp }`); };
    for (const e of ['even', 'strong', 'weak']) p(`win.${e}`, R.win && R.win[e]);
    p('loss', R.loss);
    for (const e of ['win', 'loss', 'rescue']) p(`help.${e}`, R.help && R.help[e]);
    if (R.win && !(R.win.weak.coins >= R.win.even.coins && R.win.even.coins >= R.win.strong.coins)) bad.push('rewards.khia.win: weak ≥ even ≥ strong');
    if (R.loss && R.win && !(R.loss.coins <= R.win.strong.coins)) bad.push('rewards.khia.loss: no more than a win');
    if (!(R.botMult >= 0 && R.botMult <= 1)) bad.push('rewards.khia.botMult: 0..1');
    if (!(R.dayCap > 0)) bad.push('rewards.khia.dayCap: coins > 0');
    for (const k of ['fightsPaid', 'helpsPaid']) if (!whole(R[k], 0, 100)) bad.push(`rewards.khia.${k}: 0..100`);
    if (!(R.pairHours > 0)) bad.push('rewards.khia.pairHours: > 0');
  }
  return bad;
}
